// Englische Quelltexte der Musterlösungen und englische Vorlagen (seit 0.25.0): verschieden sind nur Kommentare und Ausgaben.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau } from '../src/scenes/aufbau-model.ts';

const Q = join(import.meta.dirname, '..', 'loesungen', 'quellen');
const SK = join(import.meta.dirname, '..', '..', '..', 'sketches');
const GERMAN = /[äöüßÄÖÜ„]|\d,\d(?!\d\d(?!\d))|\b(und|oder|nicht|der|das|ist|sind|mit|zum|zur|von|vom|bei|ein|eine|Aufgabe|Ausgang|Eingang|Taster|Takt|Schritt)\b/;

/** Zeile in Code und Kommentar teilen (// in einer Zeichenkette zählt nicht) */
function parts(line: string): [string, string] {
  let str = false;
  for (let i = 0; i < line.length; i++) {
    if (str && line[i] === '\\') { i++; continue; }
    if (line[i] === '"') str = !str;
    if (!str && line.startsWith('//', i)) return [line.slice(0, i), line.slice(i + 2)];
  }
  return [line, ''];
}
/** nur Ausgaben auf der Konsole (Serial.print) dürfen anders lauten, Texte an das WLAN-Modul und den Broker nicht */
const bare = (src: string): string[] => src.split('\n').map((l) => { const c = parts(l)[0].trimEnd(); return /\bSerial\.print/.test(c) ? c.replace(/"(?:[^"\\]|\\.)*"/g, '""') : c; });

function same(de: string, en: string, name: string): void {
  assert.deepEqual(bare(en), bare(de), name);
  const texts = en.split('\n').flatMap((l) => { const [c, k] = parts(l); return [k, ...(/\bSerial\.print/.test(c) ? c.match(/"(?:[^"\\]|\\.)*"/g) ?? [] : [])]; });
  assert.deepEqual(texts.filter((t) => GERMAN.test(t.replace(/AT\+\S+( ID>\S+)?/g, ''))), [], name);   // AT-Befehle haben Kommas ohne Dezimalzeichen
}

test('Musterlösungen: zu jedem Quelltext gibt es die englische Fassung, der Code ist gleich', () => {
  const de = readdirSync(Q).filter((f) => f.endsWith('.cpp'));
  assert.deepEqual(readdirSync(join(Q, 'en')).sort(), de.sort());
  for (const f of de) same(readFileSync(join(Q, f), 'utf8'), readFileSync(join(Q, 'en', f), 'utf8'), f);
});

test('Vorlagen: Sketch und Versuchsaufbau englisch, sonst gleich', () => {
  const rd = (...p: string[]): string => readFileSync(join(SK, ...p), 'utf8');
  for (const [d, e, ...src] of [['vorlage-blinkly', 'template-blinkly', 'src', 'main.cpp'], ['vorlage-arduino', 'template-arduino', 'Blinkly', 'Blinkly.ino']]) {
    same(rd(d, ...src), rd(e, ...src), e);
    const dir = d === 'vorlage-arduino' ? ['Blinkly'] : [];
    const a = parseAufbau(rd(d, ...dir, 'aufbau.machinula').replaceAll('V1', 'PR1')).config!, b = parseAufbau(rd(e, ...dir, 'aufbau.machinula')).config!;
    assert.deepEqual({ ...b, title: '', task: '', titel: '', aufgabe: '' }, { ...a, title: '', task: '', titel: '', aufgabe: '' });
    assert.doesNotMatch(rd(e, ...dir, 'aufbau.machinula').replace(/"(machinula|titel|aufgabe|bauteile|typ|eig|farbe|laenge|draehte|schwarz|rot|widerstand|verteiler)"/g, ''), GERMAN);
  }
  const ini = (s: string): string => s.replace(/^;.*$/gm, '');
  assert.equal(ini(rd('template-blinkly', 'platformio.ini')), ini(rd('vorlage-blinkly', 'platformio.ini')));
  assert.equal(rd('template-blinkly', 'boards', 'nucleo_c031c6.json'), rd('vorlage-blinkly', 'boards', 'nucleo_c031c6.json'));
});
