// Erzeugt Snapshots für die UI-Prüfung „Zutritt mit RFID-Karte (UART)“ (seit 0.13.0) aus der echten ELF test-uart.elf.
// Aufruf: node tools/ui-check/gen-rfid.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const snap = (card: number | null, after: number): unknown => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../../core/test/fixtures/test-uart.elf', import.meta.url))));
  // Echtzeit-Tempo mit kleinen Zeitschritten: Der Aufnahmezeitpunkt hängt so nicht von der Rechnerlast ab.
  let now = Date.now();
  sim.setScene('rfid'); sim.setSpeed(1); sim.start();
  const run = (s: number) => { while (sim.snapshot().cycles < s * 48e6) { now += .25; sim.tick(now, 1e6); } };
  run(0.3);
  const t0 = sim.snapshot().cycles / 48e6;
  if (card !== null) sim.sceneParam('card', card);
  run(t0 + after);
  sim.pause();
  return sim.snapshot();
};
const S = { idle: snap(null, 0.01), mid: snap(0, 0.0065), done: snap(1, 0.05) };
writeFileSync(join(OUT, 'rfid-snaps.json'), JSON.stringify(S));
console.log('ok');
