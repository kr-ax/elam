/**
 * Szene „Drehzahlmessung mit Capture-Compare (Timer)“ (seit 0.13.0): Ein Motor dreht eine Lochscheibe mit EINEM Loch.
 * Eine Gabellichtschranke (Omron EE-SX672, NPN, offener Kollektor, Betriebsart „Dunkel-EIN“) mit Pull-up auf 3,3 V
 * liegt an PB4 (D5, TIM3_CH1 mit AF1 laut DS13867): Steht das Loch im Lichtstrahl, sperrt der Ausgangstransistor
 * und der Pull-up zieht die Leitung auf HIGH; sonst ist sie LOW. → ein HIGH-Puls je Umdrehung, steigende Flanke,
 * wenn das Loch in den Strahl kommt.
 *
 * Drehzahl stellt die Oberfläche ein (`param('rpm', 0 … 3000)`); sie wirkt sofort (kein Hochlauf). Der Winkel wird
 * geschlossen aus dem Zyklenzähler gerechnet; jede Flanke ist ein eigenes Szenen-Ereignis (`due`, Regel 0.8.1).
 * Nach jeder steigenden Flanke liest die Szene CCR1 und die Anzahl Erfassungen von TIM3 (`tim3()`), damit die
 * Ansicht „CCR1 alt / neu“ und Δ zyklengenau zeigen kann (auch wenn zwischen zwei Bildern viele Flanken liegen).
 *
 * NICHT modelliert: Hochlauf/Trägheit, Schaltzeiten der Lichtschranke (Datenblatt: einige µs), Streulicht,
 * Prellen, Toleranzen der Lochbreite.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const RPM = {
  pin: 'PB4', arduino: 'D5', channel: 'TIM3_CH1',
  /** Lochbreite in Grad */
  holeDeg: 20,
  maxRpm: 3000,
  startRpm: 1500,
  /** Vorteiler im Sketch (nur für Texte): 48 MHz / 4800 = 10 kHz → 0,1 ms je Zählschritt */
  sketchPsc: 4800,
} as const;

export interface Tim3Info { cen: boolean; cnt: number; arr: number; psc: number; ccr1: number; captures: number; input: boolean }

export interface RpmView {
  id: 'rpm';
  t: number;
  rpm: number;
  /** Winkel der Scheibe (°, Loch bei 0° = im Lichtstrahl) */
  angle: number;
  /** Pegel an PB4 */
  level: boolean;
  /** TIM3-Zustand (null = noch nicht eingeschaltet/kein Takt) */
  tim: Tim3Info | null;
  /** letzte zwei erfasste Werte (alt, neu), null = noch keine */
  ccrOld: number | null;
  ccrNew: number | null;
  /** Anzahl steigender Flanken seit Start */
  pulses: number;
}

export class RpmScene implements SimScene {
  readonly sceneId = 'rpm' as const;
  readonly ownedPins: readonly string[] = [RPM.pin];
  readonly watchPins: readonly string[] = [];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly tim3: () => Tim3Info | null;
  private rpm: number = RPM.startRpm;
  /** Winkel (°) zum Zyklus `at` */
  private ang0 = 180;
  private at = 0;
  private level = false;
  private ccrOld: number | null = null;
  private ccrNew: number | null = null;
  private lastCaptures = 0;
  private pulses = 0;

  constructor(opts: { clockHz: number; tim3: () => Tim3Info | null }) {
    this.clockHz = opts.clockHz;
    this.tim3 = opts.tim3;
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  /** Grad je Zyklus */
  private speed(): number { return (this.rpm / 60) * 360 / this.clockHz; }
  private angleAt(c: number): number { return this.ang0 + (c - this.at) * this.speed(); }
  private inHole(a: number): boolean { const x = ((a % 360) + 360) % 360; return x < RPM.holeDeg; }

  /** nächste Flanke ab Zyklus `c` (Loch kommt bei 360·k, geht bei 360·k + holeDeg) */
  private plan(c: number): void {
    const v = this.speed();
    if (v <= 0) { this.due = Infinity; return; }
    const a = this.angleAt(c);
    const base = Math.floor(a / 360) * 360;
    const x = a - base;
    const target = x < RPM.holeDeg ? base + RPM.holeDeg : base + 360;
    this.due = c + Math.max(1, Math.ceil((target - a) / v));
  }

  reset(): void {
    this.at = this.now();
    this.ang0 = 180;
    this.level = false;
    this.ccrOld = this.ccrNew = null;
    this.lastCaptures = this.tim3()?.captures ?? 0;
    this.pulses = 0;
    this.io?.drive(RPM.pin, false);
    this.plan(this.at);
  }

  command(_cmd: SceneCmd): boolean { return false; }

  param(name: string, value: number, cycle: number): boolean {
    if (name !== 'rpm') return false;
    const a = this.angleAt(cycle);
    this.ang0 = a; this.at = cycle;
    this.rpm = Math.max(0, Math.min(RPM.maxRpm, Math.round(value)));
    this.plan(cycle);
    return true;
  }

  tick(): void {
    const c = this.now();
    if (c < this.due) return;
    const a = this.angleAt(this.due);
    // Flanke: an der Lochkante liegt der Winkel genau dazwischen → Zustand über die Richtung bestimmen
    const next = !this.level;
    this.level = next;
    this.io?.drive(RPM.pin, next);
    if (next) {
      this.pulses++;
      const t = this.tim3();
      if (t && t.captures !== this.lastCaptures) {
        this.lastCaptures = t.captures;
        this.ccrOld = this.ccrNew;
        this.ccrNew = t.ccr1;
      }
    }
    // Winkel genau auf die Kante setzen, damit sich keine Rundungsfehler aufsummieren
    const edge = next ? Math.round(a / 360) * 360 : Math.floor(a / 360) * 360 + RPM.holeDeg;
    this.ang0 = edge; this.at = this.due;
    this.plan(this.due);
    if (this.inHole(this.angleAt(this.at)) !== next && this.speed() > 0) {
      // Sicherheitsnetz: Zustand passt nicht zur Lage (sollte nicht vorkommen)
      this.level = this.inHole(this.angleAt(this.at));
      this.io?.drive(RPM.pin, this.level);
    }
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  outputEdge(): void { /* keine Ausgänge */ }

  view(): RpmView {
    const c = this.now();
    return {
      id: 'rpm',
      t: c / this.clockHz,
      rpm: this.rpm,
      angle: ((this.angleAt(c) % 360) + 360) % 360,
      level: this.level,
      tim: this.tim3(),
      ccrOld: this.ccrOld,
      ccrNew: this.ccrNew,
      pulses: this.pulses,
    };
  }
}
