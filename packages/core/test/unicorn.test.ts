// Gegenprobe für den Prozessorkern (seit 0.27.0): alle 16-Bit-Befehle und BL gegen einen unabhängigen Emulator
// (Unicorn/QEMU, Cortex-M0). Die Sollwerte stehen als Prüfsummen in unicorn.json, erzeugt mit tools/gen_unicorn.py.
// Weicht ein Block ab: `OP=1840 node --test test/unicorn.test.ts` und `python3 tools/gen_unicorn.py 1840` zeigen denselben Befehl.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStm32c031Bus, CortexM0Plus } from '../src/index.ts';

const soll = JSON.parse(readFileSync(new URL('./unicorn.json', import.meta.url), 'utf8')) as { varianten: number; blFaelle: number; bl: string; bloecke: string };
const BASE = 0x0800_1000;
const u = (x: number): number => x >>> 0;
const xs = (x: number): number => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; };
const inhalt = (a: number): number => u(xs(u(Math.imul(a, 2654435761) ^ 0xdeadbeef) || 1) | 1);
const SONDER = [0, 1, 0xffffffff, 0x80000000, 0x7fffffff, 32, 31, 33];

/** Startwerte wie start() in tools/gen_unicorn.py */
function start(op: number, v: number): { r: number[]; sp: number; lr: number; flags: number } {
  let s = u(Math.imul(op * 64 + v + 1, 2654435761)) || 1;
  const z = (): number => (s = xs(s));
  const r: number[] = [];
  for (let i = 0; i < 13; i++) {
    const k = z() & 15, x = z();
    r.push(k <= 5 ? 0x20000800 + (x & 0xffc) : k === 6 ? 0x20000800 + (x & 0xfff) : k <= 9 ? x : k <= 11 ? x & 0xff
      : k === 12 ? SONDER[x & 7] : k === 13 ? x & 0x1f : k === 14 ? x & 0xffff : u(-(x & 0xff)));
  }
  const sp = 0x20001000 + (z() & 0x7fc), x = z();
  let lr = x >>> 31 ? 0x08001000 + (x & 0xffe) : x;
  const flags = z() >>> 28;
  if ((op & 0xff00) === 0x4700) { for (let i = 0; i < 13; i++) r[i] = u(r[i] | 1); lr = u(lr | 1); }
  return { r, sp, lr, flags };
}

const bus = createStm32c031Bus();
const cpu = new CortexM0Plus(bus);
const FLASH = new Uint8Array(0x8000), RAM = new Uint8Array(0x3000);
for (const [mem, a] of [[FLASH, 0x0800_0000], [RAM, 0x2000_0000]] as const) {
  const d = new DataView(mem.buffer);
  for (let i = 0; i < mem.length; i += 4) d.setUint32(i, inhalt(a + i), true);
  bus.load(a, mem);
}
/** Schreibzugriffe ins RAM mitschreiben */
let w: number[] = [];
for (const [name, n] of [['write8', 1], ['write16', 2], ['write32', 4]] as const) {
  const alt = bus[name].bind(bus);
  bus[name] = (a: number, v: number): void => { alt(a, v); if (u(a) >= 0x2000_0000 && u(a) < 0x2000_3000) w.push(u(a), n, n === 4 ? u(v) : v & ((1 << (8 * n)) - 1)); };
}

/** Führt die Halbwörter `code` an BASE genau einmal aus; [1] = HardFault. */
function lauf(code: number[], s: { r: number[]; sp: number; lr: number; flags: number }): number[] {
  bus.load(BASE, code.flatMap((h) => [h & 255, h >> 8]));
  cpu.halted = null; cpu.sleeping = false; cpu.primask = false;
  cpu.active.length = 0; cpu.frames.length = 0; cpu.pending.clear();
  cpu.r.set(s.r); cpu.r[13] = s.sp; cpu.r[14] = s.lr; cpu.pc = BASE;
  cpu.n = (s.flags & 8) !== 0; cpu.z = (s.flags & 4) !== 0; cpu.c = (s.flags & 2) !== 0; cpu.v = (s.flags & 1) !== 0;
  w = [];
  cpu.step();
  const fehler = cpu.active.length > 0 || cpu.halted !== null;
  const out = fehler ? [1] : [...cpu.r.subarray(0, 15), cpu.pc, cpu.apsr, w.length / 3, ...w];
  if (fehler) bus.load(0x2000_0000, RAM);                          // auch den Ausnahme-Stackframe entfernen
  else for (let i = 0; i < w.length; i += 3) bus.load(w[i], RAM.subarray(w[i] - 0x2000_0000, w[i] - 0x2000_0000 + w[i + 1]));
  bus.load(BASE, FLASH.subarray(0x1000, 0x1004));
  return out;
}
const fnv = (h: number, words: number[]): number => { for (const x of words) h = u(Math.imul(h ^ x, 16777619)); return h; };
const geprueft = (op: number): boolean => (op >> 8) !== 0xdf && (op >> 8) !== 0xbe;   // SVC und BKPT: eigene Tests

test('Alle 16-Bit-Befehle wie im unabhängigen Emulator (je Befehl mehrere Startwerte: Register, Flags, PC, Speicher)', () => {
  if (process.env.OP) {
    const op = parseInt(process.env.OP, 16);
    for (let v = 0; v < soll.varianten; v++) console.log(op.toString(16), 'v' + v + ':', lauf([op], start(op, v)).map((x) => x.toString(16)).join(' '));
  }
  assert.equal(soll.bloecke.length, (0xe800 / 16) * 8);
  const falsch: string[] = [];
  for (let b = 0; b < 0xe800; b += 16) {
    let h = 2166136261;
    for (let op = b; op < b + 16; op++) if (geprueft(op)) for (let v = 0; v < soll.varianten; v++) h = fnv(h, lauf([op], start(op, v)));
    if (h.toString(16).padStart(8, '0') !== soll.bloecke.slice((b / 16) * 8, (b / 16) * 8 + 8)) falsch.push('0x' + b.toString(16).padStart(4, '0'));
  }
  assert.deepEqual(falsch, [], 'abweichende Blöcke (je 16 Befehle)');
});

test('BL: Sprungziel und LR wie im unabhängigen Emulator', () => {
  let h = 2166136261;
  for (let i = 0; i < soll.blFaelle; i++) {
    const s = xs(u(Math.imul(i, 2654435761) + 12345) || 1);
    const r = lauf([0xf000 | (s & 0x7ff), 0xd000 | ((s >>> 11) & 0x2fff)], { r: new Array(13).fill(0), sp: 0x2000_1000, lr: 0, flags: 0 });
    h = fnv(h, [r[14], r[15]]);
  }
  assert.equal(h.toString(16).padStart(8, '0'), soll.bl);
});
