// Deutsch/Englisch (seit 0.25.0): Wörterbuch vollständig, nichts verwaist, keine deutschen Texte an T() vorbei.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EN, KERN, PARTS, WEB } from '../src/i18n/en/index.ts';
import { DEC, I18N_JS, LOC, M, T, TK, TM, setLang } from '../src/i18n.ts';
import { SCENARIOS, scenarioInfos } from '../src/scenarios.ts';
import { getWebviewHtml } from '../src/webview.ts';
import { machinulaFileHtml, summarizeMachinula } from '../src/machinulafile.ts';
import { LQFP48_PINS, pinNote } from '@m0plus/core';
import { RFID } from '../src/scenes/rfid.ts';
import { Simulator } from '../src/simulator.ts';
import { LOCKED } from '../src/scenes/nucleo-board.ts';
import { FILES, read, scan, type Found } from './i18n-scan.ts';

/** Noch nicht übersetzte Dateien und höchstens so viele offene Texte. Jede Stufe macht die Liste kürzer, in Stufe 7 ist sie leer. */
const OPEN: Record<string, number> = {};
/** in beiden Sprachen gleich */
const SAME = new Set(['Start', 'Pause', 'Reset', 'Simulation', 'Pins', 'Timer', 'MQTT', 'Details', 'Arduino IDE', 'Pinout', 'Pipeline', 'Stack', 'Hazards', 'Flash', 'Alexander Kramer{}', 'Blinkly', 'Segment a', 'Segment b', 'Segment c', 'Segment d', 'Segment e', 'Segment f', 'Segment g', 'Forwarding', 'Bubble', 'Variable', 'SRAM', 'Cursor', 'Pin', 'Flag', 'Interrupt', 'Info', 'Pull-down', 'Pull-up', 'Pull', 'Open-Drain', 'Push-Pull', 'Stall + Forwarding',
  // MQTT: Namen aus der Norm
  'Fixed Header', 'Remaining Length', 'Variable Header', 'Payload', 'Connect Flags', 'Keepalive', 'Session Present', 'Packet Identifier', 'Last Will', 'Topic', 'Clients', 'Client', 'Broker', 'App']);
/** Dateien, deren Texte erst beim Anzeigen durch T(variable) gehen: Hier genügt der Eintrag im Wörterbuch */
const DATA = ['aufbau-art.ts', 'aufbau-info.ts', 'aufbau-parts.ts', 'scenarios.ts', 'machinulaview.ts', 'partinfo.ts', 'scenes/aufbau-model.ts', 'scenes/conveyor.ts', 'scenes/crossing.ts', 'scenes/mqtt-broker.ts', 'scenes/rfid.ts', 'scenes/shiftreg.ts', 'scenes/weather.ts'];
/** keine Anzeigetexte */
const IGNORE: Record<string, string[]> = { 'extension.ts': ['Documents', 'Machinula'],   // Produktname, in beiden Sprachen gleich
  'scenarios.ts': ['Port A', 'Port B', ...['A0', 'A1', 'A2', 'A3', 'A4', 'D11', 'D12', 'D13'].map((p) => 'Arduino ' + p)],   // pinNote, in beiden Sprachen gleich
  'webview.ts': ['Machinula', 'Auf Deutsch umschalten', 'Switch to English', 'Deutsch', 'English', 'warn bold small', 'm bold small', 'm small pend'],   // Sprachknopf (immer in der anderen Sprache), CSS-Klassen
  '../../web/src/host.ts': ['Files'],   // Kennung im Browser
  'chipview.ts': ['die', 'Cortex-M0+ · LQFP48'],
  'crash.ts': ['System memory', 'Option bytes'],   // Namen aus dem Referenzhandbuch, in beiden Sprachen gleich
  'pageview.ts': ['Aborted', 'Failed to fetch', 'Timeout'],   // Meldungen, die der Browser den Skripten der Seite sonst selbst gibt
  'timerview.ts': ['resume() / pause()'],
  'aufbau-art.ts': ['{0} Pin {1}{2}'],
  'aufbau-info.ts': ['(nicht gespeichert)/{0}{1}.machinula', '// ---------- Pins (von Machinula aus der Aufbau-Datei) ----------', '// ---------- Pins (von ELAM aus der Aufbau-Datei) ----------'],   // Markierung im Sketch, in beiden Sprachen erkannt
  'aufbau-parts-ein.ts': ['Trig', 'Echo'],   // Anschlüsse
  'aufbauview.ts': ['nicht versorgt', 'nicht am I2C-Bus', 'keine', 'rotate(10 8 22)'],   // Kennungen, Drahtfarbe im Format
  'partinfo.ts': ['Trig', 'Echo', 'orange', '1 kHz', 'SDA = D14, SCL = D15', 'A2 = A1 = A0 = GND', 'ON = LOW', 'Bit 0 = IN1'],   // Anschlüsse und Kommentare, in beiden Sprachen gleich
  'scenes/aufbau-model.ts': ['Trig', 'Echo', 'Platine'],
  'scenes/aufbau.ts': ['Trig', 'Echo', 'Platine'],
  'scenes/esp-at.ts': ['AT version:4.1.1.0 (ESP32-C3, Simulation in Machinula)', 'Recv', 'Content-Type'] };   // Antwort des Moduls auf der UART

const WEB_SRC = ['aufbau.ts', 'dialog.ts', 'host.ts'].map((f) => '../../web/src/' + f);   // Web-Version, gleiches Wörterbuch
const scans = new Map([...FILES, ...WEB_SRC].map((f) => [f, scan(read(f))]));
const kern = (t: string): boolean => Object.hasOwn(KERN, t);
// Platzhalter zählen nicht: {10} in der Urheberzeile verschiebt sich mit jedem Baustein davor
const isOpen = (f: string, x: Found): boolean => !SAME.has(x.text) && !SAME.has(x.text.replace(/\{\d+\}/g, '{}')) && !kern(x.text) && !IGNORE[f]?.includes(x.text)
  && !((x.kind === 'html' || DATA.includes(f)) && Object.hasOwn(EN, x.text));

/** Namen der Bauteile und Signale (label, pinNote) */
const names = (o: unknown): string[] => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => ((k === 'label' || k === 'pinNote') && typeof v === 'string' ? [v] : names(v))) : []);
const partNames = new Set(SCENARIOS.flatMap((s) => names(s.parts)));
/** Tabellen, deren Texte erst über T(variable) laufen: Namen, Anschlüsse und Beschreibungen der Bauteile (samt Kommentaren der Codes), belegte Stifte */
const TABLES = new Set([...[...read('partinfo.ts').matchAll(/\/\/ (.+?)\s*$/gm)].map((m) => m[1]), ...['scenes/aufbau-model.ts', 'aufbau-info.ts', 'partinfo.ts'].flatMap((f) => [...read(f).matchAll(/'([^'\n]+)'/g)].map((m) => m[1])), ...Object.values(LOCKED)]);

test('jeder Schlüssel in T(), M() und TR() hat eine Übersetzung', () => {
  const missing = [...scans].flatMap(([f, s]) => [...s.keys].filter((k) => !Object.hasOwn(EN, k)).map((k) => `${f}: ${k}`));
  assert.deepEqual(missing, []);
});

test('Wörterbuch: nichts doppelt, Platzhalter und Auszeichnung gleich, nichts verwaist', () => {
  const seen = new Map<string, string>();
  for (const [part, d] of Object.entries(PARTS)) for (const k of Object.keys(d)) { assert.ok(!seen.has(k), `„${k}“ steht in ${seen.get(k)} und ${part}`); seen.set(k, part); }
  const marks = (s: string): string[] => (s.match(/\{\d\}|<\/?(?:b|i|code|sub|sup|span|small|br)\b/g) ?? []).sort();
  for (const [k, v] of [...Object.entries(EN), ...Object.entries(KERN)]) { assert.ok(v.trim(), k); assert.deepEqual(marks(v), marks(k), k); }
  const used = new Set([...partNames, ...SCENARIOS.map((s) => s.title), ...RFID.cards.map((c) => c.name), ...[...scans.values()].flatMap((s) => [...s.keys, ...s.statics, ...s.found.map((x) => x.text)])]);
  assert.deepEqual(Object.keys(EN).filter((k) => !used.has(k) && !TABLES.has(k) && !/^[\d,]+×$/.test(k)), []);
});

test('keine deutschen Texte an T() vorbei (offene Dateien werden je Stufe weniger)', () => {
  for (const [f, s] of scans) {
    const open = s.found.filter((x) => isOpen(f, x));
    const max = OPEN[f] ?? 0;
    assert.ok(open.length <= max, `${f}: ${open.length} offen, erlaubt ${max}\n` + (max ? '' : open.map((x) => `  ${x.line}: ${x.text}`).join('\n')));
    assert.ok(max === 0 || open.length > 0, `${f} ist fertig: aus OPEN streichen`);
  }
});

test('Webview bekommt alle Texte, die sie selbst übersetzt, und die Beschreibungen fertig in beiden Sprachen', () => {
  const need = [...scans].filter(([f]) => /^(webview|\w+view)\.ts$/.test(f)).flatMap(([f, x]) => [...x.keys].filter((k) => !Object.hasOwn(WEB, k)).map((k) => `${f}: ${k}`));
  assert.deepEqual(need, []);
  const de = Object.fromEntries(SCENARIOS.filter((x) => x.info).map((x) => [x.id, x.info])), en = scenarioInfos('en');
  assert.deepEqual(scenarioInfos('de'), de);
  const texts = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(texts) : []);
  for (const id of Object.keys(de)) {
    const a = texts(de[id]), b = texts(en[id]);
    assert.equal(b.length, a.length, id);
    assert.deepEqual(b.filter((t) => /[äöüßÄÖÜ„]|\d,\d|\b(und|oder|nicht|der|die|das|ist|mit|je)\b/.test(t)), [], id);
    const code = (t: string): string => t.replace(/\/\/.*$/gm, '');
    assert.equal(code(en[id].code?.text ?? ''), code(de[id]!.code?.text ?? ''), 'nur Kommentare');
  }
});

test('Szenen: gemerkte Meldungen folgen der Sprache', () => {
  const m = M('Nach dem Schritt angehalten (Spule A{0}, Spule B{1}). Weiter mit „Nächster Schritt“ oder ▶ Start.', '+', M(' aus'));
  assert.equal(TM(m), 'Nach dem Schritt angehalten (Spule A+, Spule B aus). Weiter mit „Nächster Schritt“ oder ▶ Start.');
  setLang('en');
  try { assert.equal(TM(m), 'Paused after the step (coil A+, coil B off). Continue with “Next step” or ▶ Start.'); } finally { setLang('de'); }
});

test('Kerntexte: alle Meldungen des ELF-Laders, der Fehler und der Pipeline-Hinweise werden erkannt', () => {
  const core = new URL('../../core/src/', import.meta.url);
  const src = readdirSync(core).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, core), 'utf8')).join('\n') + read('simulator.ts');
  const texts = [...src.matchAll(/(?:\bfail|invalidate|\bsuper)\(\s*(?:'([^']+)'|`([^`]+)`)/g)].map((m) => m[1] ?? m[2].replace('${kind}', 'unmapped').replace(/\$\{[^`]*?\}(?=[^)}]|$)/g, '1a'));
  assert.ok(texts.length > 20, String(texts.length));
  setLang('en');
  try { for (const t of texts) assert.notEqual(TK(t), t, `ohne Übersetzung: ${t}`); } finally { setLang('de'); }
});

test('Pipeline und Stack: Meldungen, Stufentexte und Deutung folgen der Sprache, Hervorhebung bleibt; Namen der Signale und Pin-Hinweise', () => {
  const de = /[äöüßÄÖÜ„]|\b(und|oder|nicht|der|die|das|ist|mit|von|nach|liest|schreibt|Zeiger|Ausnahme|Sprung|Befehl|Takt)\b/;
  const texts = (elf: string, lang: 'de' | 'en', mode: 'forward' | 'stall'): { all: string[]; cls: string[] } => {
    setLang(lang);
    const sim = new Simulator(), all = new Set<string>(), cls: string[] = [];
    sim.load(new Uint8Array(readFileSync(new URL(elf, import.meta.url)))); sim.setPipelineView(true); sim.setStackView(true); sim.setPipelineMode(mode); sim.setDebug(true);
    const look = (): void => {
      const s = sim.snapshot();
      s.pipeline!.events.forEach((e) => all.add(e)); cls.push(...s.pipeline!.eventCls);
      s.pipeline!.stages.forEach((x) => { if (x.slot) { all.add(x.slot.detail); if (x.slot.dp.result) all.add(x.slot.dp.result.label); } });
      s.stack!.words.forEach((w) => all.add(w.label)); s.stack!.calls.forEach((c) => all.add(c.text));
    };
    for (let i = 0; i < 1500; i++) { sim.pipelineStep(); look(); }
    let now = Date.now(); sim.start();
    for (let i = 0; i < 60; i++) { now += 16; sim.tick(now, 5); look(); }
    sim.pause(); for (let i = 0; i < 300; i++) { sim.pipelineStep(); look(); }
    return { all: [...all], cls };
  };
  try {
    for (const elf of ['../loesungen/ampel.elf', '../../core/test/fixtures/timer-ampel-tim3.elf']) for (const mode of ['forward', 'stall'] as const) {
      const a = texts(elf, 'de', mode), b = texts(elf, 'en', mode);
      assert.ok(a.all.length > 100 && a.cls.includes('warn') && a.cls.includes('bad'), String(a.all.length));
      assert.deepEqual(b.all.filter((x) => de.test(x)), []);
      assert.deepEqual(b.cls.slice(0, 500), a.cls.slice(0, 500));
    }
    for (const p of LQFP48_PINS) { const n = pinNote(p.name); if (n) assert.notEqual(TK(n, 'en'), n); }
  } finally { setLang('de'); }
  const same = /^(LED \(LD4\)|IN\d|Segment [a-g]|Port [AB]|Arduino [AD]\d+)$/;
  assert.deepEqual([...partNames].filter((n) => !same.test(n) && !Object.hasOwn(WEB, n)), []);
});

test('T, M/TM und Zahlen; TR in der Webview verhält sich gleich', () => {
  const run = new Function('key', 'args', 'l', `const DATA = ${JSON.stringify({ en: EN })}, LANG0 = l, document = { documentElement: {}, querySelectorAll: () => [] };${I18N_JS}; return TR(key, ...args);`) as (k: string, a: unknown[], l: string) => string;
  const cases: Array<[string, unknown[], string, string]> = [
    ['Haltepunkt bei {0}.', ['0x08'], 'Haltepunkt bei 0x08.', 'Breakpoint at 0x08.'],
    ['Alle|Dateien', [], 'Alle', 'All'],
    ['Lernsituation', [], 'Lernsituation', 'Scenario'],
    ['gibt es {0} nicht', ['$&{1}'], 'gibt es $&{1} nicht', 'gibt es $&{1} nicht'],
    ['toString', [], 'toString', 'toString'],
  ];
  try {
    for (const [k, a, de, en] of cases) {
      setLang('de'); assert.equal(T(k, ...a), de); assert.equal(run(k, a, 'de'), de); assert.equal(TM(M(k, ...a)), de);
      setLang('en'); assert.equal(T(k, ...a), en); assert.equal(run(k, a, 'en'), en);
    }
    assert.deepEqual([DEC, LOC], ['.', 'en-US']);
    assert.equal(TM(M('{0} (PC=0x{1})', 'Busfehler (unmapped) bei 0x20', 'ff')), 'Bus error (unmapped) at 0x20 (PC=0xff)');
  } finally { setLang('de'); }
  assert.deepEqual([DEC, LOC], [',', 'de-DE']);
});

test('Simulator: Meldung folgt der Sprache, der Lauf geht weiter', () => {
  const sim = new Simulator();
  assert.equal(sim.snapshot().message, 'Keine Firmware geladen.');
  sim.load(new Uint8Array(readFileSync(new URL('../loesungen/ampel.elf', import.meta.url))));
  sim.start(); sim.tick(Date.now() + 50, 50);
  const c = sim.snapshot().cycles;
  try {
    setLang('en');
    assert.deepEqual([sim.snapshot().message, sim.getState(), sim.snapshot().cycles], ['Running.', 'running', c]);
    sim.fail(M('ELF nicht lesbar: {0}', 'x')); assert.equal(sim.snapshot().message, 'The ELF cannot be read: x');
  } finally { setLang('de'); }
  assert.equal(sim.snapshot().message, 'ELF nicht lesbar: x');
});

test('alle Titel der Lernsituationen sind übersetzt; Seite und Karte tragen die Sprache', () => {
  assert.deepEqual(SCENARIOS.map((s) => s.title).filter((t) => /[äöüß]|\bmit\b|Ampel/.test(t) && !Object.hasOwn(EN, t)), []);
  assert.match(getWebviewHtml('n', 'c', '1', 'en'), /<html lang="en">[\s\S]*const LANG0 = 'en'/);
  assert.match(getWebviewHtml('n', 'c'), /<html lang="de">[\s\S]*const LANG0 = 'de'/);
  setLang('en');
  try {
    const h = machinulaFileHtml('n', 'c', summarizeMachinula('{"titel":"Türöffner","bauteile":[],"draehte":[]}', 'a.machinula'), 'frage');
    for (const t of ['lang="en"', 'Türöffner', 'Parts: none · Wires: 0', 'Open in Machinula window', 'Edit as text']) assert.ok(h.includes(t), t);
  } finally { setLang('de'); }
});
