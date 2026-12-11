// Szene „Markise mit Windwächter“ (seit 0.15.3): Modell direkt und im Simulator mit der eingebauten Musterlösung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AwningScene, AWNING, type AwningView } from '../src/scenes/awning.ts';
import { Simulator } from '../src/simulator.ts';

const HZ = 48_000_000;

function rig() {
  let now = 0;
  const lv: Record<string, boolean | null> = {};
  const edges: Array<{ t: number; pin: string; level: boolean | null }> = [];
  const sc = new AwningScene({ clockHz: HZ });
  sc.attach({ now: () => now, drive: (pin, level) => { if (lv[pin] !== level) edges.push({ t: now / HZ, pin, level }); lv[pin] = level; } });
  sc.reset();
  edges.length = 0;
  return {
    sc, lv, edges,
    out(pin: string, on: boolean) { sc.outputEdge(pin, on, now); },
    run(s: number) { const end = now + Math.round(s * HZ); while (true) { const d = Math.min(sc.due, end); if (d <= now && sc.due > end) break; now = Math.max(now, d); sc.tick(); if (now >= end) break; } },
    param(n: string, v: number) { sc.param(n, v, now); },
  };
}
const view = (r: ReturnType<typeof rig>) => r.sc.view() as AwningView;
const rises = (r: ReturnType<typeof rig>) => r.edges.filter((e) => e.pin === 'PC7' && e.level === true).map((e) => e.t);

test('Anfang: DIP 5 (PD0, PD2 ON = gegen GND, Rest offen), TASTER offen, Endschalter HIGH, Markise eingefahren', () => {
  const r = rig();
  assert.deepEqual(AWNING.dip.map((p) => r.lv[p]), [false, null, false, null]);
  assert.equal(r.lv.PA10, null);
  assert.equal(r.lv.PA4, true);
  const v = view(r);
  assert.equal(v.pos, 0); assert.equal(v.endHigh, true); assert.equal(v.wind, AWNING.wind0);
});

test('Anemometer: f = v / 2,4 km/h, halbe Umdrehung HIGH; ohne Wind keine Impulse; Änderung wirkt sofort', () => {
  for (const [kmh, T] of [[24, 0.1], [48, 0.05], [12, 0.2]]) {
    const r = rig(); r.param('wind', kmh); r.run(1.2);
    const ri = rises(r).filter((t) => t > 0.3);
    for (let i = 1; i < ri.length; i++) assert.ok(Math.abs(ri[i] - ri[i - 1] - T) < 1e-6, `${kmh} km/h: ${ri[i] - ri[i - 1]}`);
    const f = r.edges.filter((e) => e.pin === 'PC7' && e.level === false && e.t > ri[1])[0].t - ri[1];
    assert.ok(Math.abs(f - T / 2) < 1e-6, 'HIGH-Zeit');
  }
  const r = rig(); r.param('wind', 0); r.run(1); r.edges.length = 0; r.run(2);
  assert.equal(r.edges.filter((e) => e.pin === 'PC7').length, 0, 'kein Wind → keine Flanken');
  r.param('wind', 24); r.run(1);
  assert.ok(rises(r).length >= 9, 'nach Windänderung wieder Impulse');
});

test('Markise: AUSFAHREN 6 s bis ganz aus (Endschalter LOW nach 1 %), EINFAHREN zurück (Endschalter HIGH), beide → blockiert', () => {
  const r = rig();
  r.out('PA9', true); r.run(3);
  assert.ok(Math.abs(view(r).pos - 0.5) < 1e-6);
  const low = r.edges.find((e) => e.pin === 'PA4')!;
  assert.equal(low.level, false); assert.ok(Math.abs(low.t - 0.06) < 1e-3, 'Endschalter LOW nach 0,06 s');
  r.run(4);
  assert.equal(view(r).pos, 1); assert.equal(view(r).dir, 0, 'ganz aus: Motor schaltet selbst ab');
  r.out('PA9', false); r.out('PA1', true); r.run(5.9);
  assert.equal(r.lv.PA4, false);
  r.run(0.2);
  assert.equal(r.lv.PA4, true); assert.ok(view(r).pos < 0.01);
  r.out('PA9', true);
  const p = view(r).pos; r.run(1);
  assert.equal(view(r).conflict, true); assert.equal(view(r).pos, p, 'beide HIGH → keine Bewegung');
});

test('Gewitter: 10 → 72 → 10 km/h in 60 s, wiederholt', () => {
  const r = rig(); r.param('storm', 1);
  const at = (s: number) => r.sc.windAt(Math.round(s * HZ));
  assert.equal(at(0), 10); assert.equal(at(30), 72); assert.equal(at(25), 66); assert.equal(at(60), 10); assert.equal(at(90), 72);
});

test('TASTER: Prellen beim Drücken und Loslassen (5 ms), abschaltbar', () => {
  const r = rig(); r.param('taster', 1); r.run(0.2); r.param('taster', 0); r.run(0.2);
  const t = r.edges.filter((e) => e.pin === 'PA10');
  assert.equal(t.filter((e) => e.level === false).length, 4 + 2, 'Drücken 4×, Loslassen 2× gegen GND');
  const r2 = rig(); r2.param('bounce', 0); r2.param('taster', 1); r2.run(0.2); r2.param('taster', 0); r2.run(0.2);
  assert.equal(r2.edges.filter((e) => e.pin === 'PA10').length, 2);
});

// ---------------- mit der eingebauten Musterlösung (Fassung 4.2)
test('markise.elf: TASTER fährt aus und bleibt beim Loslassen an (auch mit Prellen, 0,1 s und 1,5 s Druck)', () => {
  for (const hold of [0.1, 1.5]) {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(new URL('../loesungen/markise.elf', import.meta.url))));
    sim.setScene('awning'); sim.setSpeed(Infinity); sim.start();
    const S = sim;
    let now = Date.now();
    const to = (s: number) => { while (S.snapshot().cycles < s * HZ) { now += 16; S.tick(now, 2); } };
    to(0.5); S.sceneParam('taster', 1); to(0.5 + hold); S.sceneParam('taster', 0); to(hold + 2.5);
    const s = S.snapshot() as unknown as { outputs: Record<string, boolean>; scene: AwningView };
    assert.equal(s.outputs.PA9, true, `${hold} s: AUSFAHREN bleibt an`);
    assert.equal(s.outputs.PA1, false);
    assert.ok(s.scene.pos > 0.2 && s.scene.dir === 1, `${hold} s: fährt aus (${s.scene.pos})`);
  }
});

test('markise.elf: Sturm (Böe 60 km/h ≥ Grenze 5) → EINFAHREN, Warnleuchte blinkt 5 Hz, Anzeige „E“, Endschalter stoppt', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../loesungen/markise.elf', import.meta.url))));
  sim.setScene('awning'); sim.setTimingView(true); sim.setSpeed(Infinity); sim.start();
  let now = Date.now();
  const snap = () => sim.snapshot() as unknown as { cycles: number; outputs: Record<string, boolean>; scene: AwningView; timing: { events: Array<[number, number, string, boolean]>; last: number } };
  const warn: number[] = [];
  const to = (s: number) => { while (snap().cycles < s * HZ) { now += 16; sim.tick(now, 2); const tv = snap().timing; for (const e of tv.events) if (e[2] === 'PA15' && e[3]) warn.push(e[1] / HZ); sim.markTimingSent(tv.last); } };
  to(0.3); sim.sceneParam('taster', 1); to(0.45); sim.sceneParam('taster', 0); to(3.3);
  assert.ok(snap().scene.pos > 0.4, 'ausgefahren');
  assert.equal(snap().outputs.PB1 && snap().outputs.PB2 && !snap().outputs.PB0, true, 'Anzeige 1 bei 10 km/h');
  sim.sceneParam('wind', 60); to(3.9);
  let s = snap();
  assert.equal(s.outputs.PA1, true, 'EINFAHREN'); assert.equal(s.outputs.PA9, false);
  const seg = ['PB0', 'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'PB6'].map((p) => (s.outputs[p] ? 1 : 0)).join('');
  assert.equal(seg, '1001111', 'Anzeige „E“ (a, d, e, f, g)');
  to(9);
  s = snap();
  assert.equal(s.scene.endHigh, true); assert.equal(s.outputs.PA1, false, 'Endschalter hat gestoppt'); assert.equal(s.outputs.PA15, false);
  const w = warn.filter((t) => t > 3.5 && t < 6);
  for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i] - w[i - 1] - 0.2) < 0.002, 'Warnleuchte 5 Hz: ' + (w[i] - w[i - 1]));
  assert.ok(w.length >= 8);
});
