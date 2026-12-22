/**
 * Szene „Eigener Aufbau“ (seit 0.17.0): Schaltung aus der Aufbau-Datei an den Pins des NUCLEO-C031C6.
 * Rechenmodell und Prüfungen: `aufbau-model.ts`.
 *
 * Ablauf: Bei jeder Flanke eines beteiligten Port-Pins, bei jedem Moduswechsel (watchConfig) und bei jeder
 * Bedienung wird die Schaltung neu gerechnet. Nicht getriebene Port-Pins bekommen den Pegel der Schaltung von außen
 * (null = offen, dann gilt der eigene Pull). Der ADC fragt die Spannung am Pin über `analogVoltage`.
 * Pegel getriebener Pins kommen aus den Flanken (`outputEdge`), damit auch schnell hintereinander gemeldete
 * Flanken (SPI) in der richtigen Reihenfolge beim 74HC595 ankommen.
 *
 * Bedienung über `param` (i = Index des Bauteils in der Datei):
 *   'b<i>' 1/0 Taster, 's<i>' 0/1 Schalter, 'p<i>' 0 … 100 Poti, 'l<i>' 0 … 100 Helligkeit am LDR,
 *   't<i>' −40 … 125 Temperatur am TMP36, 'm<i>' 1/0 Magnet am Reedkontakt, 'B1' 1/0 Taster B1 der Platine (PC13).
 * Ein Taster mit `eig.prellt` prellt beim Drücken und Loslassen (Muster wie Matrixtastatur).
 *
 * Bausteine (seit 0.17.4): 74HC595 aus den Pegeln an SHCP/STCP/DS/MR/OE (steigende Flanken), Ausgänge Q0 … Q7, Q7S
 * als Push-Pull-Quellen (50 Ω), wenn versorgt und OE = LOW. PCF8574 (Adresse 0x20 + A2 A1 A0) und LCD 1602 mit
 * I2C-Modul (PCF8574 auf dem Modul, Adresse 0x27, `eig.adresse`) hängen am I2C1-Modell, wenn SDA/SCL an I2C-Pins des
 * Controllers liegen und der Baustein versorgt ist. PCF8574-Ausgänge: 0 = kräftig LOW (20 Ω), 1 = schwach HIGH
 * (≈ 100 µA, als 33 kΩ). LCD: HD44780 im 4-Bit-Betrieb (P0 RS, P1 RW, P2 E, P3 Licht, P4 … P7 D4 … D7).
 *
 * Anzeige: Netzzustände, Strom je Draht, LED-Helligkeit (Zeitanteil seit dem letzten Bild), PWM je Port-Pin,
 * Servo-Winkel, Summer-Frequenz, Relais, Zustände der Bausteine, LCD-Text, Laufzeit-Hinweise.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import type { Stm32C031I2cModel, I2cDevice } from '@m0plus/core';
import {
  buildCircuit, checkAufbau, solve, pinLabel, partNode, num, I2C_SDA, I2C_SCL, I_MAX_PIN, VDD,
  type AufbauConfig, type AufbauPart, type Circuit, type ExtraSource, type McuPinState, type NetState, type Problem, type SolveResult,
  CAP_STEP, capFarad, V_IL, V_IH, type SolveInput,
} from './aufbau-model.ts';
const fmtV = (x: number): string => x.toFixed(2).replace('.', ',');

export interface PinConfig { mode: 'input' | 'output' | 'af' | 'analog'; pull: 'none' | 'up' | 'down' | 'reserved'; driven: boolean; level: boolean;
  /** Open-Drain (seit 0.18.2): Peripherie-Ausgang mit Open-Drain (I2C) zählt nicht als PWM */
  od?: boolean }
export type PinConfigs = (pins: readonly string[]) => PinConfig[];

const BOUNCE_PRESS = [0, 0.08, 0.19, 0.36, 0.52, 0.74, 1];
const BOUNCE_RELEASE = [0, 0.15, 0.38, 0.71, 1];

export interface AufbauPinView {
  pin: string;
  arduino: string;
  mode: PinConfig['mode'];
  pull: PinConfig['pull'];
  level: boolean;
  v: number | null;
  pwm: { hz: number; duty: number } | null;
  ma: number | null;
}

export interface ChipView { shift?: number; out?: number; latch?: number; addr?: number; on?: boolean; lines?: [string, string]; light?: boolean; display?: boolean; cursor?: [number, number] | null }

export interface AufbauView {
  id: 'aufbau';
  t: number;
  nets: NetState[];
  v: Array<number | null>;
  pwmNet: boolean[];
  netOf: Record<string, number>;
  /** Strom je Draht (mA, positiv = von → nach) */
  wireMa: number[];
  led: Record<string, number>;
  closed: Record<string, boolean>;
  pos: Record<string, number>;
  light: Record<string, number>;
  temp: Record<string, number>;
  /** Servo-Winkel (Grad) oder null (kein gültiges Signal) */
  servo: Record<string, number | null>;
  /** Summer: Frequenz (Hz) oder 0 */
  buzz: Record<string, number>;
  relay: Record<string, boolean>;
  chips: Record<string, ChipView>;
  b1: boolean;
  pins: AufbauPinView[];
  live: Problem[];
  checks: Problem[];
  /** Strom je Bauteil (mA, Betrag), seit 0.22.0 für den Tooltip */
  partMa: Record<string, number>;
  /** Spannungsverlauf seit der letzten Ansicht: [Zyklus, Netz, Volt (−1 = offen)] hintereinander; Epoche wechselt beim Neustart */
  trace: number[];
  traceEpoch: number;
}

/** Messspitzen-Aufzeichnung: neuer Punkt erst ab dieser Änderung (V) */
export const TRACE_DV = 0.02;
const TRACE_MAX = 60000;

interface PwmTrack { lastRise: number; lastFall: number; period: number; high: number }

/** HD44780 (4-Bit über PCF8574) */
class Hd44780 {
  ddram = new Uint8Array(128).fill(0x20);
  addr = 0;
  inc = true;
  display = false;
  cursorOn = false;
  mode8 = true;
  high: number | null = null;
  cgram = false;
  light = false;
  private lastE = false;
  reset(): void { this.ddram.fill(0x20); this.addr = 0; this.inc = true; this.display = false; this.cursorOn = false; this.mode8 = true; this.high = null; this.cgram = false; this.light = false; this.lastE = false; }
  /** Byte am PCF8574 des Moduls */
  write(b: number): void {
    this.light = (b & 0x08) !== 0;
    const e = (b & 0x04) !== 0;
    if (this.lastE && !e) this.strobe((b >> 4) & 0x0f, (b & 0x01) !== 0);
    this.lastE = e;
  }
  private strobe(nib: number, rs: boolean): void {
    if (this.mode8) { if (!rs) this.cmd(nib << 4); return; }
    if (this.high === null) { this.high = nib; return; }
    const v = (this.high << 4) | nib;
    this.high = null;
    if (rs) this.data(v); else this.cmd(v);
  }
  private cmd(c: number): void {
    if (c & 0x80) { this.addr = c & 0x7f; this.cgram = false; return; }
    if (c & 0x40) { this.cgram = true; return; }
    if (c & 0x20) { this.mode8 = (c & 0x10) !== 0; this.high = null; return; }
    if (c & 0x10) { if (!(c & 0x08)) this.addr = (this.addr + ((c & 0x04) ? 1 : 127)) & 0x7f; return; }
    if (c & 0x08) { this.display = (c & 0x04) !== 0; this.cursorOn = (c & 0x02) !== 0; return; }
    if (c & 0x04) { this.inc = (c & 0x02) !== 0; return; }
    if (c & 0x02) { this.addr = 0; this.cgram = false; return; }
    if (c & 0x01) { this.ddram.fill(0x20); this.addr = 0; this.inc = true; this.cgram = false; }
  }
  private data(v: number): void {
    if (this.cgram) return;
    this.ddram[this.addr & 0x7f] = v;
    this.addr = (this.addr + (this.inc ? 1 : 127)) & 0x7f;
  }
  lines(): [string, string] {
    const ch = (c: number): string => (c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : c === 0xdf ? '°' : c < 8 ? '▒' : '?');
    const row = (base: number): string => Array.from({ length: 16 }, (_, i) => ch(this.ddram[base + i])).join('');
    return [row(0x00), row(0x40)];
  }
}

export class AufbauScene implements SimScene {
  readonly sceneId = 'aufbau' as const;
  readonly ownedPins: readonly string[];
  readonly watchPins: readonly string[];
  readonly watchConfig = true;
  due = Infinity;
  private readonly clockHz: number;
  private readonly circuit: Circuit;
  private readonly cfg: AufbauConfig;
  private readonly checks: Problem[];
  private readonly pinCfg: PinConfigs;
  private readonly i2c: () => Stm32C031I2cModel | null;
  private io: SceneIO | null = null;
  private closed = new Map<string, boolean>();
  private pos = new Map<string, number>();
  private light = new Map<string, number>();
  private temp = new Map<string, number>();
  private held = new Map<string, boolean>();
  private queue: Array<{ at: number; id: string; closed: boolean }> = [];
  private ledOn = new Set<string>();
  private last: SolveResult | null = null;
  private lastCfg: PinConfig[] = [];
  private driven = new Map<string, boolean | null>();
  private lv = new Map<string, boolean>();
  private ledAcc = new Map<string, number>();
  private ledLevel = new Map<string, number>();
  private ledSince = 0;
  private viewSince = 0;
  private pwm = new Map<string, PwmTrack>();
  private busy = false;
  // Kondensatoren (seit 0.22.0): Spannung je Kondensator, Zeitpunkt des Stands (Zyklen), nächster Rechenschritt
  private readonly hasCaps: boolean;
  private capV = new Map<string, number>();
  private capT = 0;
  private capDue = Infinity;
  private queueDue = Infinity;
  // Spannungsverlauf aller Netze für Messspitzen (seit 0.22.0)
  private trace: number[] = [];
  private traceLast: Array<number | null> = [];
  private traceEpoch = 0;
  /** Eingang liegt seit … (Zyklen) zwischen V_IL und V_IH */
  private midSince = new Map<string, number>();
  // Bausteine
  private sr = new Map<string, { shift: number; out: number; prevSh: boolean; prevSt: boolean }>();
  private pcf = new Map<string, { latch: number; dev: I2cDevice; attached: boolean }>();
  private lcd = new Map<string, { hd: Hd44780; latch: number; dev: I2cDevice; attached: boolean }>();

  constructor(opts: { clockHz: number; config: AufbauConfig; pins: PinConfigs; i2c?: () => Stm32C031I2cModel | null }) {
    this.clockHz = opts.clockHz;
    this.hasCaps = opts.config.bauteile.some((p) => p.typ === 'kondensator');
    this.cfg = opts.config;
    this.circuit = buildCircuit(opts.config);
    this.checks = checkAufbau(this.circuit);
    this.pinCfg = opts.pins;
    this.i2c = opts.i2c ?? (() => null);
    this.ownedPins = [...this.circuit.mcuPins];
    this.watchPins = [...this.circuit.mcuPins];
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'hc595') this.sr.set(p.id, { shift: 0, out: 0, prevSh: false, prevSt: false });
      if (p.typ === 'pcf8574') {
        const st = { latch: 0xff, attached: false, dev: null as unknown as I2cDevice };
        st.dev = { address: 0x20, write: (b) => { st.latch = b & 0xff; this.update(); return true; }, read: () => { this.update(); return this.pcfPins(p); } };
        this.pcf.set(p.id, st);
      }
      if (p.typ === 'lcd1602') {
        const st = { hd: new Hd44780(), latch: 0xff, attached: false, dev: null as unknown as I2cDevice };
        st.dev = { address: this.lcdAddr(p), write: (b) => { st.latch = b & 0xff; st.hd.write(b); return true; }, read: () => st.latch };
        this.lcd.set(p.id, st);
      }
    }
    this.initParts();
  }

  private lcdAddr(p: AufbauPart): number {
    const a = String(p.eig.adresse ?? '0x27');
    const n = a.toLowerCase().startsWith('0x') ? parseInt(a, 16) : Number(a);
    return Number.isFinite(n) && n > 0 && n < 128 ? n : 0x27;
  }

  private initParts(): void {
    this.closed.clear(); this.pos.clear(); this.held.clear(); this.queue = [];
    this.light.clear(); this.temp.clear();
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'taster') this.closed.set(p.id, false);
      if (p.typ === 'reed') this.closed.set(p.id, !!p.eig.magnet);
      if (p.typ === 'schalter') this.closed.set(p.id, Number(p.eig.stellung) === 1);
      if (p.typ === 'poti') this.pos.set(p.id, Math.min(100, Math.max(0, num(p.eig.start, 50))) / 100);
      if (p.typ === 'ldr') this.light.set(p.id, Math.min(100, Math.max(0, num(p.eig.hell, 50))) / 100);
      if (p.typ === 'tmp36') this.temp.set(p.id, Math.min(125, Math.max(-40, num(p.eig.temperatur, 20))));
    }
    this.closed.set('B1', false);
    for (const s of this.sr.values()) { s.shift = 0; s.out = 0; s.prevSh = false; s.prevSt = false; }
    for (const s of this.pcf.values()) s.latch = 0xff;
    for (const s of this.lcd.values()) { s.latch = 0xff; s.hd.reset(); }
  }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void {
    const bus = this.i2c();
    for (const s of [...this.pcf.values(), ...this.lcd.values()]) { if (s.attached && bus) bus.detachDevice(s.dev); s.attached = false; }
    if (this.io) for (const pin of this.circuit.mcuPins) this.io.drive(pin, null);
    this.io = null;
  }
  reset(): void {
    this.initParts();
    this.driven.clear(); this.lv.clear();
    this.ledOn.clear(); this.ledAcc.clear(); this.ledLevel.clear(); this.pwm.clear();
    const now = this.io ? this.io.now() : 0;
    this.ledSince = now; this.viewSince = now;
    this.capV.clear(); this.capT = now; this.capDue = Infinity; this.midSince.clear();
    this.trace = []; this.traceLast = []; this.traceEpoch++;
    this.queueDue = Infinity; this.setDue();
    this.update();
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  private node(p: AufbauPart, pin: string): string { return partNode(p.id, p.typ, pin); }
  /** Netzspannungen aufzeichnen, wenn sie sich merklich geändert haben (Messspitzen) */
  private record(t: number, v: Array<number | null>): void {
    for (let n = 0; n < v.length; n++) {
      const x = v[n], y = this.traceLast[n];
      if (y === undefined || (x === null) !== (y === null) || (x !== null && y !== null && Math.abs(x - y) >= TRACE_DV)) {
        this.traceLast[n] = x;
        this.trace.push(Math.round(t), n, x === null ? -1 : Math.round(x * 1000) / 1000);
      }
    }
    if (this.trace.length > TRACE_MAX * 3) this.trace.splice(0, this.trace.length - TRACE_MAX * 3);
  }
  private netV(r: SolveResult, node: string): number | null { const n = this.circuit.netOf.get(node); return n === undefined ? null : r.v[n]; }
  private hi(r: SolveResult, node: string): boolean { return (this.netV(r, node) ?? 0) >= VDD / 2; }
  /** Baustein versorgt? (VCC ≥ 2 V, GND bei 0 V) */
  private powered(r: SolveResult, p: AufbauPart, vcc = 'VCC', gnd = 'GND'): number | null {
    const v = this.netV(r, this.node(p, vcc)), g = this.netV(r, this.node(p, gnd));
    return v !== null && g !== null && v - g >= 2 && Math.abs(g) < 0.5 ? v : null;
  }
  private pcfPins(p: AufbauPart): number {
    const r = this.last;
    if (!r) return 0xff;
    let x = 0;
    for (let i = 0; i < 8; i++) if (this.hi(r, this.node(p, 'P' + i))) x |= 1 << i;
    return x;
  }

  /** Ausgänge der Bausteine als zusätzliche Quellen */
  private extras(r: SolveResult | null): ExtraSource[] {
    const out: ExtraSource[] = [];
    if (!r) return out;
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'hc595') {
        const s = this.sr.get(p.id)!;
        const vcc = this.powered(r, p);
        if (vcc === null || this.hi(r, this.node(p, 'OE'))) continue;
        for (let i = 0; i < 8; i++) out.push({ node: this.node(p, 'Q' + i), V: (s.out >> i) & 1 ? vcc : 0, G: 1 / 50 });
        out.push({ node: this.node(p, 'Q7S'), V: (s.shift >> 7) & 1 ? vcc : 0, G: 1 / 50 });
      }
      if (p.typ === 'pcf8574') {
        const s = this.pcf.get(p.id)!;
        const vcc = this.powered(r, p);
        if (vcc === null) continue;
        for (let i = 0; i < 8; i++) out.push((s.latch >> i) & 1 ? { node: this.node(p, 'P' + i), V: vcc, G: 1 / 33_000 } : { node: this.node(p, 'P' + i), V: 0, G: 1 / 20 });
      }
    }
    return out;
  }

  /** Steigende Flanken an den 74HC595 auswerten; true = Ausgänge geändert */
  private clockChips(r: SolveResult): boolean {
    let changed = false;
    for (const p of this.cfg.bauteile) {
      if (p.typ !== 'hc595') continue;
      const s = this.sr.get(p.id)!;
      const sh = this.hi(r, this.node(p, 'SHCP')), st = this.hi(r, this.node(p, 'STCP'));
      if (this.powered(r, p) === null) { s.prevSh = sh; s.prevSt = st; continue; }
      if (!this.hi(r, this.node(p, 'MR'))) { if (s.shift !== 0) changed = true; s.shift = 0; }
      if (sh && !s.prevSh) { s.shift = ((s.shift << 1) | (this.hi(r, this.node(p, 'DS')) ? 1 : 0)) & 0xff; changed = true; }
      if (st && !s.prevSt && s.out !== s.shift) { s.out = s.shift; changed = true; }
      s.prevSh = sh; s.prevSt = st;
    }
    return changed;
  }

  /** I2C-Bausteine an-/abmelden (Versorgung, Verdrahtung, Adresse) */
  private busDevices(r: SolveResult): void {
    const bus = this.i2c();
    if (!bus) return;
    const mcuIn = (node: string): string[] => { const n = this.circuit.netOf.get(node); return this.circuit.mcuPins.filter((m) => this.circuit.netOf.get('MCU:' + m) === n); };
    const check = (p: AufbauPart, st: { dev: I2cDevice; attached: boolean }, ok: boolean): void => {
      if (ok && !st.attached) { bus.attachDevice(st.dev); st.attached = true; }
      if (!ok && st.attached) { bus.detachDevice(st.dev); st.attached = false; }
    };
    for (const p of this.cfg.bauteile) {
      if (p.typ !== 'pcf8574' && p.typ !== 'lcd1602') continue;
      const wired = mcuIn(this.node(p, 'SDA')).some((m) => I2C_SDA.includes(m)) && mcuIn(this.node(p, 'SCL')).some((m) => I2C_SCL.includes(m));
      const ok = wired && this.powered(r, p) !== null;
      if (p.typ === 'pcf8574') {
        const st = this.pcf.get(p.id)!;
        st.dev.address = 0x20 | (this.hi(r, this.node(p, 'A0')) ? 1 : 0) | (this.hi(r, this.node(p, 'A1')) ? 2 : 0) | (this.hi(r, this.node(p, 'A2')) ? 4 : 0);
        check(p, st, ok);
      } else check(p, this.lcd.get(p.id)!, ok);
    }
  }

  /** Schaltung neu rechnen und die Eingänge des Controllers nachführen */
  private update(): void {
    if (!this.io || this.busy) return;
    this.busy = true;
    try {
      const pins = this.circuit.mcuPins;
      const cfg = this.pinCfg(pins);
      this.lastCfg = cfg;
      const mcu = new Map<string, McuPinState>();
      pins.forEach((p, i) => {
        const c = cfg[i];
        const level = c.driven && this.lv.has(p) ? this.lv.get(p)! : c.level;
        mcu.set(p, { driven: c.driven, level, pull: c.mode === 'analog' || c.pull === 'reserved' ? 'none' : c.pull });
      });
      const inp: SolveInput = { mcu, closed: this.closed, pos: this.pos, light: this.light, temp: this.temp, extra: this.extras(this.last), inPrev: this.driven };
      const now0 = this.now();
      const elapsed = this.hasCaps ? Math.max(0, now0 - this.capT) / this.clockHz : 0;
      if (this.hasCaps) {
        // fester Zeitschritt CAP_STEP; ein Rest kürzer als ein Schritt kommt in die letzte Rechnung
        let rest = elapsed, k = 0;
        inp.capV = this.capV;
        while (rest > CAP_STEP * 1.5 && k++ < 5000) {
          const q = solve(this.circuit, { ...inp, dt: CAP_STEP }, this.ledOn);
          inp.capV = q.capV; this.ledOn = q.ledOn; rest -= CAP_STEP;
          this.record(this.capT + (elapsed - rest) * this.clockHz, q.v);
        }
        inp.dt = Math.max(rest, 1e-9);
      }
      let r = solve(this.circuit, inp, this.ledOn);
      for (let k = 0; k < 4; k++) {
        const chg = this.clockChips(r);
        const extra = this.extras(r);
        if (!chg && JSON.stringify(extra) === JSON.stringify(inp.extra)) break;
        inp.extra = extra;
        r = solve(this.circuit, inp, r.ledOn);
      }
      this.busDevices(r);
      const now = this.now();
      if (this.hasCaps) {
        // eingeschwungen: Änderung unter 0,1 mV je Schritt (dU/dt = I/C) → keine Schritte bis zur nächsten Änderung
        let dv = 0;
        for (const p of this.circuit.config.bauteile) if (p.typ === 'kondensator') dv = Math.max(dv, Math.abs(r.capI.get(p.id) ?? 0) / capFarad(p) * CAP_STEP);
        const still = dv < 1e-4;
        this.capV = r.capV; this.capT = now;
        this.capDue = still ? Infinity : now + Math.max(1, Math.round(CAP_STEP * this.clockHz));
        this.setDue();
      }
      for (const p of pins) {
        const net = this.circuit.netOf.get('MCU:' + p)!;
        if (r.external.has(p) && r.state[net] === 'mid') { if (!this.midSince.has(p)) this.midSince.set(p, now); }
        else this.midSince.delete(p);
      }
      const dt = Math.max(0, now - this.ledSince);
      for (const [k, on] of this.ledLevel) if (on > 0) this.ledAcc.set(k, (this.ledAcc.get(k) ?? 0) + dt * on);
      this.ledSince = now;
      this.ledLevel = new Map([...r.led].map(([k, i]) => [k, i > 0 ? Math.min(1, 0.25 + i / 0.008) : 0]));
      this.ledOn = r.ledOn;
      this.last = r;
      this.record(now, r.v);
      for (const p of pins) {
        // Treibt der Controller den Pin selbst, bleibt der Pegel von außen stehen (seit 0.18.2): Er gilt, sobald ein
        // Open-Drain-Ausgang (I2C) loslässt. Vorher fiel er weg, die Leitung blieb nach dem Loslassen LOW, es gab keine
        // Flanke und damit keine Neuberechnung – I2C zeigte unter „Signale“ nur START.
        if (!r.external.has(p)) continue;
        const want = r.external.get(p)!;
        if (this.driven.get(p) !== want) { this.driven.set(p, want); this.io.drive(p, want); }
      }
    } finally { this.busy = false; }
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    this.lv.set(pin, level);
    const ci = this.circuit.mcuPins.indexOf(pin), pc = ci >= 0 ? this.lastCfg[ci] : undefined;
    if (pc && pc.mode === 'af' && pc.od) { this.pwm.delete(pin); this.update(); return; } // I2C-Takt/Daten sind kein PWM (seit 0.18.2)
    let t = this.pwm.get(pin);
    if (!t) { t = { lastRise: -1, lastFall: -1, period: 0, high: 0 }; this.pwm.set(pin, t); }
    if (level) { if (t.lastRise >= 0) t.period = cycle - t.lastRise; t.lastRise = cycle; }
    else { if (t.lastRise >= 0) t.high = cycle - t.lastRise; t.lastFall = cycle; }
    this.update();
  }

  ioChanged(): void {
    // Pegel neu übernehmen (Moduswechsel ohne Flanke)
    const cfg = this.pinCfg(this.circuit.mcuPins);
    this.circuit.mcuPins.forEach((p, i) => { if (cfg[i].driven) this.lv.set(p, cfg[i].level); else this.lv.delete(p); });
    this.update();
  }

  tick(): void {
    const now = this.now();
    let changed = false;
    while (this.queue.length && this.queue[0].at <= now) { const e = this.queue.shift()!; this.closed.set(e.id, e.closed); changed = true; }
    this.queueDue = this.queue.length ? this.queue[0].at : Infinity;
    if (now >= this.capDue) { this.capDue = Infinity; changed = true; }
    this.setDue();
    if (changed) this.update();
  }

  private setDue(): void { this.due = Math.min(this.queueDue, this.capDue); }

  nextEventCycles(): number { return this.due === Infinity ? Infinity : Math.max(0, this.due - this.now()); }
  command(_cmd: SceneCmd): boolean { return false; }

  param(name: string, value: number, cycle: number): boolean {
    if (name === 'B1') { this.closed.set('B1', value !== 0); this.update(); return true; }
    const i = Number(name.slice(1));
    const part = this.cfg.bauteile[i];
    if (!part || !Number.isFinite(value)) return false;
    const k = name[0];
    if (k === 'b' && part.typ === 'taster') {
      const on = value !== 0;
      if (this.held.get(part.id) === on) return true;
      this.held.set(part.id, on);
      this.queue = this.queue.filter((e) => e.id !== part.id);
      if (part.eig.prellt) {
        const pat = on ? BOUNCE_PRESS : BOUNCE_RELEASE;
        const span = 0.005 * this.clockHz;
        let st = !on;
        for (const f of pat) { st = !st; this.queue.push({ at: cycle + Math.round(f * span), id: part.id, closed: st }); }
        this.queue.sort((a, b) => a.at - b.at);
        this.queueDue = this.queue[0].at; this.setDue();
        this.tick();
      } else { this.closed.set(part.id, on); this.update(); }
      return true;
    }
    if (k === 's' && part.typ === 'schalter') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (k === 'm' && part.typ === 'reed') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (k === 'p' && part.typ === 'poti') { this.pos.set(part.id, Math.min(100, Math.max(0, value)) / 100); this.update(); return true; }
    if (k === 'l' && part.typ === 'ldr') { this.light.set(part.id, Math.min(100, Math.max(0, value)) / 100); this.update(); return true; }
    if (k === 't' && part.typ === 'tmp36') { this.temp.set(part.id, Math.min(125, Math.max(-40, value))); this.update(); return true; }
    return false;
  }

  analogVoltage(pin: string, _cycle: number): number | null {
    if (!this.circuit.mcuPins.includes(pin)) return null;
    this.update();
    return this.last?.pinVoltage.get(pin) ?? null;
  }

  /** PWM des Port-Pins in einem Netz (für Servo und Summer) */
  private pwmOf(node: string, now: number): { hz: number; duty: number } | null {
    const n = this.circuit.netOf.get(node);
    if (n === undefined) return null;
    for (const m of this.circuit.mcuPins) {
      if (this.circuit.netOf.get('MCU:' + m) !== n) continue;
      const t = this.pwm.get(m);
      if (t && t.period > 0 && now - t.lastRise < 3 * t.period && t.period < 0.1 * this.clockHz) return { hz: this.clockHz / t.period, duty: Math.min(1, t.high / t.period) };
    }
    return null;
  }

  view(): AufbauView {
    const now = this.now();
    if (!this.last) this.update();
    const r = this.last;
    const dt = Math.max(0, now - this.ledSince);
    const span = Math.max(1, now - this.viewSince);
    const led: Record<string, number> = {};
    for (const [k, lvl] of this.ledLevel) {
      const acc = (this.ledAcc.get(k) ?? 0) + dt * lvl;
      led[k] = now - this.viewSince > 0.002 * this.clockHz ? Math.min(1, acc / span) : lvl;
    }
    this.ledAcc.clear(); this.ledSince = now; this.viewSince = now;
    const pins: AufbauPinView[] = [];
    const pwmNet = r ? r.state.map(() => false) : [];
    const live: Problem[] = [];
    this.circuit.mcuPins.forEach((p, i) => {
      const c = this.lastCfg[i] ?? { mode: 'input', pull: 'none', driven: false, level: false };
      const t = this.pwm.get(p);
      let pwm: AufbauPinView['pwm'] = null;
      if (t && t.period > 0 && now - t.lastRise < 3 * t.period && t.period < 0.1 * this.clockHz) {
        pwm = { hz: this.clockHz / t.period, duty: Math.min(1, t.high / t.period) };
        pwmNet[this.circuit.netOf.get('MCU:' + p)!] = true;
      }
      const ma = c.driven && r ? (r.pinCurrent.get(p) ?? 0) * 1000 : null;
      if (ma !== null && Math.abs(ma) > I_MAX_PIN * 1000) live.push({ level: 'fehler', text: `${p} ist überlastet (${Math.abs(ma).toFixed(0)} mA, erlaubt etwa ${I_MAX_PIN * 1000} mA) – Kurzschluss oder fehlender Widerstand?`, part: 'Platine', pin: p, fix: `Prüfen, was an ${p} hängt: Kurzschluss nach GND/3V3 entfernen oder einen Widerstand einbauen.` });
      const v = r ? r.pinVoltage.get(p) ?? null : null;
      const used = [...this.circuit.netOf].some(([n, x]) => x === this.circuit.netOf.get('MCU:' + p) && n !== 'MCU:' + p);
      if (c.mode === 'input' && c.pull === 'none' && v === null && used) live.push({ level: 'warnung', text: `${p} ist ein Eingang ohne Pull-Widerstand und hängt in der Luft – er liest einen zufälligen Pegel.`, part: 'Platine', pin: p, fix: `Im Sketch pinMode(…, INPUT_PULLUP) für ${p} schreiben oder einen Pull-Widerstand einbauen.` });
      const ms = this.midSince.get(p);
      if (c.mode === 'input' && ms !== undefined && now - ms > 0.001 * this.clockHz && v !== null) live.push({ level: 'warnung', text: `${p}: Eingangsspannung ${v.toFixed(2).replace('.', ',')} V liegt länger zwischen ${fmtV(V_IL)} V und ${fmtV(V_IH)} V – der Pegel ist nicht sicher.`, part: 'Platine', pin: p, fix: 'Die Spannung mit analogRead auswerten oder ein Signal mit steilen Flanken anlegen.' });
      if (p === 'PC13' && !used && c.mode !== 'input') return;   // B1 nur zeigen, wenn der Sketch PC13 als Eingang nutzt
      pins.push({ pin: p, arduino: p === 'PC13' ? 'B1' : pinLabel(p), mode: c.mode, pull: c.pull, level: c.driven ? (this.lv.get(p) ?? c.level) : v !== null ? v >= 1.65 : c.level, v, pwm, ma });
    });
    if (r) for (const [k, i] of r.led) if (i > 0.02) live.push({ level: 'warnung', text: `${k}: LED-Strom ${(i * 1000).toFixed(0)} mA – zu hoch, Vorwiderstand vergrößern.`, part: k.split(' ')[0], fix: 'Einen größeren Vorwiderstand nehmen (z. B. 220 Ω).' });
    const servo: Record<string, number | null> = {}, buzz: Record<string, number> = {}, relay: Record<string, boolean> = {};
    const chips: Record<string, ChipView> = {};
    for (const p of this.cfg.bauteile) {
      if (!r) break;
      if (p.typ === 'servo') {
        const s = this.pwmOf(this.node(p, 'PWM'), now);
        const ok = this.powered(r, p, 'V+', 'GND') !== null;
        const ms = s ? (s.duty / s.hz) * 1000 : 0;
        // Pulsbreite → Winkel wie die Arduino-Servo-Bibliothek: 544 µs = 0°, 2400 µs = 180°
        servo[p.id] = ok && s && ms >= 0.3 && ms <= 2.7 ? Math.min(180, Math.max(0, ((ms - 0.544) / (2.4 - 0.544)) * 180)) : null;
      }
      if (p.typ === 'summer') {
        const s = this.pwmOf(this.node(p, '+'), now);
        const gnd = this.netV(r, this.node(p, '-'));
        buzz[p.id] = s && gnd !== null && Math.abs(gnd) < 0.5 && s.duty > 0.02 && s.duty < 0.98 ? s.hz : 0;
      }
      if (p.typ === 'relais') {
        const vs = this.netV(r, this.node(p, 'S')), vm = this.netV(r, this.node(p, '-')), vp = this.netV(r, this.node(p, '+'));
        relay[p.id] = vs !== null && vm !== null && vp !== null && vs - vm > 1.5 && vp - vm >= 4.5;
      }
      if (p.typ === 'hc595') { const s = this.sr.get(p.id)!; chips[p.id] = { shift: s.shift, out: s.out, on: this.powered(r, p) !== null }; }
      if (p.typ === 'pcf8574') { const s = this.pcf.get(p.id)!; chips[p.id] = { latch: s.latch, addr: s.dev.address, on: s.attached }; }
      if (p.typ === 'lcd1602') {
        const s = this.lcd.get(p.id)!;
        const on = this.powered(r, p) !== null;
        chips[p.id] = { lines: on ? s.hd.lines() : ['', ''], light: on && s.hd.light, display: on && s.hd.display, addr: s.dev.address, on: s.attached, cursor: s.hd.cursorOn ? [s.hd.addr >= 0x40 ? 1 : 0, s.hd.addr & 0x3f] : null };
      }
    }
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'relais' && r && !relay[p.id]) {
        const vs = this.netV(r, this.node(p, 'S')), vm = this.netV(r, this.node(p, '-')), vp = this.netV(r, this.node(p, '+'));
        if (vs !== null && vm !== null && vs - vm > 1.5 && vp !== null && vp - vm < 4.5) live.push({ level: 'warnung', text: `${p.id}: Eingang S ist HIGH, aber das Relais zieht nicht an – das Modul braucht 5 V an +.`, part: p.id, fix: '+ des Moduls an 5V statt an 3V3 anschließen.' });
      }
    }
    return {
      id: 'aufbau', t: now / this.clockHz,
      nets: r ? r.state : [], v: r ? r.v : [], pwmNet,
      netOf: Object.fromEntries(this.circuit.netOf),
      wireMa: r ? r.wireCurrent.map((x) => Math.round(x * 1e6) / 1000) : [],
      led,
      closed: Object.fromEntries(this.closed), pos: Object.fromEntries(this.pos),
      light: Object.fromEntries(this.light), temp: Object.fromEntries(this.temp),
      servo, buzz, relay, chips, b1: !!this.closed.get('B1'),
      pins, live, checks: this.checks,
      partMa: r ? Object.fromEntries([...r.partCurrent].map(([k, i]) => [k, Math.round(i * 1e6) / 1000])) : {},
      // abgeholt = geleert: view() ruft nur der Worker für die Ansicht ab
      trace: this.trace.splice(0), traceEpoch: this.traceEpoch,
    };
  }
}
