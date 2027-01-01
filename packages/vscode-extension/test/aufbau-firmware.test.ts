// „Eigener Aufbau“ ab 0.17.2/0.17.4 mit echter Firmware (Quelle: fixtures/aufbau/bausteine.cpp, zwei Teile wegen 32 KB Flash):
// Teil 1: LCD 1602 über I2C (LiquidCrystal_I2C) und PCF8574 (Ausgang P0, Eingang P7 mit Taster).
// Teil 2: 74HC595 über shiftOut, Servo, Summer mit tone(), Relais, TMP36 und LDR an analogRead, B1 der Platine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau, buildCircuit, checkAufbau } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';

const FIX = join(import.meta.dirname, 'fixtures', 'aufbau');
const config = parseAufbau(readFileSync(join(FIX, 'bausteine.elam'), 'utf8')).config!;
const idx = (id: string): number => config.bauteile.findIndex((p) => p.id === id);

function start(elf: string) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, elf))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: config }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  return {
    sim,
    run(ms: number) { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } },
    view(): AufbauView { return sim.snapshot().scene as AufbauView; },
    console(): string { const c = sim.snapshot().console; return c ? c.items.map((x: any) => String.fromCharCode(x[2])).join('') : ''; },
  };
}

test('Aufbau ohne Auffälligkeiten', () => {
  assert.deepEqual(checkAufbau(buildCircuit(config)), []);
});

test('Teil 1: LCD zeigt Text mit Hintergrundlicht, PCF8574 schaltet LED und liest Taster', () => {
  const s = start('bausteine-teil1.elf');
  s.run(1800);
  let v = s.view();
  assert.equal(v.chips.LCD1.lines![0], 'Hallo ELAM      ');
  assert.match(v.chips.LCD1.lines![1], /^Z=\d T=\d+ /);
  assert.equal(v.chips.LCD1.light, true);
  assert.equal(v.chips.IC2.addr, 0x20);
  s.sim.sceneParam('b' + idx('S1'), 1);
  s.run(1100);
  s.sim.sceneParam('b' + idx('S1'), 0);
  s.run(600);
  const lines = s.console().split('\n').slice(0, -1).filter((l) => l.startsWith('Z='));
  const p = lines.map((l) => /P=([0-9A-F]+)/.exec(l)![1]);
  assert.ok(p.includes('7E') || p.includes('7F'), 'P7 = 0 bei gedrücktem Taster: ' + p.join(','));
  assert.ok(p.includes('FE') && p.includes('FF'), 'P0 abwechselnd: ' + p.join(','));
  // LED an P0 (aktiv LOW) leuchtet zeitweise
  v = s.view();
  assert.ok(Object.keys(v.led).includes('L3'));
});

test('Teil 2: 74HC595, Servo, Summer, Relais, TMP36, LDR, B1', () => {
  const s = start('bausteine-teil2.elf');
  s.run(1300);
  let v = s.view();
  assert.equal(v.chips.IC1.out, 2);
  near(v.servo.M1!, 120, 1.5);
  assert.equal(v.buzz.BZ1, 0);
  s.run(500);
  v = s.view();
  assert.equal(v.chips.IC1.out, 3);
  near(v.servo.M1!, 180, 1.5);
  assert.equal(v.relay.K1, true);
  s.sim.sceneParam('B1', 1); s.sim.sceneParam('t' + idx('T1'), 60); s.sim.sceneParam('l' + idx('LDR1'), 100);
  s.run(1100);
  v = s.view();
  assert.equal(v.b1, true);
  near(v.buzz.BZ1, 1000, 5);
  s.sim.sceneParam('B1', 0);
  s.run(600);
  assert.equal(s.view().buzz.BZ1, 0);
  const lines = s.console().split('\n').slice(0, -1).filter((l) => l.startsWith('Z='));
  assert.match(lines[0], /B1=0 T=232 L=246/);          // 25 °C → 0,75 V; LDR 50 % mit 10 kΩ → 0,79 V (10 bit)
  assert.ok(lines.some((l) => /B1=1 T=341 L=930/.test(l)), lines.join(' | '));
});

function near(a: number, b: number, tol: number): void { assert.ok(Math.abs(a - b) <= tol, `${a} statt ${b}`); }

test('Beispiel sketches/aufbau-lcd: Temperatur auf dem LCD, B1 schaltet das Licht', () => {
  const lcdCfg = parseAufbau(readFileSync(join(FIX, '..', '..', '..', '..', '..', 'sketches', 'aufbau-lcd', 'aufbau.machinula'), 'utf8')).config!;
  assert.deepEqual(checkAufbau(buildCircuit(lcdCfg)), []);
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau-lcd.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: lcdCfg }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  const run = (ms: number): void => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
  const lcd = () => (sim.snapshot().scene as AufbauView).chips.LCD1;
  run(1500);
  assert.equal(lcd().lines![0].trim(), 'Temperatur:');
  assert.equal(lcd().lines![1].trim(), '22,0 C');
  assert.equal(lcd().light, true);
  sim.sceneParam('t' + lcdCfg.bauteile.findIndex((p) => p.id === 'T1'), 35.5); run(500);
  assert.equal(lcd().lines![1].trim(), '35,5 C');
  sim.sceneParam('B1', 1); run(300); sim.sceneParam('B1', 0); run(300);
  assert.equal(lcd().light, false);
  sim.sceneParam('t' + lcdCfg.bauteile.findIndex((p) => p.id === 'T1'), -12); run(500);
  assert.equal(lcd().lines![1].trim(), '-12,0 C');
});

test('Beispiel sketches/aufbau-555: 1,47 Hz und 48,9 % (Entladeschalter 30 Ω), keine Befunde', () => {
  const c = parseAufbau(readFileSync(join(FIX, '..', '..', '..', '..', '..', 'sketches', 'aufbau-555', 'aufbau.machinula'), 'utf8')).config!;
  assert.deepEqual(checkAufbau(buildCircuit(c)), []);
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau-555.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  for (let t = 0; t < 5000; t += 10) { now += 10; sim.tick(now, 5000); }
  const txt = sim.snapshot().console!.items.map((x) => String.fromCharCode(x[2])).join('').split('\n').filter((l) => l.startsWith('f = '));
  assert.ok(txt.length >= 2, txt.join('|'));
  const m = /f = ([\d.]+) Hz, Tastgrad = ([\d.]+) %/.exec(txt[0])!;
  assert.ok(Math.abs(Number(m[1]) - 1.47) < 0.01 && Math.abs(Number(m[2]) - 48.9) < 0.3, m[0]);
});

test('Beispiel sketches/aufbau-aktoren: Poti stellt Drehrichtung und Zeiger, LED über BC547, keine Befunde', () => {
  const c = parseAufbau(readFileSync(join(FIX, '..', '..', '..', '..', '..', 'sketches', 'aufbau-aktoren', 'aufbau.machinula'), 'utf8')).config!;
  assert.deepEqual(checkAufbau(buildCircuit(c)), []);
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau-aktoren.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  const run = (ms: number): AufbauView => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } sim.snapshot(); for (let t = 0; t < 50; t += 10) { now += 10; sim.tick(now, 5000); } return sim.snapshot().scene as AufbauView; };
  const p = 'p' + c.bauteile.findIndex((x) => x.id === 'P1');
  const a = run(2500); assert.ok(a.motor.M1.rpm > 2500 && a.led.LED1 > 0.3, JSON.stringify([a.motor, a.led])); assert.ok(Math.abs(a.step.SM1.deg - 63) < 1, String(a.step.SM1.deg));
  sim.sceneParam(p, 50); const h = run(3000); assert.equal(h.motor.M1.rpm, 0); assert.ok(h.led.LED1 < 0.01); assert.ok(Math.abs(h.step.SM1.deg) < 0.1);
  sim.sceneParam(p, 0); const l = run(3500); assert.ok(l.motor.M1.rpm < -5000); assert.ok(Math.abs(l.step.SM1.deg + 90) < 0.1);
  assert.deepEqual(l.live, []);
});

test('analogWrite an D10 und D11 (Gegentaktausgänge TIM1_CH2N/CH1N): 25 % und 75 % bei 1 kHz', () => {
  const teile = ['A', 'B'].flatMap((k) => [{ id: 'R' + k, typ: 'widerstand', eig: { ohm: 220 } }, { id: 'LED' + k, typ: 'led' }]);
  const c = parseAufbau(JSON.stringify({ bauteile: teile, draehte: [['A', 'D10'], ['B', 'D11']].flatMap(([k, d]) => [['Platine:' + d, `R${k}:1`], [`R${k}:2`, `LED${k}:A`], [`LED${k}:K`, 'Platine:GND']]) })).config!;
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'core', 'test', 'fixtures', 'pwm-d10-d11.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  for (let t = 0; t < 300; t += 10) { now += 10; sim.tick(now, 5000); }
  const v = sim.snapshot().scene as AufbauView, p = (n: string) => v.pins.find((x) => x.pin === n)!.pwm!;
  assert.ok(Math.abs(p('PB0').duty - 0.25) < 0.01 && Math.abs(p('PA7').duty - 0.75) < 0.01, JSON.stringify(v.pins));
  assert.ok(Math.abs(p('PB0').hz - 1000) < 5);
});
