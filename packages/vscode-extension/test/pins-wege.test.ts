// Seit 0.27.0: Jede Pinfunktion, die auch die Pinliste des Arduino-Pakets kennt (STM32duino 3.1.0, variants/STM32C0xx/C031C(4-6)(T-U)/
// PeripheralPins.c, von ST erzeugt – eine zweite Quelle neben dem Datenblatt): Tabelle gleich, und das Signal kommt an genau diesem Pin
// mit genau dieser AF-Nummer heraus oder herein. Angabe: Pin:AF, bei ADC1_IN Pin:Kanal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LQFP48_PINS, STM32C031_TIMERS } from '@m0plus/core';
import { Simulator } from '../src/simulator.ts';

const WEGE: Record<string, string> = {
  ADC1_IN: 'A0:0 A1:1 A2:2 A3:3 A4:4 A5:5 A6:6 A7:7 A8:8 A11:11 A12:12 A13:13 A14:14 B0:17 B1:18 B2:19 B10:20 B11:21 B12:22',
  I2C1_SCL: 'A9:6 B6:6 B7:14 B8:6', I2C1_SDA: 'A10:6 B7:6 B9:6 C14:14',
  SPI1_MISO: 'A6:0 A11:0 B4:0 B6:9', SPI1_MOSI: 'A2:0 A7:0 A12:0 B5:0 B6:8', SPI1_NSS: 'A4:0 A8:8 A14:8 A15:0 B0:0', SPI1_SCK: 'A1:0 A5:0 B3:0 B6:10',
  TIM14_CH1: 'A4:4 A7:4 A8:13 B1:0 F0:2', TIM16_CH1: 'A0:2 A6:5 B7:10 B8:2 D0:2', TIM16_CH1N: 'A2:2 B6:2',
  TIM17_CH1: 'A1:2 A7:5 B9:2 C14:10 D1:2', TIM17_CH1N: 'A4:5 B7:2',
  TIM1_CH1: 'A0:5 A5:5 A8:2 A14:10 A15:2', TIM1_CH1N: 'A3:2 A7:2 B13:2 D2:2', TIM1_CH2: 'A1:5 A9:2 B3:1 B6:11', TIM1_CH2N: 'A4:2 A8:9 B0:2 B1:5 B14:2 D3:2',
  TIM1_CH3: 'A2:5 A10:2 B6:1', TIM1_CH3N: 'A5:2 A8:10 B1:2 B15:2', TIM1_CH4: 'A3:5 A11:2 B7:1 F2:1',
  TIM3_CH1: 'A6:1 B4:1 B6:12 B7:11 B8:3 C6:1', TIM3_CH2: 'A7:1 B3:3 B5:1 B6:13 B9:3 C7:1 C14:11', TIM3_CH3: 'A8:11 B0:1 B5:3 B6:3 C15:3', TIM3_CH4: 'A8:12 B1:1 B7:3',
  USART1_CTS: 'A11:1 B4:4 B6:5', USART1_RTS: 'A12:1 A14:12 A15:4 B3:4 B6:4', USART1_RX: 'A1:4 A8:14 A10:1 B2:0 B7:0', USART1_TX: 'A0:4 A9:1 B6:0 C14:0',
  USART2_CTS: 'A0:1 B7:9 B8:1 D3:0', USART2_RTS: 'A1:1 B9:1 C14:9', USART2_RX: 'A3:1 A5:1 A13:4 A14:9 A15:1', USART2_TX: 'A2:1 A4:1 A8:1 A14:1',
};
const liste = (f: string): Array<{ port: string; bit: number; af: number; wo: string }> =>
  WEGE[f].split(' ').map((x) => { const m = /^([A-F])(\d+):(\d+)$/.exec(x)!; return { port: m[1], bit: Number(m[2]), af: Number(m[3]), wo: `${f} an P${m[1]}${m[2]} AF${m[3]}` }; });

const ELF = new Uint8Array(readFileSync(new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url)));
const RCC = 0x4002_1000;
/** Ganze Hardware des Simulators ohne laufendes Programm: Der Test schreibt die Register selbst */
function platine() {
  const s = new Simulator() as any; s.load(ELF);
  const { cpu, gpio } = s, bus = cpu.bus;
  bus.write32(RCC + 0x34, 0x2f); bus.write32(RCC + 0x3c, (1 << 1) | (1 << 17) | (1 << 21)); bus.write32(RCC + 0x40, 1 | (1 << 11) | (1 << 12) | (1 << 14) | (1 << 15) | (1 << 17) | (1 << 18));
  const basis = (p: string): number => 0x5000_0000 + 0x400 * 'ABCDEF'.indexOf(p);
  return {
    bus, gpio, cpu, i2c: s.i2c,
    af(port: string, bit: number, af: number, offen = false): void {
      const b = basis(port), reg = b + (bit < 8 ? 0x20 : 0x24), sh = (bit & 7) * 4;
      bus.write32(reg, ((bus.read32(reg) & ~(0xf << sh)) | (af << sh)) >>> 0); bus.write32(b + 0x18, 1 << bit);
      if (offen) bus.write32(b + 4, bus.read32(b + 4) | (1 << bit));
      bus.write32(b, ((bus.read32(b) & ~(3 << (2 * bit))) | (2 << (2 * bit))) >>> 0);
    },
    frei(port: string, bit: number): void { const b = basis(port); bus.write32(b, (bus.read32(b) | (3 << (2 * bit))) >>> 0); },
    pegel: (port: string, bit: number): boolean => gpio.pinLevel(port, bit),
    /** `n` Takte von Ereignis zu Ereignis; `je` nach jedem Schritt */
    vor(n: number, je?: () => void): void {
      const ziel = cpu.cycles + n;
      while (cpu.cycles < ziel) { let d = Infinity; for (const e of cpu.eventSources) d = Math.min(d, e()); cpu.cycles += Math.min(ziel - cpu.cycles, Math.max(1, d)); for (const t of cpu.tickers) t(); je?.(); }
    },
  };
}
/** eine AF-Nummer, die an diesem Pin nichts mit diesem Baustein zu tun hat (PB6 ist mit 16 Funktionen voll belegt, USART_TX ist in Ruhe HIGH) */
const andere = (port: string, bit: number, f: string): number => {
  const p = LQFP48_PINS.find((x) => x.port === port && x.bit === bit)!, k = p.af.findIndex((n) => n === null || !(n.includes(f.split('_')[0]) || /_TX/.test(n)));
  assert.ok(k >= 0, f); return k;
};

test('Pinliste: dieselben Alternativfunktionen und Analogkanäle wie im Arduino-Paket, keine mehr und keine weniger', () => {
  const ist = new Map<string, string[]>(), dazu = (f: string, x: string): void => { (ist.get(f) ?? ist.set(f, []).get(f)!).push(x); };
  for (const p of LQFP48_PINS) {
    p.af.forEach((n, af) => { for (const x of (n ?? '').split('/')) { const f = x.trim().replace(/_RTS_DE_CK$/, '_RTS'); if (f in WEGE || /^(TIM\d+_CH|I2C|SPI|USART)/.test(f) && !/SMBA/.test(f)) dazu(f, `${p.port}${p.bit}:${af}`); } });
    for (const x of p.additional) { const m = /^ADC_IN(\d+)$/.exec(x); if (m) dazu('ADC1_IN', `${p.port}${p.bit}:${m[1]}`); }
  }
  const sort = (x: string[]): string => [...x].sort().join(' ');
  for (const f of new Set([...Object.keys(WEGE), ...ist.keys()])) assert.equal(sort(ist.get(f) ?? []), sort((WEGE[f] ?? '').split(' ')), f);
});

test('Timer-Ausgänge: jeder Kanal erscheint an jedem seiner Pins, auch CHxN; mit falscher AF-Nummer bleibt der Pin still', () => {
  let n = 0;
  for (const f of Object.keys(WEGE).filter((x) => /^TIM/.test(x))) for (const { port, bit, af, wo } of liste(f)) {
    const m = /^(TIM\d+)_CH(\d)(N?)$/.exec(f)!, cfg = STM32C031_TIMERS.find((t) => t.name === m[1])!, ch = Number(m[2]) - 1, p = platine(), sh = (ch & 1) * 8;
    const ccmr = (v: number): void => p.bus.write32(cfg.base + (ch < 2 ? 0x18 : 0x1c), v << (sh + 4));
    p.bus.write32(cfg.base + 0x44, 0x8000); p.bus.write32(cfg.base + 0x20, (m[3] ? 4 : 1) << (ch * 4)); p.bus.write32(cfg.base, 1);
    const folge = (): string => [5, 4, 5, 4].map((mode) => { ccmr(mode); p.vor(3); return p.pegel(port, bit) ? 'H' : 'L'; }).join('');   // OCxREF fest auf 1, 0, 1, 0
    p.af(port, bit, af); assert.equal(folge(), 'HLHL', wo);
    p.af(port, bit, andere(port, bit, f)); assert.equal(folge(), 'LLLL', wo + ', falsche AF');
    n++;
  }
  assert.equal(n, 70);
});

test('Timer-Eingänge: jeder Kanal misst an jedem seiner Pins; mit falscher AF-Nummer nicht', () => {
  for (const f of Object.keys(WEGE).filter((x) => /^TIM\d+_CH\d$/.test(x))) for (const { port, bit, af, wo } of liste(f)) for (const richtig of [true, false]) {
    const m = /^(TIM\d+)_CH(\d)$/.exec(f)!, cfg = STM32C031_TIMERS.find((t) => t.name === m[1])!, ch = Number(m[2]) - 1, p = platine();
    p.gpio.setExternalLevel(port, bit, false); p.af(port, bit, richtig ? af : andere(port, bit, f));
    p.bus.write32(cfg.base + (ch < 2 ? 0x18 : 0x1c), 1 << ((ch & 1) * 8)); p.bus.write32(cfg.base + 0x20, 1 << (ch * 4)); p.bus.write32(cfg.base, 1);
    p.vor(100); p.gpio.setExternalLevel(port, bit, true); p.vor(50);
    assert.equal((p.bus.read32(cfg.base + 0x10) >>> (ch + 1)) & 1, richtig ? 1 : 0, wo + (richtig ? '' : ', falsche AF'));
    if (richtig) { const c = p.bus.read32(cfg.base + 0x34 + 4 * ch); assert.ok(c >= 99 && c <= 103, `${wo}: CCR ${c}`); }
  }
});

test('USART1: jeder TX-Pin sendet, jeder RX-Pin empfängt (über einen Draht verbunden)', () => {
  const U = 0x4001_3800;
  for (const a of liste('USART1_TX')) for (const b of liste('USART1_RX')) for (const falsch of ['', 'TX', 'RX']) {
    const p = platine(); p.gpio.setExternalLevel(b.port, b.bit, true);
    p.bus.write32(U + 0xc, 417); p.bus.write32(U, 13);
    p.af(a.port, a.bit, falsch === 'TX' ? andere(a.port, a.bit, 'USART1_TX') : a.af); p.af(b.port, b.bit, falsch === 'RX' ? andere(b.port, b.bit, 'USART1_RX') : b.af);
    let alt = true; const draht = (): void => { const v = falsch === 'TX' ? true : p.pegel(a.port, a.bit); if (v !== alt) { alt = v; p.gpio.setExternalLevel(b.port, b.bit, v); } };
    for (const z of [0x55, 0xc3]) { p.bus.write32(U + 0x28, z); draht(); p.vor(4500, draht); }
    const got: number[] = []; while (p.bus.read32(U + 0x1c) & 32) got.push(p.bus.read32(U + 0x24));
    assert.deepEqual(got, falsch ? [] : [0x55, 0xc3], `${a.wo}, ${b.wo}${falsch ? ', falsche AF an ' + falsch : ''}`);
  }
});

test('SPI1: SCK, MOSI und MISO an jedem ihrer Pins', () => {
  const S = 0x4001_3000;
  for (const c of liste('SPI1_SCK')) for (const o of liste('SPI1_MOSI')) for (const i of liste('SPI1_MISO')) {
    if (new Set([c, o, i].map((x) => x.port + x.bit)).size < 3) continue;
    const p = platine(); for (const x of [c, o, i]) p.af(x.port, x.bit, x.af);
    p.bus.write32(S + 4, 0x1700); p.bus.write32(S, 0x344 | (2 << 3));
    // Draht von MOSI nach MISO: Der Controller muss sein eigenes Byte lesen; dazu Takte zählen
    let takte = 0, alt = false; const draht = (): void => { const k = p.pegel(c.port, c.bit); if (k && !alt) takte++; alt = k; p.gpio.setExternalLevel(i.port, i.bit, p.pegel(o.port, o.bit)); };
    for (const z of [0xa5, 0x3c]) { p.bus.write8(S + 0xc, z); draht(); p.vor(100, draht); assert.equal(p.bus.read8(S + 0xc), z, `${c.wo}, ${o.wo}, ${i.wo}`); }
    assert.equal(takte, 16, c.wo);
  }
});

test('I2C1: SCL und SDA an jedem ihrer Pins; der Baustein hängt genau dort und antwortet nur dort', () => {
  const I = 0x4000_5400, scl = liste('I2C1_SCL'), sda = liste('I2C1_SDA');
  for (const c of scl) for (const d of sda) {
    if (c.port + c.bit === d.port + d.bit) continue;
    for (const amBus of [true, false]) {
      const p = platine(); for (const x of [c, d]) { p.gpio.setExternalLevel(x.port, x.bit, true); p.af(x.port, x.bit, x.af, true); }
      const got: number[] = [], sonst = scl.find((x) => x.port + x.bit !== c.port + c.bit)!, ort = amBus ? c : sonst;
      p.i2c.attachDevice({ address: 0x27, pins: { scl: [`P${ort.port}${ort.bit}`], sda: [`P${d.port}${d.bit}`] }, start: () => {}, write: (b: number) => { got.push(b); return true; }, read: () => 0, stop: () => {} });
      p.bus.write32(I + 0x10, 0x10b1_7db5 >>> 0); p.bus.write32(I, 1);
      let flanken = 0, alt = true; const zaehle = (): void => { const v = p.pegel(c.port, c.bit); if (v && !alt) flanken++; alt = v; if (p.bus.read32(I + 0x18) & 2) p.bus.write32(I + 0x28, 0x5a); };
      p.bus.write32(I + 4, (0x27 << 1) | (1 << 16) | (1 << 25) | (1 << 13)); p.vor(60_000, zaehle);
      assert.deepEqual(got, amBus ? [0x5a] : [], `${c.wo}, ${d.wo}`); assert.equal((p.bus.read32(I + 0x18) >>> 4) & 1, amBus ? 0 : 1, 'NACKF'); assert.equal(flanken, amBus ? 19 : 10, `${c.wo}: Takte und STOP`);
    }
  }
});
