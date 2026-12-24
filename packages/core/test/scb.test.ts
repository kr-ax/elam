import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CortexM0Plus, attachCortexM0PlusSystem, createStm32c031Bus } from '../src/index.ts';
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

test('ICSR gegen ein Modell: anstehende Ausnahmen, höchste Priorität, Setzen und Löschen, Byte- und Halbwortzugriffe (ARMv6-M B3.2.4, seit 0.31.1)', () => {
  let z = 12; const zz = (n: number): number => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return Math.floor((z / 2 ** 32) * n); };
  const ICSR = 0xe000_ed04;
  for (let lauf = 0; lauf < 60; lauf++) {
    const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus), da = new Set<number>(), prio = new Map<number, number>([[2, -2]]);
    attachCortexM0PlusSystem(bus, cpu); attachStm32c031ScbVtor(bus, cpu, () => assert.fail('kein Neustart'));
    bus.write32(0xe000_e100, 0xffff_ffff);                                                        // alle 32 Interrupts frei
    for (let k = 0; k < 40; k++) {
      const was = zz(7), i = zz(32), p = zz(4) << 6;
      if (was === 0) { bus.write8(0xe000_e400 + i, p); prio.set(16 + i, p); }
      else if (was === 1) { const e = zz(2) ? 15 : 14; bus.write8(e === 15 ? 0xe000_ed23 : 0xe000_ed22, p); prio.set(e, p); }
      else if (was === 2) { bus.write32(0xe000_e200, (1 << i) >>> 0); da.add(16 + i); }
      else if (was === 3) { bus.write32(0xe000_e280, (1 << i) >>> 0); da.delete(16 + i); }
      else if (was === 4) { const w = zz(3) << 27 >>> 0, v = zz(3) << 25 >>> 0; bus.write32(ICSR, (w | v) >>> 0); if (w >>> 28) da.add(14); else if (w) da.delete(14); if (v >>> 26) da.add(15); else if (v) da.delete(15); }
      else if (was === 5) { bus.write16(ICSR + 2, 1 << 10); da.add(15); }                           // PENDSTSET als oberes Halbwort
      else if (zz(8) === 0) { bus.write8(ICSR + 3, 0x80); da.add(2); }                              // NMIPENDSET als oberstes Byte
      const next = [...da].sort((a, b) => (prio.get(a) ?? 0) - (prio.get(b) ?? 0) || a - b)[0] ?? 0;
      const soll = ((da.has(2) ? 1 << 31 : 0) | (da.has(14) ? 1 << 28 : 0) | (da.has(15) ? 1 << 26 : 0) | ([...da].some((e) => e >= 16) ? 1 << 22 : 0) | (next << 12)) >>> 0;
      assert.equal(bus.read32(ICSR).toString(16), soll.toString(16), `Lauf ${lauf}, Schritt ${k}`);
      assert.deepEqual([0, 1, 2, 3].map((b) => bus.read8(ICSR + b)), [0, 8, 16, 24].map((b) => (soll >>> b) & 0xff)); assert.equal(bus.read16(ICSR + 2), soll >>> 16);
    }
  }
});

test('SCB: SCR, CCR und AIRCR lesen; nur der Schlüssel 0x05FA mit SYSRESETREQ startet neu; ein Reset löscht SCR und VTOR', () => {
  const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus); let neu = 0; const scb = attachStm32c031ScbVtor(bus, cpu, () => { neu++; });
  const AIRCR = 0xe000_ed0c, SCR = 0xe000_ed10, CCR = 0xe000_ed14;
  assert.deepEqual([AIRCR, SCR, CCR].map((a) => bus.read32(a)), [0xfa05_0000, 0, 0x208]); assert.equal(bus.read16(AIRCR + 2), 0xfa05); assert.equal(bus.read8(CCR + 1), 2);
  for (const v of [0x05fa_0000, 0x05fb_0004, 0x04fa_0004, 0xfa05_0004, 4]) bus.write32(AIRCR, v);
  bus.write16(AIRCR, 4); assert.equal(neu, 0, 'falscher Schlüssel oder kein SYSRESETREQ'); bus.write32(AIRCR, 0x05fa_0004); assert.equal(neu, 1);
  for (const v of [2, 4, 0x10, 0x16, 0]) { bus.write32(SCR, 0xffff_ffe9 | v); assert.equal(bus.read32(SCR), v); assert.deepEqual([cpu.sleepOnExit, cpu.sleepDeep], [(v & 2) !== 0, (v & 4) !== 0]); }
  bus.write32(SCR, 0x16); bus.write32(0xe000_ed08, 0x0800_4080); assert.equal(cpu.vtor, 0x0800_4080);
  scb.reset(); assert.deepEqual([bus.read32(SCR), cpu.vtor, cpu.sleepOnExit, cpu.sleepDeep], [0, 0, false, false]);
});
