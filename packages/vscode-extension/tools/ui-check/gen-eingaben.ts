// Daten für die UI-Prüfung der Eingabe-Bauteile (seit 0.22.0): alle sechs in einem Aufbau, Ruhe und betätigt.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-eingaben.ts [Ausgabeordner], danach eingaben.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { partInfoSvg } from '../../src/partinfo.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
const P = (id: string, typ: string, x: number, y: number, eig: object = {}) => ({ id, typ, x, y, eig });
const V = { titel: 'Eingaben', bauteile: [P('S1', 'dip8', 760, 60), P('ES1', 'endschalter', 1000, 40), P('GL1', 'gabel', 760, 220), P('BM1', 'pir', 960, 200),
  P('DG1', 'drehgeber', 760, 420), P('US1', 'ultraschall', 940, 460, { abstand: 20 })],
draehte: [['GL1:VCC', 'Platine:3V3'], ['GL1:GND', 'Platine:GND'], ['BM1:VCC', 'Platine:5V'], ['BM1:GND', 'Platine:GND'], ['DG1:+', 'Platine:3V3'], ['DG1:GND', 'Platine:GND'],
  ['US1:VCC', 'Platine:3V3'], ['US1:GND', 'Platine:GND'], ['US1:Trig', 'Platine:D5'], ['US1:Echo', 'Platine:D6']].map((w) => [...w, 'keine']) };
const e = loadAufbauText('ein.machinula', 'ein.machinula', JSON.stringify(V));
if (e.errors.length) throw new Error(e.errors.join());
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'partinfo', 'ultraschall.elf'))));
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
let now = Date.now() + 1;
const run = (ms: number) => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
run(200); const ruhe = JSON.parse(JSON.stringify(sim.snapshot()));
for (const [n, v] of [['d0', 3], ['d0', 7], ['s1', 1], ['m2', 1], ['m3', 1], ['e4', 3], ['b4', 1], ['p5', 85]] as const) sim.sceneParam(n, v);
run(200); const an = JSON.parse(JSON.stringify(sim.snapshot()));
const svg = Object.fromEntries((['dip8', 'endschalter', 'gabel', 'pir', 'drehgeber', 'ultraschall'] as const).map((t) => [t, partInfoSvg(t)]));
writeFileSync(join(OUT, 'eingaben.json'), JSON.stringify({ list: [e], lib: library(), ruhe, an, svg }));
console.log('ok');
