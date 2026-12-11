// Bahnübergang mit Servo-Schranke (seit 0.9.0): Servo-Modell, Endlagen, Auswertung inkl. C0 „Servosignal“.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROSSING, TRAIN_T } from '../src/scenes/crossing.ts';
import { servoFw, servoHarness } from './servo-fw.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);

test('Servo: 1,0 ms = oben, 2,0 ms = unten; 90° in 1 s; Endlagen PA4/PB1; 1,5 ms = 45° (keine Endlage)', () => {
  const fw = servoFw({ widthMs: 1.0 });
  const h = servoHarness(fw);
  h.run(0.5);
  let v = h.scene.view();
  assert.equal(v.variant, 'servo');
  assert.equal(v.barrier, 0);
  assert.equal(h.inputs.PB1, true);
  assert.ok(Math.abs(v.servo!.periodMs! - 20) < 1e-9 && Math.abs(v.servo!.widthMs! - 1.0) < 1e-9);
  fw.setWidth(2.0);
  h.run(1.0);
  v = h.scene.view();
  assert.ok(v.barrier > 40 && v.barrier < 50, `nach ca. 0,5 s etwa 45°: ${v.barrier}`);
  assert.equal(h.inputs.PB1, false);
  assert.equal(h.inputs.PA4, false);
  h.run(2.0);
  v = h.scene.view();
  assert.equal(v.barrier, 90);
  assert.equal(h.inputs.PA4, true);
  assert.equal(v.servo!.targetDeg, 90);
  fw.setWidth(1.5);
  h.run(3.0);
  v = h.scene.view();
  assert.ok(Math.abs(v.barrier - 45) < 1e-6, `1,5 ms → 45°: ${v.barrier}`);
  assert.equal(h.inputs.PA4, false);
  assert.equal(h.inputs.PB1, false);
  assert.equal(v.barrierDir, 0);
});

test('Servo erkennt Pulse < 0,5 ms nicht (analogWrite mit 1 kHz, 25 %): Schranke bleibt, Anzeige „nicht erkannt“', () => {
  const h = servoHarness(servoFw({ periodMs: 1, widthMs: 0.25 }));
  h.run(0.3);
  const v = h.scene.view();
  assert.equal(v.barrier, 0);
  assert.equal(v.servo!.recognized, false);
  assert.ok(Math.abs(v.servo!.periodMs! - 1) < 1e-9);
  assert.equal(v.used.PA11, false, 'ohne erkannten Puls gilt die Schranke als nicht programmiert');
});

test('PA11 hat in der Servo-Variante keine Wirkung', () => {
  const h = servoHarness(servoFw({ widthMs: 1.0 }));
  h.run(0.2);
  h.scene.outputEdge('PA11', true, C(0.2));
  h.run(2);
  assert.equal(h.scene.view().barrier, 0);
});

test('Zugfahrt mit idealer Servo-Firmware (wie Stufe 6): gesichert, C0 Servosignal ✔, alle Punkte', () => {
  const h = servoHarness(servoFw({ widthMs: 1.0, full: true }));
  h.run(CROSSING.firstS + TRAIN_T.evalAt + 0.1);
  const v = h.scene.view();
  assert.equal(v.results.length, 1);
  const r = v.results[0];
  const st = Object.fromEntries(r.checks.map((c) => [c.id, c.status + ' ' + c.text]));
  assert.equal(r.summary, 'gesichert', JSON.stringify(st));
  assert.match(st.C0, /^pass Periode 20,0 ms, Puls 1,00 … 2,00 ms/);
  for (const id of ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'D1', 'E1']) assert.match(st[id], /^pass/, id + ': ' + st[id]);
  assert.equal(r.points, r.maxPoints);
  assert.equal(r.maxPoints, 13);
});

test('C0 meldet falsche Periode (1 kHz) und zu kurze/lange Pulse mit Messwert', () => {
  // 100 Hz statt 50 Hz, Pulse 1,0/2,0 ms → Schranke bewegt sich, aber C0 ✘ „Periode 10,0 ms“
  const a = servoHarness(servoFw({ periodMs: 10, widthMs: 1.0, full: true }));
  a.run(CROSSING.firstS + TRAIN_T.evalAt + 0.1);
  const ca = a.scene.view().results[0].checks.find((c) => c.id === 'C0')!;
  assert.equal(ca.status, 'fail');
  assert.match(ca.text, /Periode 10,0 ms – soll 20 ms/);
  // Pulse 0,6 ms (erkannt, aber außerhalb 0,9 … 2,1 ms)
  const b = servoHarness(servoFw({ widthMs: (now) => (now > C(CROSSING.firstS + 5) ? 2.0 : 0.6), full: false }));
  b.run(CROSSING.firstS + TRAIN_T.evalAt + 0.1);
  const cb = b.scene.view().results[0].checks.find((c) => c.id === 'C0')!;
  assert.equal(cb.status, 'fail');
  assert.match(cb.text, /Pulsbreite 0,60 … 2,00 ms/);
});
