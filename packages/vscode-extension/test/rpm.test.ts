// Szenario „Drehzahlmessung mit Capture-Compare“ (seit 0.13.0): echte ELF test-capture.elf (main_test_capture.cpp,
// HardwareTimer TIM3, Vorteiler 4800, Input Capture steigend an PB4). Δ = 600000 / n Zählschritte (0,1 ms).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import type { RpmView } from '../src/scenes/rpm.ts';

const HZ = 48_000_000;

/** läuft `s` Sekunden ab dem aktuellen Stand (relativ: unabhängig davon, wie weit ein tick überschießt) */
function runTo(sim: Simulator, s: number): void {
  let now = Date.now();
  const end = sim.snapshot().cycles + s * HZ;
  while (sim.snapshot().cycles < end) { now += 16; sim.tick(now, 5); assert.equal(sim.getState(), 'running'); }
}

test('Echte ELF test-capture.elf: Δ zwischen zwei Erfassungen passt zur Drehzahl (1500, 3000, 300 1/min)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-capture.elf', import.meta.url))));
  sim.setScene('rpm');
  sim.setSpeed(Infinity);
  sim.start();
  const delta = (): number => { const v = sim.snapshot().scene as RpmView; return ((v.ccrNew ?? 0) - (v.ccrOld ?? 0) + 0x10000) % 0x10000; };
  runTo(sim, 0.5);
  assert.equal(delta(), 400);
  sim.sceneParam('rpm', 3000);
  runTo(sim, 0.1);
  assert.equal(delta(), 200);
  sim.sceneParam('rpm', 300);
  runTo(sim, 1.2);   // 2 Erfassungen (0,4 s) + nächste Ausgabe (alle 0,5 s)
  assert.equal(delta(), 2000);
  const v = sim.snapshot().scene as RpmView;
  assert.ok(v.tim && v.tim.input && v.tim.psc === 4799, 'TIM3: Kanal 1 Eingang, PSC 4799');
  const text = String.fromCharCode(...(sim.snapshot() as any).console.items.map((i: number[]) => i[2]));
  assert.match(text, /Delta=400 {2}Drehzahl=1500 1\/min/);
  assert.match(text, /Delta=2000 {2}Drehzahl=300 1\/min/);
});
