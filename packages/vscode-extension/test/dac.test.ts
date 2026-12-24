// D/A-Wandler der Gruppe DAC (seit 0.33.0): Ausgabewert aus der PWM, U_a nach dem RC-Glied, Verlauf für „Signale“.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAC, DacOutput } from '../src/scenes/dac.ts';

const HZ = 48e6, T = 48000;   // 1 kHz wie bei STM32duino
function rig(bits: number | null = 12) {
  let now = 0;
  const d = new DacOutput({ clockHz: HZ, now: () => now, bits: () => bits });
  d.reset();
  return {
    d,
    get now() { return now; },
    wait(s: number) { now += Math.round(s * HZ); },
    /** PWM: Dauer, Periode und Pulsbreite in Zyklen */
    pwm(s: number, period: number, high: number) { const end = now + s * HZ; while (now < end) { d.edge(true, now); now += high; d.edge(false, now); now += period - high; } },
  };
}
/** Verlauf zum Zyklus c (Wert gilt bis zum nächsten Punkt) */
const at = (tr: number[], c: number): number => { let v = 0; for (let i = 0; i < tr.length && tr[i] <= c; i += 3) v = tr[i + 2]; return v; };

test('U_a folgt der e-Funktion des RC-Glieds und erreicht x / (2^n − 1) · 3,3 V', () => {
  const r = rig(), x = 1861, high = Math.floor(x * T / 4095);
  let t = 0;
  for (const dt of [0.05, 0.05, 0.1, 0.3]) {
    r.pwm(dt, T, high); t += dt;
    const soll = (high / T) * DAC.vref * (1 - Math.exp(-t / (DAC.r * DAC.c)));
    assert.ok(Math.abs(r.d.view().u - soll) < 0.01, `${r.d.view().u} statt ${soll} nach ${t} s`);
  }
  r.pwm(1, T, high);
  const v = r.d.view();
  assert.deepEqual([v.x, v.bits, v.exact], [x, 12, true]);
  assert.ok(Math.abs(v.u - (x / 4095) * 3.3) < 0.006, String(v.u));
});

test('jeder Ausgabewert bei 12 Bit wird aus der PWM richtig zurückgerechnet, 0 und 4095 ohne Flanken', () => {
  const r = rig();
  for (let x = 1; x < 4095; x += 7) { r.pwm(0.004, T, Math.floor(x * T / 4095)); assert.equal(r.d.view().x, x); }
  r.d.edge(true, r.now); r.wait(1);
  assert.deepEqual([r.d.view().x, r.d.view().duty], [4095, 1]); assert.ok(Math.abs(r.d.view().u - 3.3) < 1e-3);
  r.d.edge(false, r.now); r.wait(1);
  assert.deepEqual([r.d.view().x, r.d.view().duty], [0, 0]); assert.ok(r.d.view().u < 1e-3);
  // nach langem Stillstand wieder PWM: sofort der richtige Wert
  r.pwm(0.003, T, T / 2); assert.equal(r.d.view().duty, 0.5);
});

test('Auflösung aus dem Programm; bei 16 Bit reicht die PWM nicht für jeden Wert (≈)', () => {
  for (const [bits, x, exact] of [[8, 200, true], [10, 700, true], [16, 30000, false]] as const) {
    const r = rig(bits); r.pwm(0.01, T, Math.floor(x * T / (2 ** bits - 1)));
    const v = r.d.view();
    assert.ok(Math.abs(v.x - x) <= (exact ? 0 : 1), `${v.x} statt ${x}`);
    assert.deepEqual([v.bits, v.exact], [bits, exact]);
  }
  assert.equal(rig(null).d.view().bits, 12, 'unbekannt = 12 Bit');
});

test('Verlauf: 1 kHz glatt, 50 Hz mit der gerechneten Welligkeit, Zeiten aufsteigend, jeder Punkt nur einmal', () => {
  const fast = rig(), slow = rig();
  fast.pwm(1, T, T / 2); slow.pwm(1, 20 * T, 10 * T);
  const f = fast.d.view().trace, s = slow.d.view().trace;
  for (const tr of [f, s]) for (let i = 3; i < tr.length; i += 3) assert.ok(tr[i] >= tr[i - 3], 'aufsteigend');
  const band = (tr: number[]): number => { const v: number[] = []; for (let k = 0; k < 400; k++) v.push(at(tr, (0.8 + k * 0.0005) * HZ)); return Math.max(...v) - Math.min(...v); };
  assert.ok(band(f) < 0.005, `1 kHz: ${band(f)} V`);
  const q = Math.exp(-0.01 / 0.1), soll = 3.3 * (1 - q) / (1 + q);   // eingeschwungen, Tastgrad 50 %, 10 ms je Halbwelle
  assert.ok(Math.abs(band(s) - soll) < 0.02, `50 Hz: ${band(s)} statt ${soll} V`);
  assert.deepEqual(fast.d.view().trace, []);
});

test('Verlauf: Sprung auf dauernd HIGH folgt der Ladekurve, Neustart beginnt eine neue Epoche bei 0 V', () => {
  const r = rig(), tr: number[] = [];
  r.d.edge(true, 0);
  for (let i = 0; i < 60; i++) { r.wait(0.01); tr.push(...r.d.view().trace); }
  for (const t of [0.05, 0.1, 0.2, 0.5]) assert.ok(Math.abs(at(tr, t * HZ) - 3.3 * (1 - Math.exp(-t / 0.1))) < 0.015, `${t} s: ${at(tr, t * HZ)}`);
  const before = r.d.view().traceEpoch;
  r.d.reset();
  const v = r.d.view();
  assert.notEqual(v.traceEpoch, before); assert.deepEqual([v.u, v.x, v.trace.slice(2)], [0, 0, [0]]);
});

test('zwei Ansichten im selben Zyklus erzeugen keinen Ausreißer im Verlauf', () => {
  const r = rig(), tr: number[] = [];
  r.d.edge(true, 0);
  for (let i = 0; i < 60; i++) { r.wait(0.01); for (let k = 0; k < 3; k++) tr.push(...r.d.view().trace); }
  for (let i = 3; i < tr.length; i += 3) assert.ok(tr[i + 2] >= tr[i - 1] - 1e-9, `${tr[i - 1]} V → ${tr[i + 2]} V`);
});
