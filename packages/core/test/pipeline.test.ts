import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Bus, CortexM0Plus, createStm32c031Bus, PipelineModel, analyzeInsn, regName, loadStm32c031Elf,
  attachStm32c031Gpio, attachStm32c031ScbVtor, attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc,
} from '../src/index.ts';

const FLASH = 0x0800_0000;
const MAIN = FLASH + 0x100;

/** Baut Flash mit Vektortabelle und rohen Thumb-Halbwörtern (ohne Assembler). */
function machine(code: number[]): { cpu: CortexM0Plus; bus: Bus } {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  const vt = new DataView(new ArrayBuffer(0xc0));
  vt.setUint32(0, 0x2000_3000, true);
  vt.setUint32(4, MAIN | 1, true);
  bus.load(FLASH, new Uint8Array(vt.buffer));
  const prog = new DataView(new ArrayBuffer(code.length * 2));
  code.forEach((h, i) => prog.setUint16(i * 2, h, true));
  bus.load(MAIN, new Uint8Array(prog.buffer));
  cpu.reset();
  return { cpu, bus };
}

const MOVS_R0_1 = 0x2001, MOVS_R1_2 = 0x2102, MOVS_R2_3 = 0x2203, MOVS_R3_4 = 0x2304, MOVS_R7_7 = 0x2707;
const ADDS_R1_R0_1 = 0x1c41, LDR_R0_R1 = 0x6808, ADDS_R2_R0_1 = 0x1c42, B_PLUS0 = 0xe000, BKPT = 0xbe00;
const NOP = 0xbf00;
const TAIL = [NOP, NOP, NOP, NOP, NOP, NOP, NOP, NOP, BKPT];
const CMP_R0_0 = 0x2800, BEQ_PLUS0 = 0xd000, BNE_PLUS0 = 0xd100;

function clocks(p: PipelineModel, n: number): void { for (let i = 0; i < n; i++) p.clock(); }

test('ideale Pipeline: jeder Befehl durchläuft IF, ID, EX, MEM, WB nacheinander', () => {
  const { cpu } = machine([MOVS_R0_1, MOVS_R1_2, MOVS_R2_3, MOVS_R3_4, ...TAIL]);
  const p = new PipelineModel(cpu);
  clocks(p, 8);
  const v = p.view();
  assert.deepEqual(v.columns, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(v.rows[0].cells, ['IF', 'ID', 'EX', 'MEM', 'WB', '', '', '']);
  assert.deepEqual(v.rows[1].cells, ['', 'IF', 'ID', 'EX', 'MEM', 'WB', '', '']);
  assert.equal(v.stallCycles, 0);
  assert.equal(v.retired, 4);
});

test('Ausführung im echten Emulator geschieht beim Eintritt in EX', () => {
  const { cpu } = machine([MOVS_R0_1, MOVS_R1_2, ...TAIL]);
  const p = new PipelineModel(cpu);
  clocks(p, 2);
  assert.equal(cpu.r[0], 0);
  p.clock(); // Takt 3: erster Befehl in EX
  assert.equal(cpu.r[0], 1);
  assert.equal(cpu.r[1], 0);
  const ex = p.view().stages[2];
  assert.equal(ex.slot?.text, 'movs r0, #1');
  assert.match(ex.slot!.detail, /r0 = 0x00000001/);
});

test('Registerdatei im Modell wird erst in WB geschrieben', () => {
  const { cpu } = machine([MOVS_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  clocks(p, 4);
  assert.equal(p.view().regs[0].value, 0);
  p.clock();
  const r0 = p.view().regs[0];
  assert.equal(r0.value, 1);
  assert.ok(r0.changed);
});

test('Datenhazard ohne Forwarding: 2 Wartetakte', () => {
  const { cpu } = machine([MOVS_R0_1, ADDS_R1_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.setMode('stall');
  clocks(p, 9);
  const v = p.view();
  assert.equal(v.stallCycles, 2);
  assert.deepEqual(v.rows[1].cells.slice(0, 9), ['', 'IF', 'ID', 'sID', 'sID', 'EX', 'MEM', 'WB', '']);
  assert.equal(cpu.r[1], 2);
});

test('Datenhazard mit Forwarding: kein Wartetakt, Weiterleitung wird angezeigt', () => {
  const { cpu } = machine([MOVS_R0_1, ADDS_R1_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.setMode('forward');
  clocks(p, 4);
  const v = p.view();
  assert.equal(v.stallCycles, 0);
  assert.deepEqual(v.stages[2].slot?.fwd, ['r0 ← EX/MEM']);
  assert.equal(v.rows[1].cells[3], 'EXf');
});

test('Abstand 2 ohne Forwarding: 1 Wartetakt', () => {
  const { cpu } = machine([MOVS_R0_1, MOVS_R3_4, ADDS_R1_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.setMode('stall');
  clocks(p, 12);
  assert.equal(p.view().stallCycles, 1);
});

test('Load-Use-Hazard: mit Forwarding 1 Wartetakt, ohne 2', () => {
  for (const [mode, stalls] of [['forward', 1], ['stall', 2]] as const) {
    const { cpu } = machine([LDR_R0_R1, ADDS_R2_R0_1, ...TAIL]);
    cpu.r[1] = 0x2000_0000;
    const p = new PipelineModel(cpu);
    p.setMode(mode);
    clocks(p, 12);
    assert.equal(p.view().stallCycles, stalls, mode);
  }
});

test('ideale Pipeline (ohne Hazards) hat nie Wartetakte', () => {
  const { cpu } = machine([MOVS_R0_1, ADDS_R1_R0_1, ADDS_R2_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.setMode('none');
  clocks(p, 10);
  assert.equal(p.view().stallCycles, 0);
});

test('Flags: cmp gefolgt von beq ist ohne Forwarding ein Datenhazard', () => {
  const { cpu } = machine([CMP_R0_0, BNE_PLUS0, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.setMode('stall');
  clocks(p, 10);
  assert.equal(p.view().stallCycles, 2);
});

test('genommener Sprung verwirft zwei Befehle und kostet 2 Takte', () => {
  const { cpu } = machine([B_PLUS0, MOVS_R7_7, MOVS_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  clocks(p, 3);
  assert.match(p.view().events.join(' '), /Sprung in EX/);
  p.clock();
  const v = p.view();
  assert.equal(v.flushedInsns, 2);
  assert.equal(v.stages[1].slot, null);
  assert.equal(v.stages[1].bubble, 'flush');
  assert.deepEqual(v.rows[1].cells, ['', 'IF', 'xID', '']);
  assert.deepEqual(v.rows[2].cells, ['', '', 'xIF', '']);
  assert.equal(v.rows[0].cells[2], 'EX');
  clocks(p, 10);
  assert.equal(cpu.r[7], 0, 'falscher Pfad wurde nie ausgeführt');
  assert.equal(cpu.r[0], 1);
});

test('nicht genommener bedingter Sprung kostet nichts', () => {
  const { cpu } = machine([MOVS_R0_1, CMP_R0_0, BEQ_PLUS0, MOVS_R7_7, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.setMode('forward');
  clocks(p, 12);
  assert.equal(p.view().flushedInsns, 0);
  assert.equal(cpu.r[7], 7);
});

test('BKPT hält das Modell an', () => {
  const { cpu } = machine([MOVS_R0_1, BKPT, MOVS_R1_2]);
  const p = new PipelineModel(cpu);
  clocks(p, 10);
  assert.match(p.view().stopped ?? '', /BKPT/);
  const c = p.view().cycle;
  p.clock();
  assert.equal(p.view().cycle, c);
});

test('Ausführung außerhalb des Modells: Pipeline füllt sich neu', () => {
  const { cpu } = machine([MOVS_R0_1, MOVS_R1_2, MOVS_R2_3, ...TAIL]);
  const p = new PipelineModel(cpu);
  clocks(p, 3);
  cpu.step(); // jemand führt außerhalb weiter
  p.clock();
  const v = p.view();
  assert.match(v.events.join(' '), /neu/);
  assert.equal(v.stages[0].slot?.addr, cpu.pc);
  assert.equal(v.stages[1].slot, null);
});

test('clockUntilRetire läuft bis ein Befehl fertig ist', () => {
  const { cpu } = machine([MOVS_R0_1, MOVS_R1_2, ...TAIL]);
  const p = new PipelineModel(cpu);
  p.clockUntilRetire();
  assert.equal(p.view().retired, 1);
  assert.equal(p.view().cycle, 5);
  p.clockUntilRetire();
  assert.equal(p.view().retired, 2);
  assert.equal(p.view().cycle, 6);
});

test('Befehlsanalyse: Quellen, Ziele, Art', () => {
  const a = (t: string) => analyzeInsn(t);
  const n = (x: number[]) => x.map(regName).join(',');
  assert.equal(a('adds r1, r0, #1').kind, 'alu');
  assert.equal(n(a('adds r1, r0, #1').reads), 'r0');
  assert.equal(n(a('adds r1, r0, #1').writes), 'r1,Flags');
  assert.equal(n(a('adds r0, #1').reads), 'r0');
  assert.equal(n(a('movs r2, #5').reads), '');
  assert.equal(n(a('cmp r0, r1').reads), 'r0,r1');
  assert.equal(n(a('cmp r0, r1').writes), 'Flags');
  assert.equal(n(a('ldr r0, [r1, #4]').reads), 'r1');
  assert.equal(n(a('ldr r0, [r1, #4]').late), 'r0');
  assert.equal(n(a('ldr r0, [pc, #4]').reads), '');
  assert.equal(n(a('str r2, [r1, r3]').reads), 'r1,r3');
  assert.equal(n(a('str r2, [r1, r3]').storeData), 'r2');
  assert.equal(a('str r2, [r1]').kind, 'store');
  assert.equal(n(a('push {r4, lr}').storeData), 'r4,lr');
  assert.equal(n(a('push {r4, lr}').writes), 'sp');
  assert.equal(n(a('pop {r4, pc}').writes), 'sp,r4');
  assert.equal(n(a('bne 0x8000100').reads), 'Flags');
  assert.equal(a('bne 0x8000100').kind, 'branch');
  assert.equal(n(a('bl 0x8000100').writes), 'lr');
  assert.equal(n(a('bx lr').reads), 'lr');
  assert.equal(n(a('adcs r0, r1').reads), 'r1,r0,Flags');
  assert.equal(a('wfi').kind, 'system');
  assert.equal(n(a('muls r0, r1, r0').reads), 'r1,r0');
  assert.equal(n(a('lsls r0, r1, #2').reads), 'r1');
  assert.equal(n(a('lsls r0, r1').reads), 'r1,r0');
  assert.equal(n(a('add sp, sp, #8').reads), 'sp');
  assert.equal(n(a('ldm r0!, {r1, r2}').writes), 'r1,r2,r0');
});

// ---------------------------------------------------------------------------
// Gleichwertigkeit mit dem normalen Lauf (echte Firmware, inkl. Interrupts)

function firmware(): CortexM0Plus {
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  attachStm32c031Gpio(bus);
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  loadStm32c031Elf(bus, new Uint8Array(readFileSync(new URL('./fixtures/nucleo-c031c6-blink.elf', import.meta.url))));
  cpu.reset();
  return cpu;
}

for (const mode of ['none', 'stall', 'forward'] as const) {
  test(`Blink-Firmware im Pipeline-Modell (${mode}) liefert exakt denselben Zustand wie der normale Lauf`, () => {
    const a = firmware();
    const p = new PipelineModel(a);
    p.setMode(mode);
    let sawException = false;
    for (let i = 0; i < 60_000; i++) {
      p.clock();
      if (p.view().events.some((e) => e.startsWith('Ausnahme'))) sawException = true;
    }
    const b = firmware();
    for (let i = 0; i < p.steps; i++) b.step();
    assert.equal(a.pc, b.pc);
    assert.equal(a.cycles, b.cycles);
    assert.deepEqual(Array.from(a.r), Array.from(b.r));
    assert.ok(p.view().retired > 15_000, String(p.view().retired));
    if (mode === 'forward') assert.ok(sawException, 'SysTick-Ausnahme wurde im Lauf durchlaufen');
  });
}

test('Mit Forwarding ist die CPI nicht schlechter als ohne', () => {
  const cpi = (mode: 'stall' | 'forward'): number => {
    const p = new PipelineModel(firmware());
    p.setMode(mode);
    for (let i = 0; i < 20_000; i++) p.clock();
    return p.view().cpi!;
  };
  const f = cpi('forward');
  const s = cpi('stall');
  assert.ok(f < s, `forward ${f} < stall ${s}`);
  assert.ok(f >= 1);
});

// ---------------------------------------------------------------- Blockdiagramm-Daten

const PUSH_R4_LR = 0xb510, POP_R4_PC = 0xbd10;

test('SP: Registerdatei zeigt den alten Wert, bis push in WB ist; vorher gibt es einen „pending“-Wert', () => {
  const { cpu } = machine([MOVS_R0_1, PUSH_R4_LR, ADDS_R1_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  const sp = (): { value: number; pending?: number } => p.view().regs.find((r) => r.name === 'SP')!;
  clocks(p, 4); // push steht in EX, der Emulator hat ihn schon ausgeführt
  assert.equal(cpu.sp, 0x2000_2ff8);
  assert.equal(sp().value, 0x2000_3000);
  assert.equal(sp().pending, 0x2000_2ff8);
  clocks(p, 2); // push in WB
  assert.equal(sp().value, 0x2000_2ff8);
  assert.equal(sp().pending, undefined);
});

test('Datenpfad: ALU-Operanden, Ergebnis, Weiterleitung und Speicherzugriff von push', () => {
  const { cpu } = machine([MOVS_R0_1, PUSH_R4_LR, ADDS_R1_R0_1, ...TAIL]);
  const p = new PipelineModel(cpu);
  clocks(p, 4);
  let ex = p.view().stages[2].slot!;
  assert.equal(ex.text.startsWith('push'), true);
  assert.equal(ex.dp.opA?.label, 'sp');
  assert.equal(ex.dp.opA?.value, 0x2000_3000);
  assert.equal(ex.dp.result?.value, 0x2000_2ff8, 'Adresse der Speicherzugriffs');
  clocks(p, 1);
  const mem = p.view().stages[3].slot!;
  assert.equal(mem.dp.mem?.load, false);
  assert.equal(mem.dp.mem?.viaSp, true);
  assert.deepEqual(mem.dp.mem?.words.map((w) => w.label), ['r4', 'lr']);
  ex = p.view().stages[2].slot!;
  assert.equal(ex.text, 'adds r1, r0, #1');
  assert.equal(ex.dp.opA?.label, 'r0');
  assert.equal(ex.dp.opA?.value, 1);
  assert.equal(ex.dp.opB?.value, 1);
  assert.equal(ex.dp.result?.label, 'r1');
  assert.equal(ex.dp.result?.value, 2);
  assert.equal(ex.dp.fwdA, 'MEM/WB');
  clocks(p, 2);
  const wb = p.view().stages[4].slot!;
  assert.equal(wb.text, 'adds r1, r0, #1');
  assert.deepEqual(wb.dp.writes, [{ label: 'r1', value: 2 }]);
});

test('Datenpfad: pop {pc} meldet den neuen PC und redirect', () => {
  const { cpu, bus } = machine([PUSH_R4_LR, NOP, POP_R4_PC, ...TAIL]);
  const p = new PipelineModel(cpu);
  cpu.r[14] = (MAIN + 0x20) | 1;
  bus.load(MAIN + 0x20, new Uint8Array([0x00, 0xbe]));
  let redirect: number | null = null;
  for (let i = 0; i < 8 && redirect === null; i++) { p.clock(); redirect = p.view().redirect; }
  assert.equal(redirect, MAIN + 0x20);
});
