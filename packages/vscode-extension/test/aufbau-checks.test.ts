// Seit 0.18.0: Jede Auffälligkeit im Versuchsaufbau nennt das Bauteil (für „Zeigen“) und sagt, was zu tun ist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit, checkAufbau, parseAufbau } from '../src/scenes/aufbau-model.ts';

const cfg = parseAufbau(JSON.stringify({
  machinula: 1, titel: 't', aufgabe: '',
  bauteile: [
    { id: 'LED1', typ: 'led', x: 760, y: 300 }, { id: 'S1', typ: 'taster', x: 760, y: 520 }, { id: 'T1', typ: 'tmp36', x: 900, y: 420 },
    { id: 'IC1', typ: 'hc595', x: 600, y: 200 }, { id: 'LCD1', typ: 'lcd1602', x: 300, y: 800 }, { id: 'M1', typ: 'servo', x: 900, y: 600 },
    { id: 'V1', typ: 'verteiler', x: 44, y: 688, eig: { laenge: 990 } },
  ],
  'drähte': [
    ['Platine:CN10-18', 'LED1:A'], ['LED1:K', 'V1:-'], ['Platine:CN10-28', 'S1:1'], ['S1:2', 'V1:-'], ['T1:+', 'V1:+'],
    ['LCD1:SDA', 'Platine:CN10-18'], ['M1:V+', 'Platine:CN7-16'], ['M1:GND', 'Platine:CN10-20'], ['Platine:CN7-16', 'Platine:CN10-20'],
  ],
})).config!;

test('alle Prüfungen nennen Bauteil und „So behebst du es“', () => {
  const probs = checkAufbau(buildCircuit(cfg));
  assert.ok(probs.length >= 6, probs.map((p) => p.text).join(' | '));
  for (const p of probs) {
    assert.ok(p.part, 'ohne Bauteil: ' + p.text);
    assert.ok(p.fix && p.fix.length > 10, 'ohne Handlungsanweisung: ' + p.text);
    if (p.part !== 'Platine') assert.ok(cfg.bauteile.some((b) => b.id === p.part), 'unbekanntes Bauteil ' + p.part);
  }
  assert.ok(probs.some((p) => p.level === 'fehler' && p.part === 'Platine' && /Kurzschluss/.test(p.text)));
});
