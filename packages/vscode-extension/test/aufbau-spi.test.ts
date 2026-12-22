// 0.24.0: SPI-Bausteine 74HC165 und MCP3008 – Funktion nach Datenblatt, Prüfungen, MISO im Versuchsaufbau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau, buildCircuit, checkAufbau } from '../src/scenes/aufbau-model.ts';
import { Hc165, Mcp3008 } from '../src/scenes/spi-chips.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';

const cfg = (bauteile: object[], draehte: unknown[]) => { const r = parseAufbau(JSON.stringify({ bauteile, draehte })); assert.deepEqual(r.errors, []); return r.config!; };
const pruef = (b: object[], d: unknown[]): string[] => checkAufbau(buildCircuit(cfg(b, d))).map((p) => `${p.level}: ${p.text}`);
const P = (id: string, typ: string, eig = {}) => ({ id, typ, eig });

test('74HC165: laden, schieben, DS, CE als Takt, ohne Versorgung nichts', () => {
  const s = new Hc165(), bits: number[] = [];
  s.step(true, false, false, false, 0xb2);
  assert.equal(s.q7, true, 'D7 liegt gleich nach dem Laden an Q7');
  for (let i = 0; i < 8; i++) { bits.push(s.q7 ? 1 : 0); s.step(true, true, true, i === 0, 0); s.step(true, true, false, false, 0); }
  assert.equal(parseInt(bits.join(''), 2), 0xb2);
  assert.equal(s.reg, 0x80, 'DS ist nach 8 Takten bei Q7');
  s.step(true, false, false, false, 1); s.step(true, false, true, false, 1); assert.equal(s.reg, 1, 'PL LOW: Takt wirkungslos');
  s.step(true, true, true, false, 1); assert.equal(s.reg, 1, 'Takt war schon HIGH');
  s.step(false, false, true, false, 0xff); assert.equal(s.reg, 1, 'nicht versorgt');
});

/** ein Telegramm im Modus 0; liefert je Takt den Pegel an DOUT bei der steigenden Flanke (null = hochohmig) */
function tele(s: Mcp3008, bytes: number[], u: number[], ref = 3.3, per = 48): Array<boolean | null> {
  const o: Array<boolean | null> = []; let t = 1000;
  const st = (cs: boolean, clk: boolean, din: boolean): void => { s.step(true, cs, clk, din, (k) => u[k] ?? 0, () => ref, t); };
  st(true, false, false); st(false, false, false);
  for (const b of bytes) for (let i = 7; i >= 0; i--) { const d = ((b >> i) & 1) === 1; st(false, false, d); t += per / 2; o.push(s.dout); st(false, true, d); t += per / 2; st(false, false, d); }
  st(true, false, false);
  return o;
}
const wert = (o: Array<boolean | null>, a: number, n: number): number => o.slice(a, a + n).reduce((x, b) => x * 2 + (b ? 1 : 0), 0);

test('MCP3008: Telegramm aus 3 Bytes, Nullbit, hochohmig, Umrechnung', () => {
  const s = new Mcp3008();
  for (const [u, x] of [[0, 0], [1.65, 512], [3.29, 1020], [3.3, 1023], [4, 1023], [-0.1, 0]]) assert.equal(wert(tele(s, [1, 0x80, 0], [u]), 14, 10), x, u + ' V');
  const o = tele(s, [1, 0x80 | (5 << 4), 0], [0, 0, 0, 0, 0, 0.825]);
  assert.deepEqual(o.slice(0, 13), Array(13).fill(null), 'bis zum Nullbit hochohmig');
  assert.equal(o[13], false, 'Nullbit'); assert.equal(wert(o, 14, 10), 256, 'CH5');
  assert.equal(s.dout, null, 'CS HIGH: hochohmig');
  assert.equal(s.text(0), 'CH0 0 · CH5 256'); assert.equal(s.per, 48);
});

test('MCP3008: Differenz, weitere Takte (LSB zuerst, dann Nullen), Abbruch mit CS', () => {
  const s = new Mcp3008();
  assert.equal(wert(tele(s, [1, 0x00, 0], [2, 1]), 14, 10), 310, 'CH0 − CH1');
  assert.equal(wert(tele(s, [1, 0x10, 0], [2, 1]), 14, 10), 0, 'CH1 − CH0 negativ');
  const o = tele(s, [1, 0x80, 0, 0, 0], [1]), x = wert(o, 14, 10);
  assert.equal(x, 310);
  assert.equal(o.slice(24, 33).reduce((a, b, i) => a + (b ? 2 ** (i + 1) : 0), 0), x & ~1, 'B1 … B9');
  assert.deepEqual(o.slice(33), Array(7).fill(false));
  tele(s, [1], [3]); assert.equal(wert(tele(s, [1, 0x80, 0], [3.3 / 4]), 14, 10), 256, 'nach Abbruch');
});

const V165 = (id: string) => [[id + ':VCC', 'Platine:3V3'], [id + ':GND', 'Platine:GND'], [id + ':CE', 'Platine:GND'], [id + ':PL', 'Platine:D6']];
const D = (id: string, wert: number) => Array.from({ length: 8 }, (_, i) => [`${id}:D${i}`, (wert >> i) & 1 ? 'Platine:3V3' : 'Platine:GND']);
const VMCP = (id: string, cs = 'D10') => [[id + ':VDD', 'Platine:3V3'], [id + ':VREF', 'Platine:3V3'], [id + ':AGND', 'Platine:GND'], [id + ':DGND', 'Platine:GND'], [id + ':CLK', 'Platine:D13'], [id + ':DOUT', 'Platine:D12'], [id + ':DIN', 'Platine:D11'], [id + ':CS', 'Platine:' + cs]];

test('Prüfungen: richtiger Aufbau ohne Befund, offene Eingänge, fehlende Pull-ups, Versorgung', () => {
  const ok = [...V165('IC1'), ['IC1:DS', 'Platine:GND'], ['IC1:CP', 'Platine:D5'], ['IC1:Q7', 'Platine:D4']];
  assert.deepEqual(pruef([P('IC1', 'hc165')], [...ok, ...D('IC1', 0xb2)]), []);
  assert.deepEqual(pruef([P('IC2', 'mcp3008')], VMCP('IC2')), []);
  assert.deepEqual(pruef([P('IC1', 'hc165')], [...ok, ...D('IC1', 0).slice(2)]), ['warnung: IC1: Eingänge D0, D1 sind nicht angeschlossen.']);
  const dip = [P('IC1', 'hc165'), P('S1', 'dip8')], dw = [...ok, ...Array.from({ length: 8 }, (_, i) => ['IC1:D' + i, 'S1:' + (i + 1)]), ...Array.from({ length: 8 }, (_, i) => [`S1:${16 - i}`, 'Platine:GND'])];
  assert.deepEqual(pruef(dip, dw), ['warnung: IC1: D0, D1, D2, D3, D4, D5, D6, D7 ohne Pull-Widerstand – bei offenem Kontakt ist der Pegel zufällig.']);
  const rs = Array.from({ length: 8 }, (_, i) => P('R' + (i + 1), 'widerstand', { ohm: 10000 }));
  assert.deepEqual(pruef([...dip, ...rs], [...dw, ...rs.flatMap((r, i) => [[r.id + ':1', 'IC1:D' + i], [r.id + ':2', 'Platine:3V3']])]), []);
  assert.deepEqual(pruef([P('IC2', 'mcp3008')], VMCP('IC2').filter((w) => !/VREF|AGND/.test(w[0]))), ['warnung: IC2: AGND ist nicht mit GND verbunden.', 'warnung: IC2: VREF ist nicht angeschlossen.']);
  assert.ok(pruef([P('IC2', 'mcp3008')], VMCP('IC2').map(([a, b]) => [a, b === 'Platine:3V3' ? 'Platine:5V' : b])).some((t) => t.includes('legt 5 V an PA6')));
});

test('Prüfungen: zwei Ausgänge an MISO, gleiche CS-Leitung; Verketten ist erlaubt', () => {
  const spi = [...V165('IC1'), ...D('IC1', 0), ['IC1:CP', 'Platine:D13'], ['IC1:Q7', 'Platine:D12']];
  const t = pruef([P('IC1', 'hc165'), P('IC2', 'mcp3008')], [...spi, ['IC1:DS', 'Platine:GND'], ...VMCP('IC2')]);
  assert.deepEqual(t, ['fehler: IC1: Q7 ist immer aktiv und liegt mit IC2 DOUT an einer Leitung – die Ausgänge stören sich.']);
  assert.deepEqual(pruef([P('IC1', 'hc165'), P('IC3', 'hc165')], [...spi, ...V165('IC3'), ...D('IC3', 0), ['IC3:CP', 'Platine:D13'], ['IC3:Q7', 'IC1:DS'], ['IC3:DS', 'Platine:GND']]), []);
  assert.deepEqual(pruef([P('IC2', 'mcp3008'), P('IC3', 'mcp3008')], [...VMCP('IC2'), ...VMCP('IC3')]), ['fehler: IC2 und IC3 haben dieselbe CS-Leitung – beide antworten gleichzeitig.']);
  assert.deepEqual(pruef([P('IC2', 'mcp3008'), P('IC3', 'mcp3008')], [...VMCP('IC2'), ...VMCP('IC3', 'D9')]), []);
});

test('MISO im Versuchsaufbau: jedes Byte stimmt, auch wenn ein Interrupt in die Übertragung fällt', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'aufbau', 'miso-probe.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: cfg([P('IC1', 'hc165')], [...V165('IC1'), ...D('IC1', 0xb2), ['IC1:DS', 'Platine:GND'], ['IC1:CP', 'Platine:D13'], ['IC1:Q7', 'Platine:D12']]) }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1, s = '';
  for (let ms = 0; ms < 400 && !s.includes('ende'); ms += 10) { now += 10; sim.tick(now, 20000); s = (sim.snapshot().console?.items ?? []).map((x: any) => String.fromCharCode(x[2])).join(''); }
  const z = s.split('\n').filter((l) => l.includes('n=')).map((l) => l.trim().split(' '));
  assert.deepEqual(z.map((x) => [x[0], x[2]]), [['1000000', 'falsch=0'], ['4000000', 'falsch=0'], ['12000000', 'falsch=0']], s);
  assert.ok(z.every((x) => Number(x[1].slice(2)) > 300), s);
  assert.equal((sim.snapshot().scene as AufbauView).chips.IC1.inp, 0xb2);
});
