// Daten für die UI-Prüfung von DS3231 und 24C02 (seit 0.23.0): Beispiel Datenlogger nach zwei Messungen und nach dem Löschen.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-uhr.ts [Ausgabeordner], danach uhr.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { partInfoSvg } from '../../src/partinfo.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui'), ROOT = join(import.meta.dirname, '..', '..');
const j = JSON.parse(readFileSync(join(ROOT, '..', '..', 'sketches', 'aufbau-datenlogger', 'aufbau.machinula'), 'utf8'));
j.bauteile.find((p: { id: string }) => p.id === 'RTC1').eig = { startzeit: '2026-12-22T09:59:55' };
const e = loadAufbauText('dl.machinula', 'dl.machinula', JSON.stringify(j));
if (e.errors.length || e.checks.length) throw new Error(JSON.stringify([e.errors, e.checks]));
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(join(ROOT, 'test', 'fixtures', 'aufbau', 'aufbau-datenlogger.elf'))));
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config!, key: 'dl' }); sim.setInputs({}); sim.start();
let now = Date.now() + 1;
const run = (ms: number) => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
run(18300); const an = JSON.parse(JSON.stringify(sim.snapshot()));
sim.sceneParam('x' + e.config!.bauteile.findIndex((p) => p.id === 'IC1'), 0);
const leer = JSON.parse(JSON.stringify(sim.snapshot()));
writeFileSync(join(OUT, 'uhr.json'), JSON.stringify({ list: [e], lib: library(), an, leer, svg: { ds3231: partInfoSvg('ds3231'), at24c02: partInfoSvg('at24c02') } }));
console.log('ok');
