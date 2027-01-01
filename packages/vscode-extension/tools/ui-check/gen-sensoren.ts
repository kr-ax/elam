// Daten für die UI-Prüfung der I2C-Sensoren (seit 0.23.0): LM75, BH1750 und LCD an einem Bus, Ruhe und Alarm.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-sensoren.ts [Ausgabeordner], danach sensoren.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { partInfoSvg } from '../../src/partinfo.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
const V = { titel: 'I2C-Sensoren', bauteile: [
  { id: 'TS1', typ: 'lm75', x: 680, y: 500, eig: { temperatur: 22.5, adresse: '0x49' } }, { id: 'LS1', typ: 'bh1750', x: 874, y: 500, eig: { lux: 350 } }],
draehte: ['TS1', 'LS1'].flatMap((i) => [[i + ':VCC', 'Platine:3V3'], [i + ':GND', 'Platine:GND'], [i + ':SDA', 'Platine:D14'], [i + ':SCL', 'Platine:D15']]) };
const e = loadAufbauText('sen.machinula', 'sen.machinula', JSON.stringify(V));
if (e.errors.length || e.checks.length) throw new Error(JSON.stringify([e.errors, e.checks]));
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'partinfo', 'bh1750.elf'))));
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
let now = Date.now() + 1;
const run = (ms: number) => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
run(900); const ruhe = JSON.parse(JSON.stringify(sim.snapshot()));
sim.sceneParam('t0', 90); sim.sceneParam('l1', 100000);
run(700); const an = JSON.parse(JSON.stringify(sim.snapshot()));
writeFileSync(join(OUT, 'sensoren.json'), JSON.stringify({ list: [e], lib: library(), ruhe, an, svg: { lm75: partInfoSvg('lm75'), bh1750: partInfoSvg('bh1750') } }));
console.log('ok');
