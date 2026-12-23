// SPI, UART und I2C mit unabhängigen Gegenstellen (seit 0.27.0): Ein nachgebauter Baustein sieht nur die Pegel an den Pins und
// entziffert sie selbst; dazu Statusbits gegen eine einfache FIFO-Buchführung. Quellen: RM0490 Rev 6 Kapitel 25–27, I2C-Bus-Spezifikation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStm32c031Bus, attachStm32c031Gpio, attachStm32c031Spi, attachStm32c031I2c, attachStm32c031Usart, attachUsartPins, STM32C031_USART1,
  type Stm32C031GpioModel,
} from '../src/index.ts';

type Rnd = (n: number) => number;
const rng = (seed: number): Rnd => { let s = (seed * 2654435761) >>> 0 || 1; return (n) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; }; };
const RCC = 0x4002_1000, GPIOA = 0x5000_0000, GPIOB = 0x5000_0400, SPI = 0x4001_3000, I2C = 0x4000_5400, U1 = 0x4001_3800;

// ------------------------------------------------------------------ SPI

/** SPI-Baustein: Schieberegister an SCK (PA5), MOSI (PA7), MISO (PA6); kennt nur die Pegel */
class SpiBaustein {
  empfangen: number[] = [];
  private bit = 0; private wort = 0; private seq: number;
  private readonly gpio: Stm32C031GpioModel; private readonly o: { cpol: number; cpha: number; lsb: number; bits: number }; private readonly senden: number[];
  constructor(gpio: Stm32C031GpioModel, o: { cpol: number; cpha: number; lsb: number; bits: number }, senden: number[]) {
    this.gpio = gpio; this.o = o; this.senden = senden;
    this.seq = gpio.lastEventSeq;
    if (!o.cpha) this.lege(0, 0);
  }
  private lege(wort: number, bit: number): void {
    const w = this.senden[wort] ?? 0, { bits, lsb } = this.o;
    this.gpio.setExternalLevel('A', 6, ((w >> (lsb ? bit : bits - 1 - bit)) & 1) === 1);
  }
  /** verarbeitet alle Flanken bis jetzt */
  sieh(): void {
    const { cpol, cpha, lsb, bits } = this.o;
    for (const e of this.gpio.eventsSince(this.seq)) {
      if (e.port === 'A' && e.pin === 7) this.mosi = e.level;
      if (e.port !== 'A' || e.pin !== 5) continue;
      const erste = e.level !== !!cpol;                         // Flanke weg vom Ruhepegel
      if (erste === !cpha) {                                    // Abtastflanke
        if (this.mosi) this.wort |= 1 << (lsb ? this.bit : bits - 1 - this.bit);
        if (++this.bit === bits) { this.empfangen.push(this.wort); this.wort = 0; this.bit = 0; }
      } else if (cpha) this.lege(this.empfangen.length, this.bit);   // Wechselflanke am Bitanfang
      else this.lege(this.empfangen.length, this.bit);               // nach der Abtastung: nächstes Bit
    }
    this.seq = this.gpio.lastEventSeq;
  }
  mosi = false;
}

function spiRig(cr1: number, cr2: number) {
  let t = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => t });
  bus.write32(RCC + 0x34, 1); bus.write32(RCC + 0x40, 1 << 12);
  const irq: number[] = [];
  let dev: SpiBaustein | null = null;
  const spi = attachStm32c031Spi(bus, gpio, { now: () => t, raise: (n) => irq.push(n), rcc: (o) => bus.read32(RCC + o), settle: () => dev?.sieh() });
  bus.write32(GPIOA, (bus.read32(GPIOA) & ~(0x3f << 10)) | (0x2a << 10));
  bus.write32(SPI + 4, cr2); bus.write32(SPI, cr1);
  return { bus, gpio, spi, irq, set dev(d: SpiBaustein) { dev = d; }, sieh: () => dev?.sieh(), get t() { return t; }, vor: (n: number) => { t += n; spi.tick(); dev?.sieh(); } };
}

test('SPI: beide Richtungen in allen Modi, 4 bis 16 Bit, jede Taktrate, MSB und LSB zuerst; Statusbits in jedem Schritt', () => {
  for (let fall = 0; fall < 700; fall++) {
    const z = rng(fall + 1);
    const o = { cpha: z(2), cpol: z(2), lsb: z(2), bits: 4 + z(13) }, br = z(8), P = 2 ** (br + 1), frxth = o.bits <= 8 ? z(2) : 0;
    const m = spiRig(0x344 | o.cpha | (o.cpol << 1) | (br << 3) | (o.lsb << 7), ((o.bits - 1) << 8) | (frxth << 12));
    const n = 1 + z(7), maske = (1 << o.bits) - 1, breit = o.bits > 8 ? 2 : 1;
    const hin = Array.from({ length: n }, () => z(65536) & maske), her = Array.from({ length: n }, () => z(65536) & maske);
    const b = new SpiBaustein(m.gpio, o, her);
    m.dev = b;
    const gelesen: number[] = [];
    let geschrieben = 0;
    const start: number[] = [];                                    // Beginn je Rahmen: sofort oder nach dem vorigen
    const ende = (k: number): number => start[k] + o.bits * P;
    const wo = (): string => `Fall ${fall}: ${JSON.stringify(o)} ÷${P} FRXTH ${frxth}, Takt ${m.t}`;
    for (let runde = 0; gelesen.length < n; runde++) {
      assert.ok(runde < 200_000, wo());
      const fertig = start.filter((_, k) => ende(k) <= m.t).length, wartend = start.filter((s) => s > m.t).length * breit, da = (fertig - gelesen.length) * breit;
      const sr = m.bus.read32(SPI + 8);
      const soll = { rxne: da >= (frxth ? 1 : 2) ? 1 : 0, txe: wartend <= 2 ? 1 : 0, bsy: fertig < geschrieben ? 1 : 0, frlvl: Math.min(3, da), ftlvl: Math.min(3, wartend), ovr: 0 };
      assert.deepEqual({ rxne: sr & 1, txe: (sr >> 1) & 1, bsy: (sr >> 7) & 1, frlvl: (sr >> 9) & 3, ftlvl: (sr >> 11) & 3, ovr: (sr >> 6) & 1 }, soll, wo());
      // höchstens 4 Bytes unterwegs, sonst liefe der Empfang über
      const frei = 4 / breit - (geschrieben - gelesen.length);
      if (geschrieben < n && frei > 0 && wartend + breit <= 4 && z(3) === 0) {
        const zwei = breit === 1 && frei > 1 && wartend === 0 && geschrieben + 1 < n && z(2) === 0;
        const neu = (): void => { start.push(Math.max(m.t, start.length ? ende(start.length - 1) : 0)); geschrieben++; };
        if (zwei) { m.bus.write16(SPI + 12, hin[geschrieben] | (hin[geschrieben + 1] << 8)); neu(); neu(); }
        else { if (breit === 2) m.bus.write16(SPI + 12, hin[geschrieben]); else m.bus.write8(SPI + 12, hin[geschrieben]); neu(); }
        continue;
      }
      if (da > 0 && z(2) === 0) {
        if (breit === 1 && da >= 2 && z(2) === 0) { const w = m.bus.read16(SPI + 12); gelesen.push(w & 0xff, w >> 8); }
        else gelesen.push(breit === 2 ? m.bus.read16(SPI + 12) : m.bus.read8(SPI + 12));
        continue;
      }
      m.vor(1 + z(z(3) ? 3 : 2 * P));
    }
    assert.deepEqual(b.empfangen, hin, 'MOSI, ' + wo());
    assert.deepEqual(gelesen, her, 'MISO, ' + wo());
    assert.deepEqual(m.spi.frames().map((f) => [f.mosi, f.miso, f.bits]), hin.map((x, i) => [x, her[i], o.bits]), 'Protokoll');
    assert.equal(m.gpio.pinLevel('A', 5), o.cpol === 1, 'SCK in Ruhe = CPOL');
  }
});

test('SPI: Überlauf setzt OVR und behält die alten Daten; Lesen von DR und danach SR löscht OVR; ERRIE löst den Interrupt aus', () => {
  const m = spiRig(0x344, 0x1720);                                  // 8 Bit, FRXTH, ERRIE
  for (let k = 1; k <= 6; k++) { m.bus.write8(SPI + 12, k); m.vor(16); }
  let sr = m.bus.read32(SPI + 8);
  assert.equal((sr >> 6) & 1, 1, 'OVR'); assert.equal((sr >> 9) & 3, 3, 'FIFO voll');
  assert.deepEqual(m.irq, [25]); assert.equal(m.spi.irqLine, true);
  assert.equal((m.bus.read32(SPI + 8) >> 6) & 1, 1, 'nur SR lesen löscht nicht');
  for (let k = 0; k < 4; k++) m.bus.read8(SPI + 12);
  sr = m.bus.read32(SPI + 8);
  assert.equal((sr >> 6) & 1, 1, 'beim ersten Lesen von SR noch gesetzt');
  assert.equal((m.bus.read32(SPI + 8) >> 6) & 1, 0, 'danach gelöscht');
  assert.equal(m.spi.irqLine, false);
});

test('SPI: ohne SPE wird nicht gesendet, mit SPE beginnt der wartende Rahmen; CR2 lässt DS unter 4 Bit nicht zu; ohne Takt liest alles 0', () => {
  const m = spiRig(0x304, 0x1700);
  m.bus.write8(SPI + 12, 0x5a);
  m.vor(500);
  assert.equal(m.spi.framesTotal, 0); assert.equal((m.bus.read32(SPI + 8) >> 7) & 1, 1, 'BSY: Daten warten');
  m.bus.write32(SPI, 0x344); m.vor(16);
  assert.deepEqual(m.spi.frames().map((f) => f.mosi), [0x5a]);
  m.bus.write32(SPI + 4, 0x0100); assert.equal(m.bus.read32(SPI + 4) & 0xf00, 0x700, 'RM0490 27.9.2: gesperrte Werte werden zu 8 Bit');
  m.bus.write32(SPI + 0x10, 0x1021); assert.equal(m.bus.read32(SPI + 0x10), 0x1021);
  m.bus.write8(SPI, 0x05); assert.equal(m.bus.read32(SPI), 0x305, 'Bytezugriff ändert nur sein Byte'); assert.equal(m.bus.read8(SPI + 1), 3);
  m.bus.write32(RCC + 0x40, 0);
  assert.equal(m.bus.read32(SPI), 0); m.bus.write32(SPI, 0x344); m.bus.write32(RCC + 0x40, 1 << 12); assert.equal(m.bus.read32(SPI), 0x305);
});

test('SPI: gemeldetes nächstes Ereignis kommt nie nach der Flanke', () => {
  for (let fall = 0; fall < 60; fall++) {
    const z = rng(fall + 900), br = z(5);
    const m = spiRig(0x344 | z(4) | (br << 3), 0x1700);
    assert.equal(m.spi.ticksToNextEvent(), Infinity, 'in Ruhe');
    m.bus.write8(SPI + 12, 0xa5); m.bus.write8(SPI + 12, 0x3c);
    for (let k = 0; k < 40; k++) {
      const n = m.spi.ticksToNextEvent();
      if (!Number.isFinite(n)) break;
      const seq = m.gpio.lastEventSeq;
      if (n > 1) { m.vor(n - 1); assert.equal(m.gpio.eventsSince(seq).filter((e) => e.pin !== 6).length, 0, `Fall ${fall}, ${k}`); m.vor(1); } else m.vor(Math.max(1, n));
    }
    assert.equal(m.spi.framesTotal, 2);
  }
});

// ----------------------------------------------------------------- UART

/** Entziffert 8N1 aus Pegelwechseln [Takt, Pegel]: Abtastung in der Bitmitte ab jeder Startflanke */
function entziffere(wechsel: Array<[number, boolean]>, bitzeit: number, bis: number): number[] {
  const pegel = (t: number): boolean => { let v = true; for (const [c, l] of wechsel) { if (c > t) break; v = l; } return v; };
  const out: number[] = [];
  let ab = 0;
  for (const [c, l] of wechsel) {
    if (l || c < ab || c + 10 * bitzeit > bis) continue;
    let b = 0;
    for (let i = 0; i < 8; i++) if (pegel(c + (1.5 + i) * bitzeit)) b |= 1 << i;
    assert.equal(pegel(c + 0.5 * bitzeit), false, 'Startbit'); assert.equal(pegel(c + 9.5 * bitzeit), true, 'Stoppbit');
    out.push(b); ab = c + 9.6 * bitzeit;
  }
  return out;
}

function uartRig(brr: number, cr1 = 1 | 4 | 8, verbunden = false) {
  let t = 0;
  const bus = createStm32c031Bus();
  let pins: ReturnType<typeof attachUsartPins> | null = null;
  const wechsel: Array<[number, boolean]> = [];
  const gpio: Stm32C031GpioModel = attachStm32c031Gpio(bus, { now: () => t, onPinChange: (p, n, l) => pins?.pinChanged(p, n, l) });
  bus.write32(RCC + 0x34, 2); bus.write32(RCC + 0x40, 1 << 14);
  const u = attachStm32c031Usart(bus, gpio, STM32C031_USART1, { now: () => t, onTx: (b, c) => pins?.txByte(b, c) });
  pins = attachUsartPins(gpio, u, { now: () => t });
  gpio.setExternalLevel('B', 7, true);
  bus.write32(GPIOB, (bus.read32(GPIOB) & ~(0xf << 12)) | (0xa << 12));
  bus.write32(U1 + 0x0c, brr); bus.write32(U1, cr1);
  let seq = gpio.lastEventSeq;
  const empfangen: number[] = [];
  /** holt jedes Zeichen gleich ab, sonst gäbe es einen Überlauf (ORE, seit 0.28.0) */
  const abholen = (): void => { while (bus.read32(U1 + 0x1c) & 32) empfangen.push(bus.read32(U1 + 0x24)); };
  /** `n` Takte weiter (0 = nur die Flanken bis jetzt an den Draht melden) */
  const vor = (n: number): void => {
    t += n; pins!.tick(); u.tick();
    for (const e of gpio.eventsSince(seq)) if (e.port === 'B' && e.pin === 6) { wechsel.push([e.cycle, e.level]); if (verbunden) gpio.setExternalLevel('B', 7, e.level); }
    seq = gpio.lastEventSeq;
    abholen();
  };
  /** Takte bis zum nächsten Ereignis (Flanke, Abtastung, Rahmenende) */
  const naechstes = (): number => Math.max(1, Math.min(pins!.ticksToNextEvent(), u.ticksToNextEvent()));
  /** läuft bis zum Takt `bis` von Ereignis zu Ereignis */
  const bis = (ziel: number): void => { while (t < ziel) vor(Math.min(ziel - t, naechstes())); };
  /** wartet auf TXE wie ein Programm: `while (!(USART1->ISR & USART_ISR_TXE));` */
  const txe = (): void => { while (!(bus.read32(U1 + 0x1c) & 128)) vor(naechstes()); };
  const lies = (): number[] => { abholen(); return empfangen.splice(0); };
  return { bus, gpio, u, pins, wechsel, vor, bis, txe, lies, get t() { return t; } };
}

test('UART: TX-Signal bei vielen Baudraten von einem fremden Empfänger gelesen; Zeichen folgen lückenlos; über einen Draht kommen sie an RX an', () => {
  for (let fall = 0; fall < 60; fall++) {
    const z = rng(fall + 77), brr = [104, 417, 833, 1250, 2500, 5000, 20_000][z(7)], n = 1 + z(12);
    const m = uartRig(brr, 13, true), daten = Array.from({ length: n }, () => z(256));
    m.bis(50);
    const t0 = m.t;
    for (const d of daten) { m.txe(); m.bus.write8(U1 + 0x28, d); m.vor(0); if (z(3) === 0) m.bis(m.t + z(3 * brr)); }
    m.bis(m.t + (10 * n + 2) * brr);
    assert.deepEqual(entziffere(m.wechsel, brr, m.t), daten, `BRR ${brr}`);
    assert.deepEqual(m.lies(), daten, `RX, BRR ${brr}`);
    assert.ok(m.wechsel[0][0] >= t0 && m.wechsel[0][0] <= t0 + 1, 'Startbit sofort');
    assert.equal(m.gpio.pinLevel('B', 6), true, 'Ruhepegel HIGH');
  }
});

test('UART: kurze Störung ist kein Startbit; ohne RE, ohne UE oder ohne AF wird nichts empfangen; danach geht der Empfang weiter', () => {
  const sende = (m: ReturnType<typeof uartRig>, b: number, bit: number): void => {
    for (const l of [false, ...Array.from({ length: 8 }, (_, i) => ((b >> i) & 1) === 1), true]) { m.gpio.setExternalLevel('B', 7, l); m.vor(1); m.bis(m.t + bit - 1); }
  };
  const m = uartRig(1000);
  m.bis(100);
  m.gpio.setExternalLevel('B', 7, false); m.bis(m.t + 300); m.gpio.setExternalLevel('B', 7, true); m.bis(m.t + 12_000);
  assert.deepEqual(m.lies(), [], 'Störung von 0,3 Bitzeiten');
  sende(m, 0x53, 1000); sende(m, 0xff, 1000); sende(m, 0x00, 1000);
  assert.deepEqual(m.lies(), [0x53, 0xff, 0x00]);
  for (const b of [0x41, 0x7e]) sende(m, b, 1030);
  assert.deepEqual(m.lies(), [0x41, 0x7e], 'Sender 3 % zu langsam');
  for (const cr1 of [1 | 8, 4 | 8]) { const k = uartRig(1000, cr1); k.bis(100); sende(k, 0x41, 1000); k.bus.write32(U1, 13); assert.deepEqual(k.lies(), [], `CR1 ${cr1}`); }
  const a = uartRig(1000); a.bus.write32(GPIOB, a.bus.read32(GPIOB) & ~(3 << 14)); a.bis(100); sende(a, 0x41, 1000); assert.deepEqual(a.lies(), [], 'PB7 als Eingang statt AF');
});

test('UART: RQR leert den Empfang; Register mit Bytezugriff; ohne Takt liest alles 0', () => {
  const m = uartRig(1000);
  m.u.receive(1); m.u.receive(2);
  m.bus.write32(U1 + 0x18, 1 << 3);
  assert.deepEqual(m.lies(), []); assert.equal(m.bus.read32(U1 + 0x24), 0);
  m.bus.write32(U1 + 0x04, 0x1234_5678); m.bus.write8(U1 + 0x06, 0xab);
  assert.equal(m.bus.read32(U1 + 0x04), 0x12ab_5678); assert.equal(m.bus.read16(U1 + 0x06), 0x12ab); assert.equal(m.bus.read8(U1 + 0x05), 0x56);
  m.bus.write32(U1 + 0x2c, 0xff); assert.equal(m.bus.read32(U1 + 0x2c), 0xf, 'PRESC hat 4 Bit');
  m.bus.write32(RCC + 0x40, 0); assert.equal(m.bus.read32(U1 + 0x04), 0); m.u.receive(3); m.bus.write32(RCC + 0x40, 1 << 14); assert.deepEqual(m.lies(), []);
});

// ------------------------------------------------------------------ I2C

/** Entziffert den I2C-Bus allein aus den Pegeln von SCL (PB8) und SDA (PB9): S, Sr, P und Bytes mit A/N */
function i2cText(ev: Array<{ pin: number; level: boolean }>): string {
  let scl = true, sda = true, bits: number[] = [], offen = false;
  const out: string[] = [];
  for (const e of ev) {
    if (e.pin === 8) { if (e.level && !scl) bits.push(sda ? 1 : 0); scl = e.level; if (bits.length === 9 && !scl) { out.push(bits.slice(0, 8).reduce((a, x) => a * 2 + x, 0).toString(16) + (bits[8] ? 'N' : 'A')); bits = []; } }
    else {
      if (scl && sda && !e.level) { out.push(offen ? 'Sr' : 'S'); offen = true; bits = []; }
      if (scl && !sda && e.level) { out.push('P'); offen = false; bits = []; }
      sda = e.level;
    }
  }
  return out.join(' ');
}

test('I2C: Schreiben, Lesen, wiederholtes START, RELOAD und NACK – das Signal an den Pins sagt dasselbe wie Baustein und Protokoll', () => {
  for (let fall = 0; fall < 150; fall++) {
    const z = rng(fall + 4000);
    let t = 0;
    const bus = createStm32c031Bus(), gpio = attachStm32c031Gpio(bus, { now: () => t });
    bus.write32(RCC + 0x34, 2); bus.write32(RCC + 0x3c, 1 << 21);
    const i2c = attachStm32c031I2c(bus, gpio, { now: () => t, raise: () => {}, rcc: (o) => bus.read32(RCC + o) });
    for (const p of [8, 9]) gpio.setExternalLevel('B', p, true);                       // Pull-ups
    bus.write32(GPIOB + 4, 0x300); bus.write32(GPIOB + 0x24, 0x66); bus.write32(GPIOB, (bus.read32(GPIOB) & ~(0xf << 16)) | (0xa << 16));   // PB8/PB9: Open-Drain, AF6
    bus.write32(I2C + 0x10, (z(4) << 28) | (z(40) << 8) | (4 + z(40)));
    bus.write32(I2C, 1);
    const seq = gpio.lastEventSeq, adr = 0x08 + z(0x60), nack = z(4) === 0 ? 1 + z(4) : 0;
    const bekommen: number[] = [], gegeben: number[] = [];
    let k = 0;
    i2c.attachDevice({ address: adr, write: (b) => { bekommen.push(b); return ++k !== nack; }, read: () => { const v = z(256); gegeben.push(v); return v; } });
    const isr = (): number => bus.read32(I2C + 0x18);
    const warte = (maske: number): number => { for (let i = 0; i < 200_000; i++) { const s = isr(); if (s & maske) return s; t += Math.max(1, Math.min(50, i2c.ticksToNextEvent())); i2c.tick(); } throw new Error(`Fall ${fall}: kein Flag ${maske.toString(16)}`); };
    const hex = (x: number): string => x.toString(16), soll: string[] = [];
    const TXIS = 2, RXNE = 4, NACKF = 16, STOPF = 32, TC = 64, TCR = 128;
    const falsch = z(6) === 0, ziel = falsch ? adr ^ 1 : adr;
    const n = 1 + z(6), daten = Array.from({ length: n }, () => z(256)), lesen = z(3) === 0 ? 0 : 1 + z(6), geteilt = n > 1 && z(3) === 0 ? 1 + z(n - 1) : 0;
    // 1. Schreiben: mit AUTOEND, wenn danach nichts gelesen wird; `geteilt` = erst mit RELOAD
    const auto = lesen ? 0 : 1 << 25;
    bus.write32(I2C + 4, (ziel << 1) | ((geteilt || n) << 16) | (geteilt ? 1 << 24 : auto) | (1 << 13));
    soll.push('S', hex(ziel << 1) + (falsch ? 'N' : 'A'));
    let ab = falsch;
    if (falsch) warte(NACKF);
    for (let i = 0; i < n && !ab; i++) {
      let s = warte(TXIS | NACKF | TCR);
      if (s & TCR) { bus.write32(I2C + 4, (ziel << 1) | ((n - geteilt) << 16) | auto); s = warte(TXIS | NACKF); }
      if (s & NACKF) { ab = true; break; }
      bus.write8(I2C + 0x28, daten[i]);
      soll.push(hex(daten[i]) + (i + 1 === nack ? 'N' : 'A'));
      if (i + 1 === nack) { warte(NACKF); ab = true; }
    }
    if (ab || !lesen) { warte(STOPF); soll.push('P'); }
    else {
      warte(TC);
      // 2. Lesen nach wiederholtem START, Ende mit AUTOEND oder von Hand (STOP)
      const hand = z(2) === 0;
      bus.write32(I2C + 4, (adr << 1) | (1 << 10) | (lesen << 16) | (hand ? 0 : 1 << 25) | (1 << 13));
      const da: number[] = [];
      for (let i = 0; i < lesen; i++) { warte(RXNE); da.push(bus.read8(I2C + 0x24)); i2c.tick(); }
      assert.deepEqual(da, gegeben);
      soll.push('Sr', hex((adr << 1) | 1) + 'A', ...da.map((x, i) => hex(x) + (i === lesen - 1 ? 'N' : 'A')));
      if (hand) { warte(TC); bus.write32(I2C + 4, bus.read32(I2C + 4) | (1 << 14)); }
      warte(STOPF); soll.push('P');
    }
    for (let i = 0; i < 5; i++) { t += 5000; i2c.tick(); }
    assert.equal(i2cText(gpio.eventsSince(seq).filter((e) => e.port === 'B' && (e.pin === 8 || e.pin === 9))), soll.join(' '), `Fall ${fall}`);
    if (!falsch) assert.deepEqual(bekommen, daten.slice(0, bekommen.length));
    assert.equal(isr() & (1 << 15), 0, 'BUSY aus');
    bus.write32(I2C + 0x1c, 0x3f38); assert.equal(isr() & 0x3f38, 0, 'ICR löscht die Flags');
  }
});
