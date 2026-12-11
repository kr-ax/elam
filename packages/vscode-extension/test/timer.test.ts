import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';

const elf = new URL('../../core/test/fixtures/timer-ampel-tim3.elf', import.meta.url);

test('Echte ELF HardwareTimer TIM3 (Ampel + 7-Segment): Register, Periode, Interrupts, Ampelfolge, schneller als Echtzeit', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(elf)));
  sim.setSpeed(1);
  sim.setTimerView(true);
  sim.start();
  let now = Date.now() + 1;
  const changes: Array<[number, string]> = [];
  let prev = '';
  const t0 = performance.now();
  for (let i = 0; i < 27_000 / 16; i++) {
    now += 16; sim.tick(now, 5000);
    const s = sim.snapshot();
    const lamp = ['PA11', 'PA2', 'PA13'].filter((p) => s.outputs[p]).join('+');
    if (lamp !== prev) { changes.push([s.simSeconds, lamp]); prev = lamp; }
  }
  const wall = performance.now() - t0;
  const s = sim.snapshot();
  assert.equal(s.state, 'running', s.message);
  const t = s.timers!.find((x) => x.name === 'TIM3')!;
  // setPrescaleFactor(48000 - 1) und setOverflow(1000 - 1): Arduino zieht selbst 1 ab
  assert.equal(t.psc, 47998);
  assert.equal(t.arr, 998);
  assert.equal(t.irq, 16);
  assert.equal(t.handler, 'TIM3_IRQHandler');
  assert.ok(t.nvicEnabled && t.cen && (t.dier & 1) === 1);
  const per = t.updateCycles.slice(1).map((c, i) => c - t.updateCycles[i]);
  assert.ok(per.every((p) => p === 47_999 * 999), `Periode ${per}`);
  assert.ok(t.isrEntries >= 26 && t.isrEntries <= 28, `ISR ${t.isrEntries}`);
  assert.equal(s.timers!.filter((x) => x.touched).map((x) => x.name).join(), 'TIM3');
  // Ampel: rot 5, gelb 2, grün 5, gelb 1 Überlauf
  const T = 47_999 * 999 / 48e6;
  const seq = changes.map(([, l]) => l);
  assert.deepEqual(seq.slice(0, 5), ['PA11', 'PA2', 'PA13', 'PA2', 'PA11']);
  const at = changes.map(([x]) => x);
  const near = (a: number, b: number) => Math.abs(a - b) < 0.02;
  assert.ok(near(at[1], 5 * T) && near(at[2], 7 * T) && near(at[3], 12 * T) && near(at[4], 13 * T), `Zeiten ${at.slice(0, 5)}`);
  assert.ok(wall < 10_000, `27 s Simulation dauerten ${wall.toFixed(0)} ms (Warteschleife wird übersprungen)`);
});
