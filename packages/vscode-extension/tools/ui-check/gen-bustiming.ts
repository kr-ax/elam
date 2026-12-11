// Erzeugt eine Snapshot-Folge der I2C-Ampel (test-i2c.elf, 0,9 s) für bustiming.py (seit 0.13.4).
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/test-i2c.elf', import.meta.url))));
sim.setScene('pcf8574'); sim.setSpeed(Infinity); sim.setTimingView(true); sim.start();
let now = Date.now(); const snaps: unknown[] = [];
while (sim.snapshot().cycles < 0.9 * 48e6) {
  now += 16; sim.tick(now, 5);
  const s = JSON.parse(JSON.stringify(sim.snapshot()));
  if (s.timing) sim.markTimingSent(s.timing.last);
  snaps.push(s);
}
writeFileSync(join(OUT, 'bustiming-seq.json'), JSON.stringify(snaps));
console.log('ok', snaps.length);
