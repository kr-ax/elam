import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exec, boot, runToBkpt, MAIN, handlerAddr, RAM_TOP } from './helpers.ts';
import { Bus, BusError, createStm32c031Bus } from '../src/index.ts';

const RAM = 0x20000100;

// ------------------------------------------------------------------ Speicher
test('Laden mit verschiedenen Breiten und Vorzeichen', () => {
  const m = exec(
    `
    str r1, [r0, #0]
    ldrb r2, [r0, #0]
    ldrb r3, [r0, #3]
    ldrh r4, [r0, #2]
    movs r6, #0
    ldrsb r5, [r0, r6]
    movs r6, #2
    ldrsh r7, [r0, r6]
    bkpt #0`,
    {},
    (m) => {
      m.cpu.r[0] = RAM;
      m.cpu.r[1] = 0x808182f3;
    },
  );
  const r = m.cpu.r;
  assert.equal(r[2], 0xf3);
  assert.equal(r[3], 0x80);
  assert.equal(r[4], 0x8081);
  assert.equal(r[5], 0xfffffff3);
  assert.equal(r[7], 0xffff8081);
});

test('Speichern mit Byte/Halbwort, Little Endian', () => {
  const m = exec(
    `
    movs r1, #0x12
    strb r1, [r0, #8]
    movs r1, #0x34
    strb r1, [r0, #9]
    ldrh r2, [r0, #8]
    movs r1, #0xff
    lsls r1, r1, #8
    adds r1, #0xaa
    strh r1, [r0, #12]
    ldr r4, [r0, #12]
    bkpt #0`,
    {},
    (m) => {
      m.cpu.r[0] = RAM;
      m.bus.write32(RAM + 12, 0xffff0000);
    },
  );
  assert.equal(m.cpu.r[2], 0x3412);
  assert.equal(m.cpu.r[4], 0xffffffaa, 'oberes Halbwort bleibt, unteres = 0xFFAA');
});

test('LDR/STR mit Register-Offset und SP-relativ', () => {
  const m = exec(
    `
    movs r2, #8
    str r1, [r0, r2]
    ldr r3, [r0, r2]
    sub sp, #16
    str r1, [sp, #4]
    ldr r4, [sp, #4]
    add r5, sp, #4
    add sp, #16
    bkpt #0`,
    {},
    (m) => {
      m.cpu.r[0] = RAM;
      m.cpu.r[1] = 0xcafebabe;
    },
  );
  assert.equal(m.cpu.r[3], 0xcafebabe);
  assert.equal(m.cpu.r[4], 0xcafebabe);
  assert.equal(m.cpu.r[5], RAM_TOP - 16 + 4);
  assert.equal(m.cpu.sp, RAM_TOP);
  assert.equal(m.bus.read32(RAM + 8), 0xcafebabe);
});

test('PUSH/POP: Reihenfolge im Speicher', () => {
  const m = exec(
    `
    movs r4, #4
    movs r5, #5
    push {r4, r5, lr}
    movs r4, #0
    movs r5, #0
    pop {r1, r2, r3}
    bkpt #0`,
    {},
    (m) => (m.cpu.r[14] = 0x08000999),
  );
  assert.deepEqual([m.cpu.r[1], m.cpu.r[2], m.cpu.r[3]], [4, 5, 0x08000999]);
  assert.equal(m.bus.read32(RAM_TOP - 12), 4, 'niedrigste Adresse = niedrigstes Register');
  assert.equal(m.bus.read32(RAM_TOP - 4), 0x08000999, 'LR liegt ganz oben');
  assert.equal(m.cpu.sp, RAM_TOP);
});

test('STM/LDM mit Writeback', () => {
  const m = exec(
    `
    stmia r0!, {r1, r2, r3}
    mov r6, r0
    subs r0, #12
    ldmia r0!, {r4, r5, r7}
    bkpt #0`,
    {},
    (m) => {
      m.cpu.r[0] = RAM;
      m.cpu.r[1] = 1;
      m.cpu.r[2] = 2;
      m.cpu.r[3] = 3;
    },
  );
  assert.equal(m.cpu.r[6], RAM + 12);
  assert.deepEqual([m.cpu.r[4], m.cpu.r[5], m.cpu.r[7]], [1, 2, 3]);
  assert.equal(m.cpu.r[0], RAM + 12);
});

test('LDM ohne Writeback, wenn Rn in der Liste steht', () => {
  const m = exec('ldmia r0, {r0, r1}\nbkpt #0', {}, (m) => {
    m.cpu.r[0] = RAM;
    m.bus.write32(RAM, 0x11111111);
    m.bus.write32(RAM + 4, 0x22222222);
  });
  assert.equal(m.cpu.r[0], 0x11111111);
  assert.equal(m.cpu.r[1], 0x22222222);
});

test('LDR (Literal) und ADR', () => {
  const m = exec(`
    ldr r0, lit
    adr r1, lit
    bkpt #0
    .align 2
    lit: .word 0xdeadbeef`);
  assert.equal(m.cpu.r[0], 0xdeadbeef);
  assert.equal(m.cpu.r[1], MAIN + 8);
});

// ----------------------------------------------------------------- Sprünge
test('Schleife mit SUBS/BNE', () => {
  const m = exec(`
    movs r0, #0
    movs r1, #10
    loop:
    adds r0, r0, r1
    subs r1, r1, #1
    bne loop
    bkpt #0`);
  assert.equal(m.cpu.r[0], 55);
});

test('Unbedingter Sprung rückwärts und vorwärts', () => {
  const m = exec(`
    b start
    back:
    movs r1, #2
    bkpt #0
    start:
    movs r0, #1
    b back`);
  assert.deepEqual([m.cpu.r[0], m.cpu.r[1]], [1, 2]);
});

const CONDS = ['eq', 'ne', 'cs', 'cc', 'mi', 'pl', 'vs', 'vc', 'hi', 'ls', 'ge', 'lt', 'gt', 'le'];
const PAIRS: Array<[number, number]> = [
  [5, 3],
  [3, 5],
  [5, 5],
  [0x80000000, 1],
  [1, 0x80000000],
  [0xffffffff, 0],
  [0, 0xffffffff],
];

/** Erwartung direkt aus der Arithmetik, unabhängig von der Flag-Logik der CPU. */
function expected(cc: string, a: number, b: number): boolean {
  const sa = a | 0;
  const sb = b | 0;
  const diff = sa - sb;
  const N = (diff | 0) < 0;
  const V = diff < -(2 ** 31) || diff > 2 ** 31 - 1;
  switch (cc) {
    case 'eq': return a === b;
    case 'ne': return a !== b;
    case 'cs': return a >= b;
    case 'cc': return a < b;
    case 'mi': return N;
    case 'pl': return !N;
    case 'vs': return V;
    case 'vc': return !V;
    case 'hi': return a > b;
    case 'ls': return a <= b;
    case 'ge': return sa >= sb;
    case 'lt': return sa < sb;
    case 'gt': return sa > sb;
    default: return sa <= sb;
  }
}

for (const cc of CONDS) {
  for (const [a, b] of PAIRS) {
    test(`b${cc} nach cmp 0x${a.toString(16)}, 0x${b.toString(16)}`, () => {
      const m = exec(
        `
        cmp r0, r1
        b${cc} yes
        movs r2, #0
        bkpt #0
        yes:
        movs r2, #1
        bkpt #0`,
        {},
        (m) => {
          m.cpu.r[0] = a;
          m.cpu.r[1] = b;
        },
      );
      assert.equal(m.cpu.r[2] === 1, expected(cc, a, b));
    });
  }
}

test('BL/POP {PC}: Funktionsaufruf', () => {
  const m = exec(`
    movs r0, #5
    bl square
    adds r1, r0, #1
    bkpt #0
    square:
    push {lr}
    movs r1, r0
    muls r0, r1, r0
    pop {pc}`);
  assert.equal(m.cpu.r[0], 25);
  assert.equal(m.cpu.r[1], 26);
  assert.equal(m.cpu.sp, RAM_TOP);
});

test('BL vorwärts', () => {
  const m = exec('bl far\nbkpt #0\nfar:\nmovs r0, #77\nbx lr');
  assert.equal(m.cpu.r[0], 77);
});

test('BLX (Register) setzt LR', () => {
  const m = boot('movs r1, #1\nbkpt #0', { 30: 'movs r0, #5\nbx lr' });
  m.bus.load(MAIN, new Uint8Array([0x98, 0x47, 0x00, 0xbe])); // blx r3; bkpt #0
  m.cpu.r[3] = handlerAddr(30) | 1;
  runToBkpt(m);
  assert.equal(m.cpu.r[0], 5);
  assert.equal(m.cpu.lr, (MAIN + 2) | 1);
});

test('BX mit gerader Adresse (ARM-Modus) löst HardFault aus', () => {
  const m = boot('bx r3\nbkpt #0', { 3: 'ldr r4, [sp, #24]\nbkpt #0' });
  m.cpu.r[3] = MAIN + 0x10;
  runToBkpt(m);
  assert.equal(m.cpu.r[4], MAIN, 'gestapelte Adresse = Adresse des BX');
  assert.deepEqual(m.cpu.active, [3]);
});

// --------------------------------------------------------------------- Bus
test('Bus: Flash-Alias, Schreibschutz, Ausrichtung', () => {
  const bus = createStm32c031Bus();
  bus.load(0x08000000, new Uint8Array([1, 2, 3, 4]));
  assert.equal(bus.read32(0), 0x04030201, 'Alias bei 0x0');
  bus.write32(0x08000000, 0xffffffff);
  assert.equal(bus.read32(0x08000000), 0x04030201, 'Flash ignoriert CPU-Schreibzugriffe');
  bus.write32(0x20000000, 0x12345678);
  assert.equal(bus.read8(0x20000001), 0x56);
  assert.throws(() => bus.read32(0x20000002), (e: unknown) => e instanceof BusError && e.kind === 'unaligned');
  assert.throws(() => bus.read16(0x20000001), BusError);
  assert.throws(() => bus.read8(0x20003000), (e: unknown) => e instanceof BusError && e.kind === 'unmapped');
  assert.throws(() => bus.write32(0x50000000, 0), BusError);
});

test('Bus: überlappende Bereiche werden abgelehnt', () => {
  const bus = new Bus();
  bus.mapMemory('a', 0x1000, new Uint8Array(0x100));
  assert.throws(() => bus.mapMemory('b', 0x10f0, new Uint8Array(0x100)), /überlappt/);
});

test('Bus: Gerät sieht Offset und Zugriffsbreite', () => {
  const bus = new Bus();
  const seen: Array<[number, number, number]> = [];
  bus.mapDevice('dev', 0x40000000, 0x100, {
    read: () => 0xabcd1234,
    write: (o, s, v) => seen.push([o, s, v]),
  });
  bus.write8(0x40000003, 0x1ff);
  bus.write16(0x40000010, 0x12345);
  bus.write32(0x40000020, 7);
  assert.deepEqual(seen, [
    [3, 1, 0xff],
    [0x10, 2, 0x2345],
    [0x20, 4, 7],
  ]);
  assert.equal(bus.read16(0x40000000), 0x1234);
  assert.equal(bus.read32(0x40000000), 0xabcd1234);
});
