import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boot, exec, runToBkpt, MAIN, handlerAddr, RAM_TOP, DEV } from './helpers.ts';

/** Lädt DEV (0x40000000) nach r0, schreibt `exc` an das Test-Gerät: löst die Ausnahme aus. */
const PEND = (exc: number): string => `
  movs r0, #1
  lsls r0, r0, #30
  movs r1, #${exc}
  str r1, [r0]`;

// ----------------------------------------------------------------- Reset
test('Reset lädt SP und PC aus der Vektortabelle', () => {
  const m = boot('bkpt #0');
  assert.equal(m.cpu.sp, RAM_TOP);
  assert.equal(m.cpu.pc, MAIN);
  assert.equal(m.cpu.handlerMode, false);
});

// ------------------------------------------------------------------- SVC
test('SVC ruft Handler auf und kehrt zurück', () => {
  const m = exec(
    `
    movs r4, #0
    svc #0
    movs r5, #1
    bkpt #0`,
    {
      11: `
        movs r4, #42
        mrs r6, ipsr
        mov r7, lr
        bx lr`,
    },
  );
  assert.equal(m.cpu.r[4], 42);
  assert.equal(m.cpu.r[5], 1);
  assert.equal(m.cpu.r[6], 11);
  assert.equal(m.cpu.r[7], 0xfffffff9);
  assert.equal(m.cpu.sp, RAM_TOP);
  assert.equal(m.cpu.handlerMode, false);
});

test('Exception-Frame enthält r0-r3, r12, LR, PC, xPSR', () => {
  const m = exec(
    'svc #0\nbkpt #0',
    {
      11: `
        ldr r4, [sp, #24]
        ldr r5, [sp, #28]
        ldr r6, [sp, #0]
        ldr r7, [sp, #16]
        mov r8, sp
        bx lr`,
    },
    (m) => {
      m.cpu.r[0] = 0x1234;
      m.cpu.r[12] = 0xc0;
      m.cpu.n = true;
      m.cpu.c = true;
    },
  );
  assert.equal(m.cpu.r[4], MAIN + 2, 'Rücksprungadresse = Befehl nach SVC');
  assert.equal(m.cpu.r[5], 0xa1000000, 'xPSR: N, C, Thumb-Bit');
  assert.equal(m.cpu.r[6], 0x1234);
  assert.equal(m.cpu.r[7], 0xc0);
  assert.equal(m.cpu.r[8], RAM_TOP - 0x20);
  assert.equal(m.cpu.r[0], 0x1234, 'r0 nach Rückkehr wiederhergestellt');
  assert.equal(m.cpu.r[12], 0xc0);
  assert.equal(m.cpu.n && m.cpu.c, true, 'Flags wiederhergestellt');
});

test('Stack wird auf 8 Byte ausgerichtet (xPSR Bit 9)', () => {
  const m = exec(
    'svc #0\nbkpt #0',
    { 11: 'ldr r4, [sp, #28]\nbx lr' },
    (m) => (m.cpu.r[13] = RAM_TOP - 4),
  );
  assert.equal((m.cpu.r[4] >>> 9) & 1, 1);
  assert.equal(m.cpu.sp, RAM_TOP - 4, 'SP nach Rückkehr identisch');
});

test('Handler nutzt MSP, Thread nutzt PSP (EXC_RETURN 0xFFFFFFFD)', () => {
  const m = exec(
    `
    msr psp, r1
    movs r2, #2
    msr control, r2
    isb
    svc #0
    mov r5, sp
    bkpt #0`,
    {
      11: `
        mov r6, lr
        mrs r7, psp
        mrs r4, msp
        bx lr`,
    },
    (m) => (m.cpu.r[1] = 0x20002800),
  );
  assert.equal(m.cpu.r[6], 0xfffffffd);
  assert.equal(m.cpu.r[7], 0x20002800 - 0x20, 'Frame liegt auf dem PSP-Stack');
  assert.equal(m.cpu.r[4], RAM_TOP, 'MSP unberührt');
  assert.equal(m.cpu.r[5], 0x20002800, 'danach wieder PSP');
});

// -------------------------------------------------------- IRQ, PRIMASK, Prio
test('PRIMASK blockiert Interrupts bis CPSIE', () => {
  const m = exec(
    `
    cpsid i
    ${PEND(15)}
    nop
    movs r3, #7
    cpsie i
    nop
    movs r5, #9
    bkpt #0`,
    { 15: 'mov r6, r3\nmovs r4, #1\nbx lr' },
  );
  assert.equal(m.cpu.r[4], 1, 'Handler lief');
  assert.equal(m.cpu.r[6], 7, 'erst nach „movs r3, #7“ und CPSIE');
  assert.equal(m.cpu.r[5], 9);
});

test('Höhere Priorität unterbricht den laufenden Handler', () => {
  const m = boot(
    `
    movs r4, #1
    ${PEND(16)}
    nop
    lsls r4, r4, #4
    adds r4, #5
    bkpt #0`,
    {
      16: `
        lsls r4, r4, #4
        adds r4, #2
        ${PEND(15)}
        lsls r4, r4, #4
        adds r4, #4
        bx lr`,
      15: 'lsls r4, r4, #4\nadds r4, #3\nbx lr',
    },
  );
  m.cpu.priorities.set(16, 128);
  m.cpu.priorities.set(15, 0);
  runToBkpt(m);
  assert.equal(m.cpu.r[4], 0x12345);
  assert.equal(m.cpu.handlerMode, false);
  assert.equal(m.cpu.sp, RAM_TOP);
});

test('Gleiche Priorität unterbricht nicht, sondern wartet', () => {
  const m = boot(
    `
    movs r4, #1
    ${PEND(16)}
    nop
    lsls r4, r4, #4
    adds r4, #5
    bkpt #0`,
    {
      16: `
        lsls r4, r4, #4
        adds r4, #2
        ${PEND(15)}
        lsls r4, r4, #4
        adds r4, #4
        bx lr`,
      15: 'lsls r4, r4, #4\nadds r4, #3\nbx lr',
    },
  );
  m.cpu.priorities.set(16, 128);
  m.cpu.priorities.set(15, 128);
  runToBkpt(m);
  assert.equal(m.cpu.r[4], 0x12435);
});

test('Bei gleicher Priorität gewinnt die kleinere Ausnahmenummer', () => {
  const m = boot('nop\nnop\nnop\nbkpt #0', {
    15: 'lsls r4, r4, #4\nadds r4, #1\nbx lr',
    16: 'lsls r4, r4, #4\nadds r4, #2\nbx lr',
  });
  m.cpu.pend(16);
  m.cpu.pend(15);
  runToBkpt(m);
  assert.equal(m.cpu.r[4], 0x12);
});

test('SVC im Thread-Modus: Rückkehr setzt das Programm fort', () => {
  const m = exec(
    'svc #0\nmovs r5, #1\nbkpt #0',
    { 11: 'movs r4, #1\nbx lr' },
  );
  assert.deepEqual([m.cpu.r[4], m.cpu.r[5]], [1, 1]);
});

// ------------------------------------------------------------- Fehlerfälle
test('UDF löst HardFault aus, gestapelter PC = fehlerhafter Befehl', () => {
  const m = exec('movs r0, #1\nudf #0\nbkpt #0', { 3: 'ldr r4, [sp, #24]\nbkpt #0' });
  assert.equal(m.cpu.r[4], MAIN + 2);
  assert.deepEqual(m.cpu.active, [3]);
});

test('Nicht ausgerichteter Zugriff → HardFault', () => {
  const m = exec('ldr r1, [r0]\nbkpt #0', { 3: 'ldr r4, [sp, #24]\nbkpt #0' }, (m) => (m.cpu.r[0] = 0x20000001));
  assert.equal(m.cpu.r[4], MAIN);
});

test('Zugriff auf nicht abgebildeten Bereich → HardFault', () => {
  const m = exec('ldr r1, [r0]\nbkpt #0', { 3: 'movs r4, #1\nbkpt #0' }, (m) => (m.cpu.r[0] = 0x50000000));
  assert.equal(m.cpu.r[4], 1);
});

test('Fehler im HardFault-Handler → Lockup', () => {
  const m = boot('udf #0', { 3: 'udf #0' });
  assert.equal(m.cpu.run(100), 'lockup');
  assert.equal(m.cpu.halted, 'lockup');
  assert.equal(m.cpu.step(), 0, 'gesperrte CPU rechnet nicht weiter');
});

test('Undefinierte 32-Bit-Befehle → HardFault', () => {
  const m = boot('nop\nbkpt #0', { 3: 'movs r4, #9\nbkpt #0' });
  m.bus.load(MAIN, new Uint8Array([0x00, 0xf0, 0x00, 0xb8])); // Thumb-2 „B.W“, in ARMv6-M undefiniert
  runToBkpt(m);
  assert.equal(m.cpu.r[4], 9);
});

// --------------------------------------------------- Schlaf, Debug, Zyklen
test('WFI schläft, bis eine Ausnahme ansteht', () => {
  const m = boot('wfi\nmovs r5, #1\nbkpt #0', { 15: 'movs r4, #1\nbx lr' });
  assert.equal(m.cpu.run(10), 'limit');
  assert.equal(m.cpu.sleeping, true);
  assert.equal(m.cpu.pc, MAIN + 2, 'PC steht hinter WFI');
  const c = m.cpu.cycles;
  m.cpu.step();
  assert.ok(m.cpu.cycles > c, 'Zeit vergeht im Schlaf');
  m.cpu.pend(15);
  runToBkpt(m);
  assert.deepEqual([m.cpu.r[4], m.cpu.r[5]], [1, 1]);
  assert.equal(m.cpu.sleeping, false);
});

test('BKPT hält an, resume() macht weiter', () => {
  const m = boot('movs r0, #1\nbkpt #0\nmovs r0, #2\nbkpt #0');
  assert.equal(m.cpu.run(100), 'bkpt');
  assert.equal(m.cpu.pc, MAIN + 2);
  assert.equal(m.cpu.r[0], 1);
  m.cpu.resume();
  assert.equal(m.cpu.run(100), 'bkpt');
  assert.equal(m.cpu.r[0], 2);
});

test('Adress-Breakpoint: hält vor dem Befehl, „Weiter“ überspringt ihn', () => {
  const m = boot('movs r0, #1\nmovs r0, #2\nmovs r0, #3\nbkpt #0');
  m.cpu.breakpoints.add(MAIN + 2);
  assert.equal(m.cpu.run(100), 'breakpoint');
  assert.equal(m.cpu.pc, MAIN + 2);
  assert.equal(m.cpu.r[0], 1);
  assert.equal(m.cpu.run(100), 'bkpt');
  assert.equal(m.cpu.r[0], 3);
});

test('Zyklenzahlen (Näherung nach Cortex-M0+ TRM)', () => {
  const m = boot(`
    movs r0, #0
    ldr r1, [r0, #0]
    push {r4, lr}
    bl f
    cmp r0, r0
    beq t
    t:
    bne t
    bkpt #0
    f:
    bx lr`);
  const seen: number[] = [];
  for (let i = 0; i < 8; i++) seen.push(m.cpu.step());
  //   movs ldr push bl bx cmp beq(genommen) bne(nicht genommen)
  assert.deepEqual(seen, [1, 2, 3, 3, 2, 1, 2, 1]);
});

test('Gerät am Bus kann Ausnahmen auslösen (Grundlage für SysTick/GPIO-IRQ)', () => {
  const m = exec(`${PEND(15)}\nnop\nbkpt #0`, { 15: 'movs r4, #3\nbx lr' });
  assert.equal(m.cpu.r[4], 3);
  assert.deepEqual(m.dev.log, [15]);
  assert.equal(DEV, 0x40000000);
  assert.equal(handlerAddr(15), 0x080005c0);
});

// Leere Registerlisten sind in ARMv6-M UNPREDICTABLE; der Emulator meldet sie als HardFault.
for (const [name, opcode] of [
  ['PUSH {}', 0xb400],
  ['POP {}', 0xbc00],
  ['STM r0!, {}', 0xc000],
  ['LDM r0!, {}', 0xc800],
] as const) {
  test(`${name} → HardFault`, () => {
    const m = boot('nop\nbkpt #0', { 3: 'movs r4, #9\nbkpt #0' });
    m.bus.load(MAIN, new Uint8Array([opcode & 0xff, opcode >> 8]));
    runToBkpt(m);
    assert.equal(m.cpu.r[4], 9);
  });
}

test('Ausnahme-Eintritt kostet 15 Zyklen (Cortex-M0+ TRM, Interrupt latency; der M0 ohne Plus braucht 16)', () => {
  const m = boot('svc #0\nbkpt #0', { 11: 'bx lr' });
  assert.equal(m.cpu.step(), 1, 'SVC selbst');
  assert.equal(m.cpu.step(), 15, 'Stacking + Vektor holen');
  assert.deepEqual(m.cpu.active, [11]);
});
