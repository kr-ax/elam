// Erzeugt Snapshots der Timer-Firmware (TIM3, 1 s Überlauf) mit offener Timer-Ansicht.
// Aufruf: node tools/ui-check/gen-timer.ts [Ausgabeordner]   (vorher gen.ts ausführen)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/timer-ampel-tim3.elf', import.meta.url))));
sim.setTimerView(true);
sim.setSpeed(1);
sim.start();
let now = 1_000_000;
const live: unknown[] = [];
while (sim.snapshot().simSeconds < 3.5) { now += 16; sim.tick(now, 50); live.push(JSON.parse(JSON.stringify(sim.snapshot()))); }
// Zeitlupe: 0,00001× → 480 Takte je Sekunde
sim.setSpeed(0.00001);
const slow: unknown[] = [];
for (let i = 0; i < 40; i++) { now += 50; sim.tick(now, 50); slow.push(JSON.parse(JSON.stringify(sim.snapshot()))); }
sim.pause();
const paused = JSON.parse(JSON.stringify(sim.snapshot()));
writeFileSync(join(OUT, 'timer-snaps.json'), JSON.stringify({ live, slow, paused }));
console.log('Snapshots:', live.length, slow.length);
