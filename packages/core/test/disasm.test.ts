import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  disassembleThumb, parseElfSymbols, findFunction, demangle, listFunction,
  createStm32c031Bus, loadStm32c031Elf,
} from '../src/index.ts';

const dis = (op: number, addr = 0x08000100, second = 0) =>
  disassembleThumb((a) => (a === addr ? op : second), addr);

test('Disassembler: häufige 16-Bit-Befehle', () => {
  assert.equal(dis(0x2101).text, 'movs r1, #1');
  assert.equal(dis(0x4770).text, 'bx lr');
  assert.equal(dis(0xb510).text, 'push {r4, lr}');
  assert.equal(dis(0xbd10).text, 'pop {r4, pc}');
  assert.equal(dis(0x6a1a).text, 'ldr r2, [r3, #0x20]');
  assert.equal(dis(0x4252).text, 'rsbs r2, r2, #0');
  assert.equal(dis(0xbf30).text, 'wfi');
  assert.equal(dis(0xb672).text, 'cpsid i');
  assert.equal(dis(0xb085).text, 'sub sp, sp, #0x14');
});

test('Disassembler: Sprünge berechnen das Ziel', () => {
  const b = dis(0xe7fe, 0x08000100);
  assert.equal(b.text, 'b 0x8000100');
  assert.equal(b.target, 0x08000100);
  const ne = dis(0xd1fc, 0x08000100);
  assert.equal(ne.text, 'bne 0x80000fc');
});

test('Disassembler: 32-Bit-Befehle BL, MRS, MSR, DSB', () => {
  // bl +0x20 von 0x08000100
  const bl = disassembleThumb((a) => (a === 0x08000100 ? 0xf000 : 0xf810), 0x08000100);
  assert.equal(bl.size, 4);
  assert.equal(bl.isCall, true);
  assert.equal(bl.target, 0x08000100 + 4 + 0x20);
  assert.equal(bl.hex, 'f000 f810');
  assert.equal(disassembleThumb((a) => (a === 0 ? 0xf3ef : 0x8310), 0).text, 'mrs r3, primask');
  assert.equal(disassembleThumb((a) => (a === 0 ? 0xf383 : 0x8810), 0).text, 'msr primask, r3');
  assert.equal(disassembleThumb((a) => (a === 0 ? 0xf3bf : 0x8f4f), 0).text, 'dsb sy');
});

test('Entmangelung einfacher C++-Namen', () => {
  assert.equal(demangle('_Z7premainv'), 'premain()');
  assert.equal(demangle('_Z3fooij'), 'foo(int, unsigned)');
  assert.equal(demangle('loop'), 'loop');
});

for (const fx of ['nucleo-c031c6-blink.elf', 'nucleo-c031c6-pa5.elf']) {
  test(`ELF-Symbole und Listing (${fx})`, () => {
    const bytes = new Uint8Array(readFileSync(new URL(`./fixtures/${fx}`, import.meta.url)));
    const sym = parseElfSymbols(bytes);
    const names = sym.functions.map((f) => f.name);
    for (const n of ['setup', 'loop', 'main', 'digitalWrite']) assert.ok(names.includes(n), n);
    const loop = sym.functions.find((f) => f.name === 'loop')!;
    assert.equal(findFunction(sym.functions, loop.address)?.name, 'loop');
    assert.equal(findFunction(sym.functions, loop.address + 2)?.name, 'loop');

    const bus = createStm32c031Bus();
    loadStm32c031Elf(bus, bytes);
    const list = listFunction((a) => bus.read16(a), sym, loop);
    assert.equal(list.name, 'loop');
    assert.ok(list.lines.length > 3);
    // loop() ruft digitalWrite und delay auf: die Namen stehen als Kommentar am bl
    const calls = list.lines.filter((l) => l.text.startsWith('bl ')).map((l) => l.comment);
    assert.ok(calls.some((c) => c?.includes('digitalWrite')), calls.join());
    if (fx.includes('blink')) assert.ok(calls.some((c) => c?.includes('delay')), calls.join());
  });
}

test('Kein Absturz bei ELF ohne Symboltabelle', () => {
  const s = parseElfSymbols(new Uint8Array(100));
  assert.deepEqual(s.functions, []);
});

test('Alle 16-Bit-Befehle und 16 384 Sprünge mit BL: Text unverändert gegenüber dem mit Capstone verglichenen Stand (seit 0.27.0)', () => {
  // Am 23.12.2026 mit Capstone 5 (Thumb, Cortex-M) verglichen: 139 120 Befehle, bei gültigen Befehlen des Cortex-M0+ nur andere
  // Schreibweisen (bhs/bcs, blo/bcc, `add r0, sp, r0`/`add r0, sp`, apsr_nzcvq/apsr). Ändert sich die Prüfsumme, neu vergleichen.
  const A = 0x0800_0100, h = createHash('sha256');
  const lies = (a: number, b: number): string => { const r = disassembleThumb((x) => (x === A ? a : b), A); return `${r.size} ${r.text} ${r.target ?? ''}\n`; };
  for (let a = 0; a < 0xe800; a++) h.update(lies(a, 0xbf00));
  for (let k = 0; k < 16_384; k++) h.update(lies(0xf000 | (Math.imul(k, 2053) & 0x7ff), 0xd000 | (Math.imul(k, 7919) & 0x2fff)));
  assert.equal(h.digest('hex').slice(0, 24), 'd302de823e217030a2cf80a7');
});
