// Hilfen für Tests der Matrixtastatur (seit 0.13.0). Kein Test (wird nicht vom Glob erfasst).
// Echtes GPIO-Modell aus dem Kern, Register von Hand wie Keypad.h (pinMode/digitalWrite/digitalRead).
import { createStm32c031Bus, attachStm32c031Gpio } from '@m0plus/core';
import { KeypadScene, KEYPAD, type KeypadView } from '../src/scenes/keypad.ts';

const HZ = 48_000_000;
const BASE: Record<string, number> = { A: 0x5000_0000, B: 0x5000_0400, C: 0x5000_0800 };
const MODER = 0x00, PUPDR = 0x0c, IDR = 0x10, ODR = 0x14;

export function keypadRig() {
  let now = 0;
  const bus = createStm32c031Bus();
  const gpio = attachStm32c031Gpio(bus, { now: () => now });
  bus.write32(0x4002_1034, 0x2f);                       // RCC_IOPENR: Takt A, B, C, D, F
  let seen = gpio.lastEventSeq;
  const scene = new KeypadScene({
    clockHz: HZ,
    mcuLevels: (pins) => {
      const ports = gpio.ports();
      return pins.map((n) => {
        const st = ports.find((p) => p.port === n[1])!.pins[Number(n.slice(2))];
        if (st.mode !== 'output') return null;
        if (st.outputType === 'open-drain') return st.odr ? null : false;
        return st.odr;
      });
    },
    pinLevel: (n) => gpio.pinLevel(n[1] as 'A', Number(n.slice(2))),
  });
  const feed = (): void => {
    for (const e of gpio.eventsSince(seen)) {
      const name = 'P' + e.port + e.pin;
      if (scene.watchPins.includes(name)) scene.outputEdge(name, e.level, e.cycle);
    }
    seen = gpio.lastEventSeq;
    if (now >= scene.due) scene.tick();
  };
  scene.attach({ now: () => now, drive: (n, v) => gpio.setExternalLevel(n[1] as 'A', Number(n.slice(2)), v) });
  scene.reset();
  feed();
  const field = (n: string, off: number, bits: number, v: number): void => {
    const a = BASE[n[1]] + off, pin = Number(n.slice(2)), w = bits * pin, m = ((1 << bits) - 1) << w;
    bus.write32(a, ((bus.read32(a) & ~m) | ((v << w) & m)) >>> 0);
    now += 24; feed(); scene.ioChanged(); feed();
  };
  const r = {
    scene, gpio,
    pinMode(n: string, mode: 'OUTPUT' | 'INPUT' | 'INPUT_PULLUP'): void {
      if (mode === 'INPUT_PULLUP') field(n, PUPDR, 2, 1); else if (mode === 'INPUT') field(n, PUPDR, 2, 0);
      field(n, MODER, 2, mode === 'OUTPUT' ? 1 : 0);
    },
    digitalWrite(n: string, v: boolean): void { field(n, ODR, 1, v ? 1 : 0); },
    digitalRead(n: string): boolean { now += 24; feed(); return ((bus.read32(BASE[n[1]] + IDR) >>> Number(n.slice(2))) & 1) !== 0; },
    /** Zeit vorrücken (ms), fällige Szenen-Ereignisse abspielen */
    wait(ms: number): void {
      const end = now + Math.round((ms / 1000) * HZ);
      while (scene.due <= end) { now = Math.max(now, scene.due); feed(); }
      now = end; feed();
    },
    press(k: number, on: boolean): void { scene.param('k' + k, on ? 1 : 0, now); feed(); },
    now: () => now,
    view: (): KeypadView => scene.view(),
    /** eine Abfrage wie Keypad.h: Spalten nacheinander LOW, Zeilen lesen; Ergebnis = gedrückte Tasten */
    scan(): string[] {
      const out: string[] = [];
      for (let c = 0; c < 4; c++) {
        const cp = KEYPAD.cols[c];
        r.pinMode(cp, 'OUTPUT');
        r.digitalWrite(cp, false);
        for (let row = 0; row < 4; row++) if (!r.digitalRead(KEYPAD.rows[row])) out.push(KEYPAD.keys[row * 4 + c]);
        r.digitalWrite(cp, true);
        r.pinMode(cp, 'INPUT');
      }
      return out;
    },
    setup(): void { for (const p of KEYPAD.rows) r.pinMode(p, 'INPUT_PULLUP'); },
  };
  return r;
}
