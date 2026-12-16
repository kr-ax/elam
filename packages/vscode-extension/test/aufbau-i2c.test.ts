// Seit 0.18.2: I2C im Versuchsaufbau zeigt unter „Signale“ alle Flanken und Bytes (bis 0.18.1 nur START je Übertragung:
// Die Szene nahm beim Neuberechnen den Pull-up von außen weg, solange der Controller die Leitung LOW zog; nach dem
// Loslassen blieb die Leitung LOW, ohne Flanke und ohne Neuberechnung). Außerdem: I2C-Leitungen gelten nicht als PWM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau } from '../src/scenes/aufbau-model.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';

const FIX = join(import.meta.dirname, 'fixtures', 'aufbau');
const cfg = parseAufbau(readFileSync(join(FIX, '..', '..', '..', '..', '..', 'sketches', 'aufbau-lcd', 'aufbau.elam'), 'utf8')).config!;

/** einfacher I2C-Decoder über die Timing-Ereignisse [seq, cycle, pin, level] */
function decode(ev: Array<[number, number, string, number]>): string[] {
  let scl = true, sda = true, on = false, bits: number[] = [];
  const out: string[] = [];
  for (const [, , pin, lv] of ev) {
    const v = !!lv;
    if (pin === 'PB9') { if (scl && sda && !v) { on = true; bits = []; out.push('S'); } else if (scl && !sda && v) { on = false; out.push('P'); } sda = v; }
    else if (pin === 'PB8') {
      if (!scl && v && on) { bits.push(sda ? 1 : 0); if (bits.length === 9) { out.push(bits.slice(0, 8).reduce((a, c) => a * 2 + c, 0).toString(16).padStart(2, '0') + (bits[8] ? 'N' : 'A')); bits = []; } }
      scl = v;
    }
  }
  return out;
}

test('Versuchsaufbau LCD: Signale zeigen I2C-Bytes mit ACK, LCD zeigt weiter den Text', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau-lcd.elf'))));
  sim.setScene('aufbau', { aufbau: cfg }); sim.setInputs({}); sim.setSpeed(Infinity); sim.setTimingView(true); sim.start();
  let now = Date.now() + 1;
  const ev: Array<[number, number, string, number]> = [];
  while (sim.snapshot().cycles < 2.6 * 48e6) {   // das Programm wartet nach dem Start gut eine Sekunde
    now += 16; sim.tick(now, 5);
    const s = sim.snapshot();
    if (s.timing) { ev.push(...(s.timing.events as Array<[number, number, string, number]>)); sim.markTimingSent(s.timing.last); }
  }
  const bus = ev.filter((e) => e[2] === 'PB8' || e[2] === 'PB9');
  assert.ok(bus.length > 5000, 'Flanken an PB8/PB9: ' + bus.length);
  const b = decode(bus);
  const addr = b.filter((x) => x === '4eA').length;   // 0x27 schreiben, ACK
  assert.ok(addr > 100, 'Adressbytes 0x27 W: ' + addr + ' – ' + b.slice(0, 12).join(' '));
  assert.ok(b.filter((x) => /^[0-9a-f]{2}A$/.test(x)).length > 2 * addr - 10, 'Datenbytes mit ACK');
  const v = sim.snapshot().scene as AufbauView;
  assert.equal(v.chips.LCD1.lines![0].trim(), 'Temperatur:');
  // I2C-Leitungen sind keine PWM (bis 0.18.1 zeigte der Versuchsaufbau dort „PWM“)
  const netOf = (v as unknown as { netOf: Record<string, number>; pwmNet: boolean[] });
  assert.equal(netOf.pwmNet[netOf.netOf['MCU:PB8']], false);
  assert.equal(netOf.pwmNet[netOf.netOf['MCU:PB9']], false);
});
