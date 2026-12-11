// Erzeugt Snapshots für die UI-Prüfung „Drehzahlmessung mit Capture-Compare“ (seit 0.13.0) aus der echten ELF
// test-capture.elf. Aufruf: node tools/ui-check/gen-rpm.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const HZ = 48e6;
const snapAt = (rpm: number, s: number, early = false, untilHigh = false, untilLow = false): unknown => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/test-capture.elf', import.meta.url))));
  sim.setScene('rpm');
  sim.sceneParam('rpm', rpm);
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  while (sim.snapshot().cycles < s * HZ) { now += 16; sim.tick(now, 5); }
  // bis der gewünschte Pegel anliegt: in 1-ms-Schritten mit Echtzeit-Geschwindigkeit
  const until = (want: boolean): void => {
    sim.setSpeed(1);
    for (let i = 0; i < 2000 && (sim.snapshot() as any).scene.level !== want; i++) { now += 1; sim.tick(now, 50); }
  };
  if (untilHigh) until(true);
  if (untilLow) until(false);
  sim.pause();
  const snap: any = sim.snapshot();
  if (early) snap.scene.tim = null;
  return snap;
};
const S = { r1500: snapAt(1500, 0.513), r600: snapAt(600, 1.06, false, false, true), r0: snapAt(0, 0.3), off: snapAt(1500, 0.0001, true), hole: snapAt(300, 0.4, false, true) };
writeFileSync(join(OUT, 'rpm-snaps.json'), JSON.stringify(S));
console.log('ok', Object.entries(S).map(([k, v]: [string, any]) => k + ' ' + JSON.stringify([v.scene.ccrOld, v.scene.ccrNew])).join(' · '));
