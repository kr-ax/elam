/**
 * Szene „Servomotor (PWM)“ (seit 0.11.0): ein typischer Modellbau-Servo (wie SG90) an PC7 (Arduino D9, TIM3_CH2),
 * mit Außenansicht (Gehäuse, Abtriebshebel, Winkelskala 0 … 180°), Innenansicht (Gleichstrommotor, Getriebe,
 * Potentiometer, Regelelektronik) und Funktionsweise (Pulsfolge → Sollwinkel, Poti → Istwinkel, Abweichung → Motor).
 *
 * Steuersignal: Pulsbreite 0,5 ms = 0°, 1,5 ms = 90°, 2,5 ms = 180°, dazwischen linear (Festlegung des Nutzers
 * 26.11.2026), kürzere/längere Pulse begrenzt auf 0°/180°. Pulse unter 0,3 ms oder über 2,7 ms erkennt der Servo
 * nicht. Der neue Sollwinkel gilt ab der fallenden Flanke. Kommt 60 ms (3 Perioden) lang kein erkannter Puls,
 * schaltet die Regelung ab („kraftlos“): der Motor steht, der Hebel bleibt, wo er ist. Vor dem ersten Puls ebenso.
 *
 * Regelung (vereinfacht, Lehrmodell): Abweichung e = Soll − Ist. Der Motor dreht den Abtrieb mit
 * ω = k · e, begrenzt auf ±ω_max (ω_max = 600°/s, wie „0,1 s/60°“ beim SG90; k = 20 1/s → bis 30° Abweichung
 * volle Geschwindigkeit, darunter immer langsamer). Ist |e| ≤ Totzone (0,4°), steht der Motor.
 * Geschlossen gerechnet (linearer Abschnitt, dann e-Funktion bis zur Totzone) – kein Zeitschritt, zyklengenau.
 * Motor und Abtrieb sind über das Getriebe starr gekoppelt: Motorwinkel = Abtriebswinkel × Untersetzung
 * (gezeichnet vereinfacht 1 : 12; die Oberfläche rechnet ihn selbst aus dem Istwinkel).
 * Potentiometer: Schleifer auf der Abtriebsachse, U_Poti = Ist / 180° · 5 V (Servo an 5 V).
 *
 * Die Szene liest nur den Pegel an PC7 (Hardware-PWM, analogWrite, Servo-Bibliothek und Software-Pulse wirken
 * gleich) und treibt keine Pins (Regel 0.8.1: nichts zu melden). Alle Zeiten aus dem Zyklenzähler.
 *
 * NICHT modelliert: Last am Hebel, Trägheit/Überschwingen, Zittern, Stromaufnahme, Versorgungsspannung,
 * Auswertung der Periode (der Servo achtet nur auf die Pulsbreite), Unterschiede analoger/digitaler Servos.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const SERVOMOTOR = {
  pin: 'PC7', arduino: 'D9', channel: 'TIM3_CH2',
  /** Pulsbreite (ms) für 0° und 180° */
  minMs: 0.5, maxMs: 2.5,
  /** kürzere/längere Pulse erkennt der Servo nicht (ms) */
  acceptMinMs: 0.3, acceptMaxMs: 2.7,
  /** übliche Periode (ms) – nur für Texte, das Modell wertet die Periode nicht aus */
  periodMs: 20,
  /** ohne erkannten Puls so lange (ms) → Regelung aus */
  gapMs: 60,
  /** höchste Drehgeschwindigkeit des Abtriebs (°/s) und Verstärkung des Reglers (1/s) */
  maxSpeed: 600, gain: 20,
  /** Totzone (°): kleinere Abweichung → Motor steht */
  deadband: 0.4,
  /** Untersetzung des gezeichneten Getriebes (Motor : Abtrieb) */
  ratio: 12,
  /** Versorgung des Potentiometers (V) */
  potV: 5,
  /** Lage vor dem ersten Puls (°) */
  startDeg: 0,
} as const;

/** Winkel (°) zu einer Pulsbreite (ms), begrenzt auf 0 … 180 */
export function servoDeg(ms: number): number {
  const S = SERVOMOTOR;
  return Math.max(0, Math.min(180, ((ms - S.minMs) / (S.maxMs - S.minMs)) * 180));
}

export interface ServomotorView {
  id: 'servomotor';
  /** Simulationszeit (s) */
  t: number;
  /** Istwinkel des Abtriebs (°, 0 … 180) */
  angle: number;
  /** Sollwinkel (°) aus dem letzten erkannten Puls, null = noch keiner */
  targetDeg: number | null;
  /** Regelung an (erkannte Pulse kommen) */
  powered: boolean;
  /** Drehgeschwindigkeit des Abtriebs (°/s, Vorzeichen = Richtung; 0 = steht) */
  speed: number;
  /** Spannung am Poti-Schleifer (V) */
  potV: number;
  pulse: {
    pin: string;
    /** letzte Pulsbreite und Periode (ms), null = noch keine */
    widthMs: number | null;
    periodMs: number | null;
    /** letzter Puls erkannt (0,3 … 2,7 ms) */
    recognized: boolean;
    /** irgendwelche Pulse kommen (letzte steigende Flanke vor höchstens 60 ms) */
    active: boolean;
  };
}

export class ServomotorScene implements SimScene {
  readonly sceneId = 'servomotor' as const;
  readonly ownedPins: readonly string[] = [];
  readonly watchPins: readonly string[] = [SERVOMOTOR.pin];
  readonly due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly gap: number;
  /** Zustand ab Zyklus `at`: Lage `pos` (°), Ziel `target` (°) */
  private pos: number = SERVOMOTOR.startDeg;
  private at = 0;
  private target: number | null = null;
  /** Ende des letzten erkannten Pulses (Zyklus) */
  private lastOk: number | null = null;
  private rise: number | null = null;
  private lastRise: number | null = null;
  private period: number | null = null;
  private width: number | null = null;
  private recognized = false;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
    this.gap = Math.round((SERVOMOTOR.gapMs / 1000) * this.clockHz);
  }

  private now(): number { return this.io ? this.io.now() : 0; }

  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.pos = SERVOMOTOR.startDeg; this.at = this.now(); this.target = null; this.lastOk = null;
    this.rise = null; this.lastRise = null; this.period = null; this.width = null; this.recognized = false;
  }

  command(_cmd: SceneCmd): boolean { return false; }
  tick(): void {}
  nextEventCycles(): number { return Infinity; }

  /** Zyklus, bis zu dem die Regelung (ab `at`) läuft */
  private runEnd(c: number): number {
    if (this.target === null || this.lastOk === null) return this.at;
    return Math.max(this.at, Math.min(c, this.lastOk + this.gap));
  }

  /** Lage (°) und Geschwindigkeit (°/s) nach `dt` Sekunden Regelung ab (pos, target) */
  private static evolve(pos: number, target: number, dt: number): { pos: number; speed: number } {
    const S = SERVOMOTOR;
    const e0 = target - pos, s = Math.sign(e0);
    let E = Math.abs(e0);
    if (E <= S.deadband) return { pos, speed: 0 };
    const Es = S.maxSpeed / S.gain;                  // ab hier proportional
    let t = dt;
    if (E > Es) {
      const t1 = (E - Es) / S.maxSpeed;
      if (t < t1) return { pos: target - s * (E - S.maxSpeed * t), speed: s * S.maxSpeed };
      t -= t1; E = Es;
    }
    const t2 = Math.log(E / S.deadband) / S.gain;    // bis zur Totzone
    if (t >= t2) return { pos: target - s * S.deadband, speed: 0 };
    const Et = E * Math.exp(-S.gain * t);
    return { pos: target - s * Et, speed: s * S.gain * Et };
  }

  private stateAt(c: number): { pos: number; speed: number } {
    if (this.target === null) return { pos: this.pos, speed: 0 };
    const end = this.runEnd(c);
    const r = ServomotorScene.evolve(this.pos, this.target, (end - this.at) / this.clockHz);
    // nach dem Abschalten (keine Pulse) steht der Motor
    return end < c ? { pos: r.pos, speed: 0 } : r;
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== SERVOMOTOR.pin) return;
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
    this.recognized = ms >= SERVOMOTOR.acceptMinMs && ms <= SERVOMOTOR.acceptMaxMs;
    if (!this.recognized) return;
    // Zustand bis hier fortschreiben (auch über eine stromlose Lücke), dann mit neuem Soll weiter
    this.pos = this.stateAt(cycle).pos;
    this.at = cycle;
    this.target = servoDeg(ms);
    this.lastOk = cycle;
  }

  view(): ServomotorView {
    const now = this.now();
    const st = this.stateAt(now);
    const S = SERVOMOTOR;
    return {
      id: 'servomotor',
      t: now / this.clockHz,
      angle: st.pos,
      targetDeg: this.target,
      powered: this.lastOk !== null && now - this.lastOk <= this.gap,
      speed: st.speed,
      potV: (st.pos / 180) * S.potV,
      pulse: {
        pin: S.pin,
        widthMs: this.width === null ? null : (this.width / this.clockHz) * 1000,
        periodMs: this.period === null ? null : (this.period / this.clockHz) * 1000,
        recognized: this.recognized,
        active: this.lastRise !== null && now - this.lastRise <= this.gap,
      },
    };
  }
}
