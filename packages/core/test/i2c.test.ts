// I2C1 als Master (seit 0.13.0): Schreiben mit AUTOEND, NACK auf Adresse mit automatischem STOP, Lesen mit RXNE.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Gpio, attachStm32c031I2c } from '../src/index.ts';

const I2C = 0x4000_5400;
function rig() {
  let t = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  bus.write32(0x4002_103c, 1 << 21);   // APBENR1: I2C1
  const i2c = attachStm32c031I2c(bus, gpio, { now: () => t, raise: () => {}, rcc: (o) => bus.read32(0x4002_1000 + o) });
  bus.write32(I2C + 0x10, (11 << 28) | (19 << 8) | 19);   // TIMINGR: PRESC 11, SCLH 19, SCLL 19 → je 240 Takte
  bus.write32(I2C + 0x00, 1);                              // PE
  const step = (to: number): void => { while (t < to) { const d = i2c.ticksToNextEvent(); t = Math.min(to, Number.isFinite(d) ? t + Math.max(1, d) : to); i2c.tick(); } };
  const isr = (): number => bus.read32(I2C + 0x18);
  return { bus, i2c, step, isr, now: () => t };
}

test('Schreiben 2 Bytes an 0x20 mit AUTOEND: TXIS je Byte, dann STOPF; Baustein bekommt die Bytes', () => {
  const r = rig();
  const got: number[] = [];
  r.i2c.attachDevice({ address: 0x20, write: (b) => { got.push(b); return true; }, read: () => 0 });
  r.bus.write32(I2C + 0x04, (0x20 << 1) | (2 << 16) | (1 << 25) | (1 << 13));
  assert.equal(r.isr() & (1 << 15), 1 << 15, 'BUSY');
  r.step(20000);
  assert.equal(r.isr() & 2, 2, 'TXIS nach dem Adressbyte');
  r.bus.write32(I2C + 0x28, 0x12);
  r.step(r.now() + 20000);
  r.bus.write32(I2C + 0x28, 0x34);
  r.step(r.now() + 20000);
  assert.deepEqual(got, [0x12, 0x34]);
  assert.equal(r.isr() & 0x20, 0x20, 'STOPF');
  assert.equal(r.isr() & (1 << 15), 0, 'nicht mehr BUSY');
  const t = r.i2c.transfers()[0];
  assert.equal(t.period, 480);
});

test('Falsche Adresse: NACKF und automatisch STOP', () => {
  const r = rig();
  r.bus.write32(I2C + 0x04, (0x21 << 1) | (1 << 16) | (1 << 25) | (1 << 13));
  r.step(20000);
  assert.equal(r.isr() & 0x30, 0x30, 'NACKF und STOPF');
  assert.equal(r.i2c.transfers()[0].addrAck, false);
});

test('Lesen 2 Bytes: RXNE je Byte, letztes Byte mit NACK, dann STOP', () => {
  const r = rig();
  let k = 0;
  r.i2c.attachDevice({ address: 0x20, write: () => true, read: () => [0xab, 0xcd][k++] });
  r.bus.write32(I2C + 0x04, (0x20 << 1) | (1 << 10) | (2 << 16) | (1 << 25) | (1 << 13));
  r.step(20000);
  assert.equal(r.isr() & 4, 4, 'RXNE');
  assert.equal(r.bus.read32(I2C + 0x24), 0xab);
  r.step(r.now() + 20000);
  assert.equal(r.bus.read32(I2C + 0x24), 0xcd);
  r.step(r.now() + 20000);
  assert.equal(r.isr() & 0x20, 0x20, 'STOPF');
  const bytes = r.i2c.transfers()[0].bytes;
  assert.deepEqual(bytes.map((b) => b.ack), [true, false]);
});

test('Lesen 2 Bytes: RXDR lesen weckt den Ticker (seit 0.23.0, vorher blieb der Bus nach dem ersten Byte stehen)', () => {
  let t = 0, wakes = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  const i2c = attachStm32c031I2c(bus, gpio, { now: () => t, raise: () => {}, rcc: () => 1 << 21, wake: () => { wakes++; } });
  i2c.attachDevice({ address: 0x48, write: () => true, read: () => 0x12 });
  bus.write32(I2C + 0x10, (19 << 8) | 19);
  bus.write32(I2C, 1);
  bus.write32(I2C + 0x04, (0x48 << 1) | (1 << 10) | (2 << 16) | (1 << 25) | (1 << 13));
  while (i2c.tick()) t++;          // Leerlauf nach dem ersten Byte
  const n = wakes;
  bus.read32(I2C + 0x24);
  assert.equal(wakes, n + 1);
});
