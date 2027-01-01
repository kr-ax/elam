// Daten für die UI-Prüfung der SPI-Bausteine und der Spule (seit 0.24.0): 74HC165 mit DIP-Schalter, MCP3008 mit Poti, Matrix mit Pegelwandler, Schwingkreis, Beispiel Matrixanzeige.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-spi.ts [Ausgabeordner], danach spi.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { partInfoSvg } from '../../src/partinfo.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
const R = (id: string, ohm: number, x: number, y: number) => ({ id, typ: 'widerstand', x, y, eig: { ohm } });
const F: Record<string, [string, object[], unknown[], number]> = {
  hc165: ['Schieberegister', [{ id: 'IC1', typ: 'hc165', x: 720, y: 500 }], [['IC1:VCC', 'Platine:3V3'], ['IC1:GND', 'Platine:GND'], ['IC1:CE', 'Platine:GND'], ['IC1:DS', 'Platine:GND'], ['IC1:PL', 'Platine:D6'], ['IC1:CP', 'Platine:D5'], ['IC1:Q7', 'Platine:D4'],
    ...Array.from({ length: 8 }, (_, i) => ['IC1:D' + i, (0xb2 >> i) & 1 ? 'Platine:3V3' : 'Platine:GND'])], 700],
  mcp3008: ['Wandler', [{ id: 'IC1', typ: 'mcp3008', x: 720, y: 500 }, { id: 'P1', typ: 'poti', x: 720, y: 660, eig: { ohm: 10000, start: 50 } }], [['IC1:VDD', 'Platine:3V3'], ['IC1:VREF', 'Platine:3V3'], ['IC1:AGND', 'Platine:GND'], ['IC1:DGND', 'Platine:GND'],
    ['IC1:CLK', 'Platine:D13'], ['IC1:DOUT', 'Platine:D12'], ['IC1:DIN', 'Platine:D11'], ['IC1:CS', 'Platine:D10'], ['P1:1', 'Platine:GND'], ['P1:2', 'Platine:3V3'], ['P1:S', 'IC1:CH0']], 700],
  max7219: ['Matrix', [{ id: 'MX1', typ: 'max7219', x: 720, y: 300 }, { id: 'IC1', typ: 'hct125', x: 1080, y: 360 }], [['MX1:VCC', 'Platine:5V'], ['MX1:GND', 'Platine:GND'], ['IC1:VCC', 'Platine:5V'], ['IC1:GND', 'Platine:GND'], ['IC1:4OE', 'Platine:5V'], ['IC1:4A', 'Platine:GND'],
    ...[1, 2, 3].map((k) => [`IC1:${k}OE`, 'Platine:GND']), ['Platine:D11', 'IC1:1A'], ['Platine:D13', 'IC1:2A'], ['Platine:D9', 'IC1:3A'], ['IC1:1Y', 'MX1:DIN'], ['IC1:2Y', 'MX1:CLK'], ['IC1:3Y', 'MX1:CS']], 750],
  spule: ['Schwingkreis', [R('R1', 220, 700, 480), { id: 'L1', typ: 'spule', x: 820, y: 460, eig: { mh: 100 } }, { id: 'C1', typ: 'kondensator', x: 960, y: 460, eig: { uf: 0.1 } }], [['Platine:D7', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:A0']], 51],
};
const o: Record<string, unknown> = { lib: library(), svg: {} };
for (const [typ, [titel, bauteile, draehte, ms]] of Object.entries(F)) {
  const e = loadAufbauText('spi.machinula', 'spi.machinula', JSON.stringify({ titel, bauteile, draehte }));
  if (e.errors.length || e.checks.length) throw new Error(typ + JSON.stringify([e.errors, e.checks]));
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'partinfo', typ + '.elf'))));
  sim.setSpeed(1); sim.setTimingView(true); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1; const snaps: unknown[] = [];
  for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); if (typ === 'spule') snaps.push(JSON.parse(JSON.stringify(sim.snapshot()))); }
  o[typ] = { list: [e], snaps: typ === 'spule' ? snaps : [JSON.parse(JSON.stringify(sim.snapshot()))] };
  (o.svg as Record<string, string>)[typ] = partInfoSvg(typ as 'spule');
}
// Beispiel sketches/aufbau-matrix
{
  const e = loadAufbauText('spi.machinula', 'spi.machinula', readFileSync(join(import.meta.dirname, '..', '..', '..', '..', 'sketches', 'aufbau-matrix', 'aufbau.machinula'), 'utf8'));
  if (e.errors.length || e.checks.length) throw new Error(JSON.stringify([e.errors, e.checks]));
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'aufbau', 'aufbau-matrix.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1; for (let t = 0; t < 300; t += 10) { now += 10; sim.tick(now, 5000); }
  o.beispiel = { list: [e], snaps: [JSON.parse(JSON.stringify(sim.snapshot()))] };
}
(o.svg as Record<string, string>).hct125 = partInfoSvg('hct125');
writeFileSync(join(OUT, 'spi.json'), JSON.stringify(o));
console.log('ok');
