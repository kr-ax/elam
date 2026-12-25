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
 *   'k<i>' 2 · Taste + 1/0 Matrixtastatur, 'c<i>' 1 … 3 Karte vor dem RFID-Leser (0 = keine),
 *   'n<i>' 1/0 echtes Netz am WLAN-Modul (nur VS Code), 't<i>' −40 … 125 Temperatur am TMP36 und am NTC, 'm<i>' 1/0 Magnet am Reedkontakt, 'B1' 1/0 Taster B1 der Platine (PC13).
 * Ein Taster mit `eig.prellt` prellt beim Drücken und Loslassen (Muster wie Matrixtastatur).
 *
 * Bausteine (seit 0.17.4): 74HC595 aus den Pegeln an SHCP/STCP/DS/MR/OE (steigende Flanken), Ausgänge Q0 … Q7, Q7S
 * als Push-Pull-Quellen (50 Ω), wenn versorgt und OE = LOW. PCF8574 (Adresse 0x20 + A2 A1 A0) und LCD 1602 mit
 * I2C-Modul (PCF8574 auf dem Modul, Adresse 0x27, `eig.adresse`) hängen am I2C1-Modell, wenn SDA/SCL an I2C-Pins des
 * Controllers liegen und der Baustein versorgt ist. PCF8574-Ausgänge: 0 = kräftig LOW (20 Ω), 1 = schwach HIGH
 * (≈ 100 µA, als 33 kΩ). TLC555 (seit 0.22.0): Komparatoren, Flipflop, Ausgang und Entladeschalter nach Datenblatt; die
 * Betriebsart ergibt sich nur aus der Verdrahtung. LCD: HD44780 im 4-Bit-Betrieb (P0 RS, P1 RW, P2 E, P3 Licht, P4 … P7 D4 … D7).
 *
 * SPI-Bausteine (seit 0.24.0): 74HC165 und MCP3008 (`spi-chips.ts`) werten die Pegel wie der 74HC595 aus.
 *
 * Logikbausteine 74HC (seit 0.34.0): `logik.ts`. RFID-Leser ID-12LA (seit 0.34.0): Telegramm aus `rfid.ts`; jede Flanke an D0 ist ein
 * vorgemerkter Schaltvorgang (`closed` mit dem Schlüssel "<id>:D", true = LOW).
 *
 * Aktoren (seit 0.22.0): Kleinmotor = Wicklung mit Gegenspannung; die Drehzahl wird in Schritten bis 2 ms aus dem Strom
 * gerechnet. DRV8833: Schalter der H-Brücken als Zweige. Schrittmotor: Das Spulenmuster bestimmt die Stellung des Läufers;
 * er folgt höchstens 3 Halbschritten auf einmal und nur bis zu den Schrittfrequenzen im Datenblatt.
 *
 * Anzeige: Netzzustände, Strom je Draht, LED-Helligkeit (Zeitanteil seit dem letzten Bild), PWM je Port-Pin,
 * Servo-Winkel, Summer-Frequenz, Relais, Zustände der Bausteine, LCD-Text, Laufzeit-Hinweise.
 */
import { DEC, T, getLang, type Lang } from '../i18n.ts';
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import type { Stm32C031I2cModel, I2cDevice } from '@m0plus/core';
import {
  buildCircuit, checkAufbau, i2cAddr, I2C_TYPES, solve, pinLabel, partNode, num, I2C_SDA, I2C_SCL, I_MAX_PIN, VDD,
  type AufbauConfig, type AufbauPart, type Circuit, type ExtraSource, type McuPinState, type NetState, type Problem, type SolveResult,
  CAP_STEP, V_IL, V_IH, V_SW_UP, V_SW_DN, type SolveInput,
  t555Next, t555Roh, T555_RCONT, T555_RDIS, T555_RESET, T555_ROL, type T555In,
  D_IMAX, T_ICMAX, MOT_R, MOT_KE, MOT_I0, MOT_ISTART, MOT_KF, MOT_TAU, DRV_RH, DRV_RL, DRV_VMIN,
  ULN_VCE, ULN_VON, ST_RCOIL, ST_STEPS, ST_FSTART, ST_FMAX, ST_SETTLE, coilPhase, type Branch,
  spule, L_SCALE, MCP_VMIN, MAX_VMIN, MAX_VIH, MAX_FCLK, HCT_VMIN, HCT_VIH, I_MAX_5V, MCP_FLOW, MCP_F5, PIN_VMIN, PIN_VMAX,
  dipStart, usCm, R_MODUL, US_DELAY, US_S_PER_CM, US_TRIG,
} from './aufbau-model.ts';
import { Lm75, Bh1750, lm75Grad, bhLux } from './i2c-sensors.ts';
import { Hc165, Max7219, Mcp3008 } from './spi-chips.ts';
import { HC_ROUT, HC_VMIN, LOGIK_TYPES, Logik, logikAus } from './logik.ts';
import { RFID } from './rfid.ts';
import { EspAt, type EspNet } from './esp-at.ts';
import { RealNet, SimNet, type NetPort, type WebAnfrage, type WebAntwort } from './esp-net.ts';
import { MqttBroker } from './mqtt-broker.ts';
import { Ds3231, Eeprom, AT24C02, AT24C32, dsGrad } from './i2c-chips.ts';
const fmtV = (x: number): string => x.toFixed(2).replace('.', DEC);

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

export interface ChipView { shift?: number; out?: number; latch?: number; addr?: number; on?: boolean; lines?: [string, string]; light?: boolean; display?: boolean; cursor?: [number, number] | null;
  /** DS3231: Uhrzeit; 24C02: Inhalt als Hex-Text und zuletzt geschriebene Adressen (seit 0.23.0) */
  time?: string; mem?: string; mark?: number[];
  /** 74HC165: Pegel an D7 … D0; MCP3008: letzte Werte der gelesenen Kanäle (seit 0.24.0) */
  inp?: number; ad?: string;
  /** MAX7219: leuchtende LEDs je Zeile, Deckkraft 0 … 1, Betriebsart (seit 0.24.0) */
  rows?: number[]; hell?: number; mode?: string;
  /** WLAN-Modul (seit 0.35.0): echtes Netz, WLAN, Broker, Adresse des eigenen Servers */
  wlan?: { echt: boolean; kann: boolean; wifi: boolean; mqtt: boolean; url: string | null; /** Webserver läuft (seit 0.36.0) */ server: boolean } }

export interface AufbauView {
  id: 'aufbau';
  /** Kleinmotor: Drehzahl (1/min, positiv = rechts herum), Winkel des Flügels in Grad (60-mal langsamer gezeichnet) */
  motor: Record<string, { rpm: number; deg: number }>;
  /** Schrittmotor: Winkel der Abtriebswelle in Grad, eingeschaltete Spulen (Bit 0 = A) */
  step: Record<string, { deg: number; coils: number; on: boolean }>;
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
  /** Spannungsverlauf seit der letzten Ansicht: [Zyklus, Netz, Volt (TRACE_OPEN = offen)] hintereinander; Epoche wechselt beim Neustart */
  trace: number[];
  traceEpoch: number;
}

/** Messspitzen-Aufzeichnung: neuer Punkt erst ab dieser Änderung (V) */
export const TRACE_DV = 0.02;
/** „offen“ im Verlauf; Spannungen können seit 0.24.0 (Spule) auch negativ sein */
export const TRACE_OPEN = -1e6;
const TRACE_MAX = 60000;
/** Zeitrechnung der Kondensatoren: größter Schritt (s), Fehlergrenze je Schritt (V), „eingeschwungen“ unter … V je größtem Schritt */
const CAP_MAX = 0.02;
const CAP_TOL = 0.015;
/** Fehlergrenze mit Spule: Ein Schwingkreis braucht feinere Schritte, sonst dämpft die Rechnung */
const COIL_TOL = 0.003;
const COIL_H0 = 1e-7;
/** So viele Schritte rechnet die Szene mit Spule voraus, bevor sie den ganzen Aufbau neu auswertet */
const COIL_AHEAD = 8;
const CAP_STILL = 1e-5;
/** So viel Änderung (V) darf ein Schritt haben, der die Kurve überspringt */
const CAP_SKIP = 0.05;
/** `skip`: 0 = Kurve aufgelöst, sonst Faktor, um den der Schritt kleiner werden muss */
interface CapStep { h: number; capV: Map<string, number>; v: Array<number | null>; err: number; dv: number; skip: number; ledOn: Set<string> }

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
  private checks: Problem[] = [];
  /** Sprache, in der `checks` steht */
  private checksLang: Lang | null = null;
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
  /** Schrittweite der Zeitrechnung in s (passt sich an), Eingaben seit capT und Netzspannungen bei capT */
  private capH = CAP_STEP;
  private capInp: SolveInput | null = null;
  private capNet: Array<number | null> = [];
  /** vorausgerechnete nächste Schritte ab capT; gelten, solange sich an den Eingaben nichts ändert */
  private ahead: CapStep[] = [];
  // TLC555 (seit 0.22.0): Flipflop, zugleich Ausgang und (umgekehrt) Entladeschalter; Takt am Ausgang für den Summer
  private t555 = new Map<string, { q: boolean; pwm: PwmTrack }>();
  private queueDue = Infinity;
  // Aktoren (seit 0.22.0). Motor: Gegenspannung e (V), Umdrehungen; Schrittmotor: Stellung in Halbschritten
  private mot = new Map<string, { e: number; rev: number; revView: number; still: boolean }>();
  private motT = 0;
  private motDue = Infinity;
  private stp = new Map<string, { pos: number; pat: number; at: number; wait: boolean; last: number; f: number; lost: number; lostF: number }>();
  private stpDue = Infinity;
  /** Transistor überlastet: letzter Zeitpunkt, Zeitpunkt und Wert der letzten Spitze (Warnung bleibt kurz stehen, sonst flackert sie bei PWM) */
  private tOver = new Map<string, [number, number, number]>();
  /** Transistor schaltet im Takt (für den Summer) */
  private tPwm = new Map<string, PwmTrack & { on: boolean }>();
  /** Ultraschall: Trig ist HIGH seit … (Zyklen) */
  private trigAt = new Map<string, number>();
  // Spannungsverlauf aller Netze für Messspitzen (seit 0.22.0)
  private trace: number[] = [];
  private traceLast: Array<number | null> = [];
  private traceEpoch = 0;
  /** Eingang liegt seit … (Zyklen) zwischen V_IL und V_IH */
  private midSince = new Map<string, number>();
  // Bausteine
  private sr = new Map<string, { shift: number; out: number; prevSh: boolean; prevSt: boolean }>();
  // SPI-Bausteine (seit 0.24.0)
  private h165 = new Map<string, Hc165>();
  private mcp = new Map<string, Mcp3008>();
  private mx = new Map<string, Max7219>();
  // Logikbausteine 74HC (seit 0.34.0): Baustein, Netz je Eingang und Ausgang
  private readonly logik: Array<{ p: AufbauPart; l: Logik; net: Map<string, number> }> = [];
  /** Zyklus der Flanke, die gerade ausgewertet wird */
  private edgeAt = -1;
  // Spulen (seit 0.24.0): Fehlergrenze, Pins außerhalb der erlaubten Spannung und Spulen über I_DC: [Zeitpunkt, größter Wert]
  private readonly hasCoil: boolean;
  private readonly tol: number;
  private over = new Map<string, [number, number]>();
  private pcf = new Map<string, { latch: number; dev: I2cDevice; attached: boolean }>();
  // I2C-Sensoren (seit 0.23.0); sensDue = Ende der nächsten Messung eines LM75 (Ausgang OS)
  private lm75 = new Map<string, Lm75>();
  private bh = new Map<string, Bh1750>();
  private sensDue = Infinity;
  // Uhr und EEPROMs (seit 0.23.0); beim DS3231 sitzt ein AT24C32 mit auf dem Modul
  private rtc = new Map<string, Ds3231>();
  private eep = new Map<string, Eeprom>();
  // WLAN-Module (seit 0.35.0): Modell, Netze, Netz am Empfangsanschluss 6; Leitungen ohne weitere Bauteile brauchen keine Neuberechnung
  private wlan = new Map<string, { esp: EspAt; sim: () => SimNet; real: RealNet | null; rx: boolean; direkt: string | null }>();
  /** Pins des Controllers, die nur mit dem Anschluss 6 eines WLAN-Moduls verbunden sind */
  private readonly wlanTx = new Map<string, string>();
  private readonly echt: Set<string>;
  private broker = new MqttBroker();
  private lcd = new Map<string, { hd: Hd44780; latch: number; dev: I2cDevice; attached: boolean }>();

  constructor(opts: { clockHz: number; config: AufbauConfig; pins: PinConfigs; i2c?: () => Stm32C031I2cModel | null;
    /** Inhalt der EEPROMs, überdauert Reset, neues Programm und Bearbeiten des Aufbaus */
    eeprom?: (id: string, size: number) => Uint8Array;
    /** Zugang zum echten Netz (nur VS Code) und Module, die ihn benutzen; der Umschalter überdauert Reset, neues Programm und Bearbeiten */
    netz?: NetPort | null; echt?: Set<string> }) {
    this.clockHz = opts.clockHz;
    this.hasCoil = opts.config.bauteile.some((p) => p.typ === 'spule');
    this.hasCaps = this.hasCoil || opts.config.bauteile.some((p) => p.typ === 'kondensator');
    this.tol = this.hasCoil ? COIL_TOL : CAP_TOL;
    this.cfg = opts.config;
    this.circuit = buildCircuit(opts.config);
    this.pinCfg = opts.pins;
    this.i2c = opts.i2c ?? (() => null);
    this.ownedPins = [...this.circuit.mcuPins];
    this.watchPins = [...this.circuit.mcuPins];
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'hc595') this.sr.set(p.id, { shift: 0, out: 0, prevSh: false, prevSt: false });
      if (LOGIK_TYPES.includes(p.typ)) {
        const l = new Logik(p.typ);
        this.logik.push({ p, l, net: new Map([...l.ein, ...logikAus(p.typ)].map((q) => [q, this.circuit.netOf.get(this.node(p, q))!])) });
      }
      if (p.typ === 'hc165') this.h165.set(p.id, new Hc165());
      if (p.typ === 'mcp3008') this.mcp.set(p.id, new Mcp3008());
      if (p.typ === 'max7219') this.mx.set(p.id, new Max7219());
      if (p.typ === 'tlc555') this.t555.set(p.id, { q: false, pwm: { lastRise: -1, lastFall: -1, period: 0, high: 0 } });
      if (p.typ === 'pcf8574') {
        const st = { latch: 0xff, attached: false, dev: null as unknown as I2cDevice };
        st.dev = { address: 0x20, write: (b) => { st.latch = b & 0xff; this.update(); return true; }, read: () => { this.update(); return this.pcfPins(p); } };
        this.pcf.set(p.id, st);
      }
      if (p.typ === 'lcd1602') {
        const st = { hd: new Hd44780(), latch: 0xff, attached: false, dev: null as unknown as I2cDevice };
        st.dev = { address: i2cAddr(p, 0x27), write: (b) => { st.latch = b & 0xff; st.hd.write(b); return true; }, read: () => st.latch };
        this.lcd.set(p.id, st);
      }
      if (p.typ === 'lm75') {
        const s = new Lm75(i2cAddr(p, 0x48), () => this.now() / this.clockHz, (os) => { this.planSensors(); if (os) this.update(); });
        this.lm75.set(p.id, s);
      }
      if (p.typ === 'bh1750') this.bh.set(p.id, new Bh1750(() => this.now() / this.clockHz));
      const sek = (): number => this.now() / this.clockHz, mem = opts.eeprom ?? ((_id: string, size: number) => new Uint8Array(size).fill(0xff));
      if (p.typ === 'ds3231') {
        const c = new Ds3231(p.eig.startzeit, sek, (int) => { this.planSensors(); if (int) this.update(); });
        const sqw = this.circuit.netOf.get(this.node(p, 'SQW'));
        c.sqwUsed = [...this.circuit.netOf].filter(([, x]) => x === sqw).length > 1;
        c.temp = dsGrad(num(p.eig.temperatur, 20));
        this.rtc.set(p.id, c);
        this.eep.set(p.id, new Eeprom(0x57, AT24C32, mem(p.id, AT24C32.size), sek));
      }
      if (p.typ === 'at24c02') this.eep.set(p.id, new Eeprom(0x50, AT24C02, mem(p.id, AT24C02.size), sek));
    }
    this.echt = opts.echt ?? new Set();
    for (const p of this.cfg.bauteile) if (p.typ === 'wlan') this.addWlan(p, opts.netz ?? null);
    this.initParts();
  }

  /** WLAN-Modul mit simuliertem Netz (ein Broker für alle Module) und, wenn vorhanden, echtem Netz */
  private addWlan(p: AufbauPart, netz: NetPort | null): void {
    const now = (): number => this.now(), sek = (): number => now() / this.clockHz;
    const sim = (): SimNet => {
      const n = new SimNet(this.broker, { id: p.id, name: p.id, role: 'NUCLEO', known: (_h, port) => port === 1883, now: sek });
      n.esp = st.esp;
      n.onLost = (t) => { st.esp.later(t, () => st.esp.mqttLost()); };
      return n;
    };
    const real = netz ? new RealNet(netz, sek) : null;
    // Hängen an 7 nur Steckbrett und ein Pin des Controllers, geht die Flanke ohne Rechnung an den Pin
    // (ebenso von einem Pin zum Anschluss 6). Sonst käme das Modul bei 115200 Baud nicht mit.
    const allein = (q: string): string | null => {
      const n = this.circuit.netOf.get(this.node(p, q)), an = [...this.circuit.netOf].filter(([k, x]) => x === n && k !== this.node(p, q)).map(([k]) => k), mcu = an.filter((k) => k.startsWith('MCU:'));
      const rest = an.some((k) => !k.startsWith('MCU:') && !k.startsWith('Platine:') && !['steckbrett', 'verteiler'].includes(this.cfg.bauteile.find((b) => b.id === k.split(':')[0])?.typ ?? ''));
      return mcu.length === 1 && !rest && !this.hasCaps ? mcu[0].slice(4) : null;
    };
    const n7 = this.circuit.netOf.get(this.node(p, '7')), tx = allein('6');
    if (tx !== null) this.wlanTx.set(tx, p.id);
    const st = { sim, real, rx: true, direkt: allein('7'), esp: null as unknown as EspAt };
    const drive = (v: boolean): void => {
      if (this.closed.get(p.id + ':T') === !v) return;
      this.closed.set(p.id + ':T', !v);
      if (this.busy) return;
      const pin = st.direkt, r = this.last, i = pin === null ? -1 : this.circuit.mcuPins.indexOf(pin);
      if (pin !== null && r && this.io && i >= 0 && !this.lastCfg[i]?.driven && r.external.has(pin)) {
        const u = v ? VDD : 0;
        r.v[n7!] = u; r.pinVoltage.set(pin, u); r.external.set(pin, v); this.record(now(), r.v);
        if (this.driven.get(pin) !== v) { this.driven.set(pin, v); this.io.drive(pin, v); }
      } else this.update();
    };
    st.esp = new EspAt({ clockHz: this.clockHz, now, drive, planned: () => this.setDue(), net: null as unknown as EspNet });
    st.esp.net = real && this.echt.has(p.id) ? real : sim();
    if (real) real.esp = st.esp;
    this.wlan.set(p.id, st);
  }
  /** Versorgung des WLAN-Moduls: 5V ab 3,6 V (Regler auf dem Modul) oder 3V3 direkt */
  private wlanOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): '5V' | '3V3' | null {
    const g = this.netV(r, this.node(p, 'GND')), a = this.netV(r, this.node(p, '5V')), b = this.netV(r, this.node(p, '3V3'));
    if (g === null || Math.abs(g) > 0.5) return null;
    return a !== null && a >= 3.6 ? '5V' : b !== null && b >= 3 ? '3V3' : null;
  }
  /** Versorgung und Pegel an 6 an die Module weitergeben */
  private wlanLines(r: SolveResult, now: number): void {
    for (const p of this.cfg.bauteile) {
      const w = this.wlan.get(p.id);
      if (!w) continue;
      w.esp.setPower(this.wlanOn(r, p) !== null);
      const u = this.netV(r, this.node(p, '6')), hi = u === null || u >= VDD / 2;   // offen: Pull-up im Modul
      if (hi !== w.rx) { w.rx = hi; w.esp.edge(hi, this.edgeAt >= 0 ? this.edgeAt : now); }
    }
  }

  /** Motoren bis `now` fortschreiben; der Strom gilt seit der letzten Rechnung */
  private advanceMotors(now: number): void {
    const dt = Math.max(0, now - this.motT) / this.clockHz;
    this.motT = now;
    for (const [id, m] of this.mot) {
      const e0 = m.e;
      if (!m.still) {
        m.e += this.motorAcc(m.e, this.last?.branchI.get(id) ?? 0) * dt;
        if (e0 !== 0 && m.e * e0 < 0) m.e = 0;   // Reibung hält an, dreht nicht zurück
      }
      m.rev += ((e0 + m.e) / 2 / MOT_KE / 60) * dt;
    }
  }
  /** Änderung der Gegenspannung (V/s) aus Strom minus Reibung und Flügel */
  private motorAcc(e: number, i: number): number {
    if (e === 0 && Math.abs(i) <= MOT_ISTART) return 0;
    const dir = Math.sign(e) || Math.sign(i);
    return (MOT_R / MOT_TAU) * (i - dir * (MOT_I0 + MOT_KF * e * e));
  }

  /** Spulenmuster der Schrittmotoren lesen; ein neues Muster wirkt erst, wenn es kurz ansteht */
  private coils(r: SolveResult, now: number): void {
    for (const p of this.cfg.bauteile) {
      if (p.typ !== 'schrittmotor') continue;
      const s = this.stp.get(p.id)!, pat = this.stepOn(r, p) === null ? 0 : this.coilPat(r, p);
      for (let k = 0; k < 4; k++) this.ledLevel.set(`${p.id}:${k + 1}`, (pat >> k) & 1);
      if (pat === s.pat) continue;
      s.pat = pat; s.at = now; s.wait = true;
    }
    this.stepDue();
  }
  private stepDue(): void {
    this.stpDue = Infinity;
    for (const s of this.stp.values()) if (s.wait) this.stpDue = Math.min(this.stpDue, s.at + Math.round(ST_SETTLE * this.clockHz));
    this.setDue();
  }
  private runSteps(now: number): void {
    for (const s of this.stp.values()) {
      if (!s.wait || now < s.at + Math.round(ST_SETTLE * this.clockHz)) continue;
      s.wait = false;
      const ph = coilPhase(s.pat);
      if (ph === null) continue;
      const d = ((((ph - s.pos) % 8) + 12) % 8) - 4;   // −4 … 3; −4 = genau gegenüber, dorthin zieht nichts
      const f = s.last < 0 ? 0 : this.clockHz / Math.max(1, s.at - s.last);
      s.last = s.at;
      if (d === 0) continue;
      if (f > 1.05 * Math.max(ST_FSTART, Math.min(ST_FMAX, s.f * 1.25))) { s.f = 0; s.lost = now; s.lostF = f; continue; }
      s.f = f;
      if (d !== -4) s.pos += d;
    }
    this.stepDue();
  }
  /** Versorgungsspannung der Treiberplatine, null = zu wenig */
  private stepOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): number | null { const v = this.powered(r, p, '+', '-'); return v !== null && v >= 4 ? v : null; }
  private coilPat(r: Pick<SolveResult, 'v'>, p: AufbauPart): number {
    let x = 0;
    for (let k = 0; k < 4; k++) if ((this.netV(r, this.node(p, 'IN' + (k + 1))) ?? 0) >= ULN_VON) x |= 1 << k;
    return x;
  }
  /** DRV8833: null = nicht versorgt, sonst wach? (EEP HIGH) */
  private drvOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): boolean | null {
    const v = this.powered(r, p);
    return v === null || v < DRV_VMIN ? null : this.hi(r, this.node(p, 'EEP'));
  }
  /** Zweige der Aktoren: Motorwicklungen, Schalter der H-Brücken, Spulen */
  private branches(r: Pick<SolveResult, 'v'> | null): Branch[] {
    const out: Branch[] = [];
    for (const p of this.cfg.bauteile) {
      const n = (q: string): string => this.node(p, q);
      if (p.typ === 'motor') out.push({ id: p.id, a: n('1'), b: n('2'), u: this.mot.get(p.id)!.e, G: 1 / MOT_R });
      if (p.typ === 'schrittmotor' && r && this.stepOn(r, p) !== null) {
        const pat = this.coilPat(r, p);
        for (let k = 0; k < 4; k++) if ((pat >> k) & 1) out.push({ id: `${p.id}:${k + 1}`, a: n('+'), b: n('-'), u: ULN_VCE, G: 1 / ST_RCOIL });
      }
      if (p.typ === 'max7219' && r) {   // mittlerer Strom der Matrix
        const vcc = this.maxOn(r, p);
        if (vcc !== null) out.push({ id: p.id, a: n('VCC'), b: n('GND'), u: 0, G: this.mx.get(p.id)!.current() / vcc });
      }
      if (p.typ === 'drv8833' && r && this.drvOn(r, p)) for (const k of [1, 3]) {
        const a = this.hi(r, n('IN' + k)), b = this.hi(r, n('IN' + (k + 1)));
        if (!a && !b) continue;   // Leerlauf: alle vier Schalter offen
        for (const [q, on] of [[k, a && !b], [k + 1, b && !a]] as const) out.push(on ? { id: `${p.id}:H${q}`, a: n('VCC'), b: n('OUT' + q), u: 0, G: 1 / DRV_RH } : { id: `${p.id}:L${q}`, a: n('OUT' + q), b: n('GND'), u: 0, G: 1 / DRV_RL });
      }
    }
    return out;
  }

  private initParts(): void {
    this.closed.clear(); this.pos.clear(); this.held.clear(); this.queue = []; this.trigAt.clear();
    this.light.clear(); this.temp.clear();
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'taster') this.closed.set(p.id, false);
      if (p.typ === 'reed') this.closed.set(p.id, !!p.eig.magnet);
      if (p.typ === 'schalter') this.closed.set(p.id, Number(p.eig.stellung) === 1);
      if (p.typ === 'dip8') for (let n = 1; n <= 8; n++) this.closed.set(`${p.id}:${n}`, dipStart(p, n));
      if (p.typ === 'tastatur') for (let n = 0; n < 16; n++) this.closed.set(`${p.id}:${n}`, false);
      if (p.typ === 'rfid') { this.closed.set(p.id + ':D', false); this.pos.set(p.id, 0); }
      if (p.typ === 'wlan') this.closed.set(p.id + ':T', false);
      if (p.typ === 'endschalter') this.closed.set(p.id, !!p.eig.betaetigt);
      if (p.typ === 'gabel' || p.typ === 'pir') this.closed.set(p.id, false);
      if (p.typ === 'drehgeber') { this.pos.set(p.id, 0); for (const q of ['CLK', 'DT', 'SW']) this.closed.set(`${p.id}:${q}`, false); }
      if (p.typ === 'ultraschall') this.pos.set(p.id, usCm(p.eig.abstand));
      if (p.typ === 'poti') this.pos.set(p.id, Math.min(100, Math.max(0, num(p.eig.start, 50))) / 100);
      if (p.typ === 'ldr') this.light.set(p.id, Math.min(100, Math.max(0, num(p.eig.hell, 50))) / 100);
      if (p.typ === 'tmp36' || p.typ === 'ntc') this.temp.set(p.id, Math.min(125, Math.max(-40, num(p.eig.temperatur, 20))));
      if (p.typ === 'lm75') { const s = this.lm75.get(p.id)!; s.power(false); s.temp = lm75Grad(num(p.eig.temperatur, 20)); this.temp.set(p.id, s.temp); }
      if (p.typ === 'bh1750') { const s = this.bh.get(p.id)!; s.power(false); s.lux = bhLux(num(p.eig.lux, 300)); this.light.set(p.id, s.lux); }
    }
    for (const c of this.rtc.values()) c.rebase();
    for (const e of this.eep.values()) e.restart();
    this.sensDue = Infinity;
    this.mot.clear(); this.stp.clear(); this.tPwm.clear(); this.tOver.clear();
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'motor') this.mot.set(p.id, { e: 0, rev: 0, revView: 0, still: true });
      if (p.typ === 'schrittmotor') this.stp.set(p.id, { pos: 0, pat: 0, at: 0, wait: false, last: -1, f: 0, lost: -1, lostF: 0 });
      if (p.typ === 'bc547') this.tPwm.set(p.id, { on: false, lastRise: -1, lastFall: -1, period: 0, high: 0 });
    }
    this.closed.set('B1', false);
    for (const s of this.sr.values()) { s.shift = 0; s.out = 0; s.prevSh = false; s.prevSt = false; }
    for (const s of [...this.h165.values(), ...this.mcp.values(), ...this.mx.values()]) s.reset();
    for (const { l } of this.logik) l.reset();
    this.over.clear();
    for (const s of this.t555.values()) { s.q = false; s.pwm = { lastRise: -1, lastFall: -1, period: 0, high: 0 }; }
    for (const s of this.pcf.values()) s.latch = 0xff;
    for (const s of this.lcd.values()) { s.latch = 0xff; s.hd.reset(); }
  }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void {
    const bus = this.i2c();
    for (const s of [...this.pcf.values(), ...this.lcd.values(), ...this.lm75.values(), ...this.bh.values(), ...this.rtc.values(), ...this.eep.values()]) { if (s.attached && bus) bus.detachDevice(s.dev); s.attached = false; }
    if (this.io) for (const pin of this.circuit.mcuPins) this.io.drive(pin, null);
    this.io = null;
    for (const w of this.wlan.values()) w.esp.net.drop();
  }
  reset(): void {
    this.initParts();
    this.driven.clear(); this.lv.clear();
    this.ledOn.clear(); this.ledAcc.clear(); this.ledLevel.clear(); this.pwm.clear();
    const now = this.io ? this.io.now() : 0;
    this.ledSince = now; this.viewSince = now;
    this.capV.clear(); this.capT = now; this.capDue = Infinity; this.midSince.clear();
    this.capH = CAP_STEP; this.capInp = null; this.capNet = []; this.ahead = [];
    this.trace = []; this.traceLast = []; this.traceEpoch++;
    this.queueDue = Infinity; this.motT = now; this.motDue = Infinity; this.stpDue = Infinity; this.last = null; this.setDue();
    if (this.wlan.size) {
      this.broker = new MqttBroker();
      this.broker.onDeliver = (to, topic, payload, _q, _r, t) => { const w = this.wlan.get(to); w?.esp.later(t, () => w.esp.mqttIn(topic, payload)); };
      for (const [id, w] of this.wlan) { w.rx = true; w.esp.net.drop(); w.esp.net = w.real && this.echt.has(id) ? w.real : w.sim(); w.esp.reset(); w.esp.edge(true, now); }
    }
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
        this.trace.push(Math.round(t), n, x === null ? TRACE_OPEN : Math.round(x * 1000) / 1000);
      }
    }
    if (this.trace.length > TRACE_MAX * 4) this.trace.splice(0, this.trace.length - TRACE_MAX * 3);   // in Blöcken kürzen
  }
  private netV(r: Pick<SolveResult, 'v'>, node: string): number | null { const n = this.circuit.netOf.get(node); return n === undefined ? null : r.v[n]; }
  private hi(r: Pick<SolveResult, 'v'>, node: string): boolean { return (this.netV(r, node) ?? 0) >= VDD / 2; }
  /** Baustein versorgt? (VCC ≥ 2 V, GND bei 0 V) */
  private powered(r: Pick<SolveResult, 'v'>, p: AufbauPart, vcc = 'VCC', gnd = 'GND'): number | null {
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
  private extras(r: Pick<SolveResult, 'v'> | null): ExtraSource[] {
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
      if (p.typ === 'hc165') {
        const vcc = this.powered(r, p), q7 = this.h165.get(p.id)!.q7;
        if (vcc === null) continue;
        out.push({ node: this.node(p, 'Q7'), V: q7 ? vcc : 0, G: 1 / 50 }, { node: this.node(p, '/Q7'), V: q7 ? 0 : vcc, G: 1 / 50 });
      }
      if (p.typ === 'mcp3008') {
        const vdd = this.mcpOn(r, p), d = this.mcp.get(p.id)!.dout;
        if (vdd !== null && d !== null) out.push({ node: this.node(p, 'DOUT'), V: d ? vdd : 0, G: 1 / 100 });
      }
      if (p.typ === 'max7219') {
        const vcc = this.maxOn(r, p);
        if (vcc !== null) out.push({ node: this.node(p, 'DOUT'), V: this.mx.get(p.id)!.dout ? vcc : 0, G: 1 / 250 });
      }
      if (p.typ === 'hct125') {
        const vcc = this.hctOn(r, p);
        if (vcc !== null) for (let k = 1; k <= 4; k++) if (!this.above(r, p, k + 'OE', HCT_VIH)) out.push({ node: this.node(p, k + 'Y'), V: this.above(r, p, k + 'A', HCT_VIH) ? vcc : 0, G: 1 / 50 });
      }
      if (p.typ === 'tlc555') {
        const vdd = this.powered(r, p, 'VDD');
        if (vdd === null) continue;
        const q = this.t555.get(p.id)!.q;
        out.push({ node: this.node(p, 'CONT'), V: (2 / 3) * vdd, G: 1 / T555_RCONT });
        out.push({ node: this.node(p, 'OUT'), V: q ? vdd : 0, G: 1 / (q ? t555Roh(vdd) : T555_ROL) });
        if (!q) out.push({ node: this.node(p, 'DISCH'), V: 0, G: 1 / T555_RDIS });
      }
      if (p.typ === 'rfid') {
        const v = this.rfidOn(r, p);
        if (v !== null) {
          const low = !!this.closed.get(p.id + ':D');
          out.push({ node: this.node(p, 'D0'), V: low ? 0 : v, G: 1 / 100 }, { node: this.node(p, 'D1'), V: low ? v : 0, G: 1 / 100 },
            { node: this.node(p, 'TIR'), V: this.pos.get(p.id) ? v : 0, G: 1 / 3300 });
        }
      }
      if (p.typ === 'wlan') {
        const an = this.wlanOn(r, p);
        if (an) out.push({ node: this.node(p, '7'), V: this.closed.get(p.id + ':T') ? 0 : VDD, G: 1 / 50 });
        if (an === '5V') out.push({ node: this.node(p, '3V3'), V: VDD, G: 1 });
      }
      const sv = this.sensorOn(r, p);
      if (sv !== null) {
        const on = !!this.closed.get(p.id);
        // Gabellichtschranke: LM393 mit offenem Kollektor und Pull-up; frei = LOW
        if (p.typ === 'gabel') out.push(on ? { node: this.node(p, 'DO'), V: sv, G: 1 / R_MODUL } : { node: this.node(p, 'DO'), V: 0, G: 1 / 50 });
        if (p.typ === 'pir') out.push({ node: this.node(p, 'OUT'), V: on ? 3.3 : 0, G: 1 / 1000 });
        if (p.typ === 'ultraschall') out.push({ node: this.node(p, 'Echo'), V: this.closed.get(p.id + ':E') ? sv : 0, G: 1 / 100 });
      }
      if (p.typ === 'lm75' && this.powered(r, p) !== null && this.lm75.get(p.id)!.osLow) out.push({ node: this.node(p, 'OS'), V: 0, G: 1 / 100 });
      if (p.typ === 'ds3231' && this.powered(r, p) !== null && this.rtc.get(p.id)!.intLow) out.push({ node: this.node(p, 'SQW'), V: 0, G: 1 / 100 });
      if (p.typ === 'pcf8574') {
        const s = this.pcf.get(p.id)!;
        const vcc = this.powered(r, p);
        if (vcc === null) continue;
        for (let i = 0; i < 8; i++) out.push((s.latch >> i) & 1 ? { node: this.node(p, 'P' + i), V: vcc, G: 1 / 33_000 } : { node: this.node(p, 'P' + i), V: 0, G: 1 / 20 });
      }
    }
    for (const { p, l } of this.logik) if (l.vcc !== null) for (const [q, on] of l.out) out.push({ node: this.node(p, q), V: on ? l.vcc : 0, G: 1 / HC_ROUT });
    return out;
  }

  /** Versorgung des RFID-Lesers: 2,8 … 5 V und RES an VCC, sonst null */
  private rfidOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): number | null {
    const v = this.powered(r, p), res = this.netV(r, this.node(p, 'RES'));
    return v !== null && v >= 2.8 && res !== null && res >= 0.7 * v ? v : null;
  }
  /** Logikbausteine einmal auswerten (`logik.ts`); true = noch nicht fertig, die Schaltung neu rechnen */
  private flipLogik(v: Array<number | null>, t: number): boolean {
    if (!this.logik.length) return false;
    const neu = new Set<number>(), r = { v };
    let chg = false;
    for (const { p, l, net } of this.logik) {
      const vcc = this.powered(r, p), an = l.vcc !== null, u = (q: string): number | null => v[net.get(q)!];
      l.power(vcc !== null && vcc >= HC_VMIN ? vcc : null, u);
      if ((l.vcc !== null) !== an) chg = true;
    }
    for (const { l, net } of this.logik) for (const q of l.flipflops((x) => v[net.get(x)!], t)) { neu.add(net.get(q)!); chg = true; }
    for (const { l, net } of this.logik) if (l.gatter((x) => v[net.get(x)!], t, (x) => neu.has(net.get(x)!), (x) => neu.add(net.get(x)!))) chg = true;
    return chg;
  }
  /** Bausteine mit eigenem Zustand nachführen; true = mindestens einer gekippt */
  private flip(v: Array<number | null>, t: number): boolean { const a = this.flip555(v, t), b = this.flipLogik(v, t); return a || b; }

  private mcpOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): number | null { const v = this.powered(r, p, 'VDD', 'DGND'); return v !== null && v >= MCP_VMIN ? v : null; }
  /** Eingang mit eigener Schaltschwelle in V */
  private above(r: Pick<SolveResult, 'v'>, p: AufbauPart, pin: string, vih: number): boolean { return (this.netV(r, this.node(p, pin)) ?? 0) >= vih; }
  private maxOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): number | null { const v = this.powered(r, p); return v !== null && v >= MAX_VMIN ? v : null; }
  private hctOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): number | null { const v = this.powered(r, p); return v !== null && v >= HCT_VMIN ? v : null; }
  /** Versorgungsspannung der Sensormodule (seit 0.22.0); null = arbeitet nicht (HC-SR501 ab 4,5 V, die anderen ab 3 V) */
  private sensorOn(r: Pick<SolveResult, 'v'>, p: AufbauPart): number | null {
    if (p.typ !== 'gabel' && p.typ !== 'pir' && p.typ !== 'ultraschall') return null;
    const v = this.powered(r, p);
    return v !== null && v >= (p.typ === 'pir' ? 4.5 : 3) ? v : null;
  }
  /** Schaltvorgänge vormerken (nach Zeit sortiert) */
  private plan(ev: Array<{ at: number; id: string; closed: boolean }>): void {
    this.queue.push(...ev);
    this.queue.sort((a, b) => a.at - b.at);
    this.queueDue = this.queue.length ? this.queue[0].at : Infinity;
    this.setDue();
  }
  /** Ultraschall: Trig mindestens 10 µs HIGH, bei der fallenden Flanke beginnt die Messung (während einer Messung nicht) */
  private trigger(r: SolveResult, now: number): void {
    for (const p of this.cfg.bauteile) {
      if (p.typ !== 'ultraschall') continue;
      const hi = this.sensorOn(r, p) !== null && this.hi(r, this.node(p, 'Trig')), at = this.trigAt.get(p.id);
      if (hi) { if (at === undefined) this.trigAt.set(p.id, now); continue; }
      if (at === undefined) continue;
      this.trigAt.delete(p.id);
      const id = p.id + ':E';
      if (now - at < US_TRIG * 0.95 * this.clockHz || this.closed.get(id) || this.queue.some((e) => e.id === id)) continue;
      const t = now + Math.round(US_DELAY * this.clockHz);
      this.plan([{ at: t, id, closed: true }, { at: t + Math.round(this.pos.get(p.id)! * US_S_PER_CM * this.clockHz), id, closed: false }]);
    }
  }

  private t555In(v: Array<number | null>, p: AufbauPart): T555In | null {
    const vdd = this.powered({ v }, p, 'VDD');
    if (vdd === null) return null;
    const u = (pin: string): number | null => this.netV({ v }, this.node(p, pin));
    return { vdd, reset: u('RESET'), trig: u('TRIG'), thres: u('THRES'), cont: u('CONT') };
  }
  /** Flipflops der TLC555 nachführen; true = mindestens eines gekippt */
  private flip555(v: Array<number | null>, t: number): boolean {
    let changed = false;
    if (this.t555.size) for (const p of this.cfg.bauteile) {
      if (p.typ !== 'tlc555') continue;
      const s = this.t555.get(p.id)!, u = this.t555In(v, p);
      const q = u !== null && t555Next(s.q, u);
      if (q === s.q) continue;
      s.q = q; changed = true;
      if (q) { if (s.pwm.lastRise >= 0) s.pwm.period = t - s.pwm.lastRise; s.pwm.lastRise = t; }
      else { if (s.pwm.lastRise >= 0) s.pwm.high = t - s.pwm.lastRise; s.pwm.lastFall = t; }
    }
    return changed;
  }

  /**
   * Schaltschwellen, die zwischen zwei Rechenpunkten überschritten werden: Abstand zur Schwelle (V), positiv = überschritten.
   * TLC555-Komparatoren und Digitaleingänge des Controllers.
   */
  private margins(v: Array<number | null>): number[] {
    const out: number[] = [];
    if (this.t555.size) for (const p of this.cfg.bauteile) {
      if (p.typ !== 'tlc555') continue;
      const u = this.t555In(v, p), q = this.t555.get(p.id)!.q;
      if (!u) { out.push(-1, -1); continue; }
      const cont = u.cont ?? (2 / 3) * u.vdd, rst = u.reset ?? 0;
      out.push(q ? T555_RESET - rst : -1);
      if (rst < T555_RESET) out.push(q ? 1 : rst - T555_RESET);
      else if (!q) out.push(u.trig === null ? -1 : cont / 2 - u.trig);
      else out.push(u.thres === null || (u.trig !== null && u.trig < cont / 2) ? -1 : u.thres - cont);
    }
    for (const { l, net } of this.logik) for (const q of l.ein) out.push(l.margin(q, v[net.get(q)!]));
    this.circuit.mcuPins.forEach((pin) => {
      const prev = this.driven.get(pin), x = v[this.circuit.netOf.get('MCU:' + pin)!];
      out.push(typeof prev !== 'boolean' || x === null ? -1 : prev ? V_SW_DN - x : x - V_SW_UP);
    });
    return out;
  }

  /** Ein Schritt h (s) der Kondensatorspannungen: ganzer Schritt und zwei halbe (Rückwärts-Euler), daraus extrapoliert */
  private capSolve(inp: SolveInput, capV: Map<string, number>, h: number): CapStep {
    const a = solve(this.circuit, { ...inp, capV, dt: h, lite: true }, this.ledOn);
    const m = solve(this.circuit, { ...inp, capV, dt: h / 2, lite: true }, a.ledOn);
    const b = solve(this.circuit, { ...inp, capV: m.capV, dt: h / 2, lite: true }, m.ledOn);
    let err = 0, dv = 0, top = 0, skip = 0;
    const next = new Map<string, number>();
    for (const [id, x] of b.capV) {
      const y = a.capV.get(id)!, z = 2 * x - y, x0 = capV.get(id) ?? 0;
      next.set(id, z); err = Math.max(err, Math.abs(x - y)); dv = Math.max(dv, Math.abs(z - x0)); top = Math.max(top, Math.abs(z));
      // Viel größer als die Zeitkonstante: Ganzer und halbe Schritte liefern denselben Endwert, der Fehler scheint klein, aber die
      // Kurve ist übersprungen – Flanken kämen bei τ < 50 µs mehrfach zu spät (bis 0.26.0). Kennzeichen: Der erste halbe Schritt
      // bringt schon fast die ganze Änderung (aufgelöst: etwa die Hälfte). Daraus folgt auch h/τ und die passende Weite.
      const half = m.capV.get(id)! - x0, r = (x - x0) / half - 1;
      if (this.hasCoil || Math.abs(x - x0) < CAP_SKIP || !(r < 0.35)) continue;
      const ratio = 2 * (1 / Math.max(r, 1e-9) - 1), top0 = Math.abs(half) / (1 - Math.max(0, r));
      const f = Math.min(0.5, Math.sqrt(4 * this.tol / top0) / ratio);
      skip = skip ? Math.min(skip, f) : f;
    }
    if (this.hasCoil && top > 1) err /= top;   // Fehlergrenze ab 1 V relativ zur Höhe (etwa 60 Schritte je Periode)
    const v = b.v.map((x, n) => { const y = a.v[n]; return x === null || y === null ? x : 2 * x - y; });
    return { h, capV: next, v, err, dv, skip, ledOn: b.ledOn };
  }

  /** Schritt ab `capV` mit passender Weite, höchstens `max` (s); endet knapp hinter der ersten überschrittenen Schwelle */
  private capNext(inp: SolveInput, capV: Map<string, number>, v0: Array<number | null>, max: number): CapStep {
    let s: CapStep;
    for (let h = Math.min(this.capH, max); ; ) {
      s = this.capSolve(inp, capV, h);
      if ((s.err <= this.tol && !s.skip) || h <= 1e-8) break;
      h = Math.max(1e-8, h * (s.skip || Math.max(0.2, 0.9 * Math.sqrt(this.tol / s.err))));
      this.capH = h;
    }
    if (s.h >= this.capH * 0.999) this.capH = Math.min(CAP_MAX, s.h * Math.min(2, 0.9 * Math.sqrt(this.tol / Math.max(s.err, 1e-9))));
    // erste Schwelle: Zeitpunkt mit der Regula falsi eingrenzen, Ziel 0,2 mV dahinter
    const m0 = this.margins(v0);
    let lo = 0, mlo = m0;
    for (let k = 0; k < 8; k++) {
      const m = this.margins(s.v);
      let x = 1, most = 0;
      m.forEach((b, i) => {
        if (m0[i] >= 0 || b <= 0) return;
        most = Math.max(most, b); x = Math.min(x, (2e-4 - mlo[i]) / (b - mlo[i]));
      });
      if (most <= 4e-4) break;                    // nichts überschritten oder nah genug dahinter
      const h = lo + (s.h - lo) * Math.max(0, x);
      if (h <= 1e-9 || s.h - h < 1e-9) break;
      const c = this.capSolve(inp, capV, h), mc = this.margins(c.v);
      if (mc.some((b, i) => m0[i] < 0 && b > 0)) s = c; else { lo = h; mlo = mc; }
    }
    return s;
  }

  /** Spitzen an Port-Pins und zu hohe Spulenströme merken, die Warnung bleibt kurz stehen */
  private watch(t: number, v: Array<number | null>, capV: Map<string, number>): void {
    const mark = (k: string, x: number): void => { const o = this.over.get(k); this.over.set(k, [t, o && t - o[0] < 0.5 * this.clockHz && Math.abs(o[1]) > Math.abs(x) ? o[1] : x]); };
    for (const m of this.circuit.mcuPins) { const x = v[this.circuit.netOf.get('MCU:' + m)!]; if (x !== null && (x < PIN_VMIN || x > PIN_VMAX)) mark(m, x); }
    for (const p of this.cfg.bauteile) if (p.typ === 'spule') { const i = Math.abs(capV.get(p.id + '#') ?? 0) / L_SCALE; if (i > spule(p).Imax * 1.02) mark(p.id, i); }
  }

  /** Kondensatoren mit den bis jetzt gültigen Eingaben von `capT` bis `now` fortschreiben */
  private advance(now: number): void {
    const inp = this.capInp;
    let rest = Math.max(0, now - this.capT) / this.clockHz, t = this.capT;
    if (inp) for (let k = 0; rest > 1e-9 && k < 20000; k++) {
      let s = this.ahead.length && this.ahead[0].h <= rest + 1e-9 ? this.ahead.shift()! : null;
      if (!s) this.ahead = [];
      if (!s) {
        s = this.capNext(inp, this.capV, this.capNet, rest);
        // eingeschwungen: Rest der Zeit ohne Rechnung überspringen
        if (s.h < rest && s.h >= CAP_MAX && s.dv < CAP_STILL) s.h = rest;
      }
      const t1 = t + s.h * this.clockHz, v0 = this.capNet;
      // Verlauf zwischen den Rechenpunkten für die Messspitzen auffüllen
      let dv = 0;
      s.v.forEach((x, n) => { const y = v0[n]; if (x !== null && typeof y === 'number') dv = Math.max(dv, Math.abs(x - y)); });
      const parts = Math.min(8, Math.ceil(dv / 0.03));
      for (let i = 1; i < parts; i++) this.record(t + (t1 - t) * i / parts, s.v.map((x, n) => { const y = v0[n]; return x === null || typeof y !== 'number' ? x : y + (x - y) * i / parts; }));
      this.record(t1, s.v);
      if (this.hasCoil) this.watch(t1, s.v, s.capV);
      this.capV = s.capV; this.capNet = s.v; this.ledOn = s.ledOn; t = t1; rest -= s.h;
      if (rest > 1e-9) for (let i = 0; i < 4 + 4 * this.logik.length && this.flip(this.capNet, t); i++) {
        this.ahead = [];
        inp.extra = this.extras({ v: this.capNet });
        const q = solve(this.circuit, { ...inp, capV: this.capV, dt: 1e-9, lite: true }, this.ledOn);
        this.capNet = q.v; this.ledOn = q.ledOn; this.record(t, q.v);
      }
    }
    this.capT = now;
  }

  /** Flanken an den Schieberegistern und am MCP3008 auswerten; true = Ausgänge geändert */
  private clockChips(r: SolveResult): boolean {
    let changed = false;
    for (const p of this.cfg.bauteile) {
      const H = (q: string): boolean => this.hi(r, this.node(p, q));
      if (p.typ === 'hc165') {
        let d = 0;
        for (let i = 0; i < 8; i++) if (H('D' + i)) d |= 1 << i;
        if (this.h165.get(p.id)!.step(this.powered(r, p) !== null, H('PL'), H('CP') || H('CE'), H('DS'), d)) changed = true;
      }
      if (p.typ === 'mcp3008') {
        const u = (q: string): number => (this.netV(r, this.node(p, q)) ?? 0) - (this.netV(r, this.node(p, 'AGND')) ?? 0);
        if (this.mcp.get(p.id)!.step(this.mcpOn(r, p) !== null, H('CS'), H('CLK'), H('DIN'), (k) => u('CH' + k), () => u('VREF'), this.edgeAt >= 0 ? this.edgeAt : this.now())) changed = true;
      }
      if (p.typ === 'max7219') {
        const hi = (q: string): boolean => this.above(r, p, q, MAX_VIH);
        if (this.mx.get(p.id)!.step(this.maxOn(r, p) !== null, hi('CLK'), hi('CS'), hi('DIN'), this.edgeAt >= 0 ? this.edgeAt : this.now())) changed = true;
      }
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

  /** Versorgung der I2C-Sensoren: Einschalten setzt sie zurück und startet die erste Messung */
  private sensorPower(r: SolveResult): void {
    if (!this.lm75.size && !this.bh.size && !this.rtc.size) return;
    for (const p of this.cfg.bauteile) (this.lm75.get(p.id) ?? this.bh.get(p.id) ?? this.rtc.get(p.id))?.power(this.powered(r, p) !== null);
    this.planSensors();
  }
  private planSensors(): void {
    this.sensDue = Infinity;
    for (const s of [...this.lm75.values(), ...this.rtc.values()]) if (s.due !== Infinity) this.sensDue = Math.min(this.sensDue, Math.ceil(s.due * this.clockHz));
    this.setDue();
  }

  /** I2C-Bausteine an-/abmelden (Versorgung, Verdrahtung, Adresse) */
  private busDevices(r: SolveResult): void {
    const bus = this.i2c();
    if (!bus) return;
    const mcuIn = (node: string): string[] => { const n = this.circuit.netOf.get(node); return this.circuit.mcuPins.filter((m) => this.circuit.netOf.get('MCU:' + m) === n); };
    const check = (p: AufbauPart, st: { dev: I2cDevice; attached: boolean }, ok: boolean): void => {
      if (ok) st.dev.pins = { scl: mcuIn(this.node(p, 'SCL')), sda: mcuIn(this.node(p, 'SDA')) };
      if (ok && !st.attached) { bus.attachDevice(st.dev); st.attached = true; }
      if (!ok && st.attached) { bus.detachDevice(st.dev); st.attached = false; }
    };
    for (const p of this.cfg.bauteile) {
      if (!I2C_TYPES.includes(p.typ)) continue;
      const wired = mcuIn(this.node(p, 'SDA')).some((m) => I2C_SDA.includes(m)) && mcuIn(this.node(p, 'SCL')).some((m) => I2C_SCL.includes(m));
      const ok = wired && this.powered(r, p) !== null;
      if (p.typ === 'pcf8574') {
        const st = this.pcf.get(p.id)!;
        st.dev.address = 0x20 | (this.hi(r, this.node(p, 'A0')) ? 1 : 0) | (this.hi(r, this.node(p, 'A1')) ? 2 : 0) | (this.hi(r, this.node(p, 'A2')) ? 4 : 0);
        check(p, st, ok);
      } else if (p.typ === 'lm75') check(p, this.lm75.get(p.id)!, ok);
      else if (p.typ === 'bh1750') {
        const s = this.bh.get(p.id)!;
        s.dev.address = this.hi(r, this.node(p, 'ADDR')) ? 0x5c : 0x23;
        check(p, s, ok);
      } else if (p.typ === 'ds3231') { check(p, this.rtc.get(p.id)!, ok); check(p, this.eep.get(p.id)!, ok); }
      else if (p.typ === 'at24c02') {
        const s = this.eep.get(p.id)!, h = (q: string): number => (this.hi(r, this.node(p, q)) ? 1 : 0);
        s.addr = 0x50 | h('A0') | (h('A1') << 1) | (h('A2') << 2);
        s.wp = h('WP') === 1;
        check(p, s, ok);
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
      const now = this.now();
      // Bis jetzt galten die alten Eingaben, erst ab jetzt die neuen
      if (this.hasCaps) this.advance(now);
      if (this.mot.size) this.advanceMotors(now);
      const seen = this.hasCaps && this.capInp ? { v: this.capNet } : this.last;
      if (seen) this.flip(seen.v, now);
      const inp: SolveInput = {
        mcu, closed: new Map(this.closed), pos: new Map(this.pos), light: new Map(this.light), temp: new Map(this.temp),
        extra: this.extras(seen), branches: this.branches(seen), inPrev: this.driven,
      };
      if (this.hasCaps) { inp.capV = this.capV; inp.dt = 1e-9; }
      let r = solve(this.circuit, inp, this.ledOn);
      // jede Runde gibt ein Signal ein Gatter weiter
      for (let k = 0; k < 6 + 8 * this.logik.length; k++) {
        const chg = this.clockChips(r), flip = this.flip(r.v, now);
        const extra = this.extras(r), branches = this.branches(r);
        if (!chg && !flip && JSON.stringify([extra, branches]) === JSON.stringify([inp.extra, inp.branches])) break;
        inp.extra = extra; inp.branches = branches;
        r = solve(this.circuit, inp, r.ledOn);
      }
      this.sensorPower(r);
      this.busDevices(r);
      this.trigger(r, now);
      if (this.wlan.size) this.wlanLines(r, now);
      for (const p of pins) {
        const net = this.circuit.netOf.get('MCU:' + p)!;
        if (r.external.has(p) && r.state[net] === 'mid') { if (!this.midSince.has(p)) this.midSince.set(p, now); }
        else this.midSince.delete(p);
      }
      const dt = Math.max(0, now - this.ledSince);
      for (const [k, on] of this.ledLevel) if (on > 0) this.ledAcc.set(k, (this.ledAcc.get(k) ?? 0) + dt * on);
      this.ledSince = now;
      this.ledLevel = new Map([...r.led].map(([k, i]) => [k, i > 0 ? Math.min(1, 0.25 + i / 0.008) : 0]));
      for (const [k, i] of r.semi) if (!k.includes(':IN') && !k.endsWith(':B')) this.ledLevel.set(k.replace(':C', ''), i > 1e-4 ? 1 : 0);   // „leitet“
      if (this.stp.size) this.coils(r, now);
      for (const p of this.cfg.bauteile) if (p.typ === 'drv8833') {   // Drehrichtung je Brücke für die Pfeile
        const on = this.drvOn(r, p);
        for (const k of [1, 2]) {
          const a = !!on && this.hi(r, this.node(p, 'IN' + (2 * k - 1))), b = !!on && this.hi(r, this.node(p, 'IN' + 2 * k));
          this.ledLevel.set(`${p.id}:R${k}`, a && !b ? 1 : 0); this.ledLevel.set(`${p.id}:L${k}`, b && !a ? 1 : 0);
        }
      }
      for (const [id, t] of this.tPwm) {
        const on = r.semi.get(id + ':B')! > 1e-5, ic = r.semi.get(id + ':C')!, o = this.tOver.get(id);
        if (ic > T_ICMAX) this.tOver.set(id, !o || ic >= o[2] || now - o[1] > 0.5 * this.clockHz ? [now, now, ic] : [now, o[1], o[2]]);
        if (on === t.on) continue;
        t.on = on;
        if (on) { if (t.lastRise >= 0) t.period = now - t.lastRise; t.lastRise = now; } else { if (t.lastRise >= 0) t.high = now - t.lastRise; t.lastFall = now; }
      }
      if (this.mot.size) {
        let run = false;
        for (const [id, m] of this.mot) { m.still = Math.abs(this.motorAcc(m.e, r.branchI.get(id) ?? 0)) * MOT_TAU < MOT_KE; run ||= !m.still; }
        this.motDue = run ? now + Math.round(0.002 * this.clockHz) : Infinity;
        this.setDue();
      }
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
      if (this.hasCaps) {
        // Spannungssprung bei einer Spule: wieder mit kleinen Schritten beginnen. Ein großer erster Schritt könnte die Schwingung
        // überspringen, wenn ganzer und halbe Schritte zufällig dasselbe ergeben.
        if (this.hasCoil && r.v.some((x, n) => { const y = this.capNet[n]; return x !== null && (typeof y !== 'number' || Math.abs(x - y) > 1e-3); })) this.capH = Math.min(this.capH, COIL_H0);
        // nächsten Schritt vorausrechnen: Er endet an der ersten Schaltschwelle, damit Flanken zeitrichtig kommen
        this.capInp = inp; this.capNet = r.v;
        // Mit Spule mehrere Schritte auf einmal: Ein Schwingkreis braucht viele, und dazwischen ändert sich sonst nichts.
        this.ahead = [];
        let h = 0, still = false, hint = r.ledOn;
        for (let k = 0, capV = this.capV, v = r.v; k < (this.hasCoil ? COIL_AHEAD : 1); k++) {
          this.ledOn = hint;
          const s = this.capNext(inp, capV, v, CAP_MAX);
          still = s.h >= CAP_MAX && s.dv < CAP_STILL;
          if (still) break;
          this.ahead.push(s); h += s.h;
          const m0 = this.margins(v);
          if (this.margins(s.v).some((b, i) => m0[i] < 0 && b > 0)) break;   // Schwelle erreicht
          capV = s.capV; v = s.v; hint = s.ledOn;
        }
        this.ledOn = r.ledOn;
        this.capDue = this.ahead.length ? now + Math.max(1, Math.ceil(h * this.clockHz)) : Infinity;
        this.setDue();
      }
    } finally { this.busy = false; }
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    this.edgeAt = cycle;
    try { this.edge(pin, level, cycle); } finally { this.edgeAt = -1; }
  }
  private edge(pin: string, level: boolean, cycle: number): void {
    this.lv.set(pin, level);
    const ci = this.circuit.mcuPins.indexOf(pin), pc = ci >= 0 ? this.lastCfg[ci] : undefined;
    if (pc && pc.mode === 'af' && pc.od) { this.pwm.delete(pin); this.update(); return; } // I2C-Takt/Daten sind kein PWM (seit 0.18.2)
    const wid = this.wlanTx.get(pin), r = this.last;
    if (wid !== undefined && pc?.driven && pc.mode === 'af' && r) {   // UART zum WLAN-Modul
      const w = this.wlan.get(wid)!, u = level ? VDD : 0;
      r.v[this.circuit.netOf.get('MCU:' + pin)!] = u; r.pinVoltage.set(pin, u); this.record(cycle, r.v);
      if (w.rx !== level) { w.rx = level; w.esp.edge(level, cycle); }
      return;
    }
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
    if (now >= this.motDue) { this.motDue = Infinity; changed = true; }
    if (now >= this.stpDue) this.runSteps(now);
    if (now >= this.sensDue) {
      for (const s of this.lm75.values()) { const os = s.osLow; s.advance(); if (s.osLow !== os) changed = true; }
      for (const c of this.rtc.values()) if (c.poll()) changed = true;
      this.planSensors();
    }
    for (const w of this.wlan.values()) if (now >= w.esp.due) w.esp.tick();
    this.setDue();
    if (changed) this.update();
  }

  private setDue(): void {
    this.due = Math.min(this.queueDue, this.capDue, this.motDue, this.stpDue, this.sensDue);
    for (const w of this.wlan.values()) if (w.esp && w.esp.due < this.due) this.due = w.esp.due;
  }

  nextEventCycles(): number { return this.due === Infinity ? Infinity : Math.max(0, this.due - this.now()); }
  command(_cmd: SceneCmd): boolean { return false; }

  /** Kontakt eines Tasters schließen oder öffnen, auf Wunsch mit Prellen */
  private kontakt(id: string, on: boolean, prellt: boolean, cycle: number): void {
    this.queue = this.queue.filter((e) => e.id !== id);
    if (!prellt) { this.closed.set(id, on); this.update(); return; }
    const span = 0.005 * this.clockHz;
    let st = !on;
    this.plan((on ? BOUNCE_PRESS : BOUNCE_RELEASE).map((f) => { st = !st; return { at: cycle + Math.round(f * span), id, closed: st }; }));
    this.tick();
  }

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
      this.kontakt(part.id, on, !!part.eig.prellt, cycle);
      return true;
    }
    if (k === 'd' && part.typ === 'dip8') {   // Wert = 2 · Schalternummer + Stellung
      const n = value >> 1;
      if (n < 1 || n > 8) return false;
      this.closed.set(`${part.id}:${n}`, (value & 1) === 1); this.update(); return true;
    }
    if (k === 'k' && part.typ === 'tastatur') {   // Wert = 2 · Taste + 1/0
      const n = value >> 1, on = (value & 1) === 1, id = `${part.id}:${n}`;
      if (n < 0 || n > 15) return false;
      if (!!this.held.get(id) === on) return true;
      this.held.set(id, on);
      this.kontakt(id, on, !!part.eig.prellt, cycle);
      return true;
    }
    if (k === 'c' && part.typ === 'rfid') {   // Karte vor den Leser halten (1 … 3) oder wegnehmen (0): der Leser sendet einmal je Karte
      const id = part.id + ':D';
      if (value < 0 || value > RFID.cards.length) return false;
      if (this.pos.get(part.id) === value || (value > 0 && this.queue.some((e) => e.id === id))) return true;
      this.pos.set(part.id, value);
      const f = this.last && this.netV(this.last, this.node(part, 'FORM')), an = this.last && this.rfidOn(this.last, part) !== null;
      if (value > 0 && an && f !== null && f < 0.5) {
        const ev: Array<{ at: number; id: string; closed: boolean }> = [], bit = this.clockHz / RFID.baud;
        let n = 0, low = false;
        for (const b of RFID.cards[value - 1].bytes) for (const x of [0, ...Array.from({ length: 8 }, (_, i) => (b >> i) & 1), 1]) {
          if ((x === 0) !== low) { low = x === 0; ev.push({ at: Math.round(cycle + n * bit), id, closed: low }); }
          n++;
        }
        this.plan(ev);
      }
      this.tick(); this.update(); return true;
    }
    if (k === 'm' && part.typ === 'gabel') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (k === 'm' && part.typ === 'pir') {   // Bewegung: OUT bleibt für die Haltezeit HIGH, eine neue Bewegung verlängert
      if (value === 0) return true;
      if (!this.last || this.sensorOn(this.last, part) === null) return true;
      this.queue = this.queue.filter((e) => e.id !== part.id);
      this.closed.set(part.id, true);
      this.plan([{ at: cycle + Math.round(Math.min(300, Math.max(0.3, num(part.eig.halte, 3))) * this.clockHz), id: part.id, closed: false }]);
      this.update(); return true;
    }
    if (k === 'b' && part.typ === 'drehgeber') { this.closed.set(part.id + ':SW', value !== 0); this.update(); return true; }
    if (k === 'e' && part.typ === 'drehgeber') {
      // Je Raste eine volle Folge mit 2 ms Abstand: rechts fällt CLK zuerst, links DT; in der Raste sind beide offen
      const n = Math.min(20, Math.abs(Math.trunc(value))), A = part.id + (value > 0 ? ':CLK' : ':DT'), B = part.id + (value > 0 ? ':DT' : ':CLK');
      const wait = this.queue.filter((e) => e.id === A || e.id === B);
      if (!n || wait.length > 160) return true;
      const q = 0.002 * this.clockHz;
      let at = wait.length ? wait[wait.length - 1].at + q : cycle;
      const ev: Array<{ at: number; id: string; closed: boolean }> = [];
      for (let i = 0; i < n; i++) for (const [id, closed] of [[A, true], [B, true], [A, false], [B, false]] as const) { ev.push({ at: Math.round(at), id, closed }); at += q; }
      this.pos.set(part.id, this.pos.get(part.id)! + Math.sign(value) * n);
      this.plan(ev); this.tick(); return true;
    }
    if (k === 'p' && part.typ === 'ultraschall') { this.pos.set(part.id, usCm(value)); return true; }
    if (k === 's' && part.typ === 'endschalter') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (k === 's' && part.typ === 'schalter') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (k === 'm' && part.typ === 'reed') { this.closed.set(part.id, value !== 0); this.update(); return true; }
    if (k === 'p' && part.typ === 'poti') { this.pos.set(part.id, Math.min(100, Math.max(0, value)) / 100); this.update(); return true; }
    if (k === 'l' && part.typ === 'ldr') { this.light.set(part.id, Math.min(100, Math.max(0, value)) / 100); this.update(); return true; }
    if (k === 't' && (part.typ === 'tmp36' || part.typ === 'ntc')) { this.temp.set(part.id, Math.min(125, Math.max(-40, value))); this.update(); return true; }
    if (k === 't' && part.typ === 'lm75') { const s = this.lm75.get(part.id)!; s.advance(); s.temp = lm75Grad(value); this.temp.set(part.id, s.temp); this.update(); return true; }
    if (k === 'l' && part.typ === 'bh1750') { const s = this.bh.get(part.id)!; s.advance(); s.lux = bhLux(value); this.light.set(part.id, s.lux); return true; }
    if (k === 'n' && part.typ === 'wlan') {   // 1 = echtes Netz (nur VS Code), 0 = simuliert; das Modul startet neu
      const w = this.wlan.get(part.id)!, on = value !== 0;
      if (!w.real || on === this.echt.has(part.id)) return true;
      if (on) this.echt.add(part.id); else this.echt.delete(part.id);
      w.esp.setNet(on ? w.real : w.sim());
      return true;
    }
    if (k === 'x' && part.typ === 'at24c02') { this.eep.get(part.id)!.clear(); return true; }   // Inhalt löschen
    return false;
  }

  /** Feld „Webseite“ (seit 0.36.0): Anfrage an den Webserver am WLAN-Modul `teil`; liefert eine Funktion zum Abbrechen */
  web(teil: string, r: WebAnfrage, fertig: (a: WebAntwort) => void): () => void {
    const w = this.wlan.get(teil), net = w?.esp.net;
    if (!w || w.esp.server === null || !(net instanceof SimNet || net instanceof RealNet)) { fertig({ ok: false, status: 0, typ: '', text: '' }); return () => {}; }
    return net.web(r, fertig);
  }

  analogVoltage(pin: string, _cycle: number): number | null {
    if (!this.circuit.mcuPins.includes(pin)) return null;
    this.update();
    return this.last?.pinVoltage.get(pin) ?? null;
  }

  /** PWM des Port-Pins, Takt eines TLC555 oder eines Logikbausteins in einem Netz (für Servo und Summer) */
  private pwmOf(node: string, now: number): { hz: number; duty: number } | null {
    const n = this.circuit.netOf.get(node);
    if (n === undefined) return null;
    for (const m of this.circuit.mcuPins) {
      if (this.circuit.netOf.get('MCU:' + m) !== n) continue;
      const t = this.pwm.get(m);
      if (t && t.period > 0 && now - t.lastRise < 3 * t.period && t.period < 0.1 * this.clockHz) return { hz: this.clockHz / t.period, duty: Math.min(1, t.high / t.period) };
    }
    for (const [id, s] of this.t555) {
      const t = s.pwm;
      if (this.circuit.netOf.get(id + ':OUT') === n && t.period > 0 && now - t.lastRise < 3 * t.period && t.period < 0.1 * this.clockHz) return { hz: this.clockHz / t.period, duty: Math.min(1, t.high / t.period) };
    }
    for (const { l, net } of this.logik) for (const [q, t] of l.takt) {
      if (net.get(q) === n && t.period > 0 && now - t.lastRise < 3 * t.period && t.period < 0.1 * this.clockHz) return { hz: this.clockHz / t.period, duty: Math.min(1, t.high / t.period) };
    }
    return null;
  }

  /** Takt eines Transistors, dessen Kollektor in diesem Netz liegt */
  private tSwitch(node: string, now: number): { hz: number; duty: number } | null {
    const n = this.circuit.netOf.get(node);
    for (const [id, t] of this.tPwm) if (this.circuit.netOf.get(id + ':C') === n && t.period > 0 && now - t.lastRise < 3 * t.period && t.period < 0.1 * this.clockHz) return { hz: this.clockHz / t.period, duty: Math.min(1, t.high / t.period) };
    return null;
  }

  view(): AufbauView {
    const now = this.now();
    if (this.checksLang !== getLang()) { this.checks = checkAufbau(this.circuit); this.checksLang = getLang(); }   // Befunde folgen der Sprache, die Schaltung bleibt
    if (!this.last || (this.hasCaps && now > this.capT) || (this.mot.size && now > this.motT)) this.update();   // Kondensatorspannung bis zum Bild fortschreiben
    const r = this.last;
    const dt = Math.max(0, now - this.ledSince);
    const span = Math.max(1, now - this.viewSince);
    const led: Record<string, number> = {};
    for (const [k, lvl] of this.ledLevel) {
      const acc = (this.ledAcc.get(k) ?? 0) + dt * lvl;
      led[k] = now - this.viewSince > 0.002 * this.clockHz ? Math.min(1, acc / span) : lvl;
    }
    this.ledAcc.clear(); this.ledSince = now; this.viewSince = now;
    const motor: AufbauView['motor'] = {}, step: AufbauView['step'] = {};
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
      if (ma !== null && Math.abs(ma) > I_MAX_PIN * 1000) live.push({ level: 'fehler', text: T('{0} ist überlastet ({1} mA, erlaubt etwa {2} mA) – Kurzschluss oder fehlender Widerstand?', p, Math.abs(ma).toFixed(0), I_MAX_PIN * 1000), part: 'Platine', pin: p, fix: T('Prüfen, was an {0} hängt: Kurzschluss nach GND/3V3 entfernen oder einen Widerstand einbauen.', p) });
      const v = r ? r.pinVoltage.get(p) ?? null : null;
      const used = [...this.circuit.netOf].some(([n, x]) => x === this.circuit.netOf.get('MCU:' + p) && n !== 'MCU:' + p);
      if (c.mode === 'input' && c.pull === 'none' && v === null && used) live.push({ level: 'warnung', text: T('{0} ist ein Eingang ohne Pull-Widerstand und hängt in der Luft – er liest einen zufälligen Pegel.', p), part: 'Platine', pin: p, fix: T('Im Sketch pinMode(…, INPUT_PULLUP) für {0} schreiben oder einen Pull-Widerstand einbauen.', p) });
      const ms = this.midSince.get(p);
      if (c.mode === 'input' && ms !== undefined && now - ms > 0.001 * this.clockHz && v !== null) live.push({ level: 'warnung', text: T('{0}: Eingangsspannung {1} V liegt länger zwischen {2} V und {3} V – der Pegel ist nicht sicher.', p, v.toFixed(2).replace('.', DEC), fmtV(V_IL), fmtV(V_IH)), part: 'Platine', pin: p, fix: T('Die Spannung mit analogRead auswerten oder ein Signal mit steilen Flanken anlegen.') });
      if (p === 'PC13' && !used && c.mode !== 'input') return;   // B1 nur zeigen, wenn der Sketch PC13 als Eingang nutzt
      pins.push({ pin: p, arduino: p === 'PC13' ? 'B1' : pinLabel(p), mode: c.mode, pull: c.pull, level: c.driven ? (this.lv.get(p) ?? c.level) : v !== null ? v >= 1.65 : c.level, v, pwm, ma });
    });
    if (r) for (const [k, i] of r.led) if (i > 0.02) live.push({ level: 'warnung', text: T('{0}: LED-Strom {1} mA – zu hoch, Vorwiderstand vergrößern.', k, (i * 1000).toFixed(0)), part: k.split(' ')[0], fix: T('Einen größeren Vorwiderstand nehmen (z. B. 220 Ω).') });
    if (r) for (const p of this.cfg.bauteile) if (p.typ === 'kondensator' && num(p.eig.uf, 10) >= 1 && (this.capV.get(p.id) ?? 0) < -0.5) live.push({ level: 'warnung', text: T('{0}: Elko ist verpolt – Anschluss 1 (+) liegt tiefer als Anschluss 2 (−).', p.id), part: p.id, fix: T('Den Kondensator umdrehen: + an die höhere Spannung.') });
    if (r) for (const p of this.cfg.bauteile) {
      if (p.typ === 'diode') { const i = r.semi.get(p.id)!; if (i > D_IMAX) live.push({ level: 'warnung', text: T('{0}: Diodenstrom {1} mA – erlaubt sind {2} mA.', p.id, (i * 1000).toFixed(0), D_IMAX * 1000), part: p.id, fix: T('Polung prüfen (Ring = Kathode) oder den Strom mit einem Widerstand begrenzen.') }); }
      if (p.typ === 'motor') {
        const m = this.mot.get(p.id)!, rpm = span > 0.002 * this.clockHz ? ((m.rev - m.revView) / (span / this.clockHz)) * 60 : m.e / MOT_KE;
        m.revView = m.rev;
        motor[p.id] = { rpm: Math.abs(rpm) < 15 ? 0 : Math.round(rpm / 10) * 10, deg: Math.round(((m.rev * 6) % 360) * 10) / 10 };
      }
      if (p.typ === 'schrittmotor') {
        const s = this.stp.get(p.id)!;
        step[p.id] = { deg: (s.pos * 360) / ST_STEPS, coils: s.pat, on: this.stepOn(r, p) !== null };
        if (s.lost >= 0 && now - s.lost < 0.5 * this.clockHz) live.push({ level: 'warnung', text: T('{0} verliert Schritte: {1} Schritte je Sekunde. Aus dem Stand gehen etwa {2}, mit Beschleunigen etwa {3}.', p.id, Math.round(s.lostF), ST_FSTART, ST_FMAX), part: p.id, fix: T('Zwischen den Schritten länger warten (mindestens 2 ms) oder langsam anfahren.') });
      }
    }
    for (const [k, [at, x]] of this.over) if (now - at < 0.5 * this.clockHz) {
      const p = this.cfg.bauteile.find((q) => q.id === k);
      if (p) live.push({ level: 'warnung', text: T('{0}: Spulenstrom {1} mA – erlaubt sind {2} mA.', k, (x * 1000).toFixed(0), Math.round(spule(p).Imax * 1000)), part: k, fix: T('Den Strom mit einem Widerstand begrenzen oder eine Spule mit kleinerer Induktivität wählen.') });
      else live.push({ level: 'warnung', text: T('{0}: Spannung {1} V liegt außerhalb der Grenzen ({2} V bis {3} V) – der Controller kann zerstört werden.', k, fmtV(x), fmtV(PIN_VMIN), fmtV(PIN_VMAX)), part: 'Platine', pin: k, fix: T('Bei Abschaltspitzen eine Freilaufdiode einbauen. Beim Schwingkreis die Amplitude verkleinern oder die Schwingung um eine mittlere Spannung legen.') });
    }
    if (r) for (const p of this.cfg.bauteile) if (p.typ === 'mcp3008') {
      const m = this.mcp.get(p.id)!, vdd = this.mcpOn(r, p), max = vdd !== null && vdd >= 4.5 ? MCP_F5 : MCP_FLOW, hz = m.per > 0 ? this.clockHz / m.per : 0;
      if (vdd !== null && hz > max * 1.01 && now - m.at < 0.5 * this.clockHz) live.push({ level: 'warnung', text: T('{0}: SPI-Takt {1} MHz ist zu schnell – das Datenblatt garantiert bei {2} höchstens {3} MHz.', p.id, (hz / 1e6).toFixed(1).replace('.', DEC), vdd >= 4.5 ? '5 V' : T('2,7 V'), (max / 1e6).toString().replace('.', DEC)), part: p.id, fix: T('Im Sketch SPISettings(1000000, MSBFIRST, SPI_MODE0) verwenden.') });
    }
    if (r && this.mx.size) {
      let sum = 0; const an: string[] = [];
      for (const p of this.cfg.bauteile) if (p.typ === 'max7219' && this.maxOn(r, p) !== null) {
        const m = this.mx.get(p.id)!, hz = m.per > 0 ? this.clockHz / m.per : 0;
        if (this.circuit.netOf.get(this.node(p, 'VCC')) === this.circuit.fixedNet.v5) { sum += m.current(); an.push(p.id); }
        if (hz > MAX_FCLK * 1.01 && now - m.at < 0.5 * this.clockHz) live.push({ level: 'warnung', text: T('{0}: SPI-Takt {1} MHz ist zu schnell – das Datenblatt erlaubt höchstens 10 MHz.', p.id, (hz / 1e6).toFixed(1).replace('.', DEC)), part: p.id, fix: T('In SPISettings einen kleineren Takt angeben, z. B. 1000000.') });
      }
      if (sum > I_MAX_5V) live.push({ level: 'warnung', text: T('{0}: zusammen {1} mA aus dem 5-V-Anschluss – über USB sind höchstens {2} mA erlaubt.', an.join(', '), (sum * 1000).toFixed(0), I_MAX_5V * 1000), part: an[0], fix: T('Helligkeit (Register 0x0A) verringern oder weniger LEDs einschalten.') });
    }
    for (const [id, [at, , i]] of this.tOver) if (now - at < 0.5 * this.clockHz) live.push({ level: 'warnung', text: T('{0}: Kollektorstrom {1} mA – der BC547 verträgt höchstens {2} mA.', id, (i * 1000).toFixed(0), T_ICMAX * 1000), part: id, fix: T('Verbraucher mit weniger Strom nehmen, für Motoren den Motortreiber DRV8833.') });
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
        const t = this.tSwitch(this.node(p, '-'), now), vp = this.netV(r, this.node(p, '+'));
        if (t) { buzz[p.id] = vp !== null && vp >= 2 && t.duty > 0.02 && t.duty < 0.98 ? t.hz : 0; continue; }   // Transistor schaltet nach GND
        const s = this.pwmOf(this.node(p, '+'), now);
        const gnd = this.netV(r, this.node(p, '-'));
        buzz[p.id] = s && gnd !== null && Math.abs(gnd) < 0.5 && s.duty > 0.02 && s.duty < 0.98 ? s.hz : 0;
      }
      if (p.typ === 'relais') {
        const vs = this.netV(r, this.node(p, 'S')), vm = this.netV(r, this.node(p, '-')), vp = this.netV(r, this.node(p, '+'));
        relay[p.id] = vs !== null && vm !== null && vp !== null && vs - vm > 1.5 && vp - vm >= 4.5;
      }
      if (p.typ === 'hc595') { const s = this.sr.get(p.id)!; chips[p.id] = { shift: s.shift, out: s.out, on: this.powered(r, p) !== null }; }
      if (p.typ === 'hc165') chips[p.id] = { on: this.powered(r, p) !== null, inp: this.h165.get(p.id)!.d };
      if (p.typ === 'rfid') chips[p.id] = { on: this.rfidOn(r, p) !== null };
      if (p.typ === 'wlan') {
        const w = this.wlan.get(p.id)!, e = w.esp, echt = this.echt.has(p.id) && !!w.real;
        chips[p.id] = { on: e.power, wlan: { echt, kann: !!w.real, wifi: e.wifi, mqtt: e.connected, url: echt ? w.real!.url : null, server: e.server !== null } };
        if (e.framing > 2) live.push({ level: 'warnung', text: T('{0} versteht die Zeichen nicht – die Baudrate passt nicht.', p.id), part: p.id, fix: T('Serial1.begin(115200) verwenden.') });
        // Uart Serial1(PB6, PB7): Der Arduino-Kern tauscht dann TX und RX im Controller, zwei Ausgänge liegen an einer Leitung (seit 0.35.1)
        if (e.power && w.direkt !== null && this.lastCfg[this.circuit.mcuPins.indexOf(w.direkt)]?.driven) live.push({ level: 'warnung', text: T('{0}: {1} ist im Programm ein Ausgang, dort sendet aber das Modul.', p.id, w.direkt), part: p.id, pin: w.direkt, fix: T('Im Programm zuerst RX, dann TX angeben, z. B. Uart Serial1(PB7, PB6).') });
      }
      if (p.typ === 'mcp3008') chips[p.id] = { on: this.mcpOn(r, p) !== null, ad: this.mcp.get(p.id)!.text(now - 2 * this.clockHz) };
      if (p.typ === 'hct125') chips[p.id] = { on: this.hctOn(r, p) !== null };
      if (p.typ === 'max7219') {
        const m = this.mx.get(p.id)!, on = this.maxOn(r, p) !== null;
        // Das Auge sieht Helligkeit nicht linear: schon 1/32 ist gut sichtbar
        chips[p.id] = { on, rows: on ? m.rows() : Array(8).fill(0), hell: Math.round((0.3 + 0.7 * Math.sqrt(Math.min(1, m.duty() * 8))) * 100) / 100, mode: m.test ? T('Testbetrieb') : m.run ? T('Helligkeit {0}|Matrix', m.intensity) : T('abgeschaltet') };
      }
      if (p.typ === 'tlc555') chips[p.id] = { out: this.t555.get(p.id)!.q ? 1 : 0, on: this.powered(r, p, 'VDD') !== null };
      if (p.typ === 'gabel' || p.typ === 'pir' || p.typ === 'ultraschall') chips[p.id] = { on: this.sensorOn(r, p) !== null };
      if (p.typ === 'drv8833') {
        const on = this.drvOn(r, p);   // latch: 1 = wach (EEP HIGH)
        chips[p.id] = { on: on !== null, latch: on ? 1 : 0 };
      }
      if (p.typ === 'pcf8574') { const s = this.pcf.get(p.id)!; chips[p.id] = { latch: s.latch, addr: s.dev.address, on: s.attached }; }
      if (p.typ === 'lm75' || p.typ === 'bh1750') {
        const s = (this.lm75.get(p.id) ?? this.bh.get(p.id))!, on = this.powered(r, p) !== null;
        chips[p.id] = { on, addr: s.attached ? s.dev.address : undefined, out: on && s instanceof Lm75 && s.osLow ? 1 : 0 };   // out: LED an OS
      }
      if (p.typ === 'ds3231') { const c = this.rtc.get(p.id)!; chips[p.id] = { on: this.powered(r, p) !== null, addr: c.attached ? 0x68 : undefined, time: c.text() }; }
      if (p.typ === 'at24c02') {
        const s = this.eep.get(p.id)!;
        chips[p.id] = { on: this.powered(r, p) !== null, addr: s.attached ? s.addr : undefined, mem: Array.from(s.mem, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase(), mark: s.mark };
      }
      if (p.typ === 'lcd1602') {
        const s = this.lcd.get(p.id)!;
        const on = this.powered(r, p) !== null;
        chips[p.id] = { lines: on ? s.hd.lines() : ['', ''], light: on && s.hd.light, display: on && s.hd.display, addr: s.dev.address, on: s.attached, cursor: s.hd.cursorOn ? [s.hd.addr >= 0x40 ? 1 : 0, s.hd.addr & 0x3f] : null };
      }
    }
    for (const { p, l } of this.logik) chips[p.id] = { on: l.vcc !== null };
    for (const p of this.cfg.bauteile) {
      if (p.typ === 'relais' && r && !relay[p.id]) {
        const vs = this.netV(r, this.node(p, 'S')), vm = this.netV(r, this.node(p, '-')), vp = this.netV(r, this.node(p, '+'));
        if (vs !== null && vm !== null && vs - vm > 1.5 && vp !== null && vp - vm < 4.5) live.push({ level: 'warnung', text: T('{0}: Eingang S ist HIGH, aber das Relais zieht nicht an – das Modul braucht 5 V an +.', p.id), part: p.id, fix: T('+ des Moduls an 5V statt an 3V3 anschließen.') });
      }
    }
    return {
      id: 'aufbau', t: now / this.clockHz, motor, step,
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
