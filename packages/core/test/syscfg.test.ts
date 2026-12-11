/**
 * SYSCFG nach RM0490 Rev 6, Kapitel 9. Adressen, Resetwerte und Bitlagen sind absichtlich als
 * Literale aus dem Handbuch eingetragen (nicht aus den Konstanten des Modells).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor,
  attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc, attachStm32c031Syscfg,
} from '../src/index.ts';

const SYSCFG = 0x4001_0000;
const APBENR2 = 0x4002_1000 + 0x40; // RM0490 6.4.15
const SYSCFGEN = 1;

function setup(clock = true) {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  const syscfg = attachStm32c031Syscfg(bus, gpio);
  if (clock) bus.write32(APBENR2, SYSCFGEN);
  return { bus, gpio, syscfg };
}

test('RM0490 9.1: Resetwerte CFGR1 (0x00), CFGR2 (0x18), CFGR3 (0x3C) sind 0', () => {
  const { bus } = setup();
  assert.equal(bus.read32(SYSCFG + 0x00), 0);
  assert.equal(bus.read32(SYSCFG + 0x18), 0);
  assert.equal(bus.read32(SYSCFG + 0x3c), 0);
});

test('RM0490 9.1.1: PA11_RMP = Bit 3, PA12_RMP = Bit 4 in SYSCFG_CFGR1 (nicht in CFGR2)', () => {
  const { bus, syscfg } = setup();
  bus.write32(SYSCFG, 1 << 3);
  assert.equal(bus.read32(SYSCFG), 0b1000);
  assert.equal(syscfg.pa11Remapped, true);
  assert.equal(syscfg.pa12Remapped, false);
  bus.write32(SYSCFG, 1 << 4);
  assert.equal(syscfg.pa11Remapped, false);
  assert.equal(syscfg.pa12Remapped, true);
  assert.equal(bus.read32(SYSCFG + 0x18), 0, 'CFGR2 bleibt unberührt');
});

test('RM0490 9.1.1: reservierte CFGR1-Bits lesen 0; MEM_MODE, IR, Fm+-Bits sind schreibbar', () => {
  const { bus } = setup();
  bus.write32(SYSCFG, 0xffff_ffff);
  assert.equal(bus.read32(SYSCFG), 0x01df_00fb);
  bus.write32(SYSCFG, 0);
  bus.write32(SYSCFG, 0b11);
  assert.equal(bus.read32(SYSCFG), 0b11);
});

test('RM0490 9.1.2: LOCKUP_LOCK (CFGR2 Bit 0) setzbar, nur durch Reset löschbar', () => {
  const { bus, syscfg } = setup();
  bus.write32(SYSCFG + 0x18, 0xffff_fffe);
  assert.equal(bus.read32(SYSCFG + 0x18), 0);
  bus.write32(SYSCFG + 0x18, 1);
  assert.equal(bus.read32(SYSCFG + 0x18), 1);
  bus.write32(SYSCFG + 0x18, 0);
  assert.equal(bus.read32(SYSCFG + 0x18), 1);
  syscfg.reset();
  assert.equal(bus.read32(SYSCFG + 0x18), 0);
});

test('RM0490 9.1.3: CFGR3 (PINMUX) ist beim STM32C031 ohne gültige Felder', () => {
  const { bus } = setup();
  bus.write32(SYSCFG + 0x3c, 0xffff);
  assert.equal(bus.read32(SYSCFG + 0x3c), 0);
});

test('RM0490 9.1.4ff: ITLINE0–31 (0x80–0xFC) nur lesbar, kein Busfehler', () => {
  const { bus } = setup();
  for (let off = 0x80; off <= 0xfc; off += 4) {
    bus.write32(SYSCFG + off, 0xffff_ffff);
    assert.equal(bus.read32(SYSCFG + off), 0, `ITLINE bei 0x${off.toString(16)}`);
  }
});

test('Byte- und Halbwortzugriffe auf CFGR1', () => {
  const { bus } = setup();
  bus.write8(SYSCFG, 0b1000);
  assert.equal(bus.read32(SYSCFG), 0b1000);
  bus.write16(SYSCFG + 2, 0x0010);
  assert.equal(bus.read32(SYSCFG), 0x0010_0008);
});

test('Gestoppter SYSCFG-Takt: Lesen 0, Schreiben ignoriert (Modellannahme)', () => {
  const { bus } = setup(false);
  bus.write32(SYSCFG, 1 << 3);
  bus.write32(APBENR2, SYSCFGEN);
  assert.equal(bus.read32(SYSCFG), 0, 'Schreiben bei gestopptem Takt ging verloren');
  bus.write32(SYSCFG, 1 << 3);
  bus.write32(APBENR2, 0);
  assert.equal(bus.read32(SYSCFG), 0);
  bus.write32(APBENR2, SYSCFGEN);
  assert.equal(bus.read32(SYSCFG), 1 << 3, 'Wert blieb gespeichert');
});

test('unmodelledEffects meldet gesetzte, aber nicht umgesetzte Bits', () => {
  const { bus, syscfg } = setup();
  assert.deepEqual(syscfg.unmodelledEffects(), []);
  bus.write32(SYSCFG, (1 << 3) | 0b11);
  const notes = syscfg.unmodelledEffects().join(' | ');
  assert.match(notes, /PA11_RMP/);
  assert.match(notes, /MEM_MODE/);
  assert.doesNotMatch(notes, /PA12_RMP/);
});

const ampel = new URL('./fixtures/ampel-pa11-pa2-pa13.elf', import.meta.url);

test('Regression: Ampel-Firmware läuft ohne HardFault und ohne nicht abgebildeten Zugriff bis loop()', { skip: !existsSync(ampel) }, () => {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus);
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  attachStm32c031Syscfg(bus, gpio);
  const b = bus as unknown as { find: (a: number, s: number) => unknown };
  const orig = b.find.bind(bus);
  const unmapped: string[] = [];
  b.find = (addr: number, size: number) => {
    try { return orig(addr, size); } catch (e) { unmapped.push('0x' + (addr >>> 0).toString(16)); throw e; }
  };
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(ampel)));
  cpu.fastForward = true;
  cpu.reset();
  let faulted = false;
  const t: Record<string, number> = {};
  const mark = (key: string, cond: boolean, after = 0): void => {
    if (cond && t[key] === undefined && cpu.cycles / 48e6 > after) t[key] = cpu.cycles / 48e6;
  };
  while (cpu.cycles < 48e6 * 14) {
    cpu.run(1);
    if (cpu.ipsr === 3) { faulted = true; break; }
    const red = gpio.pinLevel('A', 11), yellow = gpio.pinLevel('A', 2), green = gpio.pinLevel('A', 13);
    mark('rot1', red && !yellow && !green);
    mark('gelb1', yellow && !red && !green, 4);
    mark('gruen', green && !red && !yellow, 6);
    mark('gelb2', yellow && !red && !green, 11);
    mark('rot2', red && !yellow && !green, 12.5);
  }
  assert.equal(faulted, false, 'kein HardFault');
  assert.deepEqual(unmapped, []);
  const near = (a: number, x: number): boolean => Math.abs(a - x) < 0.01;
  assert.ok(t.rot1 < 0.01);
  assert.ok(near(t.gelb1, 5), `Gelb ${t.gelb1}`);
  assert.ok(near(t.gruen, 7), `Grün ${t.gruen}`);
  assert.ok(near(t.gelb2, 12), `Gelb ${t.gelb2}`);
  assert.ok(near(t.rot2, 13), `Rot ${t.rot2}`);
});
