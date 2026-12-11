// Echte Snapshots der Serial-Firmware (Ampel mit Kontaktschleife) für den Konsolen-Test.
// Aufruf: node tools/ui-check/gen-console.ts [Ausgabeordner]   (vorher gen.ts ausführen)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/ampel-serial-pa11-pa1-pa6.elf', import.meta.url))));
sim.setSpeed(20);
sim.start();
let now = 1_000_000;
const snaps: unknown[] = [];
while (sim.snapshot().simSeconds < 16) {
  if (sim.snapshot().simSeconds > 1) sim.setInputs({ PA7: true });
  now += 16;
  sim.tick(now, 50);
  const s = sim.snapshot();
  if (s.console) sim.markConsoleSent(s.console.last);
  snaps.push(JSON.parse(JSON.stringify(s)));
}
writeFileSync(join(OUT, 'console-snaps.json'), JSON.stringify(snaps));
console.log('Snapshots:', snaps.length);
