// Interrupts wie in der Hardware (seit 0.27.0): NVIC sperren/freigeben mit anstehender Anforderung, SysTick-Periode,
// Pegelleitungen der Peripherie (bleibt nach dem Handler ein Flag offen, läuft er erneut), SVC bei gesperrten Interrupts.
// Quellen: ARMv6-M Architecture Reference Manual (B3.3 SysTick, B3.4 NVIC, B1.5 Ausnahmen), RM0490 Rev 6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Bus, CortexM0Plus, createStm32c031Bus, attachCortexM0PlusSystem, attachStm32c031Gpio, attachStm32c031Usart, attachStm32c031I2c,
  attachStm32c031Spi, attachStm32c031Exti, EXTI_IRQ, STM32C031_USART1, STM32C031_USART2, EXC_SYSTICK, EXC_IRQ_BASE,
} from '../src/index.ts';

const FLASH = 0x0800_0000, RAM_TOP = 0x2000_3000;
const ISER = 0xe000_e100, ICER = 0xe000_e180, ISPR = 0xe000_e200, ICPR = 0xe000_e280;
const RCC = 0x4002_1000;

/** Maschine mit NVIC und Peripherie; `main` und die Handler sind Halbwörter (Thumb). */
function rig(main: number[], handlers: Record<number, number[]> = {}) {
  const bus: Bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus, { now: () => cpu.cycles });
  const sys = attachCortexM0PlusSystem(bus, cpu);
  const io = { now: () => cpu.cycles, raise: (n: number) => sys.raise(n), rcc: (o: number) => gpio.rccRegister(o) };
  const u1 = attachStm32c031Usart(bus, gpio, STM32C031_USART1, io), u2 = attachStm32c031Usart(bus, gpio, STM32C031_USART2, io);
  const i2c = attachStm32c031I2c(bus, gpio, io);
  const spi = attachStm32c031Spi(bus, gpio, io);
  sys.level(27, () => u1.irqLine);
  sys.level(28, () => u2.irqLine);
  sys.level(23, () => i2c.irqLine);
  sys.level(25, () => spi.irqLine);
  cpu.tickers.push(() => { i2c.tick(); spi.tick(); u1.tick(); u2.tick(); });
  const half = (a: number, h: number[]): void => bus.load(a, h.flatMap((x) => [x & 255, x >> 8]));
  const word = (a: number, v: number): void => bus.load(a, [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24]);
  word(FLASH, RAM_TOP); word(FLASH + 4, FLASH + 0x101);
  half(FLASH + 0x100, main);
  for (const [k, h] of Object.entries(handlers)) {
    const a = FLASH + 0x400 + Number(k) * 0x40;
    word(FLASH + 4 * Number(k), a + 1); half(a, h);
  }
  cpu.reset();
  return { bus, cpu, sys, u1, u2, i2c, spi, half, word };
}
const NOP = 0xbf00, BX_LR = 0x4770, SELF = 0xe7fe;
/** Handler: zählt r4 hoch und kehrt zurück. */
const COUNT = [0x3401, BX_LR];
const steps = (cpu: CortexM0Plus, n: number): void => { for (let i = 0; i < n; i++) cpu.step(); };

// ------------------------------------------------------------------ NVIC

test('NVIC: ein anstehender Interrupt läuft nach dem Sperren (ICER) nicht mehr an, bleibt aber gemerkt', () => {
  const { bus, cpu, sys } = rig([SELF], { 21: COUNT });
  bus.write32(ISER, 1 << 5);
  cpu.primask = true;                       // noInterrupts()
  sys.raise(5);                             // Flanke kommt, während alles gesperrt ist
  bus.write32(ICER, 1 << 5);                // NVIC_DisableIRQ()
  assert.equal((bus.read32(ISPR) >>> 5) & 1, 1, 'steht weiter an (ISPR)');
  cpu.primask = false;                      // interrupts()
  steps(cpu, 20);
  assert.equal(cpu.r[4], 0, 'gesperrt: der Handler darf nicht laufen');
  bus.write32(ISER, 1 << 5);                // NVIC_EnableIRQ(): die gemerkte Anforderung wird jetzt wirksam
  steps(cpu, 20);
  assert.equal(cpu.r[4], 1);
  assert.equal((bus.read32(ISPR) >>> 5) & 1, 0);
});

test('NVIC: nach ICER und ICPR ist die Anforderung weg', () => {
  const { bus, cpu, sys } = rig([SELF], { 21: COUNT });
  bus.write32(ISER, 1 << 5);
  cpu.primask = true; sys.raise(5);
  bus.write32(ICER, 1 << 5); bus.write32(ICPR, 1 << 5);
  cpu.primask = false;
  bus.write32(ISER, 1 << 5);
  steps(cpu, 20);
  assert.equal(cpu.r[4], 0);
});

test('NVIC: ISER/ICER wirken nur auf die geschriebenen Bits, beide lesen die Freigaben', () => {
  const { bus } = rig([SELF]);
  bus.write32(ISER, 0x8000_0021);
  bus.write32(ICER, 0x0000_0020);
  assert.equal(bus.read32(ISER), 0x8000_0001);
  assert.equal(bus.read32(ICER), 0x8000_0001);
});

test('NVIC: reset() setzt auch die wirksamen Prioritäten zurück', () => {
  const { bus, cpu, sys } = rig([SELF]);
  bus.write32(0xe000_e400, 0xc0c0_c0c0);
  bus.write32(0xe000_ed20, 0xc000_0000);
  assert.equal(cpu.priorityOf(EXC_IRQ_BASE), 0xc0);
  sys.reset();
  assert.equal(bus.read32(0xe000_e400), 0);
  assert.equal(cpu.priorityOf(EXC_IRQ_BASE), 0);
  assert.equal(cpu.priorityOf(EXC_SYSTICK), 0);
});

// --------------------------------------------------------------- SysTick

test('SysTick: Periode = LOAD + 1 Takte (LOAD = 47999 ergibt bei 48 MHz genau 1 ms)', () => {
  const { bus, cpu } = rig([SELF]);
  bus.write32(0xe000_e014, 99);
  bus.write32(0xe000_e018, 0);
  bus.write32(0xe000_e010, 0b111);
  const tick = (n: number): void => { for (const t of cpu.tickers) t(n); };
  const at: number[] = [];
  for (let c = 1; c <= 1000; c++) { tick(1); if (cpu.pending.delete(EXC_SYSTICK)) at.push(c); }
  assert.deepEqual(at, [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
});

test('SysTick: ein großer Zeitsprung ergibt denselben Stand wie einzelne Takte', () => {
  for (const load of [1, 2, 9, 99, 47999]) for (const n of [1, 5, 99, 100, 101, 47999, 48000, 48001, 123456]) {
    const stand = (schritt: number): number[] => {
      const { bus, cpu } = rig([SELF]);
      bus.write32(0xe000_e014, load); bus.write32(0xe000_e018, 0); bus.write32(0xe000_e010, 0b111);
      for (let c = 0; c < n; c += schritt) for (const t of cpu.tickers) t(Math.min(schritt, n - c));
      return [bus.read32(0xe000_e018), cpu.pending.has(EXC_SYSTICK) ? 1 : 0];
    };
    assert.deepEqual(stand(n), stand(1), `LOAD ${load}, ${n} Takte`);
  }
});

test('SysTick: ein Zeitsprung über Wochen wird ausgerechnet, nicht gezählt (Schlaf ohne Tick-Interrupt bis zu einem fernen RTC-Alarm)', () => {
  // 31 Tage bei 48 MHz sind mehr als 2^32 Takte. Bis 0.31.0 stand Machinula hier 10 bis 20 Sekunden still.
  for (const ctrl of [0b101, 0b001]) for (const rest of [0, 1, 7, 8, 9, 47_999, 48_000, 123_456]) {
    const { bus, cpu } = rig([SELF]), n = 31 * 86_400 * 48_000_000 + rest;
    bus.write32(0xe000_e014, 47_999); bus.write32(0xe000_e018, 0); bus.write32(0xe000_e010, ctrl);
    const t0 = performance.now(); cpu.tickers[0](n); assert.ok(performance.now() - t0 < 100, 'Rechenzeit');
    const schritte = (ctrl & 4 ? n : Math.floor(n / 8)) % 48_000;                                     // aus val = 0: ein Takt Nachladen, dann abwärts
    assert.equal(bus.read32(0xe000_e018), schritte === 0 ? 0 : 47_999 - (schritte - 1), `CTRL ${ctrl}, Rest ${rest}`);
    assert.equal(bus.read32(0xe000_e010) >>> 16, 1, 'COUNTFLAG');
  }
});

test('SysTick: gemeldetes nächstes Ereignis ist genau der Takt der Ausnahme (auch direkt nach dem Start)', () => {
  const { bus, cpu } = rig([SELF]);
  bus.write32(0xe000_e014, 99); bus.write32(0xe000_e018, 0); bus.write32(0xe000_e010, 0b111);
  const next = (): number => Math.min(...cpu.eventSources.map((f) => f()));
  for (let k = 0; k < 5; k++) {
    const n = next();
    for (const t of cpu.tickers) t(n - 1);
    assert.equal(cpu.pending.has(EXC_SYSTICK), false, `Runde ${k}: einen Takt vorher noch nicht`);
    for (const t of cpu.tickers) t(1);
    assert.equal(cpu.pending.delete(EXC_SYSTICK), true, `Runde ${k}`);
  }
});

test('SysTick gegen ein Modell, das jeden Takt einzeln zählt: zufällige Register- und Bytezugriffe, beide Taktquellen, COUNTFLAG, Zeitsprünge', () => {
  let s = 0xbeef; const z = (n: number): number => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
  const { bus, cpu } = rig([SELF]), B = 0xe000_e010;
  let ctrl = 0, load = 0, val = 0, flag = false, vor = 0, exc = false, ausnahmen = 0;
  const takt = (): void => {                                              // PM0223 4.4: bei 0 wird nachgeladen, beim Schritt 1 → 0 kommen Flag und Ausnahme
    if (!(ctrl & 1)) return;
    if (!(ctrl & 4) && (vor = (vor + 1) % 8) !== 0) return;
    if (val === 0) val = load; else if (--val === 0) { flag = true; if (ctrl & 2) { exc = true; ausnahmen++; } }
  };
  for (let k = 0; k < 30_000; k++) {
    const a = z(9);
    if (a === 0) { ctrl = [1, 3, 5, 7, 7, 3, 0, 6][z(8)]; bus.write32(B, ctrl | (z(2) << 16)); }
    else if (a === 1) { load = z(3) ? z(20) : z(300); bus.write32(B + 4, load); if (z(4) === 0) { const b = z(256); load = (load & 0xff_00ff) | (b << 8); bus.write8(B + 5, b); load &= 0xff; bus.write16(B + 4, load); } }
    else if (a === 2 && z(3) === 0) { bus.write32(B + 8, z(1000)); val = 0; flag = false; }
    else if (a === 3) { assert.equal(bus.read32(B), ctrl | (flag ? 0x1_0000 : 0), `CTRL in Schritt ${k}`); flag = false; }
    else {
      const next = cpu.eventSources[0](), n = z(5) ? 1 + z(12) : 1 + z(900);
      let bis = Infinity; const m: [number, number, boolean, boolean, number] = [val, vor, flag, exc, ausnahmen];
      for (let i = 1; i <= Math.min(next, 3000) + 1 && bis === Infinity; i++) { const n0 = ausnahmen; takt(); if (ausnahmen > n0) bis = i; }   // wann käme die nächste Ausnahme?
      if (next <= 3000 || bis < Infinity) assert.equal(next, bis, `nächstes Ereignis in Schritt ${k}`);
      [val, vor, flag, exc, ausnahmen] = m;
      for (let i = 0; i < n; i++) takt();
      cpu.tickers[0](n);
    }
    assert.equal(bus.read32(B + 8), val, `VAL in Schritt ${k}`); assert.equal(bus.read32(B + 4), load);
    assert.equal(cpu.pending.delete(EXC_SYSTICK), exc, `Ausnahme in Schritt ${k}`); exc = false;
  }
  assert.ok(ausnahmen > 2000, `${ausnahmen} Ausnahmen`); assert.equal(bus.read32(B + 0xc) & 0xff_ffff, 1000, 'TENMS (RM0490 13.2)');
});

// ------------------------------------------------------- Pegelleitungen

/** r0 = Basisadresse; Handler liest ein Zeichen (RDR) nach r1, zählt r4 hoch. */
const RX_HANDLER = [0x6a41 /* ldr r1, [r0, #0x24] */, 0x3401, BX_LR];

test('USART: drei Zeichen in der FIFO → der Handler läuft dreimal, auch wenn er nur RDR liest', () => {
  const m = rig([SELF], { 43: RX_HANDLER });
  m.bus.write32(RCC + 0x40, 1 << 14);
  m.bus.write32(STM32C031_USART1.base, 1 | (1 << 2) | (1 << 5) | (1 << 29));   // UE, RE, RXFNEIE, FIFOEN
  m.bus.write32(ISER, 1 << 27);
  m.cpu.r[0] = STM32C031_USART1.base;
  for (const b of [0x61, 0x62, 0x63]) m.u1.receive(b);
  steps(m.cpu, 60);
  assert.equal(m.cpu.r[4], 3);
  assert.equal((m.bus.read32(STM32C031_USART1.base + 0x1c) >>> 5) & 1, 0, 'RXFNE gelöscht');
});

test('USART: ein Handler, der nichts abholt, läuft immer wieder (wie auf der Hardware)', () => {
  const m = rig([SELF], { 44: COUNT });
  m.bus.write32(RCC + 0x3c, 1 << 17);
  m.bus.write32(STM32C031_USART2.base, 1 | (1 << 2) | (1 << 5));
  m.bus.write32(ISER, 1 << 28);
  m.u2.receive(0x61);
  steps(m.cpu, 60);
  assert.ok(m.cpu.r[4] > 5, `${m.cpu.r[4]} Aufrufe`);
});

test('I2C: RXNE und TC gleichzeitig (Lesen ohne STOP) → zweiter Aufruf für TC', () => {
  const m = rig([SELF], { 39: [0x6a41, 0x6982 /* ldr r2, [r0, #0x18] */, 0x3401, 0x2c02 /* cmp r4, #2 */, 0xd101 /* bne +1 */, 0x2300 /* movs r3, #0 */, 0x6003 /* str r3, [r0] – CR1 = 0 */, BX_LR] });
  const I2C = 0x4000_5400;
  m.i2c.attachDevice({ address: 0x20, write: () => true, read: () => 0x5a });
  m.bus.write32(RCC + 0x3c, 1 << 21);
  m.bus.write32(I2C + 0x10, (19 << 8) | 19);
  m.bus.write32(ISER, 1 << 23);
  m.bus.write32(I2C, 1 | (1 << 2) | (1 << 6));                     // PE, RXIE, TCIE
  m.cpu.r[0] = I2C;
  m.bus.write32(I2C + 0x04, (0x20 << 1) | (1 << 10) | (1 << 16) | (1 << 13));   // 1 Byte lesen, kein AUTOEND
  for (let i = 0; i < 5000 && m.cpu.r[4] < 2; i++) m.cpu.step();
  assert.equal(m.cpu.r[4], 2, 'erst RXNE, dann TC');
  assert.equal(m.cpu.r[1] & 0xff, 0x5a);
  assert.equal((m.cpu.r[2] >>> 6) & 1, 1, 'TC beim zweiten Aufruf gesetzt');
});

test('SPI: TXE-Interrupt sendet vier Bytes nacheinander (TXE bleibt gesetzt, solange die FIFO Platz hat)', () => {
  // Handler: strb r4, [r0, #12]; adds r4, #1; cmp r4, #4; bne ende; movs r3, #7; lsls r3, #8; str r3, [r0, #4] (TXEIE aus); ende: bx lr
  const m = rig([SELF], { 41: [0x7304, 0x3401, 0x2c04, 0xd102, 0x2307, 0x021b, 0x6043, BX_LR] });
  const SPI = 0x4001_3000;
  m.bus.write32(RCC + 0x40, 1 << 12);
  m.bus.write32(ISER, 1 << 25);
  m.cpu.r[0] = SPI;
  m.bus.write32(SPI, 0x344);                                       // MSTR, SPE, SSM, SSI, f/2
  m.bus.write32(SPI + 0x04, 0x0780);                               // DS = 8 Bit, TXEIE
  for (let i = 0; i < 2000 && m.spi.framesTotal < 4; i++) m.cpu.step();
  assert.deepEqual(m.spi.frames().map((f) => f.mosi), [0, 1, 2, 3]);
  assert.equal(m.cpu.r[4], 4);
});

test('Während der Handler läuft, wird er nicht verschachtelt; andere höher priorisierte dürfen', () => {
  const m = rig([SELF], { 43: [0x3401, NOP, NOP, NOP, 0x6a41, BX_LR] });
  m.bus.write32(RCC + 0x40, 1 << 14);
  m.bus.write32(STM32C031_USART1.base, 1 | (1 << 2) | (1 << 5) | (1 << 29));
  m.bus.write32(ISER, 1 << 27);
  m.cpu.r[0] = STM32C031_USART1.base;
  m.u1.receive(1); m.u1.receive(2);
  let max = 0;
  for (let i = 0; i < 60; i++) { m.cpu.step(); max = Math.max(max, m.cpu.active.length); }
  assert.equal(max, 1);
  assert.equal(m.cpu.r[4], 2);
});

// ---------------------------------------------------------- USART-Bits

test('USART_CR3: TXFTIE ist Bit 23 (RM0490 26.8.4); Bit 31 gehört zu TXFTCFG', () => {
  const irq = (cr3: number): boolean => {
    const m = rig([SELF]);
    m.bus.write32(RCC + 0x40, 1 << 14);
    m.bus.write32(STM32C031_USART1.base, 1 | (1 << 3) | (1 << 29));  // UE, TE, FIFOEN (nur USART1 hat eine FIFO)
    m.bus.write32(ISER, 1 << 27);
    m.cpu.pending.clear();
    m.bus.write32(STM32C031_USART1.base + 0x08, cr3);
    return m.cpu.pending.has(EXC_IRQ_BASE + 27);
  };
  assert.equal(irq(1 << 23), true, 'TXFTIE');
  assert.equal(irq(0b101 << 29), false, 'nur die Schwelle, keine Freigabe');
});

// ----------------------------------------------------------------- SVC

test('SVC bei gesperrten Interrupts (PRIMASK) wird zum HardFault', () => {
  const m = rig([0xb672 /* cpsid i */, 0xdf00 /* svc 0 */, 0x2501 /* movs r5, #1 */, SELF], { 3: COUNT, 11: [0x2601, BX_LR] });
  steps(m.cpu, 3);
  assert.deepEqual(m.cpu.active, [3], 'HardFault-Handler');
  assert.equal(m.cpu.r[6], 0, 'SVC-Handler lief nicht');
});

test('SVC aus einem gleich oder höher priorisierten Handler wird zum HardFault', () => {
  const m = rig([SELF], { 15: [0xdf00, BX_LR], 11: [0x2601, BX_LR], 3: COUNT });
  m.cpu.pend(15);
  steps(m.cpu, 3);
  assert.deepEqual(m.cpu.active, [15, 3]);
  const k = rig([SELF], { 15: [0xdf00, BX_LR], 11: [0x2601, BX_LR], 3: COUNT });
  k.bus.write32(0xe000_ed20, 0xc000_0000);                          // SysTick niedrigste, SVCall höchste Priorität
  k.cpu.pend(15);
  steps(k.cpu, 3);
  assert.deepEqual(k.cpu.active, [15, 11], 'mit höherer Priorität läuft der SVC-Handler');
});

test('EXTI: Handler ohne Löschen läuft immer wieder (Hauptprogramm steht), mit Löschen einmal; zwei Leitungen nacheinander gelöscht = ein Aufruf', () => {
  const RPR = 0x4002_180c;
  const lauf = (loeschen: number[]): { n: number; haupt: number } => {
    // R4 = &RPR1, R5 = Bit 7, R2 = Bit 8; Schleife zählt R6; Handler zählt R7
    const r = rig([0x4c02, 0x2580, 0x006a, 0x3601, 0xe7fd, NOP, RPR & 0xffff, RPR >>> 16], { [EXC_IRQ_BASE + 7]: [0x3701, ...loeschen, BX_LR] });
    let pegel = false;
    const exti = attachStm32c031Exti(r.bus, { raise: (i) => r.sys.raise(i), pinLevel: () => pegel });
    for (const irq of Object.values(EXTI_IRQ)) r.sys.level(irq, () => exti.irqLine(irq));
    r.bus.write32(ISER, 1 << 7);
    r.bus.write32(0x4002_1880, 0x180);                       // IMR1: Leitungen 7 und 8
    r.bus.write32(0x4002_1800, 0x180);                       // RTSR1
    for (let k = 0; k < 50; k++) r.cpu.step();
    pegel = true; exti.pinChanged('A', 7, true);             // Leitung 7 über den Pin …
    r.bus.write32(0x4002_1808, 0x100);                       // … und Leitung 8 über SWIER1
    const vorher = r.cpu.r[6];
    for (let k = 0; k < 2000; k++) r.cpu.step();
    return { n: r.cpu.r[7], haupt: r.cpu.r[6] - vorher };
  };
  const STR_R5 = 0x6025, STR_R2 = 0x6022;                    // str r5,[r4] / str r2,[r4]
  const ohne = lauf([]), mit = lauf([STR_R5, STR_R2]), halb = lauf([STR_R5]);
  assert.ok(ohne.n > 100 && ohne.haupt <= 1, `ohne Löschen: ${ohne.n} Aufrufe, Hauptprogramm ${ohne.haupt} Runden`);
  assert.equal(mit.n, 1, 'beide gelöscht: kein zusätzlicher leerer Aufruf');
  assert.ok(mit.haupt > 500, 'Hauptprogramm läuft weiter');
  assert.ok(halb.n > 100, 'Leitung 8 bleibt offen');
});

// ------------------------------------------------------------------ Warten im Handler

test('Warteschleife im Handler: `stuckLoads` nennt genau die gelesenen Adressen im RAM und verschwindet, sobald es weitergeht (seit 0.32.0)', () => {
  const V = 0x2000_0100, IRQ5 = 21, IRQ6 = 22, IRQ7 = 23;
  /** push {lr}; Schleife: `op`; cmp r1, #0; beq Schleife; pop {pc}. Beim Start: r0 = V, r2 = 8 */
  const warten = (op: number[]): number[] => [0xb500, ...op, 0x2900, 0xd000 | (-(3 + op.length) & 0xff), 0xbd00];
  const bau = (op: number[]) => {
    const m = rig([SELF], { [IRQ5]: warten(op), [IRQ6]: COUNT, [IRQ7]: COUNT }), { bus, cpu, sys } = m;
    for (let i = 0; i < 8; i++) bus.write8(0xe000_e400 + i, i === 7 ? 0x80 : 0xc0);                    // IRQ 7 mit höherer Priorität
    cpu.r[0] = V; cpu.r[2] = 8; bus.write32(ISER, 0xe0); cpu.fastForward = true;
    const lauf = (n = 300): void => { cpu.fastForwardCeiling = cpu.cycles + 10_000; cpu.run(n); };
    sys.raise(5); lauf();
    return { ...m, lauf, anzahl: () => cpu.stuckLoads?.size };
  };
  const faelle: Array<[string, number[], number[]]> = [
    ['LDR, 5 Bit', [0x6841], [4]], ['LDRB, 5 Bit', [0x7941], [5]], ['LDRH, 5 Bit', [0x88c1], [6]], ['LDR, Register', [0x5881], [8]], ['LDRB, Register', [0x5c81], [8]],
    ['LDRH, Register', [0x5a81], [8]], ['LDRSB', [0x5681], [8]], ['LDRSH', [0x5e81], [8]], ['LDM', [0x1c03, 0xcb22], [0, 4]], ['LDR über SP zählt nicht', [0x9902], []],
    ['STR, STRH, STRB zählen nicht', [0x5085, 0x5285, 0x5485, 0x6841], [4]], ['zwei Variablen', [0x6805, 0x6841], [0, 4]], ['LDR aus dem Flash zählt nicht', [0x4d00, 0x6841], [4]],
  ];
  for (const [name, op, soll] of faelle) {
    const { bus, cpu, sys, lauf, anzahl } = bau(op);
    assert.equal(cpu.stuckLoads, null, `${name}: nichts steht an, das warten müsste`); assert.deepEqual(cpu.active, [IRQ5]);
    sys.raise(6); lauf(); assert.ok(cpu.stuckLoads, name); assert.deepEqual([...cpu.stuckLoads!].map((a) => a - V).sort(), soll, name); assert.equal(cpu.stuckMasked, false);
    const vorher = cpu.cycles; lauf(); assert.ok(cpu.cycles - vorher > 9_900, `${name}: wird übersprungen`);
    // Höhere Priorität unterbricht: danach neu beurteilen
    sys.raise(7); cpu.step(); assert.deepEqual(cpu.active, [IRQ5, IRQ7]); assert.equal(cpu.stuckLoads, null, name); assert.equal(cpu.r[4], 0); lauf(); assert.equal(cpu.r[4], 1); assert.equal(anzahl(), soll.length, name);
    // Ein anderer Wert beendet die Schleife, dann ist der wartende Interrupt dran
    if (soll.length) { for (const x of soll) bus.write32(V + (x & ~3), 0x0101_0101); lauf(2000); assert.deepEqual(cpu.active, [], name); assert.equal(cpu.r[4], 2); assert.equal(cpu.stuckLoads, null); }
  }
  // Im Hauptprogramm wartet nichts auf das Ende eines Handlers; `while (1);` im Handler steht absichtlich
  const a = rig([0x6841, 0x2900, 0xd0fc]); a.cpu.r[0] = V; a.cpu.fastForward = true; a.cpu.fastForwardCeiling = 5000; a.cpu.run(300); assert.equal(a.cpu.stuckLoads, null);
  const b = rig([SELF], { [IRQ5]: [SELF], [IRQ6]: COUNT }); b.bus.write32(ISER, 0x60); b.cpu.fastForward = true; b.cpu.fastForwardCeiling = 5000; b.sys.raise(5); b.cpu.run(5); b.sys.raise(6); b.cpu.run(300); assert.equal(b.cpu.stuckLoads, null);
});
