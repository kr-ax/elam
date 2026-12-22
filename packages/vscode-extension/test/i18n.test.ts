// Deutsch/Englisch (seit 0.25.0): Wörterbuch vollständig, nichts verwaist, keine deutschen Texte an T() vorbei.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EN, KERN, PARTS } from '../src/i18n/en/index.ts';
import { DEC, I18N_JS, LOC, M, T, TK, TM, setLang } from '../src/i18n.ts';
import { SCENARIOS } from '../src/scenarios.ts';
import { getWebviewHtml } from '../src/webview.ts';
import { elamFileHtml, summarizeElam } from '../src/elamfile.ts';
import { Simulator } from '../src/simulator.ts';
import { FILES, read, scan, type Found } from './i18n-scan.ts';

/** Noch nicht übersetzte Dateien und höchstens so viele offene Texte. Jede Stufe macht die Liste kürzer, in Stufe 7 ist sie leer. */
const OPEN: Record<string, number> = {
  'adcview.ts': 32,
  'aufbau-art.ts': 11,
  'aufbau-info.ts': 86,
  'aufbau-parts-ein.ts': 2,
  'aufbau-parts.ts': 17,
  'aufbauview.ts': 167,
  'awningview.ts': 29,
  'bottlesview.ts': 28,
  'chipview.ts': 62,
  'consoleview.ts': 6,
  'conveyorview.ts': 17,
  'crossingview.ts': 42,
  'keypadview.ts': 13,
  'mqttview.ts': 100,
  'partinfo.ts': 769,
  'pcfview.ts': 37,
  'rfidview.ts': 27,
  'rpmview.ts': 29,
  'scenarios.ts': 453,
  'scenes/aufbau-model.ts': 165,
  'scenes/aufbau.ts': 36,
  'scenes/conveyor.ts': 32,
  'scenes/crossing.ts': 71,
  'scenes/mqtt-broker.ts': 2,
  'scenes/pcf8574.ts': 4,
  'scenes/rfid.ts': 3,
  'scenes/shiftreg.ts': 9,
  'scenes/stepper.ts': 2,
  'scenes/weather.ts': 12,
  'servomotorview.ts': 49,
  'servoview.ts': 7,
  'shiftregview.ts': 25,
  'stepperview.ts': 20,
  'timerview.ts': 121,
  'timingview.ts': 39,
  'weatherview.ts': 58,
  'webview.ts': 251,
};
/** in beiden Sprachen gleich */
const SAME = new Set(['Start', 'Pause', 'Reset', 'Simulation', 'Pins', 'Timer', 'MQTT', 'Details', 'Arduino IDE', 'Pinout', 'Pipeline', 'Stack', 'Hazards', 'Flash', 'Alexander Kramer{8}']);
/** Dateien, deren Texte erst beim Anzeigen durch T(variable) gehen: Hier genügt der Eintrag im Wörterbuch */
const DATA = ['scenarios.ts', 'elamview.ts'];
/** keine Anzeigetexte */
const IGNORE: Record<string, string[]> = { 'extension.ts': ['(nicht gespeichert)/{0}{1}.elam', 'Documents'] };

const scans = new Map(FILES.map((f) => [f, scan(read(f))]));
const kern = (t: string): boolean => Object.hasOwn(KERN, t);
const isOpen = (f: string, x: Found): boolean => !SAME.has(x.text) && !kern(x.text) && !IGNORE[f]?.includes(x.text)
  && !((x.kind === 'html' || DATA.includes(f)) && Object.hasOwn(EN, x.text));

test('jeder Schlüssel in T(), M() und TR() hat eine Übersetzung', () => {
  const missing = [...scans].flatMap(([f, s]) => [...s.keys].filter((k) => !Object.hasOwn(EN, k)).map((k) => `${f}: ${k}`));
  assert.deepEqual(missing, []);
});

test('Wörterbuch: nichts doppelt, Platzhalter und Auszeichnung gleich, nichts verwaist', () => {
  const seen = new Map<string, string>();
  for (const [part, d] of Object.entries(PARTS)) for (const k of Object.keys(d)) { assert.ok(!seen.has(k), `„${k}“ steht in ${seen.get(k)} und ${part}`); seen.set(k, part); }
  const marks = (s: string): string[] => (s.match(/\{\d\}|<\/?(?:b|i|code|sub|sup|span|small|br)\b/g) ?? []).sort();
  for (const [k, v] of [...Object.entries(EN), ...Object.entries(KERN)]) { assert.ok(v.trim(), k); assert.deepEqual(marks(v), marks(k), k); }
  const used = new Set([...SCENARIOS.map((s) => s.title), ...[...scans.values()].flatMap((s) => [...s.keys, ...s.statics, ...s.found.map((x) => x.text)])]);
  assert.deepEqual(Object.keys(EN).filter((k) => !used.has(k) && !/^[\d,]+×$/.test(k)), []);
});

test('keine deutschen Texte an T() vorbei (offene Dateien werden je Stufe weniger)', () => {
  for (const [f, s] of scans) {
    const open = s.found.filter((x) => isOpen(f, x));
    const max = OPEN[f] ?? 0;
    assert.ok(open.length <= max, `${f}: ${open.length} offen, erlaubt ${max}\n` + (max ? '' : open.map((x) => `  ${x.line}: ${x.text}`).join('\n')));
    assert.ok(max === 0 || open.length > 0, `${f} ist fertig: aus OPEN streichen`);
  }
});

test('Kerntexte: alle Meldungen des ELF-Laders, der Fehler und der Pipeline-Hinweise werden erkannt', () => {
  const core = new URL('../../core/src/', import.meta.url);
  const src = readdirSync(core).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, core), 'utf8')).join('\n') + read('simulator.ts');
  const texts = [...src.matchAll(/(?:\bfail|invalidate|\bsuper)\(\s*(?:'([^']+)'|`([^`]+)`)/g)].map((m) => m[1] ?? m[2].replace('${kind}', 'unmapped').replace(/\$\{[^`]*?\}(?=[^)}]|$)/g, '1a'));
  assert.ok(texts.length > 20, String(texts.length));
  setLang('en');
  try { for (const t of texts) assert.notEqual(TK(t), t, `ohne Übersetzung: ${t}`); } finally { setLang('de'); }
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
    const h = elamFileHtml('n', 'c', summarizeElam('{"titel":"Türöffner","bauteile":[],"draehte":[]}', 'a.elam'), 'frage');
    for (const t of ['lang="en"', 'Türöffner', 'Parts: none · Wires: 0', 'Open in ELAM window', 'Edit as text']) assert.ok(h.includes(t), t);
  } finally { setLang('de'); }
});
