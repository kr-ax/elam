import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bus } from '../src/bus.ts';
import { attachStm32c031Gpio } from '../src/stm32c031-gpio.ts';
import { attachStm32c031Exti, EXTI_REG, EXTI_IMR1_RESET, STM32C031_EXTI_BASE as E } from '../src/stm32c031-exti.ts';

const RCC = 0x4002_1000;

function setup() {
  const bus = new Bus();
  const irqs: number[] = [];
  let exti: ReturnType<typeof attachStm32c031Exti> | null = null;
  const gpio = attachStm32c031Gpio(bus, { onPinChange: (p, n, l) => exti?.pinChanged(p, n, l) });
  exti = attachStm32c031Exti(bus, { raise: (n) => irqs.push(n), pinLevel: (p, n) => gpio.pinLevel(p, n) });
  bus.write32(RCC + 0x34, 0b101111); // alle Ports takten
  // Nach dem Reset sind die Pins analog (Eingangspuffer aus, RM0490 GPIO); für die Tests als Eingänge schalten.
  for (const base of [0x5000_0000, 0x5000_0400, 0x5000_0800, 0x5000_0c00, 0x5000_1400]) bus.write32(base, 0);
  return { bus, gpio, exti, irqs };
}
const R = (n: number) => E + n;

test('EXTI: Reset-Werte (IMR1 = 0xFFF80000, Rest 0)', () => {
  const { bus } = setup();
  assert.equal(bus.read32(R(EXTI_REG.IMR1)) >>> 0, EXTI_IMR1_RESET);
  for (const r of [EXTI_REG.RTSR1, EXTI_REG.FTSR1, EXTI_REG.RPR1, EXTI_REG.FPR1, EXTI_REG.EXTICR1, EXTI_REG.EXTICR4, EXTI_REG.EMR1]) {
    assert.equal(bus.read32(R(r)), 0, `Offset 0x${r.toString(16)}`);
  }
});

test('EXTI: steigende Flanke an PA7 -> RPR bit 7, IRQ 7; Löschen mit 1', () => {
  const { bus, gpio, irqs } = setup();
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, false);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0, 'fallende Flanke ohne FTSR: nichts');
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 7);
  assert.equal(bus.read32(R(EXTI_REG.FPR1)), 0);
  assert.ok(irqs.includes(7));
  bus.write32(R(EXTI_REG.RPR1), 1 << 7);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
});

test('EXTI: fallende und beide Flanken', () => {
  const { bus, gpio } = setup();
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.FTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, true);
  gpio.setExternalLevel('A', 7, false);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 7);
  assert.equal(bus.read32(R(EXTI_REG.FPR1)), 1 << 7);
});

test('EXTI: Maske gesperrt -> kein Pending, später Freigeben meldet keine alte Flanke', () => {
  const { bus, gpio, irqs } = setup();
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
  assert.deepEqual(irqs, []);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
});

test('EXTI: Portauswahl über EXTICR (Leitung 7: EXTICR2 Byte 3), falscher Port löst nicht aus', () => {
  const { bus, gpio, exti } = setup();
  bus.write32(R(EXTI_REG.EXTICR2), 1 << 24); // Leitung 7 -> PB7
  assert.equal(exti.linePort(7), 'B');
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0, 'PA7 nicht gewählt');
  gpio.setExternalLevel('B', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 7);
});

test('EXTI: Portcodes A, B, C, D, F; reservierter Code 4 -> kein Port', () => {
  const { bus, exti } = setup();
  bus.write32(R(EXTI_REG.EXTICR1), 0x0504_0302 | 0); // Leitungen 0..3 = 2,3,4,5
  assert.equal(exti.linePort(0), 'C');
  assert.equal(exti.linePort(1), 'D');
  assert.equal(exti.linePort(2), null);
  assert.equal(exti.linePort(3), 'F');
});

test('EXTI: jeder Pin 0..15 von Port A bis D löst seine eigene Leitung aus', () => {
  for (const [code, port] of [[0, 'A'], [1, 'B'], [2, 'C'], [3, 'D']] as const) {
    for (let pin = 0; pin < 16; pin++) {
      const { bus, gpio } = setup();
      const sel = (code << ((pin & 3) * 8)) >>> 0;
      bus.write32(R(EXTI_REG.EXTICR1 + 4 * (pin >> 2)), sel);
      bus.write32(R(EXTI_REG.RTSR1), 1 << pin);
      bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << pin));
      gpio.setExternalLevel(port, pin, false); // PA13/PA14 haben nach dem Reset Pull-up/-down
      gpio.setExternalLevel(port, pin, true);
      assert.equal(bus.read32(R(EXTI_REG.RPR1)) >>> 0, (1 << pin) >>> 0, `${port}${pin}`);
    }
  }
});

test('EXTI: IRQ-Gruppen 0-1 -> 5, 2-3 -> 6, 4-15 -> 7', () => {
  for (const [line, irq] of [[0, 5], [1, 5], [2, 6], [3, 6], [4, 7], [9, 7], [15, 7]] as const) {
    const { bus, gpio, irqs } = setup();
    bus.write32(R(EXTI_REG.EXTICR1 + 4 * (line >> 2)), 0);
    bus.write32(R(EXTI_REG.RTSR1), 1 << line);
    bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << line));
    gpio.setExternalLevel('A', line, true);
    assert.deepEqual([...new Set(irqs)], [irq], `Leitung ${line}`);
  }
});

test('EXTI: SWIER löst steigende Flanke ohne RTSR aus und liest 0', () => {
  const { bus, irqs } = setup();
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 3));
  bus.write32(R(EXTI_REG.SWIER1), 1 << 3);
  assert.equal(bus.read32(R(EXTI_REG.SWIER1)), 0);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 3);
  assert.ok(irqs.includes(6));
});

test('EXTI: Ausgangspin, vom Programm getoggelt, erzeugt ebenfalls Flanken', () => {
  const { bus, gpio } = setup();
  bus.write32(0x5000_0000, 0x2800_0000 | (1 << 10)); // PA5 Ausgang
  bus.write32(R(EXTI_REG.RTSR1), 1 << 5);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 5));
  bus.write32(0x5000_0018, 1 << 5); // BSRR set
  assert.equal(gpio.pinLevel('A', 5), true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 1 << 5);
});

test('EXTI: Byte- und Halbwortzugriffe auf EXTICR/IMR', () => {
  const { bus } = setup();
  bus.write8(R(EXTI_REG.EXTICR2 + 3), 2);
  assert.equal(bus.read32(R(EXTI_REG.EXTICR2)) >>> 0, 2 << 24);
  bus.write16(R(EXTI_REG.IMR1), 0x0081);
  assert.equal(bus.read32(R(EXTI_REG.IMR1)) >>> 0, (EXTI_IMR1_RESET & 0xffff_0000 | 0x0081) >>> 0);
});

test('EXTI: Pin im Analogmodus (Reset-Zustand) löst nichts aus', () => {
  const { bus, gpio } = setup();
  bus.write32(0x5000_0000, 0xffff_ffff); // PA analog
  bus.write32(R(EXTI_REG.RTSR1), 1 << 7);
  bus.write32(R(EXTI_REG.IMR1), EXTI_IMR1_RESET | (1 << 7));
  gpio.setExternalLevel('A', 7, true);
  assert.equal(bus.read32(R(EXTI_REG.RPR1)), 0);
});

test('EXTI: Zufallsfolgen gegen ein zweites, bitweise aufgeschriebenes Modell (Flanken, Masken, Portwahl, SWIER, Teilzugriffe, Anforderungen)', () => {
  let seed = 2024;
  const rnd = (): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 0x100_0000; };
  const ri = (n: number): number => Math.floor(rnd() * n);
  const PORTS = ['A', 'B', 'C', 'D', 'F'] as const, CODE: Record<number, string> = { 0: 'A', 1: 'B', 2: 'C', 3: 'D', 5: 'F' };
  const pin: Record<string, boolean[]> = Object.fromEntries(PORTS.map((p) => [p, Array(16).fill(false)]));
  const raised: number[] = [];
  const bus = new Bus();
  const exti = attachStm32c031Exti(bus, { raise: (n) => raised.push(n), pinLevel: (p, i) => pin[p][i] });
  // zweites Modell: je Leitung ein Satz Wahrheitswerte
  const L = Array.from({ length: 16 }, () => ({ r: false, f: false, im: false, rp: false, fp: false, port: 0, pegel: false }));
  let imrRest = 0xfff8_0000, emr = 0;
  const gruppe = (i: number): number => (i < 2 ? 5 : i < 4 ? 6 : 7);
  const an = (g: number): boolean => L.some((x, i) => gruppe(i) === g && x.im && (x.rp || x.fp));
  const flanke = (i: number): void => { const x = L[i], neu = CODE[x.port] ? pin[CODE[x.port]][i] : false; if (neu === x.pegel) return; x.pegel = neu; if (neu && x.r && x.im) x.rp = true; if (!neu && x.f && x.im) x.fp = true; };
  let soll: number[] = [], pendings = 0;
  const schritt = (tun: () => void): void => { const vor = [5, 6, 7].map(an); tun(); [5, 6, 7].forEach((g, k) => { if (!vor[k] && an(g)) soll.push(g); }); };
  for (let k = 0; k < 60_000; k++) {
    const op = ri(12), v = rnd() < 0.5 ? Math.floor(rnd() * 2 ** 32) >>> 0 : (1 << ri(16)) >>> 0;
    if (op < 6) {
      const p = PORTS[ri(5)], i = ri(16), neu = rnd() < 0.5, alt = pin[p][i];
      pin[p][i] = neu;
      if (alt !== neu) { exti.pinChanged(p, i, neu); schritt(() => { if (CODE[L[i].port] === p) flanke(i); }); }
    } else {
      const reg = [0x00, 0x04, 0x08, 0x0c, 0x10, 0x60 + 4 * ri(4), 0x80, 0x84][ri(8)], size = [1, 2, 4, 4][ri(4)] as 1 | 2 | 4, off = size === 4 ? 0 : size === 2 ? 2 * ri(2) : ri(4);
      // Portwahl meist mit gültigen Codes
      const w = reg >= 0x60 && reg < 0x70 && rnd() < 0.8 ? [0, 1, 2, 3].reduce((a, b) => a + [0, 1, 2, 3, 5][ri(5)] * 2 ** (8 * b), 0) : v;
      const wert = size === 4 ? w : w % 2 ** (8 * size);
      if (size === 4) bus.write32(E + reg, w); else if (size === 2) bus.write16(E + reg + off, wert); else bus.write8(E + reg + off, wert);
      const bit = (n: number): boolean | null => (n < 8 * off || n >= 8 * (off + size) ? null : Math.floor(wert / 2 ** (n - 8 * off)) % 2 === 1);
      schritt(() => {
        for (let i = 0; i < 16; i++) {
          const x = L[i], b = bit(i);
          if (reg === 0x00 && b !== null) x.r = b;
          if (reg === 0x04 && b !== null) x.f = b;
          if (reg === 0x08 && b && x.im) x.rp = true;
          if (reg === 0x0c && b) x.rp = false;
          if (reg === 0x10 && b) x.fp = false;
          if (reg === 0x80 && b !== null) x.im = b;
          if (reg === 0x60 + 4 * (i >> 2)) { let c = x.port; for (let q = 0; q < 8; q++) { const y = bit((i & 3) * 8 + q); if (y !== null) c = (c & ~(1 << q)) | (y ? 1 << q : 0); } x.port = c; }
        }
        if (reg >= 0x60 && reg < 0x70) for (let i = 0; i < 16; i++) flanke(i);
        for (let i = 16; i < 32; i++) { const b = bit(i); if (reg === 0x80 && b !== null) imrRest = (b ? imrRest | (1 << i) : imrRest & ~(1 << i)) >>> 0; }
        if (reg === 0x84) for (let i = 0; i < 32; i++) { const b = bit(i); if (b !== null) emr = (b ? emr | (1 << i) : emr & ~(1 << i)) >>> 0; }
      });
    }
    const m = (f: (x: (typeof L)[number]) => boolean): number => L.reduce((a, x, i) => a | (f(x) ? 1 << i : 0), 0) >>> 0;
    const ist = [0, 4, 8, 0xc, 0x10, 0x80, 0x84].map((o) => bus.read32(E + o));
    assert.deepEqual(ist, [m((x) => x.r), m((x) => x.f), 0, m((x) => x.rp), m((x) => x.fp), (imrRest | m((x) => x.im)) >>> 0, emr], 'Register nach Schritt ' + k);
    assert.deepEqual([5, 6, 7].map((g) => exti.irqLine(g)), [5, 6, 7].map(an), 'Leitungen nach Schritt ' + k);
    assert.deepEqual(raised, soll, 'Anforderungen nach Schritt ' + k);
    pendings += raised.length; raised.length = 0; soll = [];
  }
  assert.ok(pendings > 500, 'genug Anforderungen: ' + pendings);
  for (let i = 0; i < 16; i++) assert.equal(exti.linePort(i), CODE[L[i].port] ?? null);
});
