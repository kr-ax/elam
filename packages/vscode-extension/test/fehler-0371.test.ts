// Funde aus dem ausführlichen Test von 0.37.1, behoben mit 0.37.2. Das Zusammenspiel zweier Tabs im Browser prüft packages/web/test/tabs.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../src/simulator.ts';
import { aufbauFileText, loadAufbauText, pinBlock, type MemAufbau } from '../src/aufbau-info.ts';
import { machinulaFileHtml, summarizeMachinula } from '../src/machinulafile.ts';
import { zusammenfuehren } from '../../web/src/speicher.ts';

const VORLAGE = readFileSync(join(import.meta.dirname, '..', '..', '..', 'sketches', 'vorlage-blinkly', 'aufbau.machinula'), 'utf8');

/** ELF mit einem Segment: Vektortabelle und Endlosschleife ab `adr` */
function elf(adr: number): Uint8Array {
  const code = [0x2000_3000, adr + 9, 0xe7fe_e7fe, 0], b = new Uint8Array(84 + 4 * code.length), v = new DataView(b.buffer);
  b.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1]);
  v.setUint16(16, 2, true); v.setUint16(18, 40, true); v.setUint32(20, 1, true); v.setUint32(24, adr + 9, true); v.setUint32(28, 52, true); v.setUint16(40, 52, true); v.setUint16(42, 32, true); v.setUint16(44, 1, true);
  [1, 84, adr, adr, 4 * code.length, 4 * code.length, 5].forEach((x, i) => v.setUint32(52 + 4 * i, x, true)); code.forEach((x, i) => v.setUint32(84 + 4 * i, x, true));
  return b;
}

test('Programm hinter einem Bootloader: Hinweis „Abgestürzt“ kommt sofort', () => {
  for (const adr of [0x0800_0800, 0x0800_2000]) {
    const s = new Simulator(); s.load(elf(adr)); s.start(); const t = performance.now(); s.tick(Date.now() + 16, 20);
    assert.ok(performance.now() - t < 2000, `${(performance.now() - t).toFixed(0)} ms`); assert.equal(s.snapshot().crash?.cause, 'board');
  }
});

test('Pins in Sketch: Namen, die der Arduino-Kern als Makro vergibt, weichen aus', () => {
  const block = (ids: string[]): string => pinBlock(loadAufbauText('k', 'k', JSON.stringify({ machinula: 2, titel: 'T', bauteile: ids.map((id, i) => ({ id, typ: 'led', x: 800, y: 100 + 60 * i, eig: {} })), draehte: ids.map((id, i) => ['Platine:' + ['CN10-11', 'CN10-13', 'CN10-15', 'CN10-21'][i], id + ':A', 'rot', []]) })).config!, 'a.machinula');
  const namen = (ids: string[]): string[] => [...block(ids).matchAll(/const uint32_t (\w+) =/g)].map((m) => m[1]!).filter((n) => n !== 'PIN_B1');
  assert.deepEqual(namen(['A0', 'a0', 'A15', 'SPI_MOSI']), ['PIN_A0_2', 'PIN_A0_3', 'PIN_A15_2', 'PIN_SPI_MOSI_2']);
  assert.deepEqual(namen(['WIRE_SDA', 'SERIAL1_TX', 'SERIAL', 'SPI_SS1']), ['PIN_WIRE_SDA_2', 'PIN_SERIAL1_TX_2', 'PIN_SERIAL_2', 'PIN_SPI_SS1_2']);
  assert.deepEqual(namen(['LED1', 'AMPEL', 'A0B', 'SPI']), ['PIN_LED1', 'PIN_AMPEL', 'PIN_A0B', 'PIN_SPI'], 'freie Namen bleiben');
});

test('Aufbau-Datei mit BOM: wird gelesen, die Karte auch, gespeichert wird ohne', () => {
  const a = loadAufbauText('k', 'k', '\ufeff' + VORLAGE), b = loadAufbauText('k', 'k', VORLAGE);
  assert.deepEqual([a.errors, a.config], [[], b.config]);
  const s = summarizeMachinula('\ufeff' + VORLAGE, 'x.machinula'); assert.equal(s.ok, true); assert.match(machinulaFileHtml('n', 'c', s, 'frage'), /Blinkly/);
  assert.equal(aufbauFileText(JSON.parse(VORLAGE)).charCodeAt(0), 0x7b);
  assert.match(loadAufbauText('k', 'k', '\ufeff{kaputt').errors[0]!, /JSON/);
});

test('Speicher zweier Tabs zusammenführen: nichts geht verloren', () => {
  const m = (key: string, titel: string, mehr: Partial<MemAufbau> = {}): MemAufbau => ({ key, text: JSON.stringify({ titel }), dirty: true, ...mehr }), t = (l: MemAufbau[]): string[] => l.map((x) => JSON.parse(x.text).titel);
  const a = m('a', 'A'), b = m('b', 'B'), a2 = m('a', 'A neu'), a3 = m('a', 'A anders');
  assert.deepEqual(t(zusammenfuehren([], [], [a])), ['A'], 'dort neu');
  assert.deepEqual(t(zusammenfuehren([a], [a], [a2])), ['A neu'], 'dort geändert');
  assert.deepEqual(t(zusammenfuehren([a], [a2], [a])), ['A neu'], 'hier geändert');
  assert.deepEqual(t(zusammenfuehren([a], [a, b], [a2])), ['A neu', 'B'], 'dort geändert, hier neu');
  assert.deepEqual(t(zusammenfuehren([a, b], [a, b], [b])), ['B'], 'dort geschlossen');
  assert.deepEqual(t(zusammenfuehren([a, b], [b], [a, b])), ['B'], 'hier geschlossen');
  assert.deepEqual(t(zusammenfuehren([a], [], [a2])), ['A neu'], 'hier geschlossen, dort geändert: bleibt');
  assert.deepEqual(t(zusammenfuehren([a], [a2], [])), ['A neu'], 'dort geschlossen, hier geändert: bleibt');
  const k = zusammenfuehren([a], [a2], [a3]); assert.deepEqual(t(k), ['A neu', 'A anders'], 'beide geändert: beide bleiben'); assert.equal(new Set(k.map((x) => x.key)).size, 2);
  assert.deepEqual(t(zusammenfuehren([], [a], [a2])), ['A', 'A neu'], 'beide unter demselben Namen angelegt');
  assert.deepEqual(zusammenfuehren([a], [a2], [a2]), [a2], 'gleich geändert: einmal');
  assert.deepEqual(t(zusammenfuehren([a3], k, [a3])), ['A neu', 'A anders'], 'Speichern misslang (Speicher voll): keine weitere Kopie');
});
