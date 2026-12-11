// Input Capture der Timer (seit 0.13.0, RM0490 18.3.6): Flankenwahl, Vorteiler, Überfassung, Löschen durch Lesen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Timer, STM32C031_TIM3, TIM_REG, type TimerConfig } from '../src/index.ts';

function make(cfg: TimerConfig = STM32C031_TIM3) {
  const bus = createStm32c031Bus();
  let t = 0;
  const raised: number[] = [];
  const tim = attachStm32c031Timer(bus, cfg, { now: () => t, raise: (n) => raised.push(n), rcc: (off) => (off === cfg.rccOffset ? 1 << cfg.rccBit : 0) });
  const w = (reg: number, v: number) => bus.write32(cfg.base + reg, v);
  const r = (reg: number) => bus.read32(cfg.base + reg);
  /** Zähler mit PSC 9 (÷10), ARR 0xFFFF, CC1 als Eingang TI1 */
  const start = (ccmr1 = 0x01, ccer = 0x01) => {
    w(TIM_REG.PSC, 9); w(TIM_REG.ARR, 0xffff); w(TIM_REG.EGR, 1); w(TIM_REG.SR, 0);
    w(TIM_REG.CCMR1, ccmr1); w(TIM_REG.CCER, ccer); w(TIM_REG.DIER, 1 << 1); w(TIM_REG.CR1, 1);
  };
  return { tim, w, r, raised, start, at: (c: number) => { t = c; } };
}

test('steigende Flanke: CCR1 = CNT im Flankenzyklus, CC1IF, IRQ; Lesen von CCR1 löscht CC1IF', () => {
  const m = make();
  m.start();
  m.at(1234); m.tim.inputEdge(0, true);
  assert.equal(m.r(TIM_REG.SR) & 2, 2);
  assert.deepEqual(m.raised, [16]);
  assert.equal(m.r(TIM_REG.CCR1), 123);
  assert.equal(m.r(TIM_REG.SR) & 2, 0, 'Lesen löscht CC1IF');
  m.at(2000); m.tim.inputEdge(0, false);
  assert.equal(m.r(TIM_REG.SR) & 2, 0, 'fallende Flanke wird ignoriert');
});

test('fallende Flanke (CC1P) und beide Flanken (CC1P + CC1NP)', () => {
  const f = make();
  f.start(0x01, 0x03);
  f.at(500); f.tim.inputEdge(0, true);
  assert.equal(f.r(TIM_REG.SR) & 2, 0);
  f.at(700); f.tim.inputEdge(0, false);
  assert.equal(f.r(TIM_REG.CCR1), 70);
  const b = make();
  b.start(0x01, 0x0b);
  b.at(500); b.tim.inputEdge(0, true);
  assert.equal(b.r(TIM_REG.CCR1), 50);
  b.at(900); b.tim.inputEdge(0, false);
  assert.equal(b.r(TIM_REG.CCR1), 90);
});

test('Vorteiler IC1PSC = 10: nur jede 4. Flanke erfasst', () => {
  const m = make();
  m.start(0x01 | (2 << 2));
  let n = 0;
  for (let i = 1; i <= 8; i++) {
    m.at(i * 100); m.tim.inputEdge(0, true);
    if (m.tim.view().captures[0] !== n) { n = m.tim.view().captures[0]; assert.equal(i % 4, 0, 'Erfassung bei Flanke ' + i); }
  }
  assert.equal(n, 2);
});

test('Überfassung: zweite Erfassung ohne Lesen setzt CC1OF; Kanal ohne CC1E erfasst nicht', () => {
  const m = make();
  m.start();
  m.at(100); m.tim.inputEdge(0, true);
  m.at(200); m.tim.inputEdge(0, true);
  assert.equal(m.r(TIM_REG.SR) & (1 << 9), 1 << 9);
  const o = make();
  o.start(0x01, 0x00);
  o.at(100); o.tim.inputEdge(0, true);
  assert.equal(o.tim.view().captures[0], 0);
});

test('CC2S = 10: Kanal 2 erfasst Flanken von TI1; CCR im Eingangsmodus nicht beschreibbar', () => {
  const m = make();
  m.start(0x02 << 8, 0x10);
  m.at(300); m.tim.inputEdge(0, true);
  assert.equal(m.r(TIM_REG.CCR2), 30);
  m.w(TIM_REG.CCR2, 999);
  assert.equal(m.r(TIM_REG.CCR2), 30);
});

test('Kanal als Ausgang wertet Flanken nicht aus (PWM-Pins melden ihre eigenen Flanken)', () => {
  const m = make();
  m.start(0x60, 0x01);   // PWM 1
  m.at(100); m.tim.inputEdge(0, true);
  assert.equal(m.tim.view().captures[0], 0);
});
