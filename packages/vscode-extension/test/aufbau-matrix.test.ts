// 0.24.0: MAX7219 mit 8×8-Matrix und Pegelwandler 74HCT125 – Funktion nach Datenblatt, Prüfungen, Beispiel sketches/aufbau-matrix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau, buildCircuit, checkAufbau } from '../src/scenes/aufbau-model.ts';
import { Max7219 } from '../src/scenes/spi-chips.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';

type W = [string, string];
const cfg = (bauteile: object[], draehte: unknown[]) => { const r = parseAufbau(JSON.stringify({ bauteile, draehte })); assert.deepEqual(r.errors, []); return r.config!; };
const pruef = (b: object[], d: unknown[]): string[] => checkAufbau(buildCircuit(cfg(b, d))).map((p) => `${p.level}: ${p.text}`);
const P = (id: string, typ: string, eig = {}) => ({ id, typ, eig });

let t = 1000;
/** Bits im Modus 0 an eine Kette senden, danach LOAD */
function tele(kette: Max7219[], worte: number[], laden = true): void {
  const st = (clk: boolean, load: boolean, din: boolean): void => { t += 24; const d = [din, ...kette.map((m) => m.dout)]; kette.forEach((m, i) => m.step(true, clk, load, d[i], t)); };
  st(false, false, false);
  for (const w of worte) for (let i = 15; i >= 0; i--) { const d = ((w >> i) & 1) === 1; st(false, false, d); st(true, false, d); st(false, false, d); }
  if (laden) st(false, true, false);
}

test('MAX7219: Einschaltzustand, Register, Zeilenzahl, Test hat Vorrang', () => {
  const m = new Max7219(), aus = Array(8).fill(0);
  tele([m], [0x01a5]); tele([m], [0x0881]);
  assert.deepEqual(m.rows(), aus, 'nach dem Einschalten abgeschaltet');
  assert.equal(m.current(), 150e-6);
  tele([m], [0x0c01]); assert.deepEqual(m.rows(), [0xa5, 0, 0, 0, 0, 0, 0, 0], 'Scan-Limit 0: nur Zeile 0');
  tele([m], [0x0b07]); assert.deepEqual(m.rows(), [0xa5, 0, 0, 0, 0, 0, 0, 0x81]);
  tele([m], [0xf1ff]); assert.equal(m.rows()[0], 0xff, 'D15 … D12 sind egal');
  tele([m], [0x0000]); assert.equal(m.rows()[0], 0xff, 'No-Op');
  tele([m], [0x0f01]); tele([m], [0x0c00]); assert.deepEqual(m.rows(), Array(8).fill(0xff), 'Test hat Vorrang vor Shutdown');
  tele([m], [0x0f00]); assert.deepEqual(m.rows(), aus);
  tele([m], [0x0c01]); assert.equal(m.rows()[7], 0x81, 'Register bleiben im Shutdown erhalten');
});

test('MAX7219: Übernahme nur mit steigender Flanke an LOAD, letzte 16 Bit zählen, Taktperiode', () => {
  const m = new Max7219();
  tele([m], [0x0c01]); tele([m], [0x0155], false); assert.equal(m.rows()[0], 0);
  tele([m], [0x0133, 0x01aa]); assert.equal(m.rows()[0], 0xaa);
  assert.equal(m.per, 72);
  m.step(false, false, true, false, 0); m.step(true, false, true, false, 0); assert.equal(m.run, false, 'Versorgung weg: Einschaltzustand');
});

test('MAX7219: Verketten über DOUT, No-Op für das andere Modul', () => {
  const k = [new Max7219(), new Max7219()];
  tele(k, [0x0c01, 0x0c01]); tele(k, [0x0111, 0x0122]);
  assert.deepEqual(k.map((m) => m.rows()[0]), [0x22, 0x11], 'erstes Wort landet hinten');
  tele(k, [0x0000, 0x0144]); assert.deepEqual(k.map((m) => m.rows()[0]), [0x44, 0x11]);
});

test('MAX7219: Code B, Helligkeit und Strom', () => {
  const m = new Max7219();
  for (const w of [0x0c01, 0x0b07, 0x0901, 0x0188, 0x0208]) tele([m], [w]);
  assert.deepEqual(m.rows().slice(0, 2), [0xff, 0x08], 'Zeile 0 dekodiert (8 mit Punkt), Zeile 1 nicht');
  tele([m], [0x0900]); for (let i = 1; i <= 8; i++) tele([m], [(i << 8) | 0xff]);
  assert.equal(m.duty(), 1 / 32 / 8); tele([m], [0x0a0f]); assert.equal(m.duty(), 31 / 32 / 8);
  assert.ok(Math.abs(m.current() - 0.318) < 0.001, 'alle an: ' + m.current() + ' A (Datenblatt 330 mA)');
});

const MX = (id = 'MX1'): W[] => [[id + ':VCC', 'Platine:5V'], [id + ':GND', 'Platine:GND']];
const HCT: W[] = [['IC1:VCC', 'Platine:5V'], ['IC1:GND', 'Platine:GND'], ['IC1:1OE', 'Platine:GND'], ['IC1:2OE', 'Platine:GND'], ['IC1:3OE', 'Platine:GND'], ['IC1:4OE', 'Platine:5V'], ['IC1:4A', 'Platine:GND'],
  ['Platine:D11', 'IC1:1A'], ['Platine:D13', 'IC1:2A'], ['Platine:D9', 'IC1:3A']];
const GUT: W[] = [...MX(), ...HCT, ['IC1:1Y', 'MX1:DIN'], ['IC1:2Y', 'MX1:CLK'], ['IC1:3Y', 'MX1:CS']];
const DIREKT: W[] = [...MX(), ['Platine:D11', 'MX1:DIN'], ['Platine:D13', 'MX1:CLK'], ['Platine:D9', 'MX1:CS']];
const TEILE = [P('MX1', 'max7219'), P('IC1', 'hct125')];

test('Prüfungen: Pegel, Versorgung, offene Eingänge, 5 V am Controller', () => {
  assert.deepEqual(pruef(TEILE, GUT), []);
  assert.deepEqual(pruef([TEILE[0]], DIREKT), ['warnung: MX1: DIN, CS, CLK liegen an 3,3 V – HIGH gilt erst ab 3,5 V, die Matrix bleibt dunkel.']);
  assert.ok(pruef(TEILE, GUT.map(([a, b]) => (a === 'MX1:VCC' || a === 'IC1:VCC' ? [a, 'Platine:3V3'] : [a, b]))).filter((t) => t.includes('braucht 5 V an VCC')).length === 2);
  assert.deepEqual(pruef(TEILE, GUT.filter(([a]) => a !== 'IC1:4A' && a !== 'IC1:4OE')), ['warnung: IC1: Eingänge 4OE, 4A sind nicht angeschlossen.']);
  assert.deepEqual(pruef(TEILE, GUT.filter(([a]) => a !== 'IC1:3Y')), ['warnung: MX1: Eingang CS ist nicht angeschlossen.']);
  assert.ok(pruef(TEILE, [...GUT, ['MX1:DOUT', 'Platine:D12']]).some((t) => t.startsWith('warnung: MX1 legt 5 V an PA6')));
  assert.ok(pruef(TEILE, [...GUT, ['IC1:4Y', 'Platine:D2']]).some((t) => t.startsWith('warnung: IC1 legt 5 V an PA10')));
  assert.ok(pruef(TEILE, [...GUT, ['IC1:1Y', 'IC1:2Y']]).some((t) => t.startsWith('fehler: IC1: 1Y und 2Y')));
  // verkettet: Ausgang links, durchverbunden
  assert.deepEqual(pruef([...TEILE, P('MX2', 'max7219')], [...GUT, ['MX1:DOUT', 'MX2:DIN'], ['MX1:CLK2', 'MX2:CLK'], ['MX1:CS2', 'MX2:CS'], ['MX1:VCC2', 'MX2:VCC'], ['MX1:GND2', 'MX2:GND']]), []);
});

function lauf(elf: string, c: ReturnType<typeof cfg>) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', elf))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1;
  return { sim, run: (ms: number) => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 20000); } }, view: () => sim.snapshot().scene as AufbauView };
}
const SMILEY = [0x3c, 0x42, 0xa5, 0x81, 0xa5, 0x99, 0x42, 0x3c];

test('Beispielcode MAX7219: Bild über den 74HCT125, direkt an 3,3 V bleibt die Matrix dunkel', () => {
  const s = lauf('partinfo/max7219.elf', cfg(TEILE, GUT)); s.run(350);
  const v = s.view(), m = v.chips.MX1;
  assert.deepEqual(m.rows, SMILEY); assert.match(m.mode!, /^Helligkeit [23]$/); assert.deepEqual(v.live, []);
  assert.ok(v.partMa.MX1 > 8 && v.partMa.MX1 < 40, 'Strom ' + v.partMa.MX1);
  const h0 = m.hell!; s.run(1000); assert.ok(s.view().chips.MX1.hell! > h0);
  const d = lauf('partinfo/max7219.elf', cfg([TEILE[0]], DIREKT)); d.run(350);
  assert.deepEqual([d.view().chips.MX1.rows, d.view().chips.MX1.mode], [Array(8).fill(0), 'abgeschaltet']);
  const u = lauf('partinfo/max7219.elf', cfg(TEILE, GUT.map(([a, b]) => (a === 'MX1:VCC' ? [a, 'Platine:3V3'] : [a, b])))); u.run(100);
  assert.equal(u.view().chips.MX1.on, false);
});

test('Verkettet im Aufbau: Das zweite Modul bekommt jedes Telegramm eines später', () => {
  const s = lauf('partinfo/max7219.elf', cfg([...TEILE, P('MX2', 'max7219')], [...GUT, ['MX1:DOUT', 'MX2:DIN'], ['MX1:CLK2', 'MX2:CLK'], ['MX1:CS2', 'MX2:CS'], ['MX1:VCC2', 'MX2:VCC'], ['MX1:GND2', 'MX2:GND']])); s.run(450);
  const c = s.view().chips; assert.deepEqual([c.MX1.rows, c.MX2.rows], [SMILEY, SMILEY]);
  assert.equal(Number(c.MX1.mode!.split(' ')[1]) - Number(c.MX2.mode!.split(' ')[1]), 1);
});

test('Beispielcode 74HCT125: 1Y folgt 1A mit 5 V, OE schaltet ab', () => {
  const b = [P('IC1', 'hct125'), P('R1', 'widerstand', { ohm: 10000 })], d: W[] = [['IC1:VCC', 'Platine:5V'], ['IC1:GND', 'Platine:GND'], ['Platine:D7', 'IC1:1A'], ['IC1:1Y', 'R1:1'], ['R1:2', 'Platine:GND'], ...['2A', '3A', '4A'].map((q) => ['IC1:' + q, 'Platine:GND'] as W), ...['2OE', '3OE', '4OE'].map((q) => ['IC1:' + q, 'Platine:5V'] as W)];
  const u = (s: ReturnType<typeof lauf>, n: string): number => { const v = s.view(); return Math.round((v.v[v.netOf[n]] ?? -1) * 10) / 10; };
  const s = lauf('partinfo/hct125.elf', cfg(b, [...d, ['IC1:1OE', 'Platine:GND']])); s.run(250);
  assert.deepEqual([u(s, 'IC1:1A'), u(s, 'IC1:1Y')], [3.3, 5]); s.run(500); assert.deepEqual([u(s, 'IC1:1A'), u(s, 'IC1:1Y')], [0, 0]);
  const a = lauf('partinfo/hct125.elf', cfg(b, [...d, ['IC1:1OE', 'Platine:5V']])); a.run(250); assert.equal(u(a, 'IC1:1Y'), 0, 'hochohmig, R1 zieht nach GND');
});

test('Warnung: mehr als 500 mA aus dem 5-V-Anschluss', () => {
  // DIN fest an 5 V: jedes Telegramm ist 0xFFFF, also Register 0x0F mit D0 = 1 (Test, alle LEDs an)
  const b = [...TEILE, P('MX2', 'max7219')], d: W[] = [...GUT.filter(([a]) => a !== 'IC1:1Y'), ...MX('MX2'), ['MX1:DIN', 'Platine:5V'], ['MX2:DIN', 'Platine:5V'], ['IC1:2Y', 'MX2:CLK'], ['IC1:3Y', 'MX2:CS']];
  const s = lauf('partinfo/max7219.elf', cfg(b, d)); s.run(100);
  const v = s.view(); assert.equal(v.chips.MX2.mode, 'Testbetrieb');
  assert.deepEqual(v.live.map((x) => x.text), ['MX1, MX2: zusammen 636 mA aus dem 5-V-Anschluss – über USB sind höchstens 500 mA erlaubt.']);
});

test('Beispiel sketches/aufbau-matrix: vier Ansichten, Helligkeit, keine Befunde', () => {
  const c = parseAufbau(readFileSync(join(import.meta.dirname, '..', '..', '..', 'sketches', 'aufbau-matrix', 'aufbau.machinula'), 'utf8')).config!;
  assert.deepEqual(checkAufbau(buildCircuit(c)), []);
  const s = lauf('aufbau/aufbau-matrix.elf', c), idx = (id: string): number => c.bauteile.findIndex((p) => p.id === id);
  const dip = (n: number, on: boolean): void => { s.sim.sceneParam('d' + idx('SW1'), 2 * n + (on ? 1 : 0)); };
  const poti = (x: number): void => { s.sim.sceneParam('p' + idx('P1'), x); };
  const rows = (): number[] => s.view().chips.MX1.rows!;
  s.run(150); assert.deepEqual(rows(), [0, 0, 0xf8, 0xf8, 0xf8, 0xf8, 0, 0], 'Balken bei 60 %'); assert.equal(s.view().chips.MX1.mode, 'Helligkeit 0');
  poti(100); s.run(130); assert.equal(rows()[3], 0xff); poti(0); s.run(130); assert.equal(rows()[3], 0);
  dip(2, true); poti(50); s.run(130); assert.deepEqual(rows(), [0, 0, 0, 0x18, 0x18, 0, 0, 0], 'Punkt');
  dip(2, false); dip(1, true); poti(54.5); s.run(130); assert.deepEqual(rows(), [0, 0xe5, 0x85, 0xe7, 0x21, 0xe1, 0, 0], 'Zahl 54');
  dip(2, true); poti(0); s.run(2300); poti(100); s.run(300); { const r = rows(); assert.ok(r[0] === 1 || r[0] === 3, 'Verlauf: neue Werte rechts oben'); assert.equal(r[7], 0xff ^ r[0]); }
  dip(3, true); s.run(130); assert.equal(s.view().chips.MX1.mode, 'Helligkeit 7'); dip(4, true); s.run(130); assert.equal(s.view().chips.MX1.mode, 'Helligkeit 15');
  assert.deepEqual(s.view().live, []);
});
