// Snapshots für bottles.py (seit 0.15.0, Flaschen-Förderband mit Zähler). Seit 0.15.1 aus der echten Musterlösung
// (loesungen/foerderband-zaehler.elf): START bei 0,3 s, Sollmenge 5 (DIP-Vorgabe), 240 1/min.
// Aufruf: node tools/ui-check/gen-bottles.ts /tmp/m0-ui
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../loesungen/foerderband-zaehler.elf', import.meta.url))));
sim.setScene('bottles'); sim.setSpeed(Infinity); sim.start();
let now = Date.now();
const runTo = (s: number) => { while (sim.snapshot().cycles < s * 48e6) { now += 16; sim.tick(now, 2); } };
const snap = () => JSON.parse(JSON.stringify(sim.snapshot()));
runTo(0.25);
const stopped = snap();
sim.sceneParam('start', 1); runTo(0.4); sim.sceneParam('start', 0);
// laufend mit Anzeige 3
let running = snap();
while (running.scene.box < 2 || !running.outputs.PA9 || (running.scene.bottles as number[]).some((x) => x > 1.4 && x < 1.5)) { runTo(running.cycles / 48e6 + 0.01); running = snap(); }
// voll: nach dem Stopp, Warnleuchte gerade an
runTo(3);
let full = snap();
while (!full.outputs.PA15) { runTo(full.cycles / 48e6 + 0.01); full = snap(); }
writeFileSync(join(OUT, 'bottles-snaps.json'), JSON.stringify({ stopped, running, full }));
console.log('ok', running.scene.bottles.length, 'Flaschen auf dem Band, Kiste', running.scene.box, '→', full.scene.box, 'Impulse', full.scene.pulses);
