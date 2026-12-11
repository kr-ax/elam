// Snapshots für awning.py (seit 0.15.3, Markise mit Windwächter) aus der eingebauten Musterlösung loesungen/markise.elf.
// Aufruf: node tools/ui-check/gen-awning.ts /tmp/m0-ui [firmware.elf]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(process.argv[3] ?? new URL('../../loesungen/markise.elf', import.meta.url))));
sim.setScene('awning'); sim.setSpeed(Infinity); sim.start();
let now = Date.now();
const runTo = (s: number) => { while (sim.snapshot().cycles < s * 48e6) { now += 16; sim.tick(now, 2); } };
const t = () => sim.snapshot().cycles / 48e6;
const snap = () => JSON.parse(JSON.stringify(sim.snapshot()));
sim.sceneParam('wind', 18);
runTo(1.2);
const still = snap();
sim.sceneParam('taster', 1); runTo(t() + 0.15); sim.sceneParam('taster', 0);
runTo(t() + 3.4);
const out = snap();
runTo(t() + 4);
sim.sceneParam('wind', 62); runTo(t() + 1.6);
let storm = snap();
while (!storm.outputs.PA15) { runTo(t() + 0.02); storm = snap(); }
runTo(t() + 7);
const back = snap();
writeFileSync(join(OUT, 'awning-snaps.json'), JSON.stringify({ still, out, storm, back }));
console.log('ok', [still, out, storm, back].map((s) => s.scene.pos.toFixed(2) + '/' + s.scene.wind + '/' + s.scene.endHigh).join(' '));
