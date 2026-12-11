/**
 * Szene „Markise mit Windwächter (Interrupt + Capture)“:
 * Umwelt-Modell für den Simulator (ohne DOM, ohne vscode, gut testbar).
 *
 * Pins wie im Blockschaltbild der Lernsituation (UM2953 Tab. 11/12, DS13867; TIM3_CH2 an PC7 laut Formelsammlung):
 *   TASTER       PA10 (D2)  Taster gegen GND, prellt (abschaltbar) → braucht INPUT_PULLUP
 *   ENDSCHALTER  PA4  (A2)  Gegentakt-Ausgang, HIGH = Markise ganz eingefahren, prellfrei
 *   ANEMOMETER   PC7  (D9)  Gegentakt, 1 Impuls je Umdrehung, 1 Hz ≙ 2,4 km/h (TIM3_CH2)
 *   GRENZSTUFE   PD0…PD3    vier DIP-Schalter gegen GND (low-aktiv, PD0 = 1) → brauchen INPUT_PULLUP
 *   AUSFAHREN    PA9  (D8)  HIGH = Rohrmotor fährt aus
 *   EINFAHREN    PA1  (A1)  HIGH = Rohrmotor fährt ein
 *   WARNLEUCHTE  PA15 (D7)  HIGH = an (zeigt die Oberfläche aus dem Snapshot)
 *   ANZEIGE      PB0…PB6    7-Segment, gemeinsame Kathode, a…g (zeigt die Oberfläche aus dem Snapshot)
 *
 * Modell: Die Markise fährt in `travelS` Sekunden ganz aus oder ein (gleichmäßig, ohne Hochlauf). Ganz ausgefahren
 * schaltet der Rohrmotor selbst ab (eingebauter Endschalter, nicht am Controller). Ganz eingefahren steht sie am
 * Anschlag; der ENDSCHALTER (PA4) meldet HIGH, sobald weniger als `endFrac` des Wegs ausgefahren sind. Sind AUSFAHREN
 * und EINFAHREN gleichzeitig HIGH, bewegt sich nichts (Zustand `conflict`). Das Anemometer dreht mit
 * f = v / 2,4 km/h; jede Flanke ist ein eigenes Szenen-Ereignis (`due`, Regel 0.8.1), HIGH in der ersten Hälfte jeder
 * Umdrehung. Wind: von Hand (0 … 100 km/h) oder „Gewitter“ (Ablauf über 60 s, wiederholt). Die Zeit kommt nur aus dem
 * Zyklenzähler.
 *
 * NICHT modelliert: Hoch-/Auslauf des Motors, Last durch Wind, Schäden an der Markise, Prellen der DIP-Schalter,
 * Trägheit des Anemometers (folgt dem Wind sofort), schwebende Eingänge (offen ohne Pull = 0).
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const AWNING = {
  taster: { pin: 'PA10', arduino: 'D2' },
  end: { pin: 'PA4', arduino: 'A2' },
  wind: { pin: 'PC7', arduino: 'D9', channel: 'TIM3_CH2' },
  out: { pin: 'PA9', arduino: 'D8' },
  in: { pin: 'PA1', arduino: 'A1' },
  warn: { pin: 'PA15', arduino: 'D7' },
  dip: ['PD0', 'PD1', 'PD2', 'PD3'] as readonly string[],
  seg: ['PB0', 'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'PB6'] as readonly string[],
  /** Fahrzeit ganz aus/ein (s), Anteil des Wegs, unter dem der Endschalter HIGH meldet */
  travelS: 6, endFrac: 0.01,
  /** Anemometer: km/h je Hz, Windgeschwindigkeit ab Start (km/h), Bereich des Schiebers */
  kmhPerHz: 2.4, wind0: 10, windMax: 100,
  /** Gewitter: Stützpunkte [s, km/h], danach von vorn */
  storm: [[0, 10], [10, 12], [20, 60], [30, 72], [40, 25], [50, 10], [60, 10]] as ReadonlyArray<readonly [number, number]>,
  /** Taster: Prelldauer und Mindestdruckzeit (ms) */
  bounceMs: 5, minHoldMs: 100,
  /** nur für Tests (Parameter gustAt): Wind ab dem Zeitpunkt (km/h) */
  gustKmh: 60,
  /** voreingestellte Grenzstufe (eingeschaltete DIP-Schalter als Dualzahl) */
  dip0: 5,
} as const;

const BOUNCE_PRESS = [0, 0.08, 0.19, 0.36, 0.52, 0.74, 1];
const BOUNCE_RELEASE = [0, 0.15, 0.38, 0.71, 1];

export interface AwningView {
  id: 'awning';
  t: number;
  /** ausgefahren 0 … 1 */
  pos: number;
  /** Motor: 1 fährt aus, −1 fährt ein, 0 steht (auch am Anschlag) */
  dir: number;
  /** Ausgänge AUSFAHREN/EINFAHREN */
  outOn: boolean;
  inOn: boolean;
  /** beide Ausgänge HIGH → Motor blockiert */
  conflict: boolean;
  /** ENDSCHALTER HIGH */
  endHigh: boolean;
  /** Wind (km/h) und Impulsfrequenz (Hz) jetzt */
  wind: number;
  hz: number;
  storm: boolean;
  /** steigende Flanken seit Reset und Drehwinkel des Schalensterns (Grad) */
  pulses: number;
  angle: number;
  /** Flanken der letzten Sekunde: [Zeit vor jetzt in s, Pegel danach] (neueste zuletzt), Pegel jetzt */
  edges: Array<[number, boolean]>;
  level: boolean;
  /** eingeschaltete DIP-Schalter (0 … 15, PD0 = Bit 0) */
  dip: number;
  contact: boolean;
  held: boolean;
  bounce: boolean;
}

export class AwningScene implements SimScene {
  readonly sceneId = 'awning' as const;
  readonly ownedPins: readonly string[] = [AWNING.taster.pin, AWNING.end.pin, AWNING.wind.pin, ...AWNING.dip];
  readonly watchPins: readonly string[] = [AWNING.out.pin, AWNING.in.pin];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  // Markise
  private posAt = 0;
  private at = 0;
  private outOn = false;
  private inOn = false;
  private endHigh = true;
  private endDue = Infinity;
  // Wind
  private windHand: number = AWNING.wind0;
  private storm = false;
  /** nur für Tests: ab diesem Zyklus Böe mit gustKmh */
  private gustAt = Infinity;
  private stormAt = 0;
  private level = false;
  private pulses = 0;
  private lastRise = 0;
  private edgeDue = Infinity;
  private edges: Array<[number, boolean]> = [];
  // Bedienung
  private dip: number = AWNING.dip0;
  private bounce = true;
  private held = false;
  private contact = false;
  private pressedAt = 0;
  private queue: Array<{ at: number; on: boolean }> = [];

  constructor(opts: { clockHz: number }) { this.clockHz = opts.clockHz; }
  private now(): number { return this.io ? this.io.now() : 0; }
  private ms(x: number): number { return Math.round((x * this.clockHz) / 1000); }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  // ---------------- Markise
  private dir(): number { return this.outOn === this.inOn ? 0 : this.outOn ? 1 : -1; }
  private pos(c: number): number {
    const p = this.posAt + (this.dir() * Math.max(0, c - this.at)) / this.clockHz / AWNING.travelS;
    return Math.max(0, Math.min(1, p));
  }
  private rebase(c: number): void { this.posAt = this.pos(c); this.at = c; }
  private planEnd(): void {
    const d = this.dir(), lim = AWNING.endFrac;
    this.endDue = Infinity;
    // nächste Änderung des Endschalters: beim Ausfahren über lim, beim Einfahren unter lim
    const target = d > 0 && this.posAt < lim ? lim : d < 0 && this.posAt >= lim ? lim - 1e-9 : null;
    if (target !== null) this.endDue = this.at + Math.max(1, Math.ceil((Math.abs(target - this.posAt) * AWNING.travelS) * this.clockHz));
  }
  private applyEnd(force = false): void {
    const h = this.posAt < AWNING.endFrac;
    if (force || h !== this.endHigh) { this.endHigh = h; this.io?.drive(AWNING.end.pin, h); }
  }

  // ---------------- Wind
  /** Windgeschwindigkeit (km/h) zum Zyklus c */
  windAt(c: number): number {
    if (c >= this.gustAt) return AWNING.gustKmh;
    if (!this.storm) return this.windHand;
    const P = AWNING.storm, T = P[P.length - 1][0];
    const t = (((c - this.stormAt) / this.clockHz) % T + T) % T;
    for (let i = 1; i < P.length; i++) {
      if (t <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]); }
    }
    return P[P.length - 1][1];
  }
  private hzAt(c: number): number { return this.windAt(c) / AWNING.kmhPerHz; }
  /** nächste Flanke ab Zyklus c planen (halbe Periode zur aktuellen Frequenz) */
  private planEdge(c: number): void {
    const f = this.hzAt(c);
    this.edgeDue = f < 0.05 ? Infinity : c + Math.max(1, Math.round(this.clockHz / (2 * f)));
  }
  private edge(c: number): void {
    this.level = !this.level;
    if (this.level) { this.pulses++; this.lastRise = c; }
    this.io?.drive(AWNING.wind.pin, this.level);
    this.edges.push([c, this.level]);
    const keep = c - 2 * this.clockHz;
    while (this.edges.length > 2 && this.edges[0][0] < keep) this.edges.shift();
    this.planEdge(c);
  }

  private applyDip(): void {
    // eingeschaltet = Kontakt nach GND (LOW), aus = offen
    AWNING.dip.forEach((pin, i) => this.io?.drive(pin, (this.dip >> i) & 1 ? false : null));
  }
  private planAll(): void {
    this.due = Math.min(this.endDue, this.edgeDue, this.queue.length ? this.queue[0].at : Infinity);
  }

  reset(): void {
    const c = this.now();
    this.at = c; this.posAt = 0; this.outOn = this.inOn = false;
    this.level = false; this.pulses = 0; this.lastRise = c; this.edges = [];
    this.stormAt = c;
    this.held = false; this.contact = false; this.queue = [];
    this.io?.drive(AWNING.taster.pin, null);
    this.io?.drive(AWNING.wind.pin, false);
    this.applyDip();
    this.applyEnd(true);
    this.planEnd();
    this.planEdge(c);
    this.planAll();
  }

  command(_cmd: SceneCmd): boolean { return false; }

  param(name: string, value: number, cycle: number): boolean {
    const c = Math.max(cycle, 0);
    if (name === 'bounce') { this.bounce = value !== 0; return true; }
    if (name === 'dip') { this.dip = Math.max(0, Math.min(15, Math.round(value) || 0)); this.applyDip(); return true; }
    if (name === 'wind' || name === 'storm') {
      if (name === 'wind') this.windHand = Math.max(0, Math.min(AWNING.windMax, Number(value) || 0));
      else { const on = value !== 0; if (on && !this.storm) this.stormAt = c; this.storm = on; }
      // Frequenz ändert sich: nächste Flanke neu planen (spätestens nach der neuen halben Periode)
      const f = this.hzAt(c);
      if (f < 0.05) this.edgeDue = Infinity;
      else { const half = Math.round(this.clockHz / (2 * f)); this.edgeDue = Math.min(this.edgeDue, c + Math.max(1, half)); }
      this.planAll();
      return true;
    }
    if (name === 'pressAt') {
      // nur für Tests (Vergleich mit/ohne Überspringen): ein Druck auf den TASTER zur festen Zeit value (ms), Dauer minHoldMs
      const t0 = this.ms(value), t1 = t0 + this.ms(AWNING.minHoldMs);
      const add = (t: number, frac: number[], on: boolean) => frac.forEach((f, i) => this.queue.push({ at: t + (this.bounce ? this.ms(f * AWNING.bounceMs) : 0), on: i % 2 === 0 ? on : !on }));
      if (this.bounce) { add(t0, BOUNCE_PRESS, true); add(t1, BOUNCE_RELEASE, false); }
      else this.queue.push({ at: t0, on: true }, { at: t1, on: false });
      this.queue.sort((x, y) => x.at - y.at);
      this.planAll();
      return true;
    }
    if (name === 'gustAt') { this.gustAt = this.ms(value); return true; }
    if (name === 'taster') {
      const on = value !== 0;
      if (on === this.held) return true;
      this.held = on;
      let t0 = cycle;
      if (on) this.pressedAt = cycle;
      else t0 = Math.max(cycle, this.pressedAt + this.ms(AWNING.minHoldMs));
      this.queue = [];
      if (this.bounce) {
        const frac = on ? BOUNCE_PRESS : BOUNCE_RELEASE;
        frac.forEach((f, i) => this.queue.push({ at: t0 + this.ms(f * AWNING.bounceMs), on: i % 2 === 0 ? on : !on }));
      } else this.queue.push({ at: t0, on });
      this.planAll();
      if (this.now() >= this.due) this.tick();
      return true;
    }
    return false;
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== AWNING.out.pin && pin !== AWNING.in.pin) return;
    this.rebase(Math.max(cycle, this.at));
    if (pin === AWNING.out.pin) this.outOn = level; else this.inOn = level;
    this.planEnd();
    this.planAll();
  }

  tick(): void {
    const now = this.now();
    while (this.queue.length && this.queue[0].at <= now) {
      const e = this.queue.shift()!;
      if (e.on !== this.contact) { this.contact = e.on; this.io?.drive(AWNING.taster.pin, e.on ? false : null); }
    }
    let guard = 0;
    while (guard++ < 100000) {
      const next = Math.min(this.endDue, this.edgeDue);
      if (next > now) break;
      if (this.endDue <= this.edgeDue) {
        this.rebase(this.endDue);
        this.applyEnd();
        this.planEnd();
      } else this.edge(this.edgeDue);
    }
    this.planAll();
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  view(): AwningView {
    const c = this.now();
    const pos = this.pos(c);
    const d = this.dir();
    const moving = d !== 0 && !(d > 0 && pos >= 1) && !(d < 0 && pos <= 0);
    const hz = this.hzAt(c);
    const frac = this.level || hz <= 0 ? Math.min(1, ((c - this.lastRise) / this.clockHz) * hz) : Math.min(1, ((c - this.lastRise) / this.clockHz) * hz);
    const win = this.clockHz;
    return {
      id: 'awning',
      t: c / this.clockHz,
      pos,
      dir: moving ? d : 0,
      outOn: this.outOn,
      inOn: this.inOn,
      conflict: this.outOn && this.inOn,
      endHigh: this.endHigh,
      wind: this.windAt(c),
      hz,
      storm: this.storm,
      pulses: this.pulses,
      angle: ((this.pulses + (hz > 0 ? frac : 0)) * 360) % 360,
      edges: this.edges.filter((e) => e[0] >= c - win).map((e) => [(c - e[0]) / this.clockHz, e[1]] as [number, boolean]),
      level: this.level,
      dip: this.dip,
      contact: this.contact,
      held: this.held,
      bounce: this.bounce,
    };
  }
}
