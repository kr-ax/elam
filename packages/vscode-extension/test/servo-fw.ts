// Hilfen für Tests und UI-Prüfung der Servo-Schranke (seit 0.9.0). Kein Test (wird nicht vom Glob erfasst).
import { CrossingScene, CROSSING } from '../src/scenes/crossing.ts';
import type { Fw, Edge } from './crossing-fw.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);
const PIN = CROSSING.servo.pin;

/**
 * Firmware-Nachbau: Servopulse an PC7 (Periode/Breite einstellbar), optional Blinklicht und Ablauf wie Stufe 6
 * (Blinken ab PA7↑, Schranke 3 s später runter, nach PA0↓ hoch, Blinken aus bei „Schranke oben“ PB1↑).
 */
export function servoFw(o: { periodMs?: number; widthMs?: number | ((now: number) => number); full?: boolean } = {}): Fw & { setWidth(ms: number): void } {
  const per = C((o.periodMs ?? 20) / 1000);
  let width = typeof o.widthMs === 'number' ? o.widthMs : 1.0;
  const widthAt = (now: number): number => (typeof o.widthMs === 'function' ? o.widthMs(now) : width);
  let nextRise = C(0.001), fall = Infinity;
  let blink = false, phase = false, nextBlink = Infinity, down = Infinity;
  const lamps = (on: boolean): Edge[] => { phase = on; return [['PA1', on], ['PA6', !on && blink]]; };
  return {
    setWidth(ms) { width = ms; },
    next: () => Math.min(nextRise, fall, nextBlink, down),
    fire(now) {
      const out: Edge[] = [];
      if (now === down) { width = 2.0; down = Infinity; }
      if (now === fall) { out.push([PIN, false]); fall = Infinity; }
      if (now === nextRise) { out.push([PIN, true]); fall = now + C(widthAt(now) / 1000); nextRise = now + per; }
      if (now === nextBlink && blink) { nextBlink = now + C(0.5); out.push(...lamps(!phase)); }
      return out;
    },
    react(pin, level, now) {
      if (!o.full) return [];
      if (pin === 'PA7' && level) { blink = true; nextBlink = now + C(0.5); down = now + C(3); return lamps(true); }
      if (pin === 'PA0' && !level) { width = 1.0; return []; }
      if (pin === 'PB1' && level && blink) { blink = false; nextBlink = Infinity; return [['PA1', false], ['PA6', false]]; }
      return [];
    },
  };
}

export function servoHarness(fw: Fw) {
  // wie harness() aus crossing-fw.ts, aber mit der Servo-Variante der Szene
  let now = 0;
  const reacts: Array<[string, boolean]> = [];
  const inputs: Record<string, boolean | null> = {};
  const scene = new CrossingScene({ clockHz: HZ, servo: true });
  scene.attach({ now: () => now, drive: (p, l) => { inputs[p] = l; if (l !== null) reacts.push([p, l]); } });
  reacts.length = 0;
  const apply = (edges: Edge[]): void => { for (const [p, l] of edges) scene.outputEdge(p, l, now); };
  const flush = (): void => { while (reacts.length) { const [p, l] = reacts.shift()!; apply(fw.react(p, l, now)); } };
  return {
    scene, inputs,
    run(untilS: number): void {
      const until = C(untilS);
      while (now < until) {
        scene.tick(); flush();
        now = Math.min(now + Math.max(1, scene.nextEventCycles()), fw.next(), until);
        apply(fw.fire(now)); flush();
      }
      scene.tick(); flush();
    },
  };
}

