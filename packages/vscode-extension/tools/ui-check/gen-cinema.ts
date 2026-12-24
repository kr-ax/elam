// Snapshots für cinema.py (seit 0.33.0, Kinosaal mit dimmbarem Licht) aus der echten Musterlösung (loesungen/kinosaal.elf).
// signale: 25 s mit PWM, Verlauf erst danach geholt – wie „Signale“ öffnen, wenn das Programm schon lange läuft.
// Aufruf: node tools/ui-check/gen-cinema.ts /tmp/m0-ui
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import type { CinemaView } from '../../src/scenes/cinema.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../loesungen/kinosaal.elf', import.meta.url))));
sim.setScene('cinema'); sim.setSpeed(1); sim.start();
let now = 0;
const trace: number[] = [];
const view = (): CinemaView => { const v = sim.snapshot().scene as CinemaView; trace.push(...v.trace); return v; };
const run = (s: number): void => { const end = sim.snapshot().cycles + s * 48e6; while (sim.snapshot().cycles < end) { now += 10; sim.tick(now, 1000); view(); } };
/** Verlauf von U_a nur in „signale“ und dort vollständig: Die Seite hängt jeden Abschnitt an */
const snap = (all = false): unknown => { const s = JSON.parse(JSON.stringify(sim.snapshot())); trace.push(...s.scene.trace); s.scene.trace = all ? trace : []; return s; };

run(0.05);
const start = snap();
run(1.95);
const hell = snap();
sim.sceneParam('film', 1); run(0.15);
const taster = snap();
sim.sceneParam('film', 0); run(2.6);
const halb = snap();
run(5.5);
const film = snap();
run(0.5);
const film2 = snap();
sim.sceneParam('light', 1); run(0.15); sim.sceneParam('light', 0); run(8);
sim.sceneParam('film', 1); run(0.15); sim.sceneParam('film', 0); run(4);   // zweites Mal dunkel: Jetzt passt die PWM nicht mehr ganz in den Speicher
sim.setTimingView(true);
const signale = snap(true);
writeFileSync(join(OUT, 'cinema-snaps.json'), JSON.stringify({ start, hell, taster, halb, film, film2, signale }));
console.log('ok', [start, hell, taster, halb, film, film2, signale].map((s) => { const v = (s as { scene: CinemaView }).scene; return `${v.x}/${v.light.toFixed(3)}/${v.film === null ? '-' : v.film.toFixed(2)}`; }).join(' '));
