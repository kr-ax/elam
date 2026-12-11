// Szenario „Schrittmotor mit H-Brücke (GPIO)“ (seit 0.11.0): Treiberlogik, Rotor, Schrittzähler, Schrittverlust.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPPER, coilCurrent, fieldAngle, type StepperView } from '../src/scenes/stepper.ts';
import { stepperRig, FULL, HALF } from './stepper-fw.ts';
import { Simulator } from '../src/simulator.ts';

const P = STEPPER.pins;

test('Treiber: Strom nur bei verschiedenen Eingängen; Feldrichtung A+ 0°, B+ 90°, A− 180°, B− 270°, A+B+ 45°', () => {
  assert.deepEqual([coilCurrent(true, false), coilCurrent(false, true), coilCurrent(false, false), coilCurrent(true, true)], [1, -1, 0, 0]);
  assert.deepEqual([fieldAngle(1, 0), fieldAngle(0, 1), fieldAngle(-1, 0), fieldAngle(0, -1), fieldAngle(1, 1), fieldAngle(0, 0)], [0, 90, 180, 270, 45, null]);
});

test('Vollschritt vorwärts (500 ms): 4 Schritte = 1 Umdrehung, Rotor läuft 90° in 10 ms, kein Verlust', () => {
  const r = stepperRig();
  r.set('1000', 0);
  r.wait(0.1);
  assert.equal(r.view().rotor, 0);
  r.set('0010', 0.5);
  r.wait(0.505);
  const mid = r.view();
  assert.ok(mid.moving && Math.abs(mid.rotor - 45) < 1, 'nach 5 ms halbwegs: ' + mid.rotor);
  r.wait(0.52);
  assert.equal(r.view().rotor, 90);
  assert.equal(r.view().moving, false);
  const r2 = stepperRig();
  r2.run(FULL, 9, 500);                    // A+ B+ A− B− A+ B+ A− B− A+
  const v = r2.view();
  assert.equal(v.rotor, 720);
  assert.equal(v.lost, 0);
  assert.deepEqual([v.coilA, v.coilB], [1, 0]);
  assert.equal(v.steps, 8, 'A+ (0) → … → A+: zwei ganze Umdrehungen');
});

test('Rückwärts: umgekehrte Folge → negative Schritte; Halbschritt: 45° je Schritt', () => {
  const r = stepperRig();
  r.run(FULL, 5, 100, 0, -1);
  assert.equal(r.view().steps, -4);
  assert.equal(r.view().rotor, -360);
  const h = stepperRig();
  h.run(HALF, 9, 100);
  assert.equal(h.view().steps, 4);
  assert.equal(h.view().rotor, 360);
  assert.equal(h.view().lost, 0);
});

test('Zu schnell (2 ms je Vollschritt): Schritte gehen verloren; 10 ms reichen gerade', () => {
  const fast = stepperRig();
  fast.run(FULL, 41, 2);
  const v = fast.view();
  assert.equal(v.steps, 40);
  assert.notEqual(v.lost, 0, 'Schrittverlust erwartet');
  assert.ok(Math.abs(v.rotor) < 40 * 90 - 300, 'Rotor bleibt deutlich zurück: ' + v.rotor);
  const ok = stepperRig();
  ok.run(FULL, 41, 10);
  assert.equal(ok.view().rotor, 40 * 90);
  assert.equal(ok.view().lost, 0);
});

test('Spulen aus oder beide Eingänge gleich: kein Strom, Rotor bleibt stehen; A+ → A− direkt: Feld gegenüber, keine Bewegung', () => {
  const r = stepperRig();
  r.set('0010', 0);
  r.wait(0.1);
  r.set('0000', 0.1); r.wait(0.2);
  assert.deepEqual([r.view().coilA, r.view().coilB, r.view().field, r.view().rotor], [0, 0, null, 90]);
  r.set('1111', 0.3); r.wait(0.4);
  assert.deepEqual([r.view().coilA, r.view().coilB, r.view().rotor], [0, 0, 90]);
  const s = stepperRig();
  s.set('1000', 0); s.set('0100', 0.1); s.wait(0.3);
  assert.equal(s.view().rotor, 0);
  assert.equal(s.view().field, 180);
});

test('Schrittmotor im Simulator: Szene liest PB3/PB4/PB5/PB0, treibt keine Pins', () => {
  const sim = new Simulator();
  sim.setScene('stepper');
  const v = sim.snapshot().scene as StepperView | null;
  assert.ok(v === null || v.id === 'stepper');
  assert.deepEqual([P.IN1, P.IN2, P.IN3, P.IN4], ['PB3', 'PB4', 'PB5', 'PB0']);
});

test('Schrittmotor mit echter ELF test-schrittmotor.elf (main_test_schrittmotor.cpp): vor/zurück/Halbschritt/aus/zu schnell', async () => {
  const { readFileSync } = await import('node:fs');
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-schrittmotor.elf', import.meta.url))));
  sim.setScene('stepper');
  sim.setSpeed(1);
  sim.start();
  const ts = [0.4, 2.45, 3.45, 5.45, 5.9, 6.3];
  const at: Record<string, StepperView> = {};
  let txt = '';
  let now = Date.now() + 1;
  while (sim.snapshot().simSeconds < 6.4) {
    now += 4; sim.tick(now, 5000);
    const s = sim.snapshot();
    for (const it of s.console!.items) txt += String.fromCharCode(it[2]);
    sim.markConsoleSent(s.console!.last);
    for (const t of ts) if (s.simSeconds >= t && at[t] === undefined) at[t] = s.scene as StepperView;
  }
  assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  const r = (t: number) => [Math.round(at[t].rotor), at[t].steps, at[t].lost];
  assert.deepEqual(r(0.4), [0, 0, 0], 'A+ halten');
  assert.deepEqual([at[0.4].coilA, at[0.4].coilB], [1, 0]);
  assert.deepEqual(r(2.45), [720, 8, 0], '8 Vollschritte vorwärts = 2 Umdrehungen');
  assert.deepEqual(r(3.45), [360, 4, 0], '4 Vollschritte rückwärts');
  assert.deepEqual(r(5.45), [720, 8, 0], '8 Halbschritte = 1 Umdrehung');
  assert.equal(at[5.9].field, null, 'Spulen aus');
  assert.equal(Math.round(at[5.9].rotor), 720);
  assert.equal(at[6.3].steps, 48);
  assert.equal(at[6.3].lost, 40, '40 Schritte mit 2 ms: alle verloren');
  for (const w of ['A+ halten', '8 Vollschritte vorwaerts', '4 Vollschritte rueckwaerts', '8 Halbschritte vorwaerts', 'Spulen aus', '40 Schritte zu schnell (2 ms)']) assert.ok(txt.includes(w), w);
});

test('„Nächster Schritt“ (seit 0.12.1): läuft bis zur nächsten Änderung der Spulenströme, hält 12 ms danach an (Lösungs-ELF)', async () => {
  const { readFileSync } = await import('node:fs');
  const sim = new Simulator();
  sim.setScene('stepper');
  sim.load(new Uint8Array(readFileSync(new URL('../loesungen/schrittmotor.elf', import.meta.url))));
  sim.setSpeed(1);
  let now = Date.now() + 1;
  const steps: number[] = [];
  let lastT = 0;
  for (let k = 0; k < 4; k++) {
    assert.equal(sim.sceneCmd('nextStep'), true);
    assert.equal(sim.snapshot().state, 'running', 'Knopf startet aus der Pause');
    let guard = 0;
    while (sim.snapshot().state === 'running' && guard++ < 100000) { now += 4; sim.tick(now, 5000); }
    const s = sim.snapshot();
    const v = s.scene as StepperView;
    assert.equal(s.state, 'paused');
    assert.match(s.message, /^Nach dem Schritt angehalten \(Spule A[+− ]/);
    assert.equal(v.moving, false, 'Rotor steht beim Anhalten');
    assert.ok(s.simSeconds > lastT);
    lastT = s.simSeconds;
    steps.push(v.steps);
  }
  // loesung_schrittmotor.cpp: Schritte alle 300 ms vorwärts → je Klick genau ein Schritt weiter
  assert.deepEqual(steps, [1, 2, 3, 4]);
  // ohne Klick läuft die Szene normal (kein Haltewunsch)
  sim.start();
  for (let i = 0; i < 200; i++) { now += 16; sim.tick(now, 5000); }
  assert.equal(sim.snapshot().state, 'running');
});
