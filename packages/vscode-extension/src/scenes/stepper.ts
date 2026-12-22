/**
 * Szene „Schrittmotor mit H-Brücke (GPIO)“ (seit 0.11.0): ein ganz einfacher bipolarer Schrittmotor mit zwei Spulen
 * (A und B) an einem Treiber mit zwei H-Brücken wie das L298N-Modul. Vier GPIOs steuern den Treiber:
 *   IN1 = PB3 (D3), IN2 = PB4 (D5) → H-Brücke A / Spule A
 *   IN3 = PB5 (D6), IN4 = PB0 (D10) → H-Brücke B / Spule B      (ENA/ENB fest an)
 * Pins laut UM2953 Tab. 11 am Arduino-Stecker, laut Pinprüfung 0.6.9 frei.
 *
 * Treiber (vereinfacht wie L298N): Jeder Eingang schaltet eine Halbbrücke – HIGH → oberer Transistor leitet,
 * LOW → unterer Transistor leitet. Strom fließt nur, wenn die beiden Eingänge einer Brücke verschieden sind:
 *   IN1 = 1, IN2 = 0 → Strom durch Spule A in +-Richtung;  IN1 = 0, IN2 = 1 → −-Richtung;
 *   0/0 oder 1/1 → Spule über zwei Transistoren kurzgeschlossen, kein Strom aus der Versorgung (beim L298N „Bremse“).
 *
 * Motor (Lehrmodell): Stator mit zwei Spulenpaaren (A oben/unten, B rechts/links), Rotor = Dauermagnet (1 Polpaar)
 * → 4 Vollschritte je Umdrehung (90°), Halbschritt 45°. Der Nordpol des Rotors zeigt zur Feldrichtung:
 *   A+ → 0° (oben), B+ → 90° (rechts), A− → 180°, B− → 270°, A und B gleichzeitig → dazwischen (45°, 135°, …).
 * Der Rotor dreht mit fester Geschwindigkeit (90° in 10 ms) auf kürzestem Weg zur Feldrichtung und bleibt dort.
 * Steht das Feld genau gegenüber (180°), wirkt keine Kraft: der Rotor bleibt stehen. Ohne Strom bleibt er, wo er ist.
 * Folgen die Schritte schneller als der Rotor laufen kann (kürzer als 10 ms je Vollschritt), läuft das Feld davon,
 * der Rotor pendelt oder bleibt hängen: Schrittverlust (ergibt sich aus dem Modell, keine Sonderregel).
 * Geschlossen gerechnet aus den Flanken (zyklengenau), Zeit nur aus dem Zyklenzähler.
 *
 * Schrittzähler: Jede Änderung der Feldrichtung zählt mit dem kürzesten Winkel (±90° = ±1 Schritt, ±45° = ±½);
 * ein Sprung um genau 180° zählt nicht. „Verlorene Schritte“ = Abstand zwischen gezählter Feldlage und Rotorlage
 * (in Vollschritten), wenn der Rotor steht.
 *
 * Die Szene liest nur die Pegel der vier Ausgänge und treibt keine Pins (Regel 0.8.1: nichts zu melden).
 *
 * NICHT modelliert: Induktivität/Stromanstieg, Rastmoment ohne Strom, Last, Trägheit/Überschwingen, Mikroschritt,
 * Freilaufdioden, Spannungsabfall der Transistoren, ENA/ENB (fest an), Übertemperatur.
 */
import { M, type Msg } from '../i18n.ts';
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const STEPPER = {
  pins: { IN1: 'PB3', IN2: 'PB4', IN3: 'PB5', IN4: 'PB0' },
  arduino: { IN1: 'D3', IN2: 'D5', IN3: 'D6', IN4: 'D10' },
  /** Rotor läuft 90° in … ms */
  moveMs: 10,
  /** „Nächster Schritt“: so lange (ms) nach der ersten Änderung der Spulenströme anhalten (Rotor steht dann) */
  pauseAfterMs: 12,
  /** Vollschritte je Umdrehung (Modell) und bei üblichen Motoren (nur Text) */
  stepsPerRev: 4, realStepsPerRev: 200,
} as const;

export type InName = 'IN1' | 'IN2' | 'IN3' | 'IN4';
const IN_NAMES: readonly InName[] = ['IN1', 'IN2', 'IN3', 'IN4'];

/** Strom einer Brücke: +1, −1 oder 0 */
export function coilCurrent(a: boolean, b: boolean): -1 | 0 | 1 {
  return a === b ? 0 : a ? 1 : -1;
}

/** Feldrichtung (°, 0 = oben, im Uhrzeigersinn) aus den Spulenströmen; null = kein Strom */
export function fieldAngle(a: number, b: number): number | null {
  if (a === 0 && b === 0) return null;
  const d = Math.round((Math.atan2(b, a) * 180) / Math.PI);   // Ströme ±1/0 → Vielfache von 45°
  return ((d % 360) + 360) % 360;
}

/** kürzester Winkel von `from` nach `to` in (−180, 180]; 180 = genau gegenüber */
function wrap(d: number): number {
  let x = ((d % 360) + 360) % 360;
  if (x > 180) x -= 360;
  return x;
}

export interface StepperView {
  id: 'stepper';
  /** Simulationszeit (s) */
  t: number;
  /** Pegel der vier Eingänge des Treibers */
  inputs: Record<InName, boolean>;
  /** Strom durch Spule A/B: +1, −1, 0 */
  coilA: -1 | 0 | 1;
  coilB: -1 | 0 | 1;
  /** Feldrichtung (°) oder null */
  field: number | null;
  /** Rotorwinkel (°, fortlaufend, nicht auf 0 … 360 begrenzt) */
  rotor: number;
  /** Rotor dreht gerade */
  moving: boolean;
  /** gezählte Schritte der Ansteuerung (Vollschritte, Halbschritt = 0,5) */
  steps: number;
  /** verlorene Vollschritte (nur wenn der Rotor steht, sonst 0) */
  lost: number;
}

export class StepperScene implements SimScene {
  readonly sceneId = 'stepper' as const;
  readonly ownedPins: readonly string[] = [];
  readonly watchPins: readonly string[] = IN_NAMES.map((n) => STEPPER.pins[n]);
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  /** Grad je Zyklus */
  private readonly speed: number;
  private level: Record<InName, boolean> = { IN1: false, IN2: false, IN3: false, IN4: false };
  private pos = 0;
  private at = 0;
  private target = 0;
  /** letzte Feldrichtung ≠ null und fortlaufende Feldlage */
  private lastField: number | null = null;
  private fieldU = 0;
  private started = false;
  /** „Nächster Schritt“: wartet auf eine Änderung der Spulenströme, hält dann `pauseAfterMs` später an */
  private armed = false;
  private pauseMsg: Msg | null = null;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
    this.speed = 90 / ((STEPPER.moveMs / 1000) * this.clockHz);
  }

  private now(): number { return this.io ? this.io.now() : 0; }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.level = { IN1: false, IN2: false, IN3: false, IN4: false };
    this.pos = 0; this.at = this.now(); this.target = 0;
    this.lastField = null; this.fieldU = 0; this.started = false;
    this.armed = false; this.due = Infinity; this.pauseMsg = null;
  }

  command(cmd: SceneCmd): boolean {
    if (cmd !== 'nextStep') return false;
    this.armed = true;
    this.due = Infinity;
    return true;
  }
  tick(): void {
    if (this.now() < this.due) return;
    this.due = Infinity;
    this.armed = false;
    const [a, b] = this.coils();
    const sign = (c: number): Msg => (c > 0 ? '+' : c < 0 ? '−' : M(' aus'));
    this.pauseMsg = M('Nach dem Schritt angehalten (Spule A{0}, Spule B{1}). Weiter mit „Nächster Schritt“ oder ▶ Start.', sign(a), sign(b));
  }
  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }
  takePause(): Msg | null { const m = this.pauseMsg; this.pauseMsg = null; return m; }

  private posAt(c: number): number {
    const d = (c - this.at) * this.speed;
    return this.target > this.pos ? Math.min(this.target, this.pos + d) : Math.max(this.target, this.pos - d);
  }

  private coils(): [-1 | 0 | 1, -1 | 0 | 1] {
    const l = this.level;
    return [coilCurrent(l.IN1, l.IN2), coilCurrent(l.IN3, l.IN4)];
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    const name = IN_NAMES.find((n) => STEPPER.pins[n] === pin);
    if (!name || this.level[name] === level) return;
    const [a0, b0] = this.coils();
    this.level[name] = level;
    const [a, b] = this.coils();
    if (this.armed && this.due === Infinity && (a !== a0 || b !== b0)) {
      this.due = cycle + Math.round((STEPPER.pauseAfterMs / 1000) * this.clockHz);
    }
    const f = fieldAngle(a, b);
    this.pos = this.posAt(cycle);
    this.at = cycle;
    if (f === null) { this.target = this.pos; return; }
    // Schrittzähler: kürzester Winkel zur letzten Feldrichtung
    if (!this.started) { this.fieldU = this.pos + wrap(f - this.pos); this.started = true; }
    else if (this.lastField !== null) {
      const d = wrap(f - this.lastField);
      if (d !== 180) this.fieldU = Math.round((this.fieldU + d) * 1e6) / 1e6;
    }
    this.lastField = f;
    const e = wrap(f - this.pos);
    // Ziel auf 1e-6° runden, damit sich über viele Schritte keine Rundungsfehler aufsummieren
    this.target = e === 180 ? this.pos : Math.round((this.pos + e) * 1e6) / 1e6;
  }

  view(): StepperView {
    const now = this.now();
    const p = this.posAt(now);
    const [a, b] = this.coils();
    const moving = p !== this.target;
    const f = fieldAngle(a, b);
    let lost = 0;
    if (!moving && this.started) lost = Math.round((this.fieldU - p) / 90);
    return {
      id: 'stepper',
      t: now / this.clockHz,
      inputs: { ...this.level },
      coilA: a, coilB: b,
      field: f,
      rotor: p,
      moving,
      steps: this.started ? this.fieldU / 90 : 0,
      lost,
    };
  }
}
