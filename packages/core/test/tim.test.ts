import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Timer, STM32C031_TIM3, STM32C031_TIM14, STM32C031_TIM16, STM32C031_TIM1, TIM_REG, type TimerConfig } from '../src/index.ts';

function make(cfg: TimerConfig = STM32C031_TIM3, clockOn = true) {
  const bus = createStm32c031Bus();
  let t = 0;
  const raised: number[] = [];
  const rcc = { on: clockOn };
  const tim = attachStm32c031Timer(bus, cfg, {
    now: () => t,
    raise: (n) => raised.push(n),
    rcc: (off) => (off === cfg.rccOffset && rcc.on ? 1 << cfg.rccBit : 0),
  });
  const w = (reg: number, v: number) => bus.write32(cfg.base + reg, v);
  const r = (reg: number) => bus.read32(cfg.base + reg);
  return { bus, tim, w, r, raised, rcc, at: (c: number) => { t = c; }, get t() { return t; } };
}

test('TIM3: Periode = (PSC+1)·(ARR+1) Takte; UIF und IRQ 16 genau beim Überlauf', () => {
  const m = make();
  m.w(TIM_REG.PSC, 4);           // ÷5
  m.w(TIM_REG.ARR, 9);           // 10 Schritte
  m.w(TIM_REG.EGR, 1);           // UG: PSC wirksam
  m.w(TIM_REG.SR, 0);
  m.w(TIM_REG.DIER, 1);
  m.w(TIM_REG.CR1, 1);
  m.at(49); m.tim.sync();
  assert.equal(m.r(TIM_REG.CNT), 9);
  assert.equal(m.r(TIM_REG.SR) & 1, 0);
  assert.deepEqual(m.raised, []);
  m.at(50); m.tim.sync();
  assert.equal(m.r(TIM_REG.CNT), 0);
  assert.equal(m.r(TIM_REG.SR) & 1, 1);
  assert.deepEqual(m.raised, [16]);
  assert.equal(m.tim.view().updates, 2);   // UG + Überlauf
});

test('PSC ist gepuffert: neuer Wert wirkt erst nach dem nächsten Update', () => {
  const m = make();
  m.w(TIM_REG.ARR, 3);
  m.w(TIM_REG.CR1, 1);
  m.w(TIM_REG.PSC, 9);           // noch ÷1
  m.at(2); assert.equal(m.r(TIM_REG.CNT), 2);
  m.at(4); assert.equal(m.r(TIM_REG.CNT), 0);  // Überlauf → PSC 9 wirksam
  m.at(13); assert.equal(m.r(TIM_REG.CNT), 0);
  m.at(14); assert.equal(m.r(TIM_REG.CNT), 1);
  assert.equal(m.tim.view().pscActive, 9);
});

test('ARR ohne ARPE wirkt sofort, mit ARPE erst beim Update', () => {
  const a = make();
  a.w(TIM_REG.ARR, 100); a.w(TIM_REG.CR1, 1);
  a.at(5); a.tim.sync(); a.w(TIM_REG.ARR, 7);
  a.at(8); assert.equal(a.r(TIM_REG.CNT), 0, 'ohne ARPE: Überlauf bei 7');
  const b = make();
  b.w(TIM_REG.ARR, 100); b.w(TIM_REG.CR1, 1 | 0x80);
  b.at(5); b.tim.sync(); b.w(TIM_REG.ARR, 7);
  b.at(8); assert.equal(b.r(TIM_REG.CNT), 8, 'mit ARPE: alter Wert 100 gilt weiter');
  b.at(101); assert.equal(b.r(TIM_REG.CNT), 0);
  b.at(109); assert.equal(b.r(TIM_REG.CNT), 0, 'danach Periode 8');
});

test('UG setzt UIF, außer bei URS=1; UDIS verhindert das Update', () => {
  const m = make();
  m.w(TIM_REG.PSC, 3); m.w(TIM_REG.EGR, 1);
  assert.equal(m.r(TIM_REG.SR) & 1, 1);
  m.w(TIM_REG.SR, 0);
  m.w(TIM_REG.CR1, 1 << 2); m.w(TIM_REG.EGR, 1);
  assert.equal(m.r(TIM_REG.SR) & 1, 0, 'URS');
  m.w(TIM_REG.CR1, 1 << 1); m.w(TIM_REG.PSC, 7); m.w(TIM_REG.EGR, 1);
  assert.equal(m.tim.view().pscActive, 3, 'UDIS: PSC nicht geladen');
});

test('SR: Schreiben von 1 lässt Flags stehen, 0 löscht (rc_w0)', () => {
  const m = make();
  m.w(TIM_REG.EGR, 0b11);
  assert.equal(m.r(TIM_REG.SR) & 3, 3);
  m.w(TIM_REG.SR, ~1);
  assert.equal(m.r(TIM_REG.SR) & 3, 2);
});

test('OPM: Zähler hält nach einem Durchlauf an', () => {
  const m = make();
  m.w(TIM_REG.ARR, 4); m.w(TIM_REG.CR1, 1 | 8);
  m.at(1000);
  assert.equal(m.r(TIM_REG.CR1) & 1, 0);
  assert.equal(m.r(TIM_REG.CNT), 0);
  assert.equal(m.tim.view().updates, 1);
});

test('Abwärts und zentriert', () => {
  const d = make();
  d.w(TIM_REG.ARR, 5); d.w(TIM_REG.CR1, 1 | 0x10); d.w(TIM_REG.EGR, 1); d.w(TIM_REG.SR, 0);
  assert.equal(d.r(TIM_REG.CNT), 5);
  d.at(5); assert.equal(d.r(TIM_REG.CNT), 0);
  d.at(6); assert.equal(d.r(TIM_REG.CNT), 5); assert.equal(d.r(TIM_REG.SR) & 1, 1);
  const c = make();
  c.w(TIM_REG.ARR, 4); c.w(TIM_REG.CR1, 1 | 0x20);
  c.at(4); assert.equal(c.r(TIM_REG.CNT), 4); assert.equal(c.tim.view().updates, 1);
  c.at(6); assert.equal(c.r(TIM_REG.CNT), 2); assert.equal((c.r(TIM_REG.CR1) >> 4) & 1, 1, 'DIR zeigt abwärts');
  c.at(8); assert.equal(c.r(TIM_REG.CNT), 0); assert.equal(c.tim.view().updates, 2);
});

test('Vergleich: CC1IF bei CNT = CCR1, Interrupt nur mit CC1IE', () => {
  const m = make();
  m.w(TIM_REG.ARR, 99); m.w(TIM_REG.CCR1, 30); m.w(TIM_REG.DIER, 2); m.w(TIM_REG.CR1, 1);
  m.at(29); assert.equal(m.r(TIM_REG.SR) & 2, 0);
  m.at(30); assert.equal(m.r(TIM_REG.SR) & 2, 2);
  assert.deepEqual(m.raised, [16]);
});

test('Ohne RCC-Takt: Lesen 0, Schreiben wirkungslos, Zähler steht', () => {
  const m = make(STM32C031_TIM3, false);
  m.w(TIM_REG.ARR, 5);
  assert.equal(m.r(TIM_REG.ARR), 0);
  m.rcc.on = true;
  assert.equal(m.r(TIM_REG.ARR), 0xffff);
});

test('TIM16 mit RCR=2: Update nur bei jedem 3. Überlauf; TIM14 ohne DIR', () => {
  const m = make(STM32C031_TIM16);
  m.w(TIM_REG.ARR, 9); m.w(TIM_REG.RCR, 2); m.w(TIM_REG.EGR, 1); m.w(TIM_REG.SR, 0); m.w(TIM_REG.CR1, 1);
  m.at(20); assert.equal(m.r(TIM_REG.SR) & 1, 0);
  m.at(30); assert.equal(m.r(TIM_REG.SR) & 1, 1);
  assert.equal(m.tim.view().irq, 21);
  const k = make(STM32C031_TIM14);
  k.w(TIM_REG.CR1, 1 | 0x10 | 0x20);
  assert.equal(k.r(TIM_REG.CR1) & 0x70, 0);
});

test('Zeitsprung in einem Stück = taktweises Zählen (Zufallsfälle, alle Betriebsarten)', () => {
  let seed = 12345;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 300; i++) {
    const cfg = [STM32C031_TIM3, STM32C031_TIM1, STM32C031_TIM16][rnd(3)];
    const psc = rnd(5), arr = 1 + rnd(12), rcr = cfg.repetition ? rnd(4) : 0;
    const cr1 = 1 | (cfg.upDown ? [0, 0x10, 0x20, 0x40, 0x60][rnd(5)] : 0) | (rnd(6) === 0 ? 8 : 0);
    const ccr = rnd(arr + 3);
    const ticks = 1 + rnd(3000);
    const setup = (m: ReturnType<typeof make>) => {
      m.w(TIM_REG.PSC, psc); m.w(TIM_REG.ARR, arr); if (cfg.repetition) m.w(TIM_REG.RCR, rcr);
      m.w(TIM_REG.CCR1, ccr); m.w(TIM_REG.EGR, 1); m.w(TIM_REG.SR, 0); m.w(TIM_REG.CR1, cr1);
    };
    const a = make(cfg), b = make(cfg);
    setup(a); setup(b);
    for (let c = 1; c <= ticks; c++) { a.at(c); a.tim.sync(); }
    b.at(ticks); b.tim.sync();
    const va = a.tim.view(), vb = b.tim.view();
    const pick = (v: typeof va) => ({ cnt: v.cnt, psc: v.pscCount, sr: v.sr, cen: v.cen, upd: v.updates, rep: v.repCount, down: v.down, cc: v.ccMatches[0] > 0 });
    assert.deepEqual(pick(vb), pick(va), `Fall ${i}: ${cfg.name} psc=${psc} arr=${arr} rcr=${rcr} cr1=${cr1.toString(16)} ccr=${ccr} ticks=${ticks}`);
  }
});

test('Sehr großer Zeitsprung ist schnell (1 Stunde bei 48 MHz, Periode 1 ms)', () => {
  const m = make();
  m.w(TIM_REG.PSC, 47); m.w(TIM_REG.ARR, 999); m.w(TIM_REG.EGR, 1); m.w(TIM_REG.SR, 0); m.w(TIM_REG.CR1, 1);
  const t0 = performance.now();
  m.at(48_000_000 * 3600); m.tim.sync();
  assert.ok(performance.now() - t0 < 50);
  assert.equal(m.tim.view().updates, 1 + 3600 * 1000);
  assert.equal(m.r(TIM_REG.CNT), 0);
});

test('Nächstes Interrupt-Ereignis (für das Überspringen von Warteschleifen)', () => {
  const m = make();
  m.w(TIM_REG.PSC, 9); m.w(TIM_REG.ARR, 4); m.w(TIM_REG.EGR, 1); m.w(TIM_REG.CR1, 1);
  assert.equal(m.tim.ticksToNextIrqEvent(), Infinity, 'ohne UIE kein Ereignis');
  m.w(TIM_REG.DIER, 1);
  assert.equal(m.tim.ticksToNextIrqEvent(), 50);
  m.at(13);
  assert.equal(m.tim.ticksToNextIrqEvent(), 37);
});

test('Schreibprotokoll des Busses: Speicher wieder auf altem Stand = keine Wirkung (Warteschleifen-Erkennung)', () => {
  const bus = createStm32c031Bus();
  const a = 0x2000_0100;
  bus.write32(a, 0x1111);
  bus.startJournal();
  bus.write32(a, 0x2222);
  assert.equal(bus.journalClean(), false);
  bus.write32(a, 0x1111);            // z. B. LR einer anderen Funktion an derselben Stack-Stelle, danach wieder die alte
  assert.equal(bus.journalClean(), true);
  bus.write8(a + 1, 0x99);
  assert.equal(bus.journalClean(), false);
});
