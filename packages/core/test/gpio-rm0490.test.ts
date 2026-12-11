/**
 * Konformitätstests gegen RM0490 Rev 6. Alle Zahlen sind hier absichtlich als Literale aus dem
 * Referenzhandbuch eingetragen (nicht aus den Konstanten des Modells), damit ein Tippfehler im
 * Modell auffällt.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus } from '../src/index.ts';
import { attachStm32c031Gpio } from '../src/stm32c031-gpio.ts';

const RCC = 0x4002_1000;
const A = 0x5000_0000;

function setup() {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  bus.write32(RCC + 0x34, 0b10_1111);
  return { bus, gpio };
}

test('RM0490 Tab. 31 / 6.4: RCC_IOPRSTR liegt bei 0x24, RCC_IOPENR bei 0x34, RCC_AHBRSTR (0x28) setzt keinen Port zurück', () => {
  const { bus } = setup();
  bus.write32(A + 0x14, 0x20); // ODR
  bus.write32(RCC + 0x28, 0xffff_ffff); // AHBRSTR: darf GPIO nicht berühren
  assert.equal(bus.read32(A + 0x14), 0x20);
  bus.write32(RCC + 0x24, 1); // IOPRSTR: GPIOARST
  assert.equal(bus.read32(A + 0x14), 0);
});

test('RM0490 6.4.1: RCC_CR Reset-Wert 0x0000 1540', () => {
  const bus = createStm32c031Bus();
  attachStm32c031Gpio(bus);
  assert.equal(bus.read32(RCC + 0x00), 0x0000_1540);
});

test('RM0490 8.5.x: Reset-Werte aller Register (Port A und Port B)', () => {
  const { bus } = setup();
  const expectA = { 0x00: 0xebff_ffff, 0x04: 0, 0x08: 0x0c00_0000, 0x0c: 0x2400_0000, 0x14: 0, 0x1c: 0, 0x20: 0, 0x24: 0 };
  for (const [off, v] of Object.entries(expectA)) assert.equal(bus.read32(A + Number(off)), v, `GPIOA+0x${Number(off).toString(16)}`);
  const B = 0x5000_0400;
  const expectB = { 0x00: 0xffff_ffff, 0x04: 0, 0x08: 0, 0x0c: 0, 0x14: 0, 0x1c: 0, 0x20: 0, 0x24: 0 };
  for (const [off, v] of Object.entries(expectB)) assert.equal(bus.read32(B + Number(off)), v, `GPIOB+0x${Number(off).toString(16)}`);
});

test('RM0490 8.5.x: Reservierte Bits von OTYPER/ODR/IDR [31:16] lesen 0; BSRR/BRR lesen 0', () => {
  const { bus } = setup();
  bus.write32(A + 0x04, 0xffff_ffff);
  bus.write32(A + 0x14, 0xffff_ffff);
  assert.equal(bus.read32(A + 0x04), 0xffff);
  assert.equal(bus.read32(A + 0x14), 0xffff);
  assert.equal(bus.read32(A + 0x10) >>> 16, 0);
  assert.equal(bus.read32(A + 0x18), 0);
  assert.equal(bus.read32(A + 0x28), 0);
});

test('RM0490 8.3.5: BSRR – gleichzeitiges BSy/BRy: Setzen gewinnt', () => {
  const { bus } = setup();
  bus.write32(A + 0x18, (1 << 3) | (1 << 19));
  assert.equal(bus.read32(A + 0x14), 1 << 3);
  bus.write32(A + 0x18, 1 << 19);
  assert.equal(bus.read32(A + 0x14), 0);
});

test('RM0490 8.5: Halbwort- und Byte-Zugriffe auf BSRR/ODR/BRR', () => {
  const { bus } = setup();
  bus.write16(A + 0x18, 0x0021); // BS0, BS5
  assert.equal(bus.read32(A + 0x14), 0x21);
  bus.write16(A + 0x1a, 0x0001); // BR0 (obere Hälfte)
  assert.equal(bus.read32(A + 0x14), 0x20);
  bus.write8(A + 0x29, 0x80); // BRR Byte 1: BR15
  bus.write8(A + 0x15, 0x80); // ODR Byte 1: OD15
  assert.equal(bus.read32(A + 0x14), 0x8020);
  bus.write8(A + 0x29, 0x80);
  assert.equal(bus.read32(A + 0x14), 0x0020);
});

test('RM0490 8.5.8: LCKR – gültige Sperrfolge friert MODER/OTYPER/OSPEEDR/PUPDR/AFRL/AFRH der gewählten Pins ein', () => {
  const { bus } = setup();
  bus.write32(A + 0x00, 0x5555_5555);
  const mask = (1 << 5) | (1 << 9);
  bus.write32(A + 0x1c, 0x1_0000 | mask);
  bus.write32(A + 0x1c, mask);
  bus.write32(A + 0x1c, 0x1_0000 | mask);
  assert.equal(bus.read32(A + 0x1c), 0x1_0000 | mask);
  bus.write32(A + 0x00, 0xffff_ffff);
  // PA5 (Bits 11:10) und PA9 (Bits 19:18) bleiben 01, alle anderen Pins folgen
  assert.equal(bus.read32(A + 0x00), (0xffff_ffff & ~((3 << 10) | (3 << 18)) | (1 << 10) | (1 << 18)) >>> 0);
  bus.write32(A + 0x04, 0xffff);
  assert.equal(bus.read32(A + 0x04), 0xffff & ~mask);
  bus.write32(A + 0x20, 0xffff_ffff); // AFRL: PA5 = Bits 23:20 gesperrt
  assert.equal(bus.read32(A + 0x20), 0xff0f_ffff);
  bus.write32(A + 0x24, 0xffff_ffff); // AFRH: PA9 = Bits 7:4 gesperrt
  assert.equal(bus.read32(A + 0x24), 0xffff_ff0f);
  bus.write32(A + 0x14, 0xffff); // ODR bleibt beschreibbar
  assert.equal(bus.read32(A + 0x14), 0xffff);
  bus.write32(A + 0x1c, 0); // LCKR selbst eingefroren
  assert.equal(bus.read32(A + 0x1c), 0x1_0000 | mask);
});

test('RM0490 8.5.8: falsche Sperrfolge (anderer LCK-Wert / LCKK im 2. Schritt) sperrt nichts', () => {
  const { bus } = setup();
  bus.write32(A + 0x1c, 0x1_0000 | 0x20);
  bus.write32(A + 0x1c, 0x10); // anderer Wert -> Abbruch
  bus.write32(A + 0x1c, 0x1_0000 | 0x20);
  assert.equal(bus.read32(A + 0x1c) >>> 16, 0);
  bus.write32(A + 0x00, 0);
  assert.equal(bus.read32(A + 0x00), 0);

  bus.write32(A + 0x1c, 0x1_0000 | 0x20);
  bus.write32(A + 0x1c, 0x1_0000 | 0x20); // LCKK bleibt 1 -> Abbruch
  bus.write32(A + 0x1c, 0x1_0000 | 0x20);
  assert.equal(bus.read32(A + 0x1c) >>> 16, 0);
});

test('RM0490 8.5.8: Sperre wird nur von Port-Reset (IOPRSTR) gelöst, nicht von anderen Ports', () => {
  const { bus } = setup();
  const lock = (base: number, mask: number) => {
    bus.write32(base + 0x1c, 0x1_0000 | mask);
    bus.write32(base + 0x1c, mask);
    bus.write32(base + 0x1c, 0x1_0000 | mask);
  };
  lock(A, 0xffff);
  bus.write32(RCC + 0x24, 1 << 1); // Port B zurücksetzen
  assert.equal(bus.read32(A + 0x1c) >>> 16, 1);
  bus.write32(RCC + 0x24, 1);
  assert.equal(bus.read32(A + 0x1c), 0);
  bus.write32(A + 0x00, 0x1234_5678);
  assert.equal(bus.read32(A + 0x00), 0x1234_5678);
});

test('RM0490 6.4.12: IOPENR – Bit 4 und Bits 31:6 reserviert (lesen 0)', () => {
  const { bus } = setup();
  bus.write32(RCC + 0x34, 0xffff_ffff);
  assert.equal(bus.read32(RCC + 0x34), 0b10_1111);
});
