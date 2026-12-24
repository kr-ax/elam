/**
 * Szene „Kinosaal mit dimmbarem Licht“ (seit 0.33.0, Gruppe DAC): Umwelt-Modell ohne DOM.
 *
 * Zwei Taster im Vorführraum schalten gegen GND: „Film ab“ (PA10, D2) und „Licht an“ (PB3, D3). Ein Dimmer hat einen
 * Spannungseingang: 0 V = dunkel, 3,3 V = volle Helligkeit, gleichmäßig dazwischen. Die Spannung kommt vom D/A-Wandler an
 * PA5 (D13), siehe scenes/dac.ts. Ist der Saal eine Sekunde lang dunkel, läuft der Film; wird es heller, hält er an.
 * Die Taster prellen nicht. Alle Zeiten aus dem Zyklenzähler (nie Wanduhr).
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import { DAC, DacOutput, type DacView } from './dac.ts';

export const CINEMA = {
  dac: DAC,
  film: { pin: 'PA10', arduino: 'D2' }, light: { pin: 'PB3', arduino: 'D3' },
  /** dunkel unter diesem Anteil der vollen Helligkeit, Film beginnt nach so vielen Sekunden Dunkelheit */
  darkAt: 0.05, filmAfterS: 1,
  /** kürzester Tastendruck (ms) */
  minHoldMs: 80,
} as const;

export interface CinemaView extends DacView {
  id: 'cinema';
  /** Simulationszeit (s) */
  t: number;
  /** Helligkeit des Saallichts (0 … 1) */
  light: number;
  /** Taster gedrückt (Pin LOW) */
  filmBtn: boolean;
  lightBtn: boolean;
  /** Laufzeit des Films (s), null = läuft nicht */
  film: number | null;
}

const K = CINEMA;
type Btn = 'film' | 'light';

export class CinemaScene implements SimScene {
  readonly sceneId = 'cinema' as const;
  readonly ownedPins: readonly string[] = [K.film.pin, K.light.pin];
  readonly watchPins: readonly string[] = [K.dac.pin];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly out: DacOutput;
  private down: Record<Btn, boolean> = { film: false, light: false };
  private since: Record<Btn, number> = { film: 0, light: 0 };
  private queue: Array<{ at: number; btn: Btn; on: boolean }> = [];
  private dark: number | null = null;

  constructor(opts: { clockHz: number; bits?: () => number | null }) {
    this.clockHz = opts.clockHz;
    this.out = new DacOutput({ clockHz: opts.clockHz, now: () => this.now(), bits: opts.bits ?? (() => null) });
  }
  private now(): number { return this.io ? this.io.now() : 0; }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }
  command(_cmd: SceneCmd): boolean { return false; }

  reset(): void {
    this.queue = []; this.due = Infinity; this.dark = null;
    for (const b of ['film', 'light'] as const) { this.down[b] = false; this.io?.drive(K[b].pin, null); }
    this.out.reset();
  }

  /** Dunkelheit seit wann? Bei jeder Flanke und jeder Ansicht nachgeführt. */
  private look(c: number): void {
    const limit = K.darkAt * K.dac.vref;
    if (this.out.uAt(c) >= limit) this.dark = null;
    else this.dark ??= this.out.belowSince(limit) ?? c;
  }
  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== K.dac.pin) return;
    this.out.edge(level, cycle);
    this.look(cycle);
  }

  private set(b: Btn, on: boolean): void {
    if (this.down[b] === on) return;
    this.down[b] = on;
    this.io?.drive(K[b].pin, on ? false : null);
  }
  /** „film“ und „light“: Taster gedrückt (1) oder losgelassen (0); „filmAt“, „lightAt“ (ms): kurzer Druck zu fester Zeit, nur für Tests */
  param(name: string, value: number, cycle: number): boolean {
    if (name === 'filmAt' || name === 'lightAt') {
      const at = Math.round((value * this.clockHz) / 1000), btn = name.slice(0, -2) as Btn;
      this.queue.push({ at, btn, on: true }, { at: at + (K.minHoldMs * this.clockHz) / 1000, btn, on: false });
    } else if (name === 'film' || name === 'light') {
      this.queue = this.queue.filter((e) => e.btn !== name);   // noch einmal gedrückt, bevor der kurze Klick zu Ende war
      if (value) { this.since[name] = cycle; this.set(name, true); }
      else this.queue.push({ at: Math.max(cycle, this.since[name] + (K.minHoldMs * this.clockHz) / 1000), btn: name, on: false });
    } else return false;
    this.queue.sort((a, b) => a.at - b.at);
    this.due = this.queue[0]?.at ?? Infinity;
    if (this.now() >= this.due) this.tick();
    return true;
  }
  tick(): void {
    while (this.queue.length && this.queue[0].at <= this.now()) { const e = this.queue.shift()!; this.set(e.btn, e.on); }
    this.due = this.queue[0]?.at ?? Infinity;
  }
  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  view(): CinemaView {
    const c = this.now();
    this.look(c);
    const dac = this.out.view(), film = this.dark === null ? -1 : (c - this.dark) / this.clockHz - K.filmAfterS;
    return { id: 'cinema', t: c / this.clockHz, ...dac, light: Math.min(1, dac.u / K.dac.vref), filmBtn: this.down.film, lightBtn: this.down.light, film: film >= 0 ? film : null };
  }
}
