// 0.24.0: Spule (Bourns RLB1014) mit Wicklungswiderstand und Eigenkapazität – Schwingkreis, RL-Glied, Abschaltspitze, Prüfungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAufbau, buildCircuit, solve, checkAufbau, spule, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { AufbauScene, TRACE_OPEN, type PinConfig } from '../src/scenes/aufbau.ts';

const HZ = 48e6;
const cfg = (bauteile: object[], draehte: unknown[]): AufbauConfig => { const r = parseAufbau(JSON.stringify({ bauteile, draehte })); assert.deepEqual(r.errors, []); return r.config!; };
const near = (a: number, b: number, tol: number, what = ''): void => { assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} statt ${b}`); };
const R = (id: string, ohm: number) => ({ id, typ: 'widerstand', eig: { ohm } });
const C = (id: string, uf: number) => ({ id, typ: 'kondensator', eig: { uf } });
const L = (id: string, mh: number) => ({ id, typ: 'spule', eig: { mh } });

/** Szene mit PA0 als Ausgang; `verlauf` = [t in s, U] am Netz eines Anschlusses */
function lauf(config: AufbauConfig, aus: Record<string, boolean> = { PA0: false }) {
  let now = 0;
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p in aus ? { mode: 'output', pull: 'none', driven: true, level: aus[p] } : { mode: 'analog', pull: 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz: HZ, config, pins });
  sc.attach({ now: () => now, drive: () => {} }); sc.reset();
  const tr: number[] = [];
  let schritte = 0;
  return {
    sc, get schritte() { return schritte; },
    bis(t: number) { const c = Math.round(t * HZ); while (now < c) { now = Math.min(c, now + Math.max(1, sc.nextEventCycles())); if (now >= sc.due) { sc.tick(); schritte++; } } const v = sc.view(); for (const x of v.trace) tr.push(x); return v; },
    pegel(pin: string, h: boolean) { aus[pin] = h; sc.outputEdge(pin, h, now); },
    verlauf(knoten: string): Array<[number, number]> { const n = buildCircuit(config).netOf.get(knoten)!; const o: Array<[number, number]> = []; for (let i = 0; i < tr.length; i += 3) if (tr[i + 1] === n && tr[i + 2] !== TRACE_OPEN) o.push([tr[i] / HZ, tr[i + 2]]); return o; },
  };
}

test('Kennwerte: Tabelle des Datenblatts, Eigenkapazität aus der Eigenresonanz, fremde Werte', () => {
  const s = (mh: number) => spule({ id: 'L1', typ: 'spule', x: 0, y: 0, drehung: 0, eig: { mh } });
  assert.deepEqual([s(10).R, s(10).Imax, s(0.1).R, s(100).R], [32, 0.045, 0.85, 300]);
  near(s(10).C, 28.1e-12, 0.1e-12, '10 mH, 0,3 MHz');
  near(s(10).Rp, 367e3, 2e3, 'Güte 50 bei 79,6 kHz');
  assert.equal(s(8).R, 32); assert.equal(s(8).L, 0.008);
});

test('ohne Zeitschritt: Spule = Wicklungswiderstand', () => {
  const c = buildCircuit(cfg([R('R1', 100), L('L1', 10)], [['Platine:3V3', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'Platine:GND']]));
  near(solve(c, { mcu: new Map(), closed: new Map(), pos: new Map() }).branchI.get('L1')!, 3.3 / 132, 5e-6);
});

test('RL-Glied: Strom steigt mit τ = L/R', () => {
  // PA0 (40 Ω) → 1 kΩ → 100 mH (300 Ω) → GND: τ = 0,1 / 1340 = 74,6 µs
  const a = lauf(cfg([R('R1', 1000), L('L1', 100)], [['Platine:PA0', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'Platine:GND']]));
  const tau = 0.1 / 1340, i = 3300 / 1340;
  a.bis(0.001); a.pegel('PA0', true);
  near(a.bis(0.001 + tau).partMa.L1, i * (1 - Math.exp(-1)), 0.02, 'nach τ (mA)');
  near(a.bis(0.001 + 3 * tau).partMa.L1, i * (1 - Math.exp(-3)), 0.02, 'nach 3 τ (mA)');
  near(a.bis(0.01).partMa.L1, i, 0.005, 'Endwert');
});

for (const [mh, uf, r] of [[10, 0.1, 10], [1, 0.01, 10], [100, 0.1, 100]] as const) test(`Reihenschwingkreis ${mh} mH, ${uf * 1000} nF: Frequenz und Dämpfung wie berechnet`, () => {
  const a = lauf(cfg([R('R1', r), L('L1', mh), C('C1', uf)], [['Platine:PA0', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:PA1']]));
  const s = spule({ id: 'L1', typ: 'spule', x: 0, y: 0, drehung: 0, eig: { mh } });
  const Rg = 40 + r + s.R + s.L / (uf * 1e-6) / s.Rp, d = Rg / (2 * s.L), w0 = 1 / Math.sqrt(s.L * uf * 1e-6), w = Math.sqrt(w0 * w0 - d * d), T = 2 * Math.PI / w, t0 = 0.001;
  a.bis(t0); a.pegel('PA0', true); a.bis(t0 + 6 * T);
  const soll = (t: number): number => 3.3 * (1 - Math.exp(-d * t) * (Math.cos(w * t) + (d / w) * Math.sin(w * t)));
  let n = 0;
  for (const [t, u] of a.verlauf('C1:1')) if (t > t0 + 1e-7) { n++; near(u, soll(t - t0), 0.09, `t = ${((t - t0) * 1e6).toFixed(1)} µs`); }
  assert.ok(n > 60, n + ' Punkte');
  const max = Math.max(...a.verlauf('C1:1').map((x) => x[1]));
  near(max, soll(T / 2), 0.03, 'Überschwingen');
  assert.ok(a.schritte < 900, a.schritte + ' Rechenschritte');
});

test('Schwingkreis: Jeder Sprung wird gleich gerechnet, auch nach langer Ruhe und bei Abfragen dazwischen', () => {
  const a = lauf(cfg([R('R1', 100), L('L1', 100), C('C1', 0.1)], [['Platine:PA0', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:PA1']]));
  const max: number[] = [];
  for (let k = 0; k < 25; k++) {
    const t = 0.02 * k + 0.001;
    a.bis(t); a.pegel('PA0', true); a.bis(t + k * 23e-6); a.sc.analogVoltage('PA1', 0); a.bis(t + 0.005);
    max.push(Math.max(...a.verlauf('C1:1').filter((x) => x[0] > t).map((x) => x[1])));
    a.pegel('PA0', false);
  }
  assert.ok(Math.max(...max) - Math.min(...max) < 0.03, max.join(' '));
});

test('Parallelschwingkreis: schwingt um 0 V, Verlauf auch negativ, klingt ab und kommt zur Ruhe', () => {
  // PA0 → 1 kΩ → Knoten; 10 mH und 100 nF nach GND
  const a = lauf(cfg([R('R1', 1000), L('L1', 10), C('C1', 0.1)], [['Platine:PA0', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'Platine:GND'], ['C1:1', 'L1:1'], ['C1:2', 'Platine:GND'], ['L1:1', 'Platine:PA1']]));
  a.bis(0.001); a.pegel('PA0', true); a.bis(0.004);
  const v = a.verlauf('L1:1').map((x) => x[1]);
  assert.ok(Math.max(...v) > 0.6 && Math.min(...v) < -0.05, `${Math.min(...v)} … ${Math.max(...v)}`);
  const n = a.schritte; a.bis(1); assert.ok(a.schritte - n < 1200, 'Ruhe: ' + (a.schritte - n));
});

const schalt = (diode: boolean): AufbauConfig => cfg([L('L1', 10), R('R1', 100), R('R2', 1000), { id: 'T1', typ: 'bc547' }, ...(diode ? [{ id: 'D1', typ: 'diode' }] : [])], [
  ['Platine:3V3', 'R1:1'], ['R1:2', 'L1:1'], ['L1:2', 'T1:C'], ['T1:E', 'Platine:GND'], ['Platine:PA0', 'R2:1'], ['R2:2', 'T1:B'], ['T1:C', 'Platine:PA1'], ...(diode ? [['D1:A', 'T1:C'], ['D1:K', 'L1:1']] : [])]);
test('Abschaltspitze am Transistor: ohne Diode hoch mit Warnung, mit Freilaufdiode begrenzt', () => {
  const lab = (d: boolean) => { const a = lauf(schalt(d)); a.bis(0.001); a.pegel('PA0', true); a.bis(0.005); a.pegel('PA0', false); const v = a.bis(0.0055); return { n: a.schritte, max: Math.max(...a.verlauf('T1:C').map((x) => x[1])), v }; };
  const o = lab(false), m = lab(true);
  assert.ok(o.max > 20 && o.max < 600, 'ohne Diode ' + o.max);   // höchstens I · √(L/C) = 24 mA · 19 kΩ
  assert.ok(o.v.live.some((p) => p.text.startsWith('PA1: Spannung')), JSON.stringify(o.v.live));
  assert.ok(o.n < 4000, 'Rechenschritte ' + o.n);
  assert.ok(m.max < 5, 'mit Diode ' + m.max);
  assert.ok(!m.v.live.some((p) => p.text.includes('Spannung')), JSON.stringify(m.v.live));
  assert.ok(checkAufbau(buildCircuit(schalt(false))).some((p) => p.text.startsWith('L1: Freilaufdiode fehlt')));
  assert.deepEqual(checkAufbau(buildCircuit(schalt(true))), []);
});

test('Spulenstrom über I_DC wird gemeldet', () => {
  const a = lauf(cfg([L('L1', 10)], [['Platine:5V', 'L1:1'], ['L1:2', 'Platine:GND']]), {});
  assert.ok(a.bis(0.01).live.some((p) => /^L1: Spulenstrom 156 mA/.test(p.text)), JSON.stringify(a.sc.view().live));
});
