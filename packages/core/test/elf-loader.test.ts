import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CortexM0Plus, createStm32c031Bus } from '../src/index.ts';
import { ElfLoadError, loadStm32c031Elf } from '../src/elf-loader.ts';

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
