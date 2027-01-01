// Versuchsaufbau auf Englisch (seit 0.25.0): Befunde, Namen und neue Dateien; Datei und Schaltung sind in beiden Sprachen gleich,
// der Zustand im Simulator bleibt beim Umschalten erhalten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setLang } from '../src/i18n.ts';
import { applyPinBlock, aufbauFileBase, aufbauFileText, library, loadAufbauText, newAufbauText, pinBlock } from '../src/aufbau-info.ts';
import { PART_NAMES, PART_PINS, PART_TYPES, parseAufbau, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';
import type { Problem } from '../src/scenes/aufbau-model.ts';

const DE = /[äöüßÄÖÜ„]|\d,\d|\b(und|oder|nicht|der|die|das|ist|mit|an|auf|kein|keine|Taster|Schalter|belegt|Verteiler|Bauteil|Draht)\b/;
const en = <T>(f: () => T): T => { setLang('en'); try { return f(); } finally { setLang('de'); } };
const texts = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(texts) : []);
const SKETCHES = join(import.meta.dirname, '..', '..', '..', 'sketches');
const sketch = (n: string): string => readFileSync(join(SKETCHES, n, 'aufbau.machinula'), 'utf8');
const file = (c: AufbauConfig): string => aufbauFileText({ ...c, draehte: c.draehte.map((w) => [w.from, w.to, w.farbe, w.punkte]) });

/** zufällig verdrahtete Aufbauten (immer dieselben) */
function zufall(n: number): string[] {
  let seed = 1; const r = (k: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % k; };
  const board = ['PA0', 'PA5', 'PA8', 'PB3', 'PB4', 'PB5', 'PB6', 'PB7', 'PB8', 'PB9', 'PA9', 'PA10', 'PC13', 'GND', 'GND', 'GND', '3V3', '3V3', '5V', '5V'];
  return Array.from({ length: n }, () => {
    const b = Array.from({ length: 1 + r(5) }, (_, i) => ({ id: 'X' + i, typ: PART_TYPES[r(PART_TYPES.length)], x: 100 * i, y: 200, eig: { farbe: ['rot', 'gruen', 'weiss'][r(3)], prellt: !!r(2), gemeinsam: r(2) ? 'anode' : 'kathode', ohm: [220, 4700][r(2)], uf: 4.7, mh: 2.2 } }));
    const pin = (): string => { const p = b[r(b.length)], P = PART_PINS[p.typ]; return p.id + ':' + (P.length ? P[r(P.length)] : 'a' + (1 + r(5))); };
    return JSON.stringify({ machinula: 2, titel: 'T', bauteile: b, draehte: Array.from({ length: 2 + r(14) }, () => [pin(), r(3) ? 'Platine:' + board[r(board.length)] : pin()]) });
  });
}

test('Befunde, Ein-/Ausgänge und Zeichnung englisch; Datei, Drähte und Bezug der Befunde wie auf Deutsch', () => {
  const kinds = new Set<string>();
  for (const f of [...zufall(900), ...['aufbau-555', 'aufbau-aktoren', 'aufbau-datenlogger', 'aufbau-beispiel', 'aufbau-lcd', 'aufbau-matrix'].map(sketch)]) {
    const a = loadAufbauText('k', 'f', f), b = en(() => loadAufbauText('k', 'f', f));
    assert.deepEqual(b.errors, []);
    b.checks.forEach((c) => kinds.add(c.text.replace(/X\d/g, 'X')));
    const svg = b.render!.board + b.render!.parts.map((p) => p.svg).join('');
    const all = [...texts(b.checks.map((c) => [c.text, c.fix])), ...texts(b.info), ...b.render!.parts.map((p) => p.label), ...[...svg.matchAll(/<(?:text|title)[^>]*>([^<]*)</g)].map((m) => m[1])];
    assert.deepEqual(all.filter((t) => DE.test(t)), []);
    const ref = (c: Problem): unknown[] => [c.level, c.part, c.pin];
    assert.deepEqual(b.checks.map(ref), a.checks.map(ref));
    assert.deepEqual([b.config, b.title, b.render!.wires, b.render!.pins, b.render!.width], [a.config, a.title, a.render!.wires, a.render!.pins, a.render!.width]);
    assert.equal(en(() => file(b.config!)), file(a.config!));
  }
  assert.ok(kinds.size > 80, String(kinds.size));
});

test('Datei mit Fehlern: Meldungen englisch, ohne Titel: nur die Anzeige ist übersetzt', () => {
  const f = '{"bauteile":[{"id":"1"},{"id":"platine","typ":"led"},{"id":"A","typ":"led"},{"id":"A","typ":"led"},{"id":"B","typ":"q"},{"id":"BB","typ":"steckbrett"}],"draehte":[[1],["A","A:K"],["A:Z","Platine:QQ"],["Q:1","BB:z9"],["Platine:CN10-2","Platine:PA2"]]}';
  const de = loadAufbauText('k', 'f', f).errors, e = en(() => loadAufbauText('k', 'f', f).errors);
  assert.equal(e.length, de.length); assert.ok(e.length >= 9);
  assert.deepEqual(e.map((t) => t.replace(/“[^”]*”|\([^)]*→[^)]*\)|\[[^\]]*\]/g, '')).filter((t) => DE.test(t)), []);
  const leer = '{"bauteile":[],"draehte":[]}', x = en(() => loadAufbauText('k', 'f', leer));
  assert.deepEqual([x.title, x.config!.titel, loadAufbauText('k', 'f', leer).title], ['Untitled', 'Ohne Titel', 'Ohne Titel']);
});

test('Bibliothek: Name in beiden Sprachen (Suche), Pins im Sketch und neue Datei', () => {
  for (const [a, b] of library().map((l, i) => [l, en(library)[i]])) { assert.deepEqual([a.name, a.alt], [PART_NAMES[a.typ], b.name]); assert.equal(b.alt, a.name); assert.ok(!DE.test(b.name + b.group), b.name); }
  const c = parseAufbau(sketch('aufbau-beispiel')).config!, block = en(() => pinBlock(c, 'a.machinula'));
  assert.match(block, /^\/\/ -+ Pins \(by Machinula/); assert.deepEqual(block.replace(/“[^”]*”/, '').split('\n').filter((l) => DE.test(l)), []);
  const de = applyPinBlock('#include <Arduino.h>\nvoid loop() {}\n', pinBlock(c, 'a.machinula')), e = en(() => applyPinBlock(de, block));
  assert.equal(e.match(/const uint32_t PIN_LED1\b/g)!.length, 1, 'Block nach dem Umschalten ersetzt, nicht doppelt');
  assert.equal(applyPinBlock(e, pinBlock(c, 'a.machinula')), de);
  const n = JSON.parse(en(() => newAufbauText('Door opener')));
  assert.deepEqual([Object.keys(n), n.titel, n.bauteile[0].id, n.bauteile[0].typ, n.draehte[0][2]], [['machinula', 'titel', 'aufgabe', 'bauteile', 'draehte', 'texte'], 'Door opener', 'PR1', 'verteiler', 'schwarz']);
  assert.equal(JSON.parse(newAufbauText('Tür')).bauteile[0].id, 'V1');
  assert.deepEqual(loadAufbauText('k', 'f', JSON.stringify(n)).checks, []);
  assert.deepEqual(['My circuit', 'Door', '', 'Aufbau 1'].map((t) => en(() => aufbauFileBase(t))), ['my-circuit', 'circuit-door', 'circuit', 'aufbau-1']);
  assert.deepEqual(['My circuit', 'Tür', ''].map(aufbauFileBase), ['aufbau-my-circuit', 'aufbau-tuer', 'aufbau']);
});

test('Simulator: Kondensatorspannung, EEPROM und Uhr laufen beim Umschalten weiter wie ohne, Befunde folgen der Sprache', () => {
  const lauf = (um: boolean): { views: string[]; texts: string[]; last: AufbauView } => {
    const c = parseAufbau(sketch('aufbau-datenlogger')).config!;
    c.bauteile.find((p) => p.typ === 'ds3231')!.eig.startzeit = '2026-12-22T09:59:55';
    c.bauteile.push({ id: 'R9', typ: 'widerstand', x: 0, y: 0, drehung: 0, eig: { ohm: 10000 } }, { id: 'C9', typ: 'kondensator', x: 0, y: 0, drehung: 0, eig: { uf: 1000 } }, { id: 'R8', typ: 'widerstand', x: 0, y: 0, drehung: 0, eig: { ohm: 220 } }, { id: 'S9', typ: 'taster', x: 0, y: 0, drehung: 0, eig: {} });
    for (const [a, b] of [['Platine:3V3', 'R9:1'], ['R9:2', 'C9:1'], ['C9:2', 'Platine:GND'], ['C9:1', 'Platine:PB4'], ['S9:1', 'Platine:PB5'], ['S9:2', 'Platine:GND']]) c.draehte.push({ from: a, to: b, farbe: '', punkte: [] });
    const sim = new Simulator(), views: string[] = [], out: string[] = [];
    sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'aufbau', 'aufbau-datenlogger.elf'))));
    sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c, key: um ? 'a' : 'b' }); sim.setInputs({});
    // eigene Uhr: Sonst zählt mit, wie lange der Rechner zwischen Start und erstem Schritt braucht (unter Last 1 bis 2 ms)
    const uhr = Date.now; let now = uhr(), last!: AufbauView; Date.now = () => now;
    try {
      sim.start();
      for (let k = 0; k < 6; k++) {
        if (um) setLang(k % 2 ? 'en' : 'de');
        for (let t = 0; t < 1500; t += 10) { now += 10; sim.tick(now, 5000); }
        last = sim.snapshot().scene as AufbauView;
        out.push([...last.live, ...last.checks].map((p) => p.text).join('|'));
        views.push(JSON.stringify({ ...last, live: last.live.length, checks: last.checks.length }));
      }
    } finally { Date.now = uhr; setLang('de'); }
    return { views, texts: out, last };
  };
  const a = lauf(false), b = lauf(true);
  assert.deepEqual(b.views, a.views);
  const u = b.last.v[b.last.netOf['C9:1']]!; assert.ok(u > 1.6 && u < 2.3, `C9: ${u} V`);
  assert.ok(!/^(FF)*$/.test(b.last.chips.IC1.mem!)); assert.equal(b.last.chips.RTC1.time, '10:00:04');
  assert.match(b.texts[0], /S9 an PB5 schaltet gegen GND/); assert.match(b.texts[1], /S9 at PB5 switches to GND/); assert.equal(b.texts[0], a.texts[0]); assert.ok(!DE.test(b.texts[1]), b.texts[1]);
});
