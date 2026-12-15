// Doppelklick auf .elam (seit 0.18.1): Karte im Tab und Versuchsaufbau der Vorlagen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { summarizeElam, elamFileHtml } from '../src/elamfile.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..', 'sketches');
const BLINKLY = readFileSync(join(ROOT, 'vorlage-blinkly', 'aufbau.elam'), 'utf8');
const ARDUINO = readFileSync(join(ROOT, 'vorlage-arduino', 'Blinkly', 'aufbau.elam'), 'utf8');

test('Vorlagen: gleicher Versuchsaufbau, fehlerfrei, ohne Hinweise', () => {
  assert.equal(ARDUINO, BLINKLY);
  const e = loadAufbauText('aufbau.elam', 'aufbau.elam', BLINKLY);
  assert.deepEqual(e.errors, []);
  assert.deepEqual(e.checks, []);
  assert.equal(e.title, 'Blinkly mit LED an D13');
});

test('Karte: Zusammenfassung', () => {
  const s = summarizeElam(BLINKLY, 'aufbau.elam');
  assert.equal(s.ok, true);
  assert.equal(s.title, 'Blinkly mit LED an D13');
  assert.deepEqual(s.parts, ['R1 (Widerstand)', 'LED1 (LED)', 'V1 (Verteiler)']);
  assert.equal(s.wires, 4);
  const bad = summarizeElam('{ kaputt', 'x.elam');
  assert.equal(bad.ok, false);
  assert.equal(bad.title, 'x.elam');
  assert.equal(summarizeElam('{"bauteile":[]}', 'leer.elam').title, 'leer.elam');
});

test('Karte: HTML ohne Inline-Stile, Knöpfe je nach Zustand, Text maskiert', () => {
  const h = elamFileHtml('n0', 'vscode-resource:', summarizeElam(BLINKLY, 'aufbau.elam'), 'projekt');
  assert.match(h, /id="show"/);
  assert.match(h, /id="text"/);
  assert.match(h, /automatisch in dieser Datei gespeichert/);
  assert.doesNotMatch(h, / style="/);
  const k = elamFileHtml('n0', 'x', summarizeElam('{"titel":"<b>","bauteile":[]}', 'a.elam'), 'kopie');
  assert.match(k, /&lt;b&gt;/);
  assert.match(k, /Kopie im Projekt/);
  const bad = elamFileHtml('n0', 'x', summarizeElam('{', 'a.elam'), 'abbruch');
  assert.doesNotMatch(bad, /id="show"/);
  assert.match(bad, /kein gültiger Versuchsaufbau/);
});
