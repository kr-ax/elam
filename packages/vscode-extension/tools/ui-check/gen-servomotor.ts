// Erzeugt Snapshots für die UI-Prüfung des Szenarios „Servomotor (PWM)“ (seit 0.11.0). Vorher gen.ts ausführen.
// Aufruf: node tools/ui-check/gen-servomotor.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { ServomotorScene, SERVOMOTOR } from '../../src/scenes/servomotor.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const HZ = 48_000_000;

// ---- echte ELF (analogWrite 50 Hz, 16 Bit: 1,0 / 1,5 / 2,0 / 1,5 / 1,0 ms je 2 s)
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/servo-test-analogwrite-pc7.elf', import.meta.url))));
sim.setScene('servomotor');
const ready = clone(sim.snapshot());
sim.setSpeed(1); sim.start();
let now = Date.now();
const at = (s: number): any => { while (sim.snapshot().simSeconds < s) { now += 2; sim.tick(now, 1000); } return clone(sim.snapshot()); };
const real = { s45: at(1.5), moving: at(4.04), slow: at(4.12), s135: at(5.5), back: at(6.05), s90: at(7.5) };

/** Szene direkt mit Pulsen füttern und in einen echten Snapshot einsetzen */
function synth(steps: Array<[number, number | null, number?]>): any {
  let t = 0;
  const sc = new ServomotorScene({ clockHz: HZ });
  sc.attach({ now: () => t, drive: () => {} });
  sc.reset();
  let next = Math.round(0.001 * HZ);
  for (const [until, w, per = 20] of steps) {
    const end = Math.round(until * HZ);
    while (next < end) {
      if (w !== null) { t = next; sc.outputEdge(SERVOMOTOR.pin, true, t); t = next + Math.round(w / 1000 * HZ); sc.outputEdge(SERVOMOTOR.pin, false, t); }
      next += Math.round(per / 1000 * HZ);
    }
    t = end;
  }
  const v = sc.view();
  return { ...real.s45, simSeconds: v.t, cycles: t, scene: v };
}
const synthS = {
  off: synth([[0.05, 2.5], [0.4, null]]),            // Pulse hören auf → kraftlos
  khz: synth([[1.0, 1.5], [1.3, 0.25, 1]]),          // 1 kHz, 25 % → nicht erkannt
  s0: synth([[1.0, 0.5]]),
  s180: synth([[1.0, 2.5]]),
};
writeFileSync(join(OUT, 'servomotor-snaps.json'), JSON.stringify({ ready, real, synth: synthS }));
console.log('ok', Object.entries(real).map(([k, v]) => k + ' ' + v.scene.angle.toFixed(1) + '° v=' + v.scene.speed.toFixed(0)).join(' · '));
