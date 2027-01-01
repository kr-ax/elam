// „Eigener Aufbau“ ab 0.17.2: alle Bauteile im Rechenmodell, Steckbrett, Stromfluss, Prüfungen, Beschriftung,
// Pins in Sketch übernehmen, Editor-Dateiformat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAufbau, buildCircuit, solve, checkAufbau, ldrOhm, type McuPinState, type AufbauConfig, PART_TYPES, PART_PINS } from '../src/scenes/aufbau-model.ts';
import { renderAufbau, library } from '../src/aufbau-art.ts';
import { pinBlock, applyPinBlock, newAufbauText, aufbauFileText, loadAufbauText, PIN_BLOCK_START, PIN_BLOCK_END } from '../src/aufbau-info.ts';

const out = (level: boolean): McuPinState => ({ driven: true, level, pull: 'none' });
const inp = (pull: McuPinState['pull'] = 'none'): McuPinState => ({ driven: false, level: false, pull });
const cfg = (o: object): AufbauConfig => { const r = parseAufbau(JSON.stringify(o)); assert.deepEqual(r.errors, []); return r.config!; };
const near = (a: number | null | undefined, b: number, tol: number, what = ''): void => { assert.ok(a !== null && a !== undefined && Math.abs(a - b) <= tol, `${what}: ${a} statt ${b}`); };

test('LDR: Spannungsteiler mit 10 kΩ, hell → hohe Spannung, dunkel → niedrige', () => {
  near(ldrOhm(1), 1000, 1, 'hell'); near(ldrOhm(0), 1e6, 1, 'dunkel'); near(ldrOhm(0.5), Math.sqrt(1e9), 1, 'Mitte');
  const c = buildCircuit(cfg({ bauteile: [{ id: 'LDR1', typ: 'ldr' }, { id: 'R1', typ: 'widerstand', eig: { ohm: 10000 } }],
    'drähte': [['Platine:3V3', 'LDR1:1'], ['LDR1:2', 'Platine:A0'], ['Platine:A0', 'R1:1'], ['R1:2', 'Platine:GND']] }));
  const v = (l: number): number => solve(c, { mcu: new Map([['PA0', inp()]]), closed: new Map(), pos: new Map(), light: new Map([['LDR1', l]]) }).pinVoltage.get('PA0')!;
  near(v(1), 3.3 * 10000 / 11000, 1e-3, 'hell');
  near(v(0), 3.3 * 10000 / 1010000, 1e-3, 'dunkel');
  assert.ok(v(0.7) > v(0.3));
  assert.deepEqual(checkAufbau(c), []);
});

test('TMP36: 0,5 V + 10 mV/°C, nur mit Versorgung', () => {
  const o = { bauteile: [{ id: 'T1', typ: 'tmp36' }], 'drähte': [['Platine:3V3', 'T1:+'], ['T1:-', 'Platine:GND'], ['T1:U', 'Platine:A1']] };
  const c = buildCircuit(cfg(o));
  const v = (t: number): number | null => solve(c, { mcu: new Map([['PA1', inp()]]), closed: new Map(), pos: new Map(), temp: new Map([['T1', t]]) }).pinVoltage.get('PA1')!;
  near(v(25), 0.75, 2e-3, '25 °C'); near(v(-10), 0.4, 2e-3, '−10 °C'); near(v(100), 1.5, 2e-3, '100 °C');
  assert.deepEqual(checkAufbau(c), []);
  const c2 = buildCircuit(cfg({ ...o, 'drähte': [['T1:-', 'Platine:GND'], ['T1:U', 'Platine:A1']] }));
  assert.equal(solve(c2, { mcu: new Map([['PA1', inp()]]), closed: new Map(), pos: new Map() }).pinVoltage.get('PA1'), null);
  assert.ok(checkAufbau(c2).some((p) => /T1: \+ ist nicht mit 3V3\/5V/.test(p.text)));
});

test('Reedkontakt: wie Taster, Magnet schließt; Hinweis INPUT_PULLUP', () => {
  const c = buildCircuit(cfg({ bauteile: [{ id: 'REED1', typ: 'reed' }], 'drähte': [['Platine:D2', 'REED1:1'], ['REED1:2', 'Platine:GND']] }));
  const r = (m: boolean): boolean | null | undefined => solve(c, { mcu: new Map([['PA10', inp('up')]]), closed: new Map([['REED1', m]]), pos: new Map() }).external.get('PA10');
  assert.equal(r(false), true); assert.equal(r(true), false);
  assert.ok(checkAufbau(c).some((p) => /REED1 an PA10 .*INPUT_PULLUP/.test(p.text)));
});

test('Relais-Modul und Servo wollen 5 V; Summer belastet den Pin', () => {
  const c = buildCircuit(cfg({ bauteile: [{ id: 'K1', typ: 'relais' }, { id: 'M1', typ: 'servo' }, { id: 'BZ1', typ: 'summer' }],
    'drähte': [['Platine:D4', 'K1:S'], ['Platine:3V3', 'K1:+'], ['K1:-', 'Platine:GND'], ['Platine:5V', 'M1:V+'], ['M1:GND', 'Platine:GND'], ['Platine:D9', 'M1:PWM'],
      ['Platine:D8', 'BZ1:+'], ['BZ1:-', 'Platine:GND']] }));
  const t = checkAufbau(c).map((p) => p.text).join('\n');
  assert.match(t, /K1: das Relais-Modul braucht 5 V/);
  assert.doesNotMatch(t, /M1/);
  const r = solve(c, { mcu: new Map([['PA9', out(true)], ['PB10', out(true)], ['PC7', out(false)]]), closed: new Map(), pos: new Map() });
  near(r.pinCurrent.get('PA9')!, 3.3 / 2040, 1e-5, 'Summer an D8');
  near(r.pinCurrent.get('PB10')!, 3.3 / 1040, 1e-5, 'Relais-Eingang an D4');
});

test('7-Segment: gemeinsame Kathode und Anode, Warnung ohne Vorwiderstand je Segment', () => {
  const k = buildCircuit(cfg({ bauteile: [{ id: 'SEG1', typ: 'siebenseg' }, { id: 'R1', typ: 'widerstand' }],
    'drähte': [['Platine:D2', 'R1:1'], ['R1:2', 'SEG1:a'], ['Platine:D3', 'SEG1:b'], ['SEG1:COM2', 'Platine:GND']] }));
  const r = solve(k, { mcu: new Map([['PA10', out(true)], ['PB3', out(false)]]), closed: new Map(), pos: new Map() });
  assert.ok(r.led.get('SEG1:a')! > 0.004); assert.equal(r.led.get('SEG1:b'), 0);
  assert.ok(checkAufbau(k).some((p) => /SEG1 \(b\): LED ohne Vorwiderstand/.test(p.text)));
  const a = buildCircuit(cfg({ bauteile: [{ id: 'SEG1', typ: 'siebenseg', eig: { gemeinsam: 'anode' } }, { id: 'R1', typ: 'widerstand' }],
    'drähte': [['Platine:3V3', 'SEG1:COM'], ['SEG1:c', 'R1:1'], ['R1:2', 'Platine:D2']] }));
  const ra = (lv: boolean): number => solve(a, { mcu: new Map([['PA10', out(lv)]]), closed: new Map(), pos: new Map() }).led.get('SEG1:c')!;
  assert.ok(ra(false) > 0.004, 'LOW = an'); assert.equal(ra(true), 0);
  assert.deepEqual(checkAufbau(a), []);
});

test('LED-Balken: jede LED einzeln', () => {
  const c = buildCircuit(cfg({ bauteile: [{ id: 'BAR1', typ: 'ledbalken' }, { id: 'R1', typ: 'widerstand' }, { id: 'R2', typ: 'widerstand' }],
    'drähte': [['Platine:D2', 'R1:1'], ['R1:2', 'BAR1:A1'], ['Platine:D3', 'R2:1'], ['R2:2', 'BAR1:A10'], ['BAR1:K1', 'Platine:GND'], ['BAR1:K10', 'Platine:GND']] }));
  const r = solve(c, { mcu: new Map([['PA10', out(true)], ['PB3', out(false)]]), closed: new Map(), pos: new Map() });
  assert.ok(r.led.get('BAR1:1')! > 0.004); assert.equal(r.led.get('BAR1:10'), 0);
});

test('Steckbrett: Streifen a–e/f–j je Spalte, Schienen durchgehend, Mittelrille trennt', () => {
  const c = buildCircuit(cfg({ bauteile: [{ id: 'BB1', typ: 'steckbrett' }, { id: 'R1', typ: 'widerstand' }, { id: 'L1', typ: 'led' }],
    'drähte': [['Platine:D7', 'BB1:a5'], ['R1:1', 'BB1:e5', 'keine'], ['R1:2', 'BB1:e9', 'keine'], ['L1:A', 'BB1:d9', 'keine'], ['L1:K', 'BB1:d10', 'keine'],
      ['BB1:a10', 'BB1:u-3'], ['BB1:u-28', 'Platine:GND']] }));
  assert.equal(c.netOf.get('BB1:S5o'), c.netOf.get('R1:1'));
  assert.notEqual(c.netOf.get('BB1:S5o'), c.netOf.get('BB1:S5u'));
  assert.equal(c.netOf.get('L1:K'), c.fixedNet.gnd);
  const r = solve(c, { mcu: new Map([['PA15', out(true)]]), closed: new Map(), pos: new Map() });
  near(r.led.get('L1')!, (3.3 - 1.9) / (40 + 220 + 15), 1e-4, 'LED');
  assert.equal(parseAufbau(JSON.stringify({ bauteile: [{ id: 'BB1', typ: 'steckbrett' }], 'drähte': [['Platine:D7', 'BB1:k5']] })).errors.length, 1);
  assert.equal(parseAufbau(JSON.stringify({ bauteile: [{ id: 'BB1', typ: 'steckbrett' }], 'drähte': [['Platine:D7', 'BB1:a31']] })).errors.length, 1);
  // unsichtbare Drähte werden nicht gezeichnet, aber gerechnet
  const R = renderAufbau(c.config);
  assert.equal(R.wires.filter((w) => w.hidden).length, 4);
});

test('Stromfluss: Strom je Draht, Knotenregel, Vorzeichen in Drahtrichtung', () => {
  const c = buildCircuit(cfg({ bauteile: [{ id: 'R1', typ: 'widerstand', eig: { ohm: 330 } }, { id: 'L1', typ: 'led' }, { id: 'R2', typ: 'widerstand', eig: { ohm: 330 } }, { id: 'L2', typ: 'led', eig: { farbe: 'gruen' } }, { id: 'V1', typ: 'verteiler' }],
    'drähte': [['Platine:D7', 'R1:1'], ['R1:2', 'L1:A'], ['L1:K', 'V1:-'], ['Platine:D7', 'R2:1'], ['R2:2', 'L2:A'], ['V1:-', 'L2:K'], ['Platine:GND', 'V1:-']] }));
  const r = solve(c, { mcu: new Map([['PA15', out(true)]]), closed: new Map(), pos: new Map() });
  const w = r.wireCurrent.map((x) => x * 1000);
  const i1 = r.led.get('L1')! * 1000, i2 = r.led.get('L2')! * 1000;
  near(w[0], i1, 1e-6, 'D7→R1'); near(w[3], i2, 1e-6, 'D7→R2');
  near(w[2], i1, 1e-6, 'L1:K→V1'); near(w[5], -i2, 1e-6, 'V1→L2:K (gegen Drahtrichtung)');
  near(w[6], -(i1 + i2), 1e-6, 'GND→V1 (fließt in GND)');
  near(r.pinCurrent.get('PA15')! * 1000, i1 + i2, 1e-6, 'Pin');
});

test('Bausteine: Prüfung von Versorgung, offenen Eingängen und I2C-Pins', () => {
  const c = buildCircuit(cfg({ bauteile: [{ id: 'IC1', typ: 'hc595' }, { id: 'IC2', typ: 'pcf8574' }, { id: 'LCD1', typ: 'lcd1602' }],
    'drähte': [['Platine:D11', 'IC1:DS'], ['Platine:D13', 'IC1:SHCP'], ['Platine:3V3', 'IC1:VCC'], ['IC1:GND', 'Platine:GND'],
      ['Platine:D2', 'IC2:SDA'], ['Platine:D15', 'IC2:SCL'], ['Platine:3V3', 'IC2:VCC'], ['IC2:GND', 'Platine:GND'], ['IC2:A0', 'Platine:GND'], ['IC2:A1', 'Platine:GND'], ['IC2:A2', 'Platine:GND'],
      ['Platine:5V', 'LCD1:VCC'], ['LCD1:GND', 'Platine:GND'], ['Platine:D14', 'LCD1:SDA'], ['Platine:D15', 'LCD1:SCL']] }));
  const t = checkAufbau(c).map((p) => p.text).join('\n');
  assert.match(t, /IC1: Eingang STCP ist nicht angeschlossen/);
  assert.match(t, /IC1: Eingang OE ist nicht angeschlossen/);
  assert.match(t, /IC1: Eingang MR ist nicht angeschlossen/);
  assert.doesNotMatch(t, /IC1: Eingang DS/);
  assert.doesNotMatch(t, /IC2: SDA hängt an PA10/);            // PA10 kann SDA sein
  assert.doesNotMatch(t, /LCD1/);
  const c2 = buildCircuit(cfg({ bauteile: [{ id: 'LCD1', typ: 'lcd1602' }], 'drähte': [['Platine:3V3', 'LCD1:VCC'], ['LCD1:GND', 'Platine:GND'], ['Platine:D4', 'LCD1:SDA'], ['Platine:D15', 'LCD1:SCL']] }));
  const t2 = checkAufbau(c2).map((p) => p.text).join('\n');
  assert.match(t2, /LCD1: SDA hängt an PB10/);
  assert.match(t2, /LCD1: die Anzeige braucht 5 V/);
});

test('Beschriftung: Texte lesen, Grenzen, Zeichnen', () => {
  const r = parseAufbau(JSON.stringify({ bauteile: [], 'drähte': [], texte: [{ text: 'Ampel', x: 600, y: 80, groesse: 20, farbe: '#ffcc00' }, { text: '', x: 0, y: 0 }, { text: 'klein', x: 1, y: 2, groesse: 2 }] }));
  assert.equal(r.config!.texte.length >= 2, true);
  assert.equal(r.config!.texte[0].groesse, 20);
  const R = renderAufbau(r.config!);
  assert.equal(R.texts[0].text, 'Ampel');
  assert.equal(R.texts[0].color, '#ffcc00');
});

test('Bibliothek: jedes Bauteil hat Bild, Anschlüsse und Gruppe; Zeichnen aller Typen', () => {
  const lib = library();
  assert.equal(lib.length, PART_TYPES.length);
  for (const L of lib) {
    assert.ok(L.svg.length > 50, L.typ);
    if (L.typ !== 'steckbrett' && L.typ !== 'verteiler') assert.deepEqual(Object.keys(L.pins).sort(), [...PART_PINS[L.typ]].filter((p) => !(L.typ === 'siebenseg' && p === 'COM2') || L.pins[p]).sort(), L.typ);
  }
  const all = cfg({ bauteile: PART_TYPES.map((t, i) => ({ id: 'X' + i, typ: t, x: 700 + (i % 4) * 150, y: 60 + Math.floor(i / 4) * 150 })), 'drähte': [] });
  const R = renderAufbau(all);
  assert.equal(R.parts.length, PART_TYPES.length);
  for (const p of R.parts) assert.ok(p.box[2] > p.box[0] && p.box[3] > p.box[1], p.typ);
  assert.ok(!/NaN|undefined/.test(JSON.stringify(R)), 'keine NaN/undefined im Bild');
});

test('Pins in Sketch übernehmen: Block einfügen und ersetzen, Namen aus Bauteilen', () => {
  const config = cfg({ titel: 'Ampel', bauteile: [{ id: 'R1', typ: 'widerstand' }, { id: 'LED_ROT', typ: 'led' }, { id: 'S1', typ: 'taster' }, { id: 'P1', typ: 'poti' }],
    'drähte': [['Platine:D7', 'R1:1'], ['R1:2', 'LED_ROT:A'], ['LED_ROT:K', 'Platine:GND'], ['Platine:D2', 'S1:1'], ['S1:2', 'Platine:GND'], ['P1:1', 'Platine:GND'], ['P1:2', 'Platine:3V3'], ['P1:S', 'Platine:A0']] });
  const b = pinBlock(config, 'aufbau.machinula');
  assert.match(b, /const uint32_t PIN_LED_ROT = PA15;/);
  assert.match(b, /const uint32_t PIN_S1 = PA10;/);
  assert.match(b, /const uint32_t PIN_P1_S = PA0;/);
  const src = '#include <Arduino.h>\n\nvoid setup() {}\nvoid loop() {}\n';
  const s1 = applyPinBlock(src, b);
  assert.ok(s1.indexOf(PIN_BLOCK_START) > s1.indexOf('#include'));
  assert.ok(s1.indexOf(PIN_BLOCK_END) < s1.indexOf('void setup'));
  const s2 = applyPinBlock(s1, b.replace('PA15', 'PB0'));
  assert.equal(s2.split(PIN_BLOCK_START).length, 2, 'nur ein Block');
  assert.match(s2, /PB0/); assert.doesNotMatch(s2, /= PA15/);
  assert.ok(applyPinBlock('#include <A.h>\r\nvoid loop(){}\r\n', b).includes('\r\n' + PIN_BLOCK_START));
});

test('Editor-Dateiformat: neue Datei und Speichern ergeben wieder dieselbe Konfiguration', () => {
  const e = loadAufbauText('a.machinula', '/x/a.machinula', newAufbauText('Mein Aufbau'));
  assert.deepEqual(e.errors, []);
  assert.deepEqual(e.checks, []);
  const c = e.config!;
  c.texte.push({ text: 'Hallo', x: 10, y: 20, groesse: 16, farbe: '#ffffff' });
  const file = { titel: c.titel, aufgabe: c.aufgabe, bauteile: c.bauteile, 'drähte': c.draehte.map((w) => [w.from, w.to, w.farbe, w.punkte]), texte: c.texte };
  const text = aufbauFileText(file);
  const again = parseAufbau(text);
  assert.deepEqual(again.errors, []);
  assert.deepEqual(again.config, c);
  assert.equal(text.split('\n').filter((l) => l.startsWith('    ')).length, c.bauteile.length + c.draehte.length + 1);
});
