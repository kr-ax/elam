import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor,
  attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc,
} from '../src/index.ts';

const fixture = new URL('./fixtures/nucleo-c031c6-pa5.elf', import.meta.url);

test('PlatformIO-Firmware (HAL-Startup) schaltet PA5 ein, ohne HardFault', { skip: !existsSync(fixture) }, () => {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus);
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(fixture)));
  cpu.reset();
  let faulted = false;
  for (let i = 0; i < 300_000 && !gpio.ledOn; i++) {
    cpu.step();
    if (cpu.ipsr === 3) { faulted = true; break; }
  }
  assert.equal(faulted, false, 'kein HardFault');
  assert.equal(gpio.ledOn, true, 'PA5 ist an');
  // LED bleibt an
  for (let i = 0; i < 200_000; i++) cpu.step();
  assert.equal(gpio.ledOn, true);
  assert.equal(cpu.ipsr === 3, false);
});

const blink = new URL('./fixtures/nucleo-c031c6-blink.elf', import.meta.url);

test('Blink-Firmware (delay(500) via SysTick): PA5 wechselt etwa alle 500 ms bei 48 MHz', { skip: !existsSync(blink) }, () => {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus);
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(blink)));
  cpu.reset();
  const edges: Array<{ cycles: number; on: boolean }> = [];
  let prev = gpio.ledOn;
  while (cpu.cycles < 75_000_000 && edges.length < 4) {
    cpu.step();
    assert.notEqual(cpu.ipsr, 3, 'kein HardFault');
    if (gpio.ledOn !== prev) { prev = gpio.ledOn; edges.push({ cycles: cpu.cycles, on: prev }); }
  }
  assert.deepEqual(edges.map((e) => e.on), [true, false, true, false]);
  for (let i = 1; i < edges.length; i++) {
    const ms = (edges[i].cycles - edges[i - 1].cycles) / 48_000;
    assert.ok(Math.abs(ms - 500) < 5, `Intervall ${i}: ${ms} ms`);
  }
});
