// Seit 0.18.2: .machinula-Dateien nur ASCII (Format 2), alte Dateien (Format 1) werden weiter gelesen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aufbauFileText, newAufbauText, MACHINULA_FORMAT } from '../src/aufbau-info.ts';
import { parseAufbau } from '../src/scenes/aufbau-model.ts';
import { summarizeMachinula } from '../src/machinulafile.ts';

const ASCII = /^[\x00-\x7F]*$/;
const old = JSON.stringify({ machinula: 1, titel: 'Grüße', aufgabe: 'Schalte über D7', bauteile: [{ id: 'LED1', typ: 'led', x: 700, y: 300, eig: { farbe: 'grün' } }],
  'drähte': [['Platine:D7', 'LED1:A', 'grün'], ['LED1:K', 'Platine:GND', 'weiß'], ['Platine:D8', 'LED1:A', 'türkis']], texte: [{ text: 'Größe', x: 1, y: 2 }] });

test('Format 1 (drähte, grün) wird gelesen', () => {
  const r = parseAufbau(old);
  assert.deepEqual(r.errors, []);
  assert.equal(r.config!.draehte.length, 3);
  assert.equal(summarizeMachinula(old, 'x.machinula').wires, 3);
});

test('Schreiben: nur ASCII, Schlüssel draehte, Farben ohne Umlaute, Format 2, Texte bleiben gleich', () => {
  const raw = JSON.parse(old);
  const t = aufbauFileText(raw);
  assert.match(t, ASCII);
  assert.equal(MACHINULA_FORMAT, 2);
  const j = JSON.parse(t);
  assert.equal(j.machinula, 2);
  assert.ok(Array.isArray(j.draehte) && !('drähte' in j));
  assert.deepEqual(j.draehte.map((w: string[]) => w[2]), ['gruen', 'weiss', 'tuerkis']);
  assert.equal(j.bauteile[0].eig.farbe, 'gruen');
  assert.equal(j.titel, 'Grüße'); assert.equal(j.aufgabe, 'Schalte über D7'); assert.equal(j.texte[0].text, 'Größe');
  const back = parseAufbau(t);
  assert.deepEqual(back.errors, []);
  assert.equal(back.config!.draehte.length, 3);
  assert.equal(summarizeMachinula(t, 'x.machinula').wires, 3);
  assert.match(newAufbauText('Übung'), ASCII);
  assert.equal(JSON.parse(newAufbauText('Übung')).titel, 'Übung');
});

test('mitgelieferte Vorlagen sind ASCII und Format 2', () => {
  const root = join(import.meta.dirname, '..', '..', '..', 'sketches');
  for (const f of ['aufbau-beispiel/aufbau.machinula', 'aufbau-lcd/aufbau.machinula', 'aufbau-555/aufbau.machinula', 'aufbau-aktoren/aufbau.machinula', 'vorlage-blinkly/aufbau.machinula', 'vorlage-arduino/Blinkly/aufbau.machinula']) {
    const t = readFileSync(join(root, f), 'utf8');
    assert.match(t, ASCII, f);
    const j = JSON.parse(t);
    assert.equal(j.machinula, 2, f); assert.ok(Array.isArray(j.draehte), f);
    assert.deepEqual(parseAufbau(t).errors, [], f);
  }
});
