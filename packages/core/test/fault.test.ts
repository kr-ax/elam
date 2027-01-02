// HardFault mit Ursache und Ort (seit 0.28.0): `cpu.onFault` meldet vor der Ausnahme, was der Befehl tun wollte. Quelle: ARMv6-M ARM B1.5.
// Dazu: Rücksprungadressen auf dem Stack und lesbare C++-Namen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CortexM0Plus, createStm32c031Bus, attachCortexM0PlusSystem, demangle, functionName, isReturnAddress, stackReturns, EXC_HARDFAULT, type CpuFault } from '../src/index.ts';

const FLASH = 0x0800_0000, RAM = 0x2000_0000, TOP = 0x2000_3000;

/** `main` steht bei 0x08000100, der HardFault-Handler (Endlosschleife) bei 0x08000200 */
function rig(main: number[], sp = TOP) {
  const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus);
  attachCortexM0PlusSystem(bus, cpu);
  const half = (a: number, h: number[]): void => bus.load(a, h.flatMap((x) => [x & 255, x >> 8]));
  const word = (a: number, v: number): void => half(a, [v & 0xffff, v >>> 16]);
  word(FLASH, sp); word(FLASH + 4, FLASH + 0x101); word(FLASH + 4 * EXC_HARDFAULT, FLASH + 0x201);
  half(FLASH + 0x100, main); half(FLASH + 0x200, [0xe7fe]);
  cpu.reset();
  const faults: Array<CpuFault & { sp: number; aktiv: number }> = [];
  cpu.onFault = (f) => faults.push({ ...f, sp: cpu.sp, aktiv: cpu.active.length });
  return { bus, cpu, faults, half, word, lauf: (n: number) => { for (let i = 0; i < n; i++) cpu.step(); } };
}
const fehler = (main: number[], r: Record<number, number>, n = 5) => {
  const m = rig(main); for (const [k, v] of Object.entries(r)) m.cpu.r[Number(k)] = v;
  m.lauf(n); return m;
};

test('Zugriff ohne Speicher und mit falscher Ausrichtung: Adresse, Befehl und Register wie vor dem Fehler', () => {
  for (const [befehl, r, kind, address] of [
    [0x6008 /* str r0, [r1] */, { 1: 0x2000_3000 }, 'unmapped', 0x2000_3000],
    [0x7848 /* ldrb r0, [r1, #1] */, { 1: 0x6000_0000 }, 'unmapped', 0x6000_0001],
    [0x6848 /* ldr r0, [r1, #4] */, { 1: RAM + 1 }, 'unaligned', RAM + 5],
    [0x8008 /* strh r0, [r1] */, { 1: RAM + 3 }, 'unaligned', RAM + 3],
    [0xc80c /* ldmia r0!, {r2, r3} */, { 0: TOP - 4 }, 'unmapped', TOP],
  ] as Array<[number, Record<number, number>, string, number]>) {
    const m = fehler([0xbf00, befehl], r);
    assert.deepEqual(m.faults.map((f) => [f.kind, f.address, f.pc, f.sp, f.aktiv]), [[kind, address, FLASH + 0x102, TOP, 0]], befehl.toString(16));
    assert.deepEqual([m.cpu.ipsr, m.cpu.pc, m.cpu.halted], [EXC_HARDFAULT, FLASH + 0x200, null], 'danach läuft der Handler');
  }
});

test('Sprung ins Leere: gerade Adresse, Adresse ohne Speicher, über POP {PC}; gemeldet wird der Sprungbefehl', () => {
  for (const [name, main, r, ziel, bei] of [
    ['blx r3 mit 0', [0x4798], { 3: 0 }, 0, 0x100],
    ['bx r3, gerade Adresse', [0xbf00, 0x4718], { 3: 0x0800_0300 }, 0x0800_0300, 0x102],
    ['blx r3 ohne Speicher', [0x4798], { 3: 0x6000_0001 }, 0x6000_0000, 0x100],
    ['mov pc, r3 ohne Speicher', [0x469f], { 3: 0x6000_0000 }, 0x6000_0000, 0x100],
    ['push/pop {pc}', [0xb408 /* push {r3} */, 0xbd00 /* pop {pc} */], { 3: 0x200 }, 0x200, 0x102],
  ] as Array<[string, number[], Record<number, number>, number, number]>) {
    const m = fehler(main, r);
    assert.deepEqual(m.faults.map((f) => [f.kind, f.address, f.pc]), [['jump', ziel, FLASH + bei]], name);
    assert.equal(m.cpu.ipsr, EXC_HARDFAULT);
  }
  // Ziel im RAM mit Thumb-Bit: Dort stehen Daten. Gemeldet wird der ungültige Befehl, dazu der Sprung dorthin
  const m = rig([0x4798]); m.half(RAM + 0x40, [0xbf00, 0xde00]); m.cpu.r[3] = RAM + 0x41; m.lauf(5);
  assert.deepEqual(m.faults.map((f) => [f.kind, f.pc, f.opcode, f.jumpFrom, f.jumpTo]), [['undefined', RAM + 0x42, 0xde00, FLASH + 0x100, RAM + 0x40]]);
});

test('Ungültiger Befehl (UDF) und SVC bei gesperrten Interrupts', () => {
  const m = fehler([0xbf00, 0xdeff], {});
  assert.deepEqual(m.faults.map((f) => [f.kind, f.address, f.opcode]), [['undefined', FLASH + 0x102, 0xdeff]]);
  const s = fehler([0xb672 /* cpsid i */, 0xdf00 /* svc 0 */], {});
  assert.deepEqual(s.faults.map((f) => [f.kind, f.pc]), [['undefined', FLASH + 0x102]]);
});

test('Stack unter dem RAM: erst der Zugriff, dann das Retten der Register (Lockup); Fehler im Handler werden auch gemeldet', () => {
  const m = rig([0xb510 /* push {r4, lr} */], RAM + 4); m.lauf(5);
  assert.deepEqual(m.faults.map((f) => f.kind), ['unmapped', 'stacking']); assert.equal(m.cpu.halted, 'lockup');
  assert.equal(m.faults[0]!.address, RAM - 4); assert.equal(m.faults[0]!.sp, RAM + 4, 'SP noch unverändert');
  const h = rig([0xde00]); h.half(FLASH + 0x200, [0xde01]); h.lauf(5);
  assert.deepEqual(h.faults.map((f) => [f.opcode, f.aktiv]), [[0xde00, 0], [0xde01, 1]]); assert.equal(h.cpu.halted, 'lockup');
});

test('Ohne Fehler wird nichts gemeldet; ohne onFault bleibt alles wie bisher', () => {
  const m = fehler([0x6008, 0xe7fd /* b zurück */], { 1: RAM }, 200);
  assert.deepEqual(m.faults, []);
  const n = rig([0xde00]); n.cpu.onFault = null; n.lauf(3); assert.equal(n.cpu.ipsr, EXC_HARDFAULT);
});

test('Rücksprungadressen auf dem Stack: ungerade, im Flash und direkt hinter einem Aufruf', () => {
  const m = rig([0xf000, 0xf87e /* bl 0x200 */, 0x4798 /* blx r3 */, 0xbf00]);
  const symbols = { functions: [{ name: 'main', rawName: 'main', address: FLASH + 0x100, size: 0x40 }], dataRanges: [] };
  assert.equal(isReturnAddress(m.bus, symbols, FLASH + 0x105), true, 'hinter BL');
  assert.equal(isReturnAddress(m.bus, symbols, FLASH + 0x107), true, 'hinter BLX');
  for (const v of [FLASH + 0x104, FLASH + 0x109, FLASH + 0x101, RAM + 0x105, 0, 0xffff_ffff]) assert.equal(isReturnAddress(m.bus, symbols, v), false, v.toString(16));
  [1, FLASH + 0x105, 0x1234_5678, FLASH + 0x107, FLASH + 0x105].forEach((v, i) => m.word(RAM + 0x100 + 4 * i, v));
  assert.deepEqual(stackReturns(m.bus, symbols, RAM + 0x100, RAM + 0x114), [FLASH + 0x105, FLASH + 0x107, FLASH + 0x105]);
  assert.deepEqual(stackReturns(m.bus, symbols, RAM + 0x100, RAM + 0x114, 2), [FLASH + 0x105, FLASH + 0x107]);
  assert.deepEqual(stackReturns(m.bus, symbols, TOP - 8, TOP + 64), [], 'über dem RAM-Ende steht nichts');
  const t0 = performance.now(); assert.deepEqual(stackReturns(m.bus, symbols, 0xffff_ffdc, TOP), [], 'Stackzeiger am Ende des Adressraums'); assert.ok(performance.now() - t0 < 1000, 'sucht nicht den ganzen Adressraum ab');
});

test('C++-Namen: Klassen, static, Konstruktoren, Operatoren, Templates', () => {
  for (const [roh, name, lang] of [
    ['loop', 'loop', 'loop'], ['_Z9eintrageniii', 'eintragen', 'eintragen(int, int, int)'], ['_ZL5isr_1v', 'isr_1', 'isr_1()'],
    ['_ZN4Uart5writeEPKhj', 'Uart::write', 'Uart::write(const unsigned char*, unsigned)'], ['_ZN4Uart5flushEv', 'Uart::flush', 'Uart::flush()'],
    ['_ZN7arduino6String6concatERKS0_', 'String::concat', 'String::concat(…)'], ['_ZN7arduino6StringC1EPKc', 'String::String', 'String::String(const char*)'],
    ['_ZN7arduino6StringD2Ev', 'String::~String', 'String::~String()'], ['_ZNK7arduino6StringeqERKS0_', 'String::operator==', 'String::operator==(…)'],
    ['_ZN12_GLOBAL__N_14testEv', 'test', 'test()'], ['_Z6messenPc.isra.0', 'messen', 'messen(…)'], ['memcpy.constprop.0', 'memcpy', 'memcpy.constprop.0'],
    ['_ZZ5setupvENKUlvE_clEv', 'setup', 'setup()::lambda'], ['_ZL7zaehler', 'zaehler', 'zaehler'], ['_ZNSt8functionIFvvEEC1Ev', 'std::function::function', 'std::function<void ()>::function()'],
    // Templates (seit 0.31.0), Soll aus c++filt, ohne Rückgabetyp
    ['_Z8begrenzeIiET_S0_S0_S0_', 'begrenze', 'begrenze<int>(int, int, int)'], ['_ZN6PufferIiLi8EE3putEi', 'Puffer::put', 'Puffer<int, 8>::put(int)'],
    ['_Z7groesseIiLj3EEiRAT0__T_', 'groesse', 'groesse<int, 3>(…)'], ['_Z5summeIJidlEEiDpT_', 'summe', 'summe<int, double, long>(int, double, long)'],
    ['_Z4rufeIPFvvEEvT_PFviE', 'rufe', 'rufe<void (*)()>(void (*)(), void (*)(int))'], ['_ZN6PufferIiLi8EE3alsIdEET_PS2_PKi', 'Puffer::als', 'Puffer<int, 8>::als<double>(double*, const int*)'],
    ['_ZN6regler3PIDIfE6rechneEfPS1_RS1_', 'regler::PID::rechne', 'regler::PID<float>::rechne(float, regler::PID<float>*, regler::PID<float>&)'],
    ['_ZN4UartcvbEv', 'Uart::operator bool', 'Uart::operator bool()'], ['_ZNSt8functionIFvvEEaSERKS1_.isra.0', 'std::function::operator=', 'std::function<void ()>::operator=(const std::function<void ()>&)'],
  ] as Array<[string, string, string]>) {
    assert.equal(functionName(roh), name, roh); assert.equal(demangle(roh), lang, roh);
  }
  // Namen in Funktionen (seit 0.31.1): static-Variablen, Lambdas, lokale Klassen; dazu leere Parameterlisten und Funktionszeiger mit Templates
  for (const [roh, lang] of [
    ['_ZZ4loopE7letzter', 'loop()::letzter'], ['_ZZ7blinkenvE2an', 'blinken()::an'], ['_ZZ7blinkenvE1x_0', 'blinken()::x'], ['_ZZ7blinkenvE1x__10_', 'blinken()::x'],
    ['_ZZN9Entprellt9gedruecktEvE12letzteFlanke', 'Entprellt::gedrueckt()::letzteFlanke'], ['_ZZ7maximumIiET_S0_S0_E8groesste', 'maximum<int>(int, int)::groesste'],
    ['_ZZ3fooPN3abc3defEE1x', 'foo(abc::def*)::x'], ['_ZZZ5setupENKUlvE_clEvE8inLambda', 'setup()::lambda::inLambda'], ['_ZZ5setupENUlvE_4_FUNEv', 'setup()::lambda'], ['_ZZ5setupENUlvE0_4_FUNEv.isra.0', 'setup()::lambda'],
    ['_ZZ4loopEN5Lokal5testeEi', 'loop()::Lokal::teste(int)'], ['_ZZ9messreihePKcifE5summe', 'messreihe(const char*, int, float)::summe'],
    ['_Z6zaehleIJEEiDpT_', 'zaehle<>()'], ['_Z4nimmIiEvPF4PaarIT_ES2_E', 'nimm<int>(Paar<int> (*)(Paar<int>))'], ['_Z5nimm2IiEvPF4PaarIPFvvEET_E', 'nimm2<int>(Paar<void (*)()> (*)(int))'],
  ] as Array<[string, string]>) assert.equal(demangle(roh), lang, roh);
  for (const kaputt of ['_ZZ', '_ZZ4loopE', '_ZZ4loopE9kurz', '_ZZ4loopEs', '_ZZE1x', '_ZZZZ4loopE1x', '_ZZ4loopE1x_', '_ZZ5setupENKUlvE_cl']) assert.equal(typeof demangle(kaputt), 'string', kaputt);
  for (const kaputt of ['_Z', '_ZN', '_Z99x', '_ZN3ab', '_ZNK', '_ZZ', '_ZZ3', '', '_ZN1aE1', '_Z1fIiET', '_ZN1aIS_E', '_Z1fILi', '_ZN1aIiEE1', '_Z1fIJE', '_Z1fIiEvS9_']) assert.equal(typeof functionName(kaputt), 'string');
});
