// Hinweis „Abgestürzt“ (seit 0.28.0) mit echter Firmware (Quelle: fixtures/absturz.cpp): 14 typische Fehler, per Konsole gewählt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CortexM0Plus, createStm32c031Bus, type CpuFault } from '@m0plus/core';
import { describeCrash } from '../src/crash.ts';
import { Simulator } from '../src/simulator.ts';

const ELF = new Uint8Array(readFileSync(new URL('./fixtures/absturz.elf', import.meta.url)));

function start(elf = ELF) {
  const sim = new Simulator();
  sim.load(elf); sim.setSpeed(1); sim.start();
  let now = Date.now() + 1;
  const lauf = (ms: number): void => { for (let i = 0; i < ms; i++) { now++; sim.tick(now, 5000); } };
  const waehle = (zeichen: string): NonNullable<ReturnType<Simulator['snapshot']>['crash']> | null => { lauf(20); sim.consoleInput(2, [zeichen.charCodeAt(0)]); lauf(60); return sim.snapshot().crash; };
  return { sim, lauf, waehle };
}

/** Zeichen, Art, häufige Ursache, Aufrufkette, Adresse (null = beliebig) */
const FAELLE: Array<[string, string, string, string[], ((a: number) => boolean) | null]> = [
  ['1', 'memory', 'index', ['eintragen'], (a) => a > 0x2000_3000 && a < 0x2000_8000],
  ['2', 'stack', 'recursion', ['fakultaet'], null],
  ['3', 'stack', 'recursion', ['ungerade'], null],
  ['4', 'stack', 'local', ['grossesFeld'], null],
  ['5', 'align', 'cast', ['lies'], (a) => (a & 3) !== 0],
  ['6', 'align', 'cast', ['liesKurz'], (a) => (a & 1) !== 0],
  ['7', 'jump', 'smash', ['messreihe'], (a) => a === 0x200],
  ['8', 'jump', 'callback', ['loop'], (a) => a === 0],
  ['9', 'memory', 'pointer', ['kopieren', 'memcpy'], (a) => a === 0x6000_0000],
  ['a', 'memory', 'pointer', ['anhaengen', '…', 'String::concat'], (a) => a >= 0x6000_0000 && a < 0x6000_0020],
  ['b', 'opcode', 'pointer', ['ohneZiel'], null],
  ['c', 'missing', 'elam', ['wachhund'], (a) => a === 0x4000_3000],
  ['d', 'jump', 'callback', ['imRam'], (a) => a >= 0x2000_0000 && a < 0x2000_3000],
  ['e', 'memory', 'index', ['eintragen'], null],   // in einer Interrupt-Funktion
];

test('14 typische Fehler: Art, häufige Ursache, Funktion und Adresse', () => {
  for (const [z, kind, cause, chain, adresse] of FAELLE) {
    const s = start(), f = s.sim.functions(), c = s.waehle(z)!;
    assert.ok(c, `${z}: kein Absturz gemeldet`);
    assert.deepEqual([c.kind, c.cause, c.chain], [kind, cause, chain], z);
    if (adresse) assert.ok(adresse(c.address), `${z}: 0x${c.address.toString(16)}`);
    const fn = f.find((x) => x.address === c.func)!;
    assert.ok(fn && c.pc >= fn.address && c.pc < fn.address + fn.size, `${z}: Stelle liegt in der Funktion`);
    assert.ok(fn.name.startsWith(chain[chain.length - 1]!), `${z}: ${fn.name}`);
    assert.ok(c.seconds > 0.0195 && c.seconds < 0.04, `${z}: ${c.seconds} s`);   // Zeichen nach 20 ms
    assert.equal(c.width, z === '5' ? 4 : z === '6' ? 2 : 0); assert.equal(c.part, z === 'c' ? 'IWDG' : '');
  }
});

test('Reset löscht den Hinweis; danach zählt der nächste Fehler', () => {
  const s = start();
  for (const z of '1258') {
    assert.equal(s.waehle(z)!.kind, FAELLE[Number(z) - 1]![1], z);
    s.sim.reset(); assert.equal(s.sim.snapshot().crash, null);
    s.sim.start(); s.lauf(5); assert.equal(s.sim.snapshot().crash, null);
  }
});

test('Der Hinweis bleibt nach dem Absturz unverändert stehen; die Ausgänge bleiben wie auf der Platine', () => {
  const s = start(), a = s.waehle('1');
  assert.equal(s.sim.snapshot().outputs.PA5, true, 'LED bleibt an');
  s.lauf(300); assert.deepEqual(s.sim.snapshot().crash, a);
  assert.equal(s.sim.getState(), 'running', 'die Zeit läuft weiter (Szenen, PWM)');
  s.sim.pause(); assert.deepEqual(s.sim.snapshot().crash, a, 'auch in der Pause');
  s.sim.load(ELF); assert.equal(s.sim.snapshot().crash, null, 'neues Programm');
});

test('Ohne Absturz kein Hinweis; ohne Symboltabelle fehlen nur die Namen', () => {
  const s = start(); s.lauf(100); assert.equal(s.sim.snapshot().crash, null);
  assert.equal(new Simulator().snapshot().crash, null);
  const ohne = ELF.slice(), v = new DataView(ohne.buffer); v.setUint16(48, 0, true);   // e_shnum = 0
  const t = start(ohne), c = t.waehle('5')!;
  assert.deepEqual([c.kind, c.cause, c.chain, c.func, c.width], ['align', 'cast', [], null, 4]);
  t.sim.reset(); t.sim.start(); assert.deepEqual([t.waehle('8')!.kind, t.sim.snapshot().crash!.cause], ['jump', 'callback']);
});

test('Ausgaben vor dem Absturz: Was noch im Sendepuffer steht, kommt nicht mehr an; mit Serial.flush() davor schon (wie auf der Platine)', () => {
  const text = (z: string): string => { const s = start(); assert.equal(s.waehle(z)!.kind, 'memory'); return String.fromCharCode(...(s.sim.snapshot().console?.items ?? []).map((x) => x[2])); };
  assert.equal(text('f'), 'vo', 'ein Zeichen im Schieberegister, eins im Datenregister – mehr holt der Interrupt nicht mehr nach');
  assert.equal(text('g'), 'vor dem Absturz\r\n');
});

/** Programm wie für einen anderen Controller gebaut: Der Linker legt den Stack an das Ende von dessen RAM */
function andererController(ramEnde: number): typeof ELF {
  const elf = ELF.slice(), v = new DataView(elf.buffer); let n = 0;
  for (let i = 0; i + 4 <= elf.length; i += 4) if (v.getUint32(i, true) === 0x2000_3000) { v.setUint32(i, ramEnde, true); n++; }
  assert.ok(n >= 2, 'Vektortabelle und Reset_Handler');
  return elf;
}

test('Programm für ein anderes Board: Das Kärtchen sagt das und nicht „Der Stack ist voll“', () => {
  for (const ende of [0x2002_0000 /* F411 */, 0x2000_9000 /* G071 */, 0x2000_5000 /* F103 */]) {
    const s = start(andererController(ende)); s.lauf(5); const c = s.sim.snapshot().crash!;
    assert.deepEqual([c.kind, c.cause, c.chain, s.sim.getState()], ['memory', 'board', ['__libc_init_array'], 'halted']);   // erster PUSH nach dem Reset
    assert.ok(c.address > 0x2000_3000 && c.address < ende, c.address.toString(16));
  }
  // Weniger RAM (z. B. G031): Es läuft los, bis es einen Teil benutzt, den ELAM nicht nachbildet
  const s = start(andererController(0x2000_2000)), c = s.waehle('c')!;
  assert.deepEqual([c.kind, c.cause, c.part], ['missing', 'board', 'IWDG']);
  // Übrige Arten; Befehle eines größeren Kerns gibt es in Programmen für den Cortex-M0+ nicht
  const ursache = (sp: number, kind: CpuFault['kind'], opcode = 0): string => {
    const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus);
    bus.load(0x0800_0000, [sp & 255, (sp >> 8) & 255, (sp >> 16) & 255, sp >>> 24, 0x01, 0x01, 0x00, 0x08]); cpu.reset();
    const c = describeCrash({ kind, address: 0x2000_3001, pc: 0x0800_0100, opcode, jumpFrom: 0x0800_0100, jumpTo: 0x2000_3000 }, cpu, bus, { functions: [], dataRanges: [] }, null);
    return c.kind + '/' + c.cause;
  };
  assert.deepEqual((['unmapped', 'unaligned', 'jump', 'undefined', 'stacking'] as const).map((k) => ursache(0x2002_0000, k, 0xde00)), ['memory/board', 'align/board', 'jump/board', 'opcode/board', 'memory/board']);
  assert.deepEqual((['unmapped', 'unaligned', 'jump', 'undefined', 'stacking'] as const).map((k) => ursache(0x2000_3000, k, 0xde00)), ['memory/index', 'align/cast', 'jump/callback', 'opcode/pointer', 'stack/local']);
  assert.equal(ursache(0x2000_3000, 'undefined', 0xb100 /* CBZ, ab Cortex-M3 */), 'opcode/board');
});

test('Teile des Controllers, die ELAM nicht nachbildet (RM0490 Tabelle 3, PM0223): mit Namen statt „kein Speicher“; Lücken daneben bleiben Fehler', () => {
  const bus = createStm32c031Bus(), cpu = new CortexM0Plus(bus);
  bus.load(0x0800_0000, [0x00, 0x2f, 0x00, 0x20, 0x01, 0x01, 0x00, 0x08]); cpu.reset();   // SP = 0x20002F00
  const art = (kind: CpuFault['kind'], address: number): string => {
    const c = describeCrash({ kind, address, pc: 0x0800_0100, opcode: 0, jumpFrom: 0, jumpTo: 0 }, cpu, bus, { functions: [], dataRanges: [] }, null);
    return c.kind === 'missing' ? c.part : c.kind;
  };
  for (const [a, b, teil] of [
    [0x4000_2800, 0x4000_2bff, 'RTC'], [0x4000_2c00, 0x4000_2fff, 'WWDG'], [0x4000_3000, 0x4000_33ff, 'IWDG'], [0x4000_7000, 0x4000_73ff, 'PWR'],
    [0x4001_5800, 0x4001_5bff, 'DBG'], [0x4002_0000, 0x4002_03ff, 'DMA1'], [0x4002_0800, 0x4002_0bff, 'DMAMUX'], [0xe000_1000, 0xe000_1fff, 'DWT'],
    [0xe000_ed0c, 0xe000_ed10, 'SCB'], [0x1fff_0000, 0x1fff_17ff, 'System memory'], [0x1fff_7000, 0x1fff_73ff, 'OTP'], [0x1fff_7800, 0x1fff_787f, 'Option bytes'],
  ] as Array<[number, number, string]>) assert.deepEqual([art('unmapped', a), art('unmapped', b)], [teil, teil]);
  for (const a of [0x1ffe_ffff, 0x1fff_1800, 0x1fff_7400, 0x1fff_7880, 0x4000_2000, 0x4000_3400, 0x4002_0400, 0x2000_3000]) assert.equal(art('unmapped', a), 'memory', a.toString(16));
  assert.equal(art('jump', 0x1fff_0a30), 'System memory', 'Sprung in den Bootloader');
  assert.equal(art('jump', 0x4000_3000), 'jump', 'ein Sprung in Register ist immer ein Fehler');
});
