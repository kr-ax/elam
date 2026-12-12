// ADC-Szenen (seit 0.10.0): Wassertank und Dämmerungsschalter (Modelle) und der Simulator mit ADC (Register-Fixture).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adcCode } from '@m0plus/core';
import { TankScene, TANK } from '../src/scenes/tank.ts';
import { DuskScene, DUSK, duskNoise } from '../src/scenes/dusk.ts';
import { Simulator } from '../src/simulator.ts';
import type { TankView } from '../src/scenes/tank.ts';
import type { DuskView } from '../src/scenes/dusk.ts';

const HZ = 48_000_000;
const C = (s: number): number => Math.round(s * HZ);
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

function tank() {
  let t = 0;
  const sc = new TankScene({ clockHz: HZ });
  sc.attach({ now: () => t, drive: () => {} });
  sc.reset();
  return { sc, at: (s: number) => { t = C(s); } };
}

test('Wassertank: Start 20 %, Abfluss halb offen 1,5 %/s, Pumpe 5 %/s, Sensor 0 … 3,3 V linear', () => {
  const { sc, at } = tank();
  assert.equal(sc.view().level, TANK.startLevel);
  near(sc.analogVoltage('PA0', 0)!, 0.2 * 3.3);
  assert.equal(sc.analogVoltage('PA1', 0), null);
  at(4);
  near(sc.view().level, 20 - 4 * 1.5);
  sc.outputEdge('PA6', true, C(4));                 // Pumpe an: netto +3,5 %/s
  at(10);
  near(sc.view().level, 14 + 6 * 3.5);
  near(sc.view().voltage, (35 / 100) * 3.3);
  assert.equal(sc.view().pump, true);
  assert.equal(sc.view().inflow, 5);
  assert.equal(sc.view().outflow, 1.5);
  sc.param('drain', 0, C(10));                       // Schieber zu: +5 %/s
  at(23);
  assert.equal(sc.view().level, 100, 'begrenzt auf 100 %');
  assert.equal(sc.view().overflow, true);
  sc.outputEdge('PA6', false, C(23));
  assert.equal(sc.view().overflow, false);
  sc.param('drain', 100, C(23));                     // 3 %/s ab
  at(23 + 100 / 3 + 5);
  assert.equal(sc.view().level, 0);
  assert.equal(sc.view().empty, true);
  assert.equal(sc.view().outflow, 0, 'leer: nichts fließt ab');
  // Spannung zu einem Zyklus kurz vor dem aktuellen Stand (Abtastzeitpunkt des ADC)
  const t2 = tank();
  t2.sc.outputEdge('PA6', true, 0);
  t2.at(2);
  near(t2.sc.analogVoltage('PA0', C(2) - 48)!, ((20 + 3.5 * (2 - 1e-6)) / 100) * 3.3, 1e-9);
});

test('Wassertank: Schieber begrenzt 0 … 100, ungültige Werte ohne Wirkung', () => {
  const { sc } = tank();
  assert.equal(sc.param('drain', 250, 0), true);
  assert.equal(sc.view().drain, 100);
  assert.equal(sc.param('drain', -4, 0), true);
  assert.equal(sc.view().drain, 0);
  assert.equal(sc.param('drain', Number.NaN, 0), false);
  assert.equal(sc.param('foo', 3, 0), false);
});

test('Dämmerung: Hand 0 … 100 %, Tageslauf 60 s (0 s 0 %, 15 s 50 %, 30 s 100 %), Rauschen höchstens ± 1 %, wiederholbar', () => {
  let t = 0;
  const sc = new DuskScene({ clockHz: HZ });
  sc.attach({ now: () => t, drive: () => {} });
  sc.reset();
  assert.equal(sc.view().light, DUSK.startLight);
  sc.param('light', 30, 0);
  assert.equal(sc.lightAt(C(5)), 30);
  sc.param('auto', 1, 0);
  near(sc.lightAt(0), 0);
  near(sc.lightAt(C(15)), 50, 1e-6);
  near(sc.lightAt(C(30)), 100, 1e-6);
  near(sc.lightAt(C(45)), 50, 1e-6);
  near(sc.lightAt(C(60)), 0, 1e-6);
  let lo = Infinity, hi = -Infinity;
  const vals = new Set<number>();
  for (let k = 0; k < 5000; k++) {
    const n = duskNoise(k);
    lo = Math.min(lo, n); hi = Math.max(hi, n); vals.add(Math.round(n * 1000));
  }
  assert.ok(lo >= -1 && hi <= 1 && lo < -0.95 && hi > 0.95, `Bereich ${lo} … ${hi}`);
  assert.ok(vals.size > 1000, 'verschiedene Werte');
  assert.equal(duskNoise(1234), duskNoise(1234), 'fest');
  sc.param('auto', 0, 0);
  sc.param('light', 50, 0);
  for (let c = 0; c < C(0.1); c += 4801) {
    const u = sc.voltageAt(c);
    assert.ok(Math.abs(u - 1.65) <= 0.033 + 1e-12, `U = ${u}`);
    assert.equal(sc.voltageAt(c), u);
  }
  assert.equal(sc.voltageAt(10), sc.voltageAt(20), 'innerhalb einer Millisekunde derselbe Wert');
  sc.outputEdge('PA6', true, 0);
  assert.equal(sc.view().lamp, true);
});

/** Simulator mit Register-Fixture adc-pa0-pa6 (PA6 = x ≥ 2048) und Szene. */
function runSim(scene: 'tank' | 'dusk', params: Record<string, number>, seconds: number) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/adc-pa0-pa6.elf', import.meta.url))));
  sim.setScene(scene);
  for (const [k, v] of Object.entries(params)) sim.sceneParam(k, v);
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  while (sim.snapshot().cycles < seconds * HZ) { now += 16; sim.tick(now, 50); assert.equal(sim.getState(), 'running', sim.snapshot().message); }
  return sim;
}

test('Simulator: ADC wandelt die Tank-Spannung; Lupe bekommt die letzte Wandlung (Kanal, Spannung, x, Bit)', () => {
  const sim = runSim('tank', { drain: 100 }, 0.5);
  const s = sim.snapshot();
  const v = s.scene as TankView;
  assert.equal(v.id, 'tank');
  assert.ok(s.adc, 'ADC-Daten im Snapshot');
  const last = s.adc!.last!;
  assert.equal(last.channel, 0);
  assert.equal(last.pin, 'PA0');
  assert.equal(last.bits, 12);
  assert.ok(Math.abs(last.voltage - v.voltage) < 0.001, `${last.voltage} ≈ ${v.voltage}`);
  assert.equal(last.code, adcCode(last.voltage, 3.3, 12));
  assert.equal(s.adc!.readBits, null, 'Register-Firmware: keine STM32duino-Variablen');
  assert.equal(s.outputs.PA6, false, 'Füllstand < 50 % → PA6 LOW');
});

test('Simulator: Dämmerung hell (80 %) → PA6 HIGH, dunkel (10 %) → LOW; Wechsel über sceneParam zwischen run()-Aufrufen', () => {
  const sim = runSim('dusk', { light: 80 }, 0.1);
  assert.equal(sim.snapshot().outputs.PA6, true);
  sim.sceneParam('light', 10);
  let now = Date.now() + 1e6;
  const end = sim.snapshot().cycles + 0.05 * HZ;
  while (sim.snapshot().cycles < end) { now += 16; sim.tick(now, 50); }
  assert.equal(sim.snapshot().outputs.PA6, false);
  const v = sim.snapshot().scene as DuskView;
  assert.equal(v.manual, 10);
  assert.ok(Math.abs(sim.snapshot().adc!.last!.voltage - 0.33) <= 0.034);
});

// Echte ELFs des Nutzers (sketches/main_test_adc.cpp, PlatformIO/STM32duino, 25.11.2026): analogRead über die HAL
// (Init, 8× Kalibrierung, Enable, Start, Poll, Stop, DeInit je Aufruf). STM32duino stellt RES direkt auf die
// gewünschte Auflösung (kein Verschieben in Software): 10 Bit ohne analogReadResolution, sonst 12 bzw. 8.
for (const [file, bits, x] of [['test-adc-standard.elf', 10, 205], ['test-adc-12bit.elf', 12, 819], ['test-adc-8bit.elf', 8, 51]] as const) {
  test(`Echte ELF ${file}: analogRead liefert bei 20 % Füllstand (0,66 V) x = ${x} (${bits} Bit), Ausgabe auf Serial`, () => {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(new URL(`../../core/test/fixtures/${file}`, import.meta.url))));
    sim.setScene('tank');
    sim.sceneParam('drain', 0);                       // Pumpe aus, Abfluss zu → Füllstand bleibt 20 %
    sim.setSpeed(Infinity);
    sim.start();
    let now = Date.now();
    const t0 = performance.now();
    while (sim.snapshot().cycles < 0.7 * HZ) { now += 16; sim.tick(now, 50); assert.equal(sim.getState(), 'running', sim.snapshot().message); }
    const s = sim.snapshot();
    const text = new TextDecoder().decode(new Uint8Array((s.console?.items ?? []).map((i) => i[2])));
    const lines = text.split(/\r?\n/).slice(0, -1).filter((l) => l.startsWith('x = '));   // letzte Zeile evtl. unvollständig
    assert.ok(text.startsWith(`Test ADC, n = ${bits} Bit`), text.slice(0, 40));
    assert.ok(lines.length >= 3, `Zeilen: ${lines.length}`);
    for (const l of lines) assert.ok(l.startsWith(`x = ${x}   U_e = `) && l.endsWith(' 20 %'), l);
    assert.equal(s.adc!.readBits, bits);
    assert.equal(s.adc!.internalBits, bits);
    assert.equal(s.adc!.last!.bits, bits, 'ADC selbst mit dieser Auflösung (RES)');
    assert.equal(s.adc!.last!.code, x);
    assert.ok(s.adc!.conversions >= lines.length);
    assert.ok(performance.now() - t0 < 20_000, 'nicht übermäßig langsam');
  });
}

// Echte ELF des Nutzers (sketches/main_test_tank.cpp, 26.11.2026): 5 s Pumpe an, 5 s aus, Ausgabe alle 500 ms.
test('Echte ELF test-tank.elf: Pumpe 5 s an / 5 s aus, Füllstand 20 → 37,5 → 30 %, Konsole passt zum Füllstand', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-tank.elf', import.meta.url))));
  sim.setScene('tank');
  sim.sceneParam('drain', 50);
  // Zeitlich fest (seit 0.17.5): Tempo 1 und je Aufruf genau 50 ms Simulationszeit ohne Rechenzeitgrenze.
  // Vorher Tempo „max“ mit 5 ms Rechenzeit je Aufruf: unter Last lief die Simulation über 5 s hinaus.
  sim.setSpeed(1);
  sim.start();
  let now = Date.now();
  const at: Record<number, { level: number; pump: boolean }> = {};
  for (const t of [4.9, 5.1, 9.9, 10.1]) {
    while (sim.snapshot().cycles < t * HZ) { now += 50; sim.tick(now, 1e9); assert.equal(sim.getState(), 'running'); }
    const v = sim.snapshot().scene as TankView;
    at[t] = { level: v.level, pump: v.pump };
  }
  assert.equal(at[4.9].pump, true);
  assert.equal(at[5.1].pump, false);
  assert.equal(at[10.1].pump, true);
  // Phasenwechsel kurz nach 5 s bzw. 10 s (setup); die Simulation kann pro tick etwas über den Messzeitpunkt laufen
  assert.ok(Math.abs(at[5.1].level - 37.5) < 1, `5 s: ${at[5.1].level}`);
  assert.ok(Math.abs(at[10.1].level - 30) < 1, `10 s: ${at[10.1].level}`);
  const s = sim.snapshot();
  const text = new TextDecoder().decode(new Uint8Array((s.console?.items ?? []).map((i) => i[2])));
  assert.ok(text.startsWith('Test Wassertank'), text.slice(0, 30));
  assert.ok(text.includes('--- Pumpe AUS ---') && text.includes('--- Pumpe AN ---'));
  const lines = text.split(/\r?\n/).slice(0, -1).filter((l) => l.startsWith('x = '));
  assert.ok(lines.length >= 18, `Zeilen ${lines.length}`);
  for (const l of lines) {
    const m = /^x = (\d+)   U_e = ([\d.]+) V   Füllstand (\d+) %   Pumpe (an|aus)$/.exec(l);
    assert.ok(m, l);
    assert.equal(Number(m![3]), Math.floor(Number(m![1]) * 100 / 4095), l);
  }
});
