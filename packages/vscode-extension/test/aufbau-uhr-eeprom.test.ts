// Echtzeituhr DS3231 und EEPROMs 24C02 / AT24C32 (seit 0.23.0): Register, Kalender, Alarm, Rechteck, Seiten, Schreibzeit,
// Schreibschutz, Inhalt nach Reset und neuem Aufbau, Prüfung des Aufbaus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ds3231, Eeprom, AT24C02, AT24C32, startzeit, wallClock, type EepromKind } from '../src/scenes/i2c-chips.ts';
import { parseAufbau, buildCircuit, checkAufbau } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';
import type { I2cDevice } from '@m0plus/core';

const wr = (d: I2cDevice, ...b: number[]): void => { d.start?.(false); for (const x of b) assert.equal(d.write(x), true); d.stop?.(); };
const rd = (d: I2cDevice, n: number): number[] => { d.start?.(true); const o = Array.from({ length: n }, () => d.read()); d.stop?.(); return o; };
const reg = (d: I2cDevice, k: number, n = 1): number[] => { wr(d, k); return rd(d, n); };
function uhr(start?: unknown) { const c = { t: 0 }; const s = new Ds3231(start, () => c.t, () => {}); s.power(true); s.sqwUsed = true; s.advance(); return { s, d: s.dev, c, wait: (x: number) => { c.t += x; s.advance(); } }; }
function eep(k: EepromKind) { const c = { t: 0 }; const mem = new Uint8Array(k.size).fill(0xff); return { s: new Eeprom(0x50, k, mem, () => c.t), mem, c }; }

test('DS3231: Startzeit, Register in BCD, Wochentag, Umlauf der Registeradresse', () => {
  const { d, wait } = uhr('2026-12-22T09:58:57');
  assert.deepEqual(reg(d, 0, 7), [0x57, 0x58, 0x09, 2, 0x22, 0x12, 0x26]);
  wait(63.5); assert.deepEqual(reg(d, 0, 3), [0x00, 0x00, 0x10]);
  assert.deepEqual(reg(d, 0x0e, 2), [0x1c, 0x08], 'Grundwerte, OSF = 0');
  const r = reg(d, 0x12, 2); assert.equal(r[1], 0x00, 'nach 12h folgt 00h');
  for (const x of ['', 'x', '2026-02-29T00:00', '2026-13-01T00:00', '2026-01-01T24:00', '1999-01-01T00:00', undefined]) assert.equal(startzeit(x), 'pc', String(x));
  assert.deepEqual(startzeit('2028-02-29T12:00'), [0, 0, 12, 2, 29, 2, 28]);
});

test('DS3231: nicht gestellt = 01.01.2000 mit OSF, OSF lässt sich nur löschen', () => {
  const { d } = uhr('ungestellt');
  assert.deepEqual(reg(d, 0, 7), [0, 0, 0, 1, 1, 1, 0]);
  assert.deepEqual(reg(d, 0x0f), [0x88]);
  wr(d, 0x0f, 0x08); assert.deepEqual(reg(d, 0x0f), [0x08]); wr(d, 0x0f, 0x88); assert.deepEqual(reg(d, 0x0f), [0x08]);
});

test('DS3231: Kalender mit Schaltjahr, Jahreswechsel und Jahrhundertbit, 12-Stunden-Anzeige', () => {
  const { d, wait } = uhr('ungestellt');
  const stell = (...b: number[]): void => wr(d, 0, ...b);
  stell(0x59, 0x59, 0x23, 7, 0x28, 0x02, 0x28); wait(1); assert.deepEqual(reg(d, 0, 7), [0, 0, 0, 1, 0x29, 2, 0x28]);
  stell(0x59, 0x59, 0x23, 3, 0x28, 0x02, 0x27); wait(1); assert.deepEqual(reg(d, 0, 7), [0, 0, 0, 4, 1, 3, 0x27]);
  stell(0x59, 0x59, 0x23, 3, 0x31, 0x12, 0x99); wait(1); assert.deepEqual(reg(d, 0, 7), [0, 0, 0, 4, 1, 0x81, 0]);
  stell(0x59, 0x59, 0x40 | 0x11); assert.deepEqual(reg(d, 2), [0x51], '11 Uhr AM'); wait(1); assert.deepEqual(reg(d, 0, 3), [0, 0, 0x72], '12 PM');
  wait(3600); assert.deepEqual(reg(d, 2), [0x61], '1 PM'); wr(d, 2, 0x52); assert.deepEqual(reg(d, 2), [0x52], '12 AM'); wr(d, 2, 0x13); assert.deepEqual(reg(d, 2), [0x13]);
});

test('DS3231: gelesene Zeit bleibt während einer Übertragung gleich, Schreiben der Sekunden startet die Sekunde neu', () => {
  const { d, c, wait } = uhr('2026-01-01T10:59:59');
  wr(d, 0); d.start!(true); assert.equal(d.read(), 0x59); c.t += 0.9999; assert.equal(d.read(), 0x59); c.t += 0.5; assert.equal(d.read(), 0x10); d.stop?.();
  assert.deepEqual(reg(d, 0, 3), [0, 0, 0x11]);
  wait(0.3); wr(d, 0, 0x30); wait(0.9); assert.deepEqual(reg(d, 0), [0x30]); wait(0.11); assert.deepEqual(reg(d, 0), [0x31]);
});

test('DS3231: Alarm 1 und 2, INT bleibt LOW bis zum Löschen des Flags', () => {
  const { s, d, wait } = uhr('2026-01-01T07:59:55');
  wr(d, 7, 0x05, 0x00, 0x08, 0x80); wr(d, 0x0e, 0x05);   // Alarm 1: 08:00:05 täglich
  assert.equal(s.due, 1); wait(9.5); assert.equal(s.intLow, false); wait(0.6); assert.equal(s.intLow, true); assert.equal(s.due, Infinity);
  assert.deepEqual(reg(d, 0x0f), [0x09]); wait(5); wr(d, 0x0f, 0x08); assert.equal(s.intLow, false);
  wait(86_395); assert.equal(s.intLow, true, 'am nächsten Tag wieder');
  wr(d, 0x0f, 0); wr(d, 7, 0x80, 0x80, 0x80, 0x80); wait(1); assert.equal(s.intLow, true, 'jede Sekunde');
  wr(d, 0x0e, 0x06); wr(d, 0x0f, 0); wr(d, 0x0b, 0x80, 0x80, 0x80);   // Alarm 2: jede Minute
  wr(d, 0, 0x58); wait(1); assert.equal(s.intLow, false); wait(1); assert.equal(s.intLow, true);
  wr(d, 0x0e, 0x04); assert.equal(s.intLow, false, 'ohne Freigabe kein INT'); s.power(false); assert.equal(s.intLow, false);
});

test('DS3231: Alarm mit Datum oder Wochentag', () => {
  for (const [r4, wd] of [[0x02, false], [0x40 | 5, true]] as const) {
    const { d, wait } = uhr('2026-01-01T23:59:58');   // Donnerstag
    wr(d, 7, 0x00, 0x00, 0x00, r4); wait(1); assert.equal(reg(d, 0x0f)[0] & 1, 0); wait(1); assert.equal(reg(d, 0x0f)[0] & 1, 1, wd ? 'Freitag' : 'Tag 2');
  }
});

test('DS3231: Rechteck an SQW, Temperatur, CONV', () => {
  const { s, d, c, wait } = uhr('2026-01-01T00:00:00');
  wr(d, 0x0e, 0x00); assert.equal(s.intLow, true); assert.equal(s.due, 0.5); wait(0.5); assert.equal(s.intLow, false); assert.equal(s.due, 1); wait(0.5); assert.equal(s.intLow, true);
  wr(d, 0x0e, 0x08); let n = 0, last = s.intLow; const end = c.t + 1;
  while (s.due <= end + 1e-9) { c.t = s.due; s.advance(); if (s.intLow !== last) { n++; last = s.intLow; } }
  assert.equal(n, 2048, '1,024 kHz');
  for (const [t, hi, lo] of [[25.25, 0x19, 0x40], [-0.25, 0xff, 0xc0], [-10.5, 0xf5, 0x80], [20, 0x14, 0]]) { s.temp = t; assert.deepEqual(reg(d, 0x11, 2), [hi, lo], `${t}`); }
  wr(d, 0x0e, 0x3c); assert.deepEqual(reg(d, 0x0e, 2), [0x3c, 0x0c]); wait(0.13); assert.deepEqual(reg(d, 0x0e, 2), [0x1c, 0x08]);
});

test('DS3231: PC-Zeit beim Start, nach Reset wieder PC-Zeit, gestellte Uhr läuft weiter', () => {
  const alt = wallClock.now; let pc = new Date(2026, 11, 22, 10, 0, 0, 250); wallClock.now = () => pc;
  try {
    const { s, d, c, wait } = uhr('pc');
    pc = new Date(2026, 11, 22, 10, 5, 0, 250); wait(0.01); assert.equal(s.text(), '10:05:00', 'erst mit dem Lauf übernommen');
    wait(0.74); assert.equal(s.text(), '10:05:00'); wait(0.02); assert.equal(s.text(), '10:05:01');
    pc = new Date(2026, 11, 22, 11, 0, 0); c.t = 0; s.rebase(); wait(0.01); assert.equal(s.text(), '11:00:00');
    wr(d, 0, 0x00, 0x30, 0x08); wait(5.4); c.t = 0; s.rebase(); assert.equal(s.text(), '08:30:05'); wait(0.7); assert.equal(s.text(), '08:30:06', 'Bruchteil bleibt erhalten');
  } finally { wallClock.now = alt; }
});

test('24C02: Seite mit Umlauf, Lesen über das Ende, Schreibzeit ohne ACK, WP', () => {
  const { s, mem, c } = eep(AT24C02), d = s.dev;
  assert.deepEqual(reg(d, 0, 2), [0xff, 0xff]);
  wr(d, 0x06, 1, 2, 3, 4); assert.equal(d.address, -1, 'antwortet nicht'); c.t += 0.0049; assert.equal(d.address, -1); c.t += 0.0002; assert.equal(d.address, 0x50);
  assert.deepEqual([...mem.slice(0, 9)], [3, 4, 255, 255, 255, 255, 1, 2, 255]); assert.deepEqual(s.mark, [6, 7, 0, 1]);
  wr(d, 0x10, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10); c.t += 0.006; assert.deepEqual([...mem.slice(16, 25)], [9, 10, 3, 4, 5, 6, 7, 8, 255]);
  wr(d, 0xff, 0x55); c.t += 0.006; assert.deepEqual(reg(d, 0xff, 2), [0x55, 3]); assert.deepEqual(rd(d, 1), [4], 'Adresse zählt weiter');
  wr(d, 0x20); assert.equal(d.address, 0x50, 'nur Adresse: kein Schreibvorgang');
  d.start!(false); d.write(0x20); d.write(7); d.start!(true); d.stop!(); assert.equal(mem[0x20], 255, 'START statt STOP bricht ab');
  s.wp = true; wr(d, 0x20, 7); assert.equal(d.address, 0x50); assert.equal(mem[0x20], 255);
  s.clear(); assert.ok(mem.every((x) => x === 255)); assert.deepEqual(s.mark, []);
});

test('AT24C32: zwei Adressbytes, Seite 32 Bytes, 10 ms', () => {
  const { s, mem, c } = eep(AT24C32), d = s.dev;
  wr(d, 0x0f, 0xff, 1, 2); assert.equal(mem[0xfff], 1); assert.equal(mem[0xfe0], 2); c.t += 0.006; assert.equal(d.address, -1); c.t += 0.005;
  wr(d, 0x0f, 0xff); assert.deepEqual(rd(d, 2), [1, 255]);
});

const FIX = join(import.meta.dirname, 'fixtures');
const P = (id: string, typ: string, eig: object = {}) => ({ id, typ, x: 700, y: 400, eig });
const bus = (id: string, v = '3V3'): string[][] => [[`${id}:VCC`, 'Platine:' + v], [`${id}:GND`, 'Platine:GND'], [`${id}:SDA`, 'Platine:D14'], [`${id}:SCL`, 'Platine:D15']];
const ee = (id: string, a = 0): string[][] => [...bus(id), [`${id}:WP`, 'Platine:GND'], ...[0, 1, 2].map((k) => [`${id}:A${k}`, (a >> k) & 1 ? 'Platine:3V3' : 'Platine:GND'])];
const cfg = (bauteile: object[], draehte: string[][]) => { const r = parseAufbau(JSON.stringify({ machinula: 2, titel: 't', bauteile, draehte })); assert.deepEqual(r.errors, []); return r.config!; };
const pruef = (b: object[], d: string[][]): string[] => checkAufbau(buildCircuit(cfg(b, d))).map((p) => p.text);

test('Prüfung: Adressen, Pull-ups, offene Eingänge, 5 V, 32K', () => {
  const U = P('RTC1', 'ds3231'), E = P('IC1', 'at24c02');
  assert.deepEqual(pruef([U, E], [...bus('RTC1'), ...ee('IC1')]), []);
  assert.deepEqual(pruef([E], ee('IC1')), ['IC1: I2C braucht Pull-up-Widerstände (z. B. 4,7 kΩ nach 3V3) an SDA und SCL.']);
  for (const b of [[U, E], [E, U]]) {
    const x = checkAufbau(buildCircuit(cfg(b, [...bus('RTC1'), ...ee('IC1', 7)])));
    assert.deepEqual(x.map((p) => p.text), ['RTC1 und IC1 haben dieselbe I2C-Adresse 0x57.']); assert.match(x[0].fix!, /von IC1 anders/);
  }
  assert.deepEqual(pruef([U, P('RTC2', 'ds3231')], [...bus('RTC1'), ...bus('RTC2')]), ['RTC1 und RTC2 haben dieselbe I2C-Adresse 0x68.']);
  assert.deepEqual(pruef([U, E, P('IC2', 'at24c02')], [...bus('RTC1'), ...ee('IC1'), ...ee('IC2')]), ['IC1 und IC2 haben dieselbe I2C-Adresse 0x50.']);
  assert.equal(pruef([U, E], [...bus('RTC1'), ...bus('IC1')]).filter((t) => t.endsWith('ist nicht angeschlossen.')).length, 4, 'A0 … A2, WP offen');
  assert.match(pruef([U], [...bus('RTC1', '5V'), ['RTC1:SQW', 'Platine:D2']]).join(), /RTC1 legt 5 V an/);
  assert.deepEqual(pruef([U], [...bus('RTC1'), ['RTC1:32K', 'Platine:D2']]), ['RTC1: Der Ausgang 32K liefert in Machinula keinen Takt.']);
});

test('SQW erreicht den Port-Pin: 1 Hz, 1,024 kHz und Alarm', () => {
  const c = cfg([P('RTC1', 'ds3231', { startzeit: '2026-01-01T00:00:00' })], [...bus('RTC1'), ['RTC1:SQW', 'Platine:D2']]);
  for (const [ctl, soll] of [[0x00, 6], [0x08, 6144], [0x1c, 0], [0x05, 1]]) {
    const sim = new Simulator() as any;
    sim.load(new Uint8Array(readFileSync(join(FIX, 'partinfo', 'ds3231.elf')))); sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c }); sim.setInputs({}); sim.start();
    let now = Date.now() + 1; const run = (ms: number): void => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
    run(100);
    const d = sim.scene.rtc.get('RTC1').dev; if (ctl === 5) wr(d, 7, 0x02, 0x80, 0x80, 0x80); wr(d, 0x0e, ctl);
    let n = 0, last: unknown = ctl === 5 || ctl === 0x1c; const io = sim.scene.io, alt = io.drive;
    io.drive = (p: string, v: unknown) => { if (p === 'PA10') { if (v !== last) n++; last = v; } alt(p, v); };
    run(3000); assert.ok(Math.abs(n - soll) <= (soll > 100 ? 4 : soll > 1 ? 1 : 0), `${ctl.toString(16)}: ${n} Flanken`);
  }
});

test('Beispiel sketches/aufbau-datenlogger: Messungen im EEPROM, LCD, Ausgabe mit B1, Inhalt bleibt nach Reset', () => {
  const c = parseAufbau(readFileSync(join(import.meta.dirname, '..', '..', '..', 'sketches', 'aufbau-datenlogger', 'aufbau.machinula'), 'utf8')).config!;
  assert.deepEqual(checkAufbau(buildCircuit(c)), []);
  c.bauteile.find((p) => p.typ === 'ds3231')!.eig.startzeit = '2026-12-22T09:59:55';
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau', 'aufbau-datenlogger.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c, key: 'a.machinula' }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1;
  const run = (ms: number): void => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
  const v = (): AufbauView => sim.snapshot().scene as AufbauView, mem = (n: number): string => v().chips.IC1.mem!.slice(0, 2 * n);
  run(8300);
  assert.equal(v().chips.RTC1.time, '10:00:03'); assert.equal(v().chips.RTC1.addr, 0x68); assert.equal(v().chips.IC1.addr, 0x50);
  assert.equal(v().chips.LCD1.lines![0].trim(), '10:00:03  22,5'); assert.equal(v().chips.LCD1.lines![1].trim(), 'Werte: 1');
  assert.equal(mem(12), '01' + 'FF'.repeat(7) + '0A00002D');
  sim.sceneParam('t' + c.bauteile.findIndex((p) => p.id === 'TS1'), -3.5); run(10_000);
  assert.equal(mem(16), '02' + 'FF'.repeat(7) + '0A00002D' + '0A000AF9'); assert.deepEqual(v().chips.IC1.mark, [0]);
  sim.reset(); sim.start(); now = Date.now() + 1; run(100); assert.equal(v().chips.RTC1.time, '10:00:13', 'Uhr läuft weiter'); run(2000);
  assert.equal(v().chips.LCD1.lines![1].trim(), 'Werte: 2', 'nach Reset');
  sim.sceneParam('B1', 1); run(300); sim.sceneParam('B1', 0); run(100);
  const txt = sim.snapshot().console!.items.map((x) => String.fromCharCode(x[2])).join('').trim().split(/\r?\n/);
  assert.deepEqual(txt, ['10:00:00  22,5', '10:00:10  -3,5']);
  // Aufbau bearbeitet: gleiche Datei behält den Inhalt, eine andere hat ein eigenes EEPROM
  sim.setScene('aufbau', { aufbau: c, key: 'a.machinula' }); assert.equal(mem(1), '02');
  sim.setScene('aufbau', { aufbau: c, key: 'b.machinula' }); assert.equal(mem(1), 'FF');
  sim.setScene('aufbau', { aufbau: c, key: 'a.machinula' }); sim.sceneParam('x' + c.bauteile.findIndex((p) => p.id === 'IC1'), 0); assert.equal(mem(9), 'FF'.repeat(9));
});
