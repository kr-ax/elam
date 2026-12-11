import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CortexM0Plus, createStm32c031Bus } from '../src/index.ts';
import { attachStm32c031Gpio, STM32C031_GPIO } from '../src/stm32c031-gpio.ts';

const { RCC_BASE, RCC_GPIOAEN, RCC_IOPENR, RCC_IOPRSTR, GPIOA_BASE, GPIOA_MODER, GPIOA_ODR, GPIOA_BSRR, LED_PIN } = STM32C031_GPIO;

function newGpio() {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  return { bus, gpio };
}

function configureLedOutput(bus: ReturnType<typeof createStm32c031Bus>): void {
  bus.write32(RCC_BASE + RCC_IOPENR, RCC_GPIOAEN);
  bus.write32(GPIOA_BASE + GPIOA_MODER, 0b01 << (LED_PIN * 2));
}

test('GPIOA bleibt ohne RCC-Takt im Reset-Zustand', () => {
  const { bus, gpio } = newGpio();
  bus.write32(GPIOA_BASE + GPIOA_MODER, 0b01 << (LED_PIN * 2));
  bus.write32(GPIOA_BASE + GPIOA_BSRR, 1 << LED_PIN);
  assert.equal(bus.read32(GPIOA_BASE + GPIOA_ODR), 0);
  assert.equal(gpio.ledOn, false);
});

test('RCC aktiviert GPIOA; BSRR schaltet PA5 ein und aus', () => {
  const { bus, gpio } = newGpio();
  configureLedOutput(bus);
  assert.equal(bus.read32(RCC_BASE + RCC_IOPENR) & RCC_GPIOAEN, RCC_GPIOAEN);

  bus.write32(GPIOA_BASE + GPIOA_BSRR, 1 << LED_PIN);
  assert.equal(gpio.ledOn, true);
  assert.equal(bus.read32(GPIOA_BASE + GPIOA_ODR) & (1 << LED_PIN), 1 << LED_PIN);
  assert.equal(bus.read32(GPIOA_BASE + 0x10) & (1 << LED_PIN), 1 << LED_PIN); // IDR spiegelt den Ausgang

  bus.write32(GPIOA_BASE + GPIOA_BSRR, 1 << (LED_PIN + 16));
  assert.equal(gpio.ledOn, false);
  assert.equal(bus.read32(GPIOA_BASE + GPIOA_ODR) & (1 << LED_PIN), 0);
});

test('ODR-Schreiben und RCC-GPIOA-Reset aktualisieren den LED-Zustand', () => {
  const { bus, gpio } = newGpio();
  configureLedOutput(bus);
  bus.write32(GPIOA_BASE + GPIOA_ODR, 1 << LED_PIN);
  assert.equal(gpio.ledOn, true);

  bus.write32(RCC_BASE + RCC_IOPRSTR, RCC_GPIOAEN);
  assert.equal(gpio.ledOn, false);
  assert.equal(bus.read32(GPIOA_BASE + GPIOA_ODR), 0);
});

test('Cortex-M0+ STR-Befehl schaltet über den Bus die LED an PA5', () => {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  configureLedOutput(bus);

  const flash = 0x0800_0000;
  const vectors = new Uint8Array(8);
  const vectorView = new DataView(vectors.buffer);
  vectorView.setUint32(0, 0x2000_3000, true);
  vectorView.setUint32(4, flash + 0x101, true);
  bus.load(flash, vectors);
  // Thumb: STR r1,[r0] (0x6001), BKPT #0 (0xbe00), little-endian.
  bus.load(flash + 0x100, Uint8Array.from([0x01, 0x60, 0x00, 0xbe]));

  const cpu = new CortexM0Plus(bus);
  cpu.reset();
  cpu.r[0] = GPIOA_BASE + GPIOA_BSRR;
  cpu.r[1] = 1 << LED_PIN;
  assert.equal(cpu.run(10), 'bkpt');
  assert.equal(gpio.ledOn, true);
});
