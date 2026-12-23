// USART mit echter Dauer (seit 0.28.0): Senden und Empfangen gegen ein Vergleichsmodell, das Takt für Takt zählt; Rahmendauer
// für alle Formate; Zeichen von außen (`feed`); Ereignisse. Quelle: RM0490 Rev 6, Kapitel 26 (Bild 255, 26.5.5 bis 26.5.7, 26.8.9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStm32c031Bus, attachStm32c031Gpio, attachStm32c031Usart, attachUsartPins, STM32C031_USART1, STM32C031_USART2, type UsartConfig,
} from '../src/index.ts';

type Rnd = (n: number) => number;
const rng = (seed: number): Rnd => { let s = (seed * 2654435761) >>> 0 || 1; return (n) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; }; };
const RCC = 0x4002_1000, CR1 = 0, CR2 = 4, CR3 = 8, BRR = 0xc, RQR = 0x18, ISR = 0x1c, ICR = 0x20, RDR = 0x24, TDR = 0x28, PRESC = 0x2c;
const UE = 1, RE = 4, TE = 8, FIFOEN = 1 << 29;

function platine(cfg: UsartConfig) {
  let t = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  bus.write32(RCC + cfg.rccOffset, 1 << cfg.rccBit);
  const u = attachStm32c031Usart(bus, gpio, cfg, { now: () => t });
  return {
    u, bus, w: (off: number, v: number) => bus.write32(cfg.base + off, v), r: (off: number) => bus.read32(cfg.base + off) >>> 0,
    vor: (n: number) => { t += n; u.tick(); }, get t() { return t; },
  };
}

/** Vergleichsmodell: kennt nur Restzähler, die jeden Takt um eins sinken. */
class Vergleich {
  platz = 1; rahmen = 0; txft = 1; fifo = false; ovrdis = false; an = false;
  schieber: { rest: number; byte: number } | null = null;
  warte: number[] = []; rdr: number[] = []; draht: number[] = []; drahtRest = 0;
  tc = true; ore = false; gesendet: Array<[number, number]> = []; t = 0;
  lade(byte: number): void { this.schieber = { rest: this.rahmen, byte }; this.gesendet.push([this.t, byte]); }
  takt(): void {
    this.t++;
    if (this.schieber && --this.schieber.rest === 0) { this.schieber = null; if (this.warte.length) this.lade(this.warte.shift()!); else this.tc = true; }
    if (this.draht.length && --this.drahtRest === 0) { this.da(this.draht.shift()!); this.drahtRest = this.rahmen; }
  }
  da(byte: number): void {
    if (this.rdr.length < (this.fifo ? 9 : 1)) this.rdr.push(byte); else if (this.ovrdis) this.rdr[this.rdr.length - 1] = byte; else this.ore = true;
  }
  tdr(byte: number): void {
    this.tc = false;
    if (!this.schieber) this.lade(byte); else if (this.warte.length < this.platz) this.warte.push(byte); else if (!this.fifo) this.warte[0] = byte;
  }
  isr(): number {
    if (!this.an) return 0xc0 | (this.fifo ? 0x0880_0000 : 0);
    let v = 1 << 21 | 1 << 22;
    if (this.warte.length < this.platz) v |= 128;
    if (this.tc) v |= 64;
    if (this.rdr.length) v |= 32;
    if (this.ore) v |= 8;
    if (this.fifo && !this.warte.length) v |= 1 << 23;
    if (this.fifo && 8 - this.warte.length >= this.txft) v |= 1 << 27;
    return v >>> 0;
  }
}

test('USART: Zufallsfolgen gegen das Vergleichsmodell – ISR in jedem Schritt, jedes Zeichen mit Takt, nichts ändert sich vor dem gemeldeten Ereignis', () => {
  let zeichen = 0, ueberlaeufe = 0, schritte = 0;
  for (let fall = 0; fall < 240; fall++) {
    const z = rng(fall + 1), cfg = fall & 1 ? STM32C031_USART1 : STM32C031_USART2, p = platine(cfg), v = new Vergleich();
    const einrichten = (): void => {
      const daten = [7, 8, 9][z(3)], stopp = [1, 0.5, 2, 1.5][z(4)], stoppBits = [1, 0.5, 2, 1.5].indexOf(stopp), over8 = z(3) === 0, vt = z(3) ? 0 : z(5);
      const div = 16 + z(40), schwelle = z(6);
      p.w(CR1, 0); v.schieber = null; v.warte = []; v.rdr = []; v.draht = []; v.tc = true; v.ore = false;
      v.fifo = cfg.full && z(2) === 0; v.platz = v.fifo ? 8 : 1; v.txft = [1, 2, 4, 6, 7, 8][schwelle]; v.ovrdis = z(5) === 0;
      p.w(BRR, over8 ? (div & 0xfff0) | ((div & 15) >> 1) : div); p.w(PRESC, vt); p.w(CR2, stoppBits << 12); p.w(CR3, ((schwelle << 29) | (v.ovrdis ? 1 << 12 : 0)) >>> 0);
      const bit = (over8 ? (div & ~1) / 2 : div) * (cfg.full ? [1, 2, 4, 6, 8][vt] : 1);
      v.rahmen = Math.round((1 + daten + stopp) * bit);
      const cr1 = (daten === 9 ? 1 << 12 : daten === 7 ? 1 << 28 : 0) | (over8 ? 1 << 15 : 0) | (v.fifo ? FIFOEN : 0);
      v.an = false; p.w(CR1, cr1); assert.equal(p.r(ISR), v.isr(), 'UE = 0'); v.an = true; p.w(CR1, cr1 | UE | RE | TE);
    };
    einrichten();
    for (let k = 0; k < 160; k++) {
      const a = z(12);
      if (a < 5) { const b = z(256); p.w(TDR, b); v.tdr(b); }
      else if (a === 5) { const n = 1 + z(6), bs = Array.from({ length: n }, () => z(256)); if (!v.draht.length) v.drahtRest = v.rahmen; p.u.feed(bs); v.draht.push(...bs); }
      else if (a === 6) { const b = z(256); p.u.receive(b); v.da(b); }
      else if (a === 7) { const b = p.r(RDR); assert.equal(b, v.rdr.length ? v.rdr.shift() : 0, 'RDR'); }
      else if (a === 8) { const m = z(4); p.w(ICR, (m & 1 ? 64 : 0) | (m & 2 ? 8 : 0)); if (m & 1) v.tc = false; if (m & 2) v.ore = false; }
      else if (a === 9 && z(4) === 0) { const m = z(4); p.w(RQR, m << 3); if (m & 1) v.rdr = []; if (m & 2 && v.fifo) v.warte = []; }
      else if (a === 10 && z(12) === 0) einrichten();
      assert.equal(p.r(ISR), v.isr(), `Fall ${fall}, Schritt ${k}, Aktion ${a}`);
      // Zeit: bis zum gemeldeten Ereignis darf sich nichts ändern, dort endet genau ein Rahmen
      const n = z(3) ? z(2 * v.rahmen) : z(6);
      let rest = n;
      while (rest > 0) {
        const bis = p.u.ticksToNextEvent(), d = Math.min(rest, bis), vorher = v.isr();
        for (let i = 1; i <= d; i++) { v.takt(); if (i < bis) assert.equal(v.isr(), vorher, 'Änderung ohne Ereignis'); }
        p.vor(d); rest -= d; schritte++;
        assert.equal(p.r(ISR), v.isr(), `Fall ${fall}, Schritt ${k}, nach ${n - rest} von ${n} Takten`);
      }
    }
    assert.deepEqual(p.u.bytesSince(0).map((x) => [x.cycle, x.byte]), v.gesendet);
    zeichen += v.gesendet.length; if (v.ore) ueberlaeufe++;
  }
  assert.ok(zeichen > 8000 && ueberlaeufe > 20 && schritte > 30_000, `${zeichen} Zeichen, ${ueberlaeufe} Überläufe, ${schritte} Schritte`);
});

test('USART: übliche Baudraten bei 48 MHz – so viele Zeichen je Sekunde wie auf der Platine', () => {
  for (const [baud, brr, zeichen] of [[1200, 40_000, 120], [9600, 5000, 960], [19_200, 2500, 1920], [57_600, 833, 5762], [115_200, 417, 11_511]] as const) {
    const p = platine(STM32C031_USART2);
    p.w(BRR, brr); p.w(CR1, UE | TE);
    assert.ok(Math.abs(p.u.baudRate(48e6) - baud) < 0.002 * baud);
    while (p.t < 48e6) { while (p.r(ISR) & 128) p.w(TDR, 0x55); p.vor(Math.min(p.u.ticksToNextEvent(), 48e6 - p.t)); }
    const n = p.u.bytesSince(0).filter((x) => x.cycle < 48e6).length;
    assert.ok(Math.abs(n - zeichen) <= 1, `${baud} Baud: ${n} statt ${zeichen}`);
  }
});

test('USART: Zeichen von außen kommen nacheinander an; ist der Empfänger aus, gehen sie verloren', () => {
  const p = platine(STM32C031_USART2);
  p.u.feed([1, 2, 3]); p.vor(1e6); assert.equal(p.u.due, Infinity, 'vor Serial.begin()');
  p.w(BRR, 5000); p.w(CR1, UE | RE | TE);
  const an: Array<[number, number]> = [];
  const t0 = p.t;
  p.u.feed([...'Hallo'].map((c) => c.charCodeAt(0)));
  while (p.u.due < Infinity) { p.vor(p.u.ticksToNextEvent()); if (p.r(ISR) & 32) an.push([p.t - t0, p.r(RDR)]); }
  assert.deepEqual(an.map(([t]) => t), [50_000, 100_000, 150_000, 200_000, 250_000], '9600 Baud: alle 1,04 ms ein Zeichen');
  assert.equal(String.fromCharCode(...an.map(([, b]) => b)), 'Hallo');
  p.u.feed([0x41, 0x42]); p.vor(20_000); p.u.feed([0x43]);   // Nachschub hängt sich hinten an
  const rest: number[] = []; for (let i = 0; i < 30; i++) { p.vor(5_001); if (p.r(ISR) & 32) rest.push(p.r(RDR)); }
  assert.deepEqual(rest, [0x41, 0x42, 0x43]);
  p.u.feed([0x44, 0x45, 0x46]); p.vor(60_000); assert.equal(p.r(RDR), 0x44);
  p.w(CR1, 0); p.vor(100_000); p.w(CR1, UE | RE); p.vor(100_000);   // Serial.end() mitten in der Übertragung
  assert.equal(p.r(ISR) & (32 | 8), 0);
});

test('USART: ohne Baudrate (BRR = 0) wird nie etwas gesendet, TXE und TC bleiben aus', () => {
  const p = platine(STM32C031_USART2);
  p.w(CR1, UE | TE | RE);
  p.w(TDR, 0x41); assert.equal(p.r(ISR) & 0xc0, 0x80, 'im Schieberegister, TDR frei');
  p.w(TDR, 0x42); assert.equal(p.r(ISR) & 0xc0, 0);
  p.vor(100e6); assert.equal(p.r(ISR) & 0xc0, 0);
  assert.deepEqual(p.u.bytesSince(0), []); assert.equal(p.u.due, Infinity); assert.equal(p.u.baudRate(48e6), 0);
  p.w(CR1, 0); p.w(BRR, 417); p.w(CR1, UE | TE); p.w(TDR, 0x43); p.vor(4170);
  assert.deepEqual(p.u.bytesSince(0).map((x) => x.byte), [0x43], 'nach UE = 0 und BRR geht es');
});

test('USART1: Bitzeit am Pin mit OVER8 und PRESC wie im Registermodell; Zeichen folgen lückenlos', () => {
  for (const [brr, cr1, presc, bit] of [[104, 0, 0, 104], [0x64, 1 << 15, 0, 52], [100, 0, 2, 400], [0x101, 1 << 15, 1, 258]]) {
    let t = 0; const flanken: Array<[number, boolean]> = [];
    const bus = createStm32c031Bus(); let pins: ReturnType<typeof attachUsartPins> | null = null;
    const gpio = attachStm32c031Gpio(bus, { now: () => t });
    bus.write32(RCC + 0x34, 2); bus.write32(RCC + 0x40, 1 << 14); bus.write32(0x5000_0400, (bus.read32(0x5000_0400) & ~(3 << 12)) | (2 << 12));   // PB6 AF0
    const U = STM32C031_USART1.base, u = attachStm32c031Usart(bus, gpio, STM32C031_USART1, { now: () => t, onTx: (b, c) => pins?.txByte(b, c) });
    pins = attachUsartPins(gpio, u, { now: () => t });
    bus.write32(U + BRR, brr); bus.write32(U + PRESC, presc); bus.write32(U + CR1, cr1 | UE | TE | FIFOEN);
    assert.equal(u.bitCycles, bit);
    const ab = gpio.lastEventSeq; for (const b of [0x55, 0x55, 0x55]) bus.write32(U + TDR, b);   // Start- und Datenbits wechseln in jedem Bit
    while (t < 40 * bit) { t += Math.max(1, Math.min(u.ticksToNextEvent(), pins.ticksToNextEvent(), 40 * bit - t)); u.tick(); pins.tick(); }
    for (const e of gpio.eventsSince(ab)) flanken.push([e.cycle, e.level]);
    assert.deepEqual(flanken, Array.from({ length: 30 }, (_, i) => [i * bit, i % 2 === 1]), `BRR ${brr}, PRESC ${presc}`);
  }
});
