import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator } from '../src/simulator.ts';
import { SCENARIOS } from '../src/scenarios.ts';

// Handassembliertes Thumb-Programm: PA7 = Eingang, PA2 = Ausgang, Schleife "PA2 := PA7".
const echo = new URL('../../core/test/fixtures/gpio-input-echo.elf', import.meta.url);

function run(sim: Simulator, ms: number): void {
  let now = Date.now();
  for (let i = 0; i < ms / 16; i++) { now += 16; sim.tick(now, 1); }
}
function pa2(sim: Simulator): boolean { return sim.snapshot().outputs['PA2']; }

test('Szenario Ampel mit Kontaktschleife: Schleifen-Pin PA7, Lampen wie bei der Ampel', () => {
  const s = SCENARIOS.find((x) => x.id === 'ampel-schleife')!;
  assert.equal(s.group, 'GPIOs');
  const p = s.parts[0];
  assert.equal(p.type, 'roadlight');
  if (p.type !== 'roadlight') return;
  assert.equal(p.loop.signal, 'PA7');
  assert.deepEqual(p.lamps.map((l) => l.signal), ['PA11', 'PA1', 'PA6']);
});

test('Externer Eingang: Firmware liest PA7 und folgt mit PA2; Reset behält den Pegel', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(echo)));
  sim.setSpeed(1);
  sim.start();
  run(sim, 100);
  assert.equal(pa2(sim), false);
  sim.setInputs({ PA7: true });
  run(sim, 100);
  assert.equal(pa2(sim), true, 'PA2 muss HIGH werden, wenn PA7 von außen HIGH ist');
  sim.setInputs({ PA7: false });
  run(sim, 100);
  assert.equal(pa2(sim), false);
  sim.setInputs({ PA7: true });
  sim.reset();
  sim.start();
  run(sim, 100);
  assert.equal(pa2(sim), true, 'Pegel bleibt nach Reset erhalten');
  sim.setInputs({});
  run(sim, 100);
  assert.equal(pa2(sim), false, 'Loslassen: Eingang liest wieder 0');
});

test('Ungültige Eingangsnamen werden ignoriert', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(echo)));
  assert.doesNotThrow(() => sim.setInputs({ PX9: true, PA99: true, '': true, PA7: true } as Record<string, boolean>));
});

test('Szenario 7-Segment: Segmente a–g auf PB0–PB6, Ampel/Schleife wie bei der Kontaktschleife', () => {
  const s = SCENARIOS.find((x) => x.id === 'ampel-schleife-7seg')!;
  assert.equal(s.group, 'GPIOs');
  const p = s.parts[0];
  assert.equal(p.type, 'roadlight');
  if (p.type !== 'roadlight' || !p.display) return assert.fail('Anzeige fehlt');
  assert.deepEqual(p.display.segments.map((x) => x.signal), ['PB0', 'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'PB6']);
  assert.deepEqual(p.display.segments.map((x) => x.label.slice(-1)), ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  assert.deepEqual(p.lamps.map((l) => l.signal), ['PA11', 'PA1', 'PA6']);
  assert.equal(p.loop.signal, 'PA7');
});

test('7-Segment-Beispiel (echte ELF): 0, 1, 2, 3 im Sekundentakt auf PB0–PB6', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/siebenseg-pb0-pb6.elf', import.meta.url))));
  sim.setSpeed(1);
  sim.start();
  const seen: number[] = [];
  let now = Date.now();
  while (sim.snapshot().simSeconds < 4.6 && sim.snapshot().state === 'running') {
    now += 16; sim.tick(now, 1);
    const o = sim.snapshot().outputs;
    let v = 0; for (let i = 0; i < 7; i++) if (o['PB' + i]) v |= 1 << i;
    if (seen[seen.length - 1] !== v) seen.push(v);
  }
  assert.deepEqual(seen.slice(0, 6), [0x00, 0x3f, 0x06, 0x5b, 0x4f, 0x3f]);
});

test('Echte ELF Ampel + 7-Segment: "-" im Ruhezustand, Restzeit-Anzeige, Phasenlängen 5/2/5/1 s', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/ampel-7seg-pa11-pa1-pa6-pb0-pb6.elf', import.meta.url))));
  sim.setTimingView(true);
  sim.setSpeed(20);
  sim.start();
  const digits: string[] = [];
  const MAP: Record<number, string> = { 0x3f: '0', 0x06: '1', 0x5b: '2', 0x4f: '3', 0x66: '4', 0x6d: '5', 0x40: '-' };
  let now = Date.now();
  const run = (until: number): void => {
    while (sim.snapshot().simSeconds < until && sim.snapshot().state === 'running') {
      now += 16; sim.tick(now, 5);
      const o = sim.snapshot().outputs;
      let v = 0; for (let i = 0; i < 7; i++) if (o['PB' + i]) v |= 1 << i;
      const d = MAP[v] ?? '?';
      if (digits[digits.length - 1] !== d && v !== 0) digits.push(d);
    }
  };
  run(1);
  assert.deepEqual(digits, ['-'], 'Ruhezustand: nur Minus');
  assert.equal(sim.snapshot().outputs['PA11'], true, 'Rot im Ruhezustand');
  sim.setInputs({ PA7: true });
  run(16);
  // Die letzte "1" (Gelb, 1 s) folgt direkt auf die "1" der Grünphase und fällt beim Zusammenfassen gleicher Werte weg.
  assert.equal(digits.join(''), '-' + '54321' + '21' + '54321' + '-');
  // exakte Phasenlängen aus dem Pegelprotokoll (Zyklen bei 48 MHz)
  const t = sim.snapshot().timing!;
  const rise = (pin: string): number[] => t.events.filter((e) => e[2] === pin && e[3] === 1).map((e) => e[1]);
  const hz = t.clockHz;
  const g = rise('PA6')[0], y = rise('PA1');
  assert.ok(y.length >= 2, 'Gelb zweimal');
  const ms = (a: number, b: number): number => Math.round(((b - a) / hz) * 1000);
  assert.equal(ms(y[0], g), 2000, 'Rot+Gelb 2 s');
  assert.equal(ms(g, y[1]), 5000, 'Grün 5 s');
  assert.equal(ms(y[1], rise('PA11').filter((c) => c > y[1])[0]), 1000, 'Gelb 1 s');
  sim.setInputs({ PA7: false });
  run(19);
  assert.equal(sim.snapshot().state, 'running');
});

// ---- Externe Interrupts (EXTI): handassembliertes Thumb-Programm, siehe core/tools/gen_exti_fixture.py
const extiElf = new URL('../../core/test/fixtures/exti-pa7-pa2.elf', import.meta.url);
function pa(sim: Simulator, n: number): boolean { return sim.snapshot().outputs['PA' + n]; }

test('EXTI mit echtem NVIC-Pfad: PA7 steigend -> Handler EXTI4_15 toggelt PA11; PA2 fallend -> EXTI2_3 toggelt PA6', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(extiElf)));
  sim.setSpeed(1);
  sim.start();
  run(sim, 50);
  assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  assert.equal(pa(sim, 11), false);
  assert.equal(pa(sim, 6), false);
  // PA7: steigend -> PA11 toggelt; fallend: keine Reaktion (nur RTSR gesetzt)
  sim.setInputs({ PA7: true });
  run(sim, 50);
  assert.equal(pa(sim, 11), true, 'steigende Flanke PA7');
  sim.setInputs({ PA7: false });
  run(sim, 50);
  assert.equal(pa(sim, 11), true, 'fallende Flanke PA7 bleibt ohne Wirkung');
  sim.setInputs({ PA7: true });
  run(sim, 50);
  assert.equal(pa(sim, 11), false, 'zweite steigende Flanke toggelt zurück');
  // PA2: nur fallende Flanke (FTSR). Steigend = nichts, fallend = PA6 toggelt.
  sim.setInputs({ PA7: true, PA2: true });
  run(sim, 50);
  assert.equal(pa(sim, 6), false, 'steigende Flanke PA2 ohne Wirkung');
  sim.setInputs({ PA7: true });
  run(sim, 50);
  assert.equal(pa(sim, 6), true, 'fallende Flanke PA2');
  assert.equal(sim.snapshot().state, 'running');
  // Nach einem Reset arbeitet die Kette wieder (EXTI-Zustand wurde zurückgesetzt)
  sim.reset();
  sim.start();
  run(sim, 50);
  sim.setInputs({});
  run(sim, 50);
  sim.setInputs({ PA7: true });
  run(sim, 50);
  assert.equal(pa(sim, 11), true, 'nach Reset');
});

test('Echte ELF main_exti.cpp (attachInterrupt PA7, CHANGE): Zyklus nach Flanke, kein Neustart bei stehendem Auto, Folgezyklus bei erneuter Einfahrt', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(new URL('../../core/test/fixtures/ampel-exti-pa11-pa1-pa6-pa7.elf', import.meta.url))));
  sim.setSpeed(20);
  sim.start();
  let now = 1e6;
  const states: string[] = [];
  let prev = '';
  const stepTo = (until: number): void => {
    while (sim.snapshot().simSeconds < until && sim.snapshot().state === 'running') {
      now += 16; sim.tick(now, 5);
      const s = sim.snapshot();
      const o = s.outputs;
      const k = `${+o['PA11']}${+o['PA1']}${+o['PA6']}`;
      // Zwischenzustand zwischen zwei digitalWrite-Aufrufen ist keine Ampelphase. Die Abtastung hängt an der
      // Wandzeit (tick-Budget) und kann ihn unter Last treffen. Eine Phase dauert mehrere Abtastungen, ein
      // Zwischenzustand höchstens eine: Ab dem zweiten Eintrag zählt nur, was zweimal nacheinander kommt (seit 0.24.0).
      if (states[states.length - 1] !== k && (states.length < 1 || k === prev)) states.push(k);
      prev = k;
    }
  };
  stepTo(1);
  assert.deepEqual(states, ['000', '100'], 'Ruhezustand Rot');
  sim.setInputs({ PA7: true });
  stepTo(25); // Auto bleibt stehen: genau ein Zyklus
  assert.deepEqual(states, ['000', '100', '110', '001', '010', '100']);
  assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  sim.setInputs({ PA7: false });
  stepTo(27);
  assert.equal(states.length, 6, 'fallende Flanke startet keinen Zyklus');
  sim.setInputs({ PA7: true });
  stepTo(45);
  assert.deepEqual(states.slice(6), ['110', '001', '010', '100'], 'zweiter Zyklus nach erneuter Einfahrt');
});

test('Prellen: Eingang wechselt bei Aktivierung zyklengenau mehrfach (3 steigende Flanken in 5 ms), ohne Prellen genau eine', () => {
  for (const bounce of [0, 5]) {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(extiElf)));
    sim.setSpeed(1);
    sim.setTimingView(true);
    sim.setBounce(['PA7'], bounce);
    sim.start();
    const got: Array<[number, number, string, number]> = [];
    const collect = (): void => { const t = sim.snapshot().timing!; got.push(...(t.events as Array<[number, number, string, number]>)); sim.markTimingSent(t.last); };
    run(sim, 100); collect();
    got.length = 0;
    sim.setInputs({ PA7: true });
    run(sim, 100); collect();
    const pa7 = got.filter((e) => e[2] === 'PA7');
    const pa11 = got.filter((e) => e[2] === 'PA11');
    if (bounce === 0) {
      assert.equal(pa7.length, 1);
      assert.equal(pa11.length, 1, 'ein Handleraufruf');
    } else {
      assert.deepEqual(pa7.map((e) => e[3]), [1, 0, 1, 0, 1], 'PA7 Pegelfolge 1,0,1,0,1');
      const span = pa7[4][1] - pa7[0][1];
      assert.ok(Math.abs(span - 0.005 * 48_000_000) < 300, 'Prelldauer 5 ms, war ' + span + ' Zyklen');
      const offs = pa7.map((e) => (e[1] - pa7[0][1]) / 240000);
      [0, 0.15, 0.38, 0.71, 1].forEach((f, i) => assert.ok(Math.abs(offs[i] - f) < 0.002, `Flanke ${i}: ${offs[i]}`));
      assert.equal(pa11.length, 3, 'drei steigende Flanken = drei Handleraufrufe');
    }
  }
});

// ---- Besucherzähler: handassemblierte Firmware ohne Entprellen (core/tools/gen_counter_fixture.py)
const counterElf = new URL('../../core/test/fixtures/counter-naive-pa7-pb.elf', import.meta.url);
const SEG = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
function digit(sim: Simulator): number {
  const o = sim.snapshot().outputs;
  let m = 0; for (let i = 0; i < 7; i++) if (o['PB' + i]) m |= 1 << i;
  return SEG.indexOf(m);
}

/** Wie run(), aber ohne Rechenzeitgrenze: Abfrageschleifen ohne Pause laufen hier sonst nicht in Echtzeit. */
function runFull(sim: Simulator, ms: number): void {
  let now = Date.now() + 1;
  for (let i = 0; i < ms / 16; i++) { now += 16; sim.tick(now, 5000); }
}

test('Besucherzähler ohne Entprellen: ohne Prellen zählt ein Druck 1; mit Prellen (5 ms) zählen Drücken (4 fallende Flanken) und Loslassen (2) falsch', () => {
  for (const [ms, press, release] of [[0, 1, 0], [5, 4, 2]] as const) {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(counterElf)));
    sim.setSpeed(1);
    sim.setBounce(['PA7'], ms);
    sim.start();
    runFull(sim, 100);
    assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
    assert.equal(digit(sim), 0, 'Start: 0');
    sim.setInputs({ PA7: false }); runFull(sim, 100);              // Druck 1
    assert.equal(digit(sim), press, `ms=${ms}: nach dem 1. Druck`);
    sim.setInputs({}); runFull(sim, 100);                          // loslassen: Prellen erzeugt wieder fallende Flanken
    assert.equal(digit(sim), press + release, `ms=${ms}: nach dem Loslassen`);
    sim.setInputs({ PA7: false }); runFull(sim, 100);              // Druck 2
    assert.equal(digit(sim), Math.min(9, 2 * press + release), `ms=${ms}: nach dem 2. Druck`);
  }
});

test('Szenario Besucherzähler: Taster PA7/PA0 (gegen GND), Lampen PA6/PA11, Anzeige PB0..PB6, Prellen voreingestellt', () => {
  const s = SCENARIOS.find((x) => x.id === 'besucherzaehler')!;
  const p = s.parts[0];
  assert.equal(p.type, 'counter');
  if (p.type !== 'counter') return;
  assert.equal(p.button.signal, 'PA7');
  assert.equal(p.reset.signal, 'PA0');
  assert.deepEqual(p.lamps.map((l) => l.signal), ['PA6', 'PA11']);
  assert.deepEqual(p.display.segments.map((l) => l.signal), ['PB0', 'PB1', 'PB2', 'PB3', 'PB4', 'PB5', 'PB6']);
  assert.ok(p.bounceMs > 0 && p.bounceMs <= 20);
});

test('Echte ELF main_prellen.cpp (STUFE 0): 1 pro Druck ohne Prellen; mit 5 ms Prellen 4 beim Drücken, 2 beim Loslassen, Begrenzung 9 mit Lampe „voll“, Reset', () => {
  const elf = new URL('../../core/test/fixtures/besucher-stufe0-pa7-pa0-pb.elf', import.meta.url);
  const lamp = (sim: Simulator, n: string): boolean => sim.snapshot().outputs[n];
  for (const ms of [0, 5]) {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(elf)));
    sim.setSpeed(1);
    sim.setBounce(['PA7', 'PA0'], ms);
    sim.start();
    runFull(sim, 200);
    assert.equal(digit(sim), 0);
    assert.equal(lamp(sim, 'PA6'), true, 'Platz frei');
    const seen: number[] = [];
    for (let k = 0; k < 3; k++) {
      sim.setInputs({ PA7: false }); runFull(sim, 150); seen.push(digit(sim));
      sim.setInputs({}); runFull(sim, 150); seen.push(digit(sim));
    }
    assert.deepEqual(seen, ms === 0 ? [1, 1, 2, 2, 3, 3] : [4, 6, 9, 9, 9, 9], `ms=${ms}`);
    if (ms > 0) { assert.equal(lamp(sim, 'PA11'), true, 'voll'); assert.equal(lamp(sim, 'PA6'), false); }
    sim.setInputs({ PA0: false }); runFull(sim, 150); sim.setInputs({}); runFull(sim, 150);
    assert.equal(digit(sim), 0, 'Reset');
    assert.equal(lamp(sim, 'PA6'), true);
    assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  }
});

test('Echte ELF main_prellen.cpp (STUFE 3, CHANGE + Pegelprüfung + 30 ms Sperre): genau 1 pro Druck, auch mit Prellen beim Drücken und Loslassen', () => {
  const elf = new URL('../../core/test/fixtures/besucher-stufe3-pa7-pa0-pb.elf', import.meta.url);
  for (const ms of [0, 5, 20]) {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(elf)));
    sim.setSpeed(1);
    sim.setBounce(['PA7', 'PA0'], ms);
    sim.start();
    runFull(sim, 200);
    assert.equal(digit(sim), 0);
    const seen: number[] = [];
    for (let k = 0; k < 3; k++) {
      sim.setInputs({ PA7: false }); runFull(sim, 150); seen.push(digit(sim));
      sim.setInputs({}); runFull(sim, 150); seen.push(digit(sim));
    }
    assert.deepEqual(seen, [1, 1, 2, 2, 3, 3], `ms=${ms}`);
    sim.setInputs({ PA0: false }); runFull(sim, 150); sim.setInputs({}); runFull(sim, 150);
    assert.equal(digit(sim), 0, 'Reset');
    assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  }
});

for (const stufe of [1, 2] as const) {
  test(`Echte ELF main_prellen.cpp (STUFE ${stufe}, ${stufe === 1 ? 'delay' : 'millis'}-Entprellung): ohne und mit 5 ms Prellen genau 1 pro Druck, Loslassen zählt nicht, Begrenzung 9, Reset`, () => {
    const elf = new URL(`../../core/test/fixtures/besucher-stufe${stufe}-pa7-pa0-pb.elf`, import.meta.url);
    for (const ms of [0, 5]) {
      const sim = new Simulator();
      sim.load(new Uint8Array(readFileSync(elf)));
      sim.setSpeed(1);
      sim.setBounce(['PA7', 'PA0'], ms);
      sim.start();
      runFull(sim, 200);
      assert.equal(digit(sim), 0);
      const seen: number[] = [];
      for (let k = 0; k < 10; k++) {
        sim.setInputs({ PA7: false }); runFull(sim, 150); seen.push(digit(sim));
        sim.setInputs({}); runFull(sim, 150); seen.push(digit(sim));
      }
      assert.deepEqual(seen, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 9], `ms=${ms}`);
      const o = sim.snapshot().outputs;
      assert.equal(o['PA11'], true, 'voll'); assert.equal(o['PA6'], false);
      sim.setInputs({ PA0: false }); runFull(sim, 150); sim.setInputs({}); runFull(sim, 150);
      assert.equal(digit(sim), 0, 'Reset');
      assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
    }
  });
}

test('Echte ELF main_prellen.cpp (STUFE 3 korrigiert, CHANGE + 30 ms HIGH vor dem Druck): mit 0–20 ms Prellen genau 1 pro Druck, Loslassen zählt nicht, Begrenzung 9, Reset', () => {
  const elf = new URL('../../core/test/fixtures/besucher-stufe3b-change-pa7-pa0-pb.elf', import.meta.url);
  for (const ms of [0, 1, 5, 10, 20]) {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(elf)));
    sim.setSpeed(1);
    sim.setBounce(['PA7', 'PA0'], ms);
    sim.start();
    runFull(sim, 200);
    assert.equal(digit(sim), 0);
    const seen: number[] = [];
    for (let k = 0; k < 10; k++) {
      sim.setInputs({ PA7: false }); runFull(sim, 150); seen.push(digit(sim));
      sim.setInputs({}); runFull(sim, 150); seen.push(digit(sim));
    }
    assert.deepEqual(seen, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 9], `ms=${ms}`);
    const o = sim.snapshot().outputs;
    assert.equal(o['PA11'], true, 'voll'); assert.equal(o['PA6'], false);
    sim.setInputs({ PA0: false }); runFull(sim, 150); sim.setInputs({}); runFull(sim, 150);
    assert.equal(digit(sim), 0, 'Reset');
    assert.equal(sim.snapshot().state, 'running', sim.snapshot().message);
  }
});

test('Tempo „max“ und Einzelschritt bei schlafender CPU ohne SysTick: Zeit bleibt endlich, der Taster wirkt weiter (seit 0.28.0)', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(extiElf)));
  sim.setSpeed(Infinity); sim.start();
  let now = Date.now(); const lauf = (n: number): void => { for (let i = 0; i < n; i++) { now += 16; sim.tick(now, 5); } };
  lauf(3);
  const t1 = sim.snapshot().simSeconds; assert.ok(Number.isFinite(t1) && t1 > 0.01, `${t1} s`);
  sim.setInputs({ PA7: true }); lauf(3); assert.equal(pa(sim, 11), true, 'steigende Flanke PA7');
  sim.setInputs({ PA7: false }); lauf(2); sim.setInputs({ PA7: true }); lauf(2); assert.equal(pa(sim, 11), false, 'zweite steigende Flanke');
  const t2 = sim.snapshot().simSeconds; assert.ok(Number.isFinite(t2) && t2 > t1);
  sim.pause(); sim.setDebug(true);
  for (let i = 0; i < 5; i++) sim.stepInstruction();
  const t3 = sim.snapshot().simSeconds; assert.ok(t3 > t2 && t3 < t2 + 0.01, `Einzelschritte: ${t2} → ${t3} s`);
  assert.match(sim.snapshot().message, /CPU schläft/);
});
