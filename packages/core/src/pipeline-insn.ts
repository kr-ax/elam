/**
 * Befehlsanalyse für das Pipeline-Lehrbuchmodell: Welche Register liest und schreibt ein
 * Befehl, ist er ein Load/Store oder Sprung? Grundlage ist der Disassembler-Text
 * (UAL-Schreibweise, z. B. `adds r1, r0, #1`).
 */

/** Pseudo-Register für die Flags N, Z, C, V (damit cmp → bne als Datenabhängigkeit erscheint). */
export const FLAGS_REG = 16;

export type InsnKind = 'alu' | 'load' | 'store' | 'branch' | 'system';

export interface InsnInfo {
  mnemonic: string;
  kind: InsnKind;
  /** Quellregister, die die ALU bzw. die Adressberechnung in EX braucht (inkl. Flags) */
  reads: number[];
  /** Register mit Speicherdaten (Store): werden erst in MEM gebraucht */
  storeData: number[];
  /** Zielregister (inkl. Flags) */
  writes: number[];
  /** Teil von writes, der erst nach MEM vorliegt (Ergebnis eines Ladebefehls) */
  late: number[];
  flagsSet: boolean;
  flagsRead: boolean;
}

export function regName(n: number): string {
  if (n === FLAGS_REG) return 'Flags';
  if (n === 13) return 'sp';
  if (n === 14) return 'lr';
  if (n === 15) return 'pc';
  return 'r' + n;
}

export function parseRegs(s: string): number[] {
  const out: number[] = [];
  const re = /\b(?:r(\d{1,2})|(sp)|(lr)|(pc))\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[1] !== undefined ? Number(m[1]) : m[2] ? 13 : m[3] ? 14 : 15);
  return out;
}

const COND_B = /^b(eq|ne|cs|cc|mi|pl|vs|vc|hi|ls|ge|lt|gt|le)$/;
const FLAG_SET = new Set(['movs', 'adds', 'subs', 'ands', 'eors', 'lsls', 'lsrs', 'asrs', 'adcs', 'sbcs', 'rors',
  'rsbs', 'orrs', 'bics', 'mvns', 'muls', 'cmp', 'cmn', 'tst']);
const NO_DEST = new Set(['cmp', 'cmn', 'tst']);
/** Zweioperanden-Schreibweise `op rd, x` bedeutet rd = rd op x */
const RMW = new Set(['adds', 'subs', 'add', 'ands', 'eors', 'orrs', 'bics', 'adcs', 'sbcs', 'lsls', 'lsrs', 'asrs', 'rors']);
const LOADS = new Set(['ldr', 'ldrb', 'ldrh', 'ldrsb', 'ldrsh']);
const STORES = new Set(['str', 'strb', 'strh']);
const SYSTEM = new Set(['nop', 'yield', 'wfe', 'wfi', 'sev', 'cpsid', 'cpsie', 'dsb', 'dmb', 'isb', 'svc', 'udf', 'bkpt']);

const uniq = (a: number[]): number[] => [...new Set(a)];

export function analyzeInsn(text: string): InsnInfo {
  const t = text.trim().toLowerCase();
  const sp = t.indexOf(' ');
  const mn = sp < 0 ? t : t.slice(0, sp);
  const ops = sp < 0 ? '' : t.slice(sp + 1);
  const info: InsnInfo = { mnemonic: mn, kind: 'alu', reads: [], storeData: [], writes: [], late: [], flagsSet: false, flagsRead: false };
  const list = ((): number[] => { const m = /\{([^}]*)\}/.exec(ops); return m ? parseRegs(m[1]) : []; })();

  const finish = (): InsnInfo => {
    info.reads = uniq(info.reads.filter((r) => r !== 15));
    info.storeData = uniq(info.storeData.filter((r) => r !== 15));
    info.writes = uniq(info.writes.filter((r) => r !== 15));
    info.late = info.late.filter((r) => r !== 15);
    if (info.flagsSet) info.writes.push(FLAGS_REG);
    if (info.flagsRead) info.reads.push(FLAGS_REG);
    return info;
  };

  if (mn.startsWith('.') || SYSTEM.has(mn)) { info.kind = 'system'; return finish(); }

  // ---- Sprünge
  if (mn === 'b') { info.kind = 'branch'; return finish(); }
  if (COND_B.test(mn)) { info.kind = 'branch'; info.flagsRead = true; return finish(); }
  if (mn === 'bl') { info.kind = 'branch'; info.writes = [14]; return finish(); }
  if (mn === 'bx' || mn === 'blx') {
    info.kind = 'branch';
    info.reads = parseRegs(ops);
    if (mn === 'blx') info.writes = [14];
    return finish();
  }

  // ---- Stack und Mehrfachzugriffe
  if (mn === 'push') { info.kind = 'store'; info.reads = [13]; info.storeData = list; info.writes = [13]; return finish(); }
  if (mn === 'pop') {
    info.kind = 'load'; info.reads = [13]; info.writes = [13, ...list]; info.late = list;
    return finish();
  }
  if (mn === 'ldm' || mn === 'stm') {
    const rn = parseRegs(ops.split('{')[0])[0];
    const wb = ops.includes('!');
    info.reads = [rn];
    if (mn === 'ldm') { info.kind = 'load'; info.writes = [...list, ...(wb ? [rn] : [])]; info.late = list; }
    else { info.kind = 'store'; info.storeData = list; info.writes = wb ? [rn] : []; }
    return finish();
  }

  // ---- Laden/Speichern
  if (LOADS.has(mn) || STORES.has(mn)) {
    const inside = /\[([^\]]*)\]/.exec(ops);
    const addr = inside ? parseRegs(inside[1]) : [];
    const rt = parseRegs(ops.split('[')[0])[0];
    info.reads = addr;
    if (LOADS.has(mn)) { info.kind = 'load'; info.writes = [rt]; info.late = [rt]; }
    else { info.kind = 'store'; info.storeData = [rt]; }
    return finish();
  }

  // ---- Systemregister
  if (mn === 'mrs') { info.writes = [parseRegs(ops)[0]]; return finish(); }
  if (mn === 'msr') { info.reads = parseRegs(ops); return finish(); }

  // ---- ALU
  const regs = parseRegs(ops);
  info.flagsSet = FLAG_SET.has(mn);
  info.flagsRead = mn === 'adcs' || mn === 'sbcs';
  if (NO_DEST.has(mn)) { info.reads = regs; return finish(); }
  const dest = regs[0];
  if (dest !== undefined) {
    info.writes = [dest];
    info.reads = regs.slice(1);
    const operands = ops.split(',').length;
    if (RMW.has(mn) && operands === 2) info.reads.push(dest);
    if (dest === 15) info.kind = 'branch';
  }
  return finish();
}
