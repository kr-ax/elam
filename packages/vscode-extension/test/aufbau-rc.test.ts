// 0.22.0, Stufe 1: zeitabhängige Schaltungsrechnung (Kondensator, Rückwärts-Euler) und Eingangsschwellen mit Hysterese.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAufbau, buildCircuit, solve, checkAufbau, PART_TYPES, CAP_STEP, V_IL, V_IH, V_SW_UP, V_SW_DN, R_OUT, VDD,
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

/** Szene mit PB4/PB5 als Ausgängen, alle anderen Pins `mode`; `bis` spielt fällige Ereignisse ab wie der Simulator */
function lauf(config: AufbauConfig, mode: 'input' | 'analog') {
  const HZ = 48e6, lv: Record<string, boolean> = { PB4: false, PB5: false }, flanken: Array<[number, string, boolean | null]> = [];
  let now = 0;
  const sc = new AufbauScene({ clockHz: HZ, config, pins: (ps) => ps.map((p) => (p in lv
    ? { mode: 'output', pull: 'none', driven: true, level: lv[p] } : { mode, pull: 'none', driven: false, level: false }) as PinConfig) });
  sc.attach({ drive: (p, l) => flanken.push([now, p, l]), now: () => now });
  sc.reset();
  const bis = (z: number): void => { while (sc.due < z) { now = Math.max(now, Math.ceil(sc.due)); sc.tick(); } now = z; sc.tick(); };
  return { sc, lv, flanken, HZ, bis, now: () => now, schalte: (p: string, l: boolean) => { lv[p] = l; sc.outputEdge(p, l, now); } };
}

test('RC-Glied von τ = 3 µs bis 0,1 s nach langer Ruhe: Flanke am Eingang und Verlauf der Messspitze stimmen auf 1 % (seit 0.27.0, vorher bei τ < 50 µs mehrfach zu spät)', () => {
  for (const [ohm, uf] of [[220, 0.01], [220, 0.1], [1000, 0.1], [10000, 0.1], [10000, 1], [10000, 10]]) {
    const r = lauf(cfg({
      bauteile: [{ id: 'R1', typ: 'widerstand', eig: { ohm } }, { id: 'C1', typ: 'kondensator', eig: { uf } }],
      draehte: [['Platine:PB4', 'R1:1'], ['R1:2', 'C1:1'], ['C1:2', 'Platine:GND'], ['C1:1', 'Platine:PA1']],
    }), 'input');
    const tau = (ohm + R_OUT) * uf * 1e-6, ruhe = Math.max(0.2, 12 * tau);
    r.bis(Math.round(ruhe * r.HZ));
    for (const hoch of [true, false]) {
      r.flanken.length = 0; r.sc.view();
      const t0 = r.now(), kurve = (x: number): number => (hoch ? VDD * (1 - Math.exp(-x / tau)) : VDD * Math.exp(-x / tau));
      r.schalte('PB4', hoch); r.bis(t0 + Math.round(ruhe * r.HZ));
      const soll = tau * Math.log(hoch ? VDD / (VDD - V_SW_UP) : VDD / V_SW_DN), f = r.flanken.filter(([, p]) => p === 'PA1');
      assert.equal(f.length, 1, 'genau eine Flanke'); assert.equal(f[0][2], hoch);
      near((f[0][0] - t0) / r.HZ / soll, 1, 0.01, `Flanke bei τ = ${tau}`);
      const v = r.sc.view() as unknown as { netOf: Record<string, number>; trace: number[] }, punkte: Array<[number, number]> = [];
      for (let i = 0; i + 2 < v.trace.length; i += 3) if (v.trace[i + 1] === v.netOf['MCU:PA1'] && v.trace[i] >= t0) punkte.push([(v.trace[i] - t0) / r.HZ, v.trace[i + 2]]);
      for (let x = 0, i = 0; x < 4 * tau; x += tau / 20) {
        while (i + 1 < punkte.length && punkte[i + 1][0] <= x) i++;
        const [a, ua] = punkte[i], [b, ub] = punkte[i + 1];
        near(ua + (ub - ua) * (x - a) / (b - a), kurve(x), 0.04, `Verlauf bei t = ${(x / tau).toFixed(2)} τ, τ = ${tau}`);
      }
    }
  }
});

test('60 zufällige Netze aus Widerständen und Kondensatoren: Spannungen wie bei einer unabhängigen Rechnung mit kleinen Schritten (höchstens 12 mV Unterschied)', () => {
  let seed = 7; const ri = (n: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed >>> 8) / 0x100_0000 * n); }, aus = <T>(a: readonly T[]): T => a[ri(a.length)];
  const MESS = ['PA1', 'PA4', 'PA6', 'PA7'], QU = ['PB4', 'PB5'];
  type Zweig = [a: string, b: string, wert: number];
  for (let fall = 0; fall < 60; fall++) {
    const K = 2 + ri(3), bauteile: object[] = [], draehte: string[][] = [], R: Zweig[] = [], C: Zweig[] = [], knoten = Array.from({ length: K }, (_, i) => 'n' + i);
    const punkt = (): string => aus(['0', '0', ...QU, ...knoten, ...knoten]);
    const add = (typ: 'widerstand' | 'kondensator', a: string, b: string, w: number): void => {
      const id = 'X' + bauteile.length; bauteile.push({ id, typ, eig: typ === 'widerstand' ? { ohm: w } : { uf: w } });
      for (const [p, k] of [['1', a], ['2', b]]) draehte.push([`${id}:${p}`, 'Platine:' + (k === '0' ? 'GND' : k[0] === 'n' ? MESS[Number(k[1])] : k)]);
      if (typ === 'widerstand') R.push([a, b, w]); else C.push([a, b, w * 1e-6]);
    };
    for (let i = 0; i < K; i++) add('widerstand', 'n' + i, i ? aus(['n' + (i - 1), aus(QU), '0']) : 'PB4', aus([220, 1000, 4700, 10000, 47000]));
    for (let i = 0; i <= ri(3); i++) { const a = punkt(), b = punkt(); if (a !== b) add('widerstand', a, b, aus([220, 1000, 4700, 10000, 100000])); }
    for (let i = 0; i <= ri(3); i++) { const a = 'n' + ri(K), b = punkt(); if (a !== b) add('kondensator', a, b, aus([0.1, 1, 10])); }
    const r = lauf(cfg({ bauteile, draehte }), 'analog');
    // Knotenpotentialverfahren mit Trapezregel; nach jedem Schalten einige Schritte Rückwärts-Euler, damit nichts schwingt
    const namen = [...knoten, ...QU], ix = (k: string): number => namen.indexOf(k), uc = C.map(() => 0), ic = C.map(() => 0);
    const schritt = (h: number, euler: boolean): number[] => {
      const n = namen.length, A = namen.map(() => Array<number>(n + 1).fill(0));
      const G = (x: string, y: string, g: number): void => { const i = ix(x), j = ix(y); if (i >= 0) A[i][i] += g; if (j >= 0) A[j][j] += g; if (i >= 0 && j >= 0) { A[i][j] -= g; A[j][i] -= g; } };
      for (const [x, y, o] of R) G(x, y, 1 / o);
      for (const q of QU) { A[ix(q)][ix(q)] += 1 / R_OUT; A[ix(q)][n] += (r.lv[q] ? VDD : 0) / R_OUT; }
      const g = C.map(([, , c]) => (euler ? 1 : 2) * c / h), iq = C.map((_, k) => g[k] * uc[k] + (euler ? 0 : ic[k]));
      C.forEach(([x, y], k) => { G(x, y, g[k]); if (ix(x) >= 0) A[ix(x)][n] += iq[k]; if (ix(y) >= 0) A[ix(y)][n] -= iq[k]; });
      for (let i = 0; i < n; i++) {
        let p = i; for (let j = i; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
        [A[i], A[p]] = [A[p], A[i]];
        for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let q = i; q <= n; q++) A[j][q] -= f * A[i][q]; }
      }
      const v = A.map((z, i) => z[n] / z[i]), U = (k: string): number => (ix(k) >= 0 ? v[ix(k)] : 0);
      C.forEach(([x, y], k) => { const u = U(x) - U(y); ic[k] = g[k] * u - iq[k]; uc[k] = u; });
      return v;
    };
    for (let phase = 0; phase < 8; phase++) {
      const q = aus(QU), n = 400, h = aus([0.0002, 0.001, 0.005, 0.03]) / n, t0 = r.now(), halt = new Set([2 + ri(n), 2 + ri(n), n]);
      r.schalte(q, !r.lv[q]);
      for (let k = 0; k < 50; k++) schritt(h / 50, true);
      for (let k = 2; k <= n; k++) {
        const v = schritt(h, false);
        if (!halt.has(k)) continue;
        r.bis(t0 + Math.round(k * h * r.HZ));
        knoten.forEach((_, i) => near(r.sc.analogVoltage(MESS[i], r.now()), v[i], 0.012, `Netz ${fall}, Phase ${phase}, ${MESS[i]} nach ${(k * h * 1e3).toFixed(3)} ms`));
      }
    }
  }
});
