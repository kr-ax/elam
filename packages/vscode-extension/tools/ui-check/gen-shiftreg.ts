// Erzeugt Snapshots für die UI-Prüfung „Meldeleuchten mit Schieberegister (SPI)“ (seit 0.13.0) aus test-spi.elf.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/test-spi.elf', import.meta.url))));
sim.setScene('shiftreg'); sim.setSpeed(Infinity); sim.start();
let now = Date.now();
const at = (s: number): unknown => { while (sim.snapshot().cycles < s * 48e6) { now += 16; sim.tick(now, 5); } return JSON.parse(JSON.stringify(sim.snapshot())); };
const S = { first: at(0.5), four: at(3.5), a5: at(8.5) };
writeFileSync(join(OUT, 'shiftreg-snaps.json'), JSON.stringify(S));
console.log('ok');
