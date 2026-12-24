// Kinosaal mit dimmbarem Licht (seit 0.33.0): Taster, Helligkeit, Film, Musterlösung und Stufen als echte ELFs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CINEMA, CinemaScene, type CinemaView } from '../src/scenes/cinema.ts';
import { cinemaInfo } from '../src/scenarios.ts';
import { Simulator } from '../src/simulator.ts';

const HZ = 48e6;
function rig() {
  let now = 0;
  const pin: Record<string, boolean | null> = {}, low: Array<[string, number, number]> = [], since: Record<string, number> = {};
  const sc = new CinemaScene({ clockHz: HZ });
  sc.attach({ now: () => now, drive: (p, l) => { if (l === false) since[p] = now; else if (pin[p] === false) low.push([p, since[p] / HZ, now / HZ]); pin[p] = l; } });
  sc.reset();
  return {
    sc, pin, low,
    run(s: number) { const end = now + s * HZ; while (sc.due <= end) { now = Math.max(now, sc.due); sc.tick(); } now = end; },
    out(l: boolean) { sc.outputEdge(CINEMA.dac.pin, l, now); },
    press: (b: string, v: number) => sc.param(b, v, now),
  };
}

test('Taster ziehen nach GND, losgelassen offen; ein kurzer Klick dauert mindestens 80 ms', () => {
  const r = rig();
  assert.deepEqual(r.pin, { PA10: null, PB3: null });
  r.run(1); r.press('film', 1); assert.deepEqual([r.pin.PA10, r.sc.view().filmBtn, r.pin.PB3], [false, true, null]);
  r.run(0.01); r.press('film', 0); r.run(0.05); assert.equal(r.pin.PA10, false);
  r.run(0.05); assert.deepEqual([r.pin.PA10, r.sc.view().filmBtn], [null, false]);
  r.press('light', 1); r.run(2); assert.equal(r.pin.PB3, false); r.press('light', 0); r.run(0.001); assert.equal(r.pin.PB3, null);
  assert.deepEqual(r.low.map(([p, a, b]) => [p, +(b - a).toFixed(3)]), [['PA10', 0.08], ['PB3', 2]]);
  assert.equal(r.sc.due, Infinity);
  // schnell noch einmal gedrückt, während der erste Klick noch wirkt: bleibt gedrückt, bis man loslässt
  r.press('film', 1); r.run(0.01); r.press('film', 0); r.run(0.01); r.press('film', 1); r.run(0.5); assert.equal(r.pin.PA10, false);
  r.press('film', 0); r.run(0.1); assert.equal(r.pin.PA10, null);
  assert.equal(r.press('unbekannt', 1), false);
});

test('Film: beginnt 1 s nachdem es dunkel ist, hält an, sobald es heller wird', () => {
  const r = rig();
  r.out(true); r.run(1);
  assert.deepEqual([Math.round(r.sc.view().light * 100), r.sc.view().film], [100, null]);
  r.out(false);
  const t = 0.1 * Math.log(1 / CINEMA.darkAt);   // so lange braucht das RC-Glied bis 5 %
  r.run(t + 0.95); assert.equal(r.sc.view().film, null);
  r.run(0.1); assert.ok(Math.abs(r.sc.view().film! - 0.05) < 0.01, String(r.sc.view().film));
  r.run(10); assert.ok(Math.abs(r.sc.view().film! - 10.05) < 0.01, 'läuft mit der simulierten Zeit weiter, auch ohne Ansicht dazwischen');
  r.out(true); r.run(0.05); assert.equal(r.sc.view().film, null);
  r.sc.reset(); assert.deepEqual([r.sc.view().light, r.sc.view().film], [0, null]);
});

test('Beschreibung: Tabelle passt zur Formelsammlung', () => {
  assert.deepEqual(cinemaInfo().table!.rows, [['0 %', '0,000 V', '0'], ['25 %', '0,825 V', '1024'], ['50 %', '1,650 V', '2048'], ['75 %', '2,475 V', '3071'], ['100 %', '3,300 V', '4095']]);
});

function firmware(url: string) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL(url, import.meta.url))));
  sim.setScene('cinema'); sim.setSpeed(1); sim.start();
  let now = 0;
  const view = (): CinemaView => sim.snapshot().scene as CinemaView;
  return {
    view,
    run(s: number) { const end = sim.snapshot().simSeconds + s; while (sim.snapshot().simSeconds < end) { now += 5; sim.tick(now, 5000); } assert.equal(sim.snapshot().state, 'running', sim.snapshot().message); },
    click(b: 'film' | 'light') { sim.sceneParam(b, 1); this.run(0.1); sim.sceneParam(b, 0); },
  };
}
const near = (a: number, b: number, tol = 0.01): void => assert.ok(Math.abs(a - b) < tol, `${a} statt ${b}`);

test('Musterlösung: dimmt in rund 5,5 s gleichmäßig nach dunkel, zeigt den Film und kommt zurück', () => {
  const f = firmware('../loesungen/kinosaal.elf');
  f.run(1); assert.deepEqual([f.view().x, f.view().bits, f.view().film], [4095, 12, null]); near(f.view().light, 1);
  f.click('film');
  const seen: number[] = [];
  for (let i = 0; i < 50; i++) { f.run(0.1); seen.push(f.view().light); }
  for (let i = 1; i < seen.length; i++) { const d = seen[i - 1] - seen[i]; assert.ok(d > 0 && d < 0.03, `Schritt ${i}: ${d}`); }
  f.run(1); assert.equal(f.view().x, 0); near(f.view().light, 0);
  f.run(1.5); assert.ok(f.view().film! > 0);
  f.click('light'); f.run(3); assert.equal(f.view().film, null); assert.ok(f.view().light > 0.4 && f.view().light < 0.6, String(f.view().light));
  f.run(3); assert.equal(f.view().x, 4095);
});

test('Stufen: 1 fest 50 %, 2 schaltet hart um, 3 dimmt weich, 4 kehrt mitten im Dimmen um', () => {
  const s = (n: number) => firmware(`../../core/test/fixtures/stufen/kinosaal_s${n}.elf`);
  const s1 = s(1); s1.run(1); assert.equal(s1.view().x, 2048); near(s1.view().light, 0.5); s1.click('film'); s1.run(1); near(s1.view().light, 0.5);
  const s2 = s(2); s2.run(1); near(s2.view().light, 1); s2.click('film'); s2.run(0.6); assert.equal(s2.view().x, 0); near(s2.view().light, 0); s2.click('light'); s2.run(0.6); near(s2.view().light, 1);
  // Stufe 3 übersieht den Taster beim Dimmen (dimmen() läuft bis zum Ende), Stufe 4 kehrt sofort um
  for (const [n, dark] of [[3, true], [4, false]] as const) {
    const f = s(n); f.run(1); f.click('film'); f.run(2.7); assert.ok(f.view().light > 0.4 && f.view().light < 0.6);
    f.click('light'); f.run(1); assert.equal(f.view().light < 0.4, dark, `Stufe ${n}: ${f.view().light}`); f.run(4.5); near(f.view().light, dark ? 0 : 1);
  }
});
