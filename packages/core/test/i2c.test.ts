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

// ---------------------------------------------------------------- seit 0.27.0
// Regeln aus RM0490 Rev 6, 25.4.9 „I2C controller mode“ und 25.9.2 „I2C_CR2“. Das Signal wird an PB8/PB9 beobachtet.

const START = 1 << 13, STOP = 1 << 14, AUTOEND = 1 << 25, RELOAD = 1 << 24, RD = 1 << 10;
const TXIS = 2, RXNE = 4, NACKF = 0x10, STOPF = 0x20, TC = 0x40, TCR = 0x80, BUSY = 1 << 15;
const nb = (n: number): number => n << 16, an = (a: number): number => a << 1;

/** wie rig(), dazu SCL/SDA an PB8/PB9 mit AF6, Open-Drain und Pull-up; `flanken` = alle Änderungen am Bus */
function pinRig(scll = 9, sclh = 6) {
  let t = 0, irqs = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  bus.write32(0x4002_103c, 1 << 21);
  bus.write32(0x4002_1034, 2);
  const i2c = attachStm32c031I2c(bus, gpio, { now: () => t, raise: () => { irqs++; }, rcc: (o) => bus.read32(0x4002_1000 + o) });
  gpio.setExternalLevel('B', 8, true); gpio.setExternalLevel('B', 9, true);
  const pins = (moder: number, afrh: number): void => { bus.write32(0x5000_0400, moder); bus.write32(0x5000_0404, 0x300); bus.write32(0x5000_0424, afrh); };
  pins(0xfffa_ffff, 0x66);
  bus.write32(I2C + 0x10, (sclh << 8) | scll);
  bus.write32(I2C, 1);
  const flanken: Array<[number, number, number]> = [];
  let alt = '1,1';
  const schau = (): void => {
    const a = gpio.pinLevel('B', 8) ? 1 : 0, b = gpio.pinLevel('B', 9) ? 1 : 0;
    if (a + ',' + b !== alt) { alt = a + ',' + b; flanken.push([t, a, b]); }
  };
  const vor = (n: number, stopp?: () => boolean): boolean => {
    schau();                                   // Flanken, die ein Registerzugriff sofort ausgelöst hat
    for (let k = 0; k < n; k++) {
      if (stopp?.()) return true;
      t++; i2c.tick(); schau();
    }
    return stopp?.() ?? false;
  };
  const isr = (): number => bus.read32(I2C + 0x18);
  const warte = (f: number, was: string): void => { assert.ok(vor(20_000, () => (isr() & f) !== 0), was); };
  /** Folge der START-, STOP-Bedingungen und Bytes, allein aus den Flanken gelesen */
  const lesen = (): string => {
    let out = '', bits = '', c = 1, d = 1;
    for (const [, a, b] of flanken) {
      if (c && a && d && !b) { out += 'S '; bits = ''; }
      else if (c && a && !d && b) { out += 'P '; bits = ''; }
      else if (!c && a) { bits += b; if (bits.length === 9) { out += parseInt(bits.slice(0, 8), 2).toString(16).padStart(2, '0') + (bits[8] === '0' ? '+ ' : '- '); bits = ''; } }
      c = a; d = b;
    }
    return out.trim();
  };
  return { bus, gpio, i2c, vor, isr, warte, lesen, flanken, pins, now: () => t, irqs: () => irqs };
}
const baustein = (address: number, rest: Partial<Parameters<ReturnType<typeof rig>['i2c']['attachDevice']>[0]> = {}) => {
  const got: number[] = []; let k = 0;
  return { got, dev: { address, write: (b: number) => { got.push(b); return true; }, read: () => 0x11 * ++k, ...rest } };
};

test('START während eines Telegramms wartet: nach STOP mit tBUF (AUTOEND) oder als wiederholtes START (seit 0.27.0, vorher ging es verloren)', () => {
  for (const autoend of [AUTOEND, 0]) {
    const r = pinRig(), b = baustein(0x20);
    r.i2c.attachDevice(b.dev);
    r.bus.write32(I2C + 4, an(0x20) | nb(1) | autoend | START);
    assert.equal(r.bus.read32(I2C + 4) & START, START, 'START bleibt gesetzt, bis die Adresse gesendet ist');
    r.warte(TXIS, 'TXIS 1');
    assert.equal(r.bus.read32(I2C + 4) & START, 0, 'START von der Hardware gelöscht');
    r.bus.write32(I2C + 0x28, 0xa1);
    r.vor(7);
    r.bus.write32(I2C + 4, an(0x20) | nb(1) | autoend | START);   // das erste Byte läuft noch
    r.bus.write32(I2C + 4, an(0x20) | nb(1) | autoend);           // 0 schreiben löscht START nicht
    r.warte(TXIS, 'TXIS 2');
    r.bus.write32(I2C + 0x28, 0xa2);
    if (!autoend) { r.warte(TC, 'TC'); r.bus.write32(I2C + 4, STOP); }
    assert.ok(r.vor(20_000, () => (r.isr() & BUSY) === 0), 'Ende');
    assert.deepEqual(b.got, [0xa1, 0xa2]);
    assert.equal(r.lesen(), autoend ? 'S 40+ a1+ P S 40+ a2+ P' : 'S 40+ a1+ S 40+ a2+ P');
    const hoch = r.flanken.filter(([, x, y], i) => i > 0 && x === 1 && y === 1 && r.flanken[i - 1][1] === 1 && r.flanken[i - 1][2] === 0);
    if (autoend) { const i = r.flanken.indexOf(hoch[0]); assert.equal(r.flanken[i + 1][0] - r.flanken[i][0], 10, 'tBUF = SCLL + 1'); }
  }
});

test('STOP jederzeit: nach dem laufenden Byte, beim Warten auf TXDR oder TC sofort, im Leerlauf ohne Wirkung (seit 0.27.0)', () => {
  // direkt nach TXDR, wie in vielen Beispielen im Netz
  let r = pinRig(), b = baustein(0x20);
  r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | nb(1) | START);
  r.warte(TXIS, 'TXIS');
  r.bus.write32(I2C + 0x28, 0x5a);
  r.bus.write32(I2C + 4, r.bus.read32(I2C + 4) | STOP);
  r.warte(STOPF, 'STOPF');
  assert.equal(r.lesen(), 'S 40+ 5a+ P');
  assert.equal(r.bus.read32(I2C + 4) & STOP, 0, 'STOP von der Hardware gelöscht');
  // vor dem Ende von NBYTES, während auf TXDR gewartet wird
  r = pinRig(); b = baustein(0x20); r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | nb(5) | START);
  r.warte(TXIS, 'TXIS'); r.bus.write32(I2C + 0x28, 1); r.vor(1); r.warte(TXIS, 'TXIS 2');
  r.bus.write32(I2C + 4, r.bus.read32(I2C + 4) | STOP);
  assert.equal(r.isr() & TXIS, 0);
  r.warte(STOPF, 'STOPF'); assert.equal(r.lesen(), 'S 40+ 01+ P');
  // bei TC
  r = pinRig(); b = baustein(0x20); r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | nb(0) | START);
  r.warte(TC, 'TC'); r.vor(500); assert.equal(r.lesen(), 'S 40+', 'wartet auf die Software');
  r.bus.write32(I2C + 0x1c, 0xffff_ffff); assert.equal(r.isr() & TC, TC, 'ICR löscht TC nicht');
  r.bus.write32(I2C + 4, STOP); assert.equal(r.isr() & TC, 0, 'STOP löscht TC');
  r.warte(STOPF, 'STOPF'); assert.equal(r.lesen(), 'S 40+ P');
  // im Leerlauf: das nächste Telegramm bleibt ganz
  r = pinRig(); b = baustein(0x20); r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, STOP); r.vor(200); assert.equal(r.isr() & STOPF, 0);
  r.bus.write32(I2C + 4, an(0x20) | nb(1) | AUTOEND | START); r.warte(TXIS, 'TXIS'); r.bus.write32(I2C + 0x28, 9);
  r.warte(STOPF, 'STOPF'); assert.equal(r.lesen(), 'S 40+ 09+ P');
  // beim Lesen: das laufende Byte bekommt NACK, dann STOP
  r = pinRig(); b = baustein(0x20); r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | RD | nb(9) | START); r.warte(RXNE, 'RXNE'); r.bus.read32(I2C + 0x24); r.vor(40);
  r.bus.write32(I2C + 4, r.bus.read32(I2C + 4) | STOP); r.warte(STOPF, 'STOPF');
  assert.equal(r.lesen(), 'S 41+ 11+ 22- P');
});

test('Lesen: RXNE nach dem 8. SCL-Puls, der Takt läuft ohne Lücke weiter; ungelesenes RXDR hält SCL LOW, das letzte Byte nicht das STOP', () => {
  const r = pinRig(), b = baustein(0x20);
  r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | RD | nb(3) | AUTOEND | START);
  const T = 17, t0 = r.now();
  r.warte(RXNE, 'RXNE');
  // START sofort + tHD:STA (7) + 9 Bits Adresse + 8 Bits Daten
  assert.equal(r.now() - t0, 7 + 9 * T + 8 * T, 'RXNE nach dem 8. Puls');
  assert.equal(r.bus.read32(I2C + 0x24), 0x11);
  // das zweite Byte nicht lesen: nach dem 8. Puls des dritten bleibt SCL LOW
  r.vor(2000);
  assert.equal(r.gpio.pinLevel('B', 8), false, 'SCL LOW');
  assert.equal(r.isr() & (RXNE | STOPF), RXNE);
  assert.equal(r.bus.read32(I2C + 0x24), 0x22);
  assert.equal(r.isr() & RXNE, RXNE, 'das dritte Byte steht schon bereit');
  // letztes Byte ungelesen: STOP kommt trotzdem
  r.warte(STOPF, 'STOPF');
  assert.equal(r.bus.read32(I2C + 0x24), 0x33);
  assert.equal(r.lesen(), 'S 41+ 11+ 22+ 33- P');
  // rechtzeitig gelesen: SCL-Perioden ohne Lücke
  const q = pinRig(), c = baustein(0x20); q.i2c.attachDevice(c.dev);
  q.bus.write32(I2C + 4, an(0x20) | RD | nb(4) | AUTOEND | START);
  for (let k = 1; k <= 4; k++) { q.warte(RXNE, 'RXNE ' + k); assert.equal(q.bus.read32(I2C + 0x24), 0x11 * k); }
  q.warte(STOPF, 'STOPF');
  const hoch = q.flanken.filter(([, x], i) => x === 1 && i > 0 && q.flanken[i - 1][1] === 0).map(([t]) => t).slice(0, 45);
  hoch.slice(1).forEach((t, i) => assert.equal(t - hoch[i], T, 'SCL-Puls ' + (i + 1)));
});

test('Zeiten nach RM0490: tHD:STA und tSU:STO aus SCLH, tSU:STA aus SCLL, Datenwechsel nur bei SCL LOW', () => {
  for (const [L, H] of [[9, 6], [19, 15], [3, 30]]) {
    const r = pinRig(L, H), b = baustein(0x20); r.i2c.attachDevice(b.dev);
    r.bus.write32(I2C + 4, an(0x20) | nb(0) | START); r.warte(TC, 'TC');
    r.bus.write32(I2C + 4, an(0x20) | nb(0) | AUTOEND | START); r.warte(STOPF, 'STOPF');
    const f = r.flanken, z = (i: number): number => f[i][0];
    assert.equal(z(1) - z(0), H + 1, 'tHD:STA');
    const sr = f.findIndex(([, x, y], i) => i > 1 && x === 1 && y === 0 && f[i - 1][1] === 1 && f[i - 1][2] === 1);
    assert.equal(z(sr) - z(sr - 1), L + 1, 'tSU:STA'); assert.equal(z(sr + 1) - z(sr), H + 1, 'tHD:STA beim wiederholten START');
    assert.equal(z(f.length - 1) - z(f.length - 2), H + 1, 'tSU:STO');
  }
});

test('Baustein mit Pins antwortet nur, wenn SCL und SDA dort auch eingestellt sind (seit 0.27.0, vorher immer)', () => {
  const fall = (moder: number, afrh: number, scl = 'PB8', sda = 'PB9'): boolean => {
    const r = pinRig(), b = baustein(0x20, { pins: { scl: ['PC1', scl], sda: [sda] } });
    r.i2c.attachDevice(b.dev); r.pins(moder, afrh);
    r.bus.write32(I2C + 4, an(0x20) | nb(1) | AUTOEND | START);
    r.vor(20_000, () => (r.isr() & (TXIS | STOPF)) !== 0);
    assert.equal((r.isr() & TXIS) !== 0, r.i2c.transfers()[0].addrAck);
    assert.equal((r.isr() & NACKF) !== 0, !r.i2c.transfers()[0].addrAck);
    return r.i2c.transfers()[0].addrAck;
  };
  assert.equal(fall(0xfffa_ffff, 0x66), true, 'richtig');
  assert.equal(fall(0xffff_ffff, 0x66), false, 'Pins noch im Analogmodus');
  assert.equal(fall(0xfffa_ffff, 0x60), false, 'falsche Alternativfunktion an SCL');
  assert.equal(fall(0xfffa_ffff, 0x16), false, 'falsche Alternativfunktion an SDA');
  assert.equal(fall(0xfffe_ffff, 0x66), false, 'nur SCL eingestellt');
  assert.equal(fall(0xfffa_ffff, 0x66, 'PB9', 'PB8'), false, 'SCL und SDA vertauscht');
  assert.equal(fall(0xfffa_ffff, 0x66, 'PB6', 'PB7'), false, 'Baustein an anderen Pins');
});

test('RELOAD: 300 Bytes in zwei Teilen; ICR löscht TCR nicht; Interrupt je Freigabebit; PE = 0 bricht ab', () => {
  const r = pinRig(), b = baustein(0x20); r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | nb(255) | RELOAD | START);
  for (let k = 0; k < 300; k++) {
    r.warte(TXIS | TCR, 'weiter ' + k);
    if (r.isr() & TCR) {
      assert.equal(k, 255);
      r.bus.write32(I2C + 0x1c, 0xffff_ffff); assert.equal(r.isr() & TCR, TCR);
      r.bus.write32(I2C + 4, an(0x20) | nb(45) | AUTOEND); assert.equal(r.isr() & TCR, 0);
      r.warte(TXIS, 'nach TCR');
    }
    r.bus.write32(I2C + 0x28, k & 0xff);
  }
  r.warte(STOPF, 'STOPF');
  assert.deepEqual(b.got, Array.from({ length: 300 }, (_, k) => k & 0xff));
  // je Bedingung nur mit ihrem Freigabebit
  const fall = (cr1: number, tun: (q: ReturnType<typeof pinRig>) => void): boolean => { const q = pinRig(); q.i2c.attachDevice(baustein(0x20).dev); q.bus.write32(I2C, 1 | cr1); tun(q); return q.i2c.irqLine && q.irqs() > 0; };
  const senden = (adr: number, n: number, f = 0) => (q: ReturnType<typeof pinRig>): void => { q.bus.write32(I2C + 4, an(adr) | nb(n) | f | START); q.vor(3000); };
  for (const [name, bit, tun] of [['TXIS', 1, senden(0x20, 1)], ['RXNE', 2, senden(0x20, 1, RD)], ['NACKF', 4, senden(0x21, 1)], ['STOPF', 5, senden(0x20, 0, AUTOEND)], ['TC', 6, senden(0x20, 0)], ['TCR', 6, senden(0x20, 0, RELOAD)]] as const) {
    assert.equal(fall(1 << bit, tun), true, name + ' mit Freigabe');
    assert.equal(fall(0x7e & ~(1 << bit) & ~(name === 'NACKF' ? 0x20 : 0) & ~(name === 'RXNE' ? 0x40 : 0), tun), false, name + ' ohne Freigabe');
  }
  // Abbruch mitten im Byte: Leitungen frei, Flags zurück, danach geht es wieder
  const q = pinRig(), c = baustein(0x20); q.i2c.attachDevice(c.dev);
  q.bus.write32(I2C + 4, an(0x20) | nb(1) | AUTOEND | START); q.vor(60);
  q.bus.write32(I2C, 0); q.vor(1);
  assert.equal(q.isr(), 1); assert.equal(q.bus.read32(I2C + 4) & (START | STOP), 0);
  assert.ok(q.gpio.pinLevel('B', 8) && q.gpio.pinLevel('B', 9), 'Leitungen frei');
  q.bus.write32(I2C, 1); q.vor(500); assert.equal(q.isr(), 1, 'kein Telegramm ohne neues START');
  q.bus.write32(I2C + 4, an(0x20) | nb(1) | AUTOEND | START); q.warte(TXIS, 'TXIS'); q.bus.write32(I2C + 0x28, 0x77); q.warte(STOPF, 'STOPF');
  assert.deepEqual(c.got, [0x77]);
});

test('Gemeldetes nächstes Ereignis kommt nie nach einer Flanke oder einem neuen Status', () => {
  const r = pinRig(), b = baustein(0x20); r.i2c.attachDevice(b.dev);
  r.bus.write32(I2C + 4, an(0x20) | nb(2) | START);
  let phase = 0;
  for (let k = 0; k < 6000 && phase < 5; k++) {
    r.vor(0);
    const d = r.i2c.ticksToNextEvent(), s = r.isr(), n = r.flanken.length;
    r.vor(1);
    if (d > 1) { assert.equal(r.flanken.length, n, 'Flanke im Takt ' + r.now() + ', gemeldet in ' + d); assert.equal(r.isr(), s, 'Status im Takt ' + r.now() + ', gemeldet in ' + d); }
    const f = r.isr();
    if (f & TXIS) r.bus.write32(I2C + 0x28, k & 0xff);
    if ((f & TC) && phase === 0) { phase = 1; r.bus.write32(I2C + 4, an(0x20) | RD | nb(2) | AUTOEND | START); }
    if (f & RXNE) r.bus.read32(I2C + 0x24);
    if ((f & STOPF) && phase === 1) { phase = 5; }
  }
  assert.equal(phase, 5);
});

test('TXDR vor dem START beschrieben (so macht es Wire): Byte geht ohne TXIS hinaus; TXE = 1 schreiben verwirft es; DIR und Zähler der Telegramme', () => {
  const r = pinRig(), b = baustein(0x20); r.i2c.attachDevice(b.dev);
  assert.equal(r.isr(), 1, 'nach dem Einschalten nur TXE');
  r.bus.write32(I2C + 0x28, 0x5c); assert.equal(r.isr() & 1, 0, 'TXDR voll');
  r.bus.write32(I2C + 4, an(0x20) | nb(1) | AUTOEND | START);
  assert.equal(r.vor(20_000, () => (r.isr() & TXIS) !== 0 || (r.isr() & STOPF) !== 0), true); assert.equal(r.isr() & TXIS, 0, 'kein TXIS nötig');
  assert.deepEqual(b.got, [0x5c]); assert.equal(r.isr(), 1 | STOPF); assert.equal(r.i2c.transfersTotal, 1);
  // vorgeladen, dann verworfen: TXIS wird wieder verlangt
  r.bus.write32(I2C + 0x1c, STOPF); r.bus.write32(I2C + 0x28, 0x11); r.bus.write32(I2C + 0x18, 1); assert.equal(r.isr(), 1);
  r.bus.write32(I2C + 4, an(0x20) | nb(1) | AUTOEND | START); r.warte(TXIS, 'TXIS'); r.bus.write32(I2C + 0x28, 0x22); r.warte(STOPF, 'STOPF');
  assert.deepEqual(b.got, [0x5c, 0x22]);
  r.bus.write32(I2C + 0x1c, STOPF); r.bus.write32(I2C + 4, an(0x20) | RD | nb(1) | AUTOEND | START); r.vor(5); assert.equal((r.isr() >>> 16) & 1, 1, 'DIR beim Lesen');
  r.warte(RXNE, 'RXNE'); r.bus.read32(I2C + 0x24); r.warte(STOPF, 'STOPF'); assert.equal(r.i2c.transfersTotal, 3);
  r.bus.write8(I2C + 0x1c, STOPF); assert.equal(r.isr() & STOPF, 0, 'Bytezugriff auf ICR');
  // höchstens 16 Telegramme bleiben im Protokoll, gezählt werden alle
  for (let k = 0; k < 20; k++) { r.bus.write32(I2C + 4, an(0x20) | nb(0) | AUTOEND | START); r.warte(STOPF, 'STOPF ' + k); r.bus.write32(I2C + 0x1c, STOPF); }
  assert.equal(r.i2c.transfers().length, 16); assert.equal(r.i2c.transfersTotal, 23);
  // abgemeldeter Baustein antwortet nicht mehr
  r.i2c.detachDevice(b.dev); r.i2c.detachDevice(b.dev); r.bus.write32(I2C + 4, an(0x20) | nb(0) | AUTOEND | START); r.warte(NACKF, 'NACKF');
  r.i2c.reset(); assert.equal(r.i2c.transfersTotal, 0); assert.equal(r.bus.read32(I2C), 0);
});
