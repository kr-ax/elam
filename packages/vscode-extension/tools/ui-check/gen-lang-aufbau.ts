// Daten für die Sprachprüfung des Versuchsaufbaus (seit 0.25.0): dieselben Aufbauten deutsch und englisch, wie die Erweiterung sie
// schickt, und derselbe Augenblick der Simulation in beiden Sprachen. Aufruf: node tools/ui-check/gen-lang-aufbau.ts [Ausgabeordner]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setLang, type Lang } from '../../src/i18n.ts';
import { library, loadAufbauText } from '../../src/aufbau-info.ts';
import { PART_PINS, PART_TYPES, parseAufbau, type AufbauConfig } from '../../src/scenes/aufbau-model.ts';
import type { AufbauView } from '../../src/scenes/aufbau.ts';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const ROOT = join(import.meta.dirname, '..', '..'), FIX = join(ROOT, 'test', 'fixtures', 'aufbau'), SK = join(ROOT, '..', '..', 'sketches');
const both = <T>(f: () => T): Record<Lang, T> => { const de = f(); setLang('en'); const en = f(); setLang('de'); return { de, en }; };
// Namen und Texte aus der Datei gehören dem Nutzer: hier neutral, damit die Prüfung nur Machinulas eigene Texte findet
const neutral = (key: string, file: string): string => JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), titel: 'Test ' + key, aufgabe: 'Test', texte: [{ text: 'Test', x: 700, y: 40, groesse: 16, farbe: '#ffffff' }] });

const files: Record<string, string> = { beispiel: neutral('beispiel', join(FIX, 'aufbau.elam')), bausteine: neutral('bausteine', join(FIX, 'bausteine.elam')) };
for (const k of ['datenlogger', 'aktoren', 'matrix', '555']) files[k] = neutral(k, join(SK, 'aufbau-' + k, 'aufbau.machinula'));
// alle Bauteile ohne Drähte: Bibliothek, Eigenschaften, Bezeichnungen, viele Befunde
let x = 0, y = 860;
files.alle = JSON.stringify({ machinula: 2, titel: 'Test alle', aufgabe: '', draehte: [], texte: [], bauteile: PART_TYPES.filter((t) => t !== 'steckbrett').map((typ, i) => {
  const wide = typ === 'verteiler' || typ === 'lcd1602' || typ === 'max7219' || typ === 'ledbalken' || typ === 'siebenseg' ? 330 : 190;
  if (x + wide > 1500) { x = 0; y += 230; }
  const p = { id: 'X' + i, typ, x, y, eig: typ === 'taster' ? { prellt: true } : {} }; x += wide; return p;
}) });
// jeder Fehler auf der Fläche statt eines Aufbaus
files.kaputt = '{"titel":"Test kaputt","bauteile":[{"id":"1"},{"id":"platine","typ":"led"},{"id":"A","typ":"led"},{"id":"A","typ":"led"},{"id":"B","typ":"q"},{"id":"BB","typ":"steckbrett"}],"draehte":[[1],["A","A:K"],["A:Z","Platine:QQ"],["Q:1","BB:z9"],["Platine:CN10-2","Platine:PA2"]]}';
// Befunde im Lauf: Überlastung, verpolter Elko, LED-Strom
files.befunde = JSON.stringify({ machinula: 2, titel: 'Test befunde', aufgabe: '', texte: [], bauteile: [
  { id: 'LED1', typ: 'led', x: 760, y: 300 }, { id: 'S1', typ: 'taster', x: 760, y: 520 }, { id: 'T1', typ: 'tmp36', x: 900, y: 420 }, { id: 'C1', typ: 'kondensator', x: 880, y: 200, eig: { uf: 10 } },
  { id: 'IC1', typ: 'hc165', x: 600, y: 200 }, { id: 'LCD1', typ: 'lcd1602', x: 300, y: 800 }, { id: 'M1', typ: 'motor', x: 900, y: 600 }, { id: 'MX1', typ: 'max7219', x: 700, y: 800 }],
  draehte: [['Platine:PB2', 'LED1:A'], ['LED1:K', 'Platine:GND'], ['Platine:PC13', 'S1:1'], ['S1:2', 'Platine:GND'], ['T1:+', 'Platine:3V3'], ['C1:1', 'Platine:GND'], ['C1:2', 'Platine:3V3'], ['M1:1', 'Platine:PA8'], ['M1:2', 'Platine:GND'], ['LCD1:SDA', 'Platine:PA5'], ['LCD1:SCL', 'Platine:PB8'], ['MX1:VCC', 'Platine:5V'], ['MX1:GND', 'Platine:GND'], ['MX1:DIN', 'Platine:PA7']] });

const list = both(() => Object.entries(files).map(([k, t]) => {
  const e = loadAufbauText(k + '.machinula', k + '.machinula', t), mem = k === 'aktoren' || k === 'matrix';
  return { key: e.key, title: e.title, aufgabe: e.aufgabe, errors: e.errors, checks: e.checks, render: e.render, info: e.info, config: e.config, mem, dirty: k === 'matrix', saved: k === 'aktoren' ? 'copy.machinula' : '' };
}));
const cfg = (k: string): AufbauConfig => parseAufbau(files[k]).config!;
/** Zustand in beiden Sprachen; Messwerte aus demselben Abruf (LED-Mittel und Verlauf beginnen beim Abrufen neu) */
function snap(k: string, elf: string, ms: number, act: (s: Simulator, run: (ms: number) => void) => void = () => {}): Record<Lang, unknown> {
  const s = new Simulator(); let now = Date.now() + 1;
  s.load(new Uint8Array(readFileSync(join(FIX, elf)))); s.setSpeed(1); s.setScene('aufbau', { aufbau: cfg(k) }); s.setInputs({}); s.start();
  const run = (t: number): void => { for (let i = 0; i < t; i += 10) { now += 10; s.tick(now, 5000); } };
  run(ms); act(s, run);
  const { de, en } = both(() => s.snapshot()), a = de.scene as AufbauView, b = en.scene as AufbauView;
  const chips = Object.fromEntries(Object.entries(a.chips).map(([id, c]) => [id, { ...c, ...(b.chips[id].mode ? { mode: b.chips[id].mode } : {}) }]));
  return { de, en: { ...de, message: en.message, scene: { ...a, live: b.live, checks: b.checks, chips } } };
}
const snaps = {
  beispiel: snap('beispiel', 'aufbau-beispiel.elf', 500), bausteine: snap('bausteine', 'bausteine-teil2.elf', 1800, (s, run) => { s.sceneParam('B1', 1); run(700); }),
  datenlogger: snap('datenlogger', 'aufbau-datenlogger.elf', 3000), alle: snap('alle', 'aufbau-beispiel.elf', 300), befunde: snap('befunde', 'aufbau-beispiel.elf', 800),
  aktoren: snap('aktoren', 'aufbau-beispiel.elf', 300), matrix: snap('matrix', 'aufbau-beispiel.elf', 300), 555: snap('555', 'aufbau-beispiel.elf', 300),
};
const types = Object.fromEntries(cfg('alle').bauteile.map((p) => [p.id, p.typ]));
writeFileSync(join(OUT, 'lang-aufbau.json'), JSON.stringify({ list, lib: both(library), snaps, types, pins: Object.keys(PART_PINS).length }));
console.log('ok', Object.keys(files).join(' '), Object.values(snaps).map((s) => ((s.en as { scene: AufbauView }).scene.live.length)).join(' '));
