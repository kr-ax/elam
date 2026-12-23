// Szenario „Ampel über I2C-Portexpander (I2C)“ (seit 0.13.0): I2C1-Master + PCF8574, echte ELF test-i2c.elf
// (main_test_i2c.cpp: rot, rot-gelb, grün, gelb je 1 s, dann requestFrom und Schreiben an 0x21 = falsche Adresse).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import type { PcfView } from '../src/scenes/pcf8574.ts';

function start(): { sim: Simulator; run: (s: number) => void } {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-i2c.elf', import.meta.url))));
  sim.setScene('pcf8574');
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  const run = (s: number) => { while (sim.snapshot().cycles < s * 48e6 && sim.getState() === 'running') { now += 16; sim.tick(now, 5); } };
  return { sim, run };
}

test('Echte ELF test-i2c.elf: Ampel rot → rot-gelb → grün → gelb, Taster P7 gelesen, falsche Adresse → NACK', () => {
  const { sim, run } = start();
  const lamps: string[] = [];
  for (const t of [0.8, 1.8, 2.8, 3.8]) {
    run(t);
    const v = sim.snapshot().scene as PcfView;
    lamps.push((v.red ? 'R' : '') + (v.yellow ? 'Y' : '') + (v.green ? 'G' : ''));
  }
  assert.deepEqual(lamps, ['R', 'RY', 'G', 'Y']);
  sim.sceneParam('btn', 1);
  run(4.8);
  if (sim.snapshot().cycles < 4.45 * 48e6) run(4.45);
  const v = sim.snapshot().scene as PcfView;
  const rd = v.transfers.find((t) => t.read);
  assert.ok(rd && rd.addrAck && rd.bytes.length === 1 && (rd.bytes[0].value & 0x80) === 0, 'Lesen: P7 = 0 (gedrückt)');
  const nack = v.transfers.find((t) => t.address === 0x21);
  assert.ok(nack && !nack.addrAck && nack.stop !== null, 'Adresse 0x21: NACK und STOP');
  const text = String.fromCharCode(...(sim.snapshot() as any).console.items.map((i: number[]) => i[2]));
  assert.match(text, /an 0x20 Byte 0xFE -> endTransmission = 0/);
  assert.match(text, /an 0x21 Byte 0xFF -> endTransmission = [1-9]/);
});

test('Anhalten nach jedem Telegramm: nach dem ersten STOP steht die Simulation', () => {
  const { sim, run } = start();
  sim.sceneParam('pause', 1);
  run(2);
  assert.equal(sim.getState(), 'paused');
  assert.match(sim.snapshot().message, /Telegramm fertig \(STOP\): Schreiben an 0x20: 0xFE/);
});

test('Der Portexpander hängt an PB8 (SCL) und PB9 (SDA): Er antwortet nur, wenn das Programm I2C dorthin legt (seit 0.27.0)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-i2c.elf', import.meta.url))));
  sim.setScene('pcf8574'); sim.setSpeed(Infinity); sim.start();
  let now = Date.now();
  while (sim.snapshot().cycles < 0.5 * 48e6) { now += 16; sim.tick(now, 5); }
  assert.equal(sim.i2c!.transfers()[0].addrAck, true);
  // Alternativfunktion an PB9 verstellen (AFRH, Bits 7:4): ab jetzt ohne Antwort
  const bus = (sim as unknown as { cpu: { bus: { read32(a: number): number; write32(a: number, v: number): void } } }).cpu.bus;
  assert.equal(bus.read32(0x5000_0424) & 0xff, 0x66, 'AF6 an beiden Pins');
  bus.write32(0x5000_0424, (bus.read32(0x5000_0424) & ~0xf0) | 0x10);
  while (sim.snapshot().cycles < 1.6 * 48e6) { now += 16; sim.tick(now, 5); }
  const t = sim.i2c!.transfers();
  assert.equal(t[t.length - 1].addrAck, false, 'keine Antwort mehr');
  assert.equal((sim.snapshot().scene as PcfView).latch, 0xfe, 'Ausgänge bleiben beim letzten Stand');
});
