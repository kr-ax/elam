import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS, DEFAULT_SCENARIO } from '../src/scenarios.ts';
import { getWebviewHtml } from '../src/webview.ts';
import { Simulator } from '../src/simulator.ts';

test('Lernsituationen: eindeutige IDs, Standard vorhanden, Pins existieren im Simulator', () => {
  const ids = SCENARIOS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes(DEFAULT_SCENARIO));
  const outputs = new Simulator().snapshot().outputs;
  for (const s of SCENARIOS) {
    assert.ok(s.parts.length > 0);
    for (const p of s.parts) {
      for (const l of p.type === 'led' ? [p] : p.type === 'traffic' ? p.lamps : p.type === 'counter' ? [...p.lamps, p.button, p.reset, ...p.display.segments] : p.type === 'crossing' ? [...p.lamps, p.barrier, p.contactOn, p.contactOff, p.endDown, p.endUp, ...(p.servo ? [p.servo] : [])] : p.type === 'conveyor' ? [p.motor, p.lamp, p.start, p.stop, p.faster, p.slower] : p.type === 'servo' || p.type === 'servomotor' ? [p.servo] : p.type === 'stepper' ? [p.in1, p.in2, p.in3, p.in4] : p.type === 'tank' ? [p.sensor, p.pump] : p.type === 'dusk' ? [p.sensor, p.lamp] : p.type === 'keypad' || p.type === 'rpm' || p.type === 'bottles' || p.type === 'awning' || p.type === 'weather' || p.type === 'rfid' || p.type === 'shiftreg' || p.type === 'pcf8574' || p.type === 'cinema' ? [] : [...p.lamps, p.loop, ...(p.display ? p.display.segments : [])]) assert.ok(l.signal in outputs, `${s.id}: Signal ${l.signal} fehlt im Simulator`);
    }
  }
});

test('Webview: enthält Menü und Blinkly, kein Controller-Bild', () => {
  const html = getWebviewHtml('abc', 'vscode-resource:');
  assert.ok(html.includes('id="scenario"'));
  assert.ok(html.includes('Blinkly'));
  assert.ok(!html.includes('STM32C031C6</text>'));
  assert.ok(!html.includes('ST-LINK'));
  // Das eingebettete Skript muss syntaktisch gültig sein
  const script = html.match(/<script nonce="abc">([\s\S]*)<\/script>/)![1];
  assert.doesNotThrow(() => new Function(script));
});
