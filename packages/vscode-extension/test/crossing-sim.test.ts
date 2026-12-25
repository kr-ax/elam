// Szene „Bahnübergang“ im Simulator: zyklengenaue Kontakte trotz Überspringen von Warteschleifen,
// Leistung, Pins loslassen, Snapshot und Nachrichten über Worker/SimClient.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import { SimClient } from '../src/simclient.ts';
import type { CrossingView } from '../src/scenes/crossing.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);
const timerElf = new URL('../../core/test/fixtures/timer-ampel-tim3.elf', import.meta.url);
const echoElf = new URL('../../core/test/fixtures/gpio-input-echo.elf', import.meta.url);
const workerFile = new URL('../dist/worker.js', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

/** Rechnet mit „max“, bis die Simulationszeit erreicht ist; gibt die Wandzeit in ms zurück. */
function runTo(sim: Simulator, simS: number, maxWallMs = 120_000, tickMs = 200): number {
  sim.setSpeed(Infinity);
  if (sim.getState() !== 'running') sim.start();
  const t0 = performance.now();
  let now = Date.now();
  while (sim.snapshot().simSeconds < simS) {
    now += 16; sim.tick(now, tickMs);
    if (sim.getState() !== 'running') throw new Error(sim.snapshot().message);
    if (performance.now() - t0 > maxWallMs) throw new Error('zu langsam');
  }
  return performance.now() - t0;
}

function pinEvents(sim: Simulator, pin: string): Array<[number, number]> {
  const tv = sim.snapshot().timing!;
  return tv.events.filter((e) => e[2] === pin).map((e) => [e[1], e[3]]);
}

test('Zeitsprung: RAM-Flag-Schleife (TIM3-Ampel) mit Szene – Kontakte zyklengenau, 3 Züge schneller als Echtzeit', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(timerElf)));
  // Die Ampel-Firmware schaltet PA7/PA0 nicht als Eingang (Analogmodus, IDR = 0): die getriebenen Pegel
  // stehen daher nicht im GPIO-Protokoll. Mitschnitt direkt an der Treiberstelle.
  const drv: Array<[number, string, boolean | null]> = [];
  const s = sim as unknown as { drive(n: string, l: boolean | null): void; cpu: { cycles: number } };
  const orig = s.drive.bind(sim);
  s.drive = (n, l) => { drv.push([s.cpu.cycles, n, l]); orig(n, l); };
  sim.setScene('crossing');
  const wall = runTo(sim, 5 + 35 * 2 + 29);
  const ev = (pin: string): Array<[number, number]> => drv.filter((e) => e[1] === pin && e[0] > 0).map((e) => [e[0], e[2] ? 1 : 0]);
  // „max“ kann über das Ziel hinausrechnen: nur die ersten drei Züge prüfen
  const pa7 = ev('PA7').slice(0, 6);
  const pa0 = ev('PA0').slice(0, 6);
  const near = (got: Array<[number, number]>, want: Array<[number, number]>): void => {
    assert.equal(got.length, want.length, JSON.stringify(got));
    got.forEach(([c, l], i) => {
      assert.equal(l, want[i][1]);
      assert.ok(c >= want[i][0] && c - want[i][0] <= 64, `Flanke ${i}: ${c} statt ${want[i][0]} (${c - want[i][0]} Zyklen)`);
    });
  };
  near(pa7, [[C(9), 1], [C(12), 0], [C(44), 1], [C(47), 0], [C(79), 1], [C(82), 0]]);
  near(pa0, [[C(22.5), 1], [C(25.5), 0], [C(57.5), 1], [C(60.5), 0], [C(92.5), 1], [C(95.5), 0]]);
  const v = (sim.snapshot().scene as CrossingView);
  assert.ok(v.results.length >= 3);
  assert.equal(v.used.PA11, true);          // die Ampel-Firmware schaltet PA11 (rot) – die Schranke bewegt sich mit
  assert.equal(v.used.PA1, false);
  console.log(`  110 s Simulationszeit mit Szene in ${Math.round(wall)} ms (${(110_000 / wall).toFixed(1)}× Echtzeit)`);
  assert.ok(wall < 110_000 / 5, `${wall} ms`);
});

test('Abfrageschleife auf GPIO (PA2 := PA7): Firmware sieht den Einschaltkontakt sofort', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(echoElf)));
  sim.setScene('crossing');
  sim.setTimingView(true);
  sim.sceneCmd('trainNow');                 // Zug sofort: Einschaltkontakt bei 4 s, aus bei 7 s
  const wall = runTo(sim, 7.2);
  const pa7 = pinEvents(sim, 'PA7');
  const pa2 = pinEvents(sim, 'PA2');
  assert.equal(pa7[0][1], 1);
  assert.ok(pa2.length >= 2, JSON.stringify(pa2));
  const rise = pa2.find((e) => e[1] === 1)!, fall = pa2.find((e) => e[1] === 0 && e[0] > rise[0])!;
  assert.ok(rise[0] - pa7[0][0] < 200, `Reaktion ${rise[0] - pa7[0][0]} Zyklen`);
  assert.ok(fall[0] - pa7[1][0] < 200, `Reaktion ${fall[0] - pa7[1][0]} Zyklen`);
  console.log(`  GPIO-Abfrageschleife: 7,2 s Simulationszeit in ${Math.round(wall)} ms (${(7_200 / wall).toFixed(2)}× Echtzeit)`);
});

test('Pins loslassen: Szene aus, ELF neu laden und Reset', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(echoElf)));
  const ext = (): Record<string, boolean | null> => Object.fromEntries(sim.snapshot().pins.filter((p) => ['PA7', 'PA0', 'PA4', 'PB1'].includes(p.name)).map((p) => [p.name, p.external]));
  assert.deepEqual(ext(), { PA0: null, PA4: null, PA7: null, PB1: null });
  sim.setScene('crossing');
  assert.deepEqual(ext(), { PA0: false, PA4: false, PA7: false, PB1: true });
  // Oberfläche darf die Szenen-Pins nicht überschreiben
  sim.setInputs({ PA7: true, PA5: true });
  assert.equal(ext().PA7, false);
  sim.setScene(null);
  assert.deepEqual(ext(), { PA0: null, PA4: null, PA7: true, PB1: null }, 'UI-Eingang PA7 gilt wieder');
  sim.setInputs({});
  sim.setScene('crossing');
  sim.reset();
  assert.deepEqual(ext(), { PA0: false, PA4: false, PA7: false, PB1: true }, 'nach Reset wieder getrieben');
  sim.load(new Uint8Array(readFileSync(echoElf)));
  assert.deepEqual(ext(), { PA0: false, PA4: false, PA7: false, PB1: true }, 'nach Laden wieder getrieben');
  sim.setScene(null);
  assert.deepEqual(ext(), { PA0: null, PA4: null, PA7: null, PB1: null });
});

test('Snapshot: scene nur bei aktiver Szene; Reset setzt Zug und Auswertung zurück; Bedienung', () => {
  const sim = new Simulator();
  assert.equal(sim.snapshot().scene, null);
  sim.setScene('crossing', { intervalS: 45 });
  assert.equal(sim.snapshot().scene, null, 'ohne Firmware kein Szenenzustand');
  sim.load(new Uint8Array(readFileSync(timerElf)));
  let v = (sim.snapshot().scene as CrossingView);
  assert.equal(v.id, 'crossing'); assert.equal(v.intervalS, 45); assert.equal(v.nextTrainS, 5);
  runTo(sim, 5 + 29, 120_000, 5);   // kurze Schritte: Ein schneller Rechner liefe sonst bis zum nächsten Zug (50 s) weiter
  v = (sim.snapshot().scene as CrossingView);
  assert.equal(v.results.length, 1);
  assert.equal(v.nextTrainS > 0 && v.nextTrainS < 45, true);
  sim.pause();
  assert.equal(sim.sceneCmd('trainNow'), true);
  v = (sim.snapshot().scene as CrossingView);
  assert.equal(v.train.visible, true); assert.equal(v.canTrainNow, false);
  assert.ok(Math.abs(v.nextTrainS - 45) < 1e-3, String(v.nextTrainS));
  assert.equal(sim.sceneCmd('trainNow'), false);
  sim.sceneCmd('resetScore');
  assert.equal((sim.snapshot().scene as CrossingView).results.length, 0);
  sim.setScene('crossing', { intervalS: 30 });           // gleiche Szene: nur Abstand
  assert.equal((sim.snapshot().scene as CrossingView).intervalS, 30);
  assert.equal((sim.snapshot().scene as CrossingView).train.visible, true);
  sim.reset();
  v = (sim.snapshot().scene as CrossingView);
  assert.equal(v.t, 0); assert.equal(v.nextTrainS, 5); assert.equal(v.train.visible, false); assert.equal(v.intervalS, 30);
  sim.setScene(null);
  assert.equal(sim.snapshot().scene, null);
});

test('Einzelschritt: Szene folgt den CPU-Takten (kein Wanduhr-Takt)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(echoElf)));
  sim.setScene('crossing');
  sim.setDebug(true);
  const t0 = (sim.snapshot().scene as CrossingView).t;
  for (let i = 0; i < 100; i++) sim.stepInstruction();
  const s = sim.snapshot();
  assert.equal((s.scene as CrossingView).t, s.cycles / HZ);
  assert.ok((s.scene as CrossingView).t > t0 && (s.scene as CrossingView).t < 0.001);
});

test('Worker/SimClient: Nachrichten scene und sceneCmd werden durchgereicht', async () => {
  const c = new SimClient(workerFile, HZ);
  const until = (pred: () => boolean, ms: number): Promise<void> => new Promise((res, rej) => {
    const t0 = Date.now();
    const iv = setInterval(() => { if (pred()) { clearInterval(iv); res(); } else if (Date.now() - t0 > ms) { clearInterval(iv); rej(new Error('Timeout ' + JSON.stringify(c.snapshot.scene))); } }, 10);
  });
  try {
    assert.equal(c.snapshot.scene, null);
    c.load(new Uint8Array(readFileSync(timerElf)));
    await until(() => c.snapshot.state === 'ready', 3000);
    c.setScene('crossing', 60);
    await until(() => (c.snapshot.scene as CrossingView | null)?.intervalS === 60, 3000);
    c.sceneCmd('trainNow');
    await until(() => (c.snapshot.scene as CrossingView | null)?.train.visible === true, 3000);
    c.setSpeed(Infinity); c.start();
    await until(() => ((c.snapshot.scene as CrossingView | null)?.results.length ?? 0) >= 1, 30_000);
    c.pause();
    c.sceneCmd('resetScore');
    await until(() => (c.snapshot.scene as CrossingView | null)?.results.length === 0, 3000);
    c.setScene(null);
    await until(() => c.snapshot.scene === null, 3000);
  } finally { await c.dispose(); }
});
