// Seit 0.18.0: Der Beispielcode „Halbschritt programmieren“ (HALFSTEP_CODE in der Beschreibung des Schrittmotors)
// ist mit PlatformIO + STM32duino-Core 3.1.0 gebaut (test/fixtures/partinfo/halbschritt.elf) und dreht den Rotor in Machinula
// in 45°-Schritten (8 Zustände je Umdrehung).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../src/simulator.ts';
import { HALFSTEP, HALFSTEP_CODE, stepperInfo } from '../src/scenarios.ts';
import type { StepperView } from '../src/scenes/stepper.ts';

test('Beschreibung: Halbschritt-Tabelle, Vergleich und Code', () => {
  const inf = stepperInfo();
  assert.equal(inf.tables?.[0].rows.length, 8);
  assert.deepEqual(inf.tables?.[0].rows[1], ['1', '1', '0', '1', '0', 'A+ B+', '45°']);
  assert.ok(inf.tables?.[1].rows.some((r) => r[0] === 'Zustände je Folge' && r[1] === '4' && r[2] === '8'));
  assert.equal(inf.code?.text, HALFSTEP_CODE);
  for (const r of HALFSTEP) assert.ok(HALFSTEP_CODE.includes(`{${r.join(', ')}}`), 'Code enthält ' + r.join(''));
});

test('halbschritt.elf: Rotor läuft 0°, 45°, 90° … im Halbsekundentakt', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'partinfo', 'halbschritt.elf'))));
  sim.setScene('stepper'); sim.setSpeed(1); sim.start();
  let now = Date.now() + 1;
  const angles: number[] = [];
  for (let k = 0; k < 9; k++) {
    while (sim.snapshot().simSeconds < 0.4 + k * 0.5) { now += 4; sim.tick(now, 5000); }
    angles.push(((sim.snapshot().scene as StepperView).rotor % 360 + 360) % 360);
  }
  assert.deepEqual(angles, [0, 45, 90, 135, 180, 225, 270, 315, 0], angles.join(' '));
});
