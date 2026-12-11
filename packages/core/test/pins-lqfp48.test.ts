import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStm32c031Bus } from '../src/index.ts';
import { attachStm32c031Gpio, GPIO_PORTS, GPIO_REG, STM32C031_GPIO } from '../src/stm32c031-gpio.ts';
import { LQFP48_PINS, LQFP48_POWER } from '../src/stm32c031-pins.ts';
import { packagePin, packagePinStates, pinNote } from '../src/stm32c031-pinview.ts';

const { RCC_BASE, RCC_IOPENR } = STM32C031_GPIO;
const R = GPIO_REG;
const base = (n: string) => GPIO_PORTS.find((p) => p.name === n)!.base;
function setup() {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  bus.write32(RCC_BASE + RCC_IOPENR, 0b10_1111);
  return { bus, gpio };
}
const state = (gpio: ReturnType<typeof setup>['gpio'], name: string) => packagePinStates(gpio).find((s) => s.name === name)!;

// ---- Pinbelegung (Datenblatt DS13867 Rev 4, Tabelle 12, Spalte LQFP48) ----

test('LQFP48: 45 GPIO-Pins + 3 Versorgungspins = 48, Nummern lückenlos und eindeutig', () => {
  assert.equal(LQFP48_PINS.length, 45);
  assert.deepEqual(Object.keys(LQFP48_POWER).map(Number), [5, 6, 7]);
  const numbers = [...LQFP48_PINS.map((p) => p.pin), ...Object.keys(LQFP48_POWER).map(Number)].sort((a, b) => a - b);
  assert.deepEqual(numbers, Array.from({ length: 48 }, (_, i) => i + 1));
  assert.equal(new Set(LQFP48_PINS.map((p) => p.name)).size, 45);
  assert.deepEqual(LQFP48_PINS.map((p) => p.pin), [...LQFP48_PINS.map((p) => p.pin)].sort((a, b) => a - b));
});

test('LQFP48: herausgeführte Pins je Port (A:16, B:16, C:5, D:4, F:4); PC0–PC5, PC8–PC12, PD4+, PF4+ fehlen', () => {
  const of = (port: string) => LQFP48_PINS.filter((p) => p.port === port).map((p) => p.bit);
  assert.deepEqual(of('A').sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));
  assert.deepEqual(of('B').sort((a, b) => a - b), Array.from({ length: 16 }, (_, i) => i));
  assert.equal(of('A').length, 16);
  assert.equal(of('B').length, 16);
  assert.deepEqual(of('C').sort((a, b) => a - b), [6, 7, 13, 14, 15]);
  assert.deepEqual(of('D').sort((a, b) => a - b), [0, 1, 2, 3]);
  assert.deepEqual(of('F').sort((a, b) => a - b), [0, 1, 2, 3]);
  for (const n of ['PC0', 'PC5', 'PC8', 'PC12', 'PD4', 'PF4', 'PE0']) assert.equal(packagePin(n), undefined, n);
});

test('LQFP48: Stichproben gegen das Pinout-Bild (Fig. 7) und die Pin-Tabelle', () => {
  const at = (n: number) => LQFP48_PINS.find((p) => p.pin === n)?.name;
  const expected: Record<number, string> = {
    1: 'PC13', 2: 'PC14', 3: 'PC15', 4: 'PF3', 8: 'PF0', 9: 'PF1', 10: 'PF2', 11: 'PA0', 16: 'PA5', 19: 'PB0',
    22: 'PB10', 28: 'PA8', 30: 'PC6', 33: 'PA11', 34: 'PA12', 35: 'PA13', 36: 'PA14', 37: 'PA15', 38: 'PD0', 42: 'PB3', 48: 'PB9',
  };
  for (const [n, name] of Object.entries(expected)) assert.equal(at(Number(n)), name, `Pin ${n}`);
});

test('LQFP48: Namen passen zu Port/Bit, jede AF-Liste hat 16 Einträge, jeder Pin existiert im GPIO-Modell', () => {
  const { gpio } = setup();
  const ports = gpio.ports();
  for (const p of LQFP48_PINS) {
    assert.equal(p.name, `P${p.port}${p.bit}`);
    assert.equal(p.af.length, 16, p.name);
    assert.ok(ports.find((x) => x.port === p.port)!.pins[p.bit], p.name);
  }
});

test('LQFP48: Alternativfunktionen und I/O-Typen laut Datenblatt (Stichproben, unabhängig notiert)', () => {
  const af = (n: string, i: number) => packagePin(n)!.af[i];
  assert.equal(af('PA5', 0), 'SPI1_SCK/I2S1_CK');
  assert.equal(af('PA5', 1), 'USART2_RX');
  assert.equal(af('PA5', 5), 'TIM1_CH1');
  assert.equal(af('PA5', 3), null);
  assert.equal(af('PA13', 0), 'SWDIO');
  assert.equal(af('PA14', 0), 'SWCLK');
  assert.equal(af('PA8', 15), 'MCO2');
  assert.equal(af('PB6', 15), 'TIM17_BKIN');
  assert.equal(af('PB7', 14), 'I2C1_SCL');
  assert.equal(af('PC14', 0), 'USART1_TX');
  assert.equal(af('PF2', 0), 'MCO');
  assert.equal(af('PD3', 0), 'USART2_CTS');
  assert.deepEqual(packagePin('PB10')!.af.filter(Boolean), []);
  assert.equal(packagePin('PA5')!.io, 'FT_a');
  assert.equal(packagePin('PB6')!.io, 'FT_f');
  assert.equal(packagePin('PA15')!.io, 'FT');
  assert.equal(packagePin('PF2')!.io, 'RST/FT');
  assert.deepEqual(packagePin('PA5')!.additional, ['ADC_IN5']);
  assert.ok(packagePin('PC13')!.additional.includes('WKUP2'));
  assert.ok(!packagePin('PA4')!.additional.includes('WKUP2')); // beim LQFP48 liegt WKUP2 nur an PC13
});

test('LQFP48: TypeScript-Tabelle stimmt mit der geprüften JSON-Datei überein (Datenblatt-Auszug)', () => {
  const json = JSON.parse(readFileSync(new URL('./fixtures/lqfp48-pins.json', import.meta.url), 'utf8'));
  assert.equal(json.pins.length, LQFP48_PINS.length);
  for (const j of json.pins) {
    const p = LQFP48_PINS.find((x) => x.pin === j.pin)!;
    assert.deepEqual({ ...p, af: [...p.af], additional: [...p.additional] },
      { pin: j.pin, name: j.name, port: j.port, bit: j.bit, io: j.io, af: j.af, additional: j.additional });
  }
});

// ---- Zustand aus dem GPIO-Modell ----

test('Pin-Zustand nach Reset: alle Pins analog (Datenblatt Tab. 11), nur PA13/PA14 sind SWD', () => {
  const { gpio } = setup();
  const states = packagePinStates(gpio);
  assert.equal(states.length, 45);
  for (const s of states) {
    if (s.name === 'PA13' || s.name === 'PA14') continue;
    assert.equal(s.mode, 'analog', s.name);
    assert.equal(s.outHigh, false, s.name);
    assert.equal(s.pull, 'none', s.name);
  }
  const a13 = state(gpio, 'PA13');
  const a14 = state(gpio, 'PA14');
  assert.deepEqual([a13.mode, a13.afName, a13.pull], ['af', 'SWDIO', 'up']);
  assert.deepEqual([a14.mode, a14.afName, a14.pull], ['af', 'SWCLK', 'down']);
});

test('Pin-Zustand: Ausgang HIGH/LOW über BSRR, auf jedem Port und jeder Pinnummer des Gehäuses', () => {
  const { bus, gpio } = setup();
  for (const p of LQFP48_PINS) {
    const b = base(p.port);
    bus.write32(b + R.MODER, (bus.read32(b + R.MODER) & ~(3 << (p.bit * 2))) | (1 << (p.bit * 2)));
    bus.write32(b + R.BSRR, 1 << p.bit);
    assert.equal(state(gpio, p.name).outHigh, true, `${p.name} HIGH`);
    bus.write32(b + R.BSRR, 1 << (p.bit + 16));
    const s = state(gpio, p.name);
    assert.equal(s.outHigh, false, `${p.name} LOW`);
    assert.equal(s.mode, 'output');
    assert.equal(s.driven, true);
  }
});

test('Pin-Zustand: Open-Drain mit ODR=1 treibt nicht (kein outHigh), mit ODR=0 zieht auf LOW', () => {
  const { bus, gpio } = setup();
  const A = base('A');
  bus.write32(A + R.MODER, (bus.read32(A + R.MODER) & ~(3 << 12)) | (1 << 12)); // PA6 Ausgang
  bus.write32(A + R.OTYPER, 1 << 6);
  bus.write32(A + R.BSRR, 1 << 6);
  let s = state(gpio, 'PA6');
  assert.deepEqual([s.outputType, s.driven, s.outHigh], ['open-drain', false, false]);
  bus.write32(A + R.BSRR, 1 << 22);
  s = state(gpio, 'PA6');
  assert.deepEqual([s.driven, s.outHigh, s.level], [true, false, false]);
});

test('Pin-Zustand: Alternativfunktion wird mit Namen aufgelöst; AF ohne Funktion bleibt null', () => {
  const { bus, gpio } = setup();
  const A = base('A');
  bus.write32(A + R.MODER, (bus.read32(A + R.MODER) & ~(3 << 4)) | (2 << 4)); // PA2 = AF
  bus.write32(A + R.AFRL, 1 << 8); // PA2: AF1
  let s = state(gpio, 'PA2');
  assert.deepEqual([s.mode, s.af, s.afName], ['af', 1, 'USART2_TX']);
  bus.write32(A + R.AFRL, 4 << 8); // AF4: für PA2 nicht belegt
  s = state(gpio, 'PA2');
  assert.deepEqual([s.af, s.afName], [4, null]);
  // AF8–AF15 (AFRH): PA8 AF15 = MCO2
  bus.write32(A + R.MODER, (bus.read32(A + R.MODER) & ~(3 << 16)) | (2 << 16));
  bus.write32(A + R.AFRH, 15);
  assert.equal(state(gpio, 'PA8').afName, 'MCO2');
});

test('Pin-Zustand: PA5 stimmt mit der LED-Anzeige (ledOn) überein; Takt-Flag folgt RCC_IOPENR', () => {
  const { bus, gpio } = setup();
  const A = base('A');
  bus.write32(A + R.MODER, (bus.read32(A + R.MODER) & ~(3 << 10)) | (1 << 10));
  for (const v of [1 << 5, 1 << 21]) {
    bus.write32(A + R.BSRR, v);
    assert.equal(state(gpio, 'PA5').outHigh, gpio.ledOn);
  }
  bus.write32(RCC_BASE + RCC_IOPENR, 0b10_1110); // GPIOA-Takt aus
  assert.equal(state(gpio, 'PA5').clockEnabled, false);
  assert.equal(state(gpio, 'PB3').clockEnabled, true);
});

test('Pin-Zustand: externer Pegel an einem Eingang erscheint in der Pin-Ansicht', () => {
  const { bus, gpio } = setup();
  gpio.setExternalLevel('C', 13, true);
  let s = state(gpio, 'PC13');
  assert.deepEqual([s.mode, s.external, s.level], ['analog', true, false]); // Analogmodus: Digitalpegel liest 0
  bus.write32(base('C') + R.MODER, bus.read32(base('C') + R.MODER) & ~(3 << 26)); // PC13 als Eingang
  s = state(gpio, 'PC13');
  assert.deepEqual([s.mode, s.external, s.level], ['input', true, true]);
  gpio.setExternalLevel('C', 13, null);
  assert.equal(state(gpio, 'PC13').external, null);
});

test('Nicht herausgeführte Pins (z. B. PC8) beeinflussen keinen Gehäusepin; Lesen ändert keinen Zustand', () => {
  const { bus, gpio } = setup();
  const C = base('C');
  bus.write32(C + R.MODER, (bus.read32(C + R.MODER) & ~(3 << 16)) | (1 << 16));
  bus.write32(C + R.BSRR, 1 << 8);
  assert.equal(packagePinStates(gpio).filter((s) => s.outHigh).length, 0);
  const before = JSON.stringify(gpio.ports());
  packagePinStates(gpio); packagePinStates(gpio);
  assert.equal(JSON.stringify(gpio.ports()), before);
});

test('Hinweise: SWD, BOOT0 und NRST sind kommentiert, normale Pins nicht', () => {
  assert.match(pinNote('PA13')!, /SWDIO/);
  assert.match(pinNote('PA14')!, /BOOT0/);
  assert.match(pinNote('PF2')!, /NRST/);
  assert.equal(pinNote('PB3'), null);
});
