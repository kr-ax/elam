// I2C-Sensoren LM75 und BH1750 (seit 0.23.0): Register, Messzeiten, Alarmausgang OS, Adressen, Prüfung des Aufbaus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Lm75, Bh1750 } from '../src/scenes/i2c-sensors.ts';
import { parseAufbau, buildCircuit, checkAufbau } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';

type Dev = Lm75 | Bh1750;
const wr = (s: Dev, ...b: number[]): void => { s.dev.start?.(false); for (const x of b) assert.equal(s.dev.write(x), true); s.dev.stop?.(); };
const rd = (s: Dev, n: number): number[] => { s.dev.start?.(true); const o = Array.from({ length: n }, () => s.dev.read()); s.dev.stop?.(); return o; };
function lm() { const c = { t: 0 }; const s = new Lm75(0x48, () => c.t, () => {}); s.power(true); return { s, wait: (x: number) => { c.t += x; s.advance(); } }; }
function bh() { const c = { t: 0 }; const s = new Bh1750(() => c.t); s.power(true); return { s, wait: (x: number) => { c.t += x; } }; }
const roh = (s: Dev): number => { const [h, l] = rd(s, 2); return (h << 8) | l; };

test('LM75: Temperatur als 9 Bit im Zweierkomplement, Grundwerte der Register', () => {
  const { s, wait } = lm();
  assert.equal(roh(s), 0, 'vor der ersten Messung');
  for (const [t, x] of [[125, 0x7d00], [25, 0x1900], [0.5, 0x0080], [0, 0], [-0.5, 0xff80], [-25, 0xe700], [-55, 0xc900]]) { s.temp = t; wait(0.11); assert.equal(roh(s), x, `${t} °C`); }
  wr(s, 3); assert.equal(roh(s), 0x5000, 'TOS 80 °C');
  wr(s, 2); assert.equal(roh(s), 0x4b00, 'THYST 75 °C');
  wr(s, 1); assert.deepEqual(rd(s, 1), [0]);
  wr(s, 3, 0xff, 0x80); assert.equal(roh(s), 0xff80, 'TOS −0,5 °C');
});

test('LM75: zu häufiges Lesen hält die Messung an, Ruhezustand friert den Wert ein', () => {
  const { s, wait } = lm();
  wait(0.11); s.temp = 40;
  for (let i = 0; i < 20; i++) { wait(0.05); assert.equal(roh(s), 0x1400, 'alter Wert 20 °C'); }
  wait(0.11); assert.equal(roh(s), 0x2800);
  wr(s, 1, 1); s.temp = 10; wait(5); wr(s, 0); assert.equal(roh(s), 0x2800, 'Ruhezustand');
  wr(s, 1, 0); wait(0.11); wr(s, 0); assert.equal(roh(s), 0x0a00);
});

test('LM75: OS als Vergleicher mit Hysterese, Polarität und Fault Queue', () => {
  const { s, wait } = lm();
  const bei = (t: number): boolean => { s.temp = t; wait(1); return s.osLow; };
  assert.deepEqual([20, 80, 80.5, 76, 75, 74.5, 80].map(bei), [false, false, true, true, true, false, false]);
  wr(s, 1, 4); assert.equal(bei(20), true, 'aktiv HIGH: in Ruhe LOW'); assert.equal(bei(90), false);
  wr(s, 1, 0x18); bei(20); s.temp = 90; wait(0.55); assert.equal(s.osLow, false, '5 Messungen reichen nicht'); wait(0.1); assert.equal(s.osLow, true, '6 Messungen');
});

test('LM75: OS im Interrupt-Betrieb wird durch Lesen zurückgesetzt', () => {
  const { s, wait } = lm();
  wr(s, 1, 2); s.temp = 90; wait(0.2); assert.equal(s.osLow, true);
  roh(s); assert.equal(s.osLow, false); wait(1); assert.equal(s.osLow, false, 'bleibt aus, solange es warm ist');
  s.temp = 70; wait(0.2); assert.equal(s.osLow, true, 'Unterschreiten von THYST'); roh(s);
  wait(1); assert.equal(s.osLow, false); s.temp = 90; wait(0.2); assert.equal(s.osLow, true);
});

test('BH1750: Messzeit, Umrechnung, Auflösungen, Vollausschlag, MTreg', () => {
  const { s, wait } = bh();
  s.lux = 500; wait(1); assert.equal(roh(s), 0, 'ohne Befehl keine Messung');
  wr(s, 0x10); wait(0.11); assert.equal(roh(s), 0); wait(0.02); assert.equal(roh(s), 600);
  s.advance(); s.lux = 100; wait(0.05); assert.equal(roh(s), 600); wait(0.1); assert.equal(roh(s), 120, 'misst fortlaufend');
  for (let i = 0; i < 5; i++) { s.lux = 700; wr(s, 0x10); wait(0.05); assert.equal(roh(s), 120, 'Befehl startet neu'); }
  wr(s, 0x11); wait(0.13); assert.equal(roh(s), 1680, '0,5 lx');
  wr(s, 0x13); wait(0.017); assert.equal(roh(s), 840, '4 lx');
  wr(s, 0x10); s.lux = 54_612; wait(0.13); assert.equal(roh(s), 65_534);
  s.advance(); s.lux = 100_000; wait(0.13); assert.equal(roh(s), 65_535);
  wr(s, 0x40); wr(s, 0x7f); wr(s, 0x10); wait(0.06); assert.equal(roh(s), Math.round(120_000 * 31 / 69), 'MTreg 31');
});

test('BH1750: Einzelmessung, Löschen, nur ein Befehl je Übertragung', () => {
  const { s, wait } = bh();
  wr(s, 0x20); wait(0.13); assert.equal(roh(s), 360); s.lux = 10; wait(1); assert.equal(roh(s), 360, 'misst nur einmal');
  wr(s, 0x07); assert.equal(roh(s), 360, 'Löschen gilt im Ruhezustand nicht');
  wr(s, 0x01); wr(s, 0x07); assert.equal(roh(s), 0);
  wr(s, 0x01, 0x10); wait(1); assert.equal(roh(s), 0, 'zweites Byte zählt nicht');
});

const P = (id: string, typ: string, eig: object = {}) => ({ id, typ, x: 700, y: 400, eig });
const bus = (id: string, v = '3V3'): string[][] => [[`${id}:VCC`, 'Platine:' + v], [`${id}:GND`, 'Platine:GND'], [`${id}:SDA`, 'Platine:D14'], [`${id}:SCL`, 'Platine:D15']];
const cfg = (bauteile: object[], draehte: string[][]) => { const r = parseAufbau(JSON.stringify({ machinula: 2, titel: 't', bauteile, draehte })); assert.deepEqual(r.errors, []); return r.config!; };
const pruef = (b: object[], d: string[][]): string[] => checkAufbau(buildCircuit(cfg(b, d))).map((p) => p.text);

test('Prüfung: doppelte I2C-Adressen, Versorgung, offene Leitungen', () => {
  assert.deepEqual(pruef([P('TS1', 'lm75'), P('LS1', 'bh1750')], [...bus('TS1'), ...bus('LS1')]), []);
  assert.deepEqual(pruef([P('TS1', 'lm75'), P('TS2', 'lm75')], [...bus('TS1'), ...bus('TS2')]), ['TS1 und TS2 haben dieselbe I2C-Adresse 0x48.']);
  assert.deepEqual(pruef([P('TS1', 'lm75'), P('TS2', 'lm75', { adresse: '0x4F' })], [...bus('TS1'), ...bus('TS2')]), []);
  const zwei = [P('LS1', 'bh1750'), P('LS2', 'bh1750')];
  assert.deepEqual(pruef(zwei, [...bus('LS1'), ...bus('LS2'), ['LS1:ADDR', 'Platine:GND']]), ['LS1 und LS2 haben dieselbe I2C-Adresse 0x23.']);
  assert.deepEqual(pruef(zwei, [...bus('LS1'), ...bus('LS2'), ['LS2:ADDR', 'Platine:3V3']]), []);
  assert.deepEqual(pruef(zwei, [...bus('LS1'), ...bus('LS2'), ['LS2:ADDR', 'Platine:D4']]), [], 'Adresse vom Programm bestimmt');
  // PCF8574 mit A2 A1 A0 = 111 und LCD: beide 0x27; Pull-ups kommen vom LCD-Modul
  assert.deepEqual(pruef([P('LCD1', 'lcd1602'), P('IC1', 'pcf8574')], [...bus('LCD1', '5V'), ...bus('IC1'), ...['A0', 'A1', 'A2'].map((a) => ['IC1:' + a, 'Platine:3V3'])]), ['LCD1 und IC1 haben dieselbe I2C-Adresse 0x27.']);
  assert.equal(pruef([P('LS1', 'bh1750')], [['LS1:VCC', 'Platine:3V3'], ['LS1:GND', 'Platine:GND']]).length, 2, 'SDA und SCL offen');
  assert.deepEqual(pruef([P('TS1', 'lm75')], [['TS1:VCC', 'Platine:3V3'], ['TS1:GND', 'Platine:GND'], ['TS1:OS', 'Platine:D2']]), [], 'nur Thermostat');
  assert.match(pruef([P('TS1', 'lm75')], [...bus('TS1', '5V'), ['TS1:OS', 'Platine:D2']]).join(), /5 V an PA10/);
});

const FIX = join(import.meta.dirname, 'fixtures', 'partinfo');
function start(elf: string, b: object[], d: string[][]) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, elf + '.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: cfg(b, d) }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1;
  return { sim, run(ms: number) { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } }, v: () => sim.snapshot().scene as AufbauView,
    con: () => (sim.snapshot().console?.items ?? []).map((x: any) => String.fromCharCode(x[2])).join('') };
}

test('Aufbau: OS schaltet ohne Buszugriff, LED auf dem Modul, Adresse in der Ansicht', () => {
  const s = start('led', [P('TS1', 'lm75')], [['TS1:VCC', 'Platine:3V3'], ['TS1:GND', 'Platine:GND'], ['TS1:OS', 'Platine:D2']]);
  const os = (): number => { const v = s.v(); return v.v[v.netOf['TS1:OS']] ?? -1; };
  s.run(300); assert.ok(os() > 3, 'Ruhe HIGH: ' + os());
  assert.equal(s.sim.sceneParam('t0', 85), true); s.run(200);
  assert.ok(os() < 0.1, 'Alarm LOW: ' + os()); assert.equal(s.v().chips.TS1.out, 1); assert.equal(s.v().chips.TS1.addr, undefined, 'nicht am Bus');
  s.sim.sceneParam('t0', 76); s.run(200); assert.ok(os() < 0.1);
  s.sim.sceneParam('t0', 74.5); s.run(200); assert.ok(os() > 3);
  s.sim.sceneParam('t0', 500); assert.equal(s.v().temp.TS1, 125);
});

test('Aufbau: BH1750 mit ADDR an 3V3 antwortet unter 0x5C, nicht unter 0x23', () => {
  const s = start('bh1750', [P('LS1', 'bh1750', { lux: 250 })], [...bus('LS1'), ['LS1:ADDR', 'Platine:3V3']]);
  s.run(1500); assert.equal(s.v().chips.LS1.addr, 0x5c); assert.ok(!s.con().includes('250'), s.con());
});
