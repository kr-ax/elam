// SPI1 als Master (seit 0.13.0): Rahmendauer, SCK/MOSI an den Pins, MISO-Abtastung, LSB zuerst, Flags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Gpio, attachStm32c031Spi } from '../src/index.ts';

const GPIOA = 0x5000_0000, SPI = 0x4001_3000;
function rig(cr1: number) {
  let t = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  bus.write32(0x4002_1034, 0x01);                               // IOPENR: GPIOA
  bus.write32(0x4002_1040, 1 << 12);                            // APBENR2: SPI1
  const spi = attachStm32c031Spi(bus, gpio, { now: () => t, raise: () => {}, rcc: (o) => bus.read32(0x4002_1000 + o) });
  // PA5, PA6, PA7 auf AF0
  bus.write32(GPIOA, (bus.read32(GPIOA) & ~(0x3f << 10)) | (0x2a << 10));
  bus.write32(SPI + 0x04, 0x1700);                              // DS = 8 Bit, FRXTH
  bus.write32(SPI + 0x00, cr1 | 0x4 | 0x40 | 0x300);           // MSTR, SPE, SSM, SSI
  const step = (to: number): void => { while (t < to) { const d = spi.ticksToNextEvent(); t = Math.min(to, Number.isFinite(d) ? t + Math.max(1, d) : to); spi.tick(); } };
  return { bus, gpio, spi, step, now: () => t };
}

test('Modus 0, BR = 2 (÷8): Rahmen 64 Takte, SCK steigt in der Bitmitte, MOSI MSB zuerst; BSY/RXNE', () => {
  const r = rig(2 << 3);
  r.bus.write8(SPI + 0x0c, 0xa5);
  assert.equal(r.bus.read32(SPI + 0x08) & 0x80, 0x80, 'BSY');
  const mosi: number[] = [];
  for (let k = 0; k < 8; k++) { r.step(k * 8 + 6); assert.equal(r.gpio.pinLevel('A', 5), true, 'SCK hoch in Bit ' + k); mosi.push(r.gpio.pinLevel('A', 7) ? 1 : 0); r.step(k * 8 + 8); }
  assert.deepEqual(mosi, [1, 0, 1, 0, 0, 1, 0, 1]);
  r.step(70);
  assert.equal(r.bus.read32(SPI + 0x08) & 0x81, 0x01, 'RXNE, nicht BSY');
  assert.equal(r.bus.read8(SPI + 0x0c), 0x00, 'MISO offen = 0');
});

test('MISO wird in der Bitmitte abgetastet; LSB zuerst; CPOL = 1 Ruhepegel HIGH', () => {
  const r = rig((2 << 3) | 0x80 | 0x02);
  assert.equal(r.gpio.pinLevel('A', 5), true, 'CPOL = 1: SCK in Ruhe HIGH');
  r.gpio.setExternalLevel('A', 6, true);
  r.bus.write8(SPI + 0x0c, 0x01);
  r.step(4);
  assert.equal(r.gpio.pinLevel('A', 7), true, 'LSB zuerst: erstes Bit = 1');
  r.step(18);   // abgetastet bei 4 und 12 (Bit 0, 1), Bit 2 erst bei 20
  r.gpio.setExternalLevel('A', 6, false);
  r.step(80);
  assert.equal(r.bus.read8(SPI + 0x0c), 0b00000011, 'Bits 0 und 1 = 1 (LSB zuerst)');
});

test('0.24.0: grobe Zeitschritte – jede Flanke wird einzeln gemeldet, MISO stimmt (Schieberegister an SCK/MISO)', () => {
  for (const cr1 of [0, 2 << 3]) for (const schritt of [1, 5, 15, 40]) {   // ÷2 und ÷8, auch länger als ein ganzes Bit
    let t = 0, reg = 0xb2, seq = 0, flanken = 0;
    const bus = createStm32c031Bus(), gpio = attachStm32c031Gpio(bus, { now: () => t });
    bus.write32(0x4002_1034, 0x01); bus.write32(0x4002_1040, 1 << 12);
    // Baustein wie 74HC165: schiebt bei steigender Flanke, Q7 an MISO
    const settle = (): void => {
      for (const e of gpio.eventsSince(seq)) if (e.port === 'A' && e.pin === 5) { flanken++; if (e.level) reg = (reg << 1) & 0xff; }
      gpio.setExternalLevel('A', 6, (reg & 0x80) !== 0);
      seq = gpio.lastEventSeq;
    };
    const spi = attachStm32c031Spi(bus, gpio, { now: () => t, raise: () => {}, rcc: (o) => bus.read32(0x4002_1000 + o), settle });
    bus.write32(GPIOA, (bus.read32(GPIOA) & ~(0x3f << 10)) | (0x2a << 10));
    bus.write32(SPI + 0x04, 0x1700); bus.write32(SPI, cr1 | 0x344);
    seq = gpio.lastEventSeq; settle();
    bus.write8(SPI + 0x0c, 0);
    while (t < 100) { t += schritt; spi.tick(); }
    settle();
    assert.equal(bus.read8(SPI + 0x0c), 0xb2, `Schritt ${schritt}, CR1 ${cr1}`);
    assert.equal(flanken, 16, 'Flanken');
  }
});

test('FIFO: 4 Bytes oder 2 Wörter Empfang, dann Überlauf; beim Senden gilt mehr als halb voll als voll – ein Schreibzugriff ohne TXE geht verloren', () => {
  const SR = SPI + 8, DR = SPI + 0xc;
  for (let n = 1; n <= 6; n++) {
    const r = rig(0); r.gpio.setExternalLevel('A', 6, true);
    for (let k = 0; k < n; k++) { r.bus.write8(DR, k); r.step(r.now() + 100); }
    const sr = r.bus.read32(SR); assert.equal((sr >>> 6) & 1, n > 4 ? 1 : 0, `OVR nach ${n} Bytes`); assert.equal((sr >>> 9) & 3, Math.min(3, n), 'FRLVL');
    let gelesen = 0; while (r.bus.read32(SR) & 1) { assert.equal(r.bus.read8(DR), 0xff); gelesen++; } assert.equal(gelesen, Math.min(4, n)); assert.equal(r.spi.framesTotal, n);
  }
  for (let n = 1; n <= 4; n++) {   // 16 Bit je Rahmen
    const r = rig(0); r.bus.write32(SPI + 4, 0x0f00);
    for (let k = 0; k < n; k++) { r.bus.write16(DR, 0x1234 + k); r.step(r.now() + 100); }
    assert.equal((r.bus.read32(SR) >>> 6) & 1, n > 2 ? 1 : 0, `OVR nach ${n} Wörtern`);
    assert.deepEqual(r.spi.frames().map((f) => f.mosi), [0x1234, 0x1235, 0x1236, 0x1237].slice(0, n));
  }
  // Senden, ohne auf TXE zu warten: eins im Schieberegister, drei in der FIFO, der Rest ist weg
  const a = rig(7 << 3); const txe: number[] = [], voll: number[] = [];
  for (let k = 1; k <= 7; k++) { a.bus.write8(DR, k); const sr = a.bus.read32(SR); txe.push((sr >>> 1) & 1); voll.push((sr >>> 11) & 3); }
  assert.deepEqual(txe, [1, 1, 1, 0, 0, 0, 0]); assert.deepEqual(voll, [0, 1, 2, 3, 3, 3, 3]);
  a.step(40_000); assert.deepEqual(a.spi.frames().map((f) => f.mosi), [1, 2, 3, 4]);
  // Data Packing: 16-Bit-Zugriff bei 8-Bit-Rahmen = zwei Bytes, das untere zuerst; bei drei Bytes in der FIFO wird nichts angehängt
  const b = rig(7 << 3); b.bus.write16(DR, 0x0201); b.bus.write16(DR, 0x0403); assert.equal((b.bus.read32(SR) >>> 11) & 3, 3); b.bus.write16(DR, 0x0605); b.bus.write8(DR, 7);
  b.step(40_000); assert.deepEqual(b.spi.frames().map((f) => f.mosi), [1, 2, 3, 4]);
  // Protokoll: höchstens 64 Rahmen, gezählt werden alle
  const c = rig(0); for (let k = 0; k < 70; k++) { c.bus.write8(DR, k); c.step(c.now() + 40); }
  assert.equal(c.spi.frames().length, 64); assert.equal(c.spi.framesTotal, 70); assert.equal(c.spi.frames()[63]!.mosi, 69);
  c.spi.reset(); assert.equal(c.spi.framesTotal, 0); assert.equal(c.bus.read32(SR), 2); assert.equal(c.bus.read32(SPI + 4), 0x0700); assert.equal(c.bus.read32(SPI), 0);
});
