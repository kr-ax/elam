// Szene „Bahnübergang“: Zeitachse, Schranke, Auswertung (tabellengesteuert) und die Stufen der Musterlösung
// mit synthetischer Firmware (ohne CPU, mit Fake-IO).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTrain, barrierTrack, TRAIN_T, type Signal, type TrainResult, type EvalInput } from '../src/scenes/crossing.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);

import { stage, harness, NONE, type Fw } from './crossing-fw.ts';

const edgesOf = (log: Array<[number, string, boolean | null]>, pin: string) => log.filter((e) => e[1] === pin).map((e) => [e[0] / HZ, e[2]]);

// ------------------------------------------------------------------ 1. Zeitachse

test('Zeitachse: erster Zug bei 5 s, Kontakte zyklengenau, danach alle 35 s', () => {
  const h = harness();
  h.run(80);
  const pa7 = h.log.filter((e) => e[1] === 'PA7');
  const pa0 = h.log.filter((e) => e[1] === 'PA0');
  assert.deepEqual(pa7.map((e) => [e[0], e[2]]), [
    [0, false], [C(9), true], [C(12), false], [C(44), true], [C(47), false], [C(79), true],
  ]);
  assert.deepEqual(pa0.map((e) => [e[0], e[2]]), [
    [0, false], [C(22.5), true], [C(25.5), false], [C(57.5), true], [C(60.5), false],
  ]);
  // Startpegel der Endlagen: oben
  assert.deepEqual(h.log.filter((e) => e[1] === 'PB1').map((e) => [e[0], e[2]]), [[0, true]]);
  assert.deepEqual(h.log.filter((e) => e[1] === 'PA4').map((e) => [e[0], e[2]]), [[0, false]]);
  assert.equal(TRAIN_T.roadEnter, 16); assert.equal(TRAIN_T.roadLeave, 19.5); assert.equal(TRAIN_T.gone, 26.5);
});

test('Zeitachse: Zugposition und Phase in der Ansicht', () => {
  const h = harness();
  h.run(5 + 16);
  let v = h.scene.view();
  assert.equal(v.train.visible, true);
  assert.equal(v.train.front, 320);
  assert.equal(v.train.phase, 'Befahren');
  h.run(5 + 27);
  v = h.scene.view();
  assert.equal(v.train.visible, false);
  assert.equal(v.canTrainNow, true);
  assert.ok(Math.abs(v.nextTrainS - 8) < 1e-9, String(v.nextTrainS));
});

test('„Nächster Zug jetzt“: nur ohne Zug im Bild; nächster Zug einen Abstand danach', () => {
  const h = harness();
  h.run(1);
  assert.equal(h.scene.trainNow(), true);               // vor dem ersten Zug
  h.run(10);
  assert.equal(h.scene.trainNow(), false);              // Zug im Bild
  h.run(30);
  assert.equal(h.scene.trainNow(), true);               // 1 + 26,5 < 30
  h.run(80);
  const rises = h.log.filter((e) => e[1] === 'PA7' && e[2] === true).map((e) => e[0]);
  assert.deepEqual(rises, [C(5), C(34), C(69)]);         // 1 + 4, 30 + 4, 30 + 35 + 4
});

test('Zugabstand wechseln: 60 s ab dem letzten Start, 30 s sofort wenn schon überfällig', () => {
  const h = harness();
  h.run(10);
  h.scene.setInterval(60);
  h.run(70);
  let rises = h.log.filter((e) => e[1] === 'PA7' && e[2] === true).map((e) => e[0]);
  assert.deepEqual(rises, [C(9), C(69)]);
  h.scene.setInterval(31);                              // ungültig → 35
  assert.equal(h.scene.intervalS, 35);
  const h2 = harness(NONE, { intervalS: 60 });
  h2.run(40);
  h2.scene.setInterval(30);                             // 5 + 30 = 35 < 40 → sofort
  h2.run(50);
  rises = h2.log.filter((e) => e[1] === 'PA7' && e[2] === true).map((e) => e[0]);
  assert.deepEqual(rises, [C(9), C(44)]);
});

// ------------------------------------------------------------------ 2. Schranke

test('Schranke: 90° in 4 s, Endlagen genau beim Erreichen, Richtungswechsel auf halbem Weg', () => {
  const h = harness();
  h.run(1);
  h.scene.outputEdge('PA11', true, C(1));
  h.run(3);
  assert.equal(h.scene.barrierDeg(), 45);
  h.run(6);
  assert.deepEqual(edgesOf(h.log, 'PA4'), [[0, false], [5, true]]);
  assert.deepEqual(edgesOf(h.log, 'PB1'), [[0, true], [1, false]]);
  h.run(10);
  h.scene.outputEdge('PA11', false, C(10));
  h.run(12);
  assert.equal(h.scene.barrierDeg(), 45);
  assert.equal(h.scene.view().barrierDir, -1);
  h.scene.outputEdge('PA11', true, C(12));                // wieder runter ab 45°
  h.run(13);
  assert.equal(h.scene.barrierDeg(), 67.5);
  h.scene.outputEdge('PA11', false, C(13));
  h.run(20);
  assert.deepEqual(edgesOf(h.log, 'PA4'), [[0, false], [5, true], [10, false]]);
  assert.deepEqual(edgesOf(h.log, 'PB1'), [[0, true], [1, false], [16, true]]);   // 67,5° → 3 s
  assert.equal(h.scene.view().barrierDir, 0);
});

test('Schranke: nach Reset oben; detach lässt alle Eingänge los', () => {
  const h = harness();
  h.scene.outputEdge('PA11', true, 0);
  h.run(6);
  assert.equal(h.scene.barrierDeg(), 90);
  h.scene.reset();
  assert.equal(h.scene.barrierDeg(), 0);
  const v = h.scene.view();
  assert.deepEqual(v.inputs, { PA7: false, PA0: false, PA4: false, PB1: true });
  h.scene.detach();
  assert.deepEqual(h.log.slice(-4).map((e) => [e[1], e[2]]), [['PA7', null], ['PA0', null], ['PA4', null], ['PB1', null]]);
});

test('barrierTrack: Winkel aus PA11-Flanken', () => {
  const s: Signal = { init: false, edges: [[1, true], [3, false]] };
  assert.deepEqual(barrierTrack(0, s, 0, 10), [[0, 0], [1, 0], [3, 45], [5, 0], [10, 0]]);
});

// ------------------------------------------------------------------ 3. Auswertung (tabellengesteuert)

const T0 = 100;
const FROM = 70;
/** Signal aus HIGH-Abschnitten (relativ zu T0) */
function sig(...ivs: Array<[number, number]>): Signal {
  const edges: Array<[number, boolean]> = [];
  for (const [a, b] of ivs) { edges.push([T0 + a, true]); edges.push([T0 + b, false]); }
  return { init: false, edges };
}
/** Blinken von a bis b mit Periode p (Start mit „an“); alt = gegenphasig */
function blinkIv(a: number, b: number, p = 1, alt = false, duty = 0.5): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let t = a; t < b - 1e-9; t += p) {
    const s = alt ? t + p * duty : t;
    const e = Math.min(alt ? t + p : t + p * duty, b);
    if (e > s) out.push([s, e]);
  }
  return out;
}
const LOW: Signal = { init: false, edges: [] };
/** gute Lösung (Stufe 6): Blinken 4 … 24,5, Schranke 7 … 20,5 (unten 11, oben 24,5) */
const GOOD = (): EvalInput => ({
  t0: T0, from: FROM,
  PA1: sig(...blinkIv(4, 24.5)), PA6: sig(...blinkIv(4, 24.5, 1, true)), PA11: sig([7, 20.5]),
  barrier0: 0, used: { PA1: true, PA6: true, PA11: true },
});
const st = (r: TrainResult, id: string) => r.checks.find((c) => c.id === id)!;

interface Row { name: string; id: string; mod: (e: EvalInput) => void; status: string; text?: RegExp }
const ROWS: Row[] = [
  { name: 'A1 ok', id: 'A1', mod: () => {}, status: 'pass' },
  { name: 'A1 Lampe dauernd an', id: 'A1', mod: (e) => { e.PA1 = sig([4, 24.5]); e.PA6 = LOW; e.used.PA6 = false; }, status: 'fail', text: /dauernd/ },
  { name: 'A1 Lampen aus beim Befahren', id: 'A1', mod: (e) => { e.PA1 = sig(...blinkIv(4, 15)); e.PA6 = sig(...blinkIv(4, 15, 1, true)); }, status: 'fail', text: /Lampen aus/ },
  { name: 'A1 zu kurz an', id: 'A1', mod: (e) => { e.PA1 = sig(...blinkIv(4, 24.5, 1, false, 0.1)); e.PA6 = LOW; e.used.PA6 = false; }, status: 'fail', text: /nur 1\d % an/ },
  { name: 'A2 ok', id: 'A2', mod: () => {}, status: 'pass', text: /Takt 1,00 Hz/ },
  { name: 'A2 0,5 Hz', id: 'A2', mod: (e) => { e.PA1 = sig(...blinkIv(4, 24.5, 2)); }, status: 'fail', text: /Takt 0,50 Hz – Periode 2,00 s/ },
  { name: 'A2 Tastverhältnis', id: 'A2', mod: (e) => { e.PA1 = sig(...blinkIv(4, 24.5, 1, false, 0.2)); }, status: 'fail', text: /Tastverhältnis 20 %/ },
  { name: 'A2 nimmt PA6, wenn PA1 fehlt', id: 'A2', mod: (e) => { e.PA1 = LOW; e.used.PA1 = false; e.PA6 = sig(...blinkIv(4, 24.5, 0.5)); }, status: 'fail', text: /Takt 2,00 Hz/ },
  { name: 'A3 ok', id: 'A3', mod: () => {}, status: 'pass' },
  { name: 'A3 gleichphasig', id: 'A3', mod: (e) => { e.PA6 = sig(...blinkIv(4, 24.5)); }, status: 'fail', text: /gleichzeitig an: 49 %/ },
  { name: 'A3 Lücken', id: 'A3', mod: (e) => { e.PA1 = sig(...blinkIv(4, 24.5, 1, false, 0.3)); e.PA6 = sig(...blinkIv(4, 24.5, 1, true, 0.7)); }, status: 'fail', text: /gleichzeitig aus/ },
  { name: 'A3 kleine Überlappung (< 20 ms) zählt nicht', id: 'A3', mod: (e) => { e.PA6 = sig(...blinkIv(4, 24.5, 1, false).map(([a, b]): [number, number] => [b - 0.015, a + 1])); }, status: 'pass' },
  { name: 'A3 grau bei einer Lampe', id: 'A3', mod: (e) => { e.PA6 = LOW; e.used.PA6 = false; }, status: 'off' },
  { name: 'B1 ok', id: 'B1', mod: () => {}, status: 'pass' },
  { name: 'B1 läuft ohne Zug', id: 'B1', mod: (e) => { e.PA1 = sig(...blinkIv(-30, 28.5)); }, status: 'fail', text: /läuft schon ohne Zug/ },
  { name: 'B1 zu spät', id: 'B1', mod: (e) => { e.PA1 = sig(...blinkIv(5.3, 24.5)); e.PA6 = sig(...blinkIv(5.3, 24.5, 1, true)); e.PA11 = sig([7, 20.5]); }, status: 'fail', text: /1,3 s zu spät/ },
  { name: 'B1 keine Reaktion', id: 'B1', mod: (e) => { e.PA1 = LOW; e.PA6 = LOW; e.PA11 = LOW; }, status: 'fail', text: /keine Reaktion/ },
  { name: 'B2 ok', id: 'B2', mod: () => {}, status: 'pass' },
  { name: 'B2 Abschalten bei steigender Flanke PA0', id: 'B2', mod: (e) => { e.PA1 = sig(...blinkIv(4, 17.5)); e.PA6 = sig(...blinkIv(4, 17.5, 1, true)); e.PA11 = sig([7, 17.5]); }, status: 'fail', text: /Blinklicht hört 2,0 s zu früh auf · Schranke öffnet 2,0 s zu früh/ },
  { name: 'B3 ok', id: 'B3', mod: () => {}, status: 'pass' },
  { name: 'B3 Blinklicht läuft noch', id: 'B3', mod: (e) => { e.PA1 = sig(...blinkIv(4, 30)); }, status: 'fail', text: /läuft bei 28,5 s noch/ },
  { name: 'B3 PA11 noch HIGH', id: 'B3', mod: (e) => { e.PA11 = sig([7, 29]); }, status: 'fail', text: /PA11 bei 28,5 s noch HIGH/ },
  { name: 'B4 ok', id: 'B4', mod: () => {}, status: 'pass' },
  { name: 'B4 Toleranz 0,2 s', id: 'B4', mod: (e) => { e.PA11 = sig([-20, -19.85], [7, 20.5]); }, status: 'pass' },
  { name: 'B4 aktiv in Ruhe', id: 'B4', mod: (e) => { e.PA11 = sig([-20, -17], [7, 20.5]); }, status: 'fail', text: /3,0 s aktiv – Autos müssen unnötig warten/ },
  { name: 'C1 ok', id: 'C1', mod: () => {}, status: 'pass', text: /unten 5,0 s vor dem Zug/ },
  { name: 'C1 zu spät gesenkt', id: 'C1', mod: (e) => { e.PA11 = sig([13.33333333, 20.5]); }, status: 'fail', text: /erst 60°/ },
  { name: 'C2 ok', id: 'C2', mod: () => {}, status: 'pass' },
  { name: 'C2 öffnet zu früh', id: 'C2', mod: (e) => { e.PA11 = sig([7, 17.7]); }, status: 'fail', text: /1,8 s zu früh/ },
  { name: 'C3 ok', id: 'C3', mod: () => {}, status: 'pass' },
  { name: 'C3 noch unten', id: 'C3', mod: (e) => { e.PA11 = sig([7, 30]); }, status: 'fail', text: /noch unten/ },
  { name: 'C3 halb offen', id: 'C3', mod: (e) => { e.PA11 = sig([7, 26.5]); }, status: 'fail', text: /erst bei 45° geöffnet/ },
  { name: 'C grau ohne PA11', id: 'C1', mod: (e) => { e.PA11 = LOW; e.used.PA11 = false; }, status: 'off' },
  { name: 'D1 ok', id: 'D1', mod: () => {}, status: 'pass', text: /3,0 s Vorwarnzeit/ },
  { name: 'D1 zu kurz (neutral)', id: 'D1', mod: (e) => { e.PA11 = sig([4, 20.5]); }, status: 'open', text: /0,0 s nach Blinkbeginn/ },
  { name: 'D1 Blinken fehlt beim Senken', id: 'D1', mod: (e) => { e.PA1 = sig(...blinkIv(4, 7.5), ...blinkIv(12, 24.5)); e.PA6 = sig(...blinkIv(4, 7.5, 1, true), ...blinkIv(12, 24.5, 1, true)); }, status: 'open', text: /während die Schranke sich senkt/ },
  { name: 'D grau ohne Schranke', id: 'D1', mod: (e) => { e.PA11 = LOW; e.used.PA11 = false; }, status: 'off' },
  { name: 'E1 ok', id: 'E1', mod: () => {}, status: 'pass' },
  { name: 'E1 Lampen zu früh aus (neutral)', id: 'E1', mod: (e) => { e.PA1 = sig(...blinkIv(4, 20.5)); e.PA6 = sig(...blinkIv(4, 20.5, 1, true)); }, status: 'open', text: /4,0 s vor „Schranke oben“/ },
];

for (const r of ROWS) {
  test(`Auswertung ${r.name}`, () => {
    const e = GOOD();
    r.mod(e);
    const c = st(evaluateTrain(e, 1), r.id);
    assert.equal(c.status, r.status, `${r.id}: ${c.text}`);
    if (r.text) assert.match(c.text, r.text);
  });
}

test('Auswertung: gute Lösung ist gesichert mit voller Punktzahl; Beinahe-Unfall macht „teilweise“', () => {
  const r = evaluateTrain(GOOD(), 3);
  assert.equal(r.summary, 'gesichert');
  assert.equal(r.points, 12); assert.equal(r.maxPoints, 12);
  const n = evaluateTrain({ ...GOOD(), nearMiss: true }, 3);
  assert.equal(n.summary, 'teilweise');
  const none = evaluateTrain({ ...GOOD(), PA1: LOW, PA6: LOW, PA11: LOW, used: { PA1: false, PA6: false, PA11: false } }, 3);
  assert.equal(none.summary, 'ungesichert');
  assert.ok(none.checks.every((c) => c.status === 'off'));
  assert.equal(none.maxPoints, 0);
});

test('Auswertung: zu viele Flanken → Hinweis statt Absturz', () => {
  const r = evaluateTrain({ ...GOOD(), overflow: true }, 1);
  assert.match(st(r, 'A1').text, /zu viele Pegelwechsel/);
  assert.equal(st(r, 'D1').status, 'open');
});

// ------------------------------------------------------------------ Stufen der Musterlösung (synthetisch)

const summary = (r: TrainResult) => Object.fromEntries(r.checks.map((c) => [c.id, c.status]));
function lastResult(fw: Fw, untilS = 5 + 35 + 29): TrainResult {
  const h = harness(fw);
  h.run(untilS);
  const v = h.scene.view();
  assert.equal(v.results.length, 2);
  return v.results[1];
}

test('Stufe 1: PA1 blinkt dauernd', () => {
  const s = summary(lastResult(stage(1)));
  assert.equal(s.A1, 'pass'); assert.equal(s.A2, 'pass'); assert.equal(s.A3, 'off');
  assert.equal(s.B1, 'fail'); assert.equal(s.B4, 'fail');
  assert.equal(s.C1, 'off'); assert.equal(s.D1, 'off'); assert.equal(s.E1, 'off');
});
test('Stufe 2: Wechselblinker dauernd', () => {
  const s = summary(lastResult(stage(2)));
  assert.equal(s.A3, 'pass'); assert.equal(s.B1, 'fail'); assert.equal(s.B4, 'fail'); assert.equal(s.C1, 'off');
});
test('Stufe 3: Blinken von PA7↑ bis PA0↓', () => {
  const r = lastResult(stage(3));
  const s = summary(r);
  for (const id of ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4']) assert.equal(s[id], 'pass', id);
  assert.equal(s.C1, 'off'); assert.equal(r.summary, 'teilweise');
});
test('Stufe 4: nur Schranke', () => {
  const r = lastResult(stage(4));
  const s = summary(r);
  for (const id of ['B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3']) assert.equal(s[id], 'pass', id);
  assert.equal(s.A1, 'off'); assert.equal(s.D1, 'off'); assert.equal(r.summary, 'teilweise');
});
test('Stufe 5: Lampen + Schranke + Vorwarnzeit', () => {
  const r = lastResult(stage(5));
  const s = summary(r);
  for (const id of ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'D1']) assert.equal(s[id], 'pass', id);
  assert.equal(s.E1, 'open'); assert.equal(r.summary, 'gesichert');
});
test('Stufe 6: zusätzlich Endlagen – alles bestanden', () => {
  const r = lastResult(stage(6));
  assert.ok(r.checks.every((c) => c.status === 'pass'), JSON.stringify(r.checks.filter((c) => c.status !== 'pass')));
  assert.equal(r.points, 12);
});
test('Falle: Abschalten schon bei steigender Flanke von PA0', () => {
  const r = lastResult(stage(5, { offAtRise: true }));
  const s = summary(r);
  assert.equal(s.B2, 'fail'); assert.equal(s.C2, 'fail');
  assert.match(r.checks.find((c) => c.id === 'C2')!.text, /Schranke öffnet 2,0 s zu früh/);
  assert.equal(r.summary, 'ungesichert');           // Blinklicht beim Befahren nur 29 % an, Schranke öffnet zu früh
});

test('Zähler, Serie und Zurücksetzen der Auswertung', () => {
  const h = harness(stage(6));
  h.run(5 + 35 * 3 + 29);
  let v = h.scene.view();
  assert.equal(v.stats.trains, 4); assert.equal(v.stats.secured, 4); assert.equal(v.stats.streak, 4);
  assert.deepEqual(v.results.map((r) => r.k), [1, 2, 3, 4]);
  h.scene.resetScore();
  v = h.scene.view();
  assert.equal(v.results.length, 0); assert.equal(v.stats.trains, 0);
  h.run(5 + 35 * 4 + 29);
  v = h.scene.view();
  assert.deepEqual(v.results.map((r) => r.k), [1]);
  h.run(5 + 35 * 9 + 29);
  assert.equal(h.scene.view().results.length, 5);
});

// ------------------------------------------------------------------ Autos (Kür)

test('Autos: ohne Sicherung Beinahe-Unfall, mit Stufe 6 keiner (aber Wartezeit)', () => {
  const h = harness();
  h.run(5 + 35 + 29);
  let v = h.scene.view();
  assert.ok(v.results.some((r) => r.nearMiss), 'ohne Firmware fährt ein Auto in den Zug');
  assert.ok(v.cars.passed > 5);
  assert.equal(v.cars.waitedS, 0);
  const g = harness(stage(6));
  g.run(5 + 35 * 2 + 29);
  v = g.scene.view();
  assert.ok(v.results.every((r) => !r.nearMiss));
  assert.ok(v.cars.waitedS > 10, String(v.cars.waitedS));
  assert.ok(v.results.every((r) => r.summary === 'gesichert'));
});

test('Autos: Stufe 1 (Dauerblinken) – Warteschlange bleibt begrenzt', () => {
  const h = harness(stage(1));
  h.run(200);
  const v = h.scene.view();
  assert.ok(v.cars.list.filter((c) => c.dir === 'S').length <= 5);
  assert.ok(v.cars.waitedS > 300);
});

test('Autos: kein Springen – jedes Auto bewegt sich zwischen zwei Bildern höchstens mit seinem Tempo', () => {
  // Stufe 6: Während des Zuges bildet sich eine Schlange, danach fahren die Autos nacheinander los und rücken auf.
  const h = harness(stage(6));
  const last = new Map<number, number>();
  const dt = 0.02, vmax = (2 * 22.5) / 2;            // schnellstes Tempo: Überqueren (carStopM · 2 / carCrossS)
  let queued = 0, moved = 0;
  for (let t = 5; t < 5 + 35 + 29; t += dt) {
    h.run(t);
    const v = h.scene.view();
    queued = Math.max(queued, v.cars.list.filter((c) => c.dir === 'S' && c.d < -22).length);
    for (const c of v.cars.list) {
      const p = last.get(c.id);
      if (p !== undefined) {
        assert.ok(c.d - p >= -1e-9, `Auto ${c.id} fährt rückwärts: ${p} → ${c.d}`);
        assert.ok(c.d - p <= vmax * dt + 1e-6, `Auto ${c.id} springt bei ${t.toFixed(2)} s: ${p.toFixed(2)} → ${c.d.toFixed(2)} m`);
        if (c.d - p > 0 && c.d < -22.5 - 1) moved++;   // Aufrücken in der Schlange
      }
      last.set(c.id, c.d);
    }
  }
  assert.ok(queued >= 2, `keine Schlange mit 2 Autos entstanden (${queued})`);
  assert.ok(moved > 0, 'kein Aufrücken beobachtet');
});
