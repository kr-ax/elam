// Doppelklick auf .machinula (seit 0.18.1): Karte im Tab und Versuchsaufbau der Vorlagen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { summarizeMachinula, machinulaFileHtml } from '../src/machinulafile.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', 'sketches');
const BLINKLY = readFileSync(join(ROOT, 'vorlage-blinkly', 'aufbau.machinula'), 'utf8');
const ARDUINO = readFileSync(join(ROOT, 'vorlage-arduino', 'Blinkly', 'aufbau.machinula'), 'utf8');

test('Vorlagen: gleicher Versuchsaufbau, fehlerfrei, ohne Hinweise', () => {
  assert.equal(ARDUINO, BLINKLY);
  const e = loadAufbauText('aufbau.machinula', 'aufbau.machinula', BLINKLY);
  assert.deepEqual(e.errors, []);
  assert.deepEqual(e.checks, []);
  assert.equal(e.title, 'Blinkly mit LED an D13');
});

test('Karte: Zusammenfassung', () => {
  const s = summarizeMachinula(BLINKLY, 'aufbau.machinula');
  assert.equal(s.ok, true);
  assert.equal(s.title, 'Blinkly mit LED an D13');
  assert.deepEqual(s.parts, ['R1 (Widerstand)', 'LED1 (LED)', 'V1 (Verteiler)']);
  assert.equal(s.wires, 4);
  const bad = summarizeMachinula('{ kaputt', 'x.machinula');
  assert.equal(bad.ok, false);
  assert.equal(bad.title, 'x.machinula');
  assert.equal(summarizeMachinula('{"bauteile":[]}', 'leer.machinula').title, 'leer.machinula');
});

test('Karte: HTML ohne Inline-Stile, Knöpfe je nach Zustand, Text maskiert', () => {
  const h = machinulaFileHtml('n0', 'vscode-resource:', summarizeMachinula(BLINKLY, 'aufbau.machinula'), 'projekt');
  assert.match(h, /id="show"/);
  assert.match(h, /id="text"/);
  assert.match(h, /automatisch in dieser Datei gespeichert/);
  assert.doesNotMatch(h, / style="/);
  const k = machinulaFileHtml('n0', 'x', summarizeMachinula('{"titel":"<b>","bauteile":[]}', 'a.machinula'), 'kopie');
  assert.match(k, /&lt;b&gt;/);
  assert.match(k, /Kopie im Projekt/);
  const bad = machinulaFileHtml('n0', 'x', summarizeMachinula('{', 'a.machinula'), 'abbruch');
  assert.doesNotMatch(bad, /id="show"/);
  assert.match(bad, /kein gültiger Versuchsaufbau/);
});
