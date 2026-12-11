/**
 * Szene „Wassertank mit Füllstandssensor“ (seit 0.10.0, Gruppe ADC): Umwelt-Modell ohne DOM, gut testbar.
 *
 * Ein Tank (0 … 100 % Füllstand) hat einen Füllstandssensor an PA0 (Arduino A0, ADC_IN0): Spannung U_e linear,
 * 0 V = leer, 3,3 V = voll. Eine Pumpe an PA6 (Arduino D12) füllt bei HIGH mit 5 %/s nach (leer → voll in 20 s).
 * Ein Abfluss mit Schieber (Oberfläche, 0 … 100 % offen) lässt 0 … 3 %/s ab, unabhängig vom Füllstand, solange
 * Wasser im Tank ist. Über 100 % läuft der Tank über (der Füllstand bleibt 100 %), bei 0 % ist er leer.
 *
 * Der Füllstand ändert sich zwischen zwei Ereignissen (Pumpe an/aus, Schieber verstellt) mit konstanter Rate und
 * wird geschlossen gerechnet: L(t) = min(100, max(0, L0 + r · (t − t0))). Der ADC fragt die Spannung zum Zyklus am
 * Ende der Abtastzeit ab (`analogVoltage`). Die Szene treibt keine digitalen Pins und liest nur PA6.
 * Alle Zeiten aus dem Zyklenzähler (nie Wanduhr).
 *
 * NICHT modelliert: Wellen, Füllstand abhängiger Abfluss (Torricelli), Anlaufzeit der Pumpe, Sensorrauschen,
 * Sensor-Ausgangswiderstand, Wassermenge in Litern.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const TANK = {
  sensor: 'PA0', sensorArduino: 'A0', sensorChannel: 'ADC_IN0',
  pump: 'PA6', pumpArduino: 'D12',
  /** Referenz U_VCC (V) */
  vref: 3.3,
  /** Zulauf der Pumpe (%/s) und größter Abfluss bei ganz offenem Schieber (%/s) */
  pumpRate: 5, drainMax: 3,
  /** Startwerte nach Reset */
  startLevel: 20, startDrain: 50,
} as const;

export interface TankView {
  id: 'tank';
  /** Simulationszeit (s) */
  t: number;
  /** Füllstand 0 … 100 % */
  level: number;
  /** Sensorspannung U_e (V) */
  voltage: number;
  pump: boolean;
  /** Schieber 0 … 100 % offen */
  drain: number;
  /** Zulauf und Abfluss gerade (%/s) */
  inflow: number;
  outflow: number;
  /** Tank voll, Pumpe läuft → Wasser läuft über */
  overflow: boolean;
  /** Tank leer */
  empty: boolean;
}

export class TankScene implements SimScene {
  readonly sceneId = 'tank' as const;
  readonly ownedPins: readonly string[] = [];
  readonly watchPins: readonly string[] = [TANK.pump];
  readonly due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private level0: number = TANK.startLevel;
  private at = 0;
  private pump = false;
  private drain: number = TANK.startDrain;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.level0 = TANK.startLevel;
    this.at = this.now();
    this.pump = false;
    // Schieber bleibt, wie ihn die Oberfläche gestellt hat
  }

  /** Rate (%/s) im aktuellen Abschnitt bei Füllstand > 0 */
  private rate(): number {
    return (this.pump ? TANK.pumpRate : 0) - (this.drain / 100) * TANK.drainMax;
  }

  /** Füllstand zum Zyklus c (c ≥ at; für c < at gilt der Stand bei at) */
  levelAt(c: number): number {
    const dt = Math.max(0, c - this.at) / this.clockHz;
    return Math.min(100, Math.max(0, this.level0 + this.rate() * dt));
  }

  /** Abschnitt bis Zyklus c abschließen (vor jeder Änderung von Pumpe oder Schieber) */
  private settle(c: number): void {
    const t = Math.max(c, this.at);
    this.level0 = this.levelAt(t);
    this.at = t;
  }

  analogVoltage(pin: string, cycle: number): number | null {
    if (pin !== TANK.sensor) return null;
    return (this.levelAt(cycle) / 100) * TANK.vref;
  }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== TANK.pump || level === this.pump) return;
    this.settle(cycle);
    this.pump = level;
  }

  param(name: string, value: number, cycle: number): boolean {
    if (name !== 'drain' || !Number.isFinite(value)) return false;
    this.settle(cycle);
    this.drain = Math.max(0, Math.min(100, Math.round(value)));
    return true;
  }

  /** Nur für Tests: Füllstand setzen */
  setLevel(level: number): void {
    this.at = this.now();
    this.level0 = Math.max(0, Math.min(100, level));
  }

  command(_cmd: SceneCmd): boolean { return false; }
  tick(): void {}
  nextEventCycles(): number { return Infinity; }

  view(): TankView {
    const c = this.now();
    const level = this.levelAt(c);
    const out = level > 0 || this.pump ? (this.drain / 100) * TANK.drainMax : 0;
    return {
      id: 'tank',
      t: c / this.clockHz,
      level,
      voltage: (level / 100) * TANK.vref,
      pump: this.pump,
      drain: this.drain,
      inflow: this.pump ? TANK.pumpRate : 0,
      outflow: level > 0 ? out : 0,
      overflow: level >= 100 && this.pump && this.rate() > 0,
      empty: level <= 0,
    };
  }
}
