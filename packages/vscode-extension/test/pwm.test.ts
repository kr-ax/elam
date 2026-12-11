import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';

// Handassembliert (core/tools/gen_pwm_fixture.py): TIM3 1 kHz an PB4 (AF1), 25 %; jede fallende Flanke an PA7 +25 %.
const elf = new URL('../../core/test/fixtures/pwm-tim3-pb4-pa7.elf', import.meta.url);
const HZ = 48_000_000;

function runFull(sim: Simulator, ms: number): void {
  let now = Date.now() + 1;
  for (let i = 0; i < ms / 16; i++) { now += 16; sim.tick(now, 5000); }
}

/** Steigende/fallende Flanken von PB4 aus dem Timing-Diagramm → Perioden und HIGH-Zeiten in Zyklen. */
function measure(sim: Simulator, fromCycle: number): { periods: number[]; highs: number[] } {
  const ev = sim.snapshot().timing!.events.filter((e) => e[2] === 'PB4' && e[1] >= fromCycle);
  const periods: number[] = [], highs: number[] = [];
  for (let i = 0; i + 2 < ev.length; i++) {
    if (ev[i][3] !== 1) continue;
    periods.push(ev[i + 2][1] - ev[i][1]);
    highs.push(ev[i + 1][1] - ev[i][1]);
  }
  return { periods, highs };
}

test('PWM-Firmware (TIM3, PB4): Timing-Diagramm zeigt 1 kHz mit 25 %, nach Tastendruck 50 %; PB4 gilt als verwendet', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(elf)));
  sim.setSpeed(1);
  sim.setTimingView(true);
  sim.setInputs({});
  sim.start();
  runFull(sim, 40);
  const s = sim.snapshot();
  assert.equal(s.state, 'running', s.message);
  assert.ok(s.timing!.used.includes('PB4'), 'PB4 im Timing-Diagramm');
  const a = measure(sim, 0);
  assert.ok(a.periods.length >= 20, `genug Perioden: ${a.periods.length}`);
  for (const p of a.periods.slice(1)) assert.equal(p, HZ / 1000, 'Periode genau 48 000 Takte (1 ms)');
  for (const h of a.highs.slice(1)) assert.equal(h, HZ / 4000, 'HIGH genau 12 000 Takte (25 %)');
  const pin = s.pins.find((p) => p.name === 'PB4')!;
  assert.equal(pin.mode, 'af');
  assert.equal(pin.afName, 'TIM3_CH1');
  // Taster an PA7 drücken (gegen Masse): ab dem nächsten Update 50 %
  sim.setInputs({ PA7: false });
  const c0 = sim.snapshot().cycles;
  runFull(sim, 40);
  const b = measure(sim, c0 + HZ / 500);   // 2 ms Abstand: Vorladen wirkt erst beim nächsten Überlauf
  assert.ok(b.highs.length >= 20);
  for (const h of b.highs) assert.equal(h, HZ / 2000, 'HIGH 24 000 Takte (50 %)');
  for (const p of b.periods) assert.equal(p, HZ / 1000);
});

test('Szene Förderband mit PWM-Firmware: misst 25 % bei 1 kHz, Tastendruck PA7 → 50 %, nichts kippt (Schritte ≤ 25 %)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(elf)));
  sim.setScene('conveyor');
  sim.setSpeed(1);
  sim.start();
  runFull(sim, 3000);
  let v = sim.snapshot().scene as import('../src/scenes/conveyor.ts').ConveyorView;
  assert.equal(v.id, 'conveyor');
  assert.ok(Math.abs(v.motor.duty - 0.25) < 1e-9 && Math.abs(v.motor.hz - 1000) < 1e-6, JSON.stringify(v.motor));
  assert.ok(Math.abs(v.v - 0.25) < 0.02, String(v.v));
  sim.setInputs({ PA7: false });
  runFull(sim, 3000);
  v = sim.snapshot().scene as import('../src/scenes/conveyor.ts').ConveyorView;
  assert.ok(Math.abs(v.motor.duty - 0.5) < 1e-9, JSON.stringify(v.motor));
  assert.ok(Math.abs(v.v - 0.5) < 0.03, String(v.v));
  assert.equal(v.stats.tipEvents, 0);
  assert.equal(v.checks.find((c) => c.id === 'B1')!.status, 'pass');
  assert.equal(v.pressed.PA7, true);
});

test('Echte ELF (STM32duino analogWrite, 50 Hz, 16 Bit) an PC7 mit Szene „Schranke mit Servo“: Pulse 1,0/1,5/2,0 ms, Periode 20 ms, Schranke 0°/45°/90°', () => {
  // main_test_servo_schranke.cpp: analogWriteFrequency(50); analogWriteResolution(16); 3277 / 4915 / 6554 je 2 s
  const servoElf = new URL('../../core/test/fixtures/servo-test-analogwrite-pc7.elf', import.meta.url);
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(servoElf)));
  sim.setScene('servo');
  sim.setTimingView(true);
  sim.setSpeed(1);
  sim.start();
  const ev: Array<[number, number, string, number]> = [];
  const at: Record<string, number> = {};
  let now = Date.now() + 1;
  while (sim.snapshot().simSeconds < 9.2) {
    now += 16; sim.tick(now, 5000);
    const s = sim.snapshot();
    for (const e of s.timing!.events) if (e[2] === 'PC7') ev.push(e);
    sim.markTimingSent(s.timing!.last);
    for (const t of [1.5, 3.5, 5.5, 7.5, 9.1]) if (s.simSeconds >= t && at[t] === undefined) at[t] = (s.scene as import('../src/scenes/servo.ts').ServoBarrierView).angle;
  }
  assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  // 4915 → CCR 4799 → 1,4997 ms → 44,97° (der Servo rechnet linear)
  assert.deepEqual([at[1.5], at[3.5], at[5.5], at[7.5], at[9.1]].map((x) => Math.round(x * 10) / 10), [0, 45, 90, 45, 0]);
  const pulses: Array<[number, number]> = [];
  for (let i = 0; i + 1 < ev.length; i++) if (ev[i][3] === 1 && ev[i + 1][3] === 0) pulses.push([ev[i][1], ev[i + 1][1] - ev[i][1]]);
  const later = pulses.slice(2);                 // die ersten Pulse fallen in die Einrichtung des Timers
  assert.ok(later.length > 400);
  for (let i = 1; i < later.length; i++) assert.equal(later[i][0] - later[i - 1][0], HZ / 50, 'Periode 20 ms');
  // CCR = Wert · (ARR+1) / 65535, abgeschnitten (PSC 14, ARR 63999): 3200 / 4799 / 6400 Schritte zu 15 Takten
  assert.deepEqual([...new Set(later.map((p) => p[1]))].sort((a, b) => a - b), [48000, 71985, 96000]);
  const pin = sim.snapshot().pins.find((p) => p.name === 'PC7')!;
  assert.equal(pin.afName, 'TIM3_CH2');
});

test('Echte ELF Förderband (STM32duino analogWrite 1 kHz, 16 Bit, Rampe): Start 30 %, schneller 40/50/60 %, langsamer 50 %, Stop 0 %, nichts kippt, Lampe folgt', () => {
  // main_test_foerderband.cpp: Taster gegen GND (PA7 Start, PA0 Stop, PA1 schneller, PA4 langsamer), Rampe 1 % je 20 ms
  const cvElf = new URL('../../core/test/fixtures/foerderband-test-analogwrite-pb4.elf', import.meta.url);
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(cvElf)));
  sim.setScene('conveyor');
  sim.setSpeed(1);
  sim.start();
  type CV = import('../src/scenes/conveyor.ts').ConveyorView;
  const v = (): CV => sim.snapshot().scene as CV;
  const press = (pin: string): void => { sim.setInputs({ [pin]: false }); runFull(sim, 200); sim.setInputs({}); runFull(sim, 100); };
  runFull(sim, 500);
  assert.equal(v().motor.duty, 0);
  assert.equal(v().lamp, false);
  const steps: Array<[string, number]> = [['PA7', 0.3], ['PA1', 0.4], ['PA1', 0.5], ['PA1', 0.6], ['PA4', 0.5], ['PA0', 0]];
  for (const [pin, want] of steps) {
    press(pin);
    runFull(sim, 2500);
    const m = v().motor;
    assert.ok(Math.abs(m.duty - want) < 0.002, `${pin}: Tastgrad ${m.duty} statt ${want}`);
    if (want > 0) assert.ok(Math.abs(m.hz - 1000) < 0.5, `${pin}: ${m.hz} Hz`);
    assert.equal(v().lamp, want > 0, `${pin}: Lampe`);
  }
  assert.equal(v().stats.tipEvents, 0, 'Rampe: keine Flasche kippt');
  assert.ok(v().stats.delivered >= 2);
  assert.equal(sim.snapshot().pins.find((p) => p.name === 'PB4')!.afName, 'TIM3_CH1');
  assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
});
