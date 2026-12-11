/** Ausgabe-Typen des Pipeline-Lehrbuchmodells (reine Daten, für die Anzeige). */
import type { InsnKind } from './pipeline-insn.ts';

export const PIPELINE_STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;
export type StageName = (typeof PIPELINE_STAGES)[number];

/** none = ideale Pipeline ohne Hazards, stall = nur Wartetakte, forward = Wartetakte + Forwarding */
export type HazardMode = 'none' | 'stall' | 'forward';

export interface DpValue { label: string; value: number }

/** Daten für das Blockdiagramm: was in der jeweiligen Stufe an den Bauteilen anliegt. */
export interface DatapathView {
  /** Operation (Mnemonic), z. B. adds */
  op: string;
  /** ID: gelesene Register mit dem Wert aus der Registerdatei (Stand nach WB) */
  reads: DpValue[];
  /** Konstante im Befehl (#imm) */
  imm?: number;
  /** EX: ALU-Eingänge, Ergebnis und Weiterleitungsquelle je Eingang */
  opA?: DpValue; opB?: DpValue; result?: DpValue;
  fwdA?: string; fwdB?: string;
  /** EX: Flags nach dem Befehl (nur wenn er sie setzt) */
  flagsOut?: { n: boolean; z: boolean; c: boolean; v: boolean };
  taken?: boolean; target?: number;
  /** MEM: Speicherzugriff */
  mem?: { load: boolean; addr: number; size: number; words: DpValue[]; viaSp: boolean };
  /** WB: Register, die geschrieben werden */
  writes: DpValue[];
  /** Zielregister (Namen), z. B. r1, sp, Flags */
  dests: string[];
  /** Befehl wurde vom Emulator schon ausgeführt (ab EX) */
  executed: boolean;
}

export interface SlotView {
  id: number;
  addr: number;
  hex: string;
  text: string;
  comment?: string;
  kind: InsnKind;
  state: 'ok' | 'stalled' | 'flushed';
  /** Erklärung, was der Befehl in dieser Stufe gerade tut */
  detail: string;
  /** Weiterleitungen in dieser Stufe, z. B. "r1 ← EX/MEM" */
  fwd: string[];
  dp: DatapathView;
}

export interface StageView {
  name: StageName;
  slot: SlotView | null;
  /** Leerlauf-Bubble: Grund, sonst null */
  bubble: 'stall' | 'flush' | null;
}

export interface DiagramRow {
  id: number;
  addr: number;
  text: string;
  /** je Spalte: '' | IF | ID | EX | MEM | WB | sIF | sID (Wartetakt) | xIF | xID | xEX (verworfen) | EXf (EX mit Forwarding) */
  cells: string[];
}

export interface PipelineRegView {
  name: string; value: number; changed: boolean;
  /** Neuer Wert, den ein Befehl in EX/MEM schon berechnet hat, der aber noch nicht in WB geschrieben ist */
  pending?: number;
  /** Registernummer (0..14) */
  index: number;
}

export interface PipelineView {
  mode: HazardMode;
  cycle: number;
  retired: number;
  cpi: number | null;
  stallCycles: number;
  flushedInsns: number;
  fetchPc: number;
  /** Neuer PC durch Sprung/Ausnahme in diesem Takt, sonst null */
  redirect: number | null;
  /** Text, falls das Modell nicht weiterlaufen kann (BKPT, Lockup, Schlaf ohne Wecker) */
  stopped: string | null;
  stages: StageView[];
  columns: number[];
  rows: DiagramRow[];
  /** Besonderheiten dieses Takts in Worten */
  events: string[];
  regs: PipelineRegView[];
  flags: { n: boolean; z: boolean; c: boolean; v: boolean };
}

export const EXCEPTION_NAMES: Record<number, string> = {
  2: 'NMI', 3: 'HardFault', 11: 'SVCall', 14: 'PendSV', 15: 'SysTick',
};
export function exceptionName(n: number): string {
  return EXCEPTION_NAMES[n] ?? (n >= 16 ? `IRQ ${n - 16}` : `Ausnahme ${n}`);
}
