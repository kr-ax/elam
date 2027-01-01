// Erzeugt Daten für die UI-Prüfung „Eigener Aufbau“ (seit 0.17.0): Paket der Aufbau-Datei und Snapshots aus einem
// echten Lauf der Beispiel-Firmware. Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-aufbau.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const FIX = join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'aufbau');
const entry = loadAufbauText('aufbau.machinula', 'aufbau.machinula', readFileSync(join(FIX, 'aufbau.elam'), 'utf8'));
const bad = loadAufbauText('kaputt.machinula', 'kaputt.machinula', '{"titel":"Kaputt","bauteile":[{"id":"L1","typ":"led"}],"drähte":[["Platine:PA2","L1:A"]]}');
const pkg = (e: typeof entry) => ({ key: e.key, title: e.title, aufgabe: e.aufgabe, errors: e.errors, checks: e.checks, render: e.render, info: e.info, config: e.config });
const bst = loadAufbauText('bausteine.machinula', 'bausteine.machinula', readFileSync(join(FIX, 'bausteine.elam'), 'utf8'));
const sim = new Simulator();
sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau-beispiel.elf'))));
sim.setSpeed(1); sim.setScene('aufbau', { aufbau: entry.config! }); sim.setInputs({});
sim.start();
let now = Date.now() + 1;
const run = (ms: number): void => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
const S: Record<string, unknown> = {};
run(250); S.idle = sim.snapshot();
sim.sceneParam('b5', 1); run(240); S.pressed = sim.snapshot();
sim.sceneParam('p0', 90); run(240); S.bright = sim.snapshot();
sim.pause(); S.paused = sim.snapshot();
// Bausteine (seit 0.17.4): Teil 1 (LCD, PCF8574) und Teil 2 (74HC595, Servo, Summer, Relais, Sensoren, B1)
for (const teil of [1, 2]) {
  const s2 = new Simulator();
  s2.load(new Uint8Array(readFileSync(join(FIX, `bausteine-teil${teil}.elf`))));
  s2.setSpeed(1); s2.setScene('aufbau', { aufbau: bst.config! }); s2.setInputs({});
  s2.start();
  for (let t = 0; t < 1800; t += 10) { now += 10; s2.tick(now, 5000); }
  if (teil === 2) { s2.sceneParam('B1', 1); for (let t = 0; t < 700; t += 10) { now += 10; s2.tick(now, 5000); } }
  S['teil' + teil] = s2.snapshot();
}
writeFileSync(join(OUT, 'aufbau-data.json'), JSON.stringify({ list: [pkg(entry), pkg(bad), pkg(bst)], lib: library(), snaps: S }));
console.log('ok', Object.keys(S).join(' '), 'checks', entry.checks.length, 'errors(bad)', bad.errors.length);
