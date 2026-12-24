/** Timing-Diagramm und Ampel-Lernsituation auf Ebene des Simulators (ohne VS Code). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Simulator, type TimingView } from '../src/simulator.ts';
import { SCENARIOS } from '../src/scenarios.ts';

const ampelPa6 = new URL('../../core/test/fixtures/ampel-pa11-pa1-pa6.elf', import.meta.url);
const blink = new URL('../../core/test/fixtures/nucleo-c031c6-blink.elf', import.meta.url);

/** Läuft in 16-ms-Schritten Echtzeit mit Faktor `speed` bis `seconds` simuliert sind. */
function runFor(sim: Simulator, seconds: number, speed = 20, each?: () => void): void {
  sim.setSpeed(speed);
  sim.start();
  let now = Date.now();
  while (sim.snapshot().simSeconds < seconds) {
    now += 16;
    sim.tick(now, 50);
    assert.equal(sim.getState(), 'running', sim.snapshot().message);
    each?.();
  }
  sim.pause();
}

test('Menü: Gruppen GPIOs, Timer, PWM, ADC, (seit 0.13.0) UART, SPI, I2C, (seit 0.16.0) MQTT, (seit 0.33.0) DAC; keine Erklärtexte', () => {
  assert.deepEqual(SCENARIOS.map((x) => [x.group, x.title]), [['GPIOs', 'Blinkly'], ['GPIOs', 'Ampel'], ['GPIOs', 'Ampel mit Kontaktschleife'], ['GPIOs', 'Ampel mit Kontaktschleife und 7-Segment-Anzeige'], ['GPIOs', 'Besucherzähler mit Taster (Prellen)'], ['GPIOs', 'Schrittmotor mit H-Brücke (GPIO)'], ['GPIOs', 'Codeschloss mit Matrixtastatur (GPIO)'], ['Timer', 'Bahnübergang mit Zug (Timer + GPIO)'], ['Timer', 'Drehzahlmessung mit Capture-Compare (Timer)'], ['Timer', 'Flaschen-Förderband mit Zähler (Interrupt + Timer)'], ['Timer', 'Markise mit Windwächter (Interrupt + Capture)'], ['PWM', 'Servomotor (PWM)'], ['PWM', 'Schranke mit Servo (PWM)'], ['PWM', 'Flaschen-Förderband (PWM)'], ['ADC', 'Wassertank mit Füllstandssensor (ADC)'], ['ADC', 'Dämmerungsschalter (ADC)'], ['DAC', 'Kinosaal mit dimmbarem Licht (DAC)'], ['UART', 'Zutritt mit RFID-Karte (UART)'], ['MQTT', 'Wetterstation mit MQTT (UART + WLAN-Modul)'], ['SPI', 'Meldeleuchten mit Schieberegister (SPI)'], ['I2C', 'Ampel über I2C-Portexpander (I2C)']]);
  for (const x of SCENARIOS) assert.equal(x.description, '');
});

test('Szenario „Ampel“: eine Ampel mit Lampen rot PA11, gelb PA1, grün PA6; Pins existieren im Snapshot', () => {
  const s = SCENARIOS.find((x) => x.id === 'ampel')!;
  assert.equal(s.parts.length, 1);
  const part = s.parts[0];
  assert.equal(part.type, 'traffic');
  if (part.type !== 'traffic') return;
  assert.deepEqual(part.lamps.map((l) => [l.label, l.signal]), [['rot', 'PA11'], ['gelb', 'PA1'], ['grün', 'PA6']]);
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(blink)));
  for (const l of part.lamps) assert.ok(l.signal in sim.snapshot().outputs, l.signal);
});

test('Ampel-Firmware (Grün an PA6): Phasen Rot → Gelb → Grün → Gelb → Rot ohne Fehler', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(ampelPa6)));
  const phases: string[] = [];
  runFor(sim, 13.5, 20, () => {
    const o = sim.snapshot().outputs;
    const key = `${o.PA11 ? 'R' : '-'}${o.PA1 ? 'Y' : '-'}${o.PA6 ? 'G' : '-'}`;
    if (['R--', '-Y-', '--G'].includes(key) && phases[phases.length - 1] !== key) phases.push(key);
  });
  assert.deepEqual(phases.slice(0, 5), ['R--', '-Y-', '--G', '-Y-', 'R--']);
});

test('Timing: snapshot.timing ist null, solange die Ansicht geschlossen ist', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(ampelPa6)));
  runFor(sim, 0.1);
  assert.equal(sim.snapshot().timing, null);
});

test('Timing: Pegelwechsel kommen inkrementell mit richtigen Zeiten und verwendeten Pins', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(ampelPa6)));
  sim.setTimingView(true);
  const got: TimingView['events'] = [];
  let used: string[] = [];
  runFor(sim, 13.5, 20, () => {
    const t = sim.snapshot().timing!;
    got.push(...t.events);
    used = t.used;
    sim.markTimingSent(t.last);
  });
  assert.deepEqual(used, ['PA1', 'PA6', 'PA11']);
  for (let i = 1; i < got.length; i++) assert.ok(got[i][0] > got[i - 1][0]);
  const up = got.filter((e) => e[2] === 'PA1' && e[3] === 1).map((e) => e[1] / 48e6);
  assert.ok(up.some((t) => Math.abs(t - 5) < 0.01), `Gelb ${up}`);
  assert.ok(up.some((t) => Math.abs(t - 12) < 0.01), `Gelb ${up}`);
  assert.equal(sim.snapshot().timing!.events.length, 0, 'alles quittiert');
});

test('Timing: Öffnen sendet den bisherigen Verlauf; Reset erhöht epoch und leert das Protokoll', () => {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(ampelPa6)));
  runFor(sim, 6);
  sim.setTimingView(true);
  const first = sim.snapshot().timing!;
  assert.ok(first.events.some((e) => e[2] === 'PA1' && e[3] === 1));
  sim.markTimingSent(first.last);
  assert.equal(sim.snapshot().timing!.events.length, 0);
  sim.setTimingView(false);
  sim.setTimingView(true);
  assert.equal(sim.snapshot().timing!.events.length, first.events.length);
  const epoch = sim.snapshot().timing!.epoch;
  sim.reset();
  const after = sim.snapshot().timing!;
  assert.equal(after.epoch, epoch + 1);
  assert.ok(after.events.every((e) => e[1] === 0));
  assert.deepEqual(after.used, []);
});

test('Timing: Zyklenzähler und PC bleiben mit offener Timing-Ansicht identisch', () => {
  const run = (timing: boolean) => {
    const sim = new Simulator();
    sim.load(new Uint8Array(readFileSync(blink)));
    sim.setTimingView(timing);
    sim.setDebug(true);
    for (let i = 0; i < 500; i++) sim.stepInstruction();
    const s = sim.snapshot();
    return { cycles: s.cycles, pc: s.pc };
  };
  assert.deepEqual(run(true), run(false));
});
