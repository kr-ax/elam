// Zyklenzahlen aller Befehle nach dem Cortex-M0+ Technical Reference Manual, ARM DDI 0484C, Tabelle 3-1 (seit 0.27.0),
// und vollständiges Sichern/Wiederherstellen bei Ausnahmen (Register, Flags, Ausrichtung, MSP/PSP).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bus, CortexM0Plus, createStm32c031Bus } from '../src/index.ts';

const BASE = 0x0800_0100, RAM = 0x2000_1000;

function rig(code: number[], handler: number[] = [0x4770]): { bus: Bus; cpu: CortexM0Plus } {
  const bus = createStm32c031Bus();
  const half = (a: number, h: number[]): void => bus.load(a, h.flatMap((x) => [x & 255, x >> 8]));
  const word = (a: number, v: number): void => half(a, [v & 0xffff, v >>> 16]);
  word(0x0800_0000, 0x2000_3000); word(0x0800_0004, BASE | 1);
  for (let e = 2; e < 48; e++) word(0x0800_0000 + 4 * e, 0x0800_0801);
  half(BASE, code); half(0x0800_0800, handler);
  const cpu = new CortexM0Plus(bus);
  cpu.reset();
  return { bus, cpu };
}

/** Register: r0 = RAM-Adresse, r1 = 0, r2 = Sprungziel (Thumb); Z = 1 */
const kosten = (code: number[]): number => {
  const { cpu } = rig(code);
  cpu.r[0] = RAM; cpu.r[1] = 0; cpu.r[2] = 0x0800_0201; cpu.r[13] = 0x2000_2000; cpu.r[14] = 0x0800_0201; cpu.z = true;
  for (let i = 0; i < 9; i++) cpu.bus.write32(0x2000_2000 + 4 * i, 0x0800_0201);
  return cpu.step();
};

test('Zyklenzahlen nach Tabelle 3-1', () => {
  const tabelle: Array<[string, number[], number]> = [
    ['movs r3, #1', [0x2301], 1], ['mov r8, r1', [0x4688], 1], ['mov pc, r2', [0x4697], 2], ['add pc, r1', [0x448f], 2],
    ['adds r3, r1, #1', [0x1c4b], 1], ['adcs r1, r1', [0x4149], 1], ['muls r3, r1', [0x434b], 1], ['cmp r1, #0', [0x2900], 1],
    ['ands r1, r1', [0x4009], 1], ['lsls r1, r1, #3', [0x00c9], 1], ['rors r1, r1', [0x41c9], 1], ['uxtb r1, r1', [0xb2c9], 1], ['rev r1, r1', [0xba09], 1],
    ['adr r3, …', [0xa300], 1], ['add r3, sp, #4', [0xab01], 1], ['sub sp, #8', [0xb082], 1],
    ['ldr r3, [r0]', [0x6803], 2], ['ldrh r3, [r0]', [0x8803], 2], ['ldrb r3, [r0]', [0x7803], 2], ['ldrsh r3, [r0, r1]', [0x5e43], 2],
    ['ldr r3, [pc]', [0x4b00], 2], ['ldr r3, [sp]', [0x9b00], 2], ['str r3, [r0]', [0x6003], 2], ['strh r3, [r0]', [0x8003], 2], ['strb r3, [r0, r1]', [0x5443], 2],
    ['ldm r0!, {r3}', [0xc808], 2], ['ldm r0!, {r3-r7}', [0xc8f8], 6], ['stm r0!, {r3-r7}', [0xc0f8], 6],
    ['push {r3}', [0xb408], 2], ['push {r4-r7, lr}', [0xb5f0], 6], ['pop {r3}', [0xbc08], 2], ['pop {r4-r7}', [0xbcf0], 5],
    ['pop {pc}', [0xbd00], 4], ['pop {r4-r7, pc}', [0xbdf0], 8],
    ['beq (genommen)', [0xd000], 2], ['bne (nicht genommen)', [0xd100], 1], ['b', [0xe000], 2], ['bl', [0xf000, 0xf800], 3], ['bx lr', [0x4770], 2], ['blx r2', [0x4790], 2],
    ['mrs r3, primask', [0xf3ef, 0x8310], 3], ['msr primask, r1', [0xf381, 0x8810], 3], ['cpsid i', [0xb672], 1],
    ['dsb', [0xf3bf, 0x8f4f], 3], ['dmb', [0xf3bf, 0x8f5f], 3], ['isb', [0xf3bf, 0x8f6f], 3],
    ['nop', [0xbf00], 1], ['sev', [0xbf40], 1], ['wfe', [0xbf20], 2], ['wfi', [0xbf30], 2],
  ];
  assert.deepEqual(tabelle.map(([name, code]) => `${name}: ${kosten(code)}`), tabelle.map(([name, , n]) => `${name}: ${n}`));
});

test('Ausnahme: alle Register, Flags und der SP sind danach unverändert – jede Flag-Kombination, beide Stackpointer, beide Ausrichtungen', () => {
  // Handler verändert r0–r3, r12 und die Flags
  const handler = [0x2000, 0x43c0, 0x4601, 0x4602, 0x4603, 0x4684 /* mov r12, r0 */, 0x1c40 /* adds r0, r0, #1 */, 0x4770];
  for (const psp of [false, true]) for (const sp of [0x2000_2000, 0x2000_1ffc]) for (let f = 0; f < 16; f++) {
    const { bus, cpu } = rig([0xbf00, 0xbf00, 0xbf00, 0xe7fe], handler);
    if (psp) { bus.load(BASE, [0x82, 0xf3, 0x14, 0x88]); cpu.r[2] = 2; cpu.step(); }      // msr control, r2
    for (let i = 0; i < 13; i++) cpu.r[i] = 0x1111_1111 * i + 0x100;
    cpu.r[13] = sp; cpu.r[14] = 0x0800_0abd;
    cpu.n = !!(f & 8); cpu.z = !!(f & 4); cpu.c = !!(f & 2); cpu.v = !!(f & 1);
    const vorher = cpu.snapshot();
    cpu.pend(16);
    cpu.step();
    const rahmen = sp - 0x20 & ~7;
    assert.equal(cpu.r[14], psp ? 0xffff_fffd : 0xffff_fff9, 'EXC_RETURN');
    assert.equal(cpu.ipsr, 16);
    assert.deepEqual([0, 1, 2, 3, 12].map((_, i) => bus.read32(rahmen + 4 * i)), [0, 1, 2, 3, 12].map((i) => vorher.r[i]), 'r0–r3, r12 im Rahmen');
    assert.equal(bus.read32(rahmen + 20), 0x0800_0abd, 'LR');
    assert.equal(bus.read32(rahmen + 24), vorher.pc, 'Rücksprungadresse');
    assert.equal(bus.read32(rahmen + 28), ((f << 28) | (1 << 24) | (sp & 4 ? 1 << 9 : 0)) >>> 0, 'xPSR');
    for (let i = 0; i < 8; i++) cpu.step();
    const nachher = cpu.snapshot();
    assert.deepEqual({ ...nachher, cycles: 0 }, { ...vorher, cycles: 0 }, `Flags ${f}, SP ${sp.toString(16)}, ${psp ? 'PSP' : 'MSP'}`);
  }
});

test('MSR/MRS: MSP und PSP getrennt, der gerade aktive ist r13; Bits 1:0 sind 0; CONTROL im Handler gesperrt', () => {
  const { cpu } = rig([
    0xf381, 0x8809,      // msr psp, r1
    0xf3ef, 0x8309,      // mrs r3, psp
    0xf382, 0x8814,      // msr control, r2  (SPSEL = 1)
    0xf380, 0x8808,      // msr msp, r0
    0xf3ef, 0x8408,      // mrs r4, msp
    0xf3ef, 0x8509,      // mrs r5, psp
    0xf386, 0x8809,      // msr psp, r6
  ]);
  cpu.r[0] = 0x2000_0803; cpu.r[1] = 0x2000_1007; cpu.r[2] = 2; cpu.r[6] = 0x2000_0c01;
  cpu.step(); cpu.step(); assert.equal(cpu.r[3], 0x2000_1004);
  assert.equal(cpu.sp, 0x2000_3000, 'noch MSP');
  cpu.step(); assert.equal(cpu.sp, 0x2000_1004, 'jetzt PSP'); assert.equal(cpu.control, 2);
  cpu.step(); cpu.step(); assert.equal(cpu.r[4], 0x2000_0800); assert.equal(cpu.sp, 0x2000_1004);
  cpu.step(); assert.equal(cpu.r[5], 0x2000_1004);
  cpu.step(); assert.equal(cpu.sp, 0x2000_0c00);
  const snap = cpu.snapshot();
  assert.deepEqual([snap.msp, snap.psp, snap.sp], [0x2000_0800, 0x2000_0c00, 0x2000_0c00]);
  const h = rig([0xe7fe], [0xf382, 0x8814, 0x4770]).cpu;
  h.r[2] = 2; h.pend(16); h.step(); h.step();
  assert.equal(h.control, 0, 'im Handler ohne Wirkung');
});

test('Hinweise: nicht belegte Codes (0xbf50 … 0xbff0) wirken wie NOP, IT gibt es nicht', () => {
  for (let n = 5; n < 16; n++) {
    const { cpu } = rig([0xbf00 | (n << 4)]);
    assert.equal(cpu.step(), 1);
    assert.equal(cpu.pc, BASE + 2); assert.equal(cpu.sleeping, false);
  }
  const { cpu } = rig([0xbf08]);
  cpu.step();
  assert.deepEqual(cpu.active, [3], 'IT → HardFault');
});
