// Szenario „Meldeleuchten mit Schieberegister (SPI)“ (seit 0.13.0): SPI1 als Master + 74HC595 aus den Pinflanken,
// echte ELF test-spi.elf (main_test_spi.cpp: 0x01, 0x02 … 0x80, 0xA5, 0x00 je 1 s, RCLK an PB0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import type { ShiftRegView } from '../src/scenes/shiftreg.ts';

test('Echte ELF test-spi.elf: 74HC595 übernimmt 0x01, 0x02, 0x04, 0x08 … 0xA5, 0x00; SPI-Takt 750 kHz', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-spi.elf', import.meta.url))));
  sim.setScene('shiftreg');
  sim.setSpeed(1);   // mit „max“ sprang der Lauf auf einem schnellen Rechner über ganze Sekunden, der Test war dann manchmal rot (bis 0.32.0)
  sim.start();
  let now = 0;
  const seen: number[] = [];
  for (let t = 0.5; t < 10; t += 1) {
    while (sim.snapshot().cycles < t * 48e6) { now += 16; sim.tick(now, 5000); assert.equal(sim.getState(), 'running'); }
    seen.push((sim.snapshot().scene as ShiftRegView).out);
  }
  assert.deepEqual(seen, [0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0xa5, 0x00]);
  const spi = (sim as any).spi;
  assert.equal(spi.bitCycles(), 64);
  assert.equal(spi.framesTotal, 10);
});
