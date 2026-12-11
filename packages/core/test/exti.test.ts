import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../src/bus.ts';
import { attachStm32c031Gpio } from '../src/stm32c031-gpio.ts';
import { attachStm32c031Exti, EXTI_REG, EXTI_IMR1_RESET, STM32C031_EXTI_BASE as E } from '../src/stm32c031-exti.ts';

const RCC = 0x4002_1000;

function setup() {
  const bus = new Bus();
  const irqs: number[] = [];
  let exti: ReturnType<typeof attachStm32c031Exti> | null = null;
  const gpio = attachStm32c031Gpio(bus, { onPinChange: (p, n, l) => exti?.pinChanged(p, n, l) });
  exti = attachStm32c031Exti(bus, { raise: (n) => irqs.push(n), pinLevel: (p, n) => gpio.pinLevel(p, n) });
  bus.write32(RCC + 0x34, 0b101111); // alle Ports takten
  // Nach dem Reset sind die Pins analog (Eingangspuffer aus, RM0490 GPIO); für die Tests als Eingänge schalten.
  for (const base of [0x5000_0000, 0x5000_0400, 0x5000_0800, 0x5000_0c00, 0x5000_1400]) bus.write32(base, 0);
  return { bus, gpio, exti, irqs };
}
const R = (n: number) => E + n;

test('EXTI: Reset-Werte (IMR1 = 0xFFF80000, Rest 0)', () => {
  const { bus } = setup();
  assert.equal(bus.read32(R(EXTI_REG.IMR1)) >>> 0, EXTI_IMR1_RESET);
  for (const r of [EXTI_REG.RTSR1, EXTI_REG.FTSR1, EXTI_REG.RPR1, EXTI_REG.FPR1, EXTI_REG.EXTICR1, EXTI_REG.EXTICR4, EXTI_REG.EMR1]) {
    assert.equal(bus.read32(R(r)), 0, `Offset 0x${r.toString(16)}`);
  }
});

test('EXTI: steigende Flanke an PA7 -> RPR bit 7, IRQ 7; Löschen mit 1', () => {
  const { bus, gpio, irqs } = setup();
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, false);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0, 'fallende Flanke ohne FTSR: nichts');
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 7);
  assert.equal(bus.read32(R(EXTI_REG.FPR1)), 0);
  assert.ok(irqs.includes(7));
  bus.write32(R(EXTI_REG.RPR1), 1 << 7);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
});

test('EXTI: fallende und beide Flanken', () => {
  const { bus, gpio } = setup();
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.FTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, true);
  gpio.setExternalLevel('A', 7, false);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 7);
  assert.equal(bus.read32(R(EXTI_REG.FPR1)), 1 << 7);
});

test('EXTI: Maske gesperrt -> kein Pending, später Freigeben meldet keine alte Flanke', () => {
  const { bus, gpio, irqs } = setup();
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
  assert.deepEqual(irqs, []);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
});

test('EXTI: Portauswahl über EXTICR (Leitung 7: EXTICR2 Byte 3), falscher Port löst nicht aus', () => {
  const { bus, gpio, exti } = setup();
  bus.write32(R(EXTI_REG.EXTICR2), 1 << 24); // Leitung 7 -> PB7
  assert.equal(exti.linePort(7), 'B');
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0, 'PA7 nicht gewählt');
  gpio.setExternalLevel('B', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 7);
});

test('EXTI: Portcodes A, B, C, D, F; reservierter Code 4 -> kein Port', () => {
  const { bus, exti } = setup();
  bus.write32(R(EXTI_REG.EXTICR1), 0x0504_0302 | 0); // Leitungen 0..3 = 2,3,4,5
  assert.equal(exti.linePort(0), 'C');
  assert.equal(exti.linePort(1), 'D');
  assert.equal(exti.linePort(2), null);
  assert.equal(exti.linePort(3), 'F');
});

test('EXTI: jeder Pin 0..15 von Port A bis D löst seine eigene Leitung aus', () => {
  for (const [code, port] of [[0, 'A'], [1, 'B'], [2, 'C'], [3, 'D']] as const) {
    for (let pin = 0; pin < 16; pin++) {
      const { bus, gpio } = setup();
      const sel = (code << ((pin & 3) * 8)) >>> 0;
      bus.write32(R(EXTI_REG.EXTICR1 + 4 * (pin >> 2)), sel);
      bus.write32(R(EXTI_REG.RTSR1), 1 << pin);
      bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << pin));
      gpio.setExternalLevel(port, pin, false); // PA13/PA14 haben nach dem Reset Pull-up/-down
      gpio.setExternalLevel(port, pin, true);
      assert.equal(bus.read32(R(EXTI_REG.RPR1)) >>> 0, (1 << pin) >>> 0, `${port}${pin}`);
    }
  }
});

test('EXTI: IRQ-Gruppen 0-1 -> 5, 2-3 -> 6, 4-15 -> 7', () => {
  for (const [line, irq] of [[0, 5], [1, 5], [2, 6], [3, 6], [4, 7], [9, 7], [15, 7]] as const) {
    const { bus, gpio, irqs } = setup();
    bus.write32(R(EXTI_REG.EXTICR1 + 4 * (line >> 2)), 0);
    bus.write32(R(EXTI_REG.RTSR1), 1 << line);
    bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << line));
    gpio.setExternalLevel('A', line, true);
    assert.deepEqual([...new Set(irqs)], [irq], `Leitung ${line}`);
  }
});

test('EXTI: SWIER löst steigende Flanke ohne RTSR aus und liest 0', () => {
  const { bus, irqs } = setup();
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 3));
  bus.write32(R(EXTI_REG.SWIER1), 1 << 3);
  assert.equal(bus.read32(R(EXTI_REG.SWIER1)), 0);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 3);
  assert.ok(irqs.includes(6));
});

test('EXTI: Ausgangspin, vom Programm getoggelt, erzeugt ebenfalls Flanken', () => {
  const { bus, gpio } = setup();
  bus.write32(0x5000_0000, 0x2800_0000 | (1 << 10)); // PA5 Ausgang
  bus.write32(R(EXTI_REG.RTSR1), 1 << 5);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 5));
  bus.write32(0x5000_0018, 1 << 5); // BSRR set
  assert.equal(gpio.pinLevel('A', 5), true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 5);
});

test('EXTI: Byte- und Halbwortzugriffe auf EXTICR/IMR', () => {
  const { bus } = setup();
  bus.write8(R(EXTI_REG.EXTICR2 + 3), 2);
  assert.equal(bus.read32(R(EXTI_REG.EXTICR2)) >>> 0, 2 << 24);
  bus.write16(R(EXTI_REG.IMR1), 0x0081);
  assert.equal(bus.read32(R(EXTI_REG.IMR1)) >>> 0, (EXTI_IMR1_RESET & 0xffff_0000 | 0x0081) >>> 0);
});

test('EXTI: Pin im Analogmodus (Reset-Zustand) löst nichts aus', () => {
  const { bus, gpio } = setup();
  bus.write32(0x5000_0000, 0xffff_ffff); // PA analog
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
});
