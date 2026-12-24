// Szene „Flaschen-Förderband mit Zähler“ (seit 0.15.0): Modell direkt und im Simulator.
// Eine echte ELF (Musterlösung) baut der Nutzer; bis dahin prüft der Simulator-Test die
// Pegel an den Pins mit von Hand gesetzter GPIO-Konfiguration (wie sie initIO() einstellt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BottlesScene, BOTTLES, type BottlesView } from '../src/scenes/bottles.ts';
import { Simulator } from '../src/simulator.ts';

const HZ = 48_000_000;

function rig() {
  let now = 0;
  const lv: Record<string, boolean | null> = {};
  const edges: Array<{ t: number; pin: string; level: boolean | null }> = [];
  const sc = new BottlesScene({ clockHz: HZ });
  sc.attach({ now: () => now, drive: (pin, level) => { if (lv[pin] !== level) edges.push({ t: now / HZ, pin, level }); lv[pin] = level; } });
  sc.reset();
  edges.length = 0;
  return {
    sc, lv, edges,
    get now() { return now; },
    motor(on: boolean) { sc.outputEdge('PA9', on, now); },
    run(s: number) { const end = now + Math.round(s * HZ); while (true) { const d = Math.min(sc.due, end); if (d <= now && sc.due > end) break; now = Math.max(now, d); sc.tick(); if (now >= end) break; } },
  };
}

test('Anfang: DIP 5 (PD0, PD2 gegen 3,3 V, Rest offen), START offen, Lichtschranke frei (offen), Band steht', () => {
  const r = rig();
  assert.deepEqual(BOTTLES.dip.map((p) => r.lv[p]), [true, null, true, null]);
  assert.equal(r.lv.PA10, null);
  assert.equal(r.lv.PA4, null);
  assert.equal(typeof r.lv.PA6, 'boolean');
  r.run(2);
  assert.equal(r.edges.length, 0, 'ohne Motor ändert sich nichts');
  const v = r.sc.view() as BottlesView;
  assert.equal(v.running, false);
  assert.equal(v.box, 0);
  assert.equal(v.bottles.length, 6);
});

test('Drehgeber: 20 Impulse je Umdrehung, nach dem Hochlauf T = 12,5 ms bei 240 1/min, 8,33 ms bei 360, 25 ms bei 120', () => {
  for (const [rpm, us] of [[240, 12500], [360, 8333.3], [120, 25000]]) {
    const r = rig();
    r.sc.param('rpm', rpm, 0);
    r.motor(true);
    r.run(1.5);
    const rises = r.edges.filter((e) => e.pin === 'PA6' && e.level === true && e.t > 0.35).map((e) => e.t * 1e6);
    assert.ok(Math.abs(rises.length - ((1.5 - 0.35) * rpm / 60) * 20) <= 1.5, `${rpm}: ${rises.length} Impulse`);
    for (let i = 1; i < rises.length; i++) assert.ok(Math.abs(rises[i] - rises[i - 1] - us) < 0.1, `${rpm}: ${rises[i] - rises[i - 1]}`);
    const falls = r.edges.filter((e) => e.pin === 'PA6' && e.level === false).map((e) => e.t * 1e6);
    const hi = falls.find((f) => f > rises[1])! - rises[1];
    assert.ok(Math.abs(hi - us / 3) < 0.1, `HIGH ${hi}`);
  }
});

test('Hochlauf 0,3 s: Impulse werden schneller; danach volles Tempo', () => {
  const r = rig();
  r.motor(true);
  r.run(0.3);
  assert.ok(Math.abs((r.sc.view() as BottlesView).speed - 0.6283) < 1e-3);
  const rises = r.edges.filter((e) => e.pin === 'PA6' && e.level === true).map((e) => e.t);
  assert.ok(rises.length >= 3);
  for (let i = 2; i < rises.length; i++) assert.ok(rises[i] - rises[i - 1] < rises[i - 1] - rises[i - 2], 'Perioden werden kürzer');
  assert.ok(Math.abs((r.sc.view() as BottlesView).s - 1.1 - 0.6283185 * 0.3 / 2) < 1e-5);
});

test('Lichtschranke kurz vor dem Bandende: LOW je Flasche (≈ 95 ms bei 240 1/min), sonst offen; Kiste zählt, „Kiste wechseln“ leert sie', () => {
  const r = rig();
  r.motor(true);
  r.run(3);
  const ls = r.edges.filter((e) => e.pin === 'PA4');
  assert.ok(ls.every((e) => e.level === false || e.level === null));
  const lows = ls.filter((e) => e.level === false).map((e) => e.t);
  const highs = ls.filter((e) => e.level === null).map((e) => e.t);
  const v = 0.6283185;
  const sEnd = 1.1 + v * 0.3 / 2 + v * 2.7;
  assert.equal(lows.length, Math.floor((sEnd - 1.45 + 0.03) / 0.2) + 1);
  assert.ok(Math.abs(highs[1] - lows[1] - 0.06 / v) < 1e-4, `Dauer ${highs[1] - lows[1]}`);
  assert.ok(Math.abs(lows[2] - lows[1] - 0.2 / v) < 1e-4, `Abstand ${lows[2] - lows[1]}`);
  assert.equal((r.sc.view() as BottlesView).box, Math.floor((sEnd - 1.5) / 0.2) + 1);
  r.motor(false); r.run(1);
  assert.ok(r.sc.command('swapBox'));
  assert.equal((r.sc.view() as BottlesView).box, 0);
  r.motor(true); r.run(0.8);
  assert.ok((r.sc.view() as BottlesView).box >= 1);
});

test('Auslauf: Motor aus → 9 cm Bremsweg bei jeder Drehzahl; die gerade gezählte Flasche fällt in die Kiste, die nächste erreicht die Lichtschranke nicht', () => {
  for (const rpm of [120, 240, 360]) {
    const r = rig();
    r.sc.param('rpm', rpm, 0);
    r.motor(true);
    let n = 0;
    while (n < 3) { const k = r.edges.length; r.run(0.001); for (const e of r.edges.slice(k)) if (e.pin === 'PA4' && e.level === false) n++; }
    const v0 = r.sc.view() as BottlesView;
    r.motor(false);
    const k = r.edges.length;
    r.run(2);
    const v1 = r.sc.view() as BottlesView;
    assert.ok(Math.abs(v1.s - v0.s - 0.09) < 2e-3, `${rpm}: Bremsweg ${v1.s - v0.s}`);
    assert.equal(v1.speed, 0);
    assert.equal(v1.box, 3, `${rpm}: drei gezählt, drei in der Kiste`);
    assert.ok(!r.edges.slice(k).some((e) => e.pin === 'PA4' && e.level === false), `${rpm}: keine weitere Flasche`);
    r.run(1);
    assert.equal((r.sc.view() as BottlesView).s, v1.s, 'steht');
  }
});

test('START: gegen GND (LOW), losgelassen offen; mit Prellen 7 + 5 Pegel, ohne Prellen je 1; Mindestdruck 100 ms', () => {
  const r = rig();
  r.sc.param('start', 1, r.now); r.run(0.05);
  r.sc.param('start', 0, r.now); r.run(0.2);
  const st = r.edges.filter((e) => e.pin === 'PA10');
  assert.deepEqual(st.map((e) => e.level), [false, null, false, null, false, null, false, null, false, null, false, null]);
  assert.ok(st[7].t - st[0].t >= 0.1 - 1e-6, 'Loslassen frühestens nach 100 ms');
  const r2 = rig();
  r2.sc.param('bounce', 0, 0);
  r2.sc.param('start', 1, r2.now); r2.run(0.2);
  r2.sc.param('start', 0, r2.now); r2.run(0.2);
  assert.deepEqual(r2.edges.filter((e) => e.pin === 'PA10').map((e) => e.level), [false, null]);
});

test('DIP-Schalter: 0 … 15, PD0 = Bit 0, ein = HIGH, aus = offen', () => {
  const r = rig();
  r.sc.param('dip', 9, 0);
  assert.deepEqual(BOTTLES.dip.map((p) => r.lv[p]), [true, null, null, true]);
  r.sc.param('dip', 99, 0);
  assert.equal((r.sc.view() as BottlesView).dip, 15);
  assert.equal(r.sc.param('rpm', 250, 0), false, 'nur 120/240/360');
});

test('Simulator: Pull-up/-down wie initIO() → IDR zeigt Lichtschranke, DIP-Schalter und Drehgeber', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url))));
  sim.setScene('bottles');
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  const runTo = (s: number) => { while (sim.snapshot().cycles < s * HZ) { now += 16; sim.tick(now, 5); } };
  runTo(0.05);
  const bus = (sim as any).cpu.bus;
  // Port A und D einschalten, PA4/PA10 Eingang mit Pull-up, PA6 Eingang, PD0…PD3 Eingang mit Pull-down
  bus.write32(0x4002_1034, bus.read32(0x4002_1034) | 0b1001);
  const A = 0x5000_0000, Dp = 0x5000_0c00;
  bus.write32(A, bus.read32(A) & ~((3 << 8) | (3 << 12) | (3 << 20)));
  bus.write32(A + 0x0c, (bus.read32(A + 0x0c) & ~((3 << 8) | (3 << 20))) | (1 << 8) | (1 << 20));
  bus.write32(Dp, bus.read32(Dp) & ~0xff);
  bus.write32(Dp + 0x0c, 0xaa);
  const idrA = () => bus.read32(A + 0x10), idrD = () => bus.read32(Dp + 0x10);
  assert.equal(idrD() & 0xffff, 5, 'GPIOD->IDR = 5 (nur die vier Schalter)');
  assert.equal((idrA() >> 10) & 1, 1, 'START losgelassen = HIGH (Pull-up)');
  sim.sceneParam('dip', 7);
  assert.equal(idrD() & 0xffff, 7);
  // ohne Pull-down: offene Schalter lesen 0
  bus.write32(Dp + 0x0c, 0);
  sim.sceneParam('dip', 2);
  assert.equal(idrD() & 0xffff, 2);
  const v = sim.snapshot().scene as BottlesView;
  assert.equal(v.id, 'bottles');
});

// ---------------- echte ELFs des Nutzers (03.12.2026): Musterlösung + Serial-Zusatz, Schülervorlage
const ELF = new URL('../../core/test/fixtures/foerderband-zaehler.elf', import.meta.url);
function elfRun(params: Record<string, number> = {}) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(ELF)));
  sim.setScene('bottles');
  for (const [k, v] of Object.entries(params)) sim.sceneParam(k, v);
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  // genau: in Echtzeit-Schritten, damit ein Tastendruck unabhängig von der Rechnerlast gleich lang dauert (Prellen beim Loslassen löst START erneut aus)
  const runTo = (s: number, genau = false) => { sim.setSpeed(genau ? 1 : Infinity); while (sim.snapshot().cycles < s * HZ) { now += 16; sim.tick(now, genau ? 5000 : 5); assert.equal(sim.getState(), 'running'); } };
  const digit = () => { const o = sim.snapshot().outputs as Record<string, boolean>; const m = BOTTLES.seg.reduce((a, p, i) => a | (o[p] ? 1 << i : 0), 0); return [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f].indexOf(m); };
  const text = () => (sim.snapshot().console as unknown as { items: number[][] }).items.map((x) => String.fromCharCode(x[2])).join('');
  const events = (port: string, pin: number) => ((sim as unknown as { gpio: { eventsSince(n: number): Array<{ port: string; pin: number; level: boolean; cycle: number }> } }).gpio.eventsSince(0)).filter((e) => e.port === port && e.pin === pin);
  return { sim, runTo, digit, text, events };
}

test('Echte ELF foerderband-zaehler.elf: Symbole wie in der Musterlösung', () => {
  const buf = readFileSync(ELF).toString('latin1');
  for (const n of ['isr_Start', 'isr_Flasche', 'isr_Blink', 'isr_Capture', 'initIO', 'initInterrupts', 'initBlinkTimer', 'initCapture', 'zeigeZiffer', 'flaschenAnzahl', 'sollmenge', 'periodeUs', 'captureAlt', 'timerBlink', 'timerCapture']) {
    assert.ok(buf.includes(n), n);
  }
});

test('Echte ELF: START (mit Prellen) → Band läuft, 5 Flaschen (DIP 5), Motor aus, Kiste 5, Anzeige 5, Warnleuchte 2 Hz, Serial 12500 µs / 240 1/min', () => {
  const r = elfRun();
  r.runTo(0.3);
  assert.equal(r.sim.snapshot().outputs.PA9, false);
  assert.equal(r.digit(), 0);
  r.sim.sceneParam('start', 1); r.runTo(0.45, true); r.sim.sceneParam('start', 0);
  r.runTo(5);
  const mot = r.events('A', 9);
  assert.deepEqual(mot.map((e) => e.level), [true, false], 'Motor einmal an, einmal aus (trotz Prellen)');
  const lows = r.events('A', 4).filter((e) => !e.level);
  assert.equal(lows.length, 5);
  assert.ok(Math.abs(mot[1].cycle - lows[4].cycle) < HZ * 1e-4, 'Motor aus bei der 5. Flasche (ISR)');
  assert.equal((r.sim.snapshot().scene as BottlesView).box, 5);
  assert.equal(r.digit(), 5);
  const w = r.events('A', 15).map((e) => e.cycle / HZ);
  assert.ok(w.length >= 8);
  assert.ok(Math.abs(w[0] - mot[1].cycle / HZ - 0.25) < 1e-3, 'erste Umschaltung 250 ms nach dem Stopp');
  for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i] - w[i - 1] - 0.25) < 1e-4, `Blinktakt ${w[i] - w[i - 1]}`);
  assert.match(r.text(), /Sollmenge 5 \| Flaschen \d \| periodeUs 12500 \| n = 240 1\/min\r\n/);
  assert.match(r.text(), /Flaschen 5 \| periodeUs \d+ \| n = \d+ 1\/min \(Band steht\)/);
});

test('Echte ELF: zweiter START → Warnleuchte aus, Zähler 0, neue Sollmenge (9) bei 360 1/min, periodeUs 8333', () => {
  const r = elfRun({ dip: 3 });
  r.sim.sceneParam('start', 1); r.runTo(0.15, true); r.sim.sceneParam('start', 0);
  r.runTo(2.5, true);
  assert.equal(r.digit(), 3);
  assert.equal(r.sim.snapshot().outputs.PA9, false);
  r.sim.sceneCmd('swapBox');
  r.sim.sceneParam('dip', 9); r.sim.sceneParam('rpm', 360);
  r.sim.sceneParam('start', 1); r.runTo(2.65, true); r.sim.sceneParam('start', 0);
  r.runTo(2.8);
  assert.equal(r.sim.snapshot().outputs.PA15, false, 'Warnleuchte aus');
  assert.equal(r.sim.snapshot().outputs.PA9, true);
  r.runTo(6);
  assert.equal(r.digit(), 9);
  assert.equal((r.sim.snapshot().scene as BottlesView).box, 9);
  assert.match(r.text(), /Sollmenge 9 \| Flaschen \d \| periodeUs (8333 \| n = 360|8334 \| n = 359) 1\/min/);   // ganzzahlig: 60 s / (20 · periodeUs)
});

test('Echte ELF foerderband-zaehler-vorlage.elf (Schülervorlage, Pins eingesetzt): lädt und läuft, Motor bleibt aus', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/foerderband-zaehler-vorlage.elf', import.meta.url))));
  sim.setScene('bottles');
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  sim.sceneParam('start', 1);
  while (sim.snapshot().cycles < 1 * HZ) { now += 16; sim.tick(now, 5); assert.equal(sim.getState(), 'running'); }
  assert.equal(sim.snapshot().outputs.PA9, false);
});
