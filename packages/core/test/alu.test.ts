import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exec } from './helpers.ts';

// ------------------------------------------------------------------ Flags
// Jeder Fall: Programm, Startwerte r0/r1 (und Carry), erwartetes Ergebnis und NZCV.

interface Case {
  name: string;
  asm: string;
  r0: number;
  r1: number;
  c?: boolean;
  out: 'r0' | 'r2' | 'none';
  expect?: number;
  nzcv: string; // z. B. "N-CV", '-' = Flag gelöscht
}

const flagStr = (c: { n: boolean; z: boolean; c: boolean; v: boolean }): string =>
  (c.n ? 'N' : '-') + (c.z ? 'Z' : '-') + (c.c ? 'C' : '-') + (c.v ? 'V' : '-');

const ADD = 'adds r2, r0, r1\nbkpt #0';
const SUB = 'subs r2, r0, r1\nbkpt #0';
const CMP = 'cmp r0, r1\nbkpt #0';

const cases: Case[] = [
  { name: 'ADDS 1+1', asm: ADD, r0: 1, r1: 1, out: 'r2', expect: 2, nzcv: '----' },
  { name: 'ADDS Überlauf positiv', asm: ADD, r0: 0x7fffffff, r1: 1, out: 'r2', expect: 0x80000000, nzcv: 'N--V' },
  { name: 'ADDS Übertrag auf 0', asm: ADD, r0: 0xffffffff, r1: 1, out: 'r2', expect: 0, nzcv: '-ZC-' },
  { name: 'ADDS negativ+negativ Überlauf', asm: ADD, r0: 0x80000000, r1: 0x80000000, out: 'r2', expect: 0, nzcv: '-ZCV' },
  { name: 'ADDS -1 + -1', asm: ADD, r0: 0xffffffff, r1: 0xffffffff, out: 'r2', expect: 0xfffffffe, nzcv: 'N-C-' },
  { name: 'SUBS 5-3', asm: SUB, r0: 5, r1: 3, out: 'r2', expect: 2, nzcv: '--C-' },
  { name: 'SUBS 3-5 (Borgen)', asm: SUB, r0: 3, r1: 5, out: 'r2', expect: 0xfffffffe, nzcv: 'N---' },
  { name: 'SUBS INT_MIN-1', asm: SUB, r0: 0x80000000, r1: 1, out: 'r2', expect: 0x7fffffff, nzcv: '--CV' },
  { name: 'SUBS 0-INT_MIN', asm: SUB, r0: 0, r1: 0x80000000, out: 'r2', expect: 0x80000000, nzcv: 'N--V' },
  { name: 'SUBS 5-5', asm: SUB, r0: 5, r1: 5, out: 'r2', expect: 0, nzcv: '-ZC-' },
  { name: 'CMP 5,3', asm: CMP, r0: 5, r1: 3, out: 'none', nzcv: '--C-' },
  { name: 'CMN', asm: 'cmn r0, r1\nbkpt #0', r0: 0xffffffff, r1: 1, out: 'none', nzcv: '-ZC-' },
  { name: 'ADCS mit Carry', asm: 'adcs r0, r1\nbkpt #0', r0: 1, r1: 1, c: true, out: 'r0', expect: 3, nzcv: '----' },
  { name: 'ADCS Übertrag', asm: 'adcs r0, r1\nbkpt #0', r0: 0xffffffff, r1: 0, c: true, out: 'r0', expect: 0, nzcv: '-ZC-' },
  { name: 'SBCS ohne Carry (Borgen)', asm: 'sbcs r0, r1\nbkpt #0', r0: 5, r1: 3, c: false, out: 'r0', expect: 1, nzcv: '--C-' },
  { name: 'SBCS mit Carry', asm: 'sbcs r0, r1\nbkpt #0', r0: 5, r1: 3, c: true, out: 'r0', expect: 2, nzcv: '--C-' },
  { name: 'SBCS 0-0-1', asm: 'sbcs r0, r1\nbkpt #0', r0: 0, r1: 0, c: false, out: 'r0', expect: 0xffffffff, nzcv: 'N---' },
  { name: 'RSBS (NEG) 5', asm: 'rsbs r0, r1, #0\nbkpt #0', r0: 0, r1: 5, out: 'r0', expect: 0xfffffffb, nzcv: 'N---' },
  { name: 'RSBS (NEG) 0', asm: 'rsbs r0, r1, #0\nbkpt #0', r0: 0, r1: 0, out: 'r0', expect: 0, nzcv: '-ZC-' },
  { name: 'RSBS (NEG) INT_MIN', asm: 'rsbs r0, r1, #0\nbkpt #0', r0: 0, r1: 0x80000000, out: 'r0', expect: 0x80000000, nzcv: 'N--V' },
  // Schiebebefehle mit Konstante
  { name: 'LSLS #4', asm: 'lsls r1, r0, #4\nbkpt #0', r0: 0x90000001, r1: 0, out: 'none', nzcv: '--C-' },
  { name: 'LSLS #0 lässt Carry', asm: 'lsls r1, r0, #0\nbkpt #0', r0: 0, r1: 0, c: true, out: 'none', nzcv: '-ZC-' },
  { name: 'LSRS #1', asm: 'lsrs r1, r0, #1\nbkpt #0', r0: 3, r1: 0, out: 'none', nzcv: '--C-' },
  { name: 'LSRS #32', asm: 'lsrs r1, r0, #32\nbkpt #0', r0: 0x80000000, r1: 0, out: 'none', nzcv: '-ZC-' },
  { name: 'ASRS #32', asm: 'asrs r1, r0, #32\nbkpt #0', r0: 0x80000000, r1: 0, out: 'none', nzcv: 'N-C-' },
  { name: 'ASRS #4', asm: 'asrs r1, r0, #4\nbkpt #0', r0: 0x80000010, r1: 0, out: 'none', nzcv: 'N---' },
  // Schiebebefehle mit Register
  { name: 'LSLS reg 31', asm: 'lsls r0, r1\nbkpt #0', r0: 1, r1: 31, out: 'r0', expect: 0x80000000, nzcv: 'N---' },
  { name: 'LSLS reg 32', asm: 'lsls r0, r1\nbkpt #0', r0: 3, r1: 32, out: 'r0', expect: 0, nzcv: '-ZC-' },
  { name: 'LSLS reg 33', asm: 'lsls r0, r1\nbkpt #0', r0: 3, r1: 33, out: 'r0', expect: 0, nzcv: '-Z--' },
  { name: 'LSLS reg 0 lässt Carry', asm: 'lsls r0, r1\nbkpt #0', r0: 5, r1: 0x100, c: true, out: 'r0', expect: 5, nzcv: '--C-' },
  { name: 'LSRS reg 32', asm: 'lsrs r0, r1\nbkpt #0', r0: 0x80000000, r1: 32, out: 'r0', expect: 0, nzcv: '-ZC-' },
  { name: 'LSRS reg 33', asm: 'lsrs r0, r1\nbkpt #0', r0: 0x80000000, r1: 33, out: 'r0', expect: 0, nzcv: '-Z--' },
  { name: 'LSRS reg 5', asm: 'lsrs r0, r1\nbkpt #0', r0: 0x10, r1: 5, out: 'r0', expect: 0, nzcv: '-ZC-' },
  { name: 'ASRS reg 40 negativ', asm: 'asrs r0, r1\nbkpt #0', r0: 0x80000000, r1: 40, out: 'r0', expect: 0xffffffff, nzcv: 'N-C-' },
  { name: 'ASRS reg 40 positiv', asm: 'asrs r0, r1\nbkpt #0', r0: 0x40000000, r1: 40, out: 'r0', expect: 0, nzcv: '-Z--' },
  { name: 'RORS 1', asm: 'rors r0, r1\nbkpt #0', r0: 1, r1: 1, out: 'r0', expect: 0x80000000, nzcv: 'N-C-' },
  { name: 'RORS 32', asm: 'rors r0, r1\nbkpt #0', r0: 0x80000000, r1: 32, out: 'r0', expect: 0x80000000, nzcv: 'N-C-' },
  { name: 'RORS 0 lässt Carry', asm: 'rors r0, r1\nbkpt #0', r0: 0x12, r1: 0, c: true, out: 'r0', expect: 0x12, nzcv: '--C-' },
  // Logik
  { name: 'ANDS', asm: 'ands r0, r1\nbkpt #0', r0: 0xf0f0f0f0, r1: 0xff00ff00, out: 'r0', expect: 0xf000f000, nzcv: 'N---' },
  { name: 'EORS', asm: 'eors r0, r1\nbkpt #0', r0: 0xf0f0f0f0, r1: 0xff00ff00, out: 'r0', expect: 0x0ff00ff0, nzcv: '----' },
  { name: 'ORRS', asm: 'orrs r0, r1\nbkpt #0', r0: 0xf0f0f0f0, r1: 0xff00ff00, out: 'r0', expect: 0xfff0fff0, nzcv: 'N---' },
  { name: 'BICS', asm: 'bics r0, r1\nbkpt #0', r0: 0xf0f0f0f0, r1: 0xff00ff00, out: 'r0', expect: 0x00f000f0, nzcv: '----' },
  { name: 'MVNS', asm: 'mvns r0, r1\nbkpt #0', r0: 0, r1: 0xff00ff00, out: 'r0', expect: 0x00ff00ff, nzcv: '----' },
  { name: 'TST ergibt 0', asm: 'tst r0, r1\nbkpt #0', r0: 0xf0, r1: 0x0f, out: 'none', nzcv: '-Z--' },
  { name: 'MULS', asm: 'muls r0, r1, r0\nbkpt #0', r0: 0x10000, r1: 0x10001, out: 'r0', expect: 0x10000, nzcv: '----' },
  { name: 'MULS negativ', asm: 'muls r0, r1, r0\nbkpt #0', r0: 0xffffffff, r1: 2, out: 'r0', expect: 0xfffffffe, nzcv: 'N---' },
  { name: 'MULS lässt Carry', asm: 'muls r0, r1, r0\nbkpt #0', r0: 0, r1: 2, c: true, out: 'r0', expect: 0, nzcv: '-ZC-' },
];

for (const k of cases) {
  test(`ALU: ${k.name}`, () => {
    const m = exec(k.asm, {}, (m) => {
      m.cpu.r[0] = k.r0;
      m.cpu.r[1] = k.r1;
      m.cpu.c = !!k.c;
    });
    if (k.out !== 'none' && k.expect !== undefined) {
      assert.equal(m.cpu.r[k.out === 'r0' ? 0 : 2], k.expect >>> 0, 'Ergebnis');
    }
    assert.equal(flagStr(m.cpu), k.nzcv, 'Flags (NZCV)');
  });
}

// Schiebebefehle mit Konstante: Ergebniswerte
test('LSLS #4 Ergebnis', () => {
  const m = exec('lsls r1, r0, #4\nbkpt #0', {}, (m) => (m.cpu.r[0] = 0x90000001));
  assert.equal(m.cpu.r[1], 0x00000010);
});
test('ASRS #4 Ergebnis', () => {
  const m = exec('asrs r1, r0, #4\nbkpt #0', {}, (m) => (m.cpu.r[0] = 0x80000010));
  assert.equal(m.cpu.r[1], 0xf8000001);
});
test('ASRS #32 Ergebnis', () => {
  const m = exec('asrs r1, r0, #32\nbkpt #0', {}, (m) => (m.cpu.r[0] = 0x80000000));
  assert.equal(m.cpu.r[1], 0xffffffff);
});

// ------------------------------------------------------- Konstanten-Befehle
test('MOVS/ADDS/SUBS mit Konstanten', () => {
  const m = exec(`
    movs r0, #200
    adds r0, #100
    subs r1, r0, #1
    movs r2, #7
    adds r3, r1, r2
    subs r4, r3, r2
    bkpt #0`);
  assert.deepEqual(Array.from(m.cpu.r.subarray(0, 5)), [300, 299, 7, 306, 299]);
});

test('MOVS setzt Z, lässt C und V', () => {
  const m = exec('movs r0, #0\nbkpt #0', {}, (m) => {
    m.cpu.c = true;
    m.cpu.v = true;
  });
  assert.equal(flagStr(m.cpu), '-ZCV');
});

// --------------------------------------------------- Erweiterung und Reverse
const ext: Array<[string, number, number]> = [
  ['sxtb r1, r0', 0x80, 0xffffff80],
  ['sxtb r1, r0', 0x17f, 0x7f],
  ['sxth r1, r0', 0x8000, 0xffff8000],
  ['uxtb r1, r0', 0x1234, 0x34],
  ['uxth r1, r0', 0x12345678, 0x5678],
  ['rev r1, r0', 0x12345678, 0x78563412],
  ['rev16 r1, r0', 0x12345678, 0x34127856],
  ['revsh r1, r0', 0x000080ff, 0xffffff80],
  ['revsh r1, r0', 0x0000ff01, 0x01ff],
];
for (const [asm, inp, out] of ext) {
  test(`${asm} (0x${inp.toString(16)})`, () => {
    const m = exec(`${asm}\nbkpt #0`, {}, (m) => (m.cpu.r[0] = inp));
    assert.equal(m.cpu.r[1], out >>> 0);
  });
}

// ------------------------------------------------------------ Hohe Register
test('MOV/ADD/CMP mit hohen Registern', () => {
  const m = exec(
    `
    mov r8, r0
    mov r9, r8
    add r8, r9
    mov r1, r8
    cmp r8, r9
    mov r2, sp
    bkpt #0`,
    {},
    (m) => (m.cpu.r[0] = 0x1234),
  );
  assert.equal(m.cpu.r[1], 0x2468);
  assert.equal(m.cpu.r[9], 0x1234);
  assert.equal(m.cpu.c, true);
  assert.equal(m.cpu.z, false);
  assert.equal(m.cpu.r[2], 0x20003000);
});

// ------------------------------------------------------------ Systemregister
test('PRIMASK, CPSID/CPSIE, MRS/MSR', () => {
  const m = exec(`
    cpsid i
    mrs r0, primask
    cpsie i
    mrs r1, primask
    movs r2, #1
    msr primask, r2
    mrs r3, primask
    bkpt #0`);
  assert.deepEqual([m.cpu.r[0], m.cpu.r[1], m.cpu.r[3]], [1, 0, 1]);
  assert.equal(m.cpu.primask, true);
});

test('MSP, PSP, CONTROL.SPSEL', () => {
  const m = exec(
    `
    msr psp, r1
    mrs r2, psp
    movs r3, #2
    msr control, r3
    isb
    mov r4, sp
    mrs r5, msp
    mrs r6, control
    bkpt #0`,
    {},
    (m) => (m.cpu.r[1] = 0x20002000),
  );
  assert.equal(m.cpu.r[2], 0x20002000);
  assert.equal(m.cpu.r[4], 0x20002000, 'SP ist jetzt PSP');
  assert.equal(m.cpu.r[5], 0x20003000, 'MSP unverändert');
  assert.equal(m.cpu.r[6], 2);
});

test('MRS APSR liefert Flags', () => {
  const m = exec('mrs r0, apsr\nbkpt #0', {}, (m) => {
    m.cpu.n = true;
    m.cpu.c = true;
  });
  assert.equal(m.cpu.r[0], 0xa0000000);
});

test('SP ist immer 4-Byte-ausgerichtet', () => {
  const m = exec('msr msp, r0\nmov r1, sp\nbkpt #0', {}, (m) => (m.cpu.r[0] = 0x20002007));
  assert.equal(m.cpu.r[1], 0x20002004);
});
