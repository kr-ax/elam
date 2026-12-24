/** Ereignisprotokoll der GPIO-Pegel (Grundlage des Timing-Diagramms). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor,
  attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc, attachStm32c031Syscfg,
} from '../src/index.ts';

const RCC = 0x4002_1000;
const A = 0x5000_0000;

function rig(opts: { maxEvents?: number } = {}) {
  const bus = createStm32c031Bus();
  let clock = 0;
  const gpio = attachStm32c031Gpio(bus, { now: () => clock, ...opts });
  bus.write32(RCC + 0x34, 0b10_1111);
  return { bus, gpio, setClock: (c: number) => { clock = c; } };
}
const setMode = (bus: ReturnType<typeof rig>['bus'], pin: number, mode: number): void =>
  bus.write32(A, (bus.read32(A) & ~(0b11 << (pin * 2))) | (mode << (pin * 2)));

test('Startpegel: PA13 liest wegen Pull-up HIGH und steht bei Zyklus 0 im Protokoll', () => {
  const { gpio } = rig();
  assert.deepEqual(gpio.eventsSince(0).map((e) => `${e.port}${e.pin}:${e.level}@${e.cycle}`), ['A13:true@0']);
});

test('Pegeländerungen tragen Zyklenstempel; gleiche Pegel erzeugen kein Ereignis', () => {
  const { bus, gpio, setClock } = rig();
  const base = gpio.lastEventSeq;
  setClock(100);
  setMode(bus, 6, 1);
  assert.equal(gpio.eventsSince(base).length, 0);
  setClock(200); bus.write32(A + 0x18, 1 << 6);
  setClock(300); bus.write32(A + 0x18, 1 << 6);
  setClock(400); bus.write32(A + 0x18, 1 << (6 + 16));
  const ev = gpio.eventsSince(base);
  assert.deepEqual(ev.map((e) => [e.port, e.pin, e.level, e.cycle]), [['A', 6, true, 200], ['A', 6, false, 400]]);
  assert.ok(ev[0].seq > base && ev[0].seq < ev[1].seq);
});

test('Pegel von außen (Taster) erzeugt ein Ereignis', () => {
  const { bus, gpio, setClock } = rig();
  const base = gpio.lastEventSeq;
  gpio.setExternalLevel('A', 3, true);
  assert.equal(gpio.eventsSince(base).length, 0, 'Analogmodus liest 0');
  setMode(bus, 3, 0);
  setClock(20);
  gpio.setExternalLevel('A', 3, false);
  gpio.setExternalLevel('A', 3, true);
  assert.ok(gpio.eventsSince(base).some((e) => e.pin === 3 && e.level && e.cycle >= 0));
});

test('usedPins: nur Pins mit geändertem Modus; Reset leert', () => {
  const { bus, gpio } = rig();
  assert.deepEqual(gpio.usedPins(), []);
  setMode(bus, 6, 1); setMode(bus, 3, 0); setMode(bus, 13, 1);
  assert.deepEqual(gpio.usedPins(), [{ port: 'A', pin: 3 }, { port: 'A', pin: 6 }, { port: 'A', pin: 13 }]);
  gpio.reset();
  assert.deepEqual(gpio.usedPins(), []);
});

test('Ringpuffer: alte Ereignisse fallen heraus, seq läuft weiter, droppedEvents zählt', () => {
  const { bus, gpio, setClock } = rig({ maxEvents: 16 });
  setMode(bus, 6, 1);
  for (let i = 0; i < 200; i++) { setClock(1000 + i); bus.write32(A + 0x18, i % 2 === 0 ? 1 << 6 : 1 << 22); }
  const all = gpio.eventsSince(0).filter((e) => e.pin === 6);
  assert.ok(all.length >= 15 && all.length <= 20, `Länge ${all.length}`);
  assert.equal(gpio.lastEventSeq, 201);
  assert.equal(gpio.droppedEvents + gpio.eventsSince(0).length, 201);
  assert.deepEqual(gpio.lostEvents(), [{ port: 'A', pin: 6, seq: all[0].seq - 1 }]);
  assert.equal(all[all.length - 1].seq, 201);
  for (let i = 1; i < all.length; i++) assert.equal(all[i].seq, all[i - 1].seq + 1);
  assert.deepEqual(gpio.eventsSince(all[0].seq, 3).map((e) => e.seq), [all[1].seq, all[2].seq, all[3].seq]);
  assert.deepEqual(gpio.eventsSince(201), []);
});

test('Protokoll je Pin: eine schnelle PWM verdrängt die Wechsel ruhiger Pins nicht', () => {
  const { bus, gpio, setClock } = rig({ maxEvents: 100 });
  setMode(bus, 6, 1); setMode(bus, 7, 1);
  let quiet = 0;
  for (let i = 0; i < 5000; i++) {
    setClock(1000 + i);
    bus.write32(A + 0x18, i % 2 === 0 ? 1 << 6 : 1 << 22);
    if (i % 250 === 100) { bus.write32(A + 0x18, quiet % 2 === 0 ? 1 << 7 : 1 << 23); quiet++; }
  }
  const ev = gpio.eventsSince(0), p7 = ev.filter((e) => e.pin === 7), p6 = ev.filter((e) => e.pin === 6);
  assert.equal(p7.length, quiet, 'ruhiger Pin vollständig');
  assert.ok(ev.length <= 125 && p6.length >= 100 - quiet - 1, `${ev.length} Ereignisse, davon ${p6.length} der PWM`);
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].seq > ev[i - 1].seq, 'aufsteigend');
  for (let i = 1; i < p6.length; i++) assert.equal(p6[i].cycle, p6[i - 1].cycle + 1, 'die neuesten der PWM ohne Lücke');
  assert.deepEqual(gpio.lostEvents().map((l) => l.port + l.pin), ['A6']);
  assert.equal(gpio.droppedEvents + ev.length, gpio.lastEventSeq);
});

function build(file: URL, recorder: boolean) {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const gpio = attachStm32c031Gpio(bus, recorder ? { now: () => cpu.cycles } : {});
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  attachStm32c031Syscfg(bus, gpio);
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(file)));
  cpu.reset();
  return { cpu, gpio };
}
const blink = new URL('./fixtures/nucleo-c031c6-blink.elf', import.meta.url);
const ampel = new URL('./fixtures/ampel-pa11-pa2-pa13.elf', import.meta.url);

test('Protokoll ist rein lesend: Zyklen und CPU-Zustand mit und ohne Zeitstempel identisch', { skip: !existsSync(blink) }, () => {
  const a = build(blink, true);
  const b = build(blink, false);
  for (const s of [a, b]) { s.cpu.fastForward = true; s.cpu.run(2_000_000); }
  assert.equal(a.cpu.cycles, b.cpu.cycles);
  assert.deepEqual(a.cpu.snapshot(), b.cpu.snapshot());
});

test('Fast-Forward verfälscht Zeitstempel nicht (PA5, ≤ 300 Zyklen)', { skip: !existsSync(blink) }, () => {
  const stamps = (ff: boolean): number[] => {
    const { cpu, gpio } = build(blink, true);
    cpu.fastForward = ff;
    while (cpu.cycles < 150_000_000) cpu.run(1000);
    return gpio.eventsSince(0).filter((e) => e.pin === 5).map((e) => e.cycle);
  };
  const slow = stamps(false), fast = stamps(true);
  assert.ok(slow.length >= 6);
  assert.equal(fast.length, slow.length);
  for (let i = 0; i < slow.length; i++) assert.ok(Math.abs(fast[i] - slow[i]) <= 300);
  for (let i = 2; i < slow.length; i++) assert.ok(Math.abs((slow[i] - slow[i - 1]) / 48_000 - 500) < 5);
});

test('Ampel: Protokoll zeigt die Phasen; verwendet werden genau PA2, PA11, PA13', { skip: !existsSync(ampel) }, () => {
  const { cpu, gpio } = build(ampel, true);
  cpu.fastForward = true;
  while (cpu.cycles < 48e6 * 13.5) cpu.run(1000);
  assert.deepEqual(gpio.usedPins(), [{ port: 'A', pin: 2 }, { port: 'A', pin: 11 }, { port: 'A', pin: 13 }]);
  const stable = (pin: number): number[] => {
    const ev = gpio.eventsSince(0).filter((e) => e.pin === pin);
    const out: number[] = [];
    ev.forEach((e, i) => { const n = ev[i + 1]; if (e.level && (!n || (n.cycle - e.cycle) / 48e6 > 0.001)) out.push(e.cycle / 48e6); });
    return out;
  };
  const near = (a: number, x: number): boolean => Math.abs(a - x) < 0.01;
  const red = stable(11), yel = stable(2), grn = stable(13);
  assert.ok(near(red[0], 0) && near(red[1], 13), `Rot ${red}`);
  assert.ok(near(yel[0], 5) && near(yel[1], 12), `Gelb ${yel}`);
  assert.ok(near(grn[grn.length - 1], 7), `Grün ${grn}`);
});
