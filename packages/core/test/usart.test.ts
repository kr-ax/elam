import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../src/bus.ts';
import { attachStm32c031Gpio } from '../src/stm32c031-gpio.ts';
import { attachStm32c031Usart, STM32C031_USART1, STM32C031_USART2 } from '../src/stm32c031-usart.ts';

const RCC = 0x4002_1000;
const U2 = STM32C031_USART2.base;
const CR1 = 0x00, BRR = 0x0c, ISR = 0x1c, ICR = 0x20, RDR = 0x24, TDR = 0x28;

function setup(clock = true) {
  const bus = new Bus();
  let cyc = 0;
  const gpio = attachStm32c031Gpio(bus, { now: () => cyc });
  const irqs: number[] = [];
  const u2 = attachStm32c031Usart(bus, gpio, STM32C031_USART2, { now: () => cyc, raise: (n) => irqs.push(n) });
  const u1 = attachStm32c031Usart(bus, gpio, STM32C031_USART1, { now: () => cyc, raise: (n) => irqs.push(n) });
  if (clock) bus.write32(RCC + 0x3c, 1 << 17); // USART2EN
  return { bus, u1, u2, irqs, tick: (n: number) => { cyc += n; } };
}

test('USART2: ohne Takt liest 0, Schreiben wird ignoriert', () => {
  const { bus, u2 } = setup(false);
  bus.write32(U2 + CR1, 0x0d);
  assert.equal(bus.read32(U2 + CR1), 0);
  assert.equal(u2.cr1, 0);
});

test('USART2: UE/TE setzen TEACK, UE/RE setzen REACK; Reset-ISR ist TXE|TC', () => {
  const { bus } = setup();
  assert.equal(bus.read32(U2 + ISR) >>> 0, (1 << 7) | (1 << 6));
  bus.write32(U2 + CR1, 1 | (1 << 3));
  assert.equal((bus.read32(U2 + ISR) >>> 21) & 1, 1, 'TEACK');
  assert.equal((bus.read32(U2 + ISR) >>> 22) & 1, 0, 'REACK');
  bus.write32(U2 + CR1, 1 | (1 << 3) | (1 << 2));
  assert.equal((bus.read32(U2 + ISR) >>> 22) & 1, 1, 'REACK');
});

test('USART2: TDR-Schreiben ohne UE/TE sendet nichts, mit UE/TE erscheint das Byte im Protokoll', () => {
  const { bus, u2, tick } = setup();
  bus.write32(U2 + TDR, 0x41);
  assert.deepEqual(u2.bytesSince(0), []);
  bus.write32(U2 + CR1, 1 | (1 << 3));
  tick(100);
  bus.write32(U2 + TDR, 0x41);
  tick(5);
  bus.write8(U2 + TDR, 0x1ff & 0xff);
  const b = u2.bytesSince(0);
  assert.deepEqual(b.map((x) => x.byte), [0x41, 0xff]);
  assert.deepEqual(b.map((x) => x.cycle), [100, 105]);
  assert.deepEqual(u2.bytesSince(1).map((x) => x.seq), [2]);
  assert.equal(u2.lastSeq, 2);
});

test('USART2: Interrupt TXEIE/TCIE/RXNEIE; ICR löscht TC; nur bei UE', () => {
  const { bus, u2, irqs } = setup();
  bus.write32(U2 + CR1, 1 << 7); // TXEIE ohne UE: keine Anforderung
  assert.deepEqual(irqs, []);
  bus.write32(U2 + CR1, (1 << 7) | 1 | (1 << 3));
  assert.deepEqual(irqs, [28], 'TXE ist 1, UE gesetzt → IRQ 28');
  bus.write32(U2 + TDR, 0x42);
  assert.equal(irqs.length, 2, 'TXE bleibt 1 → weiterer Interrupt für das nächste Zeichen');
  bus.write32(U2 + CR1, (1 << 6) | 1 | (1 << 3)); // TXEIE aus, TCIE an
  assert.equal(irqs.length, 3);
  bus.write32(U2 + ICR, 1 << 6); // TC löschen
  assert.equal((bus.read32(U2 + ISR) >>> 6) & 1, 0);
  const n = irqs.length;
  bus.write32(U2 + CR1, (1 << 6) | 1 | (1 << 3)); // TC=0 → keine Anforderung
  assert.equal(irqs.length, n);
  bus.write32(U2 + TDR, 0x43); // sendet → TC wieder 1 → IRQ
  assert.equal(irqs.length, n + 1);
  assert.deepEqual(u2.bytesSince(0).map((x) => x.byte), [0x42, 0x43]);
});

test('USART2: Empfang über receive(): RXNE, RDR liest der Reihe nach, Interrupt mit RXNEIE', () => {
  const { bus, u2, irqs } = setup();
  u2.receive(0x55); // ohne UE/RE ignoriert
  assert.equal((bus.read32(U2 + ISR) >>> 5) & 1, 0);
  bus.write32(U2 + CR1, 1 | (1 << 2) | (1 << 5));
  u2.receive(0x61); u2.receive(0x62);
  assert.ok(irqs.includes(28));
  assert.equal((bus.read32(U2 + ISR) >>> 5) & 1, 1);
  assert.equal(bus.read32(U2 + RDR), 0x61);
  assert.equal((bus.read32(U2 + ISR) >>> 5) & 1, 1);
  assert.equal(bus.read32(U2 + RDR), 0x62);
  assert.equal((bus.read32(U2 + ISR) >>> 5) & 1, 0);
});

test('USART2: FIFO-Modus setzt TXFE/TXFT; BRR wird gespeichert und als Baudrate gemeldet', () => {
  const { bus, u2 } = setup();
  bus.write32(U2 + CR1, 1 | (1 << 3) | (1 << 29));
  const s = bus.read32(U2 + ISR) >>> 0;
  assert.equal((s >>> 23) & 1, 1);
  assert.equal((s >>> 27) & 1, 1);
  bus.write32(U2 + BRR, 417);
  assert.equal(u2.brr, 417);
  assert.equal(u2.baudRate(48_000_000), 115108);
});

test('USART1 hat eigenen Takt (APBENR2 Bit 14) und IRQ 27', () => {
  const { bus, u1, irqs } = setup();
  bus.write32(STM32C031_USART1.base + CR1, 1 | (1 << 7));
  assert.equal(u1.cr1, 0, 'ohne USART1EN ignoriert');
  bus.write32(RCC + 0x40, 1 << 14);
  bus.write32(STM32C031_USART1.base + CR1, 1 | (1 << 7));
  assert.deepEqual(irqs, [27]);
});

test('NVIC: eine Anforderung bei gesperrtem IRQ wird mit ISER wirksam (Pegel bleibt anstehen)', async () => {
  const { CortexM0Plus, createStm32c031Bus, attachCortexM0PlusSystem } = await import('../src/index.ts');
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const sys = attachCortexM0PlusSystem(bus, cpu);
  const ISER = 0xe000_e100, ISPR = 0xe000_e200, ICPR = 0xe000_e280;
  sys.raise(28);
  assert.equal(cpu.pending.has(16 + 28), false, 'gesperrt: nicht in der CPU anstehend');
  assert.equal((bus.read32(ISPR) >>> 28) & 1, 1, 'aber im Pending-Register sichtbar');
  bus.write32(ISER, 1 << 28);
  assert.equal(cpu.pending.has(16 + 28), true, 'mit der Freigabe wirksam');
  bus.write32(ICPR, 1 << 28);
  assert.equal(cpu.pending.has(16 + 28), false);
  assert.equal((bus.read32(ISPR) >>> 28) & 1, 0);
});
