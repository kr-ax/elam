// Hinweis „Hängt“, wenn das Programm in einer Interrupt-Funktion auf etwas wartet, das nie kommt (seit 0.32.0), mit echter Firmware (fixtures/isr.cpp).
// Bei STM32duino haben EXTI, Timer und SysTick dieselbe Priorität: In einer Interrupt-Funktion vergeht für delay() und millis() keine Zeit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import { describeWait, handlerWait } from '../src/crash.ts';
import type { CortexM0Plus, ElfSymbols } from '@m0plus/core';

const ISR = new Uint8Array(readFileSync(new URL('./fixtures/isr.elf', import.meta.url)));
type Innen = { cpu: CortexM0Plus; symbols: ElfSymbols; tickAddress: number; irqEnabled: () => number };

/** Fall `z` wählen und den Taster an D11 (PA7) drücken; Rückgabe: Ausgabe danach */
function start(z: string) {
  const sim = new Simulator(); sim.load(ISR); sim.setTimingView(true); sim.setSpeed(1); sim.start();
  let now = Date.now() + 1, seq = 0, text = '';
  const lauf = (ms: number): string => {
    for (let i = 0; i < ms; i++) { sim.tick(++now, 5000); for (const [n, , b] of sim.snapshot().console?.items ?? []) if (n > seq) { seq = n; text += String.fromCharCode(b); } }
    const t = text; text = ''; return t.replace(/\r/g, '');
  };
  assert.equal(lauf(50), 'bereit\n'); sim.consoleInput(2, [z.charCodeAt(0)]); lauf(20); sim.setInputs({ PA7: false });
  return { sim, lauf, innen: sim as unknown as Innen };
}

test('Hängt: delay(), HAL_Delay() und eigene Pausen mit millis() in einer Interrupt-Funktion', () => {
  for (const [z, chain, vorher] of [['a', ['entprellen', 'delay'], ''], ['b', ['eigenePause'], ''], ['t', ['timerIsr', 'HAL_Delay'], ''], ['j', ['entprellen', 'delay'], 'Interrupt '.repeat(20)]] as Array<[string, string[], string]>) {
    const s = start(z); assert.equal(s.lauf(250).replace('fertig\n', ''), vorher, z); const c = s.sim.snapshot().crash!;
    assert.ok(c, z); assert.deepEqual([c.kind, c.cause, c.chain], ['hang', 'isrtime', chain], z);
    // Die CPU steht, die Zeit, die PWM und die Lernsituation laufen weiter; der Hinweis bleibt bis zum Reset
    const a = s.sim.snapshot(), pwm = (): number => s.sim.snapshot().timing!.events.filter((e) => e[2] === 'PB4').at(-1)![1] / 48e6;
    const p = pwm(); s.lauf(100); assert.ok(s.sim.snapshot().simSeconds > a.simSeconds + 0.09); assert.ok(pwm() > p + 0.09, `${z}: PWM läuft weiter`); assert.deepEqual(s.sim.snapshot().crash, c);
    // An jeder Stelle der Warteschleife derselbe Grund und dieselbe Kette
    const { cpu, symbols } = s.innen, ketten = new Set<string>();
    for (let i = 0; i < 3000; i++) { cpu.step(); if (cpu.active.length === 1) ketten.add(describeWait('isrtime', cpu, cpu.bus, symbols).chain.join(' → ')); }
    assert.deepEqual([...ketten].map((k) => k.replace(' → millis', '')).filter((k, i, a) => a.indexOf(k) === i), [chain.join(' → ')], z);      // die eigene Schleife steht mal in millis()
    s.sim.reset(); assert.equal(s.sim.snapshot().crash, null);
  }
});

test('Hängt: Warten auf eine Variable, die nur ein anderer Interrupt ändern könnte', () => {
  const s = start('d'); s.lauf(50); const c = s.sim.snapshot().crash!;
  assert.deepEqual([c.kind, c.cause, c.chain], ['hang', 'isrwait', ['aufFlag']]);
  // Dieselbe Schleife mit eingeschaltetem USART (höhere Priorität): Sein Handler könnte die Variable ändern, Machinula behauptet nichts
  const u = start('c'); u.lauf(300); assert.equal(u.sim.snapshot().crash, null); assert.equal(u.innen.cpu.active.length, 1);
  assert.ok(u.innen.cpu.stuckLoads!.size === 1 && handlerWait(u.innen.cpu, u.innen.tickAddress, u.innen.irqEnabled()) === null);
  assert.equal(handlerWait(u.innen.cpu, u.innen.tickAddress, u.innen.irqEnabled() & ~(1 << 28)), 'isrwait', 'ohne USART2');
});

test('Kein Hinweis: Was in einer Interrupt-Funktion von selbst weitergeht (lange Ausgabe, Eingabe, Taster, delayMicroseconds, Rechnung, SysTick mit höherer Priorität)', () => {
  for (const [z, text] of [['e', 'Interrupt '.repeat(20) + 'fertig\n'], ['h', 'fertig\n'], ['i', 'fertig\n'], ['k', 'fertig\n']] as const) {
    const s = start(z); let aus = ''; for (let k = 0; k < 300; k++) { aus += s.lauf(1); assert.equal(s.sim.snapshot().crash, null, z); } assert.equal(aus, text, z);
  }
  const f = start('f'); assert.equal(f.lauf(500), ''); assert.equal(f.sim.snapshot().crash, null, 'wartet auf ein Zeichen'); f.sim.consoleInput(2, [120]); assert.equal(f.lauf(20), 'xfertig\n');
  const g = start('g'); assert.equal(g.lauf(500), ''); assert.equal(g.sim.snapshot().crash, null, 'wartet auf Loslassen'); g.sim.setInputs({ PA7: true }); assert.equal(g.lauf(20), 'fertig\n');
});

test('Hängt in einer Interrupt-Funktion: Der Watchdog startet das Programm neu, der Hinweis verschwindet', () => {
  const s = start('l'); s.lauf(100); assert.equal(s.sim.snapshot().crash?.cause, 'isrtime');
  s.sim.setInputs({ PA7: true }); assert.equal(s.lauf(300), 'bereit\n'); assert.equal(s.sim.snapshot().crash, null); assert.match(s.sim.snapshot().message, /Watchdog/);
});
