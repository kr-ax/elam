import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CortexM0Plus, createStm32c031Bus, attachStm32c031Flash, STM32C031_FLASH,
  attachCortexM0PlusSystem, attachStm32c031Crc, STM32C031_CRC, attachStm32c031Gpio, STM32C031_GPIO,
  EXC_SYSTICK, EXC_IRQ_BASE,
} from '../src/index.ts';

function machine() {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  return { bus, cpu };
}

test('FLASH_ACR: Latenz/Prefetch/ICache schreib- und lesbar, andere Register inaktiv', () => {
  const { bus } = machine();
  const flash = attachStm32c031Flash(bus);
  assert.equal(bus.read32(STM32C031_FLASH.BASE), STM32C031_FLASH.ACR_RESET);
  bus.write32(STM32C031_FLASH.BASE, 0x0000_0701);
  assert.equal(flash.acr & 7, 1);
  assert.equal(bus.read32(STM32C031_FLASH.BASE + STM32C031_FLASH.SR), 0, 'nie busy');
  bus.write32(STM32C031_FLASH.BASE, 0x0000_0800 | 1); // ICRST löscht sich selbst
  assert.equal(bus.read32(STM32C031_FLASH.BASE) & 0x800, 0);
});

test('SysTick: zählt Zyklen, setzt COUNTFLAG und pended die Ausnahme bei TICKINT', () => {
  const { bus, cpu } = machine();
  attachCortexM0PlusSystem(bus, cpu);
  bus.write32(0xe000_e014, 99); // LOAD
  bus.write32(0xe000_e018, 0); // VAL löschen
  bus.write32(0xe000_e010, 0b111); // ENABLE | TICKINT | CLKSOURCE (HCLK)
  for (const t of cpu.tickers) t(50);
  assert.equal(cpu.pending.has(EXC_SYSTICK), false);
  for (const t of cpu.tickers) t(60);
  assert.equal(cpu.pending.has(EXC_SYSTICK), true);
  assert.equal((bus.read32(0xe000_e010) >>> 16) & 1, 1, 'COUNTFLAG');
  assert.equal((bus.read32(0xe000_e010) >>> 16) & 1, 0, 'COUNTFLAG löscht sich beim Lesen');
});

test('SysTick ohne TICKINT pended nicht; ohne ENABLE zählt nichts', () => {
  const { bus, cpu } = machine();
  attachCortexM0PlusSystem(bus, cpu);
  bus.write32(0xe000_e014, 9);
  for (const t of cpu.tickers) t(100);
  assert.equal(bus.read32(0xe000_e018), 0);
  bus.write32(0xe000_e010, 1);
  for (const t of cpu.tickers) t(100);
  assert.equal(cpu.pending.size, 0);
  assert.equal((bus.read32(0xe000_e010) >>> 16) & 1, 1);
});

test('NVIC: Aktivierung, Priorität und raise()', () => {
  const { bus, cpu } = machine();
  const sys = attachCortexM0PlusSystem(bus, cpu);
  sys.raise(3);
  assert.equal(cpu.pending.has(EXC_IRQ_BASE + 3), false, 'nicht aktiviert');
  bus.write32(0xe000_e100, 1 << 3);
  assert.equal(sys.irqEnabled, 1 << 3);
  sys.raise(3);
  assert.equal(cpu.pending.has(EXC_IRQ_BASE + 3), true);
  bus.write32(0xe000_e400, 0xff80_40c0);
  assert.equal(bus.read32(0xe000_e400), 0xc080_40c0);
  assert.equal(cpu.priorities.get(EXC_IRQ_BASE + 0), 0xc0);
  bus.write32(0xe000_ed20, 0xff00_0000);
  assert.equal(cpu.priorities.get(EXC_SYSTICK), 0xc0);
});

test('CRC-32/MPEG-2 von "123456789" mit Byte-Zugriffen', () => {
  const { bus } = machine();
  attachStm32c031Crc(bus);
  for (const ch of '123456789') bus.write8(STM32C031_CRC.BASE, ch.charCodeAt(0));
  assert.equal(bus.read32(STM32C031_CRC.BASE), 0x0376_e6e7);
});

test('CRC-32 (Ethernet) mit REV_IN/REV_OUT ergibt ~0xCBF43926 (Hardware hat kein Final-XOR)', () => {
  const { bus } = machine();
  attachStm32c031Crc(bus);
  bus.write32(STM32C031_CRC.BASE + 0x08, (0b01 << 5) | (1 << 7) | 1);
  for (const ch of '123456789') bus.write8(STM32C031_CRC.BASE, ch.charCodeAt(0));
  assert.equal(bus.read32(STM32C031_CRC.BASE), (~0xcbf4_3926) >>> 0);
});

test('CRC-16 (XMODEM, Poly 0x1021, Init 0) von "123456789" = 0x31C3', () => {
  const { bus } = machine();
  attachStm32c031Crc(bus);
  bus.write32(STM32C031_CRC.BASE + 0x10, 0);
  bus.write32(STM32C031_CRC.BASE + 0x14, 0x1021);
  bus.write32(STM32C031_CRC.BASE + 0x08, (0b01 << 3) | 1);
  for (const ch of '123456789') bus.write8(STM32C031_CRC.BASE, ch.charCodeAt(0));
  assert.equal(bus.read32(STM32C031_CRC.BASE), 0x31c3);
});

test('RCC: HSE/HSI werden sofort bereit, SWS folgt SW', () => {
  const { bus } = machine();
  attachStm32c031Gpio(bus);
  const R = STM32C031_GPIO.RCC_BASE;
  assert.equal(bus.read32(R) & (1 << 10), 1 << 10, 'HSIRDY im Reset');
  bus.write32(R, bus.read32(R) | (1 << 16));
  assert.equal((bus.read32(R) >>> 17) & 1, 1, 'HSERDY');
  bus.write32(R + 8, 1);
  assert.equal((bus.read32(R + 8) >>> 3) & 7, 1, 'SWS = HSE');
});
