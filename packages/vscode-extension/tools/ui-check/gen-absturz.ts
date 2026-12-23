// Zustände für absturz.py (seit 0.28.0): Jeder Fehler aus test/fixtures/absturz.cpp wird wirklich simuliert.
// Aufruf: node tools/ui-check/gen-absturz.ts [Ausgabeordner]   (vorher gen.ts mit demselben Ordner)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(new URL('../../test/fixtures/absturz.elf', import.meta.url))));
const ready = sim.snapshot(), functions = sim.functions();
let now = Date.now() + 1;
const lauf = (ms: number): void => { for (let i = 0; i < ms; i++) { now++; sim.tick(now, 5000); } };
const faelle: Record<string, unknown> = {};
let running: unknown = null;
for (const z of '123456789abcde') {
  sim.start(); lauf(20); running ??= JSON.parse(JSON.stringify(sim.snapshot()));
  sim.consoleInput(2, [z.charCodeAt(0)]); lauf(60);
  const s = sim.snapshot(); lauf(40);
  faelle[z] = JSON.parse(JSON.stringify({ snapshot: s, spaeter: sim.snapshot(), listing: sim.listing(s.crash!.func) }));
  sim.reset();
}
writeFileSync(join(OUT, 'absturz.json'), JSON.stringify({ ready, running, functions, faelle }));
console.log('ok', Object.keys(faelle).length, 'Fehler');
