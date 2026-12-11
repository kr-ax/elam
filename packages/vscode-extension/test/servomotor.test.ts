// Szenario „Servomotor (PWM)“ (seit 0.11.0): Modell (Pulsbreite → Soll, Regelung, Totzone, kraftlos) und echte ELF.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ServomotorScene, SERVOMOTOR, servoDeg, type ServomotorView } from '../src/scenes/servomotor.ts';
import { Simulator } from '../src/simulator.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);

/** Szene mit Pulsfolge füttern: Pulsbreite (ms) als Funktion der Zeit, null = kein Puls */
function rig() {
  let now = 0;
  const scene = new ServomotorScene({ clockHz: HZ });
  scene.attach({ now: () => now, drive: () => { throw new Error('Szene darf keine Pins treiben'); } });
  scene.reset();
  let next = C(0.001);
  return {
    scene,
    view: (): ServomotorView => scene.view(),
    /** Pulse bis `untilS` mit Periode `perMs` */
    pulses(untilS: number, widthMs: number | null | ((t: number) => number | null), perMs = 20): void {
      const per = C(perMs / 1000), until = C(untilS);
      while (next < until) {
        const w = typeof widthMs === 'function' ? widthMs(next / HZ) : widthMs;
        if (w !== null) {
          now = next; scene.outputEdge(SERVOMOTOR.pin, true, now);
          now = next + C(w / 1000); scene.outputEdge(SERVOMOTOR.pin, false, now);
        }
        next += per;
      }
      now = until;
    },
    wait(untilS: number): void { now = C(untilS); next = Math.max(next, now); },
  };
}

test('Servomotor: Pulsbreite → Winkel 0,5 ms = 0°, 1,5 ms = 90°, 2,5 ms = 180°, begrenzt', () => {
  assert.deepEqual([0.5, 1.0, 1.5, 2.0, 2.5].map(servoDeg), [0, 45, 90, 135, 180]);
  assert.equal(servoDeg(0.35), 0);
  assert.equal(servoDeg(2.65), 180);
});

test('Servomotor: fährt mit 600°/s, kurz vor dem Ziel langsamer, steht in der Totzone; Getriebe-Konstanten', () => {
  const r = rig();
  r.pulses(0.1, 1.5);                       // Soll 90°: 60° voll (0,1 s) …
  let v = r.view();
  assert.equal(v.targetDeg, 90);
  assert.ok(v.powered);
  assert.ok(v.angle > 50 && v.angle < 62, 'nach ca. 0,1 s etwa 60°: ' + v.angle);
  assert.equal(v.speed, 600, 'große Abweichung → volle Geschwindigkeit');
  r.pulses(0.25, 1.5);
  v = r.view();
  assert.ok(v.speed > 0 && v.speed < 300, 'kleine Abweichung → langsamer: ' + v.speed);
  r.pulses(0.6, 1.5);
  v = r.view();
  assert.equal(v.speed, 0);
  assert.ok(Math.abs(v.angle - 90) <= SERVOMOTOR.deadband + 1e-9 && Math.round(v.angle) === 90, 'steht bei 90°: ' + v.angle);
  assert.ok(Math.abs(v.potV - 2.5) < 0.02);
  // rückwärts auf 0°: Vorzeichen der Geschwindigkeit
  r.pulses(0.65, 0.5);
  assert.equal(r.view().speed, -600);
  r.pulses(1.2, 0.5);
  assert.equal(Math.round(r.view().angle), 0);
});

test('Servomotor: ohne Pulse bzw. mit nicht erkannten Pulsen (1 kHz) kraftlos – Hebel bleibt stehen', () => {
  const r = rig();
  r.pulses(0.05, 2.5);                      // Soll 180°, unterwegs …
  r.wait(0.3);                              // … dann keine Pulse mehr
  const v = r.view();
  assert.equal(v.powered, false);
  assert.equal(v.speed, 0);
  // Regelung lief nur bis 60 ms nach dem letzten Puls (letzter Puls bei 41 ms + 2,5 ms)
  const lastOk = 0.041 + 0.0025;
  assert.ok(Math.abs(v.angle - 600 * (lastOk + 0.06 - 0.0035)) < 1, 'bleibt stehen: ' + v.angle);
  const held = v.angle;
  // 1 kHz, 25 % → 0,25 ms: nicht erkannt, Regelung bleibt aus
  r.pulses(0.6, 0.25, 1);
  const w = r.view();
  assert.equal(w.pulse.recognized, false);
  assert.equal(w.powered, false);
  assert.equal(w.angle, held);
  assert.ok(Math.abs(w.pulse.periodMs! - 1) < 1e-9);
  // wieder 50 Hz: fährt ab dem ersten erkannten Puls weiter (nicht rückwirkend)
  r.pulses(0.62, 2.5);
  assert.ok(r.view().powered && r.view().angle > held && r.view().angle < held + 20);
});

test('Servomotor: vor dem ersten Puls bei 0° und ohne Regelung; Szene treibt keine Pins', () => {
  const r = rig();
  r.wait(1);
  const v = r.view();
  assert.equal(v.angle, SERVOMOTOR.startDeg);
  assert.equal(v.targetDeg, null);
  assert.equal(v.powered, false);
  assert.equal(r.scene.ownedPins.length, 0);
});

test('Servomotor mit echter ELF (analogWrite 50 Hz, 16 Bit: 1,0 / 1,5 / 2,0 / 1,5 / 1,0 ms → 45° / 90° / 135° / 90° / 45°)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/servo-test-analogwrite-pc7.elf', import.meta.url))));
  sim.setScene('servomotor');
  sim.setSpeed(1);
  sim.start();
  const at: Record<string, ServomotorView> = {};
  let now = Date.now() + 1;
  while (sim.snapshot().simSeconds < 9.2) {
    now += 16; sim.tick(now, 5000);
    const s = sim.snapshot();
    for (const t of [1.5, 3.5, 5.5, 7.5, 9.1]) if (s.simSeconds >= t && at[t] === undefined) at[t] = s.scene as ServomotorView;
  }
  assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  const ts = [1.5, 3.5, 5.5, 7.5, 9.1];
  assert.deepEqual(ts.map((t) => Math.round(at[t].angle)), [45, 90, 135, 90, 45]);
  assert.deepEqual(ts.map((t) => Math.round(at[t].targetDeg!)), [45, 90, 135, 90, 45]);
  for (const t of ts) {
    assert.equal(at[t].id, 'servomotor');
    assert.ok(at[t].powered && at[t].pulse.recognized);
    assert.equal(at[t].speed, 0);
    assert.ok(Math.abs(at[t].pulse.periodMs! - 20) < 1e-9);
  }
});

test('Servomotor mit echter ELF test-servomotor.elf (main_test_servomotor.cpp): Winkel, Pulse aus, 1 kHz, Konsole', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-servomotor.elf', import.meta.url))));
  sim.setScene('servomotor');
  sim.setSpeed(1);
  sim.start();
  const ts = [0.9, 1.9, 2.4, 2.9, 3.9, 4.9, 5.9, 6.9, 7.9, 8.9];
  const at: Record<string, ServomotorView> = {};
  let now = Date.now() + 1;
  while (sim.snapshot().simSeconds < 9.0) {
    now += 4; sim.tick(now, 5000);
    const s = sim.snapshot();
    for (const t of ts) if (s.simSeconds >= t && at[t] === undefined) at[t] = s.scene as ServomotorView;
  }
  const s = sim.snapshot();
  assert.equal(s.state, 'running', s.message);
  const r = (t: number) => [Math.round(at[t].angle), at[t].targetDeg === null ? null : Math.round(at[t].targetDeg!), at[t].powered, at[t].pulse.recognized];
  assert.deepEqual(r(0.9), [0, 0, true, true]);
  assert.deepEqual(r(1.9), [90, 90, true, true]);
  assert.deepEqual(r(2.4), [180, 180, true, true], '0,4 s nach 180°-Befehl angekommen (600°/s)');
  assert.deepEqual(r(3.9), [45, 45, true, true]);
  assert.deepEqual(r(4.9), [135, 135, true, true]);
  assert.deepEqual(r(5.9), [135, 135, false, true], 'Pulse aus → kraftlos, Hebel bleibt');
  assert.deepEqual(r(6.9), [135, 135, false, false], '1 kHz → nicht erkannt, Hebel bleibt');
  assert.ok(Math.abs(at[6.9].pulse.periodMs! - 1) < 1e-6 && Math.abs(at[6.9].pulse.widthMs! - 0.075) < 1e-3);
  assert.deepEqual(r(7.9), [90, 90, true, true]);
  assert.deepEqual(r(8.9), [0, 0, true, true], 'zweiter Durchlauf');
  for (const t of [1.9, 3.9]) assert.ok(Math.abs(at[t].pulse.periodMs! - 20) < 1e-6);
  const txt = s.console!.items.map(([, , c]) => String.fromCharCode(c)).join('');
  for (const w of ['0 Grad (0,5 ms)', '90 Grad (1,5 ms)', '180 Grad (2,5 ms)', 'Pulse aus', '1 kHz, 7,5 % (falsch)', 'wieder 50 Hz, 90 Grad']) assert.ok(txt.includes(w), w + ' fehlt: ' + txt.slice(0, 200));
});

// Echte ELF mit der Servo-Bibliothek von STM32duino (sketches/main_test_servo_lib.cpp, gebaut 01.12.2026):
// Software-Pulse per TIM17-Update-Interrupt und digitalWrite an PC7, attach(D9, 500, 2500).
// Ablauf je 1 s: write(0) → write(90) → write(180) → writeMicroseconds(1000) (= 45°), dann von vorn.
test('Servomotor mit echter ELF test-servo-lib.elf (Servo.h): Winkel, Pulsbreite, 20 ms, Konsole', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-servo-lib.elf', import.meta.url))));
  sim.setScene('servomotor');
  sim.setSpeed(1);
  sim.start();
  const ts = [0.9, 1.9, 2.9, 3.9, 4.9];
  const at: Record<string, ServomotorView> = {};
  const bytes: number[] = [];
  let now = Date.now() + 1;
  while (sim.snapshot().simSeconds < 5.0) {
    now += 4; sim.tick(now, 5000);
    const s: any = sim.snapshot();
    if (s.console) { for (const it of s.console.items) bytes.push(it[2]); sim.markConsoleSent(s.console.last); }
    for (const t of ts) if (s.simSeconds >= t && at[t] === undefined) at[t] = s.scene as ServomotorView;
  }
  const s = sim.snapshot();
  assert.equal(s.state, 'running', s.message);
  const soll: Record<string, [number, number]> = { 0.9: [0, 0.5], 1.9: [90, 1.5], 2.9: [180, 2.5], 3.9: [45, 1.0], 4.9: [0, 0.5] };
  for (const t of ts) {
    const v = at[t];
    assert.equal(v.pulse.recognized, true, `${t} s: Puls erkannt`);
    assert.ok(Math.abs(v.angle - soll[t][0]) < 1.5, `${t} s: Winkel ${v.angle}`);
    assert.ok(Math.abs(v.pulse.widthMs! - soll[t][1]) < 0.01, `${t} s: Pulsbreite ${v.pulse.widthMs}`);
    assert.ok(Math.abs(v.pulse.periodMs! - 20) < 0.1, `${t} s: Periode ${v.pulse.periodMs}`);
  }
  assert.match(new TextDecoder().decode(new Uint8Array(bytes)),
    /write\(0\) -> Puls 500 us\r\nwrite\(90\) -> Puls 1500 us\r\nwrite\(180\) -> Puls 2500 us\r\nwriteMicroseconds\(1000\) -> 45 Grad\r\n/);
});
