// Seit 0.27.0: Interne Pull-ups und Pull-downs gehören zur Schaltung. Ein Umschalten von PUPDR allein ändert oft keinen Pegel sofort
// (ein Bauteil legt ihn schon fest) – der Versuchsaufbau muss trotzdem neu rechnen, an jedem Port. Bis 0.26.0 blieb z. B. ein Eingang mit
// INPUT_PULLUP und LDR gegen GND auch im Dunkeln LOW, bis sich irgendwo anders etwas änderte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAufbau } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';

const ELF = new Uint8Array(readFileSync(new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url)));
/** Simulator mit Aufbau, aber ohne laufendes Programm: Der Test schreibt die GPIO-Register selbst */
function platine(bauteile: object[], draehte: string[][]) {
  const r = parseAufbau(JSON.stringify({ machinula: 2, titel: 'Pull', aufgabe: '', bauteile, 'drähte': draehte }));
  assert.deepEqual(r.errors, []);
  const s = new Simulator() as any; s.load(ELF); s.setScene('aufbau', { aufbau: r.config }); s.cpu.bus.write32(0x4002_1034, 0x2f);
  const vor = (n: number): void => { const ziel = s.cpu.cycles + n; while (s.cpu.cycles < ziel) { let d = Infinity; for (const e of s.cpu.eventSources) d = Math.min(d, e()); s.cpu.cycles += Math.min(ziel - s.cpu.cycles, Math.max(1, d)); for (const t of s.cpu.tickers) t(1); } };
  const feld = (reg: number, port: string, bit: number, breite: number, v: number): void => { const a = 0x5000_0000 + 0x400 * 'ABCDEF'.indexOf(port) + reg, m = ((1 << breite) - 1) << (bit * breite); s.cpu.bus.write32(a, ((s.cpu.bus.read32(a) & ~m) | (v << (bit * breite))) >>> 0); vor(1); };
  return {
    s, vor, pegel: (port: string, bit: number): boolean => s.gpio.pinLevel(port, bit),
    modus: (port: string, bit: number, v: number): void => feld(0, port, bit, 2, v), pull: (port: string, bit: number, v: number): void => feld(0xc, port, bit, 2, v),
    typ: (port: string, bit: number, v: number): void => feld(4, port, bit, 1, v), odr: (port: string, bit: number, v: number): void => feld(0x14, port, bit, 1, v),
    nr: (id: string): number => r.config!.bauteile.findIndex((p) => p.id === id),
  };
}
const PINS: Array<[string, number]> = [['A', 10], ['B', 3], ['C', 7], ['D', 2], ['F', 1]];

test('PUPDR allein umgeschaltet: 1 MΩ gegen GND bzw. 3V3 am Eingang, Port A bis F', () => {
  for (const [port, bit] of PINS) for (const nach of ['GND', '3V3']) {
    const p = platine([{ id: 'R1', typ: 'widerstand', x: 700, y: 300, eig: { ohm: 1e6 } }], [[`Platine:P${port}${bit}`, 'R1:1'], ['R1:2', 'Platine:' + nach]]), wo = `P${port}${bit}, 1 MΩ nach ${nach}`;
    p.modus(port, bit, 0); assert.equal(p.pegel(port, bit), nach === '3V3', wo);
    p.pull(port, bit, 1); assert.equal(p.pegel(port, bit), true, wo + ', Pull-up');       // etwa 40 kΩ gegen 1 MΩ: 3,17 V
    p.pull(port, bit, 2); assert.equal(p.pegel(port, bit), false, wo + ', Pull-down');
    p.pull(port, bit, 0); assert.equal(p.pegel(port, bit), nach === '3V3', wo + ', wieder ohne');
  }
});

test('INPUT_PULLUP mit LDR gegen GND: hell LOW, dunkel HIGH – auch wenn der Pull-up erst nach dem Modus kommt', () => {
  const p = platine([{ id: 'LDR1', typ: 'ldr', x: 700, y: 300 }], [['Platine:D2', 'LDR1:1'], ['LDR1:2', 'Platine:GND']]);
  p.s.sceneParam('l' + p.nr('LDR1'), 0); p.modus('A', 10, 0); assert.equal(p.pegel('A', 10), false, 'ohne Pull-up liegt der Pin über den LDR an GND');
  p.pull('A', 10, 1); assert.equal(p.pegel('A', 10), true, 'dunkel, mit Pull-up');
  p.s.sceneParam('l' + p.nr('LDR1'), 100); p.vor(10); assert.equal(p.pegel('A', 10), false, 'hell');
});

test('Ausgang ohne Pegelwechsel umgestellt (Open-Drain, ODR im Eingang vorbelegt): Der Aufbau rechnet auch an Port D und F neu', () => {
  for (const [port, bit] of PINS) {
    const p = platine([{ id: 'R1', typ: 'widerstand', x: 700, y: 300, eig: { ohm: 220 } }, { id: 'LED1', typ: 'led', x: 760, y: 300 }], [['Platine:3V3', 'R1:1'], ['R1:2', 'LED1:A'], ['LED1:K', `Platine:P${port}${bit}`]]), wo = `P${port}${bit}`;
    const an = (): boolean => (p.s.snapshot().scene.led.LED1 ?? 0) > 0.01;
    p.odr(port, bit, 0); p.modus(port, bit, 1); p.vor(100); assert.equal(an(), true, wo + ' LOW: LED an');
    p.modus(port, bit, 0); p.vor(100); assert.equal(an(), false, wo + ' Eingang: LED aus');
    p.modus(port, bit, 1); p.vor(100); assert.equal(an(), true, wo);
    p.typ(port, bit, 1); p.odr(port, bit, 1); p.vor(100); assert.equal(an(), false, wo + ' Open-Drain, 1: LED aus');
    p.odr(port, bit, 0); p.vor(100); assert.equal(an(), true, wo + ' Open-Drain, 0: LED an');
  }
});
