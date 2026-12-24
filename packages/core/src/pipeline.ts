/**
 * Lehrbuchmodell einer klassischen 5-stufigen Pipeline (IF, ID, EX, MEM, WB) über dem Emulator.
 *
 * WICHTIG: Der echte Cortex-M0+ hat nur 2 Stufen (Fetch | Decode+Execute). Dieses Modell ist
 * eine Darstellung für den Unterricht. Die Befehle werden vom echten Emulator ausgeführt,
 * und zwar in dem Takt, in dem sie die Stufe EX betreten. Das Modell verändert nie das Ergebnis.
 *
 * Modellannahmen (wie im Lehrbuch):
 *  - Registerdatei: in der ersten Takthälfte von WB schreiben, in der zweiten von ID lesen.
 *  - Sprünge werden in EX entschieden, es wird „nicht genommen“ vorhergesagt:
 *    ein genommener Sprung verwirft die beiden nachgeholten Befehle (2 Takte Verlust).
 *  - Ohne Forwarding: abhängiger Befehl wartet in ID, bis der Wert in WB geschrieben wird.
 *  - Mit Forwarding: Ergebnisse gehen direkt aus EX/MEM bzw. MEM/WB an EX; nur Load-Use kostet 1 Takt.
 *  - Jeder Befehl durchläuft jede Stufe genau einmal (push/pop/ldm/stm zählen als ein Befehl).
 */
import { disassembleThumb } from './disasm.ts';
import type { CortexM0Plus } from './cpu.ts';
import { analyzeInsn, regName, parseRegs, FLAGS_REG, type InsnInfo } from './pipeline-insn.ts';
import {
  PIPELINE_STAGES, exceptionName,
  type HazardMode, type PipelineView, type SlotView, type DatapathView, type DpValue, type StageView, type DiagramRow, type PipelineRegView,
} from './pipeline-types.ts';

export * from './pipeline-types.ts';
export { analyzeInsn, regName } from './pipeline-insn.ts';
export type { InsnInfo, InsnKind } from './pipeline-insn.ts';

const hex8 = (n: number): string => '0x' + (n >>> 0).toString(16).padStart(8, '0');
const IF = 0, ID = 1, EX = 2, MEM = 3, WB = 4;

interface RegState { r: number[]; n: boolean; z: boolean; c: boolean; v: boolean }

type MemAccess =
  | { type: 'single'; load: boolean; size: 1 | 2 | 4; base: number; index?: number; imm?: number; literal?: number; rt: number }
  | { type: 'multi'; load: boolean; words: number; from: 'sp-' | 'sp' | 'rn'; rn: number; list: number[] };

interface Slot {
  id: number;
  addr: number;
  size: 2 | 4;
  hex: string;
  text: string;
  comment?: string;
  info: InsnInfo;
  mem?: MemAccess;
  state: 'ok' | 'flushed';
  flushWhy: string;
  stalled: boolean;
  stallWhy: string;
  fwd: string[];
  // Ergebnis der Ausführung
  executed: boolean;
  after?: RegState;
  taken?: boolean;
  target?: number;
  ea?: number;
  memValue?: number;
  wrote: string[];
  /** Registerstand unmittelbar vor der Ausführung (für das Blockdiagramm) */
  pre?: number[];
  pcAfter?: number;
}
interface Bubble { bubble: 'stall' | 'flush' }
type Cell = Slot | Bubble | null;
const isSlot = (c: Cell): c is Slot => c !== null && !('bubble' in c);
const STALL: Bubble = { bubble: 'stall' };
const FLUSH: Bubble = { bubble: 'flush' };

interface Hazard { regs: number[]; producer: Slot; loadUse: boolean }

export interface PipelineOptions {
  /** Liefert einen Symbolnamen für Sprungziele, z. B. "delay+4" */
  symbolize?: (addr: number) => string | undefined;
}

export class PipelineModel {
  mode: HazardMode = 'forward';
  cycle = 0;
  retired = 0;
  stallCycles = 0;
  flushedInsns = 0;
  /** Anzahl der cpu.step()-Aufrufe (zum Vergleich mit einem normalen Lauf) */
  steps = 0;
  stopped: string | null = null;
  /** Neuer PC durch Sprung/Ausnahme im letzten Takt */
  private redirect: number | null = null;

  private stages: Cell[] = [null, null, null, null, null];
  private fetchPc = 0;
  private syncPc = 0;
  private nextId = 0;
  private events: string[] = [];
  private regfile: RegState;
  private changed = new Set<number>();
  private readonly history: Array<{ id: number; addr: number; text: string; cells: Map<number, string> }> = [];
  private readonly rowById = new Map<number, { id: number; addr: number; text: string; cells: Map<number, string> }>();

  private readonly cpu: CortexM0Plus;
  private readonly opts: PipelineOptions;

  constructor(cpu: CortexM0Plus, opts: PipelineOptions = {}) {
    this.cpu = cpu;
    this.opts = opts;
    this.fetchPc = this.syncPc = cpu.pc;
    this.regfile = this.snapshotRegs();
  }

  private snapshotRegs(): RegState {
    const c = this.cpu;
    return { r: Array.from(c.r.subarray(0, 15)), n: c.n, z: c.z, c: c.c, v: c.v };
  }

  /** Pipeline leeren und ab dem aktuellen PC neu füllen (z. B. nach Einzelschritt außerhalb des Modells). */
  invalidate(why = 'Pipeline geleert.'): void {
    this.stages = [null, null, null, null, null];
    this.fetchPc = this.syncPc = this.cpu.pc;
    this.regfile = this.snapshotRegs();
    this.changed.clear();
    this.events = [why];
    if (this.stopped && !this.cpu.halted && !this.cpu.locked) this.stopped = null;
  }

  setMode(mode: HazardMode): void { this.mode = mode; }

  // ------------------------------------------------------------------ Holen

  private fetch(addr: number): Slot {
    const id = ++this.nextId;
    let text = '(kein Befehl)';
    let size: 2 | 4 = 2;
    let hex = '';
    let comment: string | undefined;
    let info = analyzeInsn('nop');
    let mem: MemAccess | undefined;
    if (addr < 0x4000_0000) {
      try {
        const d = disassembleThumb((a) => this.cpu.bus.read16(a), addr);
        text = d.text; size = d.size; hex = d.hex;
        info = analyzeInsn(d.text);
        if (d.target !== undefined) {
          const s = this.opts.symbolize?.(d.target);
          comment = '→ ' + (s ?? hex8(d.target));
        }
        mem = this.parseMem(d.text, d.literalAddress);
      } catch { /* nicht lesbar: bleibt „kein Befehl“ */ }
    }
    const row = { id, addr, text, cells: new Map<number, string>() };
    this.history.push(row);
    this.rowById.set(id, row);
    if (this.history.length > 80) this.rowById.delete(this.history.shift()!.id);
    return { id, addr, size, hex, text, comment, info, mem, state: 'ok', flushWhy: '', stalled: false, stallWhy: '',
      fwd: [], executed: false, wrote: [] };
  }

  private parseMem(text: string, literal?: number): MemAccess | undefined {
    const t = text.toLowerCase();
    const mn = t.split(' ')[0];
    const load = mn.startsWith('ldr');
    if (load || mn.startsWith('str')) {
      const size: 1 | 2 | 4 = mn.endsWith('b') ? 1 : mn.endsWith('h') ? 2 : mn.endsWith('sb') ? 1 : mn.endsWith('sh') ? 2 : 4;
      const inside = /\[([^\]]*)\]/.exec(t);
      if (!inside) return undefined;
      const parts = inside[1].split(',').map((s) => s.trim());
      const base = parseRegs(parts[0])[0];
      const rt = parseRegs(t.split('[')[0])[0];
      const m: MemAccess = { type: 'single', load, size, base, rt, literal };
      if (parts[1]) {
        if (parts[1].startsWith('#')) m.imm = Number(parts[1].slice(1));
        else m.index = parseRegs(parts[1])[0];
      }
      return m;
    }
    if (mn === 'push' || mn === 'pop' || mn === 'ldm' || mn === 'stm') {
      const l = /\{([^}]*)\}/.exec(t);
      const list = l ? parseRegs(l[1]) : [];
      const words = list.length;
      const rn = mn === 'ldm' || mn === 'stm' ? parseRegs(t.split('{')[0])[0] : 13;
      return { type: 'multi', load: mn === 'pop' || mn === 'ldm', words, from: mn === 'push' ? 'sp-' : mn === 'pop' ? 'sp' : 'rn', rn, list };
    }
    return undefined;
  }

  // ------------------------------------------------------------------ Takt

  /** Ein Pipeline-Takt: alle fünf Stufen rücken weiter. */
  clock(): void {
    const cpu = this.cpu;
    this.events = [];
    this.redirect = null;
    if (this.stopped) { this.events.push(this.stopped); return; }
    if (cpu.halted || cpu.locked) {
      this.stopped = cpu.halted === 'bkpt' ? 'CPU angehalten (BKPT).' : 'CPU-Lockup (HardFault im Handler).';
      this.events.push(this.stopped);
      return;
    }
    if (cpu.pc !== this.syncPc) {
      this.invalidate('Die Ausführung lief außerhalb des Modells weiter: Die Pipeline füllt sich neu ab dem PC.');
    }
    this.cycle++;
    const old = this.stages;
    for (const c of old) if (isSlot(c)) { c.stalled = false; c.stallWhy = ''; }
    const mv = (c: Cell): Cell => (isSlot(c) && c.state === 'flushed' ? FLUSH : c);
    const nw: Cell[] = [null, null, null, null, null];
    nw[WB] = mv(old[MEM]);
    nw[MEM] = mv(old[EX]);
    const w = nw[WB];
    if (isSlot(w) && w.after) this.commit(w);

    const d = old[ID];
    const hz = isSlot(d) && d.state === 'ok' ? this.checkHazard(d, old[EX], old[MEM]) : null;
    if (hz && isSlot(d)) {
      const names = hz.regs.map(regName).join(', ');
      const p = hz.producer.text;
      d.stalled = true;
      d.stallWhy = hz.loadUse
        ? `Load-Use-Hazard: ${names} liegt erst nach MEM von «${p}» vor – selbst mit Forwarding ein Wartetakt`
        : `Datenhazard (RAW): ${names} wird von «${p}» erst in WB geschrieben, also muss «${d.text}» in ID warten`;
      nw[EX] = STALL;
      nw[ID] = d;
      nw[IF] = old[IF];
      if (isSlot(old[IF])) old[IF].stalled = true;
      this.stallCycles++;
      this.events.push('Stall: ' + d.stallWhy + '. In EX entsteht eine Bubble.');
    } else {
      nw[EX] = mv(d);
      nw[ID] = mv(old[IF]);
      const f = this.fetch(this.fetchPc);
      this.fetchPc = (this.fetchPc + f.size) >>> 0;
      nw[IF] = f;
      if (this.mode === 'stall' && isSlot(d) && d.state === 'ok') {
        const p = old[WB];
        if (isSlot(p) && p.state === 'ok') {
          const hit = d.info.reads.filter((r) => p.info.writes.includes(r));
          if (hit.length) {
            this.events.push(`ID liest ${hit.map(regName).join(', ')}: «${p.text}» schreibt in der 1. Takthälfte von WB, ID liest in der 2. – der neue Wert ist schon da.`);
          }
        }
      }
    }

    const s = nw[EX];
    if (isSlot(s) && s.state === 'ok') this.execute(nw, s);

    PIPELINE_STAGES.forEach((name, i) => {
      const c = nw[i];
      if (!isSlot(c)) return;
      const row = this.rowById.get(c.id);
      if (!row) return;
      let code: string = c.state === 'flushed' ? 'x' + name : c.stalled ? 's' + name : name;
      if (i === EX && c.state === 'ok' && c.fwd.length) code = 'EXf';
      row.cells.set(this.cycle, code);
    });
    this.stages = nw;
  }

  /** Takte, bis ein weiterer Befehl in WB angekommen ist (höchstens `max`). */
  clockUntilRetire(max = 64): void {
    const before = this.retired;
    const evs: string[] = [];
    for (let i = 0; i < max && !this.stopped; i++) {
      this.clock();
      evs.push(...this.events);
      if (this.retired > before) break;
    }
    this.events = evs;
  }

  private commit(w: Slot): void {
    const prev = this.regfile;
    const now = w.after!;
    this.changed.clear();
    for (let i = 0; i < 15; i++) if (prev.r[i] !== now.r[i]) this.changed.add(i);
    if (prev.n !== now.n || prev.z !== now.z || prev.c !== now.c || prev.v !== now.v) this.changed.add(FLAGS_REG);
    this.regfile = now;
    this.retired++;
  }

  private checkHazard(d: Slot, ex: Cell, mem: Cell): Hazard | null {
    if (this.mode === 'none') return null;
    if (this.mode === 'stall') {
      const need = [...d.info.reads, ...d.info.storeData];
      for (const p of [ex, mem]) {
        if (!isSlot(p) || p.state !== 'ok') continue;
        const hit = need.filter((r) => p.info.writes.includes(r));
        if (hit.length) return { regs: [...new Set(hit)], producer: p, loadUse: false };
      }
      return null;
    }
    if (isSlot(ex) && ex.state === 'ok') {
      const hit = d.info.reads.filter((r) => ex.info.late.includes(r));
      if (hit.length) return { regs: [...new Set(hit)], producer: ex, loadUse: true };
    }
    return null;
  }

  // ------------------------------------------------------------ Ausführen (EX)

  private execute(nw: Cell[], s: Slot): void {
    const cpu = this.cpu;

    if (this.mode === 'forward') {
      for (const r of s.info.reads) {
        const a = nw[MEM];
        const b = nw[WB];
        const from = isSlot(a) && a.state === 'ok' && a.info.writes.includes(r) ? 'EX/MEM'
          : isSlot(b) && b.state === 'ok' && b.info.writes.includes(r) ? 'MEM/WB' : null;
        if (from) {
          s.fwd.push(`${regName(r)} ← ${from}`);
          this.events.push(`Forwarding: ${regName(r)} geht direkt aus dem ${from}-Register an die ALU – kein Wartetakt nötig.`);
        }
      }
    }

    if (cpu.sleeping) {
      const ff = cpu.fastForward;
      const ceil = cpu.fastForwardCeiling;
      const c0 = cpu.cycles;
      const depth0 = cpu.active.length;
      cpu.fastForward = true;
      cpu.fastForwardCeiling = c0 + 480_000_000;
      let guard = 0;
      while (cpu.sleeping && !cpu.halted && guard++ < 100_000) { cpu.step(); this.steps++; }
      cpu.fastForward = ff;
      cpu.fastForwardCeiling = ceil;
      this.syncPc = cpu.pc;
      if (cpu.sleeping) {
        this.stopped = 'CPU schläft (WFI) und kein Ereignis weckt sie auf.';
        this.events.push(this.stopped);
        this.flushAll(nw, s, 'CPU schläft');
        return;
      }
      this.events.push(`Die CPU hat geschlafen (WFI) und wurde nach ${(cpu.cycles - c0).toLocaleString('de-DE')} Zyklen geweckt.`);
      if (cpu.active.length > depth0) { this.exceptionFlush(nw, s); return; }
    }

    const regs0 = Array.from(cpu.r);
    s.pre = regs0.slice(0, 16);
    const depth = cpu.active.length;
    s.ea = this.effectiveAddress(s, regs0);
    cpu.step();
    this.steps++;
    this.syncPc = cpu.pc;
    s.pcAfter = cpu.pc >>> 0;
    if (cpu.active.length > depth) { this.exceptionFlush(nw, s); return; }

    s.executed = true;
    s.after = this.snapshotRegs();
    for (const wr of s.info.writes) {
      if (wr === FLAGS_REG) {
        const a = s.after;
        s.wrote.push(`Flags NZCV = ${+a.n}${+a.z}${+a.c}${+a.v}`);
      } else s.wrote.push(`${regName(wr)} = ${hex8(s.after.r[wr])}`);
    }
    const m = s.mem;
    if (m?.type === 'single') {
      const mask = (v: number): number => (m.size === 4 ? v >>> 0 : v & ((1 << (m.size * 8)) - 1));
      s.memValue = mask(m.load ? s.after.r[m.rt] : regs0[m.rt]);
    }
    if (cpu.halted || cpu.locked) {
      this.stopped = cpu.halted === 'bkpt' ? 'BKPT erreicht: CPU angehalten.' : 'CPU-Lockup (HardFault im Handler).';
      this.events.push(this.stopped);
      return;
    }
    s.taken = cpu.pc !== ((s.addr + s.size) >>> 0);
    if (s.taken) {
      s.target = cpu.pc;
      this.redirect = cpu.pc >>> 0;
      const sym = this.opts.symbolize?.(cpu.pc);
      this.flushAhead(nw, 'falscher Pfad: Sprung wurde genommen');
      this.fetchPc = cpu.pc;
      this.events.push(`Sprung in EX entschieden («${s.text}»): Ziel ${hex8(cpu.pc)}${sym ? ' (' + sym + ')' : ''}. Die zwei nachgeholten Befehle in IF und ID werden verworfen – 2 Takte gehen verloren.`);
    }
  }

  private effectiveAddress(s: Slot, regs: number[]): number | undefined {
    const m = s.mem;
    if (!m) return undefined;
    if (m.type === 'single') {
      if (m.literal !== undefined) return m.literal;
      const a = (regs[m.base] ?? 0) + (m.index !== undefined ? regs[m.index] ?? 0 : m.imm ?? 0);
      return a >>> 0;
    }
    if (m.from === 'sp-') return (regs[13] - 4 * m.words) >>> 0;
    if (m.from === 'sp') return regs[13] >>> 0;
    return regs[m.rn] >>> 0;
  }

  private flushAhead(nw: Cell[], why: string): void {
    for (const i of [ID, IF]) {
      const c = nw[i];
      if (isSlot(c) && c.state === 'ok') { c.state = 'flushed'; c.flushWhy = why; this.flushedInsns++; }
    }
  }

  private flushAll(nw: Cell[], s: Slot, why: string): void {
    this.flushAhead(nw, why);
    s.state = 'flushed';
    s.flushWhy = why;
    this.flushedInsns++;
  }

  private exceptionFlush(nw: Cell[], s: Slot): void {
    const cpu = this.cpu;
    this.flushAll(nw, s, 'Ausnahme');
    this.fetchPc = cpu.pc;
    this.redirect = cpu.pc >>> 0;
    const sym = this.opts.symbolize?.(cpu.pc);
    this.events.push(`Ausnahme ${exceptionName(cpu.ipsr)}: Die Befehle in IF, ID und EX werden verworfen, die Pipeline füllt sich neu ab ${hex8(cpu.pc)}${sym ? ' (' + sym + ')' : ''}.`);
  }

  // ------------------------------------------------------------------ Anzeige

  private describe(c: Slot, stage: number): string {
    if (c.state === 'flushed') return `verworfen (${c.flushWhy})`;
    const val = (v: number | undefined, size: number): string => '0x' + ((v ?? 0) >>> 0).toString(16).padStart(size * 2, '0');
    switch (stage) {
      case IF: return `holt den Befehl von ${hex8(c.addr)}`;
      case ID: {
        if (c.stalled) return 'wartet: ' + c.stallWhy;
        const rd = c.info.reads.map(regName);
        const sd = c.info.storeData.map(regName);
        const parts = [rd.length ? `dekodiert, liest ${rd.join(', ')}` : 'dekodiert (liest keine Register)'];
        if (sd.length) parts.push(`Speicherdaten: ${sd.join(', ')}`);
        return parts.join(' · ');
      }
      case EX: {
        if (!c.executed) return 'wird ausgeführt';
        if (c.info.kind === 'branch') {
          const base = c.taken ? `Sprung genommen → ${hex8(c.target ?? 0)}` : 'Sprung nicht genommen, es geht linear weiter';
          const lr = c.wrote.filter((x) => x.startsWith('lr'));
          return lr.length ? `${base} · ${lr.join(', ')}` : base;
        }
        if (c.info.kind === 'load' || c.info.kind === 'store') {
          return c.ea !== undefined ? `berechnet die Adresse ${hex8(c.ea)}` : 'berechnet die Adresse';
        }
        if (c.info.kind === 'system') return 'keine Wirkung auf Register oder Speicher';
        return c.wrote.length ? `ALU: ${c.wrote.join(', ')}` : 'ALU';
      }
      case MEM: {
        const m = c.mem;
        if (m?.type === 'single') {
          return m.load ? `liest ${m.size} Byte von ${hex8(c.ea ?? 0)} → ${val(c.memValue, m.size)}`
            : `schreibt ${val(c.memValue, m.size)} nach ${hex8(c.ea ?? 0)}`;
        }
        if (m?.type === 'multi') return `${m.load ? 'liest' : 'schreibt'} ${m.words} Wörter ab ${hex8(c.ea ?? 0)}`;
        return 'kein Speicherzugriff';
      }
      default: return c.wrote.length ? `schreibt ${c.wrote.join(', ')}` : 'schreibt nichts zurück';
    }
  }


  /** Daten für das Blockdiagramm. Werte vor EX stammen aus der Registerdatei (Stand nach WB). */
  private datapath(c: Slot): DatapathView {
    const info = c.info;
    const regs = info.reads.filter((r) => r !== FLAGS_REG);
    const immM = /#(-?(?:0x[0-9a-f]+|\d+))/i.exec(c.text);
    const imm = immM ? Number(immM[1]) : undefined;
    const dp: DatapathView = {
      op: info.mnemonic, reads: [], writes: [], executed: c.executed,
      dests: [...info.writes.filter((r) => r !== FLAGS_REG).map(regName), ...(info.flagsSet ? ['Flags'] : [])],
      ...(imm !== undefined ? { imm } : {}),
    };
    const rf = this.regfile.r;
    dp.reads = [...regs, ...info.storeData.filter((r) => !regs.includes(r))].map((r) => ({ label: regName(r), value: rf[r] >>> 0 }));
    if (!c.executed || !c.after || !c.pre) return dp;

    const pre = c.pre;
    const val = (r: number): DpValue => ({ label: regName(r), value: pre[r] >>> 0 });
    const aReg = regs[0];
    const bReg = regs[1];
    if (aReg !== undefined) dp.opA = val(aReg);
    if (bReg !== undefined) dp.opB = val(bReg);
    else if (imm !== undefined) dp.opB = { label: '#' + imm, value: imm >>> 0 };
    const fwdOf = (label: string | undefined): string | undefined => {
      if (!label) return undefined;
      const f = c.fwd.find((x) => x.startsWith(label + ' ←'));
      return f ? f.slice(label.length + 3) : undefined;
    };
    dp.fwdA = fwdOf(dp.opA?.label);
    dp.fwdB = bReg !== undefined ? fwdOf(dp.opB?.label) : undefined;

    const a = dp.opA?.value ?? 0;
    const b = dp.opB?.value ?? 0;
    const dest = info.writes.find((r) => r !== FLAGS_REG);
    switch (info.kind) {
      case 'alu':
        if (dest !== undefined) dp.result = { label: regName(dest), value: c.after.r[dest] >>> 0 };
        else if (info.mnemonic === 'cmp') dp.result = { label: 'a − b', value: (a - b) >>> 0 };
        else if (info.mnemonic === 'cmn') dp.result = { label: 'a + b', value: (a + b) >>> 0 };
        else if (info.mnemonic === 'tst') dp.result = { label: 'a AND b', value: (a & b) >>> 0 };
        break;
      case 'load':
      case 'store':
        if (c.ea !== undefined) dp.result = { label: 'Adresse', value: c.ea >>> 0 };
        break;
      case 'branch':
        dp.taken = !!c.taken;
        if (c.taken) { dp.target = c.target; dp.result = { label: 'Ziel', value: (c.target ?? 0) >>> 0 }; }
        break;
      default: break;
    }
    if (info.flagsSet) dp.flagsOut = { n: c.after.n, z: c.after.z, c: c.after.c, v: c.after.v };

    const m = c.mem;
    if (m && c.ea !== undefined) {
      if (m.type === 'single') {
        dp.mem = { load: m.load, addr: c.ea >>> 0, size: m.size, viaSp: false, words: [{ label: regName(m.rt), value: (c.memValue ?? 0) >>> 0 }] };
      } else {
        const words = m.list.map((r) => ({
          label: regName(r),
          value: (m.load ? (r === 15 ? c.pcAfter ?? 0 : c.after!.r[r]) : pre[r]) >>> 0,
        }));
        dp.mem = { load: m.load, addr: c.ea >>> 0, size: 4, words, viaSp: m.from !== 'rn' };
      }
    }
    for (const wr of info.writes) {
      if (wr === FLAGS_REG) continue;
      dp.writes.push({ label: regName(wr), value: c.after.r[wr] >>> 0 });
    }
    if (m?.type === 'multi' && m.load && m.list.includes(15)) dp.writes.push({ label: 'pc', value: (c.pcAfter ?? 0) >>> 0 });
    return dp;
  }

  view(): PipelineView {
    const stages: StageView[] = PIPELINE_STAGES.map((name, i) => {
      const c = this.stages[i];
      if (!isSlot(c)) return { name, slot: null, bubble: c ? c.bubble : null };
      const slot: SlotView = {
        id: c.id, addr: c.addr, hex: c.hex, text: c.text, comment: c.comment, kind: c.info.kind,
        state: c.state === 'flushed' ? 'flushed' : c.stalled ? 'stalled' : 'ok',
        detail: this.describe(c, i), fwd: i === EX ? c.fwd : [], dp: this.datapath(c),
      };
      return { name, slot, bubble: null };
    });
    const first = Math.max(1, this.cycle - 15);
    const columns: number[] = [];
    for (let k = first; k <= this.cycle; k++) columns.push(k);
    const rows: DiagramRow[] = [];
    for (const h of this.history) {
      const cells = columns.map((k) => h.cells.get(k) ?? '');
      if (cells.some((x) => x)) rows.push({ id: h.id, addr: h.addr, text: h.text, cells });
    }
    const f = this.regfile;
    const regs: PipelineRegView[] = [];
    for (let i = 0; i < 15; i++) {
      const rv: PipelineRegView = { name: i < 13 ? 'r' + i : i === 13 ? 'SP' : 'LR', value: f.r[i] >>> 0, changed: this.changed.has(i), index: i };
      // Noch nicht geschriebener Wert: der jüngste Befehl in EX oder MEM, der dieses Register schreibt
      for (const st of [this.stages[EX], this.stages[MEM]]) {
        if (isSlot(st) && st.state === 'ok' && st.executed && st.after && st.info.writes.includes(i)) {
          const v = st.after.r[i] >>> 0;
          if (v !== rv.value) rv.pending = v;
          break;
        }
      }
      regs.push(rv);
    }
    return {
      mode: this.mode, cycle: this.cycle, retired: this.retired,
      cpi: this.retired > 0 ? this.cycle / this.retired : null,
      stallCycles: this.stallCycles, flushedInsns: this.flushedInsns, fetchPc: this.fetchPc, redirect: this.redirect,
      stopped: this.stopped, stages, columns, rows: rows.slice(-14), events: this.events, regs,
      flags: { n: f.n, z: f.z, c: f.c, v: f.v },
    };
  }
}
