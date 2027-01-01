// Seit 0.18.0: Die Beispielcodes der Bauteilbeschreibungen laufen in Machinula mit dem Bauteil.
// ELF-Dateien: tools/partinfo-build.ts (PlatformIO + STM32duino-Core 3.1.0) aus PART_DOCS gebaut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau, PART_TYPES, type PartType, HIDDEN_TYPES } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';
import { PART_DOCS, partInfoHtml } from '../src/partinfo.ts';

const FIX = join(import.meta.dirname, 'fixtures', 'partinfo');
function start(typ: string, aufbau: object) {
  const config = parseAufbau(JSON.stringify({ machinula: 1, titel: typ, aufgabe: '', ...aufbau })).config!;
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, typ + '.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: config }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  return {
    sim, config,
    run(ms: number) { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } },
    view(): AufbauView { return sim.snapshot().scene as AufbauView; },
    console(): string { const c = sim.snapshot().console; return c ? c.items.map((x: any) => String.fromCharCode(x[2])).join('') : ''; },
  };
}

test('zu jeder Beschreibung gibt es die gebaute ELF', () => {
  // ausgeblendete Typen (noch ohne Oberfläche, siehe HIDDEN_TYPES) bekommen ihre ELF mit der Oberfläche
  for (const typ of Object.keys(PART_DOCS).filter((t) => !(HIDDEN_TYPES as string[]).includes(t))) assert.ok(existsSync(join(FIX, typ + '.elf')), typ);
});

test('LED: blinkt im Halbsekundentakt', () => {
  const s = start('led', { bauteile: [{ id: 'R1', typ: 'widerstand', x: 600, y: 400, eig: { ohm: 220 } }, { id: 'LED1', typ: 'led', x: 700, y: 300 }],
    'drähte': [['Platine:CN10-18', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'Platine:GND']] });
  const seen: boolean[] = [];
  for (let i = 0; i < 8; i++) { s.run(250); seen.push((s.view().led.LED1 ?? 0) > 0); }
  assert.ok(seen.includes(true) && seen.includes(false), 'LED wechselt: ' + seen.join(','));
});

test('Taster: LED leuchtet, solange S1 gedrückt ist', () => {
  const s = start('taster', { bauteile: [{ id: 'S1', typ: 'taster', x: 700, y: 500 }, { id: 'R1', typ: 'widerstand', x: 600, y: 400, eig: { ohm: 220 } }, { id: 'LED1', typ: 'led', x: 700, y: 300 }],
    'drähte': [['Platine:CN10-28', 'S1:1'], ['S1:2', 'Platine:GND'], ['Platine:CN10-18', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'Platine:GND']] });
  s.run(300);
  assert.ok((s.view().led.LED1 ?? 0) < 0.001, "losgelassen aus: " + JSON.stringify(s.view().led) + " " + JSON.stringify(s.sim.snapshot().pins.filter((p) => p.name === "PB2" || p.name === "PB14")));
  s.sim.sceneParam('b0', 1); s.run(300);
  assert.ok((s.view().led.LED1 ?? 0) > 0, 'gedrückt an');
  const on = s.view().led.LED1 ?? 0;
  s.sim.sceneParam('b0', 0); s.run(300);
  const off = s.view().led.LED1 ?? 0;
  assert.ok(off < on / 10, 'wieder aus: ' + off + ' (an: ' + on + ')');
});

test('TMP36: Konsole zeigt die eingestellte Temperatur', () => {
  const s = start('tmp36', { bauteile: [{ id: 'T1', typ: 'tmp36', x: 700, y: 400, eig: { temperatur: 20 } }],
    'drähte': [['T1:+', 'Platine:3V3'], ['T1:-', 'Platine:GND'], ['T1:U', 'Platine:A0']] });
  s.run(1200);
  s.sim.sceneParam('t0', 25); s.run(1500);
  const vals = s.console().split('\n').filter((l) => l.startsWith('Temperatur: ')).map((l) => Number(l.slice(12)));
  assert.ok(vals.length >= 3, s.console());
  assert.ok(Math.abs(vals[0] - 20) < 1, 'zuerst etwa 20 °C: ' + vals.join(' '));
  assert.ok(Math.abs(vals[vals.length - 1] - 25) < 1, 'dann etwa 25 °C: ' + vals.join(' '));
});

test('Fenster: Abschnitte, Bild mit Anschlüssen, Code mit Knöpfen; ohne Text nur die Anschlüsse', () => {
  const h = partInfoHtml('led' as PartType, 'n', 'csp', '');
  for (const t of ['Anschlüsse', 'Daten', 'So funktioniert es', 'Anschließen', 'In Machinula bedienen', 'Beispiel (STM32duino)', 'Im Editor öffnen', 'Kopieren', 'pinMode(LED1, OUTPUT)']) assert.ok(h.includes(t), t);
  assert.ok(!/ style="/.test(h), 'kein Inline-style (CSP)');
  for (const typ of PART_TYPES) {
    const h2 = partInfoHtml(typ, 'n', 'csp', '');
    assert.ok(h2.includes('Beispiel (STM32duino)') && !h2.includes('noch keine ausführliche Beschreibung'), typ);
    for (const [pin] of PART_DOCS[typ].pins) assert.ok(pin.length > 0);
  }
});

// ---- seit 0.18.0: die übrigen 16 Bauteile ----
const R = (id: string, x = 600, y = 300) => ({ id, typ: 'widerstand', x, y, eig: { ohm: 220 } });
const P = (typ: string, id: string, eig: object = {}, x = 700, y = 300) => ({ id, typ, x, y, eig });
const sample = (s: ReturnType<typeof start>, n: number, ms: number, f: (v: AufbauView) => unknown): unknown[] => { const out: unknown[] = []; for (let i = 0; i < n; i++) { s.run(ms); out.push(f(s.view())); } return out; };
const lines = (s: ReturnType<typeof start>, head: string): string[] => s.console().split('\n').filter((l) => l.startsWith(head));

test('Widerstand: LED mit 220 Ω leuchtet dauerhaft mit etwa 6 mA', () => {
  const s = start('widerstand', { bauteile: [R('R1'), P('led', 'LED1')], 'drähte': [['Platine:D7', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'Platine:GND']] });
  s.run(400);
  assert.ok((s.view().led.LED1 ?? 0) > 0);
});

test('RGB-LED: Farben wechseln (rot, orange, blau)', () => {
  const s = start('rgb-led', { bauteile: [R('R1', 600, 200), R('R2', 600, 260), R('R3', 600, 320), P('rgb-led', 'RGB1')],
    'drähte': [['Platine:D3', 'R1:1'], ['R1:2', 'RGB1:R'], ['Platine:D5', 'R2:1'], ['R2:2', 'RGB1:G'], ['Platine:D6', 'R3:1'], ['R3:2', 'RGB1:B'], ['RGB1:K', 'Platine:GND']] });
  const v = sample(s, 6, 500, (x) => [x.led['RGB1:R'] ?? 0, x.led['RGB1:B'] ?? 0]) as number[][];
  assert.ok(v.some((c) => c[0] > 0 && c[1] === 0) && v.some((c) => c[1] > 0 && c[0] === 0), JSON.stringify(v));
});

test('Schiebeschalter: LED folgt der Stellung', () => {
  const s = start('schalter', { bauteile: [P('schalter', 'SW1'), R('R1'), P('led', 'LED1', {}, 800)],
    'drähte': [['Platine:D2', 'SW1:2'], ['SW1:1', 'Platine:GND'], ['Platine:D7', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'Platine:GND']] });
  s.run(300); const on = s.view().led.LED1 ?? 0;        // Mitte mit 1 (GND) verbunden
  s.sim.sceneParam('s0', 1); s.run(300); const off = s.view().led.LED1 ?? 0;   // umgeschoben: Mitte mit 3 (offen)
  assert.ok(on > 0 && off < on / 10, `aus ${off}, an ${on}`);
});

test('Poti: Konsole zeigt den eingestellten Wert', () => {
  const s = start('poti', { bauteile: [P('poti', 'P1', { ohm: 10000, start: 50 })], 'drähte': [['P1:1', 'Platine:GND'], ['P1:2', 'Platine:3V3'], ['P1:S', 'Platine:A0']] });
  s.run(800); s.sim.sceneParam('p0', 25); s.run(1200);
  const v = lines(s, 'Poti: ').map((l) => Number(/Poti: (\d+)/.exec(l)![1]));
  assert.ok(Math.abs(v[0] - 512) < 20 && Math.abs(v[v.length - 1] - 256) < 20, v.join(' '));
});

test('Verteiler: zwei LEDs an der Schiene − blinken abwechselnd', () => {
  const s = start('verteiler', { bauteile: [R('R1', 600, 200), R('R2', 600, 300), P('led', 'LED1', {}, 700, 150), P('led', 'LED2', {}, 800, 250), P('verteiler', 'V1', { laenge: 600 }, 44, 688)],
    'drähte': [['Platine:D7', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'V1:-'], ['Platine:D8', 'R2:1'], ['R2:2', 'LED2:A'], ['LED2:K', 'V1:-'], ['Platine:GND', 'V1:-']] });
  const v = sample(s, 6, 250, (x) => [(x.led.LED1 ?? 0) > 0, (x.led.LED2 ?? 0) > 0]) as boolean[][];
  assert.ok(v.some((c) => c[0] && !c[1]) && v.some((c) => !c[0] && c[1]), JSON.stringify(v));
});

test('Steckbrett: LED und Widerstand über Spalten verbunden', () => {
  const s = start('steckbrett', { bauteile: [P('steckbrett', 'BB1', {}, 400, 500), R('R1'), P('led', 'LED1', {}, 800)],
    'drähte': [['Platine:D7', 'BB1:a1'], ['R1:1', 'BB1:b1'], ['R1:2', 'BB1:a5'], ['LED1:A', 'BB1:b5'], ['LED1:K', 'BB1:a9'], ['BB1:b9', 'Platine:GND']] });
  const v = sample(s, 8, 250, (x) => (x.led.LED1 ?? 0) > 0) as boolean[];
  assert.ok(v.includes(true) && v.includes(false), v.join(','));
});

test('LDR: hell gibt einen größeren Wert als dunkel', () => {
  const s = start('ldr', { bauteile: [P('ldr', 'LDR1', { hell: 50 }), { id: 'R1', typ: 'widerstand', x: 600, y: 300, eig: { ohm: 10000 } }],
    'drähte': [['LDR1:1', 'Platine:3V3'], ['LDR1:2', 'Platine:A1'], ['Platine:A1', 'R1:1'], ['R1:2', 'Platine:GND']] });
  s.sim.sceneParam('l0', 0); s.run(1200); s.sim.sceneParam('l0', 100); s.run(1200);
  const v = lines(s, 'Helligkeit: ').map((l) => Number(l.slice(12)));
  assert.ok(v[v.length - 1] > v[1] + 200, v.join(' '));
});

test('Reedkontakt: LED an, solange der Magnet da ist', () => {
  const s = start('reed', { bauteile: [P('reed', 'REED1'), R('R1'), P('led', 'LED1', {}, 800)],
    'drähte': [['Platine:D2', 'REED1:1'], ['REED1:2', 'Platine:GND'], ['Platine:D7', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'Platine:GND']] });
  s.run(300); const off = s.view().led.LED1 ?? 0;
  s.sim.sceneParam('m0', 1); s.run(300); const on = s.view().led.LED1 ?? 0;
  assert.ok(on > 0 && off < on / 10, `aus ${off}, an ${on}`);
});

test('Summer: 1 kHz im Wechsel mit Stille', () => {
  const s = start('summer', { bauteile: [P('summer', 'BZ1')], 'drähte': [['Platine:D8', 'BZ1:+'], ['BZ1:-', 'Platine:GND']] });
  const v = sample(s, 8, 250, (x) => Math.round(x.buzz.BZ1 ?? 0)) as number[];
  assert.ok(v.some((f) => Math.abs(f - 1000) < 10) && v.includes(0), v.join(' '));
});

test('Servo: 0°, 90°, 180°', () => {
  const s = start('servo', { bauteile: [P('servo', 'M1')], 'drähte': [['M1:GND', 'Platine:GND'], ['M1:V+', 'Platine:5V'], ['M1:PWM', 'Platine:D9']] });
  const v = sample(s, 7, 500, (x) => Math.round((x.servo.M1 ?? -99) / 10) * 10) as number[];
  assert.ok(v.includes(0) && v.includes(90) && v.includes(180), v.join(' '));
});

test('Relais: zieht im Sekundentakt an', () => {
  const s = start('relais', { bauteile: [P('relais', 'K1')], 'drähte': [['K1:S', 'Platine:D4'], ['K1:+', 'Platine:5V'], ['K1:-', 'Platine:GND']] });
  const v = sample(s, 8, 500, (x) => !!x.relay.K1) as boolean[];
  assert.ok(v.includes(true) && v.includes(false), v.join(','));
});

test('7-Segment-Anzeige: zählt 0, 1, 2 …', () => {
  const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const pins = ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'];
  const s = start('siebenseg', { bauteile: [P('siebenseg', 'SEG1', { farbe: 'rot', gemeinsam: 'kathode' }), ...segs.map((x, i) => ({ id: 'R' + i, typ: 'widerstand', x: 500, y: 100 + i * 40, eig: { ohm: 330 } }))],
    'drähte': [...segs.flatMap((x, i) => [['Platine:' + pins[i], 'R' + i + ':1'], ['R' + i + ':2', 'SEG1:' + x]]), ['SEG1:COM', 'Platine:GND']] });
  const v = sample(s, 3, 1000, (x) => segs.map((g) => ((x.led['SEG1:' + g] ?? 0) > 0.1 ? 1 : 0)).join('')) as string[];
  assert.ok(v.includes('0110000') && v.includes('1101101'), v.join(' '));   // „1“ und „2“
});

test('LED-Balken: 0 … 5 LEDs leuchten nacheinander', () => {
  const pins = ['D2', 'D3', 'D4', 'D5', 'D6'];
  const s = start('ledbalken', { bauteile: [P('ledbalken', 'BAR1'), ...pins.map((x, i) => ({ id: 'R' + i, typ: 'widerstand', x: 500, y: 100 + i * 40, eig: { ohm: 220 } }))],
    'drähte': [...pins.flatMap((x, i) => [['Platine:' + x, 'R' + i + ':1'], ['R' + i + ':2', 'BAR1:A' + (i + 1)], ['BAR1:K' + (i + 1), 'Platine:GND']])] });
  const v = sample(s, 8, 300, (x) => [1, 2, 3, 4, 5].filter((i) => (x.led['BAR1:' + i] ?? 0) > 0).length) as number[];
  assert.ok(new Set(v).size >= 4 && Math.max(...v) === 5, v.join(' '));
});

test('74HC595: Ausgänge zählen hoch', () => {
  const s = start('hc595', { bauteile: [P('hc595', 'IC1')],
    'drähte': [['Platine:D11', 'IC1:DS'], ['Platine:D13', 'IC1:SHCP'], ['Platine:D10', 'IC1:STCP'], ['IC1:OE', 'Platine:GND'], ['IC1:MR', 'Platine:3V3'], ['IC1:VCC', 'Platine:3V3'], ['IC1:GND', 'Platine:GND']] });
  const v = sample(s, 5, 500, (x) => x.chips.IC1?.out ?? -1) as number[];
  assert.ok(v[v.length - 1] > v[0] && v[v.length - 1] >= 3, v.join(' '));
});

test('PCF8574: Adresse 0x20 antwortet, P0 wechselt', () => {
  const s = start('pcf8574', { bauteile: [P('pcf8574', 'IC1'), { id: 'R1', typ: 'widerstand', x: 500, y: 200, eig: { ohm: 4700 } }, { id: 'R2', typ: 'widerstand', x: 500, y: 260, eig: { ohm: 4700 } }],
    'drähte': [['Platine:D14', 'IC1:SDA'], ['Platine:D15', 'IC1:SCL'], ['IC1:SDA', 'R1:1'], ['R1:2', 'Platine:3V3'], ['IC1:SCL', 'R2:1'], ['R2:2', 'Platine:3V3'], ['IC1:A0', 'Platine:GND'], ['IC1:A1', 'Platine:GND'], ['IC1:A2', 'Platine:GND'], ['IC1:VCC', 'Platine:3V3'], ['IC1:GND', 'Platine:GND']] });
  const v = sample(s, 6, 250, (x) => x.chips.IC1) as Array<{ addr?: number; latch?: number }>;
  assert.equal(v[v.length - 1].addr, 0x20);
  const l = v.map((c) => (c.latch ?? 0) & 1);
  assert.ok(l.includes(0) && l.includes(1), JSON.stringify(v));
});

test('LCD 1602: „Hallo Machinula“ und Zähler', () => {
  const s = start('lcd1602', { bauteile: [P('lcd1602', 'LCD1', { adresse: '0x27' })],
    'drähte': [['LCD1:GND', 'Platine:GND'], ['LCD1:VCC', 'Platine:5V'], ['LCD1:SDA', 'Platine:D14'], ['LCD1:SCL', 'Platine:D15']] });
  s.run(2500);
  const c = s.view().chips.LCD1;
  assert.equal(c.lines![0].trim(), 'Hallo Machinula');
  assert.match(c.lines![1], /^Zaehler: \d/);
});

// ---- seit 0.22.0 ----
test('Kondensator: nach τ etwa 63 % von 1023', () => {
  const s = start('kondensator', { bauteile: [{ ...R('R1'), eig: { ohm: 10000 } }, P('kondensator', 'C1', { uf: 10 })],
    'drähte': [['Platine:D7', 'R1:1'], ['R1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:A0']] });
  s.run(4500);
  const v = lines(s, 'nach tau: ').map((l) => Number(l.slice(10)));
  assert.ok(v.length >= 2, s.console());
  assert.ok(v.every((x) => Math.abs(x - 647) < 12), v.join(' '));
});

test('TLC555: pulseIn misst die berechnete Frequenz', () => {
  const s = start('tlc555', { bauteile: [P('tlc555', 'IC1'), { ...R('R1'), eig: { ohm: 10000 } }, { ...R('R2'), eig: { ohm: 10000 } }, P('kondensator', 'C1', { uf: 1 })],
    'drähte': [['IC1:VDD', 'Platine:3V3'], ['IC1:RESET', 'Platine:3V3'], ['IC1:GND', 'Platine:GND'], ['Platine:3V3', 'R1:1'], ['R1:2', 'IC1:DISCH'], ['IC1:DISCH', 'R2:1'],
      ['R2:2', 'IC1:THRES'], ['IC1:TRIG', 'IC1:THRES'], ['IC1:THRES', 'C1:1'], ['C1:2', 'Platine:GND'], ['IC1:OUT', 'Platine:D6']] });
  s.run(800);
  const v = lines(s, 'f = ').slice(1, -1).map((l) => parseFloat(l.slice(4))), f = 1.44 / (30000 * 1e-6);
  assert.ok(v.length >= 3, s.console());
  assert.ok(v.every((x) => Math.abs(x - f) < 0.02 * f), `${v.join(' ')} statt ${f}`);
});

// ---- seit 0.22.0: Eingabe-Bauteile ----
const LEDW = [['Platine:D7', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', 'Platine:GND']];
const zahl = (s: ReturnType<typeof start>, head: string): number[] => lines(s, head).map((l) => Number(l.slice(head.length)));

test('DIP-Schalter: Konsole zeigt den Wert', () => {
  const s = start('dip8', { bauteile: [P('dip8', 'S1')], 'drähte': [2, 3, 4, 5, 6, 7, 8, 9].flatMap((d, i) => [['Platine:D' + d, 'S1:' + (i + 1)], ['S1:' + (16 - i), 'Platine:GND']]) });
  s.run(200); s.sim.sceneParam('d0', 3); s.run(200); s.sim.sceneParam('d0', 17); s.run(300);
  assert.deepEqual(zahl(s, 'Wert: '), [0, 1, 129]);
});

test('Endschalter (Öffner): LED an, wenn betätigt', () => {
  const s = start('endschalter', { bauteile: [P('endschalter', 'ES1'), R('R1'), P('led', 'LED1', {}, 800)], 'drähte': [['ES1:COM', 'Platine:GND'], ['ES1:NC', 'Platine:D2'], ...LEDW] });
  s.run(300); s.view(); s.run(100); const off = s.view().led.LED1 ?? 0;
  s.sim.sceneParam('s0', 1); s.run(300); const on = s.view().led.LED1 ?? 0;
  assert.ok(on > 0 && off < on / 10, `aus ${off}, an ${on}`);
});

test('Gabellichtschranke: zählt Unterbrechungen', () => {
  const s = start('gabel', { bauteile: [P('gabel', 'GL1')], 'drähte': [['GL1:VCC', 'Platine:3V3'], ['GL1:GND', 'Platine:GND'], ['GL1:DO', 'Platine:D2']] });
  s.run(200);
  for (let i = 0; i < 3; i++) { s.sim.sceneParam('m0', 1); s.run(100); s.sim.sceneParam('m0', 0); s.run(100); }
  assert.deepEqual(zahl(s, 'Anzahl: '), [1, 2, 3]);
});

test('Bewegungsmelder: LED an für die Haltezeit', () => {
  const s = start('pir', { bauteile: [P('pir', 'BM1', { halte: 1 }), R('R1'), P('led', 'LED1', {}, 800)], 'drähte': [['BM1:VCC', 'Platine:5V'], ['BM1:GND', 'Platine:GND'], ['BM1:OUT', 'Platine:D2'], ...LEDW] });
  s.run(300); s.sim.sceneParam('m0', 1);
  const v = sample(s, 7, 250, (x) => (x.led.LED1 ?? 0) > 0.05) as boolean[];
  assert.deepEqual([v[1], v[2], v[5], v[6]], [true, true, false, false], v.join(','));
});

test('Drehgeber: Stand folgt den Rasten, Knopf setzt auf 0', () => {
  const s = start('drehgeber', { bauteile: [P('drehgeber', 'DG1')], 'drähte': [['DG1:+', 'Platine:3V3'], ['DG1:GND', 'Platine:GND'], ['DG1:CLK', 'Platine:D2'], ['DG1:DT', 'Platine:D3'], ['DG1:SW', 'Platine:D4']] });
  s.run(200); for (let i = 0; i < 5; i++) s.sim.sceneParam('e0', 1);
  s.run(300); assert.equal(zahl(s, 'Stand: ').at(-1), 5);
  s.sim.sceneParam('e0', -7); s.run(300); assert.equal(zahl(s, 'Stand: ').at(-1), -2);
  s.sim.sceneParam('b0', 1); s.run(100); s.sim.sceneParam('b0', 0); s.run(100); assert.equal(zahl(s, 'Stand: ').at(-1), 0);
});

test('Ultraschall: Konsole zeigt den Abstand', () => {
  const s = start('ultraschall', { bauteile: [P('ultraschall', 'US1', { abstand: 20 })], 'drähte': [['US1:VCC', 'Platine:3V3'], ['US1:GND', 'Platine:GND'], ['US1:Trig', 'Platine:D5'], ['US1:Echo', 'Platine:D6']] });
  for (const cm of [20, 85, 2, 400]) {
    s.sim.sceneParam('p0', cm); s.run(700);
    const x = zahl(s, 'Abstand: ').at(-2)!;
    assert.ok(Math.abs(x - cm) < Math.max(0.5, cm * 0.02), `${cm} cm: ${x}`);
  }
});

test('Besonderheiten: eigener Abschnitt bei TLC555, allen Eingabe-Bauteilen und Aktoren', () => {
  for (const typ of ['tlc555', 'dip8', 'endschalter', 'gabel', 'pir', 'drehgeber', 'ultraschall', 'bc547', 'diode', 'motor', 'drv8833', 'schrittmotor', 'lm75', 'bh1750', 'ds3231', 'at24c02', 'hc165', 'mcp3008', 'spule', 'hct125', 'max7219'] as PartType[]) {
    const d = PART_DOCS[typ].besonderheiten; assert.ok(d && d.length, typ);
    assert.ok(partInfoHtml(typ, 'n', 'csp', '').includes('<h2>Besonderheiten</h2>'), typ);
  }
  assert.ok(!partInfoHtml('led' as PartType, 'n', 'csp', '').includes('Besonderheiten'));
});

// ---- seit 0.22.0: Aktoren ----
test('BC547: LED an 5 V blinkt', () => {
  const s = start('bc547', { bauteile: [P('bc547', 'T1'), { ...R('R1'), eig: { ohm: 1000 } }, { ...R('R2'), eig: { ohm: 150 } }, P('led', 'LED1', {}, 800)],
    draehte: [['Platine:D7', 'R1:1'], ['R1:2', 'T1:B'], ['T1:E', 'Platine:GND'], ['Platine:5V', 'R2:1'], ['R2:2', 'LED1:A'], ['LED1:K', 'T1:C']] });
  const v = sample(s, 8, 250, (x) => (x.led.LED1 ?? 0) > 0.1) as boolean[];
  assert.ok(v.includes(true) && v.includes(false), v.join());
});

test('1N4148: Konsole zeigt etwa 0,7 V', () => {
  const s = start('diode', { bauteile: [P('diode', 'D1'), R('R1')], draehte: [['Platine:D7', 'R1:1'], ['R1:2', 'D1:A'], ['D1:K', 'Platine:GND'], ['D1:A', 'Platine:A0']] });
  s.run(1300);
  const v = zahl(s, 'U_F = '); assert.ok(v.length >= 2 && v.every((x) => Math.abs(x - 0.72) < 0.02), s.console());
});

const MOT = { bauteile: [P('drv8833', 'IC1'), P('motor', 'M1', {}, 900)], draehte: [['IC1:VCC', 'Platine:5V'], ['IC1:GND', 'Platine:GND'], ['IC1:IN1', 'Platine:D5'], ['IC1:IN2', 'Platine:D9'], ['IC1:OUT1', 'M1:1'], ['IC1:OUT2', 'M1:2']] };
test('Kleinmotor: schnell, langsamer, aus', () => {
  const s = start('motor', MOT), v = sample(s, 9, 500, (x) => x.motor.M1.rpm) as number[];   // je 1,5 s
  assert.ok(v[2] > 5500 && v[5] < 0.9 * v[2] && v[5] > 1500 && v[8] < 100, v.join(' '));
});

test('DRV8833: rechts, halt, links', () => {
  const s = start('drv8833', MOT), v = sample(s, 16, 250, (x) => x.motor.M1.rpm) as number[];
  assert.ok(Math.max(...v) > 3500 && Math.min(...v) < -3500 && v.some((x) => x === 0), v.join(' '));
});

test('Schrittmotor: 90° hin und zurück', () => {
  const s = start('schrittmotor', { bauteile: [P('schrittmotor', 'SM1')], draehte: [['SM1:+', 'Platine:5V'], ['SM1:-', 'Platine:GND'], ...[2, 3, 4, 5].map((d, i) => ['Platine:D' + d, 'SM1:IN' + (i + 1)])] });
  const v = sample(s, 22, 250, (x) => x.step.SM1.deg) as number[];
  assert.ok(Math.abs(Math.max(...v) - 90) < 0.2, v.join(' ')); assert.ok(Math.abs(v.at(-1)! - 0) < 45, v.join(' '));
  assert.ok(!s.view().live.length, 'keine Schrittverluste');
});

test('LM75 und BH1750: Konsole zeigt die eingestellten Werte', () => {
  const bus = (id: string) => [[id + ':VCC', 'Platine:3V3'], [id + ':GND', 'Platine:GND'], [id + ':SDA', 'Platine:D14'], [id + ':SCL', 'Platine:D15']];
  for (const [typ, name, a, b, text] of [['lm75', 't0', 22.5, -10.5, ['Temperatur in 0,1 Grad: 225', 'Temperatur in 0,1 Grad: -105']], ['bh1750', 'l0', 350, 100000, ['Helligkeit in lx: 350', 'Helligkeit in lx: 54612']]] as const) {
    const s = start(typ, { bauteile: [P(typ, 'X1', { temperatur: a, lux: a })], 'drähte': bus('X1') });
    s.run(1800); s.sim.sceneParam(name, b); s.run(1500);
    const z = s.console().split('\n').map((l) => l.trim()).filter((l) => /\d$/.test(l));
    assert.equal(z[0], text[0], z.join('|')); assert.equal(z[z.length - 1], text[1], z.join('|'));
  }
});

test('DS3231: Konsole zeigt die Uhrzeit; 24C02: Zähler überdauert Reset', () => {
  const bus = (id: string) => [[id + ':VCC', 'Platine:3V3'], [id + ':GND', 'Platine:GND'], [id + ':SDA', 'Platine:D14'], [id + ':SCL', 'Platine:D15']];
  const u = start('ds3231', { bauteile: [P('ds3231', 'X1', { startzeit: '2026-12-22T08:59:58' })], 'drähte': [...bus('X1')] });
  u.run(4500);
  assert.deepEqual(u.console().trim().split(/\r?\n/).slice(0, 4), ['08:59:58', '08:59:59', '09:00:00', '09:00:01']);
  const e = start('at24c02', { bauteile: [P('at24c02', 'X1'), { ...R('R1'), eig: { ohm: 4700 } }, { ...R('R2'), eig: { ohm: 4700 } }],
    'drähte': [...bus('X1'), ...['A0', 'A1', 'A2', 'WP'].map((q) => ['X1:' + q, 'Platine:GND']), ['R1:1', 'X1:SDA'], ['R1:2', 'Platine:3V3'], ['R2:1', 'X1:SCL'], ['R2:2', 'Platine:3V3']] });
  for (let i = 0; i < 3; i++) { e.run(900); assert.equal(e.console().trim(), 'Resets seit dem ersten Start: ' + i); e.sim.reset(); e.sim.start(); }
});

// ---- 0.24.0: SPI-Bausteine und Spule
test('74HC165: Beispielcode liest den DIP-Schalter mit shiftIn, D7 fehlt nicht', () => {
  const s = start('hc165', { bauteile: [P('hc165', 'IC1'), { ...P('dip8', 'S1'), eig: { stellung: 0x4d } }, ...Array.from({ length: 8 }, (_, i) => ({ ...R('R' + (i + 1)), eig: { ohm: 10000 } }))],
    'drähte': [['IC1:VCC', 'Platine:3V3'], ['IC1:GND', 'Platine:GND'], ['IC1:CE', 'Platine:GND'], ['IC1:DS', 'Platine:GND'], ['IC1:PL', 'Platine:D6'], ['IC1:CP', 'Platine:D5'], ['IC1:Q7', 'Platine:D4'],
      ...Array.from({ length: 8 }, (_, i) => [['IC1:D' + i, 'S1:' + (i + 1)], [`S1:${16 - i}`, 'Platine:GND'], [`R${i + 1}:1`, 'IC1:D' + i], [`R${i + 1}:2`, 'Platine:3V3']]).flat()] });
  s.run(700);
  assert.equal(s.console().trim().split('\n')[0].trim(), '10110010', s.console());
  assert.equal(s.view().chips.IC1.inp, 0xb2);
  s.sim.sceneParam('d1', 2 * 8 + 1); s.run(1000);   // Schalter 8 (D7) schließen
  assert.equal(s.console().trim().split('\n').at(-1)!.trim(), '00110010');
});

test('MCP3008: Beispielcode misst das Poti über SPI, keine Warnung bei 1 MHz', () => {
  const s = start('mcp3008', { bauteile: [P('mcp3008', 'IC1'), { ...P('poti', 'P1'), eig: { ohm: 10000, start: 25 } }],
    'drähte': [['IC1:VDD', 'Platine:3V3'], ['IC1:VREF', 'Platine:3V3'], ['IC1:AGND', 'Platine:GND'], ['IC1:DGND', 'Platine:GND'], ['IC1:CLK', 'Platine:D13'], ['IC1:DOUT', 'Platine:D12'], ['IC1:DIN', 'Platine:D11'], ['IC1:CS', 'Platine:D10'],
      ['P1:1', 'Platine:GND'], ['P1:2', 'Platine:3V3'], ['P1:S', 'IC1:CH0']] });
  s.run(700);
  assert.match(s.console(), /^CH0 = 256  U = 825 mV/);
  s.sim.sceneParam('p1', 100); s.run(600);
  assert.match(s.console().trim().split('\n').at(-1)!, /CH0 = 1023  U = 3296 mV/);
  const v = s.view(); assert.equal(v.chips.IC1.ad, 'CH0 1023'); assert.deepEqual(v.live, []);
});

test('Spule: Beispielcode zeichnet die Schwingung des Reihenschwingkreises auf', () => {
  const s = start('spule', { bauteile: [R('R1'), R('R2'), R('R3'), { ...P('spule', 'L1'), eig: { mh: 100 } }, { ...P('kondensator', 'C1'), eig: { uf: 0.1 } }],
    'drähte': [['Platine:D7', 'R1:1'], ['R1:2', 'L1:1'], ['Platine:3V3', 'R2:1'], ['R2:2', 'L1:1'], ['L1:1', 'R3:1'], ['R3:2', 'Platine:GND'], ['L1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:A0']] });
  s.run(1250);
  const w = [...s.console().matchAll(/^(\d+) us: (\d+)/gm)].map((m) => [Number(m[1]), Number(m[2])]).slice(0, 101);
  assert.equal(w.length, 101, s.console());
  const u = w.map((x) => x[1]), max = Math.max(...u), end = u.at(-1)!;
  assert.ok(max > end * 1.15 && max < 1000 && Math.min(...u) > 300, `max ${max}, Ende ${end}, min ${Math.min(...u)}`);
  const i = u.indexOf(max), j = u.indexOf(Math.min(...u.slice(i, i + 30)), i);
  assert.ok(Math.abs(w[j][0] - w[i][0] - 320) <= 25, `halbe Periode ${w[j][0] - w[i][0]} µs statt 320 µs`);
  assert.ok(u.every((x, k) => k === 0 || Math.abs(x - u[k - 1]) < 30), 'Kurve ohne Sprünge: ' + u.join(' '));
  assert.deepEqual(s.view().live, []);
});
