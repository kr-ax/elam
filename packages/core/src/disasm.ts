/**
 * Disassembler für den Thumb-Befehlssatz von ARMv6-M (Cortex-M0+).
 * Ausgabe in der üblichen GNU-/UAL-Schreibweise, z. B. `movs r0, #1`.
 * Reine Funktion ohne Abhängigkeit zum Emulator: Der Aufrufer liefert die Halbwörter.
 */

export interface DisasmResult {
  /** 2 oder 4 Byte */
  size: 2 | 4;
  /** Rohcode als Hex, z. B. "2101" oder "f000 f8a2" */
  hex: string;
  /** Mnemonic samt Operanden, z. B. "movs r1, #1". Sprungziele stehen als 0x…-Adresse. */
  text: string;
  /** Ziel bei Sprüngen/Aufrufen (B, Bcc, BL), sonst undefined */
  target?: number;
  /** Adresse und Wert eines PC-relativen Literals (ldr rX, [pc, #n]) */
  literalAddress?: number;
  /** true bei BL/BLX (Unterprogrammaufruf) */
  isCall?: boolean;
}

const R = ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r11', 'r12', 'sp', 'lr', 'pc'];
const COND = ['eq', 'ne', 'cs', 'cc', 'mi', 'pl', 'vs', 'vc', 'hi', 'ls', 'ge', 'lt', 'gt', 'le'];
const hex = (n: number): string => '0x' + (n >>> 0).toString(16);
const sext = (v: number, bits: number): number => (v << (32 - bits)) >> (32 - bits);
const h4 = (n: number): string => n.toString(16).padStart(4, '0');

function regList(mask: number, extra?: string): string {
  const parts: string[] = [];
  for (let i = 0; i < 8; i++) if (mask & (1 << i)) parts.push(R[i]);
  if (extra) parts.push(extra);
  return '{' + parts.join(', ') + '}';
}

function imm(v: number): string {
  return '#' + (v < 10 ? String(v) : hex(v));
}

const SYSREG: Record<number, string> = {
  0: 'apsr', 1: 'iapsr', 2: 'eapsr', 3: 'xpsr', 5: 'ipsr', 6: 'epsr', 7: 'iepsr',
  8: 'msp', 9: 'psp', 16: 'primask', 20: 'control',
};

/** Ist das erste Halbwort der Anfang eines 32-Bit-Befehls? */
export function isThumb32(first: number): boolean {
  const top = first >>> 11;
  return top === 0b11101 || top === 0b11110 || top === 0b11111;
}

/**
 * Zerlegt den Befehl an `addr`.
 * @param read16 liefert das Halbwort an einer (geraden) Adresse
 */
export function disassembleThumb(read16: (addr: number) => number, addr: number): DisasmResult {
  const op = read16(addr) & 0xffff;
  const base: Pick<DisasmResult, 'size' | 'hex'> = { size: 2, hex: h4(op) };
  const mk = (text: string, extra: Partial<DisasmResult> = {}): DisasmResult => ({ ...base, text, ...extra });

  if (isThumb32(op)) return disasm32(read16, addr, op);

  const top5 = op >> 11;
  // ---- Verschiebungen, Addition/Subtraktion
  if (top5 < 3) {
    const imm5 = (op >> 6) & 31;
    const rm = (op >> 3) & 7;
    const rd = op & 7;
    if (top5 === 0 && imm5 === 0) return mk(`movs ${R[rd]}, ${R[rm]}`);
    return mk(`${['lsls', 'lsrs', 'asrs'][top5]} ${R[rd]}, ${R[rm]}, ${imm(top5 === 0 || imm5 !== 0 ? imm5 : 32)}`);
  }
  if (top5 === 3) {
    const rd = op & 7;
    const rn = (op >> 3) & 7;
    const sub = (op >> 9) & 1;
    const isImm = (op >> 10) & 1;
    const f = (op >> 6) & 7;
    const mn = sub ? 'subs' : 'adds';
    if (isImm) return mk(`${mn} ${R[rd]}, ${R[rn]}, ${imm(f)}`);
    return mk(`${mn} ${R[rd]}, ${R[rn]}, ${R[f]}`);
  }
  // ---- MOVS/CMP/ADDS/SUBS mit 8-Bit-Konstante
  if (top5 >= 4 && top5 <= 7) {
    const rd = (op >> 8) & 7;
    const v = op & 0xff;
    const mn = ['movs', 'cmp', 'adds', 'subs'][top5 - 4];
    return mk(`${mn} ${R[rd]}, ${imm(v)}`);
  }
  // ---- Datenverarbeitung, hohe Register, Literal
  if (top5 === 8) {
    if ((op & 0xfc00) === 0x4000) {
      const names = ['ands', 'eors', 'lsls', 'lsrs', 'asrs', 'adcs', 'sbcs', 'rors', 'tst', 'rsbs', 'cmp', 'cmn', 'orrs', 'muls', 'bics', 'mvns'];
      const o = (op >> 6) & 15;
      const rm = (op >> 3) & 7;
      const rd = op & 7;
      if (o === 9) return mk(`rsbs ${R[rd]}, ${R[rm]}, #0`);
      if (o === 13) return mk(`muls ${R[rd]}, ${R[rm]}, ${R[rd]}`);
      return mk(`${names[o]} ${R[rd]}, ${R[rm]}`);
    }
    // 0100 01xx: ADD/CMP/MOV hohe Register, BX/BLX
    const o = (op >> 8) & 3;
    const rm = (op >> 3) & 15;
    const rd = ((op >> 4) & 8) | (op & 7);
    if (o === 0) return mk(`add ${R[rd]}, ${R[rm]}`);
    if (o === 1) return mk(`cmp ${R[rd]}, ${R[rm]}`);
    if (o === 2) return mk(`mov ${R[rd]}, ${R[rm]}`);
    return (op & 0x80) ? mk(`blx ${R[rm]}`, { isCall: true }) : mk(`bx ${R[rm]}`);
  }
  if (top5 === 9) {
    const rt = (op >> 8) & 7;
    const off = (op & 0xff) << 2;
    const la = (((addr + 4) & ~3) + off) >>> 0;
    return mk(`ldr ${R[rt]}, [pc, ${imm(off)}]`, { literalAddress: la });
  }
  // ---- Laden/Speichern mit Registeroffset
  if ((op >> 12) === 5) {
    const names = ['str', 'strh', 'strb', 'ldrsb', 'ldr', 'ldrh', 'ldrb', 'ldrsh'];
    const o = (op >> 9) & 7;
    return mk(`${names[o]} ${R[op & 7]}, [${R[(op >> 3) & 7]}, ${R[(op >> 6) & 7]}]`);
  }
  // ---- Laden/Speichern mit Konstantenoffset
  if ((op >> 13) === 3) {
    const byte = (op >> 12) & 1;
    const load = (op >> 11) & 1;
    const off = ((op >> 6) & 31) * (byte ? 1 : 4);
    const mn = (load ? 'ldr' : 'str') + (byte ? 'b' : '');
    return mk(`${mn} ${R[op & 7]}, [${R[(op >> 3) & 7]}${off ? ', ' + imm(off) : ''}]`);
  }
  if ((op >> 12) === 8) {
    const load = (op >> 11) & 1;
    const off = ((op >> 6) & 31) * 2;
    return mk(`${load ? 'ldrh' : 'strh'} ${R[op & 7]}, [${R[(op >> 3) & 7]}${off ? ', ' + imm(off) : ''}]`);
  }
  if ((op >> 12) === 9) {
    const load = (op >> 11) & 1;
    const off = (op & 0xff) << 2;
    return mk(`${load ? 'ldr' : 'str'} ${R[(op >> 8) & 7]}, [sp${off ? ', ' + imm(off) : ''}]`);
  }
  // ---- ADR / ADD Rd, SP, #imm
  if ((op >> 12) === 10) {
    const rd = (op >> 8) & 7;
    const off = (op & 0xff) << 2;
    if (op & 0x0800) return mk(`add ${R[rd]}, sp, ${imm(off)}`);
    const t = (((addr + 4) & ~3) + off) >>> 0;
    return mk(`adr ${R[rd]}, ${hex(t)}`, { literalAddress: t });
  }
  // ---- Verschiedenes
  if ((op >> 12) === 11) return misc16(op, mk);
  // ---- STM/LDM
  if ((op >> 12) === 12) {
    const load = (op >> 11) & 1;
    const rn = (op >> 8) & 7;
    const list = op & 0xff;
    const wb = load && (list & (1 << rn)) ? '' : '!';
    return mk(`${load ? 'ldm' : 'stm'} ${R[rn]}${wb}, ${regList(list)}`);
  }
  // ---- Bedingte Sprünge, SVC, UDF
  if ((op >> 12) === 13) {
    const c = (op >> 8) & 15;
    if (c === 14) return mk(`udf ${imm(op & 0xff)}`);
    if (c === 15) return mk(`svc ${imm(op & 0xff)}`);
    const t = (addr + 4 + sext(op & 0xff, 8) * 2) >>> 0;
    return mk(`b${COND[c]} ${hex(t)}`, { target: t });
  }
  // ---- Unbedingter Sprung
  if (top5 === 0b11100) {
    const t = (addr + 4 + sext(op & 0x7ff, 11) * 2) >>> 0;
    return mk(`b ${hex(t)}`, { target: t });
  }
  return mk(`.short ${hex(op)}`);
}

function misc16(op: number, mk: (t: string, e?: Partial<DisasmResult>) => DisasmResult): DisasmResult {
  if ((op & 0xff00) === 0xb000) {
    const v = (op & 0x7f) << 2;
    return mk(`${op & 0x80 ? 'sub' : 'add'} sp, sp, ${imm(v)}`);
  }
  if ((op & 0xf500) === 0xb100) {
    // CBZ/CBNZ existiert in ARMv6-M nicht
    return mk(`.short ${hex(op)}`);
  }
  if ((op & 0xff00) === 0xb200) {
    const n = ['sxth', 'sxtb', 'uxth', 'uxtb'][(op >> 6) & 3];
    return mk(`${n} ${R[op & 7]}, ${R[(op >> 3) & 7]}`);
  }
  if ((op & 0xfe00) === 0xb400) return mk(`push ${regList(op & 0xff, op & 0x100 ? 'lr' : undefined)}`);
  if ((op & 0xfe00) === 0xbc00) return mk(`pop ${regList(op & 0xff, op & 0x100 ? 'pc' : undefined)}`);
  if ((op & 0xffe8) === 0xb660) return mk(`${op & 0x10 ? 'cpsid' : 'cpsie'} i`);
  if ((op & 0xff00) === 0xba00) {
    const o = (op >> 6) & 3;
    if (o !== 2) return mk(`${['rev', 'rev16', '', 'revsh'][o]} ${R[op & 7]}, ${R[(op >> 3) & 7]}`);
  }
  if ((op & 0xff00) === 0xbe00) return mk(`bkpt ${imm(op & 0xff)}`);
  if ((op & 0xff00) === 0xbf00 && (op & 0xf) === 0) {
    const h = (op >> 4) & 15;
    const n = ['nop', 'yield', 'wfe', 'wfi', 'sev'][h];
    if (n) return mk(n);
  }
  return mk(`.short ${hex(op)}`);
}

function disasm32(read16: (a: number) => number, addr: number, first: number): DisasmResult {
  const second = read16(addr + 2) & 0xffff;
  const base = { size: 4 as const, hex: `${h4(first)} ${h4(second)}` };
  const mk = (text: string, extra: Partial<DisasmResult> = {}): DisasmResult => ({ ...base, text, ...extra });

  // BL: 11110 S imm10 | 11 J1 1 J2 imm11
  if ((first & 0xf800) === 0xf000 && (second & 0xd000) === 0xd000) {
    const s = (first >> 10) & 1;
    const j1 = (second >> 13) & 1;
    const j2 = (second >> 11) & 1;
    const i1 = (~(j1 ^ s)) & 1;
    const i2 = (~(j2 ^ s)) & 1;
    const off = sext((s << 24) | (i1 << 23) | (i2 << 22) | ((first & 0x3ff) << 12) | ((second & 0x7ff) << 1), 25);
    const t = (addr + 4 + off) >>> 0;
    return mk(`bl ${hex(t)}`, { target: t, isCall: true });
  }
  // MSR: 11110 0 1110 0 Rn | 10 0 0 mask SYSm
  if ((first & 0xfff0) === 0xf380 && (second & 0xff00) === 0x8800) {
    const name = SYSREG[second & 0xff] ?? `sysm${second & 0xff}`;
    return mk(`msr ${name}, ${R[first & 15]}`);
  }
  // MRS: 11110 0 1111 1 0 1111 | 10 0 0 Rd SYSm
  if (first === 0xf3ef && (second & 0xf000) === 0x8000) {
    const name = SYSREG[second & 0xff] ?? `sysm${second & 0xff}`;
    return mk(`mrs ${R[(second >> 8) & 15]}, ${name}`);
  }
  if (first === 0xf3bf && (second & 0xfff0) === 0x8f40) return mk(`dsb ${(second & 15) === 15 ? 'sy' : hex(second & 15)}`);
  if (first === 0xf3bf && (second & 0xfff0) === 0x8f50) return mk(`dmb ${(second & 15) === 15 ? 'sy' : hex(second & 15)}`);
  if (first === 0xf3bf && (second & 0xfff0) === 0x8f60) return mk(`isb ${(second & 15) === 15 ? 'sy' : hex(second & 15)}`);
  return mk(`.word ${hex(((first << 16) | second) >>> 0)}`);
}
