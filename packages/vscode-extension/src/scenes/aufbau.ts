/**
 * Szene „Eigener Aufbau“ (seit 0.17.0): Schaltung aus der Aufbau-Datei an den Pins des NUCLEO-C031C6.
 * Rechenmodell und Prüfungen: `aufbau-model.ts`.
 *
 * Ablauf: Bei jeder Flanke eines beteiligten Port-Pins, bei jedem Moduswechsel (watchConfig) und bei jeder
 * Bedienung (Taster, Schalter, Poti) wird die Schaltung neu gerechnet. Nicht getriebene Port-Pins bekommen den
 * Pegel der Schaltung von außen (null = offen, dann gilt der eigene Pull des Controllers). Der ADC fragt die
 * Spannung am Pin über `analogVoltage`.
 *
 * Bedienung über `param`: 'b<i>' 1/0 = Taster i gedrückt/losgelassen, 's<i>' 0/1 = Schalterstellung,
 * 'p<i>' 0 … 100 = Poti-Stellung (i = Index des Bauteils in der Datei). Ein Taster mit `eig.prellt` prellt beim
 * Drücken und Loslassen (Muster wie Matrixtastatur); jeder Kontaktwechsel ist ein eigenes Szenen-Ereignis.
 *
 * Anzeige: Netzzustände (für die Leitungsfarben), LED-Helligkeit (Anteil der Zeit „an“ seit dem letzten Bild),
 * PWM-Erkennung je Port-Pin (Frequenz, Tastgrad), Laufzeit-Hinweise (überlasteter Pin, offener Eingang).
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import { buildCircuit, checkAufbau, solve, pinLabel, I_MAX_PIN, type AufbauConfig, type Circuit, type McuPinState, type NetState, type Problem, type SolveResult } from './aufbau-model.ts';

export interface PinConfig { mode: 'input' | 'output' | 'af' | 'analog'; pull: 'none' | 'up' | 'down' | 'reserved'; driven: boolean; level: boolean }
export type PinConfigs = (pins: readonly string[]) => PinConfig[];

const BOUNCE_PRESS = [0, 0.08, 0.19, 0.36, 0.52, 0.74, 1];
const BOUNCE_RELEASE = [0, 0.15, 0.38, 0.71, 1];

export interface AufbauPinView {
  pin: string;
  /** Arduino-Name oder Leistenpin */
  arduino: string;
  mode: PinConfig['mode'];
  pull: PinConfig['pull'];
  level: boolean;
  /** Spannung am Pin (V), null = offen */
  v: number | null;
  /** erkannte PWM: Frequenz (Hz) und Tastgrad (0 … 1) */
  pwm: { hz: number; duty: number } | null;
  /** Strom aus dem Pin (mA), nur bei Ausgängen */
  ma: number | null;
}

export interface AufbauView {
  id: 'aufbau';
  t: number;
  /** Zustand je Netz und Spannung (V oder null) */
  nets: NetState[];
  v: Array<number | null>;
  /** Netz mit PWM-Signal (gestrichelt zeichnen) */
  pwmNet: boolean[];
  /** Knoten → Netz (z. B. "LED1:A", "MCU:PB2", "GND") */
  netOf: Record<string, number>;
  /** Helligkeit je LED (0 … 1; RGB-LED je Farbe "id:R") */
  led: Record<string, number>;
  /** Kontakt geschlossen je Taster / Stellung je Schalter, Poti-Stellung 0 … 1 */
  closed: Record<string, boolean>;
  pos: Record<string, number>;
  pins: AufbauPinView[];
  /** Laufzeit-Hinweise (zusätzlich zu den Prüfungen der Datei) */
  live: Problem[];
  checks: Problem[];
}

interface PwmTrack { lastRise: number; lastFall: number; period: number; high: number }

export class AufbauScene implements SimScene {
  readonly sceneId = 'aufbau' as const;
  readonly ownedPins: readonly string[];
  readonly watchPins: readonly string[];
  readonly watchConfig = true;
  due = Infinity;
  private readonly clockHz: number;
  private readonly circuit: Circuit;
  private readonly checks: Problem[];
  private readonly pinCfg: PinConfigs;
  private io: SceneIO | null = null;
  private closed = new Map<string, boolean>();
  private pos = new Map<string, number>();
  private held = new Map<string, boolean>();
  private queue: Array<{ at: number; id: string; closed: boolean }> = [];
  private ledOn = new Set<string>();
  private last: SolveResult | null = null;
  private lastCfg: PinConfig[] = [];
  private driven = new Map<string, boolean | null>();
  private ledAcc = new Map<string, number>();
  private ledLevel = new Map<string, number>();
  private ledSince = 0;
  private viewSince = 0;
  private pwm = new Map<string, PwmTrack>();

  constructor(opts: { clockHz: number; config: AufbauConfig; pins: PinConfigs }) {
    this.clockHz = opts.clockHz;
    this.circuit = buildCircuit(opts.config);
    this.checks = checkAufbau(this.circuit);
    this.pinCfg = opts.pins;
    this.ownedPins = [...this.circuit.mcuPins];
    this.watchPins = [...this.circuit.mcuPins];
    this.initParts();
  }

  private initParts(): void {
    this.closed.clear(); this.pos.clear(); this.held.clear(); this.queue = [];
    for (const p of this.circuit.config.bauteile) {
      if (p.typ === 'taster') this.closed.set(p.id, false);
      if (p.typ === 'schalter') this.closed.set(p.id, Number(p.eig.stellung) === 1);
      if (p.typ === 'poti') this.pos.set(p.id, Math.min(100, Math.max(0, Number(p.eig.start ?? 50) || 0)) / 100);
    }
  }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void {
    if (this.io) for (const pin of this.circuit.mcuPins) this.io.drive(pin, null);
    this.io = null;
  }
  reset(): void {
    this.initParts();
    this.driven.clear();
    this.ledOn.clear(); this.ledAcc.clear(); this.ledLevel.clear(); this.pwm.clear();
    const now = this.io ? this.io.now() : 0;
    this.ledSince = now; this.viewSince = now;
    this.due = Infinity;
    this.update();
  }

  private now(): number { return this.io ? this.io.now() : 0; }

  /** Schaltung neu rechnen und die Eingänge des Controllers nachführen */
  private update(): void {
    if (!this.io) return;
    const pins = this.circuit.mcuPins;
    const cfg = this.pinCfg(pins);
    this.lastCfg = cfg;
    const mcu = new Map<string, McuPinState>();
    pins.forEach((p, i) => {
      const c = cfg[i];
      mcu.set(p, { driven: c.driven, level: c.level, pull: c.mode === 'analog' || c.pull === 'reserved' ? 'none' : c.pull });
    });
    const r = solve(this.circuit, { mcu, closed: this.closed, pos: this.pos }, this.ledOn);
    // LED-Zeitanteil bis jetzt mit dem alten Zustand aufsummieren
    const now = this.now();
    const dt = Math.max(0, now - this.ledSince);
    for (const [k, on] of this.ledLevel) if (on > 0) this.ledAcc.set(k, (this.ledAcc.get(k) ?? 0) + dt * on);
    this.ledSince = now;
    this.ledLevel = new Map([...r.led].map(([k, i]) => [k, i > 0 ? Math.min(1, 0.25 + i / 0.008) : 0]));
    this.ledOn = r.ledOn;
    this.last = r;
    for (const p of pins) {
      const want = r.external.has(p) ? r.external.get(p)! : null;
      if (this.driven.get(p) !== want) { this.driven.set(p, want); this.io.drive(p, want); }
    }
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    let t = this.pwm.get(pin);
    if (!t) { t = { lastRise: -1, lastFall: -1, period: 0, high: 0 }; this.pwm.set(pin, t); }
    if (level) { if (t.lastRise >= 0) t.period = cycle - t.lastRise; t.lastRise = cycle; }
    else { if (t.lastRise >= 0) t.high = cycle - t.lastRise; t.lastFall = cycle; }
    this.update();
  }

  ioChanged(): void { this.update(); }

  tick(): void {
    const now = this.now();
    let changed = false;
    while (this.queue.length && this.queue[0].at <= now) { const e = this.queue.shift()!; this.closed.set(e.id, e.closed); changed = true; }
    this.due = this.queue.length ? this.queue[0].at : Infinity;
    if (changed) this.update();
  }

  nextEventCycles(): number { return this.due === Infinity ? Infinity : Math.max(0, this.due - this.now()); }

  command(_cmd: SceneCmd): boolean { return false; }

  param(name: string, value: number, cycle: number): boolean {
    const i = Number(name.slice(1));
    const part = this.circuit.config.bauteile[i];
    if (!part) return false;
    if (name[0] === 'b' && part.typ === 'taster') {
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
        this.due = this.queue[0].at;
        this.tick();
      } else { this.closed.set(part.id, on); this.update(); }
      return true;
    }
    if (name[0] === 's' && part.typ === 'schalter') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (name[0] === 'p' && part.typ === 'poti') { this.pos.set(part.id, Math.min(100, Math.max(0, value)) / 100); this.update(); return true; }
    return false;
  }

  analogVoltage(pin: string, _cycle: number): number | null {
    if (!this.circuit.mcuPins.includes(pin)) return null;
    this.update();
    return this.last?.pinVoltage.get(pin) ?? null;
  }

  view(): AufbauView {
    const now = this.now();
    if (!this.last) this.update();
    const r = this.last;
    // LED-Helligkeit: Zeitanteil seit dem letzten Bild (bei PWM), sonst Momentanwert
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
      if (ma !== null && Math.abs(ma) > I_MAX_PIN * 1000) live.push({ level: 'fehler', text: `${p} ist überlastet (${Math.abs(ma).toFixed(0)} mA, erlaubt etwa ${I_MAX_PIN * 1000} mA) – Kurzschluss oder fehlender Widerstand?` });
      const v = r ? r.pinVoltage.get(p) ?? null : null;
      if (c.mode === 'input' && c.pull === 'none' && v === null) live.push({ level: 'warnung', text: `${p} ist ein Eingang ohne Pull-Widerstand und hängt in der Luft – er liest einen zufälligen Pegel.` });
      pins.push({ pin: p, arduino: pinLabel(p), mode: c.mode, pull: c.pull, level: c.driven ? c.level : v !== null ? v >= 1.65 : c.level, v, pwm, ma });
    });
    if (r) for (const [k, i] of r.led) if (i > 0.02) live.push({ level: 'warnung', text: `${k}: LED-Strom ${(i * 1000).toFixed(0)} mA – zu hoch, Vorwiderstand vergrößern.` });
    return {
      id: 'aufbau', t: now / this.clockHz,
      nets: r ? r.state : [], v: r ? r.v : [], pwmNet,
      netOf: Object.fromEntries(this.circuit.netOf),
      led,
      closed: Object.fromEntries(this.closed), pos: Object.fromEntries(this.pos),
      pins, live, checks: this.checks,
    };
  }
}
