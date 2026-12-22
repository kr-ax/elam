import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LQFP48_PINS } from '@m0plus/core';
import { Simulator } from '../src/simulator.ts';
import { getWebviewHtml } from '../src/webview.ts';
import { CHIP_HTML, CHIP_JS, CHIP_CSS, chipData } from '../src/chipview.ts';

const blink = new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url);
const load = () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  return sim;
};

test('Snapshot ohne Firmware: keine Pin-Zustände, alle 45 Ausgänge LOW', () => {
  const s = new Simulator().snapshot();
  assert.deepEqual(s.pins, []);
  assert.deepEqual(Object.keys(s.outputs), LQFP48_PINS.map((p) => p.name));
  assert.ok(Object.values(s.outputs).every((v) => v === false));
});

test('Snapshot mit Firmware: 45 Pins in Gehäusereihenfolge, nur PA5 ist Ausgang, PA13/PA14 sind SWD', () => {
  const sim = load();
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now(), 200);
  const s = sim.snapshot();
  assert.equal(s.pins.length, 45);
  assert.deepEqual(s.pins.map((p) => p.pin), LQFP48_PINS.map((p) => p.pin));
  const pa5 = s.pins.find((p) => p.name === 'PA5')!;
  assert.equal(pa5.pin, 16);
  assert.equal(pa5.mode, 'output');
  for (const p of s.pins) {
    if (p.name === 'PA5') continue;
    if (p.name === 'PA13' || p.name === 'PA14') assert.deepEqual([p.mode, p.af], ['af', 0], p.name);
    else assert.equal(p.mode, 'analog', p.name);
    assert.equal(p.outHigh, false, p.name);
  }
});

test('LED-Anzeige und Pin-Ansicht bleiben gleich: outputs.PA5 = pins[PA5].outHigh = ledOn über mehrere Blinkperioden', () => {
  const sim = load();
  sim.setSpeed(20);
  sim.start();
  let now = 1000;
  const seen = new Set<boolean>();
  while (sim.snapshot().simSeconds < 3.2) {
    now += 16;
    sim.tick(now, 12);
    const s = sim.snapshot();
    const pa5 = s.pins.find((p) => p.name === 'PA5')!;
    assert.equal(s.outputs.PA5, s.ledOn);
    assert.equal(pa5.outHigh, s.ledOn);
    seen.add(s.ledOn);
  }
  assert.deepEqual([...seen].sort(), [false, true]);
});

test('Snapshot lesen verändert die Simulation nicht (Zyklen, PC, Pins)', () => {
  const sim = load();
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now(), 50);
  sim.pause();
  const a = sim.snapshot();
  const b = sim.snapshot();
  assert.equal(a.cycles, b.cycles);
  assert.equal(a.pc, b.pc);
  assert.deepEqual(a.pins, b.pins);
});

test('Reset stellt den Pin-Reset-Zustand her (PA5 wieder analog, LED aus)', () => {
  const sim = load();
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now(), 50);
  assert.equal(sim.snapshot().pins.find((p) => p.name === 'PA5')!.mode, 'output');
  sim.reset();
  const s = sim.snapshot();
  assert.equal(s.pins.find((p) => p.name === 'PA5')!.mode, 'analog');
  assert.equal(s.ledOn, false);
});

test('Webview: Mikrocontroller-Ansicht und Umschalter vorhanden, 45 Pins mit Datenblattdaten eingebettet', () => {
  const html = getWebviewHtml('abc', 'vscode-resource:');
  assert.ok(html.includes('id="view-chip"'));
  assert.ok(html.includes('id="sub-chip-btn"') && html.includes('data-sub="chip"'), 'Pinout als Unterpunkt im Prozessor (seit 0.15.0)');
  const data = chipData();
  assert.equal(data.pins.length, 45);
  assert.deepEqual(data.pins.find((p) => p.name === 'PA5'), {
    pin: 16, name: 'PA5', port: 'A', io: 'FT_a', af: LQFP48_PINS.find((p) => p.name === 'PA5')!.af, additional: ['ADC_IN5'], note: null, noteEn: '',
  });
  assert.match(data.pins.find((p) => p.name === 'PA13')!.note!, /SWD/);
  assert.deepEqual(Object.keys(data.power), ['5', '6', '7']);
});

test('Webview: Chip-Ansicht ist CSP-tauglich (keine Inline-Styles, keine Backticks, kein innerHTML mit Daten)', () => {
  for (const part of [CHIP_HTML, CHIP_JS]) {
    assert.ok(!/style\s*=/.test(part.replace(/\.style\b/g, '')), 'Inline-Style gefunden');
    assert.ok(!part.includes('`'));
  }
  assert.ok(!CHIP_JS.includes('innerHTML'));
  assert.ok(CHIP_CSS.includes('.chip .pad.out1'));
});
