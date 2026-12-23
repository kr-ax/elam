/**
 * Hinweis „Abgestürzt“ (seit 0.28.0): deutet einen HardFault so, dass Schüler den Fehler im eigenen Programm finden.
 * Aufgerufen, solange die Register noch den Stand des Fehlers haben (`cpu.onFault`). Die Texte baut die Oberfläche (crashview.ts).
 *
 * Grenzen: Der Ort ist die Stelle, an der es knallt – die Ursache (z. B. ein zu großer Array-Index) kann davor liegen.
 * Die Aufrufkette wird wie in der Stack-Ansicht aus Rücksprungadressen erraten. Zeilennummern gibt es nicht:
 * PlatformIO und Arduino IDE bauen ohne Debug-Informationen.
 */
import {
  STM32C031, findFunction, functionName, isReturnAddress, stackReturns, type Bus, type CortexM0Plus, type CpuFault, type ElfFunction, type ElfSymbols,
} from '@m0plus/core';

export type CrashKind =
  | 'memory'    // Zugriff auf eine Adresse ohne Speicher
  | 'align'     // Adresse nicht durch die Zugriffsbreite teilbar
  | 'jump'      // Sprung an eine Stelle ohne Programm
  | 'stack'     // Stack voll
  | 'opcode'    // kein gültiger Befehl
  | 'missing';  // gibt es auf dem Controller, aber nicht in ELAM

export type CrashCause =
  | 'index'      // Array-Index zu groß
  | 'smash'      // Array-Index zu groß, Stack überschrieben
  | 'recursion'  // Funktion ruft sich endlos selbst auf
  | 'local'      // lokales Array zu groß
  | 'callback'   // Funktionszeiger ohne Wert
  | 'pointer'    // Zeiger ohne Wert
  | 'cast'       // Zeiger in einen anderen Datentyp umgewandelt
  | 'board'      // Programm für einen anderen Controller gebaut
  | 'elam';      // auf der Platine kein Fehler

export interface CrashInfo {
  kind: CrashKind;
  cause: CrashCause;
  /** Aufrufkette ohne Klammern, eigene Funktion zuerst, z. B. ['loop', '…', 'String::concat']; '…' = ausgelassen; leer = unbekannt */
  chain: string[];
  /** Zugriffsadresse oder Sprungziel */
  address: number;
  /** Zugriffsbreite in Byte bei 'align', sonst 0 */
  width: number;
  /** Name des Bausteins bei 'missing', z. B. „IWDG“, sonst leer */
  part: string;
  /** Befehl, an dem es passiert ist, und der Anfang seiner Funktion (für die Assembler-Ansicht); func = null: in keiner Funktion */
  pc: number;
  func: number | null;
  /** Takt des Absturzes */
  cycle: number;
}

/** Vorhanden auf dem STM32C031 (RM0490 Tabelle 3, PM0223 Kapitel 4), aber in ELAM nicht nachgebildet: [Anfang, Ende, Name] */
const MISSING: ReadonlyArray<readonly [number, number, string]> = [
  [0x4000_2800, 0x4000_2bff, 'RTC'], [0x4000_2c00, 0x4000_2fff, 'WWDG'], [0x4000_3000, 0x4000_33ff, 'IWDG'], [0x4000_7000, 0x4000_73ff, 'PWR'],
  [0x4001_5800, 0x4001_5bff, 'DBG'], [0x4002_0000, 0x4002_03ff, 'DMA1'], [0x4002_0800, 0x4002_0bff, 'DMAMUX'],
  [0xe000_1000, 0xe000_1fff, 'DWT'], [0xe000_2000, 0xe000_2fff, 'BPU'], [0xe000_ed00, 0xe000_ed8f, 'SCB'], [0xe000_ed90, 0xe000_edef, 'MPU'],
  [0x1fff_0000, 0x1fff_17ff, 'System memory'], [0x1fff_7000, 0x1fff_73ff, 'OTP'], [0x1fff_7800, 0x1fff_787f, 'Option bytes'],
];

/** Freie C++-Funktionen des STM32duino-Kerns und der Servo-Bibliothek; alle anderen gelten als selbst geschrieben */
const CORE_FUNCTIONS = new Set(['premain', 'get_timer_index', 'attachInterrupt', 'detachInterrupt', 'stm32_interrupt_enable', 'stm32_interrupt_disable',
  'map', 'tone', 'noTone', 'tonePeriodElapsedCallback', 'Servo_PeriodElapsedCallback', 'serialEventRun', 'makeWord', 'pulseIn', 'pulseInLong', 'shiftIn', 'shiftOut']);

const name = (f: ElfFunction): string => functionName(f.rawName);

/** Im Sketch geschrieben? C-Funktionen kommen aus HAL und Bibliotheken, Methoden meist auch (dann steht die Aufrufkette dabei). */
const isOwn = (f: ElfFunction): boolean => /^(setup|loop)$/.test(f.rawName) || (/^_Z[LZ]?\d/.test(f.rawName) && !CORE_FUNCTIONS.has(name(f)));

const opcodeAt = (bus: Bus, pc: number): number => bus.peek8(pc) | (bus.peek8(pc + 1) << 8);
/** Anfangswert des Stackzeigers aus der Vektortabelle: Der Linker setzt ihn auf das Ende des RAM, daran erkennt man den Controller */
const initialSp = (bus: Bus): number => (opcodeAt(bus, STM32C031.FLASH_BASE) | (opcodeAt(bus, STM32C031.FLASH_BASE + 2) << 16)) >>> 0;
/** Zugriffsbreite des Lade- oder Speicherbefehls: 2 bei STRH, LDRH, LDRSH, sonst 4 */
const accessWidth = (op: number): number => ((op & 0xf000) === 0x8000 || [0x5200, 0x5a00, 0x5e00].includes(op & 0xfe00) ? 2 : 4);
/** Rückkehr aus einer Funktion (POP {…, PC} oder BX LR)? Sonst ein Aufruf über einen Zeiger */
const isReturn = (op: number): boolean => (op & 0xff00) === 0xbd00 || op === 0x4770;

export function describeCrash(fault: CpuFault, cpu: CortexM0Plus, bus: Bus, symbols: ElfSymbols, deepestSp: number | null): CrashInfo {
  const RAM = STM32C031.RAM_BASE, RAM_END = RAM + STM32C031.RAM_SIZE;
  const at = (a: number): ElfFunction | undefined => findFunction(symbols.functions, a >>> 0);
  let { kind, address, pc } = fault;
  // Das Programm steht außerhalb jeder Funktion (z. B. im RAM): Der Fehler ist der Sprung dorthin
  if (kind !== 'jump' && kind !== 'stacking' && symbols.functions.length > 0 && !at(pc)) { kind = 'jump'; address = fault.jumpTo; pc = fault.jumpFrom; }
  const here = at(pc);

  // Aufrufkette von innen nach außen. Im Handler nur bis zum Ausnahme-Frame: Was darunter liegt, wurde unterbrochen, nicht aufgerufen.
  const marks = symbols.markers ?? {}, sp = cpu.sp >>> 0;
  const top = cpu.frames[cpu.frames.length - 1] ?? (marks._estack && marks._estack <= RAM_END ? marks._estack : RAM_END);
  const lr = cpu.lr >>> 0;
  const returns = [...(isReturnAddress(bus, symbols, lr) ? [lr] : []), ...stackReturns(bus, symbols, Math.max(sp, RAM), top)];
  const funcs = here ? [here] : [];
  const count = new Map<ElfFunction, number>();
  for (const v of returns) {
    const f = at(v - 3);
    if (!f) continue;
    count.set(f, (count.get(f) ?? 0) + 1);
    if (f !== funcs[funcs.length - 1]) funcs.push(f);
  }
  const own = funcs.findIndex(isOwn);
  const chain = !here ? [] : own > 0 ? [name(funcs[own]!), ...(own > 1 ? ['…'] : []), name(here)] : [name(here)];

  const base = { chain, address: address >>> 0, width: 0, part: '', pc: pc >>> 0, func: here ? here.address : null, cycle: cpu.cycles };
  // Angesprungen wird von diesen Bereichen nur der Bootloader im System memory
  const missing = kind === 'unmapped' || (kind === 'jump' && address >>> 16 === 0x1fff) ? MISSING.find(([a, b]) => address >= a && address <= b) : undefined;
  if (missing) return { ...base, kind: 'missing', cause: initialSp(bus) === RAM_END ? 'elam' : 'board', part: missing[2] };
  // Der Stack beginnt außerhalb des RAM: Schon der erste Zugriff darauf geht schief
  const foreign = initialSp(bus) > RAM_END || initialSp(bus) <= RAM;

  // Stack voll: SP liegt in den globalen Variablen oder unter dem RAM (nur Haupt-Stack: Ein RTOS legt eigene Stacks zwischen die Variablen)
  const floor = marks._end ?? marks._ebss ?? RAM;
  const belowRam = kind === 'unmapped' && address < RAM && address >= RAM - STM32C031.RAM_SIZE && sp < RAM + 0x400;
  if (!foreign && (kind === 'stacking' || belowRam || ((cpu.control & 2) === 0 && (sp < floor || (deepestSp !== null && deepestSp < floor))))) {
    return { ...base, kind: 'stack', cause: Math.max(0, ...count.values()) >= 4 ? 'recursion' : 'local' };
  }
  switch (kind) {
    case 'jump': return { ...base, kind: 'jump', cause: foreign ? 'board' : isReturn(opcodeAt(bus, pc)) ? 'smash' : 'callback' };
    case 'unaligned': return { ...base, kind: 'align', cause: foreign ? 'board' : 'cast', width: accessWidth(opcodeAt(bus, pc)) };
    // UDF: Der Compiler setzt diesen Befehl hinter einen Zugriff, dessen Zeiger sicher 0 ist. Andere stehen nur in Programmen
    // für größere Kerne (Cortex-M3, M4 …)
    case 'undefined': return { ...base, kind: 'opcode', cause: (fault.opcode & 0xff00) === 0xde00 && !foreign ? 'pointer' : 'board' };
    default: return { ...base, kind: 'memory', cause: foreign ? 'board' : address >= RAM - 0x10_0000 && address < RAM + 0x10_0000 ? 'index' : 'pointer' };
  }
}
