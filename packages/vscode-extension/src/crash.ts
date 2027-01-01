/**
 * Hinweis „Abgestürzt“ (seit 0.28.0): deutet einen HardFault so, dass Schüler den Fehler im eigenen Programm finden.
 * Aufgerufen, solange die Register noch den Stand des Fehlers haben (`cpu.onFault`). Die Texte baut die Oberfläche (crashview.ts).
 *
 * Grenzen: Der Ort ist die Stelle, an der es knallt – die Ursache (z. B. ein zu großer Array-Index) kann davor liegen.
 * Die Aufrufkette wird wie in der Stack-Ansicht aus Rücksprungadressen erraten. Zeilennummern gibt es nicht:
 * PlatformIO und Arduino IDE bauen ohne Debug-Informationen.
 */
import {
  EXC_IRQ_BASE, EXC_SYSTICK, STM32C031, findFunction, functionName, isReturnAddress, stackReturns, type Bus, type CortexM0Plus, type CpuFault, type ElfFunction, type ElfSymbols,
} from '@m0plus/core';

export type CrashKind =
  | 'memory'    // Zugriff auf eine Adresse ohne Speicher
  | 'align'     // Adresse nicht durch die Zugriffsbreite teilbar
  | 'jump'      // Sprung an eine Stelle ohne Programm
  | 'stack'     // Stack voll
  | 'opcode'    // kein gültiger Befehl
  | 'missing'   // gibt es auf dem Controller, aber nicht in Machinula
  | 'hang';     // Endlosschleife ohne Ausweg (seit 0.30.0)

export type CrashCause =
  | 'index'      // Array-Index zu groß
  | 'smash'      // Array-Index zu groß, Stack überschrieben
  | 'recursion'  // Funktion ruft sich endlos selbst auf
  | 'local'      // lokales Array zu groß
  | 'callback'   // Funktionszeiger ohne Wert
  | 'pointer'    // Zeiger ohne Wert
  | 'cast'       // Zeiger in einen anderen Datentyp umgewandelt
  | 'board'      // Programm für einen anderen Controller gebaut
  | 'machinula'       // auf der Platine kein Fehler
  | 'handler'    // Interrupt freigegeben, aber keine Funktion dafür
  | 'masked'     // wartet auf einen Interrupt, der mit noInterrupts() gesperrt ist (seit 0.31.0)
  | 'isrtime'    // wartet in einer Interrupt-Funktion darauf, dass Zeit vergeht: delay(), millis() (seit 0.32.0)
  | 'isrwait'    // wartet in einer Interrupt-Funktion auf eine Variable, die nur ein anderer Interrupt ändern könnte (seit 0.32.0)
  | 'storm'      // Interrupt läuft ohne Pause, sein Flag bleibt gesetzt
  | 'library';   // Bibliothek hält wegen eines falschen Werts an

export interface CrashInfo {
  kind: CrashKind;
  cause: CrashCause;
  /** Aufrufkette ohne Klammern, eigene Funktion zuerst, z. B. ['loop', '…', 'String::concat']; '…' = ausgelassen; leer = unbekannt */
  chain: string[];
  /** Zugriffsadresse oder Sprungziel */
  address: number;
  /** Zugriffsbreite in Byte bei 'align', sonst 0 */
  width: number;
  /** Name des Bausteins bei 'missing', z. B. „DMA1“, bei cause 'handler' Name des Interrupts, z. B. „TIM3“, sonst leer */
  part: string;
  /** Befehl, an dem es passiert ist, und der Anfang seiner Funktion (für die Assembler-Ansicht); func = null: in keiner Funktion */
  pc: number;
  func: number | null;
  /** Takt des Absturzes */
  cycle: number;
}

/** Vorhanden auf dem STM32C031 (RM0490 Tabelle 3, PM0223 Kapitel 4), aber in Machinula nicht nachgebildet: [Anfang, Ende, Name] */
const MISSING: ReadonlyArray<readonly [number, number, string]> = [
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

/** Interrupts des STM32C031 (RM0490 Tabelle 52); die Funktion dazu heißt <Name>_IRQHandler */
const IRQ_NAMES: Readonly<Record<number, string>> = {
  0: 'WWDG', 2: 'RTC', 3: 'FLASH', 4: 'RCC', 5: 'EXTI0_1', 6: 'EXTI2_3', 7: 'EXTI4_15', 9: 'DMA1_Channel1', 10: 'DMA1_Channel2_3', 11: 'DMAMUX1',
  12: 'ADC1', 13: 'TIM1_BRK_UP_TRG_COM', 14: 'TIM1_CC', 16: 'TIM3', 19: 'TIM14', 21: 'TIM16', 22: 'TIM17', 23: 'I2C1', 25: 'SPI1', 27: 'USART1', 28: 'USART2',
};
/** Hier halten HAL, Arduino-Kern und C-Bibliothek ein Programm nach einem Fehler an. PlatformIO baut mit NDEBUG: Dann steht die Schleife direkt in der Bibliotheksfunktion. */
const STOP_FUNCTIONS = new Set(['_Error_Handler', 'Error_Handler', '__cxa_pure_virtual', '__cxa_deleted_virtual', 'abort', '_exit']);

/** Funktion von HAL oder Arduino-Bibliothek? Methoden nur von bekannten Klassen: Eine eigene Klasse darf `while (1);` enthalten. */
const isLibrary = (f: ElfFunction): boolean => !isOwn(f) && f.rawName !== 'main'
  && (!f.rawName.startsWith('_Z') || CORE_FUNCTIONS.has(name(f)) || /^_ZN?K?\d+(HardwareTimer|TwoWire|SPIClass|HardwareSerial|Uart|Servo|String|EEPROMClass|IWatchdogClass)/.test(f.rawName));

/** Aufrufkette von innen nach außen, ohne Wiederholungen; `count` zählt die Aufrufe je Funktion */
function callers(cpu: CortexM0Plus, bus: Bus, symbols: ElfSymbols, here: ElfFunction | undefined, useLr = true): { funcs: ElfFunction[]; count: Map<ElfFunction, number> } {
  const RAM = STM32C031.RAM_BASE, RAM_END = RAM + STM32C031.RAM_SIZE, marks = symbols.markers ?? {}, sp = cpu.sp >>> 0, lr = cpu.lr >>> 0;
  // Im Handler nur bis zum Ausnahme-Frame: Was darunter liegt, wurde unterbrochen, nicht aufgerufen.
  const top = cpu.frames[cpu.frames.length - 1] ?? (marks._estack && marks._estack <= RAM_END ? marks._estack : RAM_END);
  const returns = [...(useLr && isReturnAddress(bus, symbols, lr) ? [lr] : []), ...stackReturns(bus, symbols, Math.max(sp, RAM), top)];
  const funcs = here ? [here] : [], count = new Map<ElfFunction, number>();
  for (const v of returns) {
    const f = findFunction(symbols.functions, (v - 3) >>> 0);
    if (!f) continue;
    count.set(f, (count.get(f) ?? 0) + 1);
    if (f !== funcs[funcs.length - 1]) funcs.push(f);
  }
  return { funcs, count };
}
const chainOf = (funcs: ElfFunction[]): string[] => {
  const own = funcs.findIndex(isOwn);
  return !funcs.length ? [] : own > 0 ? [name(funcs[own]!), ...(own > 1 ? ['…'] : []), name(funcs[0]!)] : [name(funcs[0]!)];
};

/**
 * Das Programm steht auf einem Sprung auf sich selbst (seit 0.30.0). null = kein Fehler: `while (1);` im eigenen Programm ist erlaubt,
 * Interrupts laufen weiter.
 */
export function describeHang(cpu: CortexM0Plus, bus: Bus, symbols: ElfSymbols): CrashInfo | null {
  const pc = cpu.pc >>> 0, here = findFunction(symbols.functions, pc), exc = cpu.ipsr;
  const base = { kind: 'hang' as const, address: pc, width: 0, pc, func: here ? here.address : null, cycle: cpu.cycles };
  if (exc >= 16) {
    let vector = 0;
    for (let i = 3; i >= 0; i--) vector = vector * 256 + bus.peek8(((cpu.vtor + 4 * exc) >>> 0) + i);
    // Der Vektor zeigt selbst auf die Schleife: Default_Handler aus der Startdatei
    if (((vector & ~1) >>> 0) === pc) return { ...base, cause: 'handler', chain: [], part: IRQ_NAMES[exc - 16] ?? `IRQ ${exc - 16}` };
  }
  if (!here) return null;
  const { funcs } = callers(cpu, bus, symbols, here);
  if (!STOP_FUNCTIONS.has(name(here)) && !(isLibrary(here) && funcs.some(isOwn))) return null;
  while (funcs.length > 1 && STOP_FUNCTIONS.has(name(funcs[0]!))) funcs.shift();
  return { ...base, cause: 'library', chain: chainOf(funcs), part: '' };
}

/**
 * Wartet das Programm in einem Handler auf etwas, das nie kommt (seit 0.32.0, `cpu.stuckLoads`)? Bei STM32duino haben SysTick, EXTI und Timer
 * dieselbe Priorität: Solange eine Interrupt-Funktion läuft, zählt `uwTick` (Adresse `tick`) nicht weiter, und `delay()` endet nie. Der USART hat eine höhere
 * Priorität, deshalb geht `Serial.print()` mit vollem Puffer auch im Handler weiter. Im Zweifel melden wir nichts.
 */
export function handlerWait(cpu: CortexM0Plus, tick: number, irqEnabled: number): 'isrtime' | 'isrwait' | null {
  const loads = cpu.stuckLoads;
  if (!loads?.size || !cpu.active.length) return null;
  if (loads.size === 1 && loads.has(tick) && cpu.pending.has(EXC_SYSTICK)) return 'isrtime';      // liest nur die Zeit, und der Tick steht an
  const limit = Math.min(...cpu.active.map((e) => cpu.priorityOf(e)));
  if (cpu.priorityOf(EXC_SYSTICK) < limit) return null;
  for (let i = 0; i < 32; i++) if ((irqEnabled >>> i) & 1 && cpu.priorityOf(EXC_IRQ_BASE + i) < limit) return null;      // könnte die Variable noch ändern
  return 'isrwait';
}

/**
 * Das Programm wartet endlos: mit gesperrten Interrupts (seit 0.31.0, `cpu.stuckMasked`) oder in einem Handler. Die Kette endet bei der Funktion,
 * die die eigene Funktion aufgerufen hat, z. B. loop → delay; was delay() selbst aufruft, sagt Schülern nichts.
 */
export function describeWait(cause: 'masked' | 'isrtime' | 'isrwait', cpu: CortexM0Plus, bus: Bus, symbols: ElfSymbols): CrashInfo {
  const pc = cpu.pc >>> 0, here = findFunction(symbols.functions, pc);
  // Hat die Funktion LR schon gesichert (PUSH am Anfang), steht darin oft noch die alte Adresse aus einer Funktion, die sie selbst aufgerufen hat
  let saved = false;
  if (here) for (let a = here.address; a < Math.min(pc, here.address + 8); a += 2) if ((opcodeAt(bus, a) & 0xff00) === 0xb500) saved = true;
  const { funcs } = callers(cpu, bus, symbols, here, !saved), own = funcs.findIndex(isOwn);
  const chain = own > 0 ? [name(funcs[own]!), name(funcs[own - 1]!)] : chainOf(funcs);
  return { kind: 'hang', cause, chain, address: pc, width: 0, part: '', pc, func: here ? here.address : null, cycle: cpu.cycles };
}

/** Der Interrupt `exc` läuft ununterbrochen, das Hauptprogramm kommt nicht mehr dran (seit 0.30.0). */
export function describeStorm(exc: number, cpu: CortexM0Plus, symbols: ElfSymbols): CrashInfo {
  const pc = cpu.pc >>> 0, here = findFunction(symbols.functions, pc);
  return { kind: 'hang', cause: 'storm', chain: here ? [name(here)] : [], address: pc, width: 0, part: IRQ_NAMES[exc - 16] ?? `IRQ ${exc - 16}`, pc, func: here ? here.address : null, cycle: cpu.cycles };
}

export function describeCrash(fault: CpuFault, cpu: CortexM0Plus, bus: Bus, symbols: ElfSymbols, deepestSp: number | null): CrashInfo {
  const RAM = STM32C031.RAM_BASE, RAM_END = RAM + STM32C031.RAM_SIZE;
  const at = (a: number): ElfFunction | undefined => findFunction(symbols.functions, a >>> 0);
  let { kind, address, pc } = fault;
  // Das Programm steht außerhalb jeder Funktion (z. B. im RAM): Der Fehler ist der Sprung dorthin
  if (kind !== 'jump' && kind !== 'stacking' && symbols.functions.length > 0 && !at(pc)) { kind = 'jump'; address = fault.jumpTo; pc = fault.jumpFrom; }
  const here = at(pc);

  const marks = symbols.markers ?? {}, sp = cpu.sp >>> 0;
  const { funcs, count } = callers(cpu, bus, symbols, here);
  const chain = here ? chainOf(funcs) : [];

  const base = { chain, address: address >>> 0, width: 0, part: '', pc: pc >>> 0, func: here ? here.address : null, cycle: cpu.cycles };
  // Angesprungen wird von diesen Bereichen nur der Bootloader im System memory
  const missing = kind === 'unmapped' || (kind === 'jump' && address >>> 16 === 0x1fff) ? MISSING.find(([a, b]) => address >= a && address <= b) : undefined;
  if (missing) return { ...base, kind: 'missing', cause: initialSp(bus) === RAM_END ? 'machinula' : 'board', part: missing[2] };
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
