// Vergleichstests (seit 0.8.1): Jede Firmware läuft einmal MIT und einmal OHNE Überspringen von Warteschleifen.
// Die Pegelwechsel aller Pins müssen zyklengenau gleich sein. Das sichert die verbesserte Schleifenerkennung
// (Kern, cpu.ts) und das stille GPIO-Lesen und -Schreiben (gpio.quietReads) ab.
//
// REGEL FÜR NEUE SZENARIEN UND PERIPHERIE: Wer neue Fixtures, eine neue Szene oder ein Modell, das Pins treibt
// (PWM-Ausgang, UART-TX-Pin, I2C/SPI-Baustein …), hinzufügt, nimmt es hier auf. Schlägt der Vergleich fehl, ändert
// sich ein Wert, den die Firmware liest, ohne dass das als Ereignis gemeldet wird.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Simulator } from '../src/simulator.ts';

const HZ = 48_000_000;
const DIR = fileURLToPath(new URL('../../core/test/fixtures/', import.meta.url));

interface Opts { scene?: boolean | 'crossing-servo' | 'conveyor' | 'servo' | 'servomotor' | 'stepper' | 'tank' | 'dusk' | 'keypad' | 'rpm' | 'rfid' | 'shiftreg' | 'pcf8574' | 'bottles' | 'awning' | 'weather' | 'cinema'; seconds: number; params?: Record<string, number>; eingaben?: Array<[number, string]> }

/** Pegelwechsel [Zyklus, Pin, Pegel] bis `seconds`, mit oder ohne Überspringen. */
function trace(file: string, fast: boolean, o: Opts): { ev: string[]; wallMs: number } {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(DIR + file)));
  (sim as unknown as { cpu: { fastForward: boolean } }).cpu.fastForward = fast;
  if (o.scene === true) sim.setScene('crossing', { firstS: 0 });   // Zug sofort: Kontakt E bei 4 s, A bei 17,5 s
  else if (o.scene) sim.setScene(o.scene, { firstS: 0 });
  for (const [k, v] of Object.entries(o.params ?? {})) sim.sceneParam(k, v);
  sim.setTimingView(true);
  sim.setSpeed(Infinity);
  sim.start();
  const end = o.seconds * HZ;
  // Eingaben in der Konsole [Sekunde, Text] als Ereignis zu einem festen Takt (seit 0.28.0)
  const { cpu, usarts } = sim as unknown as { cpu: { cycles: number; tickers: Array<() => void>; eventSources: Array<() => number> }; usarts: Array<{ feed(b: number[]): void; bytesSince(s: number): Array<{ seq: number; cycle: number; byte: number }>; dropped: number }> };
  const offen = [...(o.eingaben ?? [])].map(([s, t]) => [s * HZ, [...t].map((c) => c.charCodeAt(0))] as const);
  cpu.tickers.push(() => { while (offen.length && cpu.cycles >= offen[0]![0]) usarts[1]!.feed([...offen.shift()![1]]); });
  cpu.eventSources.push(() => (offen.length ? Math.max(0, offen[0]![0] - cpu.cycles) : Infinity));
  const gelesen = [0, 0];
  const t0 = performance.now();
  // ADC-Wandlungen (seit 0.10.0): Zeitpunkt und Ergebnis jeder Wandlung zählen wie Pegelwechsel (Firmwares, die nur
  // analogRead + Serial benutzen, haben sonst keine Flanken). Abgeholt per Rückruf (der Ringpuffer hält nur 256).
  let now = Date.now();
  const all: string[] = [];
  // Flanken laufend abholen (seit 0.9.0): PWM erzeugt viele Flanken; der Ringpuffer der GPIO (20 000) darf
  // zwischen zwei Abholungen nicht überlaufen, sonst fehlen frühe Flanken (der schnelle Lauf rechnet je Aufruf weiter).
  // Seit der letzten Abholung darf der Ringpuffer der GPIO nichts verworfen haben, solange das Vergleichsfenster
  // noch läuft (Flanken nach dem Fenster zählen nicht).
  const gpio = (sim as unknown as { gpio: { lostEvents(): Array<{ seq: number }> } }).gpio;
  let sent = 0, done = false;
  const adcEv: string[] = [], zeichen: string[][] = [[], []];
  (sim as unknown as { adc: { onConversion: ((c: { cycle: number; sampleCycle: number; channel: number; code: number }) => void) | null } }).adc.onConversion =
    (c) => { if (c.cycle <= end) adcEv.push(`${c.sampleCycle}/${c.cycle} ADC${c.channel}=${c.code}`); };
  const drain = (): number => {
    const s = sim.snapshot();
    const tv = s.timing!;
    // Gesendete Zeichen mit dem Takt ihres Startbits (seit 0.28.0)
    usarts.forEach((u, n) => { for (const b of u.bytesSince(gelesen[n]!)) { gelesen[n] = b.seq; if (b.cycle <= end) zeichen[n]!.push(`${b.cycle} USART${n + 1}=${b.byte}`); } });
    if (!done) {
      assert.ok(gpio.lostEvents().every((l) => l.seq <= sent), 'Flanke im Vergleichsfenster verworfen (Ringpuffer) – Testaufbau zu grob');
    }
    for (const e of tv.events) {
      if (e[1] > end) { done = true; break; }
      all.push(`${e[1]} ${e[2]}=${e[3]}`);
    }

    sim.markTimingSent(tv.last);
    sent = tv.last;
    return s.cycles;
  };
  while (drain() < end) {
    now += 16; sim.tick(now, 50);
    assert.equal(sim.getState(), 'running', sim.snapshot().message);
  }
  assert.ok(usarts.every((u) => u.dropped === 0), 'Zeichen verworfen (Ringpuffer) – Testaufbau zu grob');
  return { ev: [...all, ...adcEv, ...zeichen.flat()], wallMs: performance.now() - t0 };
}

function compare(file: string, o: Opts): void {
  const slow = trace(file, false, o);
  const fast = trace(file, true, o);
  assert.ok(slow.ev.length > 0, 'keine Pegelwechsel – Zeitfenster zu kurz?');
  const i = slow.ev.findIndex((e, k) => fast.ev[k] !== e);
  assert.equal(fast.ev.length, slow.ev.length, `Anzahl Pegelwechsel ${fast.ev.length} statt ${slow.ev.length}; erste Abweichung: ${slow.ev[i]} / ${fast.ev[i]}`);
  assert.equal(i, -1, `erste Abweichung bei Nr. ${i}: ohne Überspringen „${slow.ev[i]}“, mit „${fast.ev[i]}“`);
  console.log(`  ${file}${o.scene ? ' + Szene' : ''}: ${slow.ev.length} Pegelwechsel gleich · ${o.seconds} s in ${Math.round(slow.wallMs)} ms ohne / ${Math.round(fast.wallMs)} ms mit Überspringen`);
}

// Alle vorhandenen Fixtures ohne Szene (stilles GPIO-Lesen seit 0.27.0 auch hier): prüft die Schleifenerkennung.
for (const f of readdirSync(DIR).filter((n) => n.endsWith('.elf')).sort()) {
  test(`Vergleich mit/ohne Überspringen: ${f}`, () => compare(f, { seconds: 1.5 }));
}

// Mit Bahnübergang-Szene (stilles GPIO-Lesen an): Firmwares, die PA7/PA0 abfragen oder per EXTI auswerten.
const WITH_SCENE: Array<[string, number]> = [
  ['bahnuebergang-stufe3.elf', 22],      // Blinken ab PA7↑ bis PA0↓ (20,5 s)
  ['bahnuebergang-stufe6.elf', 12],      // Vorwarnzeit, Schranke senkt sich, Endlage unten bei 11 s
  ['gpio-input-echo.elf', 8],            // PA2 := PA7 in einer Abfrageschleife
  ['besucher-stufe2-pa7-pa0-pb.elf', 8], // millis() + digitalRead
  ['ampel-exti-pa11-pa1-pa6-pa7.elf', 8],// EXTI auf PA7
  ['pwm-tim3-pb4-pa7.elf', 8],           // PWM 1 kHz an PB4 (TIM3) + Abfrage PA7: PA7↓ bei 7 s → Tastgrad 50 % (seit 0.9.0)
];
// Neue Szenen (seit 0.9.0) mit der PWM-Firmware: Servo-Bahnübergang (die Szene treibt PA7 zyklengenau: ↓ bei 7 s
// → Tastgrad 50 %) und Förderband (stilles GPIO-Lesen, Szene liest PB4). Tastendrücke der Oberfläche liegen
// zwischen zwei run()-Aufrufen und hängen von der Wanduhr ab – sie eignen sich nicht für einen Zyklenvergleich.
test('Vergleich mit/ohne Überspringen + Servo-Bahnübergang: pwm-tim3-pb4-pa7.elf', () => compare('pwm-tim3-pb4-pa7.elf', { scene: 'crossing-servo', seconds: 8 }));
test('Vergleich mit/ohne Überspringen + Schranke mit Servo: servo-test-analogwrite-pc7.elf (echte ELF, analogWrite 50 Hz)', () => compare('servo-test-analogwrite-pc7.elf', { scene: 'servo', seconds: 6 }));
test('Vergleich mit/ohne Überspringen + Servomotor: servo-test-analogwrite-pc7.elf (echte ELF, analogWrite 50 Hz)', () => compare('servo-test-analogwrite-pc7.elf', { scene: 'servomotor', seconds: 6 }));
test('Vergleich mit/ohne Überspringen + Servomotor: test-servomotor.elf (echte ELF, Pulse aus, 1 kHz)', () => compare('test-servomotor.elf', { scene: 'servomotor', seconds: 9 }));
test('Vergleich mit/ohne Überspringen + Schrittmotor: test-schrittmotor.elf (echte ELF, digitalWrite, zu schnell)', () => compare('test-schrittmotor.elf', { scene: 'stepper', seconds: 7 }));
test('Vergleich mit/ohne Überspringen + Förderband: pwm-tim3-pb4-pa7.elf', () => compare('pwm-tim3-pb4-pa7.elf', { scene: 'conveyor', seconds: 3 }));

// ADC-Szenen (seit 0.10.0): Die Szene liefert die Spannung an PA0 stetig; der ADC meldet jede Wandlung als Ereignis.
// Register-Firmware adc-pa0-pa6.elf: PA6 = (x ≥ 2048), PA5 wechselt alle 256 Wandlungen (Zeitpunkte der Wandlungen).
// Wassertank (Start 20 %, Abfluss halb offen → PA6 bleibt LOW), Dämmerung mit 50 % Helligkeit: das Rauschen lässt
// PA6 an der Schwelle flackern (viele Flanken, abhängig von jedem einzelnen Abtastwert).
test('Vergleich mit/ohne Überspringen + Wassertank: adc-pa0-pa6.elf', () => compare('adc-pa0-pa6.elf', { scene: 'tank', seconds: 1.5 }));
// Echte ELFs des Nutzers (analogRead, STM32duino) mit Dämmerung im Tageslauf: Wandlungen zyklengenau gleich.
for (const f of ['test-adc-standard.elf', 'test-adc-12bit.elf', 'test-adc-8bit.elf']) {
  test(`Vergleich mit/ohne Überspringen + Dämmerung (Tageslauf): ${f} (echte ELF, analogRead)`, () => compare(f, { scene: 'dusk', seconds: 3, params: { auto: 1 } }));
}
test('Vergleich mit/ohne Überspringen + Wassertank: test-tank.elf (echte ELF, Pumpe 5 s an/aus)', () => compare('test-tank.elf', { scene: 'tank', seconds: 12 }));
test('Vergleich mit/ohne Überspringen + Dämmerungsschalter (Rauschen an der Schwelle): adc-pa0-pa6.elf', () => compare('adc-pa0-pa6.elf', { scene: 'dusk', seconds: 1.5, params: { light: 50 } }));

for (const [f, s] of WITH_SCENE) {
  test(`Vergleich mit/ohne Überspringen + Bahnübergang-Szene: ${f}`, { skip: readdirSync(DIR).includes(f) ? false : `${f} fehlt` }, () => compare(f, { scene: true, seconds: s }));
}

// seit 0.13.0: neue Szenen und Peripherie (Input Capture, USART an Pins, SPI1, I2C1, Matrixtastatur) mit echten ELFs
test('Vergleich mit/ohne Überspringen + Codeschloss (Keypad.h, Taste 5 gehalten): test-tastatur.elf', () => compare('test-tastatur.elf', { scene: 'keypad', seconds: 1.5, params: { k5: 1 } }));
test('Vergleich mit/ohne Überspringen + Codeschloss mit Prellen (Taste # gehalten): test-tastatur.elf', () => compare('test-tastatur.elf', { scene: 'keypad', seconds: 4.5, params: { bounce: 1, k14: 1 } }));
test('Vergleich mit/ohne Überspringen + Drehzahl (Input Capture TIM3, 1500 1/min): test-capture.elf', () => compare('test-capture.elf', { scene: 'rpm', seconds: 1.5, params: { rpm: 1500 } }));
test('Vergleich mit/ohne Überspringen + RFID (USART1 RX an PB7, Karte nach 300 ms): test-uart.elf', () => compare('test-uart.elf', { scene: 'rfid', seconds: 2.5, params: { cardDelayMs: 300, card: 0 } }));
test('Vergleich mit/ohne Überspringen + Meldeleuchten (SPI1 + 74HC595): test-spi.elf', () => compare('test-spi.elf', { scene: 'shiftreg', seconds: 3 }));
test('Vergleich mit/ohne Überspringen + I2C-Ampel (I2C1 + PCF8574, Taster gehalten): test-i2c.elf', () => compare('test-i2c.elf', { scene: 'pcf8574', seconds: 5, params: { btn: 1 } }));
// seit 0.28.0: serielle Ausgabe und Eingabe mit echter Dauer (Quelle: fixtures/konsole.cpp)
test('Vergleich mit/ohne Überspringen: Konsole (volle Puffer, Eingaben, Überlauf bei gesperrten Interrupts, Baudratenwechsel, Ausgabe ohne Pause)', () => compare('../../../vscode-extension/test/fixtures/konsole.elf',
  { seconds: 2.6, eingaben: [[0.31, '?A'], [0.4, 'z1234\n'], [0.5, 'sABCDEFGHIJ'], [0.6, 'w' + 'ABCDEFGHIJ'.repeat(10)], [0.95, 'b'], [1.2, 'd'], [2.4, '?B?C']] }));
// seit 0.15.0: Flaschen-Förderband mit Zähler (EXTI an PA10/PA4, TIM14-Blinken, TIM3-Capture an PA6, Port D/B portweise)
test('Vergleich mit/ohne Überspringen + Wetterstation (UART mit WLAN-Modul, MQTT, Wind 30 km/h, Starkregen): wetterstation_s5.elf', () => compare('stufen/wetterstation_s5.elf', { scene: 'weather', seconds: 3, params: { wind: 30, rain: 30 } }));
test('Vergleich mit/ohne Überspringen + Wetterstation (Stufe 4, +MQTTSUBRECV, kein Wind): wetterstation_s4.elf', () => compare('stufen/wetterstation_s4.elf', { scene: 'weather', seconds: 2.5, params: { wind: 0 } }));
test('Vergleich mit/ohne Überspringen + Förderband mit Zähler (START mit Prellen bei 0,3 s): foerderband-zaehler.elf', () => compare('foerderband-zaehler.elf', { scene: 'bottles', seconds: 3.5, params: { pressAt: 300 } }));
// seit 0.15.3: Markise mit Windwächter (EXTI CHANGE an PA10, EXTI an PA4, TIM14-Blinken, TIM3-Capture Kanal 2 an PC7)
test('Vergleich mit/ohne Überspringen + Markise (TASTER mit Prellen bei 0,3 s, Böe 60 km/h bei 1,5 s): markise.elf', () => compare('markise.elf', { scene: 'awning', seconds: 3, params: { pressAt: 300, gustAt: 1500 } }));
test('Vergleich mit/ohne Überspringen + Markise (Wind 30 km/h, ohne Prellen, Grenze 2): markise.elf', () => compare('markise.elf', { scene: 'awning', seconds: 2.5, params: { bounce: 0, wind: 30, dip: 2, pressAt: 200 } }));
// Kinosaal (seit 0.33.0): „Film ab“ bei 0,3 s, „Licht an“ bei 6,5 s; die PWM an PA5 dimmt in Schritten von 20 ms.
test('Vergleich mit/ohne Überspringen + Kinosaal: kinosaal.elf (echte ELF, analogWrite 12 Bit)', () => compare('kinosaal.elf', { scene: 'cinema', seconds: 8, params: { filmAt: 300, lightAt: 6500 } }));
test('Vergleich mit/ohne Überspringen + Förderband mit Zähler (360 1/min, Sollmenge 9, ohne Prellen): foerderband-zaehler.elf', () => compare('foerderband-zaehler.elf', { scene: 'bottles', seconds: 3.5, params: { bounce: 0, rpm: 360, dip: 9, pressAt: 200 } }));

// seit 0.30.0: EEPROM schreiben (CPU wartet), Neustart durch das Programm, Schlafmodus, Watchdog mit und ohne Nachladen, Interrupt ohne Pause
test('Vergleich mit/ohne Überspringen: EEPROM, Neustart, Schlafmodus und Watchdog (neustart.elf)', () => compare('../../../vscode-extension/test/fixtures/neustart.elf',
  { seconds: 2.6, eingaben: [[0.1, 'w'], [0.2, 's'], [0.3, 'z'], [0.5, 'g'], [0.6, 'f'], [1.2, 'e'], [1.9, 'd']] }));

// seit 0.31.0: Stop, Standby, Shutdown, Fenster-Watchdog, Uhr mit Alarm (die Bausteine stehen im Tiefschlaf) und gesperrte Interrupts
const FIX = '../../../vscode-extension/test/fixtures/';
test('Vergleich mit/ohne Überspringen: Fenster-Watchdog, Standby mit Watchdog, Shutdown (schlaf.elf)', () => compare(FIX + 'schlaf.elf', { seconds: 2.2, eingaben: [[0.1, 'W'], [1.3, 'F'], [1.5, 'i'], [1.7, 'w'], [1.9, 'h']] }));
test('Vergleich mit/ohne Überspringen: Uhr, Tiefschlaf mit PWM, Alarm (uhr.elf)', () => compare(FIX + 'uhr.elf', { seconds: 9, eingaben: [[0.1, 't'], [2.4, 'u'], [5.8, 'a'], [8.3, 'z'], [8.4, 'n'], [8.6, 'b']] }));
test('Vergleich mit/ohne Überspringen: Interrupts kurz und dauernd gesperrt (gesperrt.elf)', () => compare(FIX + 'gesperrt.elf', { seconds: 1.5, eingaben: [[0.1, 'd'], [0.4, 'e'], [0.6, 'i'], [0.7, 'j'], [1, 'a']] }));
test('Vergleich mit/ohne Überspringen: Warten in Interrupt-Funktionen, Watchdog startet neu (isr.elf)', () => compare(FIX + 'isr.elf', { seconds: 2.4, eingaben: [[0.1, 'E'], [0.4, 'H'], [0.6, 'I'], [0.8, 'L'], [1.6, 'T'], [2, 'A']] }));
test('Vergleich mit/ohne Überspringen: voller Stack, danach läuft die Zeit weiter (absturz.elf)', () => compare(FIX + 'absturz.elf', { seconds: 1, eingaben: [[0.2, '2']] }));
