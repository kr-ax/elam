// Hilfen für Tests und UI-Prüfung des Schrittmotors (seit 0.11.0). Kein Test (wird nicht vom Glob erfasst).
import { StepperScene, STEPPER, type StepperView } from '../src/scenes/stepper.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);
const P = STEPPER.pins;
export const FULL = ['1000', '0010', '0100', '0001'];                     // A+, B+, A−, B−
export const HALF = ['1000', '1010', '0010', '0110', '0100', '0101', '0001', '1001'];

/** Szene mit Pinmustern füttern wie digitalWrite: vier Schreibzugriffe nacheinander, je 1 µs Abstand */
export function stepperRig() {
  let now = 0;
  const scene = new StepperScene({ clockHz: HZ });
  scene.attach({ now: () => now, drive: () => { throw new Error('Szene darf keine Pins treiben'); } });
  scene.reset();
  const cur = [false, false, false, false];
  const names = [P.IN1, P.IN2, P.IN3, P.IN4];
  return {
    scene,
    view: (): StepperView => scene.view(),
    set(pattern: string, atS: number): void {
      now = C(atS);
      for (let i = 0; i < 4; i++) {
        const v = pattern[i] === '1';
        if (v !== cur[i]) { cur[i] = v; scene.outputEdge(names[i], v, now); }
        now += 48;
      }
    },
    wait(s: number): void { now = C(s); },
    /** Folge `seq` ab Index `from` mit Schrittzeit `dtMs`, `n` Schritte, rückwärts wenn dir < 0 */
    run(seq: string[], n: number, dtMs: number, t0 = 0, dir = 1): number {
      let t = t0;
      for (let k = 0; k < n; k++) { this.set(seq[(((dir * k) % seq.length) + seq.length) % seq.length], t); t += dtMs / 1000; }
      this.wait(t + 0.05);
      return t;
    },
  };
}

