import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStm32c031Bus, attachStm32c031Timer, attachStm32c031Gpio, connectTimerOutputs, TIMER_PIN_ROUTES,
  STM32C031_TIMERS, STM32C031_TIM3, STM32C031_TIM1, TIM_REG, type TimerConfig,
} from '../src/index.ts';

// CCMR1: OC1M in Bits 6:4, OC1PE Bit 3; OC2M in Bits 14:12
const PWM1 = 6 << 4, PWM2 = 7 << 4, TOGGLE = 3 << 4, FORCE_ACT = 5 << 4, FORCE_INACT = 4 << 4, OC1PE = 1 << 3;

function make(cfg: TimerConfig = STM32C031_TIM3) {
  const bus = createStm32c031Bus();
  let t = 0;
  const edges: Array<[number, boolean | null]> = [];
  const tim = attachStm32c031Timer(bus, cfg, {
    now: () => t, raise: () => {},
    rcc: (off) => (off === cfg.rccOffset ? 1 << cfg.rccBit : 0),
    onOutput: (c) => edges.push([c, tim.outputLevel(0)]),
  });
  const w = (reg: number, v: number) => bus.write32(cfg.base + reg, v);
  return { bus, tim, w, edges, at: (c: number) => { t = c; tim.sync(); } };
}

/** TIM3 Kanal 1: PSC 0, ARR 9 (10 Takte), CCR1 = c, PWM-Modus 1, Ausgang an, Start bei t = 0. */
function pwm(c: number, mode = PWM1, extra = 0) {
  const m = make();
  m.w(TIM_REG.ARR, 9);
  m.w(TIM_REG.CCR1, c);
  m.w(TIM_REG.CCMR1, mode | extra);
  m.w(TIM_REG.CCER, 1);
  m.w(TIM_REG.CR1, 1);
  return m;
}

test('PWM 1 aufwärts: HIGH solange CNT < CCR1; Flanken zyklengenau bei CNT = CCR1 und beim Überlauf', () => {
  const m = pwm(3);
  m.at(35);
  assert.deepEqual(m.edges, [[0, true], [3, false], [10, true], [13, false], [20, true], [23, false], [30, true], [33, false]]);
});

test('Ein großer Zeitsprung (1000 Perioden auf einmal) liefert jede Flanke mit ihrem genauen Zyklus', () => {
  const m = pwm(4);
  m.at(10_000);
  assert.equal(m.edges.length, 1 + 2 * 1000);
  for (let k = 0; k < 1000; k++) {
    assert.deepEqual(m.edges[1 + 2 * k], [10 * k + 4, false]);
    assert.deepEqual(m.edges[2 + 2 * k], [10 * k + 10, true]);
  }
});

test('Nächstes Ereignis für die CPU: auch ohne Interrupt-Freigabe meldet der Timer die nächste Flanke', () => {
  const m = pwm(3);
  m.at(1);
  assert.equal(m.tim.ticksToNextIrqEvent(), 1);   // CNT 2 → mögliche Änderung bei CCR−1 = 2
  m.at(3);
  assert.equal(m.tim.ticksToNextIrqEvent(), 7);   // nächste Änderung beim Überlauf (Zyklus 10)
  m.w(TIM_REG.CCER, 0);                           // Ausgang aus → kein Ereignis mehr
  assert.equal(m.tim.ticksToNextIrqEvent(), Infinity);
});

test('PWM 2, Polarität CC1P und Ausgang aus (CC1E = 0)', () => {
  const a = pwm(3, PWM2);
  a.at(12);
  assert.deepEqual(a.edges, [[0, false], [3, true], [10, false]]);
  const b = make();
  b.w(TIM_REG.ARR, 9); b.w(TIM_REG.CCR1, 3); b.w(TIM_REG.CCMR1, PWM1); b.w(TIM_REG.CCER, 1 | 2); b.w(TIM_REG.CR1, 1);
  b.at(12);
  assert.deepEqual(b.edges, [[0, false], [3, true], [10, false]], 'CC1P kehrt um');
  const c = make();
  c.w(TIM_REG.ARR, 9); c.w(TIM_REG.CCR1, 3); c.w(TIM_REG.CCMR1, PWM1); c.w(TIM_REG.CR1, 1);
  c.at(30);
  assert.deepEqual(c.edges, [], 'ohne CC1E kein Ausgang');
  assert.equal(c.tim.outputLevel(0), null);
});

test('Grenzfälle: CCR1 = 0 → immer LOW, CCR1 > ARR → immer HIGH (keine Flanken)', () => {
  const z = pwm(0);
  z.at(100);
  assert.deepEqual(z.edges, [[0, false]]);
  const f = pwm(10);
  f.at(100);
  assert.deepEqual(f.edges, [[0, true]]);
});

test('Tastgrad ändern: ohne OC1PE sofort, mit OC1PE erst beim nächsten Überlauf', () => {
  const a = pwm(3);
  a.at(11); a.w(TIM_REG.CCR1, 6);
  a.at(29);
  assert.deepEqual(a.edges, [[0, true], [3, false], [10, true], [16, false], [20, true], [26, false]]);
  const b = pwm(3, PWM1, OC1PE);
  b.w(TIM_REG.EGR, 1);            // UG lädt CCR1 (Vorlade-Register) – Zähler beginnt bei 0
  b.at(11); b.w(TIM_REG.CCR1, 6);
  b.at(29);
  assert.deepEqual(b.edges, [[0, true], [3, false], [10, true], [13, false], [20, true], [26, false]]);
});

test('Umschalten bei Gleichheit (Toggle) und erzwungene Pegel', () => {
  const m = pwm(5, TOGGLE);
  m.at(31);
  assert.deepEqual(m.edges, [[0, false], [5, true], [15, false], [25, true]]);
  m.w(TIM_REG.CCMR1, FORCE_INACT);
  m.w(TIM_REG.CCMR1, FORCE_ACT);
  m.at(60);
  assert.deepEqual(m.edges.slice(4), [[31, false], [31, true]]);
});

test('Zentriert (CMS = 01): symmetrische Pulse um den Zählerstand 0', () => {
  const m = make();
  m.w(TIM_REG.ARR, 10); m.w(TIM_REG.CCR1, 4); m.w(TIM_REG.CCMR1, PWM1); m.w(TIM_REG.CCER, 1);
  m.w(TIM_REG.CR1, 1 | (1 << 5));
  m.at(45);
  // aufwärts 0..10 (LOW ab CNT 4), abwärts 10..0 (HIGH ab CNT 4, RM0490 Bild 93): Periode 20 Takte, 8 Takte HIGH
  assert.deepEqual(m.edges, [[0, true], [4, false], [16, true], [24, false], [36, true], [44, false]]);
});

test('TIM1 braucht die Hauptfreigabe BDTR.MOE', () => {
  const m = make(STM32C031_TIM1);
  m.w(TIM_REG.ARR, 9); m.w(TIM_REG.CCR1, 3); m.w(TIM_REG.CCMR1, PWM1); m.w(TIM_REG.CCER, 1); m.w(TIM_REG.CR1, 1);
  m.at(20);
  assert.deepEqual(m.edges, [], 'ohne MOE kein Ausgang');
  m.w(TIM_REG.BDTR, 0x8000);
  m.at(31);
  assert.deepEqual(m.edges, [[20, true], [23, false], [30, true]]);
});

test('Pinzuordnung aus DS13867: Beispiele, Gegentaktausgänge mit „n“', () => {
  const has = (pin: string, af: number, timer: string, ch: number) =>
    TIMER_PIN_ROUTES.some((r) => r.pin === pin && r.af === af && r.timer === timer && r.channel === ch);
  assert.ok(has('PB4', 1, 'TIM3', 1), 'D5');
  assert.ok(has('PC7', 1, 'TIM3', 2), 'D9');
  assert.ok(has('PB3', 1, 'TIM1', 2), 'D3');
  assert.ok(has('PB0', 1, 'TIM3', 3), 'D10');
  assert.ok(has('PA7', 4, 'TIM14', 1), 'D11');
  assert.ok(has('PA11', 2, 'TIM1', 4));
  for (const [pin, af, timer, ch] of [['PB0', 2, 'TIM1', 2], ['PA7', 2, 'TIM1', 1], ['PA2', 2, 'TIM16', 1]] as const) {
    assert.equal(TIMER_PIN_ROUTES.find((r) => r.pin === pin && r.af === af && r.timer === timer && r.channel === ch)?.n, true, pin);
  }
});

/** Vollständiger Aufbau: GPIO + alle Timer, Ausgänge verbunden. */
function full() {
  const bus = createStm32c031Bus();
  let t = 0;
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  const timers = STM32C031_TIMERS.map((cfg) => attachStm32c031Timer(bus, cfg, {
    now: () => t, raise: () => {}, rcc: (off) => gpio.rccRegister(off), onOutput: (c) => gpio.peripheralOutputChanged(c),
  }));
  connectTimerOutputs(gpio, timers);
  const tim3 = timers[1];
  bus.write32(0x4002_1034, 0b11);                    // RCC_IOPENR: GPIOA, GPIOB
  bus.write32(0x4002_103c, 1 << 1);                  // RCC_APBENR1: TIM3
  const B = 0x5000_0400;
  return { bus, gpio, tim3, at: (c: number) => { t = c; tim3.sync(); }, B };
}

test('PB4 im AF-Modus mit AF1 zeigt TIM3_CH1: Pegel, „getrieben“, Flanken im Protokoll (Timing-Diagramm), Aktivität', () => {
  const m = full();
  const T = STM32C031_TIM3.base;
  m.bus.write32(m.B + 0x00, (m.bus.read32(m.B) & ~(3 << 8)) | (2 << 8));   // MODER4 = AF
  m.bus.write32(m.B + 0x20, 1 << 16);                                      // AFRL4 = 1
  m.bus.write32(T + TIM_REG.ARR, 9); m.bus.write32(T + TIM_REG.CCR1, 3);
  m.bus.write32(T + TIM_REG.CCMR1, PWM1);
  const seq0 = m.gpio.lastEventSeq;
  m.bus.write32(T + TIM_REG.CCER, 1);    // Ausgang an: OC1REF = (CNT 0 < CCR1) = 1 → Pin sofort HIGH, auch bei stehendem Zähler
  m.bus.write32(T + TIM_REG.CR1, 1);
  const act0 = m.bus.activity;
  m.at(25);
  const ev = m.gpio.eventsSince(seq0).filter((e) => e.port === 'B' && e.pin === 4).map((e) => [e.cycle, e.level]);
  assert.deepEqual(ev, [[0, true], [3, false], [10, true], [13, false], [20, true], [23, false]]);
  assert.ok(m.bus.activity >= act0 + 5, 'jede Flanke zählt als Aktivität');
  const pin = m.gpio.ports().find((p) => p.port === 'B')!.pins[4];
  assert.equal(pin.mode, 'af');
  assert.equal(pin.driven, true);
  assert.equal(pin.level, false);
  assert.ok(m.gpio.usedPins().some((p) => p.port === 'B' && p.pin === 4), 'Pin gilt als verwendet (Timing-Diagramm)');
  assert.equal((m.bus.read32(m.B + 0x10) >>> 4) & 1, 0, 'IDR liest den Ausgang');
  m.at(30);
  assert.equal((m.bus.read32(m.B + 0x10) >>> 4) & 1, 1);
});

test('Falsche AF-Nummer: Pin wird nicht getrieben (wie Eingang); AF-Wechsel schaltet den Ausgang zu', () => {
  const m = full();
  const T = STM32C031_TIM3.base;
  m.bus.write32(m.B + 0x00, (m.bus.read32(m.B) & ~(3 << 8)) | (2 << 8));   // AF, aber AFRL4 = 0 (SPI1_MISO)
  m.bus.write32(T + TIM_REG.ARR, 9); m.bus.write32(T + TIM_REG.CCR1, 5);
  m.bus.write32(T + TIM_REG.CCMR1, PWM1); m.bus.write32(T + TIM_REG.CCER, 1); m.bus.write32(T + TIM_REG.CR1, 1);
  m.at(2);
  let pin = m.gpio.ports().find((p) => p.port === 'B')!.pins[4];
  assert.equal(pin.driven, false);
  assert.equal(pin.level, false);
  m.bus.write32(m.B + 0x20, 1 << 16);
  pin = m.gpio.ports().find((p) => p.port === 'B')!.pins[4];
  assert.equal(pin.driven, true);
  assert.equal(pin.level, true);
});

// ---- Gegentaktausgänge OCxN (seit 0.22.0) ----
const N_PWM = (ccer: number, ccmr = PWM1): { at: (c: number) => void; w: (r: number, v: number) => void; n: Array<[number, boolean | null]>; tim: ReturnType<typeof attachStm32c031Timer> } => {
  const bus = createStm32c031Bus(); let t = 0; const n: Array<[number, boolean | null]> = [];
  const cfg = STM32C031_TIM1;
  const tim = attachStm32c031Timer(bus, cfg, { now: () => t, raise: () => {}, rcc: (off) => (off === cfg.rccOffset ? 1 << cfg.rccBit : 0), onOutput: (c) => n.push([c, tim.outputLevelN(0)]) });
  const w = (reg: number, v: number): void => bus.write32(cfg.base + reg, v);
  w(TIM_REG.ARR, 9); w(TIM_REG.CCR1, 3); w(TIM_REG.CCMR1, ccmr); w(TIM_REG.CCER, ccer); w(TIM_REG.CR1, 1);
  return { at: (c) => { t = c; tim.sync(); }, w, n, tim };
};

test('OCxN allein (CC1NE): wie OCxREF, erst mit MOE; CC1NP kehrt um; Ereignisse für die CPU', () => {
  const m = N_PWM(4); m.at(20); assert.deepEqual(m.n, [], 'ohne MOE kein Ausgang');
  m.w(TIM_REG.BDTR, 0x8000); m.at(31);
  assert.deepEqual(m.n, [[20, true], [23, false], [30, true]]);
  assert.equal(m.tim.outputLevel(0), null); assert.ok(m.tim.ticksToNextIrqEvent() <= 2);
  const p = N_PWM(4 | 8); p.w(TIM_REG.BDTR, 0x8000); p.at(4); assert.deepEqual(p.n, [[0, false], [3, true]]);
});

test('OCx und OCxN zusammen: OCxN ist das Gegenteil von OCx', () => {
  const m = N_PWM(1 | 4); m.w(TIM_REG.BDTR, 0x8000);
  for (const c of [1, 5, 12, 17]) { m.at(c); assert.equal(m.tim.outputLevelN(0), !m.tim.outputLevel(0), String(c)); }
  m.w(TIM_REG.CCER, 0); assert.equal(m.tim.outputLevelN(0), null);
});

test('Kanäle ohne Gegentaktausgang bleiben ungetrieben (TIM3, TIM1 Kanal 4)', () => {
  const m = pwm(3); m.w(TIM_REG.CCER, 4); m.at(5); assert.equal(m.tim.outputLevelN(0), null); assert.equal(m.tim.outputLevelN(3), null);
});
