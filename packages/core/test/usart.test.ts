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
  return { bus, u1, u2, irqs, tick: (n: number) => { cyc += n; u1.tick(); u2.tick(); } };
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

test('USART2: TDR-Schreiben ohne UE/TE sendet nichts; mit UE/TE beginnt der Rahmen sofort, das zweite Byte folgt lückenlos', () => {
  const { bus, u2, tick } = setup();
  bus.write32(U2 + BRR, 5000);
  bus.write32(U2 + TDR, 0x41);
  assert.deepEqual(u2.bytesSince(0), []);
  bus.write32(U2 + CR1, 1 | (1 << 3));
  tick(100);
  bus.write32(U2 + TDR, 0x41);
  tick(5);
  bus.write8(U2 + TDR, 0x1ff & 0xff);
  assert.deepEqual(u2.bytesSince(0).map((x) => x.byte), [0x41], 'das zweite wartet in TDR');
  tick(49_994);
  assert.equal(u2.lastSeq, 1, 'einen Takt vor dem Ende des Stoppbits');
  tick(1);
  const b = u2.bytesSince(0);
  assert.deepEqual(b.map((x) => x.byte), [0x41, 0xff]);
  assert.deepEqual(b.map((x) => x.cycle), [100, 50_100], '10 Bit zu je 5000 Takten = 9600 Baud');
  assert.deepEqual(u2.bytesSince(1).map((x) => x.seq), [2]);
  assert.equal(u2.lastSeq, 2);
});

test('USART2: Interrupt TXEIE/TCIE/RXNEIE; ICR löscht TC; nur bei UE', () => {
  const { bus, u2, irqs, tick } = setup();
  bus.write32(U2 + BRR, 100);
  bus.write32(U2 + CR1, 1 << 7); // TXEIE ohne UE: keine Anforderung
  assert.deepEqual(irqs, []);
  bus.write32(U2 + CR1, (1 << 7) | 1 | (1 << 3));
  assert.deepEqual(irqs, [28], 'TXE ist 1, UE gesetzt → IRQ 28');
  bus.write32(U2 + TDR, 0x42);
  assert.equal(irqs.length, 2, 'das Byte ist gleich im Schieberegister, TXE bleibt 1 → Interrupt für das nächste Zeichen');
  bus.write32(U2 + TDR, 0x43);
  assert.equal(irqs.length, 2, 'TDR belegt: TXE = 0');
  tick(999); assert.equal(irqs.length, 2);
  tick(1); assert.equal(irqs.length, 3, 'nach dem Rahmen ist TDR wieder frei');
  bus.write32(U2 + CR1, (1 << 6) | 1 | (1 << 3)); // TXEIE aus, TCIE an
  assert.equal(irqs.length, 3, 'TC ist 0, solange gesendet wird');
  tick(1000); assert.equal(irqs.length, 4, 'TC nach dem letzten Stoppbit');
  bus.write32(U2 + ICR, 1 << 6); // TC löschen
  assert.equal((bus.read32(U2 + ISR) >>> 6) & 1, 0);
  const n = irqs.length;
  bus.write32(U2 + CR1, (1 << 6) | 1 | (1 << 3)); // TC=0 → keine Anforderung
  assert.equal(irqs.length, n);
  bus.write32(U2 + TDR, 0x44); // sendet → am Ende TC wieder 1 → IRQ
  assert.equal(irqs.length, n);
  tick(1000); assert.equal(irqs.length, n + 1);
  assert.deepEqual(u2.bytesSince(0).map((x) => x.byte), [0x42, 0x43, 0x44]);
});

test('USART2: Empfang über receive(): RXNE, Interrupt mit RXNEIE; nicht abgeholt → das neue Zeichen ist verloren (ORE)', () => {
  const { bus, u2, irqs } = setup();
  const isr = (bit: number) => (bus.read32(U2 + ISR) >>> bit) & 1;
  u2.receive(0x55); // ohne UE/RE ignoriert
  assert.equal(isr(5), 0);
  bus.write32(U2 + CR1, 1 | (1 << 2) | (1 << 5));
  u2.receive(0x61);
  assert.deepEqual([irqs.length, isr(5), isr(3)], [1, 1, 0]);
  assert.equal(bus.read32(U2 + RDR), 0x61);
  assert.equal(isr(5), 0);
  u2.receive(0x62); u2.receive(0x63);
  assert.deepEqual([isr(5), isr(3)], [1, 1], 'Überlauf');
  assert.equal(bus.read32(U2 + RDR), 0x62, 'der alte Inhalt bleibt lesbar');
  assert.deepEqual([isr(5), isr(3)], [0, 1], 'ORE bleibt, bis es gelöscht wird');
  assert.equal(u2.irqLine, true, 'RXNEIE meldet auch ORE');
  bus.write32(U2 + ICR, 1 << 3);
  assert.deepEqual([isr(3), u2.irqLine], [0, false]);
  bus.write32(U2 + CR1, 1 | (1 << 2)); bus.write32(U2 + 0x08, 1);   // nur EIE
  u2.receive(1); assert.equal(u2.irqLine, false);
  u2.receive(2); assert.equal(u2.irqLine, true, 'EIE meldet ORE');
  bus.write32(U2 + CR1, 0); assert.equal(bus.read32(U2 + ISR) >>> 0, 0xc0, 'UE = 0 setzt die Flags zurück');
  bus.write32(U2 + 0x08, 1 << 12); bus.write32(U2 + CR1, 1 | (1 << 2));   // OVRDIS
  u2.receive(3); u2.receive(4);
  assert.deepEqual([isr(3), bus.read32(U2 + RDR)], [0, 4], 'OVRDIS: Das neue Zeichen überschreibt das alte');
});

test('FIFO nur bei USART1 (RM0490 Tabelle 124/125): 8 Plätze beim Senden, 9 Zeichen beim Empfang; TXFT nach Schwelle', () => {
  const { bus, u1, u2, tick } = setup();
  const U1 = STM32C031_USART1.base, isr = (b: number) => bus.read32(b + ISR) >>> 0;
  bus.write32(U2 + CR1, 1 | (1 << 3) | (1 << 29));
  assert.equal(isr(U2) & ((1 << 23) | (1 << 27)), 0, 'USART2 hat keine FIFO');
  bus.write32(RCC + 0x40, 1 << 14);
  for (const [cfg, frei] of [[0, 1], [1, 2], [2, 4], [3, 6], [4, 7], [5, 8]]) {
    bus.write32(U1 + CR1, 0); bus.write32(U1 + BRR, 100); bus.write32(U1 + 0x08, (cfg << 29) >>> 0); bus.write32(U1 + CR1, 1 | (1 << 3) | (1 << 2) | (1 << 29));
    const flags = () => { const s = isr(U1); return [(s >>> 7) & 1, (s >>> 23) & 1, (s >>> 27) & 1]; };   // TXFNF, TXFE, TXFT
    assert.deepEqual(flags(), [1, 1, 1]);
    bus.write32(U1 + TDR, 0);                                                                              // gleich im Schieberegister
    for (let n = 1; n <= 8; n++) { bus.write32(U1 + TDR, n); assert.deepEqual(flags(), [n < 8 ? 1 : 0, 0, 8 - n >= frei ? 1 : 0], `TXFTCFG ${cfg}, ${n} Zeichen in der FIFO`); }
    bus.write32(U1 + TDR, 99);                                                                             // FIFO voll: verworfen
    const ab = u1.lastSeq - 1; tick(1000); assert.equal(flags()[0], 1);
    for (let n = 0; n < 8; n++) tick(1000);
    assert.deepEqual(u1.bytesSince(ab).map((x) => x.byte), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal((isr(U1) >>> 6) & 1, 1, 'TC');
    bus.write32(U1 + TDR, 1); bus.write32(U1 + TDR, 2); bus.write32(U1 + 0x18, 1 << 4); assert.deepEqual(flags(), [1, 1, 1], 'TXFRQ leert die FIFO');
    const vorher = u1.lastSeq; tick(5000); assert.equal(u1.lastSeq, vorher, 'nur das Byte im Schieberegister wurde gesendet');
    for (let n = 1; n <= 9; n++) u1.receive(n);
    assert.equal((isr(U1) >>> 3) & 1, 0, '9 Zeichen passen (8 in der FIFO, 1 in RDR)');
    u1.receive(10); assert.equal((isr(U1) >>> 3) & 1, 1);
    const got: number[] = []; while (isr(U1) & 32) got.push(bus.read32(U1 + RDR));
    assert.deepEqual(got, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  }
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
