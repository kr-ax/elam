// Szenario „Codeschloss mit Matrixtastatur“ (seit 0.13.0): Netzmodell der Tasten, Abfrage wie Keypad.h,
// Mindest-Haltezeit, Prellen, Geistertasten, Ausgänge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keypadRig } from './keypad-fw.ts';
import { KEYPAD } from '../src/scenes/keypad.ts';

const K = (ch: string): number => KEYPAD.keys.indexOf(ch as never);

test('ohne Taste: alle Zeilen lesen 1, keine Taste erkannt', () => {
  const r = keypadRig();
  r.setup();
  assert.deepEqual(r.scan(), []);
  assert.deepEqual(r.view().rowLevel, [true, true, true, true]);
});

test('Taste 5: nur bei Spalte C2 = LOW liest Zeile R2 eine 0', () => {
  const r = keypadRig();
  r.setup();
  r.press(K('5'), true);
  assert.deepEqual(r.scan(), ['5']);
  // während Spalte C2 LOW ist
  const c2 = KEYPAD.cols[1];
  r.pinMode(c2, 'OUTPUT'); r.digitalWrite(c2, false);
  assert.equal(r.digitalRead(KEYPAD.rows[1]), false);
  assert.equal(r.digitalRead(KEYPAD.rows[0]), true);
  const v = r.view();
  assert.deepEqual(v.colDrive, [null, 'low', null, null]);
  assert.equal(v.contact[K('5')], true);
  r.digitalWrite(c2, true); r.pinMode(c2, 'INPUT');
  assert.equal(r.digitalRead(KEYPAD.rows[1]), true, 'Spalte wieder Eingang → Zeile frei');
});

test('alle 16 Tasten werden an der richtigen Stelle erkannt', () => {
  const r = keypadRig();
  r.setup();
  for (let k = 0; k < 16; k++) {
    r.press(k, true);
    assert.deepEqual(r.scan(), [KEYPAD.keys[k]], 'Taste ' + KEYPAD.keys[k]);
    r.press(k, false);
    r.wait(KEYPAD.minHoldMs + 1);
    assert.deepEqual(r.scan(), [], 'losgelassen ' + KEYPAD.keys[k]);
  }
});

test('kurzer Klick: Taste bleibt mindestens minHoldMs gedrückt', () => {
  const r = keypadRig();
  r.setup();
  r.press(K('#'), true);
  r.press(K('#'), false);
  r.wait(KEYPAD.minHoldMs - 10);
  assert.deepEqual(r.scan(), ['#']);
  r.wait(20);
  assert.deepEqual(r.scan(), []);
});

test('Prellen: Kontakt wechselt mehrmals innerhalb der Prelldauer, danach stabil', () => {
  const r = keypadRig();
  r.setup();
  r.scene.param('bounce', 1, r.now());
  r.press(K('1'), true);
  const seen: boolean[] = [];
  for (let i = 0; i < 25; i++) { seen.push(r.view().contact[K('1')]); r.wait(0.25); }
  const flips = seen.slice(1).filter((x, i) => x !== seen[i]).length;
  assert.ok(flips >= 4, 'Wechsel beim Drücken: ' + flips);
  r.wait(KEYPAD.bounceMs);
  assert.equal(r.view().contact[K('1')], true);
  assert.deepEqual(r.scan(), ['1']);
});

test('Geistertaste ohne Dioden: 1, 2 und 4 gedrückt → Abfrage findet zusätzlich 5', () => {
  const r = keypadRig();
  r.setup();
  for (const ch of ['1', '2', '4']) r.press(K(ch), true);
  assert.deepEqual(r.scan().sort(), ['1', '2', '4', '5']);
});

test('LEDs und Türöffner erscheinen in der Ansicht', () => {
  const r = keypadRig();
  for (const p of [KEYPAD.green, KEYPAD.red, KEYPAD.door]) r.pinMode(p, 'OUTPUT');
  r.digitalWrite(KEYPAD.green, true);
  r.digitalWrite(KEYPAD.door, true);
  const v = r.view();
  assert.equal(v.green, true); assert.equal(v.door, true); assert.equal(v.red, false);
});

test('Echte ELF test-tastatur.elf (Keypad.h): Tasten 1, 5, D, *, 0, # kommen an; # öffnet die Tür 3 s', async () => {
  const { readFileSync } = await import('node:fs');
  const { Simulator } = await import('../src/simulator.ts');
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-tastatur.elf', import.meta.url))));
  sim.setScene('keypad'); sim.setSpeed(Infinity); sim.start();
  let now = Date.now();
  /** läuft `s` Sekunden ab dem aktuellen Stand */
  const run = (s: number) => { const end = sim.snapshot().cycles + s * 48e6; while (sim.snapshot().cycles < end) { now += 16; sim.tick(now, 5); assert.equal(sim.getState(), 'running'); } };
  run(0.3);
  let doorSeen = false;
  for (const ch of ['1', '5', 'D', '*', '0', '#']) {
    const k = K(ch);
    sim.sceneParam('k' + k, 1); run(0.15); sim.sceneParam('k' + k, 0); run(0.15);
    if (ch === '*') run(1.2);
    if (ch === '#') { run(0.5); doorSeen = (sim.snapshot().scene as any).door; run(3); }
  }
  const text = String.fromCharCode(...(sim.snapshot() as any).console.items.map((i: number[]) => i[2]));
  for (const ch of ['1', '5', 'D', '*', '0', '#']) assert.ok(text.includes('Taste ' + ch), 'Taste ' + ch + ' fehlt: ' + text);
  assert.equal(doorSeen, true);
  assert.equal((sim.snapshot().scene as any).door, false);
});
