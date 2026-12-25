// USART an den Pins (seit 0.13.0): TX-Signal an PB6, RX-Abtastung an PB7 (USART1, AF0), falsche Baudrate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Gpio, attachStm32c031Usart, attachUsartPins, STM32C031_USART1 } from '../src/index.ts';

const GPIOB = 0x5000_0400, U1 = 0x4001_3800;
function rig(brr = 5000) {
  let t = 0;
  const bus = createStm32c031Bus();
  let pins: ReturnType<typeof attachUsartPins> | null = null;
  const gpio = attachStm32c031Gpio(bus, { now: () => t, onPinChange: (p, n, l) => pins?.pinChanged(p, n, l) });
  bus.write32(0x4002_1034, 0x02);                                   // IOPENR: GPIOB
  bus.write32(0x4002_1040, 1 << 14);                                // APBENR2: USART1
  const rx: number[] = [];
  const u = attachStm32c031Usart(bus, gpio, STM32C031_USART1, { now: () => t, onTx: (b, c) => pins?.txByte(b, c) });
  pins = attachUsartPins(gpio, u, { now: () => t });
  // PB6/PB7 auf AF0 (MODER = 10), AFRL = 0
  bus.write32(GPIOB + 0x00, (bus.read32(GPIOB) & ~(0xf << 12)) | (0xa << 12));
  bus.write32(U1 + 0x0c, brr);
  bus.write32(U1 + 0x00, 1 | 4 | 8);                                // UE, RE, TE
  const step = (to: number): void => { while (t < to) { const d = pins!.ticksToNextEvent(); t = Math.min(to, Number.isFinite(d) ? t + Math.max(1, d) : to); pins!.tick(); } };
  const readAll = (): number[] => { while (bus.read32(U1 + 0x1c) & (1 << 5)) rx.push(bus.read32(U1 + 0x24) & 0xff); return rx; };
  /** Byte von außen an PB7 legen, Bitzeit `bit` Takte */
  const send = (b: number, bit: number): void => {
    const lv = [false, ...Array.from({ length: 8 }, (_, i) => ((b >> i) & 1) !== 0), true];
    const t0 = t;
    lv.forEach((v, i) => { step(t0 + i * bit); gpio.setExternalLevel('B', 7, v); pins!.tick(); });
    step(t0 + 10 * bit + 1);
  };
  return { bus, gpio, pins, step, send, readAll, now: () => t, set: (c: number) => { t = c; } };
}

test('RX: Byte an PB7 mit 9600 Baud kommt in RDR an (Abtastung in der Bitmitte)', () => {
  const r = rig();
  r.gpio.setExternalLevel('B', 7, true);
  r.step(1000);
  for (const b of [0x02, 0x41, 0x0d, 0xa5]) { r.send(b, 5000); r.readAll(); }
  assert.deepEqual(r.readAll(), [0x02, 0x41, 0x0d, 0xa5]);
  r.send(0x31, 5000); r.send(0x32, 5000); r.send(0x33, 5000);   // nicht abgeholt: nur das erste bleibt, ORE (seit 0.28.0)
  assert.equal((r.bus.read32(U1 + 0x1c) >>> 3) & 1, 1, 'ORE');
  assert.deepEqual(r.readAll().slice(4), [0x31]);
});

test('RX: falsche Baudrate (Sender 4800, Empfänger 9600) ergibt falsche Zeichen', () => {
  const r = rig(5000);
  r.gpio.setExternalLevel('B', 7, true);
  r.step(1000);
  r.send(0x41, 10000);
  const got = r.readAll();
  assert.ok(got.length >= 1 && got[0] !== 0x41, 'empfangen: ' + got.map((x) => x.toString(16)));
});

test('TX: gesendetes Byte erscheint als Signal an PB6 (Start, 8 Bits LSB zuerst, Stopp)', () => {
  const r = rig();
  r.step(100);
  r.bus.write32(U1 + 0x28, 0x41);   // 'A' = 0100 0001
  const t0 = r.now();
  const at = (k: number) => { r.step(t0 + Math.round((k + 0.5) * 5000)); return r.gpio.pinLevel('B', 6); };
  const bits = Array.from({ length: 10 }, (_, k) => at(k));
  assert.deepEqual(bits, [false, true, false, false, false, false, false, true, false, true]);
});

test('SWAP (CR2 Bit 15): Senden an PB7, Empfangen an PB6 – so stellt es der Arduino-Kern bei Uart Serial1(PB6, PB7) ein', () => {
  const r = rig();
  r.gpio.setExternalLevel('B', 6, true);
  r.bus.write32(U1 + 0x00, 0);                                      // UE aus: nur dann ist CR2 beschreibbar
  r.bus.write32(U1 + 0x04, 1 << 15);
  r.bus.write32(U1 + 0x00, 1 | 4 | 8);
  r.step(100);
  r.bus.write32(U1 + 0x28, 0x41);
  const t0 = r.now(), tx: boolean[] = [];
  for (let k = 0; k < 10; k++) { r.step(t0 + Math.round((k + 0.5) * 5000)); tx.push(r.gpio.pinLevel('B', 7)); }
  assert.deepEqual(tx, [false, true, false, false, false, false, false, true, false, true]);
  r.step(t0 + 60_000);
  r.send(0x33, 5000);                                               // PB7 ist jetzt der Ausgang: Ein Byte dort kommt nicht an
  assert.deepEqual(r.readAll(), []);
  const lv = [false, true, true, false, false, true, true, false, false, true], t1 = r.now();
  r.step(t1 + 1000);
  lv.forEach((v, i) => { r.step(t1 + 1000 + i * 5000); r.gpio.setExternalLevel('B', 6, v); r.pins!.tick(); });
  r.step(t1 + 70_000);
  assert.deepEqual(r.readAll(), [0x33]);
});
