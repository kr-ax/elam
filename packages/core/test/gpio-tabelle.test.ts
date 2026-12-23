// GPIO gegen eine zweite, unabhängig aufgeschriebene Regel (seit 0.27.0): alle Kombinationen aus Modus, Ausgangstyp,
// Pull, ODR, Pegel von außen und Peripherie-Ausgang; Sperrfolge LCKR mit Zufallsfolgen; RCC-Bits, auf die Programme warten.
// Quelle: RM0490 Rev 6, 8.3 (Tabelle „Port bit configuration“) und 8.5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Gpio, GPIO_PORTS } from '../src/index.ts';

const zufall = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 0x100_0000; };

/** Pegel am Pad: true/false, null = offen. Reihenfolge wie in der Schaltung: Ausgangstreiber, außen, Pull. */
function pad(mode: number, od: boolean, pull: number, odr: boolean, ext: boolean | null, af: boolean | null): boolean | null {
  const treiber = mode === 1 ? odr : mode === 2 ? af : null;          // was der Ausgang will
  if (treiber !== null && !(od && treiber)) return treiber;           // Open-Drain kann nur LOW
  if (ext !== null) return ext;
  if (mode === 3) return null;                                        // analog: Pull-Widerstände abgeschaltet
  return pull === 1 ? true : pull === 2 ? false : null;
}

test('Pegel, Treiber und IDR für alle 288 Kombinationen an jedem der fünf Ports (wechselnde Pins)', () => {
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus);
  bus.write32(0x4002_1034, 0x2f);
  let af: boolean | null = null, gefragt: string[] = [];
  gpio.afOutput = (port, pin, nr) => { gefragt.push(port + pin + ':' + nr); return af; };
  let n = 0;
  for (const p of GPIO_PORTS) for (let mode = 0; mode < 4; mode++) for (const od of [false, true]) for (let pull = 0; pull < 4; pull++)
    for (const odr of [false, true]) for (const ext of [null, false, true]) for (af of mode === 2 ? [null, false, true] : [null]) {
      const pin = n++ % 16, r = p.base, feld = (reg: number, w: number, v: number): void => {
        const i = w === 4 && pin > 7 ? 1 : 0, s = w === 4 ? (pin & 7) * 4 : pin * w, m = ((1 << w) - 1) << s;
        bus.write32(r + reg + i * 4, ((bus.read32(r + reg + i * 4) & ~m) | (v << s)) >>> 0);
      };
      const nr = n % 16;
      feld(0x20, 4, nr); feld(0x04, 1, od ? 1 : 0); feld(0x0c, 2, pull); bus.write32(r + 0x18, odr ? 1 << pin : (1 << pin) * 0x1_0000);
      gpio.setExternalLevel(p.name, pin, ext);
      gefragt = [];
      feld(0x00, 2, mode);
      const soll = pad(mode, od, pull, odr, ext, af), txt = JSON.stringify({ pin: p.name + pin, mode, od, pull, odr, ext, af });
      const idr = mode === 3 ? false : soll === true;                 // offen liest 0 (Vereinfachung, siehe Kopf von stm32c031-gpio.ts)
      const st = gpio.ports().find((x) => x.port === p.name)!.pins[pin];
      assert.equal(gpio.padLevel(p.name, pin), soll, 'Pad ' + txt);
      assert.equal(gpio.pinLevel(p.name, pin), idr, 'Pegel ' + txt);
      assert.equal(((bus.read32(r + 0x10) >>> pin) & 1) === 1, idr, 'IDR ' + txt);
      const treiber = mode === 1 ? odr : mode === 2 ? af : null;
      assert.equal(st.driven, treiber !== null && !(od && treiber), 'getrieben ' + txt);
      assert.deepEqual([st.mode, st.outputType, st.pull, st.odr, st.af, st.level, st.external],
        [['input', 'output', 'af', 'analog'][mode], od ? 'open-drain' : 'push-pull', ['none', 'up', 'down', 'reserved'][pull], odr, nr, idr, ext], txt);
      if (mode === 2) assert.ok(gefragt.includes(p.name + pin + ':' + nr), 'AF-Nummer ' + txt);
      feld(0x00, 2, 3); gpio.setExternalLevel(p.name, pin, null);
    }
  assert.equal(n, 5 * (3 * 2 * 4 * 2 * 3 + 2 * 4 * 2 * 3 * 3));
});

test('Pegelprotokoll: aus den Ereignissen entsteht bei zufälligen Zugriffen immer der Stand von IDR', () => {
  const rnd = zufall(77), ri = (n: number): number => Math.floor(rnd() * n);
  let t = 0;
  const bus = createStm32c031Bus(), meldung: string[] = [];
  const gpio = attachStm32c031Gpio(bus, { now: () => t, maxEvents: 100, onPinChange: (p, pin, l) => meldung.push(p + pin + (l ? 1 : 0)) });
  bus.write32(0x4002_1034, 0x2f);
  const stand = new Map<string, boolean>();
  let seq = 0;
  const nach = (): void => { for (const e of gpio.eventsSince(seq)) { assert.equal(e.seq, seq + 1, 'lückenlos'); seq = e.seq; assert.equal(e.cycle <= t, true); assert.notEqual(stand.get(e.port + e.pin) ?? false, e.level, 'nur echte Wechsel'); stand.set(e.port + e.pin, e.level); } };
  nach(); meldung.length = 0;
  for (let k = 0; k < 6000; k++) {
    t += 1 + ri(50);
    const p = GPIO_PORTS[ri(5)], w = Math.floor(rnd() * 2 ** 32), vorher = seq;
    switch (ri(8)) {
      case 0: bus.write32(p.base, w); break;
      case 1: bus.write32(p.base + 4, w); break;
      case 2: bus.write32(p.base + 0xc, w); break;
      case 3: bus.write16(p.base + 0x14 + 2 * ri(2), w & 0xffff); break;
      case 4: bus.write32(p.base + 0x18, w); break;
      case 5: bus.write8(p.base + 0x28 + ri(4), w & 0xff); break;
      case 6: gpio.setExternalLevel(p.name, ri(16), [null, false, true][ri(3)]); break;
      default: if (ri(20) === 0) bus.write32(0x4002_1024, w & 0x2f); break;
    }
    nach();
    assert.equal(meldung.length, seq - vorher, 'je Wechsel eine Meldung');
    meldung.length = 0;
    for (const q of GPIO_PORTS) { let idr = 0; for (let i = 0; i < 16; i++) if (stand.get(q.name + i)) idr |= 1 << i; assert.equal(bus.read32(q.base + 0x10), idr, 'IDR ' + q.name); }
  }
  assert.ok(gpio.droppedEvents > 1000 && gpio.eventsSince(0).length <= 125, 'Ringpuffer bleibt klein');
});

test('LCKR: Zufallsfolgen gegen die Regel aus 8.5.8 – nur 1, 0, 1 mit gleichem LCK sperrt, dann bleibt die Konfiguration stehen', () => {
  const rnd = zufall(4711), ri = (n: number): number => Math.floor(rnd() * n);
  let gesperrt = 0;
  for (let lauf = 0; lauf < 600; lauf++) {
    const bus = createStm32c031Bus(); attachStm32c031Gpio(bus);
    bus.write32(0x4002_1034, 0x2f);
    const B = GPIO_PORTS[ri(5)].base, werte = [ri(65536), ri(65536)];
    let folge: Array<[number, number]> = [], maske = -1;
    for (let k = 0; k < 8; k++) {
      const key = ri(2), lck = werte[ri(10) === 0 ? 1 : 0], teil = ri(12) === 0;
      if (teil) bus.write16(B + 0x1c, lck); else bus.write32(B + 0x1c, (key * 0x1_0000 + lck) >>> 0);
      if (maske >= 0) continue;
      if (teil) { folge = []; continue; }
      folge.push([key, lck]);
      // Fehler in der Folge brechen sie ab
      const soll = [1, 0, 1];
      if (folge.some(([a, b], i) => a !== soll[i] || b !== folge[0][1])) { folge = []; continue; }
      if (folge.length === 3) maske = lck;
    }
    if (maske >= 0) gesperrt++;
    assert.equal((bus.read32(B + 0x1c) >>> 16) & 1, maske >= 0 ? 1 : 0, 'LCKK');
    if (maske >= 0) assert.equal(bus.read32(B + 0x1c) & 0xffff, maske);
    const alt = [0, 4, 8, 0xc, 0x20, 0x24].map((o) => bus.read32(B + o));
    const neu = alt.map(() => Math.floor(rnd() * 2 ** 32) >>> 0);
    [0, 4, 8, 0xc, 0x20, 0x24].forEach((o, i) => { const s = ri(3); if (s === 0) bus.write32(B + o, neu[i]); else if (s === 1) { bus.write16(B + o, neu[i] & 0xffff); bus.write16(B + o + 2, neu[i] >>> 16); } else for (let b = 0; b < 4; b++) bus.write8(B + o + b, (neu[i] >>> (8 * b)) & 0xff); });
    for (let pin = 0; pin < 16; pin++) {
      const fest = maske >= 0 && ((maske >>> pin) & 1) === 1;
      const f = (v: number[], i: number, w: number): number => (v[i] >>> ((w === 4 ? pin & 7 : pin) * w)) & ((1 << w) - 1);
      const ist = [0, 4, 8, 0xc, 0x20, 0x24].map((o) => bus.read32(B + o));
      for (const [i, w] of [[0, 2], [1, 1], [2, 2], [3, 2], [pin < 8 ? 4 : 5, 4]]) assert.equal(f(ist, i, w), f(fest ? alt : neu, i, w), `Register ${i}, Pin ${pin}, ${fest ? 'gesperrt' : 'frei'}`);
    }
    // ODR bleibt frei
    bus.write32(B + 0x14, 0xffff); assert.equal(bus.read32(B + 0x14), 0xffff);
  }
  assert.ok(gesperrt > 40, 'genug gesperrte Fälle: ' + gesperrt);
});

test('RCC: HSIRDY/HSERDY folgen HSION/HSEON, SWS folgt SW, Bereit-Bits lassen sich nicht schreiben; reset() stellt alles zurück', () => {
  const bus = createStm32c031Bus(), gpio = attachStm32c031Gpio(bus), RCC = 0x4002_1000;
  bus.write32(RCC, 0x0000_1540 | (1 << 16)); assert.equal(bus.read32(RCC), 0x0003_1540, 'HSE an und bereit');
  bus.write32(RCC, 1 << 10 | 1 << 17); assert.equal(bus.read32(RCC), 0, 'Bereit-Bits ohne Oszillator bleiben 0');
  bus.write32(RCC, 1 << 8); assert.equal(bus.read32(RCC), (1 << 8) | (1 << 10));
  for (let sw = 0; sw < 5; sw++) { bus.write32(RCC + 8, 0x700 | sw | (7 << 3)); assert.equal(bus.read32(RCC + 8), 0x700 | sw | (sw << 3), 'SWS bei SW = ' + sw); }
  bus.write32(RCC + 0x3c, 0x1234_5678); assert.equal(gpio.rccRegister(0x3c), 0x1234_5678);
  bus.write32(RCC + 0x34, 0x2f); assert.equal(gpio.rccRegister(0x34), 0x2f);
  gpio.reset();
  assert.deepEqual([0, 8, 0x34, 0x3c].map((o) => bus.read32(RCC + o)), [0x1540, 0, 0, 0]);
});

test('Schreibzugriff ohne Wirkung (quietWrite): genau dann, wenn danach jedes Register und jeder Pegel gleich ist; nur LCKR zählt immer', () => {
  const rnd = zufall(99), ri = (n: number): number => Math.floor(rnd() * n);
  const bus = createStm32c031Bus(), gpio = attachStm32c031Gpio(bus);
  gpio.quietReads = true;
  bus.write32(0x4002_1034, 0x0b);                                       // A, B und D mit Takt, C und F ohne
  const REGS = [0, 4, 8, 0xc, 0x10, 0x14, 0x20, 0x24];
  const bild = (B: number): string => REGS.map((o) => bus.read32(B + o)).join();
  let still = 0, laut = 0;
  for (let k = 0; k < 40_000; k++) {
    const p = GPIO_PORTS[ri(5)], reg = [0, 4, 8, 0xc, 0x10, 0x14, 0x18, 0x18, 0x18, 0x20, 0x24, 0x28, 0x28][ri(13)], size = [1, 2, 4, 4][ri(4)], off = size === 4 ? 0 : size === 2 ? 2 * ri(2) : ri(4);
    const alt = bus.read32(p.base + reg);
    let v = ri(3) === 0 ? alt : ri(2) ? 1 << ri(32) : ri(65536) * 65536 + ri(65536);
    if (reg === 0x18 && ri(2)) v = bus.read32(p.base + 0x14) & (1 << ri(16));   // digitalWrite(…, HIGH) auf einen Pin, der schon HIGH ist
    v = size === 4 ? v >>> 0 : (v >>> (8 * off)) & (size === 2 ? 0xffff : 0xff);
    const vorher = bild(p.base), a = bus.activity;
    if (size === 4) bus.write32(p.base + reg, v); else if (size === 2) bus.write16(p.base + reg + off, v); else bus.write8(p.base + reg + off, v);
    const ruhig = bus.activity === a, gleich = bild(p.base) === vorher;
    if (ruhig) { still++; assert.ok(gleich, `Port ${p.name} +0x${(reg + off).toString(16)} = ${v.toString(16)} galt als wirkungslos`); } else laut++;
    if (gleich && reg !== 0x10) assert.ok(ruhig, `Port ${p.name} +0x${(reg + off).toString(16)} = ${v.toString(16)} ändert nichts, zählte aber`);
    if (ri(200) === 0) gpio.setExternalLevel(p.name, ri(16), [null, false, true][ri(3)]);
  }
  assert.ok(still > 5000 && laut > 5000, `${still} ohne, ${laut} mit Wirkung`);
  const a = bus.activity; bus.write32(0x5000_001c, 0); assert.equal(bus.activity, a + 1, 'LCKR');
  gpio.quietReads = false; const b = bus.activity; bus.write32(0x5000_0014, bus.read32(0x5000_0014)); assert.equal(bus.activity, b + 2, 'ohne Szene zählt jeder Zugriff');
});
