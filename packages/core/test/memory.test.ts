import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import {
  CortexM0Plus, createStm32c031Bus, loadStm32c031Elf, attachStm32c031Gpio, attachStm32c031ScbVtor,
  attachStm32c031Flash, attachCortexM0PlusSystem, attachStm32c031Crc, parseElfSymbols,
  readMemoryWindow, buildStackView, buildVariables, findObject,
} from '../src/index.ts';

const blink = new URL('./fixtures/nucleo-c031c6-blink.elf', import.meta.url);
const skip = !existsSync(blink);

function setup() {
  const bytes = new Uint8Array(readFileSync(blink));
  const bus = createStm32c031Bus();
  const cpu = new CortexM0Plus(bus);
  attachStm32c031Gpio(bus);
  attachStm32c031ScbVtor(bus, cpu);
  attachStm32c031Flash(bus);
  attachCortexM0PlusSystem(bus, cpu);
  attachStm32c031Crc(bus);
  loadStm32c031Elf(bus, bytes);
  cpu.reset();
  return { bus, cpu, symbols: parseElfSymbols(bytes) };
}

test('Bus.peek8: Speicher lesbar, Peripherie und Lücken liefern -1 ohne Nebenwirkung', () => {
  const bus = createStm32c031Bus();
  bus.write8(0x2000_0010, 0xab);
  const before = bus.activity;
  assert.equal(bus.peek8(0x2000_0010), 0xab);
  assert.equal(bus.peek8(0x1000_0000), -1);
  assert.equal(bus.activity, before);
  assert.equal(bus.regionName(0x2000_0000), 'SRAM');
  assert.equal(bus.regionName(0x0800_0000), 'Flash');
  assert.equal(bus.regionName(0x1000_0000), null);
});

test('readMemoryWindow richtet auf 16 Byte aus und kennzeichnet Lücken', () => {
  const bus = createStm32c031Bus();
  bus.write8(0x2000_0013, 0x42);
  const w = readMemoryWindow(bus, 0x2000_0013, 32);
  assert.equal(w.base, 0x2000_0010);
  assert.equal(w.length, 32);
  assert.equal(w.bytes[3], 0x42);
  assert.equal(w.region, 'SRAM');
  const gap = readMemoryWindow(bus, 0x1000_0000, 16);
  assert.equal(gap.region, null);
  assert.ok(gap.bytes.every((b) => b === -1));
});

test('ELF: Variablen und Linker-Marken werden gelesen', { skip }, () => {
  const { symbols } = setup();
  assert.ok((symbols.objects?.length ?? 0) > 0, 'Datenobjekte vorhanden');
  assert.equal(symbols.markers?._estack, 0x2000_3000);
  const o = symbols.objects![0];
  assert.equal(findObject(symbols.objects!, o.address)?.name, o.name);
});

test('Stack: Anfang leer, nach Start Aufrufkette mit Rücksprungadressen', { skip }, () => {
  const { bus, cpu, symbols } = setup();
  let v = buildStackView(bus, cpu, symbols);
  assert.equal(v.sp, v.top);
  assert.equal(v.state, 'empty');
  assert.equal(v.calls[0].source, 'pc');
  let maxRets = 0;
  for (let i = 0; i < 40_000; i++) {
    cpu.step();
    if (i % 50 === 0) {
      v = buildStackView(bus, cpu, symbols);
      assert.equal(v.state === 'overflow', false);
      assert.equal(v.usedBytes, v.top - v.sp);
      maxRets = Math.max(maxRets, v.words.filter((w) => w.kind === 'return').length);
    }
  }
  assert.ok(maxRets >= 1, 'mindestens eine Rücksprungadresse erkannt');
});

test('Stack: Ausnahme-Frame (SysTick) wird erkannt, Aufrufkette zeigt unterbrochene Stelle', { skip }, () => {
  const { bus, cpu, symbols } = setup();
  for (let i = 0; i < 2_000_000 && cpu.ipsr === 0; i++) cpu.step();
  assert.equal(cpu.ipsr, 15, 'SysTick-Handler erreicht');
  assert.equal(cpu.frames.length, 1);
  const v = buildStackView(bus, cpu, symbols);
  const frame = v.words.filter((w) => w.kind === 'frame');
  assert.equal(frame.length, 8);
  assert.deepEqual(frame.map((w) => w.field), ['R0', 'R1', 'R2', 'R3', 'R12', 'LR', 'PC', 'xPSR']);
  assert.ok(v.calls.some((c) => c.source === 'exception'));
  const pcWord = frame.find((w) => w.field === 'PC')!;
  assert.ok(pcWord.label.includes('unterbrochen bei'));
  // nach dem Handler ist der Frame weg
  for (let i = 0; i < 100_000 && (cpu.ipsr as number) !== 0; i++) cpu.step();
  assert.equal(cpu.frames.length, 0);
});

test('Variablen: Werte aus dem RAM', { skip }, () => {
  const { bus, cpu, symbols } = setup();
  for (let i = 0; i < 20_000; i++) cpu.step();
  const vars = buildVariables(bus, symbols);
  assert.ok(vars.length > 0);
  for (const x of vars) {
    assert.ok(x.address >= 0x2000_0000 && x.address < 0x2000_3000);
    if (x.size === 4) assert.equal(typeof x.value, 'number');
  }
});
