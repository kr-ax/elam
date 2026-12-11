// Erzeugt einen Verlauf echter Simulator-Snapshots (Ampel, Grün an PA6) mit offener Timing-Ansicht.
// Aufruf: node tools/ui-check/gen-timing.ts [Ausgabeordner] [Sekunden]   (vorher gen.ts ausführen)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/ampel-pa11-pa1-pa6.elf', import.meta.url))));
sim.setTimingView(true);
sim.setSpeed(20);
sim.start();
let now = 1_000_000;
const snaps: unknown[] = [];
const until = Number(process.argv[3] ?? 22);
while (sim.snapshot().simSeconds < until) {
  now += 16;
  sim.tick(now, 50);
  const s = sim.snapshot();
  if (s.timing) sim.markTimingSent(s.timing.last);
  snaps.push(JSON.parse(JSON.stringify(s)));
}
writeFileSync(join(OUT, 'timing-snaps.json'), JSON.stringify(snaps));
console.log('Snapshots:', snaps.length);
