// Handbuch 0.24.0: Beispiel Matrixanzeige (vier Ansichten) und Schwingkreis mit Spule. Aufruf: node tools/ui-check/gen-hbspi.ts [Ausgabeordner], danach hb-shots.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui'), D = import.meta.dirname;
const laden = (text: string) => { const e = loadAufbauText('hb.machinula', 'hb.machinula', text); if (e.errors.length || e.checks.length) throw new Error(JSON.stringify([e.errors, e.checks])); return e; };
const start = (e: ReturnType<typeof laden>, elf: string, timing = false) => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(D, '..', '..', 'test', 'fixtures', elf))));
  sim.setSpeed(1); if (timing) sim.setTimingView(true); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1;
  return { sim, run: (ms: number) => { for (let t = 0; t < ms; t += 5) { now += 5; sim.tick(now, 5000); } }, snap: () => JSON.parse(JSON.stringify(sim.snapshot())) };
};
// Matrixanzeige: Balken, Punkt, Zahl, Verlauf
const mx = laden(readFileSync(join(D, '..', '..', '..', '..', 'sketches', 'aufbau-matrix', 'aufbau.machinula'), 'utf8'));
const nr = (id: string): number => mx.config!.bauteile.findIndex((p) => p.id === id);
const a = start(mx, 'aufbau/aufbau-matrix.elf'), dip = (n: number, on: boolean): void => { a.sim.sceneParam('d' + nr('SW1'), 2 * n + (on ? 1 : 0)); };
dip(3, true); dip(4, true); a.run(300); const views = [a.snap()];
dip(2, true); a.run(200); views.push(a.snap());
dip(1, true); dip(2, false); a.run(200); views.push(a.snap());
dip(2, true); for (const v of [5, 25, 40, 65, 95, 75, 50, 30]) { a.sim.sceneParam('p' + nr('P1'), v); a.run(250); } views.push(a.snap());
// Schwingkreis nach der Beschreibung der Spule
const R = (id: string, x: number, y: number, drehung = 0) => ({ id, typ: 'widerstand', x, y, drehung, eig: { ohm: 220 } });
const kreis = laden(JSON.stringify({ titel: 'Schwingkreis', bauteile: [R('R1', 690, 289.2), R('R2', 784, 469.2, 90), R('R3', 844, 469.2, 90),
  { id: 'L1', typ: 'spule', x: 925, y: 186, eig: { mh: 100 } }, { id: 'C1', typ: 'kondensator', x: 1040, y: 204, eig: { uf: 0.1 } }, { id: 'V1', typ: 'verteiler', x: 44, y: 688, eig: { laenge: 1120 } }],
draehte: [['Platine:CN7-20', 'V1:-', 'schwarz', [[90, 426], [90, 702]]], ['Platine:CN7-16', 'V1:+', 'rot', [[72, 390], [72, 720]]], ['Platine:D7', 'R1:1', 'blau', [[640, 462], [640, 300]]],
  ['R1:2', 'L1:1', 'gelb', [[820, 300], [880, 300]]], ['R2:1', 'R1:2', 'gelb', [[820, 300]]], ['R3:1', 'R1:2', 'gelb', [[880, 300]]], ['R2:2', 'V1:+', 'rot', [[820, 720]]], ['R3:2', 'V1:-', 'schwarz', [[880, 702]]],
  ['L1:2', 'C1:1', 'gruen', [[976, 340], [1061, 340]]], ['C1:2', 'V1:-', 'schwarz', [[1079, 702]]]] }));
const k = start(kreis, 'partinfo/hct125.elf', true)   /* D7 wechselt alle 500 ms */, ks: unknown[] = [];
for (let i = 0; i < 103; i++) { k.run(5); ks.push(k.snap()); }
writeFileSync(join(OUT, 'hbspi.json'), JSON.stringify({ lib: library(), mx: { list: [mx], views }, kreis: { list: [kreis], snaps: ks } }));
console.log('ok', views.map((v) => v.scene.chips.MX1.rows.join()), ks.length);
