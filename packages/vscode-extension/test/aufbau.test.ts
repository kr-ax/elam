// „Eigener Aufbau“ (seit 0.17.0): Datei lesen und prüfen, Netze, Rechenmodell, Szene mit echter Firmware.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAufbau, buildCircuit, solve, checkAufbau, terminalNode, type McuPinState } from '../src/scenes/aufbau-model.ts';
import { BOARD_PINS, findBoardPin } from '../src/scenes/nucleo-board.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';
import { Simulator } from '../src/simulator.ts';
import type { AufbauView } from '../src/scenes/aufbau.ts';

const FIX = join(import.meta.dirname, 'fixtures', 'aufbau');
const out = (level: boolean): McuPinState => ({ driven: true, level, pull: 'none' });
const inp = (pull: McuPinState['pull'] = 'none'): McuPinState => ({ driven: false, level: false, pull });

test('Platine: 76 Morpho-Stifte, 32 Arduino-Buchsen, Signale wie UM2953', () => {
  assert.equal(BOARD_PINS.filter((p) => p.header === 'CN7' || p.header === 'CN10').length, 76);
  assert.equal(BOARD_PINS.filter((p) => !(p.header === 'CN7' || p.header === 'CN10')).length, 32);
  assert.equal(findBoardPin('D7')!.signal, 'PA15');
  assert.equal(findBoardPin('CN10-23')!.signal, 'PA15');
  assert.equal(findBoardPin('PA15')!.id, 'CN9-8');                 // Port-Pin: bevorzugt Arduino-Leiste
  assert.equal(findBoardPin('A0')!.signal, 'PA0');
  assert.equal(findBoardPin('CN10-30')!.signal, 'PB13');
  assert.equal(findBoardPin('CN5-10')!.arduino, 'D15');
  assert.equal(findBoardPin('CN9-1')!.arduino, 'D0');
  // Innenreihen = Signale der Arduino-Buchse daneben
  for (const p of BOARD_PINS.filter((q) => q.header === 'CN5' || q.header === 'CN9')) {
    assert.equal(BOARD_PINS.find((q) => q.header === 'CN10' && q.num % 2 === 1 && q.y === p.y)!.signal, p.signal, p.id);
  }
  // alle 45 GPIOs des LQFP48 außer PF2 (NRST) sind erreichbar
  const gpios = new Set(BOARD_PINS.map((p) => p.signal).filter((s) => /^P[A-F]\d+$/.test(s)));
  assert.equal(gpios.size, 44);
});

test('Datei: Fehler werden verständlich gemeldet', () => {
  assert.match(parseAufbau('{kein json').errors[0], /kein gültiges JSON/);
  const r = parseAufbau(JSON.stringify({
    bauteile: [{ id: 'L1', typ: 'led' }, { id: 'L1', typ: 'led' }, { id: 'X', typ: 'rakete' }],
    'drähte': [['Platine:PA2', 'L1:A'], ['Platine:CN10-36', 'L1:K'], ['L1:Q', 'Platine:ZZ'], ['Platine:CN7-9', 'L1:K']],
  }));
  const all = r.errors.join('\n');
  assert.match(all, /doppelt/);
  assert.match(all, /unbekannter Typ „rakete“/);
  assert.match(all, /PA2 ist belegt: Konsole/);
  assert.match(all, /CN10-36 ist nicht angeschlossen/);
  assert.match(all, /hat keinen Anschluss „Q“/);
  assert.match(all, /keinen Anschluss „ZZ“/);
  assert.match(all, /CN7-9 ist nicht angeschlossen/);
});

test('Rechnen: LED mit Vorwiderstand, Taster mit Pull-up, Poti als Spannungsteiler', () => {
  const { config } = parseAufbau(JSON.stringify({
    bauteile: [{ id: 'R1', typ: 'widerstand', eig: { ohm: 220 } }, { id: 'L1', typ: 'led' }, { id: 'S1', typ: 'taster' }, { id: 'P1', typ: 'poti' }],
    'drähte': [['Platine:PB2', 'R1:1'], ['R1:2', 'L1:A'], ['L1:K', 'Platine:GND'], ['Platine:PB14', 'S1:1'], ['S1:2', 'Platine:GND'],
      ['P1:1', 'Platine:GND'], ['P1:2', 'Platine:3V3'], ['P1:S', 'Platine:A0']],
  }));
  const c = buildCircuit(config!);
  const mcu = new Map([['PB2', out(true)], ['PB14', inp('up')], ['PA0', inp()]]);
  const r = solve(c, { mcu, closed: new Map([['S1', false]]), pos: new Map([['P1', 0.25]]) });
  const iLed = r.led.get('L1')!;
  assert.ok(Math.abs(iLed - (3.3 - 1.9) / (40 + 220 + 15)) < 1e-4, `LED-Strom ${iLed}`);
  assert.equal(r.external.get('PB14'), true);
  assert.ok(Math.abs(r.pinVoltage.get('PA0')! - 0.825) < 1e-6);
  const r2 = solve(c, { mcu: new Map([['PB2', out(false)], ['PB14', inp('up')], ['PA0', inp()]]), closed: new Map([['S1', true]]), pos: new Map([['P1', 1]]) });
  assert.equal(r2.led.get('L1'), 0);
  assert.equal(r2.external.get('PB14'), false);
  assert.ok(Math.abs(r2.pinVoltage.get('PA0')! - 3.3) < 1e-3);
  assert.deepEqual(checkAufbau(c).map((p) => p.level), ['hinweis']);   // INPUT_PULLUP
});

test('Rechnen: offener Eingang, Kurzschluss, LED ohne Vorwiderstand, überlasteter Pin', () => {
  const { config } = parseAufbau(JSON.stringify({
    bauteile: [{ id: 'S1', typ: 'taster' }, { id: 'L1', typ: 'led' }],
    'drähte': [['Platine:PB14', 'S1:1'], ['S1:2', 'Platine:GND'], ['Platine:D7', 'L1:A'], ['L1:K', 'Platine:GND']],
  }));
  const c = buildCircuit(config!);
  const r = solve(c, { mcu: new Map([['PB14', inp()], ['PA15', out(true)]]), closed: new Map(), pos: new Map() });
  assert.equal(r.external.get('PB14'), null);   // offen, ohne Pull
  assert.ok(r.led.get('L1')! > 0.02);
  assert.ok(checkAufbau(c).some((p) => /ohne Vorwiderstand/.test(p.text)));
  const short = parseAufbau(JSON.stringify({ 'drähte': [['Platine:3V3', 'Platine:CN10-20']] }));
  assert.ok(checkAufbau(buildCircuit(short.config!)).some((p) => p.level === 'fehler' && /Kurzschluss/.test(p.text)));
  const sw = parseAufbau(JSON.stringify({ bauteile: [{ id: 'S1', typ: 'taster' }], 'drähte': [['Platine:PB2', 'S1:1'], ['S1:2', 'Platine:GND']] }));
  const rs = solve(buildCircuit(sw.config!), { mcu: new Map([['PB2', out(true)]]), closed: new Map([['S1', true]]), pos: new Map() });
  assert.ok(rs.pinCurrent.get('PB2')! > 0.025, 'Ausgang HIGH gegen GND kurzgeschlossen');
});

test('Paket für das Webview: Zeichnung, Pin-Tabelle, Aufgabe', () => {
  const e = loadAufbauText('aufbau.elam', 'aufbau.elam', readFileSync(join(FIX, 'aufbau.elam'), 'utf8'));
  assert.deepEqual(e.errors, []);
  assert.equal(e.render!.parts.length, 7);
  assert.equal(e.render!.wires.length, 12);
  assert.match(e.render!.board, /NUCLEO-C031C6/);
  assert.equal((e.render!.board.match(/class="ae-pin"/g) ?? []).length, 108);
  const io = Object.fromEntries(e.info.io.map((x) => [x.pin, x]));
  assert.deepEqual(Object.keys(io).sort(), ['PA8', 'PB12', 'PB14', 'PB2', 'PC13']);
  assert.equal(io.PB14.dir, 'in');
  assert.match(io.PB14.level, /gedrückt = LOW/);
  assert.match(io.PB2.meaning, /LED1 rot über R1 220 Ω/);
  assert.match(io.PB12.level, /analogRead/);
});

test('Szene mit Beispiel-Firmware: Blinken, Taster, PWM-Helligkeit, ADC', () => {
  const e = loadAufbauText('aufbau.elam', 'aufbau.elam', readFileSync(join(FIX, 'aufbau.elam'), 'utf8'));
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(FIX, 'aufbau-beispiel.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({});
  sim.start();
  let now = Date.now() + 1;
  const run = (ms: number): void => { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } };
  const view = (): AufbauView => sim.snapshot().scene as AufbauView;
  const pin = (v: AufbauView, p: string) => v.pins.find((x) => x.pin === p)!;
  run(300);
  let v = view();
  assert.equal(pin(v, 'PB14').mode, 'input');
  assert.equal(pin(v, 'PB14').pull, 'up');
  assert.equal(pin(v, 'PB12').mode, 'analog');
  assert.equal(pin(v, 'PA8').pwm, null);
  sim.sceneParam('b5', 1); run(200);                 // S1 drücken (prellt)
  v = view();
  assert.equal(pin(v, 'PB14').level, false);
  assert.ok(pin(v, 'PA8').pwm && Math.abs(pin(v, 'PA8').pwm!.hz - 1000) < 5, 'PWM 1 kHz');
  assert.ok(Math.abs(pin(v, 'PA8').pwm!.duty - 0.5) < 0.02, 'Tastgrad nach Poti 50 %');
  assert.ok(v.led.LED2 > 0.2 && v.led.LED2 < 0.6, `LED2 ${v.led.LED2}`);
  sim.sceneParam('p0', 90); run(200);
  v = view();
  assert.ok(Math.abs(pin(v, 'PA8').pwm!.duty - 0.9) < 0.02, `Tastgrad 90 % (${pin(v, 'PA8').pwm!.duty})`);
  sim.sceneParam('b5', 0); run(200);
  v = view();
  assert.equal(pin(v, 'PA8').pwm, null);
  assert.equal(v.live.length, 0);
  // LED1 blinkt: in 1,2 s mindestens ein Wechsel von PB2
  const levels = new Set<boolean>();
  for (let i = 0; i < 12; i++) { run(100); levels.add(pin(view(), 'PB2').level); }
  assert.equal(levels.size, 2);
  const txt = (sim.snapshot().console?.items ?? []).map((x) => String.fromCharCode(x[2])).join('');
  assert.match(txt, /Poti: (2047|2048)/);
  assert.match(txt, /Poti: 368[0-9]/);
});

test('Doppelstifte nach UM2953 Abb. 7: CN7-4 = PD2, CN10-16 = PB12, CN10-34 = PB0 (seit 0.17.6)', () => {
  for (const [id, sig, other] of [['CN7-4', 'PD2', 'CN7-3'], ['CN10-16', 'PB12', 'CN10-14'], ['CN10-34', 'PB0', 'CN10-17']]) {
    assert.equal(findBoardPin(id)?.signal, sig);
    assert.equal(terminalNode('Platine:' + id), terminalNode('Platine:' + other));
  }
});
