// 0.22.0, Stufe 1: zeitabhängige Schaltungsrechnung (Kondensator, Rückwärts-Euler) und Eingangsschwellen mit Hysterese.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAufbau, buildCircuit, solve, checkAufbau, PART_TYPES, CAP_STEP, V_IL, V_IH, V_SW_UP, V_SW_DN,
  type McuPinState, type AufbauConfig,
} from '../src/scenes/aufbau-model.ts';
import { AufbauScene, type PinConfig } from '../src/scenes/aufbau.ts';

const out = (level: boolean): McuPinState => ({ driven: true, level, pull: 'none' });
const inp = (): McuPinState => ({ driven: false, level: false, pull: 'none' });
const cfg = (o: object): AufbauConfig => { const r = parseAufbau(JSON.stringify(o)); assert.deepEqual(r.errors, []); return r.config!; };
const near = (a: number | null | undefined, b: number, tol: number, what = ''): void => { assert.ok(a !== null && a !== undefined && Math.abs(a - b) <= tol, `${what}: ${a} statt ${b}`); };

// PA0 → 10 kΩ → C → GND, PA1 misst am Kondensator
const rc = (uf: number): AufbauConfig => cfg({
  bauteile: [{ id: 'R1', typ: 'widerstand', eig: { ohm: 10000 } }, { id: 'C1', typ: 'kondensator', eig: { uf } }],
  draehte: [['Platine:PA0', 'R1:1'], ['R1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:PA1']],
});

test('Kondensator: Datei, in der Bibliothek, Prüfung ohne Befund', () => {
  const c = buildCircuit(rc(1));
  assert.ok(PART_TYPES.includes('kondensator'));
  assert.deepEqual(checkAufbau(c), []);
});

test('RC-Glied: Ladekurve mit τ = R·C (63 % nach τ), Entladen, Strom', () => {
  const c = buildCircuit(rc(100));          // τ = 10 kΩ · 100 µF = 1 s
  const tau = 1, dt = tau / 1000;
  const run = (level: boolean, v0: number, steps: number): { u: number; i: number } => {
    let capV = new Map([['C1', v0]]), i = 0;
    for (let k = 0; k < steps; k++) {
      const r = solve(c, { mcu: new Map([['PA0', out(level)], ['PA1', inp()]]), closed: new Map(), pos: new Map(), dt, capV });
      capV = r.capV; i = r.capI.get('C1')!;
    }
    return { u: capV.get('C1')!, i };
  };
  // Anfangsstrom ≈ 3,3 V / 10 kΩ (der Ausgang hat 40 Ω)
  near(run(true, 0, 1).i, 3.3 / 10040, 2e-6, 'Anfangsstrom');
  near(run(true, 0, 1000).u, 3.3 * (1 - Math.exp(-1)), 0.01, 'nach τ');
  near(run(true, 0, 5000).u, 3.3 * (1 - Math.exp(-5)), 0.01, 'nach 5 τ');
  near(run(false, 3.3, 1000).u, 3.3 * Math.exp(-1), 0.01, 'Entladen nach τ');
  assert.ok(run(false, 3.3, 1).i < 0, 'Entladestrom negativ');
});

test('Kondensator ohne Zeitschritt: offen, Spannung aus den Netzen', () => {
  const c = buildCircuit(rc(1));
  const r = solve(c, { mcu: new Map([['PA0', out(true)], ['PA1', inp()]]), closed: new Map(), pos: new Map() });
  near(r.pinVoltage.get('PA1'), 3.3, 1e-6, 'kein Strom durch R');
  near(r.capV.get('C1'), 3.3, 1e-6, 'U_C');
});

test('Digitaleingang: V_IL/V_IH, Schaltpunkte mit 200 mV Hysterese', () => {
  near(V_IL, 0.99, 1e-9); near(V_IH, 2.31, 1e-9); near(V_SW_UP - V_SW_DN, 0.2, 1e-9);
  const c = buildCircuit(cfg({ bauteile: [{ id: 'R1', typ: 'widerstand' }], draehte: [['Platine:PA1', 'R1:1']] }));
  const at = (V: number, prev: boolean | null): { lvl: boolean | null; st: string } => {
    const r = solve(c, { mcu: new Map([['PA1', inp()]]), closed: new Map(), pos: new Map(), extra: [{ node: 'MCU:PA1', V, G: 1 }], inPrev: new Map([['PA1', prev]]) });
    return { lvl: r.external.get('PA1')!, st: r.state[c.netOf.get('MCU:PA1')!] };
  };
  assert.equal(at(1.70, false).lvl, false, 'steigend unter dem oberen Schaltpunkt');
  assert.equal(at(1.76, false).lvl, true, 'steigend über dem oberen Schaltpunkt');
  assert.equal(at(1.60, true).lvl, true, 'fallend über dem unteren Schaltpunkt');
  assert.equal(at(1.54, true).lvl, false, 'fallend unter dem unteren Schaltpunkt');
  assert.equal(at(1.70, false).st, 'mid');
  assert.equal(at(0.98, true).st, 'low');
  assert.equal(at(2.32, false).st, 'high');
});

test('Szene: Kondensator lädt in Simulationszeit, Eingang schaltet bei ≈ 1,75 V, Warnung im Zwischenbereich', () => {
  const clockHz = 48e6;
  let now = 0;
  const drives: Array<[number, boolean | null]> = [];
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p === 'PA0'
    ? { mode: 'output', pull: 'none', driven: true, level: true } : { mode: 'input', pull: 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz, config: rc(1), pins });     // τ = 10 ms
  sc.attach({ drive: (p, l) => { if (p === 'PA1') drives.push([now, l]); }, now: () => now });
  sc.reset();
  assert.equal(drives.at(-1)?.[1], false);
  assert.ok(sc.due - now <= CAP_STEP * clockHz + 1, 'nächster Rechenschritt geplant');
  let warned = false;
  const end = 0.2 * clockHz;
  while (now < end && sc.due < Infinity) {
    now = Math.min(end, sc.due); sc.tick();
    if (!warned && now > 0.004 * clockHz) warned = sc.view().live.some((p) => p.pin === 'PA1' && /länger zwischen/.test(p.text));
  }
  const rise = drives.find(([, l]) => l === true);
  assert.ok(rise, 'Eingang wird HIGH');
  const t = rise![0] / clockHz, tExp = -0.01 * Math.log(1 - V_SW_UP / 3.3);   // ≈ 7,6 ms
  near(t, tExp, 3 * CAP_STEP, 'Schaltzeit');
  assert.ok(warned, 'Warnung bei langem Zwischenbereich');
  near(sc.analogVoltage('PA1', now), 3.3, 0.01, 'ADC nach 20 τ');
  assert.equal(sc.due, Infinity, 'eingeschwungen: keine weiteren Schritte');
});

test('Stufe 2: Verlauf für Messspitzen folgt der Ladekurve, wird einmal abgeholt; Strom je Bauteil', () => {
  const clockHz = 48e6;
  let now = 0;
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p === 'PA0'
    ? { mode: 'output', pull: 'none', driven: true, level: true } : { mode: 'input', pull: 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz, config: rc(1), pins });     // τ = 10 ms
  sc.attach({ drive: () => {}, now: () => now });
  sc.reset();
  while (now < 0.01 * clockHz) { now = Math.min(0.01 * clockHz, sc.due); sc.tick(); }
  const a = sc.view(), net = a.netOf['C1:1'];
  let last = -1, n = 0;
  for (let k = 0; k < a.trace.length; k += 3) {
    assert.ok(a.trace[k] >= last, 'Zeit steigt'); last = a.trace[k];
    if (a.trace[k + 1] !== net) continue;
    n++; near(a.trace[k + 2], 3.3 * (1 - Math.exp(-a.trace[k] / clockHz / 0.01)), 0.04, 'Ladekurve');
  }
  assert.ok(n > 50, `genug Punkte: ${n}`);
  near(a.partMa.R1, 0.33 * Math.exp(-1), 0.005, 'Strom R1 nach τ (mA)');
  near(a.partMa.C1, a.partMa.R1, 0.001, 'gleicher Strom in Reihe');
  assert.equal(sc.view().trace.length, 0, 'Verlauf nur einmal');
  sc.reset();
  assert.notEqual(sc.view().traceEpoch, a.traceEpoch, 'Neustart = neue Epoche');
});

test('Stufe 3: Pin wechselt nach langer Ruhe → Ladekurve beginnt erst jetzt; große Zeitkonstante läuft durch', () => {
  const clockHz = 48e6;
  let now = 0, hoch = false;
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p === 'PA0'
    ? { mode: 'output', pull: 'none', driven: true, level: hoch } : { mode: 'input', pull: 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz, config: rc(1000), pins });   // τ = 10 s
  sc.attach({ drive: () => {}, now: () => now });
  sc.reset();
  const bis = (t: number): void => { while (now < t * clockHz) { now = Math.min(t * clockHz, sc.due); sc.tick(); } };
  bis(1); hoch = true; sc.ioChanged();
  near(sc.analogVoltage('PA1', now), 0, 0.001, 'noch leer');
  bis(11.04); near(sc.analogVoltage('PA1', now), 3.3 * (1 - Math.exp(-1)), 0.01, 'nach τ');
  bis(120); near(sc.analogVoltage('PA1', now), 3.3, 0.01, 'voll');
});
