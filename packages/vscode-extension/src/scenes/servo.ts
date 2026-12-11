/**
 * Szene „Schranke mit Servo“ (seit 0.9.0, schlicht): nur ein Schrankenbaum an einem Modellbau-Servo an PC7
 * (Arduino D9, TIM3_CH2). Kein Zug, keine Straße, keine Kontakte (Wunsch des Nutzers: einfach halten).
 *
 * Servo: Pulsbreite 1,0 ms = oben (0°), 2,0 ms = unten (90°), dazwischen linear, außerhalb auf 0°/90° begrenzt;
 * Pulse < 0,5 ms oder > 2,5 ms erkennt er nicht. Der neue Sollwinkel gilt ab der fallenden Flanke; der Baum fährt
 * gleichmäßig 90° in 1,0 s dorthin. Ohne Pulse bleibt er stehen. Die Szene liest nur den Pegel an PC7
 * (Hardware-PWM, analogWrite und Software-Pulse wirken gleich) und treibt keine Pins.
 * Alle Zeiten aus dem Zyklenzähler (nie Wanduhr).
 *
 * NICHT modelliert: Totzone, Zittern, Überschwingen, kraftloser Servo ohne Pulse, Stromaufnahme.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import { CROSSING, type ServoView } from './crossing.ts';

/** Servo-Daten (dieselben wie beim Bahnübergang mit Servo) */
export const SERVO = CROSSING.servo;

export interface ServoBarrierView {
  id: 'servo';
  /** Simulationszeit (s) */
  t: number;
  /** Winkel 0 (oben) … 90 (unten) */
  angle: number;
  /** Bewegung: 1 = senkt sich, −1 = hebt sich, 0 = steht */
  dir: -1 | 0 | 1;
  servo: ServoView;
}

export class ServoScene implements SimScene {
  readonly sceneId = 'servo' as const;
  readonly ownedPins: readonly string[] = [];
  readonly watchPins: readonly string[] = [SERVO.pin];
  readonly due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly full: number;
  private pos = 0;
  private at = 0;
  private target = 0;
  private rise: number | null = null;
  private lastRise: number | null = null;
  private period: number | null = null;
  private width: number | null = null;
  private recognized = false;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
    this.full = Math.round(SERVO.moveS * this.clockHz);
  }

  private now(): number { return this.io ? this.io.now() : 0; }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.pos = 0; this.at = this.now(); this.target = 0;
    this.rise = null; this.lastRise = null; this.period = null; this.width = null; this.recognized = false;
  }

  command(_cmd: SceneCmd): boolean { return false; }
  tick(): void {}
  nextEventCycles(): number { return Infinity; }

  /** Lage (Zyklen Fahrweg, 0 = oben … full = unten) zum Zyklus c */
  private posAt(c: number): number {
    const d = c - this.at;
    return this.target > this.pos ? Math.min(this.target, this.pos + d) : Math.max(this.target, this.pos - d);
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== SERVO.pin) return;
    if (level) {
      if (this.lastRise !== null) this.period = cycle - this.lastRise;
      this.lastRise = cycle;
      this.rise = cycle;
      return;
    }
    if (this.rise === null) return;
    const w = cycle - this.rise;
    this.rise = null;
    this.width = w;
    const ms = (w / this.clockHz) * 1000;
    this.recognized = ms >= SERVO.acceptMinMs && ms <= SERVO.acceptMaxMs;
    if (!this.recognized) return;
    const deg = Math.max(0, Math.min(90, ((ms - SERVO.upMs) / (SERVO.downMs - SERVO.upMs)) * 90));
    const t = Math.round((deg / 90) * this.full);
    if (t === this.target) return;
    this.pos = this.posAt(cycle);
    this.at = cycle;
    this.target = t;
  }

  view(): ServoBarrierView {
    const now = this.now();
    const p = this.posAt(now);
    return {
      id: 'servo',
      t: now / this.clockHz,
      angle: (p / this.full) * 90,
      dir: p === this.target ? 0 : this.target > p ? 1 : -1,
      servo: {
        pin: SERVO.pin,
        widthMs: this.width === null ? null : (this.width / this.clockHz) * 1000,
        periodMs: this.period === null ? null : (this.period / this.clockHz) * 1000,
        recognized: this.recognized,
        active: this.lastRise !== null && now - this.lastRise <= Math.round(0.06 * this.clockHz),
        targetDeg: (this.target / this.full) * 90,
      },
    };
  }
}
