/**
 * ARM Cortex-M0+ (ARMv6-M) Befehlssatz-Emulator.
 *
 * Umfang dieser Stufe:
 *  - alle 16-Bit-Thumb-Befehle von ARMv6-M
 *  - die 32-Bit-Befehle BL, MRS, MSR, DSB, DMB, ISB
 *  - Ausnahmen: Stacking/Unstacking, Priorität, PRIMASK, SVC, HardFault, Lockup
 *  - WFI/WFE/SEV als Schlafzustand
 *
 * Nicht enthalten (kommt mit den Peripherie-Modulen): SysTick, NVIC-Register,
 * SCB-Register. Dafür gibt es die Schnittstellen `pend()`, `priorities` und `vtor`.
 *
 * Zyklenzahlen nach dem Cortex-M0+ Technical Reference Manual (ARM DDI 0484C, Tabelle 3-1, Multiplizierer mit 1 Takt),
 * ohne Wartezyklen des Flash. Näherungen: GPIO-Zugriffe kosten 2 Takte (Hardware: 1 am I/O-Port), Rückkehr aus einer
 * Ausnahme 14 Takte, kein Tail-Chaining.
 */
import { Bus, BusError } from './bus.ts';

export type HaltReason = 'bkpt' | 'lockup';
export type RunResult = 'bkpt' | 'lockup' | 'breakpoint' | 'limit';

export const EXC_RESET = 1;
export const EXC_NMI = 2;
export const EXC_HARDFAULT = 3;
export const EXC_SVCALL = 11;
export const EXC_PENDSV = 14;
export const EXC_SYSTICK = 15;
/** Interrupt n hat die Ausnahmenummer 16 + n. */
export const EXC_IRQ_BASE = 16;

class UndefinedInstruction extends Error {
  readonly address: number;
  readonly opcode: number;
  /** Ziel eines Sprungs ohne Thumb-Bit, sonst null */
  readonly target: number | null;
  constructor(address: number, opcode: number, target: number | null = null) {
    super(`Undefinierter Befehl 0x${opcode.toString(16)} bei 0x${address.toString(16)}`);
    this.name = 'UndefinedInstruction';
    this.address = address;
    this.opcode = opcode;
    this.target = target;
  }
}

/** Ursache eines HardFaults (seit 0.28.0), siehe `CortexM0Plus.onFault` */
export interface CpuFault {
  /**
   * 'unmapped' Zugriff auf eine Adresse ohne Speicher, 'unaligned' Adresse passt nicht zur Zugriffsbreite,
   * 'jump' Sprung an eine Stelle ohne Programm (gerade Adresse oder kein Speicher), 'undefined' kein gültiger Befehl,
   * 'stacking' die Register ließen sich beim Beginn einer Ausnahme nicht auf den Stack retten.
   */
  readonly kind: 'unmapped' | 'unaligned' | 'jump' | 'undefined' | 'stacking';
  /** Adresse des Zugriffs, Sprungziel oder (bei 'undefined') Adresse des Befehls */
  readonly address: number;
  /** Adresse des verursachenden Befehls, bei 'jump' die des Sprungs */
  readonly pc: number;
  /** Halbwort des Befehls bei 'undefined', sonst 0 */
  readonly opcode: number;
  /** Letzter Sprung über ein Register (BX, BLX, POP {PC}, MOV PC): Adresse des Befehls und Ziel – so kam das Programm hierher */
  readonly jumpFrom: number;
  readonly jumpTo: number;
}

export interface CpuSnapshot {
  r: number[]; // r0..r12
  sp: number;
  lr: number;
  pc: number;
  n: boolean;
  z: boolean;
  c: boolean;
  v: boolean;
  xpsr: number;
  msp: number;
  psp: number;
  primask: boolean;
  control: number;
  ipsr: number;
  cycles: number;
}

export class CortexM0Plus {
  readonly bus: Bus;

  /** r0..r12, r13 = aktiver Stackpointer, r14 = LR. Index 15 wird nicht benutzt, siehe `pc`. */
  readonly r = new Uint32Array(16);
  /** Adresse des nächsten auszuführenden Befehls. */
  pc = 0;

  n = false;
  z = false;
  c = false;
  v = false;

  /** Gespeicherter Wert des gerade NICHT aktiven Stackpointers. */
  private msp = 0;
  private psp = 0;
  /** CONTROL.SPSEL: 0 = MSP, 1 = PSP. */
  private spSel = 0;
  private nPriv = 0;
  primask = false;

  /** Vektortabellen-Offset (Startwert 0, dort liegt der Flash-Alias). */
  vtor = 0;

  /** Aktive Ausnahmen, die letzte ist die laufende. Leer = Thread-Modus. */
  readonly active: number[] = [];
  /** Adresse des Ausnahme-Stackframes (R0–R3, R12, LR, PC, xPSR) je aktiver Ausnahme, parallel zu `active`. */
  readonly frames: number[] = [];
  readonly pending = new Set<number>();
  /** Konfigurierte Prioritäten (0..255, kleiner = wichtiger) für Ausnahmen ≥ 4. */
  readonly priorities = new Map<number, number>();

  cycles = 0;
  sleeping = false;
  halted: HaltReason | null = null;
  readonly breakpoints = new Set<number>();

  /** Seit 0.27.0: nach jeder Rückkehr aus einer Ausnahme (Nummer); der NVIC fragt damit Pegelleitungen neu ab. */
  onExceptionReturn: ((exc: number) => void) | null = null;

  /** Seit 0.28.0: vor jedem HardFault und Lockup, die Register haben noch den Stand des Fehlers. */
  onFault: ((fault: CpuFault) => void) | null = null;

  /**
   * Seit 0.31.0: Nach einem Lockup (Fehler im HardFault-Handler, voller Stack) steht nur die CPU. Zeit und Peripherie laufen weiter
   * wie auf der Platine, `run()` hält nicht an. Aus: `halted = 'lockup'` wie bisher.
   */
  lockupRuns = false;
  locked = false;

  /** SCR.SLEEPDEEP (seit 0.31.0): WFI und WFE melden `onDeepSleep`, bevor die CPU schläft */
  sleepDeep = false;
  onDeepSleep: (() => void) | null = null;
  onDeepWake: (() => void) | null = null;
  /** Der Takt der CPU und der Peripherie steht (Stop, Standby); SysTick zählt dann nicht. Setzt der Aufrufer in `onDeepSleep`. */
  deepSleep = false;
  /** Ereignis-Merker für WFE (gesetzt von SEV, Ausnahmen und Ereignissen des EXTI) */
  private eventReg = false;
  private waitEvent = false;

  /**
   * Seit 0.31.0: Eine Warteschleife ändert nichts mehr, und der Interrupt, auf den sie wartet, ist mit PRIMASK gesperrt.
   * Daraus kommt das Programm nicht mehr heraus, z. B. `delay()` nach `noInterrupts()`. Fragt die Schleife ein Gerät ab
   * (Taster mit `digitalRead()`, Flag im Register), wartet sie nicht auf den Interrupt und geht irgendwann weiter (seit 0.31.1).
   */
  stuckMasked = false;

  /**
   * Seit 0.32.0: Eine Warteschleife in einem Handler ändert nichts mehr, und eine anstehende Ausnahme (z. B. SysTick) kommt erst dran, wenn er endet.
   * Die Adressen im RAM, die die Schleife liest, ohne ihren Stack: Nur ein Interrupt mit höherer Priorität, der dort etwas ändert, kann sie noch
   * beenden. null = keine solche Schleife. Ob das Programm hängt, entscheidet der Simulator (`watchHang`).
   */
  stuckLoads: ReadonlySet<number> | null = null;
  private probe: Set<number> | null = null;

  /** SCR.SLEEPONEXIT (seit 0.30.0): nach dem letzten Interrupt wieder schlafen */
  sleepOnExit = false;
  private stallUntil = 0;
  /** Der letzte Schritt war nur Warten auf den Bus (siehe `stall`). */
  private stalled = false;

  private ia = 0; // Adresse des gerade ausgeführten Befehls
  private jumpFrom = 0; // letzter Sprung über ein Register: Adresse des Befehls und Ziel
  private jumpTo = 0;

  constructor(bus: Bus) {
    this.bus = bus;
  }

  // ---------------------------------------------------------------- Reset

  reset(): void {
    this.r.fill(0);
    this.n = this.z = this.c = this.v = false;
    this.primask = false;
    this.spSel = 0;
    this.nPriv = 0;
    this.active.length = 0;
    this.frames.length = 0;
    this.pending.clear();
    this.sleeping = false;
    this.halted = null;
    this.locked = this.deepSleep = this.eventReg = this.waitEvent = this.stuckMasked = false;
    this.stuckLoads = this.probe = null;
    this.cycles = 0;
    this.stallUntil = 0;
    this.stalled = false;
    const sp = (this.bus.read32(this.vtor) & ~3) >>> 0;
    this.r[13] = sp;
    this.msp = sp;
    this.psp = 0;
    this.pc = (this.bus.read32(this.vtor + 4) & ~1) >>> 0;
  }

  // ----------------------------------------------------- Zustand abfragen

  get sp(): number {
    return this.r[13];
  }
  get lr(): number {
    return this.r[14];
  }
  /** Nummer der laufenden Ausnahme, 0 im Thread-Modus. */
  get ipsr(): number {
    return this.active.length ? this.active[this.active.length - 1] : 0;
  }
  get handlerMode(): boolean {
    return this.active.length > 0;
  }
  get apsr(): number {
    return ((this.n ? 1 : 0) << 31 | (this.z ? 1 : 0) << 30 | (this.c ? 1 : 0) << 29 | (this.v ? 1 : 0) << 28) >>> 0;
  }
  get control(): number {
    return (this.spSel << 1) | this.nPriv;
  }

  snapshot(): CpuSnapshot {
    return {
      r: Array.from(this.r.subarray(0, 13)),
      sp: this.r[13],
      lr: this.r[14],
      pc: this.pc,
      n: this.n,
      z: this.z,
      c: this.c,
      v: this.v,
      xpsr: (this.apsr | (1 << 24) | this.ipsr) >>> 0,
      msp: this.spSel === 0 ? this.r[13] : this.msp,
      psp: this.spSel === 1 ? this.r[13] : this.psp,
      primask: this.primask,
      control: this.control,
      ipsr: this.ipsr,
      cycles: this.cycles,
    };
  }

  /**
   * Hält die CPU `cycles` Takte an, weil der Bus nicht antwortet (seit 0.30.0: Löschen und Programmieren des Flash). Die Peripherie
   * läuft weiter; ein Interrupt wartet bis zum Ende.
   */
  stall(cycles: number): void {
    this.stallUntil = Math.max(this.stallUntil, this.cycles + cycles);
  }
  get waiting(): boolean {
    return this.cycles < this.stallUntil;
  }

  // ---------------------------------------------------------- Ausführung

  /**
   * Führt einen Befehl aus (oder nimmt eine anstehende Ausnahme an).
   * Rückgabe: verbrauchte Zyklen. 0 = CPU angehalten.
   */
  step(): number {
    const used = this.stepCore();
    if (used > 0) { const all = this.tickers; for (let i = 0; i < all.length; i++) all[i]!(used); }
    return used;
  }

  /** Peripherie-Callbacks, die nach jedem Schritt mit den verbrauchten Zyklen aufgerufen werden. */
  readonly tickers: Array<(cycles: number) => void> = [];

  private stepCore(): number {
    if (this.halted) return 0;
    const c0 = this.cycles;
    if (c0 < this.stallUntil) {
      let skip = 1;
      if (this.fastForward) skip = Math.max(1, Math.floor(Math.min(this.stallUntil - c0, this.cyclesToNextEvent() - 1, this.fastForwardCeiling - c0)));
      this.cycles += skip;
      this.stalled = true;
      return skip;
    }
    this.stalled = false;
    if (this.sleeping || this.locked) {
      if (this.pending.size === 0 || this.locked) {
        let skip = 1;
        if (this.fastForward) {
          const room = Math.min(this.cyclesToNextEvent() - 1, this.fastForwardCeiling - this.cycles);
          // Kein Ereignis in Sicht und keine Obergrenze (Tempo „max“, Einzelschritt): in festen Schritten weiter, bis 0.27.0 sprang die Zeit auf unendlich
          if (room > 1) skip = room === Infinity ? CortexM0Plus.IDLE_SKIP : Math.floor(room);
        }
        this.cycles += skip;
        return skip;
      }
      this.wake();
    }
    if (this.pending.size > 0 && this.takePending()) return this.cycles - c0;

    const start = this.pc;
    try {
      this.execute();
    } catch (e) {
      if (e instanceof BusError || e instanceof UndefinedInstruction) {
        const fetched = this.pc !== start;   // false: Schon der Befehl selbst war nicht lesbar
        this.pc = start;
        if (this.onFault) this.onFault(this.describeFault(e, fetched));
        this.takeFault();
      } else {
        throw e;
      }
    }
    return this.cycles - c0;
  }

  /**
   * Läuft höchstens `maxSteps` Schritte. Hält an Breakpoints (Adresse),
   * BKPT-Befehlen und bei Lockup. Beim ersten Schritt wird ein Breakpoint
   * an der aktuellen Adresse übersprungen, damit „Weiter“ funktioniert.
   */
  run(maxSteps: number): RunResult {
    const ff = this.fastForward, stops = this.breakpoints;
    for (let i = 0; i < maxSteps; i++) {
      if (this.halted) return this.halted;
      if (stops.size > 0 && i > 0 && stops.has(this.pc)) return 'breakpoint';
      this.step();
      if (ff && !this.stalled) this.watchLoop();
    }
    return this.halted ?? 'limit';
  }

  private wake(): void {
    this.sleeping = this.waitEvent = false;
    if (this.deepSleep) { this.deepSleep = false; this.onDeepWake?.(); }
  }

  /** Ereignis für WFE (seit 0.31.0): weckt eine mit WFE schlafende CPU, sonst merkt es sich der Kern für das nächste WFE */
  event(): void {
    if (this.sleeping && this.waitEvent) this.wake(); else this.eventReg = true;
  }

  /** WFI oder WFE */
  private sleep(event: boolean): void {
    if (event && this.eventReg) { this.eventReg = false; return; }
    this.sleeping = true;
    this.waitEvent = event;
    if (this.sleepDeep && this.pending.size === 0) this.onDeepSleep?.();
  }

  // ------------------------------------------------ Warteschleifen überspringen

  /**
   * Wenn an: Warteschleifen ohne Wirkung (Zustand nach einem Durchlauf identisch, kein
   * Gerätezugriff, kein geänderter Speicher) und WFI-Schlaf werden bis kurz vor das nächste
   * Ereignis (z. B. SysTick) übersprungen. Zyklenzahl und Peripherie-Zeit bleiben korrekt.
   */
  fastForward = false;
  /** Obergrenze (Zyklenzähler), über die das Überspringen nicht hinausgeht. */
  fastForwardCeiling = Infinity;
  /** Liefern die Zyklen bis zum nächsten Peripherie-Ereignis (Infinity = keins). */
  readonly eventSources: Array<() => number> = [];
  private ckPc = -1;
  private ckSteps = 0;
  /** Vorbeigänge am Prüfpunkt mit abweichendem Zustand seit dem letzten `checkpoint()` */
  private ckVisits = 0;
  private static readonly CK_MAX_VISITS = 8;
  private static readonly CK_MAX_STEPS = 512;
  /** Schrittweite einer schlafenden CPU, wenn kein Ereignis ansteht: 1 ms bei 48 MHz (seit 0.28.0) */
  private static readonly IDLE_SKIP = 48_000;
  private ckCycles = 0;
  private ckActivity = 0;
  private ckQuiet = 0;
  private ckFlags = 0;
  private ckDepth = 0;
  private readonly ckRegs = new Uint32Array(16);

  private cyclesToNextEvent(): number {
    let m = Infinity;
    for (const f of this.eventSources) {
      const v = f();
      if (v < m) m = v;
    }
    return m;
  }

  private flagBits(): number {
    return (this.n ? 1 : 0) | (this.z ? 2 : 0) | (this.c ? 4 : 0) | (this.v ? 8 : 0) | (this.primask ? 16 : 0) | (this.eventReg ? 32 : 0);
  }

  private checkpoint(): void {
    this.ckPc = this.pc;
    this.ckSteps = 0;
    this.ckVisits = 0;
    this.ckCycles = this.cycles;
    this.ckActivity = this.bus.activity;
    this.ckQuiet = this.bus.quiet;
    this.ckFlags = this.flagBits();
    this.ckDepth = this.active.length;
    this.ckRegs.set(this.r);
    this.bus.startJournal();
  }

  /** Merkt sich, was der nächste Befehl aus dem RAM liest (`stuckLoads`). Der eigene Stack zählt nicht, LDR mit SP oder PC und POP deshalb auch nicht. */
  private noteLoad(): void {
    const { r, pc } = this, op = this.bus.peek8(pc) | (this.bus.peek8(pc + 1) << 8), base = r[(op >>> 3) & 7]!, imm = (op >>> 6) & 31;
    let a = -1, words = 1;
    switch (op >>> 11) {
      case 0b01010: case 0b01011: if (((op >>> 9) & 7) >= 3) a = base + r[(op >>> 6) & 7]!; break;      // LDRSB, LDR, LDRH, LDRB, LDRSH mit zwei Registern
      case 0b01101: a = base + 4 * imm; break;                                                           // LDR
      case 0b01111: a = base + imm; break;                                                               // LDRB
      case 0b10001: a = base + 2 * imm; break;                                                           // LDRH
      case 0b11001: a = r[(op >>> 8) & 7]!; words = 0; for (let b = op & 0xff; b; b >>>= 1) words += b & 1; break;      // LDM
    }
    for (a >>>= 0; words > 0; words--, a += 4) if (a >= 0x2000_0000 && a < r[13]!) this.probe!.add(a);
  }

  /** Kommt keine der anstehenden Ausnahmen dran, solange der laufende Handler nicht endet? */
  private allBlocked(): boolean {
    const limit = this.executionLimit();
    for (const e of this.pending) if (this.priorityOf(e) < limit) return false;
    return true;
  }

  /**
   * Warteschleifen-Erkennung. Am Prüfpunkt (PC beim letzten `checkpoint()`) wird verglichen, ob der Zustand
   * wieder genau gleich ist. Eine Runde kann den Prüfpunkt mehrmals passieren, z. B. wenn `loop()` dieselbe
   * Funktion zweimal aufruft (digitalRead(PA7), digitalRead(PA0)). Deshalb wird bei einer Abweichung nicht sofort
   * neu angesetzt, sondern bis zu CK_MAX_VISITS Vorbeigänge bzw. CK_MAX_STEPS Schritte weiter verglichen (seit 0.8.1).
   * Die Bedingung fürs Überspringen ist unverändert: alles gleich, keine Aktivität, kein geänderter Speicher.
   */
  private watchLoop(): void {
    if (this.probe !== null) this.noteLoad();
    if (this.pc !== this.ckPc) {
      if (++this.ckSteps > CortexM0Plus.CK_MAX_STEPS) this.newLoop();
      return;
    }
    this.ckSteps++;
    const r = this.r;
    const k = this.ckRegs;
    let same =
      this.bus.activity === this.ckActivity &&
      this.bus.journalClean() &&
      this.ckFlags === this.flagBits() &&
      this.ckDepth === this.active.length &&
      !this.sleeping &&
      (this.pending.size === 0 || this.primask || this.active.length > 0);
    for (let i = 0; same && i < 15; i++) if (r[i] !== k[i]) same = false;
    // Gesperrte Interrupts ändern nichts, solange PRIMASK gesetzt ist oder der laufende Handler sie nicht heranlässt (seit 0.32.0)
    if (same && this.pending.size > 0 && !this.primask && !this.allBlocked()) same = false;
    if (same) {
      const period = this.cycles - this.ckCycles;
      if (this.pending.size > 0 && this.ckSteps > 1 && this.bus.quiet === this.ckQuiet) {   // ein Schritt: `while (1);` steht absichtlich
        if (this.primask) this.stuckMasked = true;
        else if (this.probe !== null) { this.stuckLoads = this.probe; this.probe = null; }   // eine Runde lang mitgeschrieben
        else if (this.stuckLoads === null) { this.probe = new Set(); this.noteLoad(); }
      }
      if (period > 0) {
        const room = Math.min(this.cyclesToNextEvent() - 1, this.fastForwardCeiling - this.cycles);
        const n = Math.floor(room / period);
        if (n >= 1 && Number.isFinite(n)) {
          const skip = n * period;
          this.cycles += skip;
          for (const t of this.tickers) t(skip);
        }
      }
      this.checkpoint();
      return;
    }
    // Abweichung: Aktivität oder geänderter Speicher machen jeden weiteren Vergleich sinnlos → neu ansetzen.
    if (this.bus.activity !== this.ckActivity || ++this.ckVisits >= CortexM0Plus.CK_MAX_VISITS || this.ckSteps > CortexM0Plus.CK_MAX_STEPS) this.newLoop();
  }

  /** Neuer Prüfpunkt, weil die bisherige Schleife verlassen ist */
  private newLoop(): void {
    if (this.stuckLoads !== null || this.probe !== null) this.stuckLoads = this.probe = null;
    this.checkpoint();
  }

  /** Setzt nach einem BKPT-Befehl fort (überspringt den BKPT). */
  resume(): void {
    if (this.halted === 'bkpt') {
      this.pc = (this.pc + 2) >>> 0;
      this.halted = null;
    }
  }

  // ------------------------------------------------------------ Ausnahmen

  /** Löst eine Ausnahme aus (z. B. 15 = SysTick, 16 + n = IRQ n). */
  pend(exc: number): void {
    this.pending.add(exc);
  }
  unpend(exc: number): void {
    this.pending.delete(exc);
  }

  priorityOf(exc: number): number {
    if (exc === EXC_RESET) return -3;
    if (exc === EXC_NMI) return -2;
    if (exc === EXC_HARDFAULT) return -1;
    return this.priorities.get(exc) ?? 0;
  }

  /** Priorität des laufenden Codes ohne PRIMASK (Thread-Modus = 256). */
  private activePriority(): number {
    let p = 256;
    for (const e of this.active) p = Math.min(p, this.priorityOf(e));
    return p;
  }

  /** Priorität, die eine Ausnahme unterschreiten muss, um sofort angenommen zu werden. */
  private executionLimit(): number {
    return this.primask ? Math.min(this.activePriority(), 0) : this.activePriority();
  }

  private takePending(): boolean {
    let best = -1;
    let bestP = Infinity;
    for (const e of this.pending) {
      const p = this.priorityOf(e);
      if (p < bestP || (p === bestP && e < best)) {
        best = e;
        bestP = p;
      }
    }
    if (bestP >= this.executionLimit()) return false;
    this.pending.delete(best);
    this.stuckLoads = this.probe = null;          // unterbrochen: die Schleife danach neu beurteilen
    this.safeEnter(best);
    return true;
  }

  private describeFault(e: BusError | UndefinedInstruction, fetched: boolean): CpuFault {
    const pc = this.pc, { jumpFrom, jumpTo } = this;
    if (e instanceof BusError) return fetched ? { kind: e.kind, address: e.address, pc, opcode: 0, jumpFrom, jumpTo } : { kind: 'jump', address: pc, pc: jumpFrom, opcode: 0, jumpFrom, jumpTo };
    return e.target !== null ? { kind: 'jump', address: e.target, pc, opcode: 0, jumpFrom, jumpTo } : { kind: 'undefined', address: pc, pc, opcode: e.opcode, jumpFrom, jumpTo };
  }

  private takeFault(): void {
    if (this.activePriority() <= -1) {
      this.lockup();
      return;
    }
    this.safeEnter(EXC_HARDFAULT);
  }

  private safeEnter(exc: number): void {
    try {
      this.enterException(exc);
    } catch (e) {
      if (!(e instanceof BusError)) throw e;
      this.onFault?.({ kind: 'stacking', address: e.address, pc: this.pc, opcode: 0, jumpFrom: this.jumpFrom, jumpTo: this.jumpTo });
      this.lockup();
    }
  }

  private lockup(): void {
    if (this.lockupRuns) this.locked = true; else this.halted = 'lockup';
  }

  private setSpSel(sel: number): void {
    if (sel === this.spSel) return;
    if (this.spSel) this.psp = this.r[13];
    else this.msp = this.r[13];
    this.spSel = sel;
    this.r[13] = sel ? this.psp : this.msp;
  }

  /** Stacking + Sprung in den Handler. `this.pc` ist die Rücksprungadresse. */
  private enterException(exc: number): void {
    const align = (this.r[13] >>> 2) & 1;
    const frame = ((this.r[13] - 0x20) & ~4) >>> 0;
    const xpsr = (this.apsr | (1 << 24) | (align << 9) | this.ipsr) >>> 0;
    const b = this.bus;
    b.write32(frame, this.r[0]);
    b.write32(frame + 4, this.r[1]);
    b.write32(frame + 8, this.r[2]);
    b.write32(frame + 12, this.r[3]);
    b.write32(frame + 16, this.r[12]);
    b.write32(frame + 20, this.r[14]);
    b.write32(frame + 24, this.pc);
    b.write32(frame + 28, xpsr);

    const lr = this.handlerMode ? 0xfffffff1 : this.spSel ? 0xfffffffd : 0xfffffff9;
    const vector = b.read32((this.vtor + 4 * exc) >>> 0);

    this.r[13] = frame;
    this.setSpSel(0);
    this.r[14] = lr;
    this.active.push(exc);
    this.frames.push(frame);
    this.pc = (vector & ~1) >>> 0;
    this.sleeping = false;
    this.eventReg = true;
    this.cycles += 15;
  }

  private exceptionReturn(excReturn: number): void {
    const kind = excReturn & 0xf;
    const nested = this.active.length > 1;
    if (kind !== 0x1 && kind !== 0x9 && kind !== 0xd) throw new UndefinedInstruction(this.ia, excReturn);
    if ((kind === 0x1) !== nested) throw new UndefinedInstruction(this.ia, excReturn);

    if (kind === 0xd) this.setSpSel(1);
    else this.setSpSel(0);

    const b = this.bus;
    const frame = this.r[13];
    const r0 = b.read32(frame);
    const r1 = b.read32(frame + 4);
    const r2 = b.read32(frame + 8);
    const r3 = b.read32(frame + 12);
    const r12 = b.read32(frame + 16);
    const lr = b.read32(frame + 20);
    const pc = b.read32(frame + 24);
    const xpsr = b.read32(frame + 28);

    this.r[0] = r0;
    this.r[1] = r1;
    this.r[2] = r2;
    this.r[3] = r3;
    this.r[12] = r12;
    this.r[14] = lr;
    this.pc = (pc & ~1) >>> 0;
    this.r[13] = (frame + 0x20 + (xpsr & (1 << 9) ? 4 : 0)) >>> 0;
    this.n = (xpsr >>> 31) === 1;
    this.z = ((xpsr >>> 30) & 1) === 1;
    this.c = ((xpsr >>> 29) & 1) === 1;
    this.v = ((xpsr >>> 28) & 1) === 1;
    const done = this.active.pop()!;
    this.frames.pop();
    this.cycles += 14;
    this.eventReg = true;
    if (this.sleepOnExit && this.active.length === 0) this.sleep(false);
    this.onExceptionReturn?.(done);
  }

  // -------------------------------------------------------- Hilfsfunktionen

  private rd(n: number): number {
    return n === 15 ? (this.ia + 4) >>> 0 : this.r[n];
  }

  private setNZ(v: number): void {
    this.n = (v >>> 31) === 1;
    this.z = v === 0;
  }

  /** a + b + cin, optional mit Flags. */
  private add(a: number, b: number, cin: number, flags: boolean): number {
    const s = (a >>> 0) + (b >>> 0) + cin;
    const res = s >>> 0;
    if (flags) {
      this.n = (res >>> 31) === 1;
      this.z = res === 0;
      this.c = s > 0xffffffff;
      this.v = (((a ^ res) & (b ^ res)) >>> 31) === 1;
    }
    return res;
  }

  private cond(cc: number): boolean {
    let r: boolean;
    switch (cc >> 1) {
      case 0: r = this.z; break;
      case 1: r = this.c; break;
      case 2: r = this.n; break;
      case 3: r = this.v; break;
      case 4: r = this.c && !this.z; break;
      case 5: r = this.n === this.v; break;
      case 6: r = this.n === this.v && !this.z; break;
      default: return true;
    }
    return cc & 1 ? !r : r;
  }

  private lsl(v: number, amt: number): number {
    if (amt === 0) return v;
    if (amt < 32) {
      this.c = ((v >>> (32 - amt)) & 1) === 1;
      return (v << amt) >>> 0;
    }
    this.c = amt === 32 ? (v & 1) === 1 : false;
    return 0;
  }
  private lsr(v: number, amt: number): number {
    if (amt === 0) return v;
    if (amt < 32) {
      this.c = ((v >>> (amt - 1)) & 1) === 1;
      return v >>> amt;
    }
    this.c = amt === 32 ? (v >>> 31) === 1 : false;
    return 0;
  }
  private asr(v: number, amt: number): number {
    if (amt === 0) return v;
    if (amt < 32) {
      this.c = (((v | 0) >> (amt - 1)) & 1) === 1;
      return ((v | 0) >> amt) >>> 0;
    }
    this.c = (v >>> 31) === 1;
    return this.c ? 0xffffffff : 0;
  }
  private ror(v: number, amt: number): number {
    if (amt === 0) return v;
    const k = amt & 31;
    if (k === 0) {
      this.c = (v >>> 31) === 1;
      return v;
    }
    const res = ((v >>> k) | (v << (32 - k))) >>> 0;
    this.c = (res >>> 31) === 1;
    return res;
  }

  /** BX/POP{PC}/LDR PC: Sprung mit Thumb-Bit oder Rückkehr aus einer Ausnahme. */
  private bxWritePC(addr: number): void {
    addr >>>= 0;
    if (this.handlerMode && addr >>> 28 === 0xf) {
      this.exceptionReturn(addr);
      return;
    }
    if (!(addr & 1)) throw new UndefinedInstruction(this.ia, 0, addr); // ARM-Modus gibt es nicht
    this.jumpFrom = this.ia;
    this.pc = this.jumpTo = (addr & ~1) >>> 0;
  }

  private setReg(n: number, v: number): void {
    this.r[n] = n === 13 ? (v & ~3) >>> 0 : v;
  }

  // ----------------------------------------------------------- Dekodierung

  private execute(): void {
    const b = this.bus;
    const r = this.r;
    const ia = this.pc;
    this.ia = ia;
    const i = b.read16(ia);
    this.pc = (ia + 2) >>> 0;
    this.cycles += 1;

    switch (i >>> 11) {
      // ---- Schieben um Konstante: LSLS/LSRS/ASRS
      case 0:
      case 1:
      case 2: {
        const imm5 = (i >> 6) & 31;
        const v = r[(i >> 3) & 7];
        let res: number;
        if ((i >> 11) === 0) res = this.lsl(v, imm5);
        else if ((i >> 11) === 1) res = this.lsr(v, imm5 === 0 ? 32 : imm5);
        else res = this.asr(v, imm5 === 0 ? 32 : imm5);
        r[i & 7] = res;
        this.setNZ(res);
        return;
      }
      // ---- ADDS/SUBS Register bzw. 3-Bit-Konstante
      case 3: {
        const rn = r[(i >> 3) & 7];
        const m = (i >> 6) & 7;
        const sel = (i >> 9) & 3;
        const op2 = sel & 2 ? m : r[m];
        r[i & 7] = sel & 1 ? this.add(rn, ~op2 >>> 0, 1, true) : this.add(rn, op2, 0, true);
        return;
      }
      // ---- MOVS/CMP/ADDS/SUBS mit 8-Bit-Konstante
      case 4: {
        const res = i & 0xff;
        r[(i >> 8) & 7] = res;
        this.setNZ(res);
        return;
      }
      case 5:
        this.add(r[(i >> 8) & 7], ~(i & 0xff) >>> 0, 1, true);
        return;
      case 6: {
        const d = (i >> 8) & 7;
        r[d] = this.add(r[d], i & 0xff, 0, true);
        return;
      }
      case 7: {
        const d = (i >> 8) & 7;
        r[d] = this.add(r[d], ~(i & 0xff) >>> 0, 1, true);
        return;
      }
      // ---- Datenverarbeitung (Register) und Spezialbefehle
      case 8:
        if (i & 0x0400) this.execSpecial(i);
        else this.execDataProc(i);
        return;
      // ---- LDR (Literal)
      case 9: {
        const addr = (((ia + 4) & ~3) + (i & 0xff) * 4) >>> 0;
        r[(i >> 8) & 7] = b.read32(addr);
        this.cycles += 1;
        return;
      }
      // ---- Laden/Speichern mit Register-Offset
      case 10:
      case 11: {
        const addr = (r[(i >> 3) & 7] + r[(i >> 6) & 7]) >>> 0;
        const t = i & 7;
        switch ((i >> 9) & 7) {
          case 0: b.write32(addr, r[t]); break;
          case 1: b.write16(addr, r[t]); break;
          case 2: b.write8(addr, r[t]); break;
          case 3: r[t] = ((b.read8(addr) << 24) >> 24) >>> 0; break;
          case 4: r[t] = b.read32(addr); break;
          case 5: r[t] = b.read16(addr); break;
          case 6: r[t] = b.read8(addr); break;
          default: r[t] = ((b.read16(addr) << 16) >> 16) >>> 0; break;
        }
        this.cycles += 1;
        return;
      }
      // ---- Laden/Speichern mit 5-Bit-Konstante
      case 12: b.write32((r[(i >> 3) & 7] + ((i >> 6) & 31) * 4) >>> 0, r[i & 7]); this.cycles += 1; return;
      case 13: r[i & 7] = b.read32((r[(i >> 3) & 7] + ((i >> 6) & 31) * 4) >>> 0); this.cycles += 1; return;
      case 14: b.write8((r[(i >> 3) & 7] + ((i >> 6) & 31)) >>> 0, r[i & 7]); this.cycles += 1; return;
      case 15: r[i & 7] = b.read8((r[(i >> 3) & 7] + ((i >> 6) & 31)) >>> 0); this.cycles += 1; return;
      case 16: b.write16((r[(i >> 3) & 7] + ((i >> 6) & 31) * 2) >>> 0, r[i & 7]); this.cycles += 1; return;
      case 17: r[i & 7] = b.read16((r[(i >> 3) & 7] + ((i >> 6) & 31) * 2) >>> 0); this.cycles += 1; return;
      // ---- SP-relativ
      case 18: b.write32((r[13] + (i & 0xff) * 4) >>> 0, r[(i >> 8) & 7]); this.cycles += 1; return;
      case 19: r[(i >> 8) & 7] = b.read32((r[13] + (i & 0xff) * 4) >>> 0); this.cycles += 1; return;
      // ---- ADR, ADD Rd, SP, #imm
      case 20: r[(i >> 8) & 7] = (((ia + 4) & ~3) + (i & 0xff) * 4) >>> 0; return;
      case 21: r[(i >> 8) & 7] = (r[13] + (i & 0xff) * 4) >>> 0; return;
      // ---- Verschiedenes
      case 22:
      case 23:
        this.execMisc(i);
        return;
      // ---- STM / LDM
      case 24: {
        if ((i & 0xff) === 0) throw new UndefinedInstruction(ia, i); // leere Liste: UNPREDICTABLE
        const rn = (i >> 8) & 7;
        let addr = r[rn];
        for (let k = 0; k < 8; k++) {
          if (i & (1 << k)) {
            b.write32(addr, r[k]);
            addr = (addr + 4) >>> 0;
            this.cycles += 1;
          }
        }
        r[rn] = addr;
        return;
      }
      case 25: {
        if ((i & 0xff) === 0) throw new UndefinedInstruction(ia, i);
        const rn = (i >> 8) & 7;
        let addr = r[rn];
        for (let k = 0; k < 8; k++) {
          if (i & (1 << k)) {
            r[k] = b.read32(addr);
            addr = (addr + 4) >>> 0;
            this.cycles += 1;
          }
        }
        if (!(i & (1 << rn))) r[rn] = addr;
        return;
      }
      // ---- Bedingter Sprung, SVC, UDF
      case 26:
      case 27: {
        const cc = (i >> 8) & 15;
        if (cc === 14) throw new UndefinedInstruction(ia, i);
        if (cc === 15) {
          // Kann SVC nicht sofort angenommen werden (PRIMASK oder gleich/höher priorisierter Handler), wird es zum HardFault.
          if (this.priorityOf(EXC_SVCALL) >= this.executionLimit()) throw new UndefinedInstruction(ia, i);
          this.pending.add(EXC_SVCALL);
          return;
        }
        if (this.cond(cc)) {
          this.pc = (ia + 4 + (((i & 0xff) << 24) >> 23)) >>> 0;
          this.cycles += 1;
        }
        return;
      }
      // ---- Unbedingter Sprung
      case 28:
        this.pc = (ia + 4 + (((i & 0x7ff) << 21) >> 20)) >>> 0;
        this.cycles += 1;
        return;
      // ---- 32-Bit-Befehle
      case 30:
        this.exec32(i, b.read16(ia + 2));
        return;
      default:
        throw new UndefinedInstruction(ia, i);
    }
  }

  private execDataProc(i: number): void {
    const r = this.r;
    const m = r[(i >> 3) & 7];
    const d = i & 7;
    const a = r[d];
    let res: number;
    switch ((i >> 6) & 15) {
      case 0: res = (a & m) >>> 0; break; // ANDS
      case 1: res = (a ^ m) >>> 0; break; // EORS
      case 2: res = this.lsl(a, m & 0xff); break; // LSLS
      case 3: res = this.lsr(a, m & 0xff); break; // LSRS
      case 4: res = this.asr(a, m & 0xff); break; // ASRS
      case 5: res = this.add(a, m, this.c ? 1 : 0, true); r[d] = res; return; // ADCS
      case 6: res = this.add(a, ~m >>> 0, this.c ? 1 : 0, true); r[d] = res; return; // SBCS
      case 7: res = this.ror(a, m & 0xff); break; // RORS
      case 8: this.setNZ((a & m) >>> 0); return; // TST
      case 9: r[d] = this.add(0, ~m >>> 0, 1, true); return; // RSBS (NEG)
      case 10: this.add(a, ~m >>> 0, 1, true); return; // CMP
      case 11: this.add(a, m, 0, true); return; // CMN
      case 12: res = (a | m) >>> 0; break; // ORRS
      case 13: res = Math.imul(a, m) >>> 0; break; // MULS
      case 14: res = (a & ~m) >>> 0; break; // BICS
      default: res = ~m >>> 0; break; // MVNS
    }
    r[d] = res;
    this.setNZ(res);
  }

  private execSpecial(i: number): void {
    const m = (i >> 3) & 15;
    const d = ((i >> 4) & 8) | (i & 7);
    switch ((i >> 8) & 3) {
      case 0: { // ADD Rdn, Rm (ohne Flags)
        const res = (this.rd(d) + this.rd(m)) >>> 0;
        if (d === 15) {
          this.pc = (res & ~1) >>> 0;
          this.cycles += 1;
        } else this.setReg(d, res);
        return;
      }
      case 1: // CMP Rn, Rm
        this.add(this.rd(d), ~this.rd(m) >>> 0, 1, true);
        return;
      case 2: { // MOV Rd, Rm
        const v = this.rd(m);
        if (d === 15) {
          this.jumpFrom = this.ia;
          this.pc = this.jumpTo = (v & ~1) >>> 0;
          this.cycles += 1;
        } else this.setReg(d, v);
        return;
      }
      default: { // BX / BLX
        if (i & 7) throw new UndefinedInstruction(this.ia, i);
        const target = this.rd(m);
        if (i & 0x80) {
          if (m === 15) throw new UndefinedInstruction(this.ia, i);
          this.r[14] = (this.pc | 1) >>> 0;
        }
        this.cycles += 1;
        this.bxWritePC(target);
        return;
      }
    }
  }

  private execMisc(i: number): void {
    const r = this.r;
    const b = this.bus;
    switch ((i >> 8) & 15) {
      case 0: { // ADD/SUB SP, #imm7*4
        const off = (i & 0x7f) * 4;
        r[13] = (i & 0x80 ? r[13] - off : r[13] + off) >>> 0;
        return;
      }
      case 2: { // SXTH, SXTB, UXTH, UXTB
        const v = r[(i >> 3) & 7];
        const d = i & 7;
        switch ((i >> 6) & 3) {
          case 0: r[d] = ((v << 16) >> 16) >>> 0; break;
          case 1: r[d] = ((v << 24) >> 24) >>> 0; break;
          case 2: r[d] = v & 0xffff; break;
          default: r[d] = v & 0xff; break;
        }
        return;
      }
      case 4:
      case 5: { // PUSH
        let n = 0;
        for (let k = 0; k < 8; k++) if (i & (1 << k)) n++;
        if (i & 0x100) n++;
        if (n === 0) throw new UndefinedInstruction(this.ia, i);
        let addr = (r[13] - 4 * n) >>> 0;
        const newSp = addr;
        for (let k = 0; k < 8; k++) {
          if (i & (1 << k)) {
            b.write32(addr, r[k]);
            addr += 4;
          }
        }
        if (i & 0x100) b.write32(addr, r[14]);
        r[13] = newSp;
        this.cycles += n;
        return;
      }
      case 6: // CPSIE / CPSID
        if ((i & 0xffef) !== 0xb662) throw new UndefinedInstruction(this.ia, i);
        this.primask = (i & 0x10) !== 0;
        return;
      case 10: { // REV, REV16, REVSH
        const v = r[(i >> 3) & 7];
        const d = i & 7;
        switch ((i >> 6) & 3) {
          case 0:
            r[d] = (((v & 0xff) << 24) | ((v & 0xff00) << 8) | ((v >>> 8) & 0xff00) | (v >>> 24)) >>> 0;
            break;
          case 1:
            r[d] = ((((v & 0x00ff00ff) << 8) | ((v >>> 8) & 0x00ff00ff)) >>> 0);
            break;
          case 3:
            r[d] = ((((v & 0xff) << 8) | ((v >>> 8) & 0xff)) << 16 >> 16) >>> 0;
            break;
          default:
            throw new UndefinedInstruction(this.ia, i);
        }
        return;
      }
      case 12:
      case 13: { // POP
        if ((i & 0x1ff) === 0) throw new UndefinedInstruction(this.ia, i);
        let addr = r[13];
        let n = 0;
        for (let k = 0; k < 8; k++) {
          if (i & (1 << k)) {
            r[k] = b.read32(addr);
            addr = (addr + 4) >>> 0;
            n++;
          }
        }
        let target = -1;
        if (i & 0x100) {
          target = b.read32(addr);
          addr = (addr + 4) >>> 0;
          n++;
        }
        r[13] = addr;
        this.cycles += n;
        if (target !== -1) {
          this.cycles += 2;                      // zusammen 3 + N (N mit PC)
          this.bxWritePC(target);
        }
        return;
      }
      case 14: // BKPT
        if ((i & 0xff00) !== 0xbe00) throw new UndefinedInstruction(this.ia, i);
        this.pc = this.ia;
        this.halted = 'bkpt';
        return;
      case 15: // Hints: NOP, YIELD, WFE, WFI, SEV
        if ((i & 0xf) !== 0) throw new UndefinedInstruction(this.ia, i); // IT gibt es in ARMv6-M nicht
        // NOP, YIELD und die nicht belegten Hinweise (0xbf50 … 0xbff0) wirken wie NOP, SEV setzt den Merker für WFE (ARMv6-M ARM, Tabelle A5-9)
        if (((i >> 4) & 15) === 2 || ((i >> 4) & 15) === 3) { // WFE, WFI
          this.sleep(((i >> 4) & 15) === 2);
          this.cycles += 1;
        } else if (((i >> 4) & 15) === 4) this.event(); // SEV
        return;
      default:
        throw new UndefinedInstruction(this.ia, i);
    }
  }

  private exec32(hw1: number, hw2: number): void {
    const ia = this.ia;
    this.pc = (ia + 4) >>> 0;

    // BL
    if ((hw2 & 0xd000) === 0xd000) {
      const s = (hw1 >> 10) & 1;
      const j1 = (hw2 >> 13) & 1;
      const j2 = (hw2 >> 11) & 1;
      const i1 = 1 ^ (j1 ^ s);
      const i2 = 1 ^ (j2 ^ s);
      const imm25 = (s << 24) | (i1 << 23) | (i2 << 22) | ((hw1 & 0x3ff) << 12) | ((hw2 & 0x7ff) << 1);
      const off = (imm25 << 7) >> 7;
      this.r[14] = (this.pc | 1) >>> 0;
      this.pc = (ia + 4 + off) >>> 0;
      this.cycles += 2;
      return;
    }
    // MSR
    if ((hw1 & 0xfff0) === 0xf380 && (hw2 & 0xff00) === 0x8800) {
      this.msr(hw2 & 0xff, this.r[hw1 & 15]);
      this.cycles += 2;
      return;
    }
    // MRS
    if (hw1 === 0xf3ef && (hw2 & 0xf000) === 0x8000) {
      this.r[(hw2 >> 8) & 15] = this.mrs(hw2 & 0xff);
      this.cycles += 2;
      return;
    }
    // DSB / DMB / ISB
    if (hw1 === 0xf3bf && (hw2 & 0xff00) === 0x8f00) {
      this.cycles += 2;
      return;
    }
    throw new UndefinedInstruction(ia, hw1);
  }

  private mrs(sysm: number): number {
    switch (sysm) {
      case 0: return this.apsr;
      case 1: return (this.apsr | this.ipsr) >>> 0;
      case 2: return this.apsr;
      case 3: return (this.apsr | this.ipsr) >>> 0;
      case 5: return this.ipsr;
      case 6: return 0;
      case 7: return this.ipsr;
      case 8: return this.spSel === 0 ? this.r[13] : this.msp;
      case 9: return this.spSel === 1 ? this.r[13] : this.psp;
      case 16: return this.primask ? 1 : 0;
      case 20: return this.control;
      default: return 0;
    }
  }

  private msr(sysm: number, v: number): void {
    switch (sysm) {
      case 0:
      case 1:
      case 2:
      case 3:
        this.n = (v >>> 31) === 1;
        this.z = ((v >>> 30) & 1) === 1;
        this.c = ((v >>> 29) & 1) === 1;
        this.v = ((v >>> 28) & 1) === 1;
        return;
      case 8:
        if (this.spSel === 0) this.r[13] = v & ~3;
        else this.msp = (v & ~3) >>> 0;
        return;
      case 9:
        if (this.spSel === 1) this.r[13] = v & ~3;
        else this.psp = (v & ~3) >>> 0;
        return;
      case 16:
        this.primask = (v & 1) === 1;
        return;
      case 20:
        if (!this.handlerMode) {
          this.nPriv = v & 1;
          this.setSpSel((v >> 1) & 1);
        }
        return;
      default:
        return;
    }
  }
}
