import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CortexM0Plus, createStm32c031Bus } from '../src/index.ts';
import { ElfLoadError, loadStm32c031Elf } from '../src/elf-loader.ts';
import { parseElfSymbols } from '../src/elf-symbols.ts';

const FLASH = 0x0800_0000;
const RAM = 0x2000_0000;

interface FixtureSegment {
  vaddr: number;
  paddr: number;
  data: Uint8Array;
  memSize?: number;
}

function makeElf(segments: FixtureSegment[], entry = FLASH + 0x100): Uint8Array {
  const phoff = 52;
  const phsize = 32;
  const payloadOffset = Math.ceil((phoff + phsize * segments.length) / 16) * 16;
  const payloadBytes = segments.reduce((n, segment) => n + segment.data.length, 0);
  const bytes = new Uint8Array(payloadOffset + payloadBytes);
  const view = new DataView(bytes.buffer);

  bytes.set([0x7f, 0x45, 0x4c, 0x46, 1, 1, 1], 0); // ELF32, LE, Version 1
  view.setUint16(16, 2, true); // ET_EXEC
  view.setUint16(18, 40, true); // EM_ARM
  view.setUint32(20, 1, true);
  view.setUint32(24, entry, true);
  view.setUint32(28, phoff, true);
  view.setUint16(40, 52, true);
  view.setUint16(42, phsize, true);
  view.setUint16(44, segments.length, true);

  let fileOffset = payloadOffset;
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const ph = phoff + i * phsize;
    view.setUint32(ph, 1, true); // PT_LOAD
    view.setUint32(ph + 4, fileOffset, true);
    view.setUint32(ph + 8, segment.vaddr, true);
    view.setUint32(ph + 12, segment.paddr, true);
    view.setUint32(ph + 16, segment.data.length, true);
    view.setUint32(ph + 20, segment.memSize ?? segment.data.length, true);
    view.setUint32(ph + 24, 5, true); // R-X
    view.setUint32(ph + 28, 4, true);
    bytes.set(segment.data, fileOffset);
    fileOffset += segment.data.length;
  }
  return bytes;
}

test('ELF32-ARM-PT_LOAD wird nach Flash geladen und Vektortabelle startet die CPU', () => {
  const bus = createStm32c031Bus();
  const vectors = new Uint8Array(8);
  const vectorView = new DataView(vectors.buffer);
  vectorView.setUint32(0, 0x2000_3000, true);
  vectorView.setUint32(4, FLASH + 0x101, true);

  const result = loadStm32c031Elf(bus, makeElf([{ vaddr: FLASH, paddr: FLASH, data: vectors }]));
  assert.equal(result.entry, FLASH + 0x100);
  assert.equal(result.segments.length, 1);
  assert.equal(result.segments[0].loadAddress, FLASH);
  assert.equal(bus.read32(FLASH), 0x2000_3000);

  const cpu = new CortexM0Plus(bus);
  cpu.reset();
  assert.equal(cpu.sp, 0x2000_3000);
  assert.equal(cpu.pc, FLASH + 0x100);
});

test('VMA und LMA werden getrennt behandelt; BSS-Ende wird genullt', () => {
  const bus = createStm32c031Bus();
  bus.write32(RAM + 0x100, 0xaabb_ccdd);
  const image = makeElf([{
    vaddr: RAM + 0x100,
    paddr: FLASH + 0x200,
    data: Uint8Array.from([0x11, 0x22, 0x33, 0x44]),
    memSize: 6,
  }]);

  const result = loadStm32c031Elf(bus, image);
  assert.equal(result.segments[0].virtualAddress, RAM + 0x100);
  assert.equal(result.segments[0].loadAddress, FLASH + 0x200);
  assert.deepEqual([bus.read8(FLASH + 0x200), bus.read8(FLASH + 0x201), bus.read8(FLASH + 0x202), bus.read8(FLASH + 0x203)], [0x11, 0x22, 0x33, 0x44]);
  assert.equal(bus.read32(RAM + 0x100), 0xaabb_ccdd, 'initialisierte .data-Daten bleiben an ihrer LMA in Flash');
  assert.equal(bus.read16(RAM + 0x104), 0, 'BSS-Ende wird an der VMA auf null gesetzt');
});

test('fehlerhaftes ELF wird vor dem Laden abgewiesen', () => {
  const bus = createStm32c031Bus();
  const badMagic = makeElf([{ vaddr: FLASH, paddr: FLASH, data: Uint8Array.of(1, 2, 3, 4) }]);
  badMagic[0] = 0;
  assert.throws(() => loadStm32c031Elf(bus, badMagic), ElfLoadError);
  assert.equal(bus.read32(FLASH), 0xffff_ffff, 'Flash bleibt bei Parserfehler unverändert');
});

test('unzulässiges Segment verwirft die gesamte ELF-Datei vor Bus-Schreibzugriffen', () => {
  const bus = createStm32c031Bus();
  const image = makeElf([
    { vaddr: FLASH + 0x100, paddr: FLASH + 0x100, data: Uint8Array.of(1, 2, 3, 4) },
    { vaddr: 0x4000_0000, paddr: 0x4000_0000, data: Uint8Array.of(5, 6, 7, 8) },
  ]);
  assert.throws(() => loadStm32c031Elf(bus, image), /außerhalb von Flash\/RAM/);
  assert.equal(bus.read32(FLASH + 0x100), 0xffff_ffff, 'das zuvor gültige Segment wurde nicht teilweise geladen');
});

test('Beschädigte Dateien: 400× abgeschnitten oder mit falschen Bytes – der Lader meldet einen Text, der Symbolleser liefert eine Liste, nichts stürzt ab', () => {
  let seed = 8;
  const rnd = (n: number): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return Math.floor((seed >>> 8) / 0x100_0000 * n); };
  const gut = ['test-tank.elf', 'nucleo-c031c6-blink.elf', 'test-uart.elf'].map((f) => new Uint8Array(readFileSync(new URL('./fixtures/' + f, import.meta.url))));
  let geladen = 0, abgewiesen = 0;
  for (let n = 0; n < 400; n++) {
    let b = gut[rnd(3)].slice();
    const v = new DataView(b.buffer), ph = v.getUint32(28, true), sh = v.getUint32(32, true), art = rnd(6);
    if (art < 2) b = b.slice(0, rnd(art ? 200 : b.length));                            // Datei nur halb geschrieben
    else for (let k = rnd(6); k >= 0; k--) b[art === 2 ? rnd(52) : art === 3 ? ph + rnd(96) : art === 4 ? sh + rnd(b.length - sh) : rnd(b.length)] = rnd(3) ? rnd(256) : [0, 255, 127, 128][rnd(4)];
    const bus = createStm32c031Bus();
    const vorher = bus.read32(0x0800_0000);
    try { loadStm32c031Elf(bus, b); geladen++; }
    catch (e) {
      assert.ok(e instanceof ElfLoadError, String((e as Error).stack));
      assert.ok(e.message.length > 10);
      assert.equal(bus.read32(0x0800_0000), vorher, 'nichts halb geladen');
      abgewiesen++;
    }
    const s = parseElfSymbols(b);
    assert.ok(Array.isArray(s.functions) && Array.isArray(s.objects) && Array.isArray(s.dataRanges));
    for (let i = 1; i < s.functions.length; i++) assert.ok(s.functions[i - 1].address < s.functions[i].address, 'nach Adresse sortiert, keine doppelt');
  }
  assert.ok(geladen > 100 && abgewiesen > 100, `${geladen} geladen, ${abgewiesen} abgewiesen`);
});
