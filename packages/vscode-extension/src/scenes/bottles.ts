/**
 * Szene „Flaschen-Förderband mit Zähler (Interrupt + Timer)“ (seit 0.15.0):
 * Umwelt-Modell für den Simulator (ohne DOM, ohne vscode, gut testbar).
 *
 * Pins wie im Blockschaltbild der Lernsituation (geprüft mit UM2953 Tab. 11/12 und DS13867):
 *   START          PA10 (D2)   Taster gegen GND, prellt (abschaltbar) → braucht INPUT_PULLUP
 *   LICHTSCHRANKE  PA4  (A2)   offener Kollektor, zieht nach GND, solange eine Flasche im Strahl steht (low-aktiv,
 *                              prellfrei) → braucht INPUT_PULLUP; ohne Pull-up liest der Eingang dauerhaft 0
 *   DREHGEBER      PA6  (D12)  Gegentakt-Ausgang, 20 Impulse je Umdrehung der Antriebswalze (TIM3_CH1, AF1)
 *   SOLLMENGE      PD0…PD3     vier DIP-Schalter gegen 3,3 V (high-aktiv, PD0 = 1) → brauchen INPUT_PULLDOWN;
 *                              nur an der morpho-Leiste CN7. Offen und ohne Pull liest der Simulator 0 (echte Hardware: unbestimmt)
 *   MOTOR          PA9  (D8)   HIGH = Band läuft (ein/aus, keine PWM)
 *   WARNLEUCHTE    PA15 (D7)   HIGH = an (zeigt die Oberfläche aus dem Snapshot)
 *   ANZEIGE        PB0…PB6     7-Segment, gemeinsame Kathode, a…g (zeigt die Oberfläche aus dem Snapshot)
 *
 * Modell: Die Walze (Ø 50 mm) dreht mit der eingestellten Drehzahl (120/240/360 1/min), solange MOTOR HIGH ist; das
 * Band läuft dann mit v = n · π · d (240 1/min → 0,63 m/s). Hochlauf: gleichmäßig in 0,3 s auf v. Auslauf (seit 0.15.1):
 * MOTOR LOW bremst gleichmäßig auf 9 cm Bandweg bis zum Stillstand – so fällt die Flasche, die gerade gezählt wurde,
 * noch in die Kiste, die nächste erreicht die Lichtschranke nicht. Alles hängt nur vom Bandweg s ab: Flasche k
 * (Abstand 0,2 m, Ø 60 mm) steht bei x = s − k · 0,2 m; die Lichtschranke sitzt bei 1,45 m kurz vor dem Bandende,
 * bei 1,5 m (Mitte der Antriebswalze) fällt die Flasche in die Kiste. Der Drehgeber ist HIGH im ersten Drittel jeder
 * Teilung (18°), steigende Flanke am Anfang; im Hoch- und Auslauf ändert sich seine Periodendauer. Jede Pegeländerung
 * ist ein eigenes Szenen-Ereignis (`due`, Regel 0.8.1); die Zeit kommt nur aus dem Zyklenzähler.
 *
 * NICHT modelliert: Last und Massenträgheit im Einzelnen (Hochlauf/Auslauf gleichmäßig), Schlupf, Stau am Bandende,
 * Prellen der Lichtschranke und der DIP-Schalter, Schaltzeiten der Sensoren, schwebende Eingänge (offen ohne Pull = 0).
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const BOTTLES = {
  start: { pin: 'PA10', arduino: 'D2' },
  ls: { pin: 'PA4', arduino: 'A2' },
  enc: { pin: 'PA6', arduino: 'D12', channel: 'TIM3_CH1' },
  motor: { pin: 'PA9', arduino: 'D8' },
  warn: { pin: 'PA15', arduino: 'D7' },
  dip: ['PD0', 'PD1', 'PD2', 'PD3'] as readonly string[],
  seg: ['PB0', 'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'PB6'] as readonly string[],
  /** Walzendurchmesser (m), Teilung des Drehgebers, Anteil HIGH je Teilung */
  rollerD: 0.05, slots: 20, highFrac: 1 / 3,
  rpmChoices: [120, 240, 360] as readonly number[],
  rpm: 240,
  /** Band (m): Länge, Flaschenabstand, Flaschendurchmesser, Lichtschranke, Startweg (Flaschen schon auf dem Band) */
  bandM: 1.5, gapM: 0.2, bottleD: 0.06, lsAt: 1.45, s0: 1.1,
  /** Hochlauf (s) bis zur vollen Drehzahl, Bremsweg (m) beim Auslauf */
  upS: 0.3, brakeM: 0.09,
  /** Taster: Prelldauer und Mindestdruckzeit (ms) */
  bounceMs: 5, minHoldMs: 100,
  /** voreingestellte Sollmenge an den DIP-Schaltern */
  dip0: 5,
} as const;

/** Anteil der Prelldauer, bei dem der Kontakt wechselt (wie Besucherzähler/Codeschloss). */
const BOUNCE_PRESS = [0, 0.08, 0.19, 0.36, 0.52, 0.74, 1];
const BOUNCE_RELEASE = [0, 0.15, 0.38, 0.71, 1];
const EPS = 1e-9;

export interface BottlesView {
  id: 'bottles';
  t: number;
  /** MOTOR (PA9) HIGH */
  running: boolean;
  rpm: number;
  /** Bandtempo (m/s) – im Hoch- und Auslauf dazwischen, 0 im Stillstand */
  speed: number;
  /** Bandweg (m) – für Rollen und Drehgeberscheibe */
  s: number;
  /** Flaschen auf dem Band: Ort in m ab Bandanfang (0 … bandM) */
  bottles: number[];
  /** Strahl unterbrochen (PA4 LOW) */
  blocked: boolean;
  /** Pegel am Drehgeber (PA6) */
  enc: boolean;
  /** steigende Flanken des Drehgebers seit Reset */
  pulses: number;
  /** Flaschen in der Kiste */
  box: number;
  /** DIP-Schalter (0 … 15, PD0 = Bit 0) */
  dip: number;
  /** Kontakt START geschlossen (nach Prellen) und von der Oberfläche gehalten */
  contact: boolean;
  held: boolean;
  bounce: boolean;
}

export class BottlesScene implements SimScene {
  readonly sceneId = 'bottles' as const;
  readonly ownedPins: readonly string[] = [BOTTLES.start.pin, BOTTLES.ls.pin, BOTTLES.enc.pin, ...BOTTLES.dip];
  readonly watchPins: readonly string[] = [BOTTLES.motor.pin];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private rpm: number = BOTTLES.rpm;
  private running = false;
  /** Bandweg (m) und Tempo (m/s) zum Zyklus `at`; danach gleichmäßige Beschleunigung `acc` bis Zieltempo `vT` */
  private sAt: number = BOTTLES.s0;
  private vAt = 0;
  private vT = 0;
  private acc = 0;
  private at = 0;
  private motionDue = Infinity;
  private blocked = false;
  private enc = false;
  private pulses = 0;
  private boxBase = 0;
  private dip: number = BOTTLES.dip0;
  private bounce = true;
  private held = false;
  private contact = false;
  private pressedAt = 0;
  private queue: Array<{ at: number; on: boolean }> = [];

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  private ms(x: number): number { return Math.round((x * this.clockHz) / 1000); }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  /** volles Bandtempo (m/s) bei der eingestellten Drehzahl */
  private vFull(): number { return (this.rpm / 60) * Math.PI * BOTTLES.rollerD; }
  /** Dauer (s) der Beschleunigung ab `at` */
  private tAcc(): number { return this.acc === 0 ? 0 : Math.max(0, (this.vT - this.vAt) / this.acc); }
  private speedAt(c: number): number {
    const dt = Math.max(0, c - this.at) / this.clockHz, ta = this.tAcc();
    return dt < ta ? this.vAt + this.acc * dt : this.vT;
  }
  private posAt(c: number): number {
    const dt = Math.max(0, c - this.at) / this.clockHz, ta = this.tAcc();
    const tp = Math.min(dt, ta);
    return this.sAt + this.vAt * tp + (this.acc * tp * tp) / 2 + this.vT * (dt - tp);
  }
  /** Zeit (s) ab `at`, bis der Bandweg um ds weiter ist; Infinity = wird nicht erreicht */
  private timeFor(ds: number): number {
    const ta = this.tAcc();
    const dA = this.vAt * ta + (this.acc * ta * ta) / 2;
    if (ds <= dA && ta > 0) {
      const disc = this.vAt * this.vAt + 2 * this.acc * ds;
      if (disc < 0) return Infinity;
      return (-this.vAt + Math.sqrt(disc)) / this.acc;
    }
    return this.vT > 0 ? ta + (ds - dA) / this.vT : Infinity;
  }
  /** Bewegungszustand zum Zyklus c festhalten und neues Ziel setzen */
  private rebase(c: number): void {
    const s = this.posAt(c), v = this.speedAt(c);
    this.sAt = s; this.vAt = v; this.at = c;
    if (this.vAt === this.vT) this.acc = 0;
  }
  private target(): void {
    const vT = this.running ? this.vFull() : 0;
    this.vT = vT;
    if (this.vAt === vT) this.acc = 0;
    else if (vT > this.vAt) this.acc = this.vFull() / BOTTLES.upS;
    else if (vT === 0) this.acc = -(this.vAt * this.vAt) / (2 * BOTTLES.brakeM);
    else this.acc = -this.vFull() / BOTTLES.upS;
  }

  // ---------------- Zustände als Funktion des Bandwegs
  private static blockedAt(s: number): boolean {
    const y = s - BOTTLES.lsAt, g = BOTTLES.gapM, h = BOTTLES.bottleD / 2;
    if (y < -h) return false;
    const u = ((y % g) + g) % g;
    return u < h || u > g - h;
  }
  private static encAt(s: number): boolean {
    const p = (Math.PI * BOTTLES.rollerD) / BOTTLES.slots;
    const u = ((s % p) + p) % p;
    return u < p * BOTTLES.highFrac;
  }
  /** Anzahl Flaschen, die bis zum Bandweg s vom Band gefallen sind */
  private static droppedAt(s: number): number {
    return s >= BOTTLES.bandM ? Math.floor((s - BOTTLES.bandM) / BOTTLES.gapM + EPS) + 1 : 0;
  }
  /** nächste Stelle > s, an der sich Lichtschranke oder Drehgeber ändern */
  private static nextBoundary(s: number): number {
    const g = BOTTLES.gapM, h = BOTTLES.bottleD / 2, y = s - BOTTLES.lsAt;
    let best = Infinity;
    const kb = Math.floor(y / g);
    for (let j = -1; j <= 2; j++) {
      for (const b of [(kb + j) * g - h, (kb + j) * g + h]) {
        if (b >= -h - EPS && b > y + EPS && b < best) best = b;
      }
    }
    best += BOTTLES.lsAt;
    const p = (Math.PI * BOTTLES.rollerD) / BOTTLES.slots;
    const kp = Math.floor(s / p);
    for (let j = 0; j <= 2; j++) {
      for (const b of [(kp + j) * p, (kp + j) * p + p * BOTTLES.highFrac]) {
        if (b > s + EPS && b < best) best = b;
      }
    }
    return best;
  }

  private plan(): void {
    const sNext = BottlesScene.nextBoundary(this.sAt);
    const t = this.timeFor(sNext - this.sAt);
    if (!Number.isFinite(t)) this.motionDue = Infinity;
    else {
      this.motionDue = this.at + Math.max(1, Math.ceil(t * this.clockHz));
      this.nextS = sNext;
    }
    this.due = Math.min(this.motionDue, this.queue.length ? this.queue[0].at : Infinity);
  }
  private nextS = 0;

  /** Pegel der Sensoren aus dem Bandweg übernehmen und treiben */
  private applySensors(s: number, force = false): void {
    const b = BottlesScene.blockedAt(s + EPS), e = BottlesScene.encAt(s + EPS);
    if (force || b !== this.blocked) { this.blocked = b; this.io?.drive(BOTTLES.ls.pin, b ? false : null); }
    if (force || e !== this.enc) {
      if (e && !this.enc && !force) this.pulses++;
      this.enc = e; this.io?.drive(BOTTLES.enc.pin, e);
    }
  }
  private applyDip(): void {
    BOTTLES.dip.forEach((pin, i) => this.io?.drive(pin, (this.dip >> i) & 1 ? true : null));
  }

  reset(): void {
    this.at = this.now();
    this.sAt = BOTTLES.s0;
    this.vAt = this.vT = this.acc = 0;
    this.running = false;
    this.pulses = 0;
    this.boxBase = 0;
    this.held = false;
    this.contact = false;
    this.queue = [];
    this.io?.drive(BOTTLES.start.pin, null);
    this.applyDip();
    this.applySensors(this.sAt, true);
    this.plan();
  }

  command(cmd: SceneCmd): boolean {
    if (cmd !== 'swapBox') return false;
    this.boxBase = BottlesScene.droppedAt(this.posAt(this.now()));
    return true;
  }

  param(name: string, value: number, cycle: number): boolean {
    if (name === 'bounce') { this.bounce = value !== 0; return true; }
    if (name === 'dip') {
      this.dip = Math.max(0, Math.min(15, Math.round(value) || 0));
      this.applyDip();
      return true;
    }
    if (name === 'rpm') {
      const v = Math.round(value);
      if (!BOTTLES.rpmChoices.includes(v)) return false;
      this.rebase(Math.max(this.at, cycle));
      this.rpm = v;
      this.target();
      this.plan();
      return true;
    }
    if (name === 'pressAt') {
      // nur für Tests (Vergleich mit/ohne Überspringen): ein Druck auf START zur festen Zeit value (ms), Dauer minHoldMs
      const t0 = this.ms(value), t1 = t0 + this.ms(BOTTLES.minHoldMs);
      const add = (t: number, frac: number[], on: boolean) => frac.forEach((f, i) => this.queue.push({ at: t + (this.bounce ? this.ms(f * BOTTLES.bounceMs) : 0), on: i % 2 === 0 ? on : !on }));
      if (this.bounce) { add(t0, BOUNCE_PRESS, true); add(t1, BOUNCE_RELEASE, false); }
      else { this.queue.push({ at: t0, on: true }, { at: t1, on: false }); }
      this.queue.sort((x, y) => x.at - y.at);
      this.plan();
      return true;
    }
    if (name === 'start') {
      const on = value !== 0;
      if (on === this.held) return true;
      this.held = on;
      let t0 = cycle;
      if (on) this.pressedAt = cycle;
      else t0 = Math.max(cycle, this.pressedAt + this.ms(BOTTLES.minHoldMs));
      this.queue = [];
      if (this.bounce) {
        const frac = on ? BOUNCE_PRESS : BOUNCE_RELEASE;
        frac.forEach((f, i) => this.queue.push({ at: t0 + this.ms(f * BOTTLES.bounceMs), on: i % 2 === 0 ? on : !on }));
      } else this.queue.push({ at: t0, on });
      this.plan();
      if (this.now() >= this.due) this.tick();
      return true;
    }
    return false;
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== BOTTLES.motor.pin || level === this.running) return;
    this.rebase(Math.max(cycle, this.at));
    this.running = level;
    this.target();
    this.plan();
  }

  tick(): void {
    const now = this.now();
    // Taster
    while (this.queue.length && this.queue[0].at <= now) {
      const e = this.queue.shift()!;
      if (e.on !== this.contact) { this.contact = e.on; this.io?.drive(BOTTLES.start.pin, e.on ? false : null); }
    }
    // Band: alle fälligen Grenzen der Reihe nach (bei großem Sprung mehrere)
    let guard = 0;
    while (this.motionDue <= now && guard++ < 10000) {
      this.rebase(this.motionDue);
      this.sAt = this.nextS;
      this.applySensors(this.sAt);
      this.plan();
    }
    this.due = Math.min(this.motionDue, this.queue.length ? this.queue[0].at : Infinity);
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  view(): BottlesView {
    const c = this.now();
    const s = this.posAt(c);
    const g = BOTTLES.gapM;
    const bottles: number[] = [];
    for (let k = Math.max(0, Math.ceil((s - BOTTLES.bandM) / g - EPS)); k <= Math.floor(s / g + EPS); k++) {
      const x = s - k * g;
      if (x >= 0 && x <= BOTTLES.bandM) bottles.push(x);
    }
    return {
      id: 'bottles',
      t: c / this.clockHz,
      running: this.running,
      rpm: this.rpm,
      speed: this.speedAt(c),
      s,
      bottles,
      blocked: this.blocked,
      enc: this.enc,
      pulses: this.pulses,
      box: BottlesScene.droppedAt(s) - this.boxBase,
      dip: this.dip,
      contact: this.contact,
      held: this.held,
      bounce: this.bounce,
    };
  }
}
