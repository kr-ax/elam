/**
 * Erzeugt die Disassembly-Liste einer Funktion für die Debug-Ansicht.
 */
import { disassembleThumb } from './disasm.ts';
import { findFunction, type ElfFunction, type ElfSymbols } from './elf-symbols.ts';

export interface ListingLine {
  address: number;
  hex: string;
  /** Mnemonic + Operanden bzw. `.word 0x…` für Daten */
  text: string;
  /** Erklärung, z. B. Name des Sprungziels oder Wert eines Literals */
  comment?: string;
  /** true = Literal-Daten statt Befehl */
  data?: boolean;
}

export interface FunctionListing {
  name: string;
  address: number;
  size: number;
  lines: ListingLine[];
}

const hex8 = (n: number) => '0x' + (n >>> 0).toString(16).padStart(8, '0');

function symbolize(symbols: ElfSymbols, addr: number): string | undefined {
  const f = findFunction(symbols.functions, addr);
  if (!f) return undefined;
  const off = addr - f.address;
  return off === 0 ? f.name : `${f.name}+${off}`;
}

function inData(symbols: ElfSymbols, addr: number): boolean {
  for (const [a, b] of symbols.dataRanges) if (addr >= a && addr < b) return true;
  return false;
}

/** Bytes pro Funktion, falls die Symboltabelle keine Größe nennt: bis zur nächsten Funktion, höchstens 4 KiB. */
function extent(symbols: ElfSymbols, fn: ElfFunction): number {
  if (fn.size > 0) return fn.size;
  const next = symbols.functions.find((f) => f.address > fn.address);
  return Math.min(next ? next.address - fn.address : 256, 4096);
}

export function listFunction(read16: (addr: number) => number, symbols: ElfSymbols, fn: ElfFunction): FunctionListing {
  const size = extent(symbols, fn);
  const end = fn.address + size;
  const lines: ListingLine[] = [];
  let a = fn.address;
  while (a < end) {
    if (inData(symbols, a)) {
      if (a % 4 === 0 && a + 4 <= end) {
        const v = ((read16(a + 2) << 16) | read16(a)) >>> 0;
        const sym = symbolize(symbols, v & ~1);
        lines.push({ address: a, hex: v.toString(16).padStart(8, '0'), text: `.word ${hex8(v)}`, comment: sym ? `<${sym}>` : undefined, data: true });
        a += 4;
      } else {
        const v = read16(a);
        lines.push({ address: a, hex: v.toString(16).padStart(4, '0'), text: `.short 0x${v.toString(16)}`, data: true });
        a += 2;
      }
      continue;
    }
    let d;
    try {
      d = disassembleThumb(read16, a);
    } catch {
      break; // Adresse nicht lesbar
    }
    let comment: string | undefined;
    if (d.target !== undefined) {
      const s = symbolize(symbols, d.target);
      if (s) comment = `<${s}>`;
    } else if (d.literalAddress !== undefined) {
      try {
        const v = ((read16(d.literalAddress + 2) << 16) | read16(d.literalAddress)) >>> 0;
        const s = symbolize(symbols, v & ~1);
        comment = s ? `= ${hex8(v)} <${s}>` : `= ${hex8(v)}`;
      } catch { /* Literal nicht lesbar */ }
    }
    lines.push({ address: a, hex: d.hex, text: d.text, comment });
    a += d.size;
  }
  return { name: fn.name, address: fn.address, size, lines };
}
