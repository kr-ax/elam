// Zustände für absturz.py (seit 0.28.0): Jeder Fehler aus test/fixtures/absturz.cpp wird wirklich simuliert.
// Aufruf: node tools/ui-check/gen-absturz.ts [Ausgabeordner]   (vorher gen.ts mit demselben Ordner)
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const ELF = new Uint8Array(readFileSync(new URL('../../test/fixtures/absturz.elf', import.meta.url)));
const sim = new Simulator();
sim.load(ELF);
const ready = sim.snapshot(), functions = sim.functions();
let now = Date.now(); Date.now = () => now;      // eigene Uhr: Sonst zählt mit, wie lange der Rechner bis zum ersten Schritt braucht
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
{ // F: dasselbe Programm, aber mit dem Stack eines STM32F411 (Ende des RAM bei 0x20020000), wie für ein anderes Board gebaut
  const v = new DataView(ELF.buffer), fremd = new Simulator();
  for (let i = 0; i + 4 <= ELF.length; i += 4) if (v.getUint32(i, true) === 0x2000_3000) v.setUint32(i, 0x2002_0000, true);
  fremd.load(ELF); fremd.start(); now++; fremd.tick(now, 5000); now++; fremd.tick(now, 5000);
  const s = JSON.parse(JSON.stringify(fremd.snapshot()));
  faelle.F = { snapshot: s, spaeter: s, listing: fremd.listing(s.crash.func) };
}
// H1 … H3: „Hängt“ (seit 0.30.0), H4 mit gesperrten Interrupts, T1: Tiefschlaf (seit 0.31.0)
for (const [k, datei, z] of [['H1', 'haenger', 'b'], ['H2', 'neustart', 'm'], ['H3', 'neustart', 't'], ['H4', 'gesperrt', 'a']] as const) {
  const h = new Simulator(); h.load(new Uint8Array(readFileSync(new URL(`../../test/fixtures/${datei}.elf`, import.meta.url)))); h.start();
  const weiter = (ms: number): void => { for (let i = 0; i < ms; i++) { now++; h.tick(now, 5000); } };
  weiter(40); h.consoleInput(2, [z.charCodeAt(0)]); weiter(60);
  const s = JSON.parse(JSON.stringify(h.snapshot()));
  faelle[k] = { snapshot: s, spaeter: s, listing: h.listing(s.crash.func) };
}
const schlaf = new Simulator(); schlaf.load(new Uint8Array(readFileSync(new URL('../../test/fixtures/schlaf.elf', import.meta.url)))); schlaf.start();
for (let i = 0; i < 300; i++) { if (i === 100) schlaf.consoleInput(2, [115]); now++; schlaf.tick(now, 5000); }
writeFileSync(join(OUT, 'absturz.json'), JSON.stringify({ schlaf: schlaf.snapshot(), ready, running, functions, faelle }));
console.log('ok', Object.keys(faelle).length, 'Fehler');
