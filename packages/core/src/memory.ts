/**
 * Speicher- und Stack-Ansicht für den Debugger (nur lesend, ohne Nebenwirkungen auf Geräte).
 *
 * Der Stack wird aus dem RAM „gedeutet“: Der Emulator kennt keine Aufrufrahmen, deshalb werden
 * Rücksprungadressen daran erkannt, dass direkt davor ein BL/BLX steht. Das ist eine gute, aber
 * keine absolut sichere Heuristik – die Oberfläche weist darauf hin.
 */
import type { Bus } from './bus.ts';
import { STM32C031 } from './bus.ts';
import type { CortexM0Plus } from './cpu.ts';
import { disassembleThumb } from './disasm.ts';
import { findFunction, findObject, type ElfSymbols } from './elf-symbols.ts';
import { exceptionName } from './pipeline-types.ts';

const hex8 = (n: number): string => '0x' + (n >>> 0).toString(16).padStart(8, '0');

// ------------------------------------------------------------------ Speicherfenster

export interface MemoryRange {
  name: string;
  address: number;
  size: number;
  kind: 'function' | 'variable';
}

export interface MemoryWindow {
  /** auf 16 Byte ausgerichtete Startadresse */
  base: number;
  length: number;
  /** Name des Speicherbereichs an `base` („Flash“, „SRAM“ …) oder null, wenn nicht abgebildet */
  region: string | null;
  /** Bytewerte 0..255; -1 = nicht lesbar (nicht abgebildet oder Peripherie) */
  bytes: number[];
  /** Funktionen bzw. Variablen, die das Fenster berühren */
  ranges: MemoryRange[];
}

export function readMemoryWindow(bus: Bus, base: number, length: number, symbols?: ElfSymbols): MemoryWindow {
  const len = Math.max(16, Math.min(1024, Math.ceil(length / 16) * 16));
  const b = ((base >>> 0) & ~15) >>> 0;
  const bytes: number[] = [];
  for (let i = 0; i < len; i++) bytes.push(b + i > 0xffff_ffff ? -1 : bus.peek8(b + i));
  const ranges: MemoryRange[] = [];
  const end = b + len;
  if (symbols) {
    for (const f of symbols.functions) {
      const size = f.size || 2;
      if (f.address < end && f.address + size > b) ranges.push({ name: f.name, address: f.address, size, kind: 'function' });
    }
    for (const o of symbols.objects ?? []) {
      if (o.address < end && o.address + o.size > b) ranges.push({ name: o.name, address: o.address, size: o.size, kind: 'variable' });
    }
  }
  return { base: b, length: len, region: bus.regionName(b), bytes, ranges: ranges.slice(0, 200) };
}

// ------------------------------------------------------------------ Variablen

export interface VariableView {
  name: string;
  address: number;
  size: number;
  /** bis zu 16 Bytes */
  bytes: number[];
  /** Wert bei Größe 1, 2 oder 4 (unsigned, Little Endian), sonst null */
  value: number | null;
}

/** Globale/statische Variablen im SRAM mit aktuellem Wert. */
export function buildVariables(bus: Bus, symbols: ElfSymbols): VariableView[] {
  const out: VariableView[] = [];
  const lo = STM32C031.RAM_BASE;
  const hi = STM32C031.RAM_BASE + STM32C031.RAM_SIZE;
  for (const o of symbols.objects ?? []) {
    if (o.address < lo || o.address >= hi) continue;
    const n = Math.min(o.size, 16);
    const bytes: number[] = [];
    for (let i = 0; i < n; i++) bytes.push(bus.peek8(o.address + i));
    let value: number | null = null;
    if ((o.size === 1 || o.size === 2 || o.size === 4) && bytes.every((x) => x >= 0)) {
      value = 0;
      for (let i = o.size - 1; i >= 0; i--) value = value * 256 + bytes[i];
    }
    out.push({ name: o.name, address: o.address, size: o.size, bytes, value });
    if (out.length >= 300) break;
  }
  return out;
}

// ------------------------------------------------------------------ Stack

export type StackWordKind = 'return' | 'code' | 'ram' | 'frame' | 'excret' | 'data';

export interface StackWord {
  address: number;
  /** Abstand zum SP in Byte (0 = oberstes Wort, auf das SP zeigt) */
  offset: number;
  value: number;
  kind: StackWordKind;
  /** kurze Deutung, z. B. „Rücksprung nach main+12“ */
  label: string;
  /** Index des Ausnahme-Frames, zu dem das Wort gehört (sonst undefined) */
  frame?: number;
  /** Feld im Ausnahme-Frame: R0, R1, R2, R3, R12, LR, PC oder xPSR */
  field?: string;
}

export interface CallEntry {
  /** z. B. „main+12“ oder „0x08000123“ */
  where: string;
  address: number;
  source: 'pc' | 'lr' | 'stack' | 'exception';
  text: string;
}

export interface StackView {
  /** Stack-Anfang (höchste Adresse, Wert von `_estack`) */
  top: number;
  sp: number;
  /** belegte Bytes (top − sp) */
  usedBytes: number;
  /** tiefster beobachteter SP (Näherung: nur zwischen Rechenschritten gemessen), sonst null */
  deepestSp: number | null;
  /** Ende der globalen Variablen/des Heaps (`_end`), falls bekannt */
  dataEnd: number | null;
  /** Platz zwischen Variablen-Ende und SP, falls bekannt */
  freeBytes: number | null;
  ramBase: number;
  ramEnd: number;
  state: 'ok' | 'empty' | 'overflow' | 'outside';
  words: StackWord[];
  /** true, wenn tiefere (weiter vom SP entfernte) Wörter nicht aufgelistet sind */
  truncated: boolean;
  calls: CallEntry[];
}

const FRAME_NAMES = ['R0', 'R1', 'R2', 'R3', 'R12', 'LR', 'PC', 'xPSR'];
const MAX_WORDS = 128;

function peek32(bus: Bus, addr: number): number | null {
  let v = 0;
  for (let i = 3; i >= 0; i--) {
    const b = bus.peek8(addr + i);
    if (b < 0) return null;
    v = v * 256 + b;
  }
  return v >>> 0;
}

function sym(symbols: ElfSymbols, addr: number): string {
  const f = findFunction(symbols.functions, addr & ~1);
  if (!f) return hex8(addr);
  const off = (addr & ~1) - f.address;
  return off ? `${f.name}+${off}` : f.name;
}

/** Odd, im Flash und direkt davor steht ein BL/BLX → sehr wahrscheinlich eine Rücksprungadresse. */
export function isReturnAddress(bus: Bus, symbols: ElfSymbols, v: number): boolean {
  if (!(v & 1)) return false;
  const a = v - 1;
  if (a < STM32C031.FLASH_BASE || a >= STM32C031.FLASH_BASE + STM32C031.FLASH_SIZE) return false;
  if (!findFunction(symbols.functions, a - 2)) return false;
  const r16 = (x: number) => bus.read16(x);
  try {
    if (a - 4 >= STM32C031.FLASH_BASE) {
      const d = disassembleThumb(r16, a - 4);
      if (d.size === 4 && d.isCall) return true;
    }
    const d2 = disassembleThumb(r16, a - 2);
    if (d2.size === 2 && d2.isCall) return true;
  } catch {
    /* nicht dekodierbar → keine Rücksprungadresse */
  }
  return false;
}

/** Rücksprungadressen auf dem Stack von `from` (innen) bis vor `to`, höchstens `max` (seit 0.28.0, für den Absturz-Hinweis).
 *  `>>> 0`: Steht der Stackzeiger am Ende des Adressraums, wäre der Anfang sonst negativ und die Suche dauerte über 10 s. */
export function stackReturns(bus: Bus, symbols: ElfSymbols, from: number, to: number, max = 32): number[] {
  const out: number[] = [];
  for (let a = ((from + 3) & ~3) >>> 0; a < to && out.length < max; a += 4) {
    const v = peek32(bus, a);
    if (v !== null && isReturnAddress(bus, symbols, v)) out.push(v);
  }
  return out;
}

export function buildStackView(bus: Bus, cpu: CortexM0Plus, symbols: ElfSymbols, deepestSp: number | null = null): StackView {
  const ramBase = STM32C031.RAM_BASE;
  const ramEnd = STM32C031.RAM_BASE + STM32C031.RAM_SIZE;
  const est = symbols.markers?._estack;
  const top = est !== undefined && est > ramBase && est <= ramEnd ? est >>> 0 : ramEnd;
  const sp = cpu.sp >>> 0;
  const m = symbols.markers ?? {};
  let dataEnd: number | null = m._end ?? m._ebss ?? null;
  if (dataEnd === null) {
    for (const o of symbols.objects ?? []) if (o.address >= ramBase && o.address < ramEnd) dataEnd = Math.max(dataEnd ?? 0, o.address + o.size);
  }
  if (dataEnd !== null && (dataEnd < ramBase || dataEnd > top)) dataEnd = null;

  const base: Omit<StackView, 'state' | 'words' | 'truncated' | 'calls'> = {
    top, sp, usedBytes: Math.max(0, top - sp), deepestSp, dataEnd,
    freeBytes: dataEnd !== null ? sp - dataEnd : null, ramBase, ramEnd,
  };

  const calls: CallEntry[] = [{ where: sym(symbols, cpu.pc), address: cpu.pc, source: 'pc', text: 'aktueller Befehl (PC)' }];

  if (sp < ramBase || sp > top || (sp & 3)) return { ...base, state: 'outside', words: [], truncated: false, calls };

  // --- Wörter einlesen und deuten
  const total = (top - sp) / 4;
  const frameOf = new Map<number, { frame: number; k: number }>();
  cpu.frames.forEach((f, i) => {
    for (let k = 0; k < 8; k++) frameOf.set(f + 4 * k, { frame: i, k });
  });
  const classify = (address: number, value: number): StackWord => {
    const offset = address - sp;
    const fr = frameOf.get(address);
    if (fr) {
      const exc = exceptionName(cpu.active[fr.frame]);
      const nm = FRAME_NAMES[fr.k];
      let label = `Ausnahme-Frame (${exc}): ${nm}`;
      if (fr.k === 6) label += ` – unterbrochen bei ${sym(symbols, value)}`;
      else if (fr.k === 5 && isReturnAddress(bus, symbols, value)) label += ` – Rücksprung nach ${sym(symbols, value)}`;
      else if (fr.k === 7) label += ' (Flags und Ausnahmenummer)';
      return { address, offset, value, kind: 'frame', label, frame: fr.frame, field: nm };
    }
    if (value >= 0xffff_fff0) return { address, offset, value, kind: 'excret', label: 'EXC_RETURN (Rücksprung aus Ausnahme)' };
    if (isReturnAddress(bus, symbols, value)) return { address, offset, value, kind: 'return', label: `Rücksprung nach ${sym(symbols, value)}` };
    if (value >= STM32C031.FLASH_BASE && value < STM32C031.FLASH_BASE + STM32C031.FLASH_SIZE) {
      const f = findFunction(symbols.functions, value & ~1);
      if (f) return { address, offset, value, kind: 'code', label: `Zeiger auf Code ${sym(symbols, value)}` };
      const o = findObject(symbols.objects ?? [], value);
      return { address, offset, value, kind: 'code', label: o ? `Zeiger auf Konstante ${o.name}` : 'Zeiger ins Flash' };
    }
    if (value >= ramBase && value < ramEnd) {
      if (value >= sp && value < top) return { address, offset, value, kind: 'ram', label: `Zeiger in den Stack (SP+${value - sp})` };
      const o = findObject(symbols.objects ?? [], value);
      const label = o ? `Zeiger auf ${o.name}${value > o.address ? '+' + (value - o.address) : ''}` : 'Zeiger auf RAM';
      return { address, offset, value, kind: 'ram', label };
    }
    return { address, offset, value, kind: 'data', label: '' };
  };

  const words: StackWord[] = [];
  const stackRets: Array<{ addr: number; w: StackWord }> = [];
  for (let i = 0; i < total; i++) {
    const address = sp + 4 * i;
    const v = peek32(bus, address);
    if (v === null) break;
    const w = classify(address, v);
    if (words.length < MAX_WORDS) words.push(w);
    if (w.kind === 'return') stackRets.push({ addr: address, w });
    else if (w.kind === 'frame' && w.field === 'PC') stackRets.push({ addr: address, w });
  }

  // --- Aufrufkette aus dem Stack rekonstruieren
  const lr = cpu.lr >>> 0;
  const pcFn = findFunction(symbols.functions, cpu.pc);
  const firstRet = stackRets.find((r) => r.w.kind === 'return');
  if (!cpu.handlerMode && isReturnAddress(bus, symbols, lr) && lr !== firstRet?.w.value) {
    const lf = findFunction(symbols.functions, lr - 1);
    if (!pcFn || lf !== pcFn) {
      calls.push({ where: sym(symbols, lr), address: lr, source: 'lr', text: 'Rücksprung laut LR (Funktion hat LR noch nicht gerettet)' });
    }
  }
  for (const r of stackRets) {
    if (r.w.kind === 'frame') {
      calls.push({
        where: sym(symbols, r.w.value), address: r.w.value, source: 'exception',
        text: `unterbrochen von Ausnahme ${exceptionName(cpu.active[r.w.frame ?? 0])}`,
      });
    } else {
      calls.push({ where: sym(symbols, r.w.value), address: r.w.value, source: 'stack', text: `Rücksprung, gerettet bei SP+${r.addr - sp}` });
    }
    if (calls.length >= 24) break;
  }

  const state: StackView['state'] = top === sp ? 'empty' : dataEnd !== null && sp < dataEnd ? 'overflow' : 'ok';
  return { ...base, state, words, truncated: total > MAX_WORDS, calls };
}
