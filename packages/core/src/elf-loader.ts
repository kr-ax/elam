/**
 * Minimaler ELF32-LE-Loader für statisch gelinkte ARM-Firmware des STM32C031C6.
 * Lädt PT_LOAD-Dateidaten an p_paddr (LMA, falls gesetzt), bei p_paddr=0 an
 * p_vaddr. Speicherbereiche ohne Dateidaten werden an p_vaddr mit Nullen belegt.
 */
import { Bus, STM32C031 } from './bus.ts';

const ELF_HEADER_SIZE = 52;
const PROGRAM_HEADER_MIN_SIZE = 32;
const PT_LOAD = 1;
const ET_EXEC = 2;
const EM_ARM = 40;
const ZERO_CHUNK_SIZE = 4096;

export class ElfLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ElfLoadError';
  }
}

export interface LoadedElfSegment {
  readonly index: number;
  readonly virtualAddress: number;
  readonly physicalAddress: number;
  readonly loadAddress: number;
  readonly fileSize: number;
  readonly memorySize: number;
  readonly flags: number;
}

export interface LoadedStm32c031Elf {
  /** ELF-Einstiegspunkt, wie er in e_entry steht. Cortex-M-Reset nutzt die Vektortabelle. */
  readonly entry: number;
  readonly segments: readonly LoadedElfSegment[];
}

function fail(message: string): never {
  throw new ElfLoadError(message);
}

function hasRange(offset: number, length: number, total: number): boolean {
  return Number.isSafeInteger(offset) && Number.isSafeInteger(length) && offset >= 0 && length >= 0 && offset <= total && length <= total - offset;
}

function isInRange(address: number, length: number, base: number, size: number): boolean {
  return Number.isSafeInteger(address) && Number.isSafeInteger(length) && address >= base && length >= 0 && address <= base + size && length <= base + size - address;
}

function isMcuMemory(address: number, length: number): boolean {
  return (
    isInRange(address, length, 0, STM32C031.FLASH_SIZE) ||
    isInRange(address, length, STM32C031.FLASH_BASE, STM32C031.FLASH_SIZE) ||
    isInRange(address, length, STM32C031.RAM_BASE, STM32C031.RAM_SIZE)
  );
}

/** Lädt ein ELF32-Little-Endian-ARM-Executable in den STM32C031-Bus. */
export function loadStm32c031Elf(bus: Bus, input: Uint8Array): LoadedStm32c031Elf {
  const bytes = input;
  if (bytes.byteLength < ELF_HEADER_SIZE) fail('ELF-Datei ist kürzer als der ELF32-Header.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (view.getUint32(0, false) !== 0x7f454c46) fail('Ungültige ELF-Kennung.');
  if (view.getUint8(4) !== 1) fail('Nur ELF32-Dateien werden unterstützt.');
  if (view.getUint8(5) !== 1) fail('Nur Little-Endian-ELF-Dateien werden unterstützt.');
  if (view.getUint8(6) !== 1) fail('Ungültige ELF-Version in e_ident.');

  const type = view.getUint16(16, true);
  const machine = view.getUint16(18, true);
  const version = view.getUint32(20, true);
  const entry = view.getUint32(24, true);
  const programHeaderOffset = view.getUint32(28, true);
  const headerSize = view.getUint16(40, true);
  const programHeaderSize = view.getUint16(42, true);
  const programHeaderCount = view.getUint16(44, true);

  if (type !== ET_EXEC) fail(`ELF-Typ ${type} wird nicht unterstützt; erwartet wird ein statisches Executable (ET_EXEC).`);
  if (machine !== EM_ARM) fail(`ELF-Maschine ${machine} ist nicht ARM (EM_ARM).`);
  if (version !== 1) fail('Nicht unterstützte ELF-Version.');
  if (headerSize < ELF_HEADER_SIZE || headerSize > bytes.byteLength) fail('Ungültige ELF-Headergröße.');
  if (programHeaderCount === 0) fail('ELF enthält keine Program-Header.');
  if (programHeaderSize < PROGRAM_HEADER_MIN_SIZE) fail('Program-Header sind kleiner als ELF32-PHDR.');

  const tableSize = programHeaderSize * programHeaderCount;
  if (!hasRange(programHeaderOffset, tableSize, bytes.byteLength)) fail('Program-Header-Tabelle liegt außerhalb der ELF-Datei.');

  const staged: Array<{ segment: LoadedElfSegment; fileData: Uint8Array }> = [];
  for (let i = 0; i < programHeaderCount; i++) {
    const ph = programHeaderOffset + i * programHeaderSize;
    const segmentType = view.getUint32(ph, true);
    if (segmentType !== PT_LOAD) continue;

    const fileOffset = view.getUint32(ph + 4, true);
    const virtualAddress = view.getUint32(ph + 8, true);
    const physicalAddress = view.getUint32(ph + 12, true);
    const fileSize = view.getUint32(ph + 16, true);
    const memorySize = view.getUint32(ph + 20, true);
    const flags = view.getUint32(ph + 24, true);

    if (fileSize > memorySize) fail(`PT_LOAD-Segment ${i}: Dateigröße ist größer als Speichergröße.`);
    if (!hasRange(fileOffset, fileSize, bytes.byteLength)) fail(`PT_LOAD-Segment ${i}: Daten liegen außerhalb der ELF-Datei.`);
    if (!isMcuMemory(virtualAddress, memorySize)) fail(`PT_LOAD-Segment ${i}: VMA 0x${virtualAddress.toString(16)} liegt außerhalb von Flash/RAM des STM32C031C6.`);

    const loadAddress = physicalAddress !== 0 ? physicalAddress : virtualAddress;
    if (fileSize > 0 && !isMcuMemory(loadAddress, fileSize)) {
      fail(`PT_LOAD-Segment ${i}: Ladeadresse 0x${loadAddress.toString(16)} liegt außerhalb von Flash/RAM des STM32C031C6.`);
    }
    staged.push({
      segment: { index: i, virtualAddress, physicalAddress, loadAddress, fileSize, memorySize, flags },
      fileData: bytes.subarray(fileOffset, fileOffset + fileSize),
    });
  }

  if (staged.length === 0) fail('ELF enthält kein ladbares PT_LOAD-Segment.');

  // Erst nach vollständiger Struktur-/Adressprüfung schreiben, damit fehlerhafte
  // ELF-Dateien den Bus nicht teilweise verändern.
  try {
    for (const { segment, fileData } of staged) {
      if (segment.fileSize > 0) bus.load(segment.loadAddress, fileData);
      let zeroAddress = (segment.virtualAddress + segment.fileSize) >>> 0;
      let remaining = segment.memorySize - segment.fileSize;
      while (remaining > 0) {
        const count = Math.min(remaining, ZERO_CHUNK_SIZE);
        bus.load(zeroAddress, new Uint8Array(count));
        zeroAddress = (zeroAddress + count) >>> 0;
        remaining -= count;
      }
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    fail(`ELF-Segment konnte nicht in den STM32C031-Bus geladen werden: ${detail}`);
  }

  return { entry, segments: staged.map(({ segment }) => segment) };
}
