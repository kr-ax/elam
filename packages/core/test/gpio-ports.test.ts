import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus } from '../src/index.ts';
import { attachStm32c031Gpio, GPIO_PORTS, GPIO_REG, STM32C031_GPIO } from '../src/stm32c031-gpio.ts';
import { BusError } from '../src/bus.ts';

const { RCC_BASE, RCC_IOPENR, RCC_IOPRSTR } = STM32C031_GPIO;
const R = GPIO_REG;

function setup() {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  return { bus, gpio };
}
const base = (name: string) => GPIO_PORTS.find((p) => p.name === name)!.base;
const enable = (bus: ReturnType<typeof createStm32c031Bus>, bits: number) => bus.write32(RCC_BASE + RCC_IOPENR, bits);

test('Basisadressen und RCC-Bits entsprechen dem CMSIS-Header (A,B,C,D,F; kein E)', () => {
  assert.deepEqual(GPIO_PORTS.map((p) => [p.name, p.base, p.rccBit]), [
    ['A', 0x5000_0000, 0], ['B', 0x5000_0400, 1], ['C', 0x5000_0800, 2], ['D', 0x5000_0c00, 3], ['F', 0x5000_1400, 5],
  ]);
  const { bus } = setup();
  assert.throws(() => bus.read32(0x5000_1000), BusError); // GPIOE gibt es nicht
});

test('Reset-Werte: MODER A=0xEBFFFFFF, B/C/D/F=0xFFFFFFFF; PUPDR/OSPEEDR nur bei A ungleich 0', () => {
  const { bus } = setup();
  enable(bus, 0b10_1111);
  assert.equal(bus.read32(base('A') + R.MODER), 0xebff_ffff);
  assert.equal(bus.read32(base('A') + R.PUPDR), 0x2400_0000);
  assert.equal(bus.read32(base('A') + R.OSPEEDR), 0x0c00_0000);
  for (const n of ['B', 'C', 'D', 'F']) {
    assert.equal(bus.read32(base(n) + R.MODER), 0xffff_ffff, n);
    assert.equal(bus.read32(base(n) + R.PUPDR), 0, n);
    assert.equal(bus.read32(base(n) + R.OSPEEDR), 0, n);
  }
});

test('Jeder Port ist als Ausgang ansteuerbar: alle 16 Pins per MODER+BSRR, Pegel stimmt', () => {
  const { bus, gpio } = setup();
  enable(bus, 0b10_1111);
  for (const p of GPIO_PORTS) {
    bus.write32(p.base + R.MODER, 0x5555_5555); // alle Ausgang
    bus.write32(p.base + R.BSRR, 0xffff);
    assert.equal(bus.read32(p.base + R.ODR), 0xffff, p.name);
    assert.equal(bus.read32(p.base + R.IDR), 0xffff, p.name);
    for (let pin = 0; pin < 16; pin++) assert.equal(gpio.pinLevel(p.name, pin), true);
    bus.write32(p.base + R.BSRR, 0xffff << 16);
    assert.equal(bus.read32(p.base + R.ODR), 0, p.name);
    assert.equal(bus.read32(p.base + R.IDR), 0, p.name);
  }
});

test('Ports sind einzeln getaktet: ohne RCC-Bit ignorieren sie Schreibzugriffe', () => {
  const { bus } = setup();
  enable(bus, 1 << 1); // nur GPIOB
  bus.write32(base('B') + R.MODER, 0x5555_5555);
  bus.write32(base('C') + R.MODER, 0x5555_5555);
  assert.equal(bus.read32(base('B') + R.MODER), 0x5555_5555);
  assert.equal(bus.read32(base('C') + R.MODER), 0);
  enable(bus, (1 << 1) | (1 << 2));
  assert.equal(bus.read32(base('C') + R.MODER), 0xffff_ffff); // Reset-Wert blieb erhalten
});

test('IOPENR: nur A,B,C,D,F gültig (Bit 4 und höher reserviert)', () => {
  const { bus } = setup();
  enable(bus, 0xffff_ffff);
  assert.equal(bus.read32(RCC_BASE + RCC_IOPENR), 0b10_1111);
});

test('BSRR: Setzen hat Vorrang vor Löschen; Teilzugriffe 16/8 Bit funktionieren', () => {
  const { bus } = setup();
  enable(bus, 1);
  const a = base('A');
  bus.write32(a + R.BSRR, (1 << 3) | (1 << 19)); // BS3 und BR3 gleichzeitig
  assert.equal(bus.read32(a + R.ODR), 1 << 3);
  bus.write16(a + R.BSRR + 2, 1 << 3); // obere Hälfte: löscht Pin 3
  assert.equal(bus.read32(a + R.ODR), 0);
  bus.write8(a + R.BSRR, 0x81); // Pins 0 und 7 setzen
  assert.equal(bus.read32(a + R.ODR), 0x81);
  bus.write8(a + R.BSRR + 3, 0x80); // Bit 31 = BR15 – Pin 15 war nicht gesetzt
  bus.write8(a + R.BSRR + 2, 0x01); // BR0
  assert.equal(bus.read32(a + R.ODR), 0x80);
  bus.write32(a + R.BRR, 0x80);
  assert.equal(bus.read32(a + R.ODR), 0);
  assert.equal(bus.read32(a + R.BSRR), 0);
});

test('ODR: obere 16 Bit sind reserviert, IDR ist schreibgeschützt, OTYPER 16 Bit', () => {
  const { bus } = setup();
  enable(bus, 1 << 1);
  const b = base('B');
  bus.write32(b + R.ODR, 0xffff_ffff);
  assert.equal(bus.read32(b + R.ODR), 0xffff);
  bus.write32(b + R.OTYPER, 0xffff_ffff);
  assert.equal(bus.read32(b + R.OTYPER), 0xffff);
  bus.write32(b + R.IDR, 0xffff);
  assert.equal(bus.read32(b + R.IDR), 0);
});

test('Eingang: externer Pegel, Pull-up/Pull-down, Analogmodus liest 0', () => {
  const { bus, gpio } = setup();
  enable(bus, 1 << 2); // GPIOC
  const c = base('C');
  bus.write32(c + R.MODER, 0xffff_ffff & ~(0b11 << 26)); // PC13 Eingang
  assert.equal(bus.read32(c + R.IDR) & (1 << 13), 0); // offen, ohne Pull -> 0 (Vereinfachung)
  bus.write32(c + R.PUPDR, 0b01 << 26);
  assert.equal(bus.read32(c + R.IDR) & (1 << 13), 1 << 13); // Pull-up
  gpio.setExternalLevel('C', 13, false); // Taster zieht nach Masse
  assert.equal(bus.read32(c + R.IDR) & (1 << 13), 0);
  gpio.setExternalLevel('C', 13, null);
  assert.equal(bus.read32(c + R.IDR) & (1 << 13), 1 << 13);
  bus.write32(c + R.PUPDR, 0b10 << 26);
  assert.equal(bus.read32(c + R.IDR) & (1 << 13), 0); // Pull-down
  gpio.setExternalLevel('C', 13, true);
  bus.write32(c + R.MODER, 0xffff_ffff); // Analog
  assert.equal(bus.read32(c + R.IDR) & (1 << 13), 0);
});

test('Open-Drain: ODR=0 zieht nach Masse, ODR=1 gibt den Pin frei (Pull-up/extern entscheidet)', () => {
  const { bus, gpio } = setup();
  enable(bus, 1 << 1);
  const b = base('B');
  bus.write32(b + R.MODER, 0xffff_ffff & ~(0b11 << 2) | (0b01 << 2)); // PB1 Ausgang
  bus.write32(b + R.OTYPER, 1 << 1);
  bus.write32(b + R.ODR, 0);
  assert.equal(gpio.pinLevel('B', 1), false);
  bus.write32(b + R.ODR, 1 << 1);
  assert.equal(gpio.pinLevel('B', 1), false); // frei, ohne Pull
  bus.write32(b + R.PUPDR, 0b01 << 2);
  assert.equal(gpio.pinLevel('B', 1), true);
  const pin = gpio.ports().find((p) => p.port === 'B')!.pins[1];
  assert.equal(pin.mode, 'output');
  assert.equal(pin.outputType, 'open-drain');
  assert.equal(pin.driven, false);
  assert.equal(pin.pull, 'up');
});

test('RCC_IOPRSTR setzt nur die gewählten Ports auf Reset-Werte zurück', () => {
  const { bus } = setup();
  enable(bus, 0b10_1111);
  bus.write32(base('A') + R.MODER, 0x5555_5555);
  bus.write32(base('B') + R.MODER, 0x5555_5555);
  bus.write32(RCC_BASE + RCC_IOPRSTR, 1 << 1);
  assert.equal(bus.read32(base('A') + R.MODER), 0x5555_5555);
  assert.equal(bus.read32(base('B') + R.MODER), 0xffff_ffff);
  bus.write32(RCC_BASE + RCC_IOPRSTR, 1);
  assert.equal(bus.read32(base('A') + R.MODER), 0xebff_ffff);
});

test('AFRL/AFRH werden gespeichert und im Pinzustand gemeldet', () => {
  const { bus, gpio } = setup();
  enable(bus, 1);
  const a = base('A');
  bus.write32(a + R.AFRL, 0x0000_0030); // PA1 = AF3
  bus.write32(a + R.AFRH, 0x0000_0004); // PA8 = AF4
  const pins = gpio.ports()[0].pins;
  assert.equal(pins[1].af, 3);
  assert.equal(pins[8].af, 4);
  assert.equal(pins[13].mode, 'af'); // SWDIO nach Reset
  assert.equal(pins[14].mode, 'af');
  assert.equal(pins[15].mode, 'analog'); // PA15: 0xEBFFFFFF -> Bits 31:30 = 11
  assert.equal(pins[5].mode, 'analog'); // PA5 nach Reset analog
});

test('gpio.reset(): Ports und Takt zurück, externe Pegel bleiben', () => {
  const { bus, gpio } = setup();
  enable(bus, 1 << 2);
  gpio.setExternalLevel('C', 13, true);
  bus.write32(base('C') + R.MODER, 0);
  gpio.reset();
  assert.equal(bus.read32(RCC_BASE + RCC_IOPENR), 0);
  assert.equal(gpio.ports()[2].pins[13].external, true);
  assert.equal(gpio.ports()[2].clockEnabled, false);
});
