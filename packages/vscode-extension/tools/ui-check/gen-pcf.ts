// Erzeugt Snapshots für die UI-Prüfung „Ampel über I2C-Portexpander (I2C)“ (seit 0.13.0) aus test-i2c.elf.
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/test-i2c.elf', import.meta.url))));
sim.setScene('pcf8574'); sim.setSpeed(Infinity); sim.start();
let now = Date.now();
const at = (s: number): unknown => { while (sim.snapshot().cycles < s * 48e6) { now += 16; sim.tick(now, 5); } return JSON.parse(JSON.stringify(sim.snapshot())); };
const red = at(0.8), green = at(2.8);
sim.sceneParam('btn', 1);
at(4.2);
sim.sceneParam('pause', 1);
const untilPause = (): unknown => { while (sim.getState() === 'running') { now += 16; sim.tick(now, 5); } const s = JSON.parse(JSON.stringify(sim.snapshot())); sim.start(); return s; };
const read = untilPause();     // erster STOP nach 4,2 s: Lesen von 0x20
const nack = untilPause();     // danach: Schreiben an 0x21 (NACK)
writeFileSync(join(OUT, 'pcf-snaps.json'), JSON.stringify({ red, green, read, nack }));
console.log('ok');
