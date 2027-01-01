// Daten für die UI-Prüfung von Tastatur, RFID-Leser, NTC und Logikbausteinen (seit 0.34.0): Ruhe und bedient.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-logik.ts [Ausgabeordner], danach logik.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { ART_DEFS } from '../../src/aufbau-art.ts';
import { partInfoBody } from '../../src/partinfo.ts';
import { setLang } from '../../src/i18n.ts';
import type { PartType } from '../../src/scenes/aufbau-model.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
const P = (id: string, typ: string, x: number, y: number, eig: object = {}) => ({ id, typ, x, y, eig });
const V = { titel: 'Logik', bauteile: [P('KEY1', 'tastatur', 740, 60, { prellt: true }), P('RF1', 'rfid', 990, 60), P('NTC1', 'ntc', 740, 360, { temperatur: 20 }),
  P('IC1', 'hc00', 860, 380), P('IC2', 'hc14', 1060, 380), P('IC3', 'hc74', 860, 520), P('IC4', 'hc08', 1060, 520)],
draehte: [['RF1:VCC', 'Platine:3V3'], ['RF1:RES', 'Platine:3V3'], ['RF1:GND', 'Platine:GND'], ['RF1:FORM', 'Platine:GND'], ['RF1:D0', 'Platine:D0'], ['NTC1:1', 'Platine:3V3'], ['NTC1:2', 'Platine:A1'],
  ...['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'].map((q, i) => ['KEY1:' + q, 'Platine:D' + (i + 2)]),
  ...['IC1', 'IC2', 'IC3'].flatMap((q) => [[q + ':VCC', 'Platine:3V3'], [q + ':GND', 'Platine:GND']])].map((w) => [...w, 'keine']) };
const e = loadAufbauText('logik.machinula', 'logik.machinula', JSON.stringify(V));
if (e.errors.length) throw new Error(e.errors.join());
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'partinfo', 'rfid.elf'))));
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
let now = Date.now() + 1;
const run = (ms: number) => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
run(200); const ruhe = JSON.parse(JSON.stringify(sim.snapshot()));
for (const [n, v] of [['k0', 11], ['c1', 2], ['t2', 35]] as const) sim.sceneParam(n, v);
run(200); const an = JSON.parse(JSON.stringify(sim.snapshot()));
const typen: PartType[] = ['tastatur', 'rfid', 'ntc', 'hc00', 'hc08', 'hc32', 'hc86', 'hc14', 'hc74'];
const info = (l: 'de' | 'en') => { setLang(l); const r = Object.fromEntries(typen.map((t) => [t, partInfoBody(t, 'ps-')])); setLang('de'); return r; };
writeFileSync(join(OUT, 'logik.json'), JSON.stringify({ list: [e], lib: library(), ruhe, an, info: info('de'), infoEn: info('en'), defs: ART_DEFS }));
console.log('ok');
