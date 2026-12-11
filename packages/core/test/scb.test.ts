import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CortexM0Plus, createStm32c031Bus } from '../src/index.ts';
import { attachStm32c031ScbVtor, STM32C031_SCB_VTOR } from '../src/stm32c031-scb.ts';

test('SCB->VTOR liest und schreibt die ausgerichtete Vektortabellenadresse', () => {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  attachStm32c031ScbVtor(bus, cpu);

  bus.write32(STM32C031_SCB_VTOR, 0x0800_0103);
  assert.equal(cpu.vtor, 0x0800_0100, 'VTOR ist auf 128 Byte ausgerichtet');
  assert.equal(bus.read32(STM32C031_SCB_VTOR), 0x0800_0100);
});

test('CPU-Reset liest Vektortabelle über den gesetzten VTOR', () => {
  const bus = createStm32c031Bus();
  const vectorsBase = 0x0800_0100;
  const vectors = new Uint8Array(8);
  const view = new DataView(vectors.buffer);
  view.setUint32(0, 0x2000_3000, true);
  view.setUint32(4, 0x0800_0201, true);
  bus.load(vectorsBase, vectors);

  const cpu = new CortexM0Plus(bus);
  attachStm32c031ScbVtor(bus, cpu);
  bus.write32(STM32C031_SCB_VTOR, vectorsBase);
  cpu.reset();

  assert.equal(cpu.sp, 0x2000_3000);
  assert.equal(cpu.pc, 0x0800_0200);
});
