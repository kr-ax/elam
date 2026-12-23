import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';

const blink = new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url);

test('Simulator ohne Firmware ist leer', () => {
  const sim = new Simulator();
  assert.equal(sim.snapshot().state, 'empty');
  sim.start();
  assert.equal(sim.snapshot().state, 'empty');
});

test('Blink-Firmware: LED schaltet bei simulierter Zeit, Speed 5× läuft schneller als Echtzeit', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  assert.equal(sim.snapshot().state, 'ready');
  sim.setSpeed(5);
  sim.start();
  let now = 1000;
  const seen: boolean[] = [];
  let prev = false;
  while (sim.snapshot().simSeconds < 1.3 && seen.length < 3) {
    now += 16;
    sim.tick(now, 12);
    const s = sim.snapshot();
    assert.equal(s.state, 'running', s.message);
    if (s.ledOn !== prev) { prev = s.ledOn; seen.push(s.ledOn); }
  }
  assert.deepEqual(seen, [true, false, true]);
});

test('Pause, Reset und erneuter Start', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now() + 16, 50);
  sim.pause();
  const c = sim.snapshot().cycles;
  assert.ok(c > 0);
  sim.tick(Date.now() + 100, 50);
  assert.equal(sim.snapshot().cycles, c);
  sim.reset();
  assert.equal(sim.snapshot().cycles, 0);
  assert.equal(sim.snapshot().ledOn, false);
  assert.equal(sim.snapshot().state, 'ready');
});

test('Ungültige ELF führt zu error', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array([1, 2, 3, 4]));
  assert.equal(sim.snapshot().state, 'error');
});

test('Echtzeit: 1x ergibt etwa 48 Mio. Zyklen pro simulierter Sekunde (ohne Rechenengpass nicht prüfbar, daher nur Zeitbezug)', () => {
  const sim = new Simulator(48_000_000);
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.setSpeed(1);
  sim.start();
  const t0 = Date.now();
  sim.tick(t0 + 10, 1000);
  const s = sim.snapshot();
  // 10 ms Echtzeit = 480 000 Zyklen Soll (plus ein Block Überhang <= 1000 Schritte).
  assert.ok(s.cycles >= 480_000 && s.cycles < 520_000, String(s.cycles));
});

test('Echtzeit 1×: simulierte Zeit folgt der Uhr, auch wenn Warteschleifen übersprungen werden', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.start();
  let now = Date.now();
  const t0 = now;
  while (now - t0 < 2000) { now += 16; sim.tick(now, 12); }
  const s = sim.snapshot();
  assert.ok(Math.abs(s.simSeconds - 2) < 0.06, `simSeconds=${s.simSeconds}`);
});

test('Snapshot meldet Ausgänge nach Port-Pin (PA5 = LED)', () => {
  const sim = new Simulator();
  assert.equal(Object.keys(sim.snapshot().outputs).length, 45);
  assert.ok(Object.values(sim.snapshot().outputs).every((v) => v === false));
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.setSpeed(Infinity);
  sim.start();
  let now = 1000;
  let sawOn = false;
  for (let i = 0; i < 400 && !sawOn; i++) {
    now += 16;
    sim.tick(now, 12);
    const s = sim.snapshot();
    assert.equal(s.outputs.PA5, s.ledOn);
    sawOn = s.outputs.PA5;
  }
  assert.ok(sawOn, 'PA5 wurde nie HIGH');
});

// ---------------------------------------------------------------- Debug

function loaded(): Simulator {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  return sim;
}
const fnAddr = (sim: Simulator, name: string) => sim.functions().find((f) => f.name === name)!.address;

test('Debug aus: Einzelschritt und Schritt über tun nichts', () => {
  const sim = loaded();
  const pc = sim.snapshot().cpu.pc;
  sim.stepInstruction();
  sim.stepOver();
  assert.equal(sim.snapshot().cpu.pc, pc);
  assert.equal(sim.snapshot().state, 'ready');
});

test('Einzelschritt: genau ein Befehl, Zyklen steigen, Zustand pausiert', () => {
  const sim = loaded();
  sim.setDebug(true);
  const a = sim.snapshot();
  sim.stepInstruction();
  const b = sim.snapshot();
  assert.equal(b.state, 'paused');
  assert.ok(b.cycles > a.cycles);
  assert.notEqual(b.cpu.pc, a.cpu.pc);
  assert.ok(b.cpu.func, 'PC liegt in einer bekannten Funktion');
});

test('Einzelschritt hält die laufende Echtzeitsimulation an', () => {
  const sim = loaded();
  sim.setDebug(true);
  sim.start();
  sim.tick(Date.now() + 20, 20);
  assert.equal(sim.snapshot().state, 'running');
  sim.stepInstruction();
  assert.equal(sim.snapshot().state, 'paused');
  // tick tut danach nichts mehr
  const c = sim.snapshot().cycles;
  sim.tick(Date.now() + 100, 20);
  assert.equal(sim.snapshot().cycles, c);
});

test('Haltepunkt auf loop(): Simulation hält dort an und läuft mit Start weiter', () => {
  const sim = loaded();
  sim.setDebug(true);
  const loop = fnAddr(sim, 'loop');
  sim.toggleBreakpoint(loop);
  assert.deepEqual(sim.snapshot().breakpoints, [loop]);
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now() + 16, 200);
  let s = sim.snapshot();
  assert.equal(s.state, 'paused');
  assert.equal(s.cpu.pc, loop);
  assert.equal(s.cpu.func?.name, 'loop');
  assert.match(s.message, /Haltepunkt/);
  // weiter bis zum nächsten Durchlauf von loop()
  const t0 = s.simSeconds;
  sim.start();
  sim.tick(Date.now() + 5000, 400);
  s = sim.snapshot();
  assert.equal(s.state, 'paused');
  assert.equal(s.cpu.pc, loop);
  assert.ok(s.simSeconds > t0, 'es ist Zeit vergangen');
});

test('Haltepunkte wirken nur im Debug-Modus', () => {
  const sim = loaded();
  sim.toggleBreakpoint(fnAddr(sim, 'loop'));
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now() + 16, 100);
  assert.equal(sim.snapshot().state, 'running');
});

test('Schritt über: bl digitalWrite wird komplett ausgeführt', () => {
  const sim = loaded();
  sim.setDebug(true);
  const loop = fnAddr(sim, 'loop');
  sim.toggleBreakpoint(loop);
  sim.setSpeed(Infinity);
  sim.start();
  sim.tick(Date.now() + 16, 200);
  assert.equal(sim.snapshot().cpu.pc, loop);
  // bis zum ersten bl in loop() einzeln schreiten
  const lst = sim.listing(loop)!;
  const bl = lst.lines.find((l) => l.text.startsWith('bl '))!;
  let guard = 0;
  while (sim.snapshot().cpu.pc !== bl.address && guard++ < 50) sim.stepInstruction();
  assert.equal(sim.snapshot().cpu.pc, bl.address);
  const next = bl.address + 4;
  sim.stepOver();
  const s = sim.snapshot();
  assert.equal(s.cpu.pc, next);
  assert.equal(s.cpu.func?.name, 'loop');
  assert.equal(s.state, 'paused');
});

test('Listing: Funktion am PC mit Aufrufnamen', () => {
  const sim = loaded();
  sim.setDebug(true);
  const lst = sim.listing(fnAddr(sim, 'loop'))!;
  assert.equal(lst.name, 'loop');
  assert.ok(lst.lines.some((l) => l.comment?.includes('delay')));
  assert.equal(sim.listing(0x20000000), null);
});

test('Neues Laden verwirft Haltepunkte', () => {
  const sim = loaded();
  sim.toggleBreakpoint(0x08000100);
  assert.equal(sim.snapshot().breakpoints.length, 1);
  sim.load(new Uint8Array(readFileSync(blink)));
  assert.equal(sim.snapshot().breakpoints.length, 0);
});

test('Pipeline-Lehrbuchmodell: Takte laufen im Debug-Einzelschritt, Daten nur bei geöffneter Ansicht', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.pipelineStep(3);
  let s = sim.snapshot();
  assert.equal(s.debug, true, 'Pipeline-Takt schaltet den Debug-Modus ein');
  assert.equal(s.state, 'paused');
  assert.equal(s.pipeline, null);
  sim.setPipelineView(true);
  s = sim.snapshot();
  assert.equal(s.pipeline?.cycle, 3);
  assert.equal(s.pipeline?.stages.length, 5);
  assert.equal(s.pipeline?.stages[2].slot !== null, true);
  sim.pipelineStep(1, true);
  assert.ok(sim.snapshot().pipeline!.retired >= 1);
});

test('Pipeline: Einzelschritt außerhalb des Modells leert die Pipeline, Reset setzt das Modell zurück', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.setPipelineView(true);
  sim.pipelineStep(6);
  assert.equal(sim.snapshot().pipeline!.stages[0].slot !== null, true);
  sim.stepInstruction();
  const v = sim.snapshot().pipeline!;
  assert.equal(v.stages.every((x) => x.slot === null), true);
  assert.match(v.events.join(' '), /Einzelschritt/);
  sim.pipelineStep(1);
  assert.equal(sim.snapshot().pipeline!.stages[0].slot !== null, true);
  sim.reset();
  assert.equal(sim.snapshot().pipeline!.cycle, 0);
});

test('Pipeline: Hazard-Modus ist umschaltbar und bleibt nach Reset erhalten', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  sim.setPipelineView(true);
  sim.setPipelineMode('stall');
  sim.pipelineStep(400);
  const stall = sim.snapshot().pipeline!;
  assert.equal(stall.mode, 'stall');
  sim.reset();
  assert.equal(sim.snapshot().pipeline!.mode, 'stall');
  sim.setPipelineMode('forward');
  sim.pipelineStep(400);
  assert.ok(sim.snapshot().pipeline!.stallCycles < stall.stallCycles);
});

test('Speicher- und Stack-Ansicht: Snapshots nur bei geöffneter Ansicht', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  assert.equal(sim.snapshot().memory, null);
  assert.equal(sim.snapshot().stack, null);
  sim.setDebug(true);
  sim.setMemoryView(0x2000_0000);
  sim.setStackView(true);
  for (let i = 0; i < 400; i++) sim.stepInstruction();
  const s = sim.snapshot();
  assert.ok(s.memory && s.stack);
  assert.equal(s.memory.window.base, 0x2000_0000);
  assert.equal(s.memory.window.bytes.length, 256);
  assert.equal(s.memory.window.region, 'SRAM');
  assert.equal(s.memory.sp, s.cpu.sp);
  assert.ok(s.memory.vars.some((v) => v.name === 'SystemCoreClock'));
  assert.equal(s.stack.sp, s.cpu.sp);
  assert.equal(s.stack.calls[0].source, 'pc');
  assert.ok(s.stack.deepestSp !== null && s.stack.deepestSp <= s.stack.sp);
  // Flash-Fenster zeigt Funktionsnamen
  sim.setMemoryView(0x0800_0000);
  const f = sim.snapshot().memory!;
  assert.equal(f.window.region, 'Flash');
  assert.ok(f.window.ranges.some((r) => r.kind === 'function'));
  sim.setMemoryView(null);
  sim.setStackView(false);
  assert.equal(sim.snapshot().memory, null);
  assert.equal(sim.snapshot().stack, null);
  // Reset setzt den tiefsten SP zurück
  sim.reset();
  sim.setStackView(true);
  assert.equal(sim.snapshot().stack!.usedBytes, 0);
});

// ---------------------------------------------------------------- Oberfläche (Struktur)

import { getWebviewHtml } from '../src/webview.ts';
import { Script } from 'node:vm';

test('Oberfläche: Leiste mit 4 Bereichen, Prozessor mit 6 Unterpunkten (Pinout seit 0.15.0), Pipeline einfach/ausführlich (seit 0.14.0)', () => {
  const html = getWebviewHtml('n', 'self');
  for (const a of ['start', 'sketch', 'timing', 'cpu']) assert.ok(html.includes(`id="nav-${a}"`), `Bereich ${a}`);
  assert.ok(!html.includes('id="tab-hw-btn"') && !html.includes('id="tab-dbg-btn"') && !html.includes('class="segb'), 'alte Reiter entfernt');
  // Unterpunkte im Prozessor in der Reihenfolge Pinout, Assembler, Codespeicher, Stack, Pipeline, Timer
  const pos = ['chip', 'code', 'mem', 'stack', 'pipe', 'timer'].map((sub) => {
    assert.ok(html.includes(`id="sub-${sub}"`), `Bereich ${sub}`);
    return html.indexOf(`id="sub-${sub}-btn"`);
  });
  assert.ok(pos.every((x, i) => x > 0 && (i === 0 || x > pos[i - 1])), 'Reihenfolge der Unterpunkte');
  assert.ok(html.includes('>Assembler<') && html.includes('>Codespeicher<'));
  // Sketch: nur die Lernsituation (seit 0.15.0 ohne Unterpunkte); Pinout liegt im Prozessor
  assert.ok(!html.includes('id="view-parts-btn"') && !html.includes('id="view-chip-btn"') && !html.includes('id="hw-subs"'));
  assert.ok(html.indexOf('id="view-chip"') > html.indexOf('<section id="tab-dbg"'), 'Pinout im Prozessor');
  // Debug-Leiste gehört zum Prozessor
  const dbg = html.indexOf('<section id="tab-dbg"');
  assert.ok(dbg > 0 && html.indexOf('id="dbg-on"') > dbg, 'Debug-Leiste im Prozessor');
  // Pipeline: Mehrtaktdiagramm oben, dann Schaltbild (einfach/ausführlich), dann Stufen
  assert.ok(html.indexOf('id="p-diag"') < html.indexOf('id="sdp"'), 'Mehrtaktdiagramm über dem Schaltbild');
  assert.ok(html.indexOf('id="sdp"') < html.indexOf('id="dp"') && html.indexOf('id="dp"') < html.indexOf('id="p-stages"'), 'Schaltbilder über den Stufen');
  assert.ok(html.includes('id="p-simple"') && html.includes('id="p-full"'));
  assert.ok(html.includes('id="bplist"'), 'Haltepunkt-Liste vorhanden');
});

test('Oberfläche: das Skript der Webview ist syntaktisch korrekt', () => {
  const html = getWebviewHtml('n', 'self');
  const m = /<script nonce="n">([\s\S]*)<\/script>/.exec(html);
  assert.ok(m);
  assert.doesNotThrow(() => new Script(m![1]));
});

test('Haltepunkt auf der PC-Zeile bleibt als Zustand erhalten (Snapshot)', () => {
  const sim = new Simulator();
  sim.load(readFileSync(new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url)));
  sim.setDebug(true);
  const pc = sim.snapshot().pc;
  sim.toggleBreakpoint(pc);
  assert.deepEqual(sim.snapshot().breakpoints, [pc]);
  sim.stepInstruction();
  assert.deepEqual(sim.snapshot().breakpoints, [pc], 'Haltepunkt bleibt nach dem Weiterschalten gesetzt');
});

test('Pipeline-Ansicht: SP im Snapshot folgt dem Emulator, die Registerdatei dem Modell (mit pending)', () => {
  const sim = new Simulator();
  sim.load(readFileSync(new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url)));
  sim.setDebug(true);
  sim.setPipelineView(true);
  // bis zum ersten push einzeln schalten
  for (let i = 0; i < 5000; i++) {
    const l = sim.listing();
    const row = l?.lines.find((x) => x.address === sim.snapshot().pc);
    if (row && /^push/.test(row.text)) break;
    sim.stepInstruction();
  }
  sim.pipelineRefill();
  sim.pipelineStep(4, false);
  const s = sim.snapshot();
  const sp = s.pipeline!.regs.find((r) => r.name === 'SP')!;
  assert.equal(s.cpu.sp >>> 0, sp.pending, 'der Emulator ist dem Modell voraus');
  assert.notEqual(sp.value, sp.pending);
  sim.pipelineStep(3, false);
  const t = sim.snapshot();
  assert.equal(t.pipeline!.regs.find((r) => r.name === 'SP')!.value, t.cpu.sp >>> 0, 'nach WB sind beide gleich');
});

test('Interrupt auf Registerebene: Handler ohne Löschen des Flags läuft endlos und hält das Hauptprogramm an, mit Löschen genau einmal (seit 0.27.0)', () => {
  // exti-register.elf: B1 an PC13, EXTI4_15_IRQHandler; Quelltext daneben. RAM: aufrufe, loeschen, haupt
  const lauf = (loeschen: number): { aufrufe: number; haupt: number } => {
    const sim = new Simulator();
    sim.load(readFileSync(new URL('./fixtures/exti-register.elf', import.meta.url)));
    const bus = (sim as unknown as { cpu: { bus: { read32(a: number): number; write32(a: number, v: number): void } } }).cpu.bus;
    bus.write32(0x2000_0004, loeschen);
    sim.setInputs({ PC13: true });
    let now = Date.now();
    sim.start(); now += 2; sim.tick(now, 1000);
    assert.equal(bus.read32(0x2000_0000), 0, 'noch kein Aufruf'); assert.ok(bus.read32(0x2000_0008) > 1000, 'Hauptprogramm läuft');
    sim.setInputs({ PC13: false });                         // Taster gedrückt
    now += 1; sim.tick(now, 1000);
    const h = bus.read32(0x2000_0008);
    now += 5; sim.tick(now, 1000);
    assert.equal(sim.getState(), 'running');
    return { aufrufe: bus.read32(0x2000_0000), haupt: bus.read32(0x2000_0008) - h };
  };
  const mit = lauf(1), ohne = lauf(0);
  assert.equal(mit.aufrufe, 1); assert.ok(mit.haupt > 1000);
  assert.ok(ohne.aufrufe > 1000, `${ohne.aufrufe} Aufrufe`); assert.equal(ohne.haupt, 0, 'Hauptprogramm steht');
});
