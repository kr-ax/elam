// Erzeugt Snapshots für die UI-Prüfung des Szenarios „Schrittmotor mit H-Brücke (GPIO)“ (seit 0.11.0).
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-stepper.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stepperRig, FULL, HALF } from '../../test/stepper-fw.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const base = JSON.parse(readFileSync(join(OUT, 'snaps.json'), 'utf8')).blink;
const snap = (build: (r: ReturnType<typeof stepperRig>) => void): unknown => {
  const r = stepperRig();
  build(r);
  const v = r.view();
  return { ...base, state: 'running', message: 'Läuft.', simSeconds: v.t, cycles: Math.round(v.t * 48e6), scene: v };
};
const S = {
  off: snap((r) => r.wait(0.5)),
  aPlus: snap((r) => { r.set('1000', 0); r.wait(0.3); }),
  bPlus: snap((r) => { r.run(FULL, 2, 500); }),
  moving: snap((r) => { r.set('1000', 0); r.set('0010', 0.5); r.wait(0.5045); }),
  aMinus: snap((r) => { r.run(FULL, 3, 500); }),
  half: snap((r) => { r.run(HALF, 2, 500); }),                  // A+ und B+ → 45°
  brake: snap((r) => { r.set('1000', 0); r.set('1100', 0.2); r.wait(0.3); }),
  lost: snap((r) => { r.run(FULL, 41, 2); }),
  back: snap((r) => { r.run(FULL, 6, 300, 0, -1); }),
};
writeFileSync(join(OUT, 'stepper-snaps.json'), JSON.stringify(S));
console.log('ok', Object.entries(S).map(([k, v]: [string, any]) => k + ' ' + v.scene.rotor.toFixed(0) + '° s=' + v.scene.steps + ' lost=' + v.scene.lost).join(' · '));
