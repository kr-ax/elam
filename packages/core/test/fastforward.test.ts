import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor, attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc } from '../src/index.ts';

/** Liefert die Zyklenzahlen der ersten LED-Wechsel von PA5. */
function toggles(fast: boolean, count: number): number[] {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus);
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(new URL('./fixtures/nucleo-c031c6-blink.elf', import.meta.url))));
  cpu.fastForward = fast;
  cpu.reset();
  const out: number[] = [];
  let last = gpio.ledOn;
  while (out.length < count && cpu.cycles < 400_000_000) {
    cpu.run(1);
    if (gpio.ledOn !== last) { last = gpio.ledOn; out.push(cpu.cycles); }
  }
  return out;
}

test('Überspringen von Warteschleifen: LED-Wechsel zur selben Zeit wie ohne', () => {
  const slow = toggles(false, 4);
  const fast = toggles(true, 4);
  assert.equal(fast.length, 4);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(fast[i] - slow[i]) <= 300, `Wechsel ${i}: ${fast[i]} vs ${slow[i]}`);
});

test('Überspringen: Obergrenze wird eingehalten', () => {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  attachStm32c031Gpio(bus); attachStm32c031ScbVtor(bus, cpu); attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu); attachStm32c031Crc(bus);
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(new URL('./fixtures/nucleo-c031c6-blink.elf', import.meta.url))));
  cpu.fastForward = true;
  cpu.reset();
  cpu.fastForwardCeiling = 5_000_000;
  while (cpu.cycles < 5_000_000) cpu.run(500);
  assert.ok(cpu.cycles < 5_000_000 + 500 * 20);
});

// ---------------------------------------------------------------- seit 0.8.1
// Schleife, die dieselbe Funktion zweimal je Runde aufruft und darin GPIOA_IDR liest (wie loop() mit
// digitalRead(PA7) und digitalRead(PA0)). Handkodiert (Thumb), weil die Tests keinen Assembler haben:
//   0x100 movs r0,#1 · bl f · movs r0,#2 · bl f · b 0x100
//   0x110 f: ldr r1,=0x50000010 · ldr r2,[r1] · ands r2,r0 · bx lr
const LOOP2 = [
  0x2001, 0xf000, 0xf805, 0x2002, 0xf000, 0xf802, 0xe7f8, 0xbf00,
  0x4902, 0x680a, 0x4002, 0x4770, 0xbf00, 0xbf00, 0x0010, 0x5000,
];
const F_ADDR = 0x0800_0110;
const EVENT_AT = 2_000_000;

function loop2(quiet: boolean, fast = true) {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus, { now: () => cpu.cycles });
  gpio.quietReads = quiet;
  const vt = new DataView(new ArrayBuffer(8));
  vt.setUint32(0, 0x2000_3000, true);
  vt.setUint32(4, 0x0800_0101, true);
  bus.load(0x0800_0000, new Uint8Array(vt.buffer));
  const code = new Uint8Array(LOOP2.length * 2);
  LOOP2.forEach((h, i) => { code[i * 2] = h & 0xff; code[i * 2 + 1] = h >> 8; });
  bus.load(0x0800_0100, code);
  cpu.reset();
  cpu.fastForward = fast;
  cpu.eventSources.push(() => EVENT_AT - cpu.cycles);   // nächstes „Ereignis“ begrenzt den Sprung
  return { cpu, bus, gpio };
}

test('Schleifenerkennung: Prüfpunkt in einer Funktion, die je Runde zweimal aufgerufen wird (0.8.1)', () => {
  const { cpu } = loop2(true);
  // Prüfpunkt gezielt in f setzen (erster Aufruf, r0 = 1). Bis 0.8.0 wurde beim zweiten Aufruf (r0 = 2)
  // sofort neu angesetzt – abwechselnd, für immer. Jetzt wird bis zur nächsten Runde weiterverglichen.
  while (!(cpu.pc === F_ADDR && cpu.r[0] === 1)) cpu.step();
  (cpu as unknown as { checkpoint(): void }).checkpoint();
  let before = cpu.cycles;
  for (let i = 0; i < 200 && cpu.cycles - before < 1000; i++) { before = cpu.cycles; cpu.run(1); }
  assert.ok(cpu.cycles > EVENT_AT - 100, `nicht übersprungen: ${cpu.cycles} Zyklen`);
  assert.ok(cpu.cycles < EVENT_AT, 'nie über das nächste Ereignis hinaus');
});

test('Schleifenerkennung: ohne stilles GPIO-Lesen zählt der IDR-Zugriff als Aktivität (kein Sprung)', () => {
  const { cpu } = loop2(false);
  cpu.run(20_000);
  assert.ok(cpu.cycles < 100_000, `${cpu.cycles}`);
});

test('Schleifenerkennung: Zustand nach dem Sprung ist genau der ohne Sprung (gleicher Zyklus, PC, Register)', () => {
  const a = loop2(true, true);
  while (a.cpu.cycles < EVENT_AT - 50) a.cpu.run(100);
  const b = loop2(true, false);
  while (b.cpu.cycles < a.cpu.cycles) b.cpu.step();
  assert.equal(b.cpu.cycles, a.cpu.cycles);
  assert.equal(b.cpu.pc, a.cpu.pc);
  assert.deepEqual([...b.cpu.r].slice(0, 15), [...a.cpu.r].slice(0, 15));
});

test('GPIO quietReads: Lesen der GPIO-Register und Schreiben ohne Änderung zählen nicht; andere Schreibzugriffe und andere Geräte zählen', () => {
  const { bus, gpio } = loop2(false);
  bus.write32(0x4002_1034, 1);
  let a = bus.activity; bus.read32(0x5000_0010); assert.equal(bus.activity, a + 1, 'aus: Lesen zählt');
  gpio.quietReads = true;
  a = bus.activity; bus.read32(0x5000_0010); bus.read16(0x5000_0410); bus.read8(0x5000_0000); assert.equal(bus.activity, a, 'an: Lesen zählt nicht');
  a = bus.activity; bus.write32(0x5000_0018, 1); assert.equal(bus.activity, a + 1, 'Schreiben, das etwas ändert, zählt');
  a = bus.activity; bus.write32(0x5000_0018, 1); assert.equal(bus.activity, a, 'derselbe Pegel noch einmal zählt nicht (seit 0.27.0)');
  a = bus.activity; bus.read32(0x4002_1034); assert.equal(bus.activity, a + 1, 'RCC-Lesen zählt immer');
});

test('Schleifenerkennung: Pegelwechsel von außen mitten in einer Runde verhindert den Sprung (0.8.1)', () => {
  const { cpu, gpio } = loop2(true);
  while (!(cpu.pc === F_ADDR && cpu.r[0] === 1)) cpu.step();
  (cpu as unknown as { checkpoint(): void }).checkpoint();
  for (let i = 0; i < 3; i++) cpu.step();          // IDR in dieser Runde schon gelesen
  gpio.setExternalLevel('A', 7, true);             // jetzt ändert sich ein Eingang
  const c0 = cpu.cycles;
  while (!(cpu.pc === F_ADDR && cpu.r[0] === 1)) cpu.run(1);   // eine Runde weiter bis zum Prüfpunkt
  assert.ok(cpu.cycles - c0 < 100, `trotz Pegelwechsel übersprungen: ${cpu.cycles - c0} Zyklen`);
});

test('Schlafende CPU (WFI) ohne jedes Ereignis: Die Zeit läuft in festen Schritten weiter und springt nicht auf unendlich; mit Obergrenze genau bis dorthin (seit 0.28.0)', () => {
  const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus);
  // SP, Reset → 0x08000100, IRQ 7 (EXTI4_15) → 0x08000120; main: wfi; b main · Handler: adds r4, #1; bx lr
  const half = (a: number, h: number[]): void => bus.load(a, h.flatMap((x) => [x & 255, x >> 8]));
  half(0x0800_0000, [0x3000, 0x2000, 0x0101, 0x0800]); half(0x0800_0000 + 4 * (16 + 7), [0x0121, 0x0800]);
  half(0x0800_0100, [0xbf30, 0xe7fd]); half(0x0800_0120, [0x3401, 0x4770]);
  const system = attachCortexM0PlusSystem(bus, cpu); cpu.fastForward = true; cpu.reset();
  cpu.step(); assert.equal(cpu.sleeping, true);
  const c0 = cpu.cycles; cpu.step(); assert.equal(cpu.cycles - c0, 48_000, '1 ms je Schritt');
  cpu.run(100); assert.ok(Number.isFinite(cpu.cycles) && cpu.cycles < 6_000_000);
  cpu.fastForwardCeiling = cpu.cycles + 1_000_000; cpu.step(); assert.equal(cpu.cycles, cpu.fastForwardCeiling, 'mit Obergrenze in einem Sprung');
  cpu.fastForwardCeiling = Infinity;
  bus.write32(0xe000_e100, 1 << 7); system.raise(7); cpu.run(4);
  assert.equal(cpu.r[4], 1, 'Ein Interrupt weckt die CPU weiterhin'); cpu.run(3); assert.equal(cpu.sleeping, true);
});
