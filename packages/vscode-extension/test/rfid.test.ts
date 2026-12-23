// Szenario „Zutritt mit RFID-Karte (UART)“ (seit 0.13.0): Rahmen nach Datenblatt ID-12LA, echte ELF test-uart.elf
// (main_test_uart.cpp: HardwareSerial Serial1(PB7, PB6), jedes empfangene Byte als Hex auf der Konsole).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import { RFID, type RfidView } from '../src/scenes/rfid.ts';

test('Karten: Rahmen STX + 10 Zeichen + Prüfsumme (XOR der 5 Bytes) + CR LF ETX = 16 Bytes', () => {
  for (const c of RFID.cards) {
    assert.equal(c.bytes.length, 16);
    assert.deepEqual([c.bytes[0], c.bytes[13], c.bytes[14], c.bytes[15]], [0x02, 0x0d, 0x0a, 0x03]);
    let x = 0;
    for (let i = 0; i < 10; i += 2) x ^= parseInt(c.id.slice(i, i + 2), 16);
    assert.equal(parseInt(c.check, 16), x);
  }
  assert.equal(RFID.cards[0].check, '88');   // Beispiel von Hand: 0A ^ 00 ^ 3F ^ 9C ^ 21 = 88
});

test('Echte ELF test-uart.elf: Karte „Meister Huber“ kommt über PB7 als 16 Bytes an; Anhalten nach dem Telegramm', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/test-uart.elf', import.meta.url))));
  sim.setScene('rfid');
  sim.setSpeed(Infinity);
  sim.start();
  let now = Date.now();
  /** läuft `s` Sekunden ab dem aktuellen Stand (oder bis zur Pause) */
  const run = (s: number) => { const end = sim.snapshot().cycles + s * 48e6; while (sim.snapshot().cycles < end && sim.getState() === 'running') { now += 16; sim.tick(now, 5); } };
  run(0.3);
  sim.sceneParam('pause', 1);
  sim.sceneParam('card', 0);
  run(0.3);
  assert.equal(sim.getState(), 'paused');
  assert.match(sim.snapshot().message, /Telegramm vollständig/);
  const v = sim.snapshot().scene as RfidView;
  assert.equal(v.frames.length, 1);
  sim.start();
  run(0.4);   // die letzten Bytes gibt loop() erst nach seinem delay(10) aus; bei 9600 Baud dauert jedes Zeichen 1 ms (seit 0.28.0)
  const text = String.fromCharCode(...(sim.snapshot() as any).console.items.map((i: number[]) => i[2]));
  const hex = [...text.matchAll(/0x([0-9A-F]{2})/g)].map((m) => parseInt(m[1], 16));
  assert.deepEqual(hex, [...RFID.cards[0].bytes]);
});
