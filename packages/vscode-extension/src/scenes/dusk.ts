/**
 * Szene „Dämmerungsschalter“ (seit 0.10.0, Gruppe ADC): Umwelt-Modell ohne DOM, gut testbar.
 *
 * Ein Lichtsensor (LDR im Spannungsteiler, vereinfacht linear) liegt an PA0 (Arduino A0, ADC_IN0):
 * U_e = Helligkeit · 3,3 V (0 V = dunkel, 3,3 V = hell) plus ein leichtes Rauschen von höchstens ± 1 % von 3,3 V
 * (± 33 mV). Das Rauschen ist fest aus dem Zyklenzähler berechnet (jede Millisekunde ein neuer Wert, immer dieselbe
 * Folge), damit Läufe wiederholbar sind. Die Straßenlampe an PA6 (Arduino D12) leuchtet bei HIGH.
 *
 * Helligkeit: von Hand (Schieber 0 … 100 %) oder automatisch („Tageslauf“, ein Tag = 60 s Simulationszeit):
 * H(t) = 50 % − 50 % · cos(2π · t / 60 s) mit t = Simulationszeit seit Reset: 0 s Mitternacht (0 %), 15 s Morgen
 * (50 %), 30 s Mittag (100 %), 45 s Abend (50 %). Die Szene treibt keine digitalen Pins und liest nur PA6.
 *
 * NICHT modelliert: Kennlinie eines echten LDR (logarithmisch, träge), Wolken, Fremdlicht der eigenen Lampe,
 * Sensor-Ausgangswiderstand.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const DUSK = {
  sensor: 'PA0', sensorArduino: 'A0', sensorChannel: 'ADC_IN0',
  lamp: 'PA6', lampArduino: 'D12',
  vref: 3.3,
  /** Rauschen: höchstens ± noise · vref, neuer Wert alle noiseMs */
  noise: 0.01, noiseMs: 1,
  /** Länge eines Tages im Tageslauf (s) */
  dayS: 60,
  /** Startwerte: Automatik aus, Helligkeit 80 % */
  startLight: 80,
} as const;

export interface DuskView {
  id: 'dusk';
  t: number;
  /** Helligkeit 0 … 100 % (ohne Rauschen) */
  light: number;
  /** Sensorspannung U_e (V) mit Rauschen, im aktuellen Zyklus */
  voltage: number;
  auto: boolean;
  /** Schieberstellung (Hand) */
  manual: number;
  lamp: boolean;
  /** Tageszeit im Tageslauf 0 … 24 h (nur Anzeige) */
  hour: number;
}

/** Feste Pseudozufallszahl −1 … 1 für den Index k (gleiche Folge bei jedem Lauf). */
export function duskNoise(k: number): number {
  let x = (k | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return ((x >>> 0) / 0xffff_ffff) * 2 - 1;
}

export class DuskScene implements SimScene {
  readonly sceneId = 'dusk' as const;
  readonly ownedPins: readonly string[] = [];
  readonly watchPins: readonly string[] = [DUSK.lamp];
  readonly due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private auto = false;
  private manual: number = DUSK.startLight;
  private lamp = false;
  /** Zyklus des Resets (Ursprung des Tageslaufs) */
  private origin = 0;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }
  reset(): void { this.origin = this.now(); this.lamp = false; }

  /** Helligkeit 0 … 100 % zum Zyklus c (ohne Rauschen) */
  lightAt(c: number): number {
    if (!this.auto) return this.manual;
    const t = Math.max(0, c - this.origin) / this.clockHz;
    return 50 - 50 * Math.cos((2 * Math.PI * t) / DUSK.dayS);
  }

  /** Sensorspannung mit Rauschen zum Zyklus c */
  voltageAt(c: number): number {
    const k = Math.floor(c / (this.clockHz * DUSK.noiseMs / 1000));
    const u = (this.lightAt(c) / 100) * DUSK.vref + duskNoise(k) * DUSK.noise * DUSK.vref;
    return Math.max(0, Math.min(DUSK.vref, u));
  }

  analogVoltage(pin: string, cycle: number): number | null {
    return pin === DUSK.sensor ? this.voltageAt(cycle) : null;
  }

  outputEdge(pin: string, level: boolean, _cycle: number): void {
    if (pin === DUSK.lamp) this.lamp = level;
  }

  param(name: string, value: number, _cycle: number): boolean {
    if (!Number.isFinite(value)) return false;
    if (name === 'light') { this.manual = Math.max(0, Math.min(100, Math.round(value))); return true; }
    if (name === 'auto') { this.auto = value !== 0; return true; }
    return false;
  }

  command(_cmd: SceneCmd): boolean { return false; }
  tick(): void {}
  nextEventCycles(): number { return Infinity; }

  view(): DuskView {
    const c = this.now();
    const t = Math.max(0, c - this.origin) / this.clockHz;
    return {
      id: 'dusk',
      t: c / this.clockHz,
      light: this.lightAt(c),
      voltage: this.voltageAt(c),
      auto: this.auto,
      manual: this.manual,
      lamp: this.lamp,
      hour: ((t % DUSK.dayS) / DUSK.dayS) * 24,
    };
  }
}
