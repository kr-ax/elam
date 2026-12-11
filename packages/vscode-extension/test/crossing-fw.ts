// Hilfen für Tests und UI-Prüfung der Szene „Bahnübergang“: Fake-IO und synthetische Firmware
// (Nachbau der Stufen aus Abschnitt 8 des Auftrags, ideal ohne Latenz). Kein Test (wird nicht vom Glob erfasst).
import { CrossingScene } from '../src/scenes/crossing.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);

// ------------------------------------------------------------------ Fake-Firmware

export type Edge = [pin: string, level: boolean];
export interface Fw {
  /** nächster eigener Zeitpunkt (Zyklus), Infinity = keiner */
  next(): number;
  /** eigene Flanken zum Zyklus now */
  fire(now: number): Edge[];
  /** Reaktion auf einen Eingangswechsel */
  react(pin: string, level: boolean, now: number): Edge[];
}

export const NONE: Fw = { next: () => Infinity, fire: () => [], react: () => [] };

/** Nachbau der Stufen aus Abschnitt 8 (ideal, ohne Latenz). */
export function stage(n: number, opts: { offAtRise?: boolean; period?: number; delayS?: number } = {}): Fw {
  const half = C((opts.period ?? 1) / 2);
  let blink = n <= 2;
  let tNext = n <= 2 ? C(0.2) : Infinity;
  let phase = false;
  let toggles = 0;
  let barrierPending = false;
  let waitUp = false;
  const lamps = (on: boolean): Edge[] => {
    phase = on;
    if (n === 1) return [['PA1', on]];
    return [['PA1', on], ['PA6', !on && blink]];
  };
  const startBlink = (now: number): Edge[] => {
    blink = true; toggles = 0; tNext = now + half;
    return lamps(true);
  };
  const stopBlink = (): Edge[] => { blink = false; tNext = Infinity; phase = false; return [['PA1', false], ['PA6', false]]; };
  return {
    next: () => tNext,
    fire(now) {
      if (now !== tNext || !blink) return [];
      tNext = now + half;
      toggles++;
      const out = lamps(!phase);
      if (barrierPending && toggles >= 6) { barrierPending = false; out.push(['PA11', true]); }
      return out;
    },
    react(pin, level, now) {
      const out: Edge[] = [];
      const lampsOn = n === 3 || n === 5 || n === 6;
      const bar = n >= 4;
      if (pin === 'PA7' && level) {
        if (lampsOn) out.push(...startBlink(now));
        if (bar && n === 4) out.push(['PA11', true]);
        if (bar && n >= 5) barrierPending = true;
      }
      const offEdge = opts.offAtRise ? (pin === 'PA0' && level) : (pin === 'PA0' && !level);
      if (offEdge) {
        if (bar) out.push(['PA11', false]);
        if (lampsOn && n !== 6) out.push(...stopBlink());
        if (n === 6) waitUp = true;
      }
      if (pin === 'PB1' && level && waitUp) { waitUp = false; out.push(...stopBlink()); }
      return out;
    },
  };
}

export function harness(fw: Fw = NONE, opts: { intervalS?: number } = {}) {
  let now = 0;
  const log: Array<[number, string, boolean | null]> = [];
  const reacts: Array<[string, boolean]> = [];
  const scene = new CrossingScene({ clockHz: HZ, ...opts });
  scene.attach({ now: () => now, drive: (p, l) => { log.push([now, p, l]); if (l !== null) reacts.push([p, l]); } });
  reacts.length = 0;
  const apply = (edges: Edge[]): void => { for (const [p, l] of edges) scene.outputEdge(p, l, now); };
  const flush = (): void => {
    while (reacts.length) { const [p, l] = reacts.shift()!; apply(fw.react(p, l, now)); }
  };
  return {
    scene, log,
    get now() { return now; },
    run(untilS: number): void {
      const until = C(untilS);
      while (now < until) {
        scene.tick(); flush();
        const ns = now + Math.max(1, scene.nextEventCycles());
        now = Math.min(ns, fw.next(), until);
        apply(fw.fire(now)); flush();
      }
      scene.tick(); flush();
    },
  };
}

