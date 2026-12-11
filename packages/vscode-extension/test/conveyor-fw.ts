// Hilfen für Tests und UI-Prüfung des Förderbands (seit 0.9.0): PWM-Erzeuger direkt an der Szene. Kein Test.
import { ConveyorScene } from '../src/scenes/conveyor.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);

/** Szene mit PWM-Erzeuger an PB4: `duty(t)` (0..1) und Frequenz `hz`; 0 / 1 = dauernd aus / an. */
export function rig() {
  let now = 0;
  const scene = new ConveyorScene({ clockHz: HZ });
  scene.attach({ now: () => now, drive: () => {} });
  scene.reset();
  let level = false;
  const set = (l: boolean): void => { if (l !== level) { level = l; scene.outputEdge('PB4', l, now); } };
  return {
    scene,
    get t() { return now / HZ; },
    lamp(on: boolean) { scene.outputEdge('PA6', on, now); },
    press(pin: string) { scene.uiInput(pin, false, now); scene.uiInput(pin, null, now + 1); },
    /** PWM bis `untilS`; Tastgrad wird je Periode neu gelesen */
    pwm(untilS: number, duty: (t: number) => number, hz = 1000): void {
      const per = C(1 / hz), until = C(untilS);
      while (now < until) {
        const d = Math.max(0, Math.min(1, duty(now / HZ)));
        const start = now;
        const hi = Math.round(per * d);
        if (hi > 0) set(true);
        if (hi < per) {
          now = Math.min(start + hi, until); if (hi > 0) { scene.tick(); set(false); }
          if (hi === 0) set(false);
        }
        now = Math.min(start + per, until);
        scene.tick();
      }
    },
  };
}

