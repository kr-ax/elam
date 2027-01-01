// Seit 0.37.0 heißt ELAM Machinula. Dateien, Sketche und Einstellungen aus Versionen bis 0.36.1 müssen ohne Zutun weiter gehen.
// fixtures/elam: Aufbau-Dateien aus 0.36.1, unverändert. Alte Programme mit ElamWlan: wlan.test.ts. Alter Browser-Speicher: packages/web/test/elam.py
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyPinBlock, aufbauFileText, isAufbauFile, loadAufbauText, memAufbauKey, newAufbauText, pinBlock, textForFile } from '../src/aufbau-info.ts';
import { machinulaFileHtml, summarizeMachinula } from '../src/machinulafile.ts';
import { setLang } from '../src/i18n.ts';

const HIER = import.meta.dirname, rd = (...p: string[]): string => readFileSync(join(HIER, ...p), 'utf8');
const ALT = rd('fixtures', 'elam', 'blinkly-0.36.1.elam'), RAUM = rd('fixtures', 'elam', 'raum-0.36.1.elam');
const erster = (t: string): string => Object.keys(JSON.parse(t))[0];

test('.elam-Dateien aus 0.36.1 ergeben denselben Aufbau wie die neuen .machinula-Dateien, auch Format 1', () => {
  for (const [alt, neu] of [[ALT, 'vorlage-blinkly'], [RAUM, 'vorlage-webseite-raum']]) {
    assert.equal(erster(alt), 'elam');
    const a = loadAufbauText('aufbau.elam', 'aufbau.elam', alt), b = loadAufbauText('aufbau.machinula', 'aufbau.machinula', rd('..', '..', '..', 'sketches', neu, 'aufbau.machinula'));
    assert.deepEqual([a.errors, a.checks], [[], []]); assert.deepEqual(a.config, b.config); assert.deepEqual(a.render, b.render);
  }
  const f1 = rd('fixtures', 'aufbau', 'aufbau.elam'); assert.equal(JSON.parse(f1).elam, 1);
  const e = loadAufbauText('aufbau.elam', 'aufbau.elam', f1); assert.deepEqual(e.errors, []); assert.ok(e.config!.draehte.length > 5);
  const h = machinulaFileHtml('n', 'c', summarizeMachinula(ALT, 'aufbau.elam'), 'frage'); assert.match(h, /Blinkly mit LED an D13/); assert.match(h, /Im Machinula-Fenster öffnen/);
});

test('Schreiben: neue Dateien mit "machinula", eine .elam-Datei behält "elam", damit ältere Versionen zu ihr passen; sonst bleibt der Text gleich', () => {
  assert.deepEqual([isAufbauFile('a.machinula'), isAufbauFile('C:\\x\\A.ELAM'), isAufbauFile('a.elam.txt'), isAufbauFile('elam')], [true, true, false, false]);
  const neu = newAufbauText('Mein Aufbau'), c = aufbauFileText(JSON.parse(RAUM));
  assert.deepEqual([erster(neu), erster(c)], ['machinula', 'machinula']); assert.match(memAufbauKey('x', []), /\.machinula$/);
  for (const t of [neu, c, ALT, RAUM]) {
    const e = textForFile(t, '/p/aufbau.elam'), m = textForFile(t, '/p/aufbau.machinula');
    assert.deepEqual([erster(e), erster(m)], ['elam', 'machinula']); assert.equal(textForFile(e, 'x.machinula'), m); assert.equal(textForFile(m, 'x.elam'), e);
    assert.equal(e.replace('"elam"', ''), m.replace('"machinula"', ''));
  }
  assert.equal(textForFile(RAUM, 'aufbau.elam'), RAUM); assert.equal(textForFile(c, 'aufbau.elam'), aufbauFileText(JSON.parse(RAUM)).replace('"machinula"', '"elam"'));
  // Der Name darf auch im Titel stehen
  assert.equal(JSON.parse(textForFile('{"elam":2,"titel":"\\"elam\\": 2"}', 'x.machinula')).titel, '"elam": 2');
  assert.equal(textForFile('kaputt', 'x.elam'), 'kaputt');
});

test('Pins in Sketch: Der Block aus ELAM wird ersetzt, nicht ein zweites Mal eingetragen, in beiden Sprachen und mit Windows-Zeilenenden', () => {
  const c = loadAufbauText('a', 'a', ALT).config!;
  for (const nl of ['\n', '\r\n']) for (const [kopf, ende] of [['// ---------- Pins (von ELAM aus der Aufbau-Datei) ----------', '// ---------- Ende Pins ----------'], ['// ---------- Pins (by ELAM from the circuit file) ----------', '// ---------- End of pins ----------']]) {
    const alt = ['#include <Arduino.h>', '', kopf, '// Aufbau: aufbau.elam', 'const uint32_t PIN_ALT = PA9;', ende, '', 'void setup() {}', 'void loop() {}', ''].join(nl);
    for (const l of ['de', 'en'] as const) {
      setLang(l); const block = pinBlock(c, 'aufbau.machinula'), neu = applyPinBlock(alt, block); setLang('de');
      assert.ok(neu.includes(block.split('\n').join(nl))); assert.doesNotMatch(neu, /ELAM|PIN_ALT/); assert.equal(neu.match(/-{10} Pins/g)!.length, 1);
      assert.ok(neu.endsWith(['', 'void setup() {}', 'void loop() {}', ''].join(nl)));
    }
  }
});

test('Erweiterung: gleiche Kennungen wie 0.36.1, damit die neue VSIX die alte ersetzt und Einstellungen bleiben; beide Endungen öffnen die Karte', () => {
  const p = JSON.parse(rd('..', 'package.json')), e = p.contributes;
  assert.deepEqual([p.publisher, p.name, e.customEditors[0].viewType], ['m0plus', 'm0plus-sim', 'm0plus.elamFile']);
  assert.deepEqual(e.customEditors[0].selector.map((s: { filenamePattern: string }) => s.filenamePattern), ['*.machinula', '*.elam']);
  assert.deepEqual(Object.keys(e.configuration.properties), ['m0plus.language', 'm0plus.elfPath', 'm0plus.clockHz', 'm0plus.autoReload']);
  assert.deepEqual(e.commands.map((c: { command: string }) => c.command), ['openSimulator', 'selectElf', 'newAufbau', 'openAufbau', 'openSimulator.en', 'selectElf.en', 'newAufbau.en', 'openAufbau.en'].map((c) => 'm0plus.' + c));
});
