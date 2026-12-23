// Flash löschen und programmieren (RM0490 4.3), Watchdog (22), SCB und Reset-Ursachen (6.4.23), seit 0.30.0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bus, CortexM0Plus, createStm32c031Bus, attachStm32c031Flash, attachStm32c031Iwdg, attachStm32c031ScbVtor, attachStm32c031Gpio } from '../src/index.ts';

const F = 0x4002_2000, KEYR = F + 8, SR = F + 16, CR = F + 20, SEITE = 0x0800_7800;
const PG = 1, PER = 2, MER1 = 4, STRT = 1 << 16, EOPIE = 1 << 24;
const PROGERR = 8, PGAERR = 32, SIZERR = 64, PGSERR = 128;

function flash() {
  const bus = createStm32c031Bus(), wartet: number[] = [], irqs: number[] = [];
  const m = attachStm32c031Flash(bus, { stall: (n) => wartet.push(n), clockHz: 48e6, raise: (n) => irqs.push(n) });
  const auf = (): void => { bus.write32(KEYR, 0x4567_0123); bus.write32(KEYR, 0xcdef_89ab); };
  const dw = (a: number, lo: number, hi: number): void => { bus.write32(a, lo); bus.write32(a + 4, hi); };
  return { bus, m, wartet, irqs, auf, dw };
}

test('Flash: ohne Schlüssel bleibt CR gesperrt; ein falscher Schlüssel sperrt bis zum Reset', () => {
  const { bus, m, auf } = flash();
  bus.write32(CR, PG); assert.equal(bus.read32(CR), 0xc000_0000);
  auf(); assert.equal(bus.read32(CR), 0x4000_0000);
  bus.write32(CR, 0x8000_0000); assert.equal(bus.read32(CR) >>> 31, 1, 'LOCK sperrt wieder');
  bus.write32(KEYR, 1); auf(); assert.equal(bus.read32(CR) >>> 31, 1);
  m.reset(); auf(); assert.equal(bus.read32(CR) >>> 31, 0);
});

test('Flash: Doppelwort programmieren, nur in gelöschte Zellen, Dauer 85 µs; Alias bei 0', () => {
  const { bus, wartet, auf, dw } = flash();
  auf(); bus.write32(CR, PG);
  dw(SEITE, 0x1122_3344, 0x5566_7788);
  assert.equal(bus.read32(SR), 0); assert.equal(bus.read32(SEITE), 0x1122_3344); assert.equal(bus.read32(0x7804), 0x5566_7788);
  assert.deepEqual(wartet, [4080]);
  dw(SEITE, 1, 1); assert.equal(bus.read32(SR), PROGERR); assert.equal(bus.read32(SEITE), 0x1122_3344);
  dw(SEITE + 8, 1, 1); assert.equal(bus.read32(SR) & PGSERR, PGSERR, 'altes Fehlerflag verhindert das nächste Schreiben');
  bus.write32(SR, 0xffff_ffff); assert.equal(bus.read32(SR), 0);
  dw(SEITE, 0, 0); assert.equal(bus.read32(SR), 0, 'lauter Nullen sind immer erlaubt'); assert.equal(bus.read32(SEITE), 0);
});

test('Flash: Fehlerflags für Breite, Ausrichtung, falsche Reihenfolge und fehlendes PG', () => {
  const { bus, auf } = flash(), weg = (): void => bus.write32(SR, 0xffff_ffff);
  bus.write32(SEITE, 1); assert.equal(bus.read32(SR), PGSERR); weg();
  auf(); bus.write32(CR, PG);
  bus.write8(SEITE, 1); assert.equal(bus.read32(SR), SIZERR); weg();
  bus.write16(SEITE, 1); assert.equal(bus.read32(SR), SIZERR); weg();
  bus.write32(SEITE + 4, 1); assert.equal(bus.read32(SR), PGAERR); weg();
  bus.write32(SEITE, 1); assert.equal(bus.read32(SR), 1 << 18, 'CFGBSY nach dem ersten Wort');
  bus.write32(SEITE + 12, 1); assert.equal(bus.read32(SR), PGAERR);
  assert.equal(bus.read32(SEITE), 0xffff_ffff);
});

test('Flash: Seite löschen (22 ms) lässt die Nachbarn stehen, Massenlöschen nimmt alles; EOP nur mit EOPIE', () => {
  const { bus, m, wartet, irqs, auf, dw } = flash();
  auf(); bus.write32(CR, PG);
  for (const a of [SEITE - 8, SEITE, SEITE + 2040]) dw(a, 5, 6);
  bus.write32(CR, PER | (15 << 3)); bus.write32(CR, PER | (15 << 3) | STRT);
  assert.equal(bus.read32(CR) & STRT, 0); assert.equal(wartet.at(-1), 1_056_000);
  assert.deepEqual([SEITE - 8, SEITE, SEITE + 2040].map((a) => bus.read32(a)), [5, 0xffff_ffff, 0xffff_ffff]);
  assert.equal(bus.read32(SR), 0); assert.deepEqual(irqs, []);
  bus.write32(CR, MER1 | EOPIE | STRT);
  assert.equal(bus.read32(SEITE - 8), 0xffff_ffff); assert.equal(bus.read32(SR), 1); assert.deepEqual(irqs, [3]); assert.equal(m.erases, 2);
  bus.write32(CR, PER | PG | STRT); assert.equal(bus.read32(SR) & PGSERR, PGSERR);
});

test('CPU wartet beim Löschen, die Zeit der Peripherie läuft weiter; mit und ohne Überspringen gleich', () => {
  const ergebnis = [true, false].map((schnell) => {
    const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus), marken: number[] = [];
    // movs r0,#1; b .
    bus.load(0x0800_0000, [0, 0x30, 0, 0x20, 0x09, 0, 0, 8, 0x01, 0x20, 0xfe, 0xe7]);
    let naechstes = 1000;
    cpu.tickers.push(() => { if (cpu.cycles >= naechstes) { marken.push(cpu.cycles); naechstes += 1000; } });
    cpu.eventSources.push(() => naechstes - cpu.cycles);
    cpu.reset(); cpu.fastForward = schnell; cpu.stall(4500);
    while (cpu.pc === 0x0800_0008) cpu.run(1);
    return [cpu.cycles, ...marken];
  });
  assert.deepEqual(ergebnis[0], [4501, 1000, 2000, 3000, 4000]);
  assert.deepEqual(ergebnis[1], ergebnis[0]);
});

const I = 0x4000_3000;
function wachhund() {
  const bus = new Bus(); let t = 0, resets: number[] = [];
  const m = attachStm32c031Iwdg(bus, { now: () => t, clockHz: 48e6, onReset: () => { resets.push(t); } });
  /** Zeit vorrücken wie der Simulator: von Ereignis zu Ereignis */
  const bis = (ziel: number): void => { while (t < ziel && !resets.length) { t = Math.min(ziel, t + Math.max(1, m.ticksToNextEvent())); m.tick(); } };
  return { bus, m, bis, resets, zeit: () => t };
}

test('Watchdog: nach dem Start 4096 Schritte zu 125 µs = 512 ms; PR und RLR nur mit 0x5555', () => {
  const w = wachhund();
  w.bus.write32(I + 8, 100); assert.equal(w.bus.read32(I + 8), 0xfff);
  w.bus.write32(I, 0xcccc); w.bis(48e6);
  assert.deepEqual(w.resets, [0.512 * 48e6]);
});

test('Watchdog: 500 ms (PR = /4, RLR = 3999), Nachladen verschiebt den Reset; SR meldet die Aktualisierung', () => {
  const w = wachhund();
  w.bus.write32(I, 0xcccc); w.bus.write32(I, 0x5555);
  w.bus.write32(I + 4, 0); w.bus.write32(I + 8, 3999);
  assert.equal(w.bus.read32(I + 12), 3);
  w.bis(7500); assert.equal(w.bus.read32(I + 12), 2, 'PVU nach 5 LSI-Takten weg'); w.bis(30_000); assert.equal(w.bus.read32(I + 12), 0);
  w.bus.write32(I, 0xaaaa); w.bus.write32(I + 8, 1); assert.equal(w.bus.read32(I + 8), 3999, 'nach 0xAAAA wieder gesperrt');
  w.bis(20e6); w.bus.write32(I, 0xaaaa); w.bis(60e6);
  assert.deepEqual(w.resets, [44e6]); assert.equal(w.m.timeout, 0.5);
});

test('Watchdog mit Fenster: Nachladen vor dem Fenster löst den Reset aus, danach nicht', () => {
  for (const [bei, erwartet] of [[1e6, 1], [20e6, 0]] as const) {
    const w = wachhund();
    w.bus.write32(I, 0xcccc); w.bus.write32(I, 0x5555); w.bus.write32(I + 8, 3999); w.bus.write32(I + 16, 2000);
    w.bis(bei); w.bus.write32(I, 0xaaaa); assert.equal(w.resets.length, erwartet, String(bei));
  }
});

test('SCB: Neustart nur mit Schlüssel, ICSR meldet Ausnahmen an, SLEEPONEXIT', () => {
  const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus); let n = 0;
  const m = attachStm32c031ScbVtor(bus, cpu, () => { n++; });
  bus.write32(0xe000_ed0c, 4); assert.equal(n, 0);
  bus.write32(0xe000_ed0c, 0x05fa_0004); assert.equal(n, 1); assert.equal(bus.read32(0xe000_ed0c), 0xfa05_0000);
  assert.equal(bus.read32(0xe000_ed00), 0x410c_c601);
  bus.write32(0xe000_ed04, 1 << 28); assert.ok(cpu.pending.has(14)); assert.equal((bus.read32(0xe000_ed04) >>> 12) & 0x1ff, 14);
  bus.write32(0xe000_ed04, 1 << 27); assert.ok(!cpu.pending.has(14));
  bus.write32(0xe000_ed10, 0xff); assert.equal(bus.read32(0xe000_ed10), 0x16); assert.ok(cpu.sleepOnExit);
  m.reset(); assert.ok(!cpu.sleepOnExit);
});

test('RCC_CSR2: LSI sofort bereit, Reset-Ursachen bleiben bis RMVF', () => {
  const bus = createStm32c031Bus(), gpio = attachStm32c031Gpio(bus), CSR2 = 0x4002_1060;
  gpio.resetFlags = 1 << 29; assert.equal(bus.read32(CSR2), 1 << 29);
  bus.write32(CSR2, 1); assert.equal(bus.read32(CSR2), ((1 << 29) | 3) >>> 0);
  gpio.reset(); assert.equal(bus.read32(CSR2), 1 << 29);
  bus.write32(CSR2, 1 << 23); assert.equal(bus.read32(CSR2), 1 << 23); assert.equal(gpio.resetFlags, 0);
});
