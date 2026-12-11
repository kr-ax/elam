// Flaschen-Förderband (seit 0.9.0): Motor-Modell, Kippen, Flaschen, Auswertung. Synthetische PWM direkt an der Szene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONVEYOR } from '../src/scenes/conveyor.ts';
import { rig } from './conveyor-fw.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);

test('50 % PWM mit 1 kHz: Tastgrad und Frequenz gemessen, Band läuft mit 0,25 m/s; harter Start kippt die Flaschen', () => {
  const r = rig();
  r.pwm(4, () => 0.5);
  const v = r.scene.view();
  assert.ok(Math.abs(v.motor.duty - 0.5) < 1e-9, String(v.motor.duty));
  assert.ok(Math.abs(v.motor.hz - 1000) < 1e-6);
  assert.ok(Math.abs(v.v - 0.5) < 0.02, `v ${v.v}`);
  assert.ok(Math.abs(v.speed - 0.25) < 0.01);
  assert.ok(Math.abs(v.load) < 0.2, `kaum Welligkeit bei 1 kHz: ${v.load}`);
  assert.equal(v.stats.tipEvents, 1, 'Sprung 0 → 50 % ist zu ruckartig');
  assert.equal(v.lastTip!.cause, 'Anfahren zu ruckartig');
  // beim Sprung auf dem Band: umgekippt (die vorderste); später aufgestellte stehen bei ruhiger Fahrt
  const sorted = [...v.bottles].sort((a, b) => b.x - a.x);
  assert.equal(sorted[0].fallen, true);
  assert.equal(sorted[sorted.length - 1].fallen, false);
  assert.equal(v.checks.find((c) => c.id === 'B1')!.status, 'pass');
});

test('Sprung auf 30 % kippt nichts; Flaschen werden alle 0,25 m aufgestellt und am Bandende gezählt', () => {
  const r = rig();
  r.pwm(40, () => 0.3);
  const v = r.scene.view();
  assert.equal(v.stats.tipEvents, 0);
  assert.equal(v.stats.fallen, 0);
  const placed = Math.floor(v.travel / CONVEYOR.gapM) + 1;
  assert.equal(v.stats.delivered + v.bottles.length, placed);
  assert.ok(v.stats.delivered >= 15, `befördert: ${v.stats.delivered}`);
  for (const b of v.bottles) assert.ok(b.x >= 0 && b.x < CONVEYOR.bandM);
});

test('Sanftanlauf (Rampe 2,5 s auf 100 %) und Sanftauslauf: nichts kippt, C1 und C2 ✔', () => {
  const r = rig();
  r.pwm(3, (t) => t / 2.5);              // 0 → 100 % in 2,5 s
  r.pwm(6, () => 1);
  r.pwm(9, (t) => 1 - (t - 6) / 2.5);    // 100 → 0 % in 2,5 s
  r.pwm(13, () => 0);
  const v = r.scene.view();
  assert.equal(v.stats.tipEvents, 0, JSON.stringify(v.lastTip));
  const st = Object.fromEntries(v.checks.map((c) => [c.id, c.status]));
  assert.equal(st.C1, 'pass');
  assert.equal(st.C2, 'pass');
});

test('Hartes Stoppen aus voller Fahrt kippt die Flaschen (C2 ★ offen, Ursache „Bremsen“)', () => {
  const r = rig();
  r.pwm(3, (t) => t / 2.5);
  r.pwm(6, () => 1);
  r.pwm(10, () => 0);
  const v = r.scene.view();
  assert.equal(v.lastTip!.cause, 'Bremsen zu ruckartig');
  assert.equal(v.checks.find((c) => c.id === 'C2')!.status, 'open');
  assert.equal(v.checks.find((c) => c.id === 'C1')!.status, 'pass');
});

test('Software-PWM mit 5 Hz: Band ruckelt, Flaschen kippen; B1 ✘ mit Messwert', () => {
  const r = rig();
  r.pwm(1.5, (t) => Math.min(0.3, t / 2));   // erst weich hoch …
  r.pwm(6, () => 0.3, 5);                    // … dann 5 Hz
  const v = r.scene.view();
  assert.ok(v.stats.tipEvents >= 1);
  assert.match(v.lastTip!.cause, /Band ruckelt \(PWM 5,0 Hz/);
  const b1 = v.checks.find((c) => c.id === 'B1')!;
  assert.equal(b1.status, 'pass', 'B1 bleibt erreicht, wenn vorher schon 1 kHz lief');
  const r2 = rig();
  r2.pwm(3, () => 0.3, 5);
  const b = r2.scene.view().checks.find((c) => c.id === 'B1')!;
  assert.equal(b.status, 'fail');
  assert.match(b.text, /PWM 5,0 Hz – zu langsam/);
});

test('Taster: Start → Motor läuft (A1 ✔), Lampe geprüft (A3); Stop → Motor aus (A2 ✔); ohne Reaktion ✘', () => {
  const r = rig();
  r.pwm(0.5, () => 0);
  r.press('PA7');
  r.lamp(true);
  r.pwm(2, () => 0.3);
  let st = Object.fromEntries(r.scene.view().checks.map((c) => [c.id, c.status + ' ' + c.text]));
  assert.match(st.A1, /^pass/);
  assert.match(st.A3, /^pass Lampe an/);
  r.press('PA0');
  r.pwm(2.3, () => 0.3);          // noch 0,3 s weiter, dann aus
  r.lamp(false);
  r.pwm(6, () => 0);
  st = Object.fromEntries(r.scene.view().checks.map((c) => [c.id, c.status + ' ' + c.text]));
  assert.match(st.A2, /^pass/);
  assert.match(st.A3, /^pass Lampe aus/);
  // ohne Reaktion auf Start
  const q = rig();
  q.press('PA7');
  q.pwm(2, () => 0);
  assert.match(Object.fromEntries(q.scene.view().checks.map((c) => [c.id, c.status + ' ' + c.text])).A1, /^fail Motor 1 s nach Start noch aus/);
});

test('B2: drei Geschwindigkeiten je ≥ 1 s (25/50/75 %) in kleinen Schritten', () => {
  const r = rig();
  r.pwm(2, () => 0.25);
  r.pwm(4, () => 0.5);
  let b2 = r.scene.view().checks.find((c) => c.id === 'B2')!;
  assert.equal(b2.status, 'open');
  r.pwm(6, () => 0.75);
  b2 = r.scene.view().checks.find((c) => c.id === 'B2')!;
  assert.equal(b2.status, 'pass', b2.text);
  assert.equal(b2.text, '3 von 3: 25 %, 50 %, 75 %');
});
