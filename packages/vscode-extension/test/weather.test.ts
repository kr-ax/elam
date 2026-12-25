// Szenario „Wetterstation mit MQTT (UART + WLAN-Modul)“ (seit 0.16.0): Szene ohne CPU (UART von Hand) und mit den
// echten Stufen-ELFs (sketches/main_wetterstation.cpp, von Claude gebaut mit STM32duino-Kern 3.x, Framework 4.30100.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Simulator } from '../src/simulator.ts';
import { WeatherScene, WEATHER, atArgs, type WeatherView } from '../src/scenes/weather.ts';
import { MQTT_TYPES, publish, remLen, topicMatch } from '../src/scenes/mqtt-proto.ts';
import { MqttBroker } from '../src/scenes/mqtt-broker.ts';

const CLK = 48e6;

test('MQTT-Pakete: Remaining Length, PUBLISH-Flags, Topic-Filter', () => {
  assert.deepEqual(remLen(127), [127]);
  assert.deepEqual(remLen(128), [0x80, 0x01]);
  assert.deepEqual(remLen(321), [0xc1, 0x02]);   // Beispiel aus MQTT 3.1.1, 2.2.3
  const p = publish('wetter/status', 'online', 1, true, 1);
  assert.equal(p[0], 0x33);
  assert.equal(MQTT_TYPES[p[0] >> 4], 'PUBLISH');
  assert.equal(p[1], p.length - 2);
  assert.ok(topicMatch('wetter/#', 'wetter/wind') && topicMatch('wetter/+', 'wetter/wind') && !topicMatch('wetter/+', 'haus/wind'));
});

test('AT-Parameter: Texte mit Komma und \\", Zahlen, Fehler', () => {
  assert.deepEqual(atArgs('0,"a,b","x\\"y",1,0'), [0, 'a,b', 'x"y', 1, 0]);
  assert.equal(atArgs('0,"offen'), null);
  assert.equal(atArgs('0,abc'), null);
});

/** Szene ohne CPU: Bytes an PB6 als Flanken einspeisen, PB7 dekodieren */
function bench() {
  let now = 0;
  const lv: Record<string, boolean | null> = {};
  const sc = new WeatherScene({ clockHz: CLK });
  sc.attach({ now: () => now, drive: (pin, v) => { lv[pin] = v; } });
  sc.reset();
  sc.outputEdge('PB6', true, 0);
  const bit = CLK / WEATHER.baud;
  const rx: number[] = [];
  let line = true, start: number | null = null;
  const sampleRx = () => {   // PB7 so oft abtasten, wie die Szene Ereignisse meldet
    const v = lv.PB7 !== false;
    if (start === null && line && !v) start = now;
    line = v;
  };
  const advance = (cycles: number) => {
    const end = now + cycles;
    while (true) {
      const next = Math.min(end, sc.due, start !== null ? start + 9.5 * bit : Infinity);
      now = Math.max(now, Math.ceil(next));
      if (now >= sc.due) sc.tick();
      sampleRx();
      if (start !== null && now >= start + 9.5 * bit) {
        // Datenbits aus dem Protokoll der Szene sind schon vorbei – Byte aus der Szene selbst lesen wir über view().at
        start = null;
      }
      if (now >= end) break;
    }
  };
  const write = (text: string, baud: number = WEATHER.baud) => {
    const b = CLK / baud;
    for (const ch of text) {
      const c = ch.charCodeAt(0);
      let lvl = true;
      const ed: Array<[number, boolean]> = [[now + b, false]];
      for (let j = 0; j < 8; j++) ed.push([now + (j + 2) * b, ((c >> j) & 1) === 1]);
      ed.push([now + 10 * b, true]);
      for (const [t, v] of ed) { if (v !== lvl) { sc.outputEdge('PB6', v, Math.round(t)); lvl = v; } }
      advance(Math.round(11 * b));
    }
  };
  const view = () => sc.view() as WeatherView;
  return { sc, write, advance, view, lv, rx, now: () => now };
}

test('Szene ohne CPU: AT → OK, Echo, CR LF nötig, falsche Baudrate gibt Rahmenfehler', () => {
  const b = bench();
  b.write('AT\r\n'); b.advance(0.01 * CLK);
  assert.deepEqual(b.view().at.map((a) => a.dir + ':' + a.text), ['tx:AT', 'rx:OK']);
  b.write('AT\n'); b.advance(0.6 * CLK);
  assert.equal(b.view().waiting, 'AT\\n', 'ohne CR wartet das Modul weiter');
  b.write('\r\n'); b.advance(0.01 * CLK);   // neue Zeile: „AT\n“ + „\r\n“ ergibt eine unbekannte Zeile → ERROR
  assert.equal(b.view().at.at(-1)!.text, 'ERROR');
  b.write('AT\r\n', 9600); b.advance(0.01 * CLK);
  assert.ok(b.view().framing > 0, 'Rahmenfehler bei 9600 Baud');
});

test('Szene ohne CPU: TMP36, Lichtsensor, Anemometer und Regenwippe', () => {
  const b = bench();
  b.sc.param('temp', 25, 0);
  assert.ok(Math.abs(b.sc.analogVoltage('PA0')! - 0.75) < 1e-9);
  b.sc.param('light', 50, 0);
  assert.ok(Math.abs(b.sc.analogVoltage('PA1')! - 1.65) < 1e-9);
  b.sc.param('wind', 24, b.now());           // 10 Umdrehungen/s
  b.sc.param('rain', 30, b.now());           // alle 2 s ein Kippen
  let falls = 0, last = b.lv.PC7;
  for (let i = 0; i < 4000; i++) { b.advance(0.001 * CLK); if (last !== false && b.lv.PC7 === false) falls++; last = b.lv.PC7; }
  assert.ok(falls >= 39 && falls <= 41, 'Anemometer: ' + falls + ' Impulse in 4 s');
  assert.equal(b.view().rainTips, 2);
});

/** Modul ohne CPU: `at` schickt eine Zeile (UTF-8) und liefert die Antwortzeilen aus dem AT-Protokoll */
function modul() {
  const b = bench();
  const at = (zeile: string, warte = 0.3): string[] => {
    const seq = b.view().at.at(-1)?.seq ?? 0;
    b.write(Buffer.from(zeile + '\r\n', 'utf8').toString('latin1')); b.advance(warte * CLK);
    return b.view().at.filter((x) => x.seq > seq && x.dir === 'rx').map((x) => x.text);
  };
  const verbinden = (): void => {
    at('AT+CWMODE=1'); assert.deepEqual(at('AT+CWJAP="Schule","geheim"', 4).slice(-2), ['WIFI GOT IP', 'OK']);
    assert.deepEqual(at('AT+MQTTUSERCFG=0,1,"station","NULL","",0,0,""'), ['OK']);
    assert.equal(at(`AT+MQTTCONN=0,"${WEATHER.broker.ip}",${WEATHER.broker.port},0`).at(-1), 'OK');
  };
  return { ...b, at, verbinden };
}

test('Umlaute und „°C“: Nutzlast und Topic gehen als UTF-8 unverändert durch – Paket, Anzeige, Empfang (seit 0.27.0, vorher „Â°C“)', () => {
  const m = modul(); m.verbinden();
  assert.deepEqual(m.at('AT+MQTTSUB=0,"büro/#",1'), ['OK']);
  assert.deepEqual(m.at('AT+MQTTPUB=0,"wetter/temperatur","21.5 °C",0,0'), ['OK']);
  assert.equal(m.view().display.vals.temperatur, '21.5 °C');
  const p = m.view().mqtt.packets.filter((x) => x.bytes[0] >> 4 === 3 && x.to === 'broker').at(-1)!;
  assert.deepEqual(p.bytes, publish('wetter/temperatur', '21.5 °C', 0, false));
  assert.equal(Buffer.from(p.bytes.slice(-8)).toString('hex'), '32312e3520c2b043', '„21.5 °C“ mit c2 b0 für das Gradzeichen');
  // zurück zur Station: Längenangabe in Bytes, Text wieder lesbar
  const rx = m.at('AT+MQTTPUB=0,"büro/tür","größer 5 €",0,0');
  assert.ok(rx.includes('+MQTTSUBRECV:0,"büro/tür",14,größer 5 €'), rx.join(' | '));
});

test('AT-Befehle: Abfragen, Fehlerfälle, doppeltes Abonnement, Abmelden, Neustart und Strom weg', () => {
  const m = modul();
  assert.deepEqual(m.at('ATE0'), ['OK']); assert.deepEqual(m.at('ATE1'), ['OK']);
  assert.match(m.at('AT+GMR')[0], /^AT version/);
  assert.deepEqual(m.at('AT+CWMODE?'), ['+CWMODE:1', 'OK']); assert.deepEqual(m.at('AT+CWMODE=4'), ['ERROR']); assert.deepEqual(m.at('AT+CWMODE=2'), ['OK']);
  assert.deepEqual(m.at('AT+CWJAP="Schule","pw"'), ['ERROR'], 'nur als Access Point');
  assert.deepEqual(m.at('AT+CWMODE=3'), ['OK']); assert.deepEqual(m.at('AT+CWJAP?'), ['No AP', 'OK']);
  assert.deepEqual(m.at('AT+MQTTCONN?'), ['+MQTTCONN:0,0,0,"","","",0', 'OK']);
  for (const x of ['AT+MQTTPUB=0,"a","b",0,0', 'AT+MQTTSUB=0,"a",0', 'AT+MQTTUNSUB=0,"a"', 'AT+MQTTCONNCFG=0,30,0,"","",0,0', 'AT+UNBEKANNT', 'AT+MQTTCONN=0,"192.168.1.10",1883,0', 'at', 'AT ', 'AT+CWJAP="Schule"', 'AT+MQTTPUB=0,"offen,0,0'])
    assert.deepEqual(m.at(x), ['ERROR'], x);
  assert.deepEqual(m.at('AT+CWJAP="Schule","pw"', 4), ['WIFI CONNECTED', 'WIFI GOT IP', 'OK']);
  assert.deepEqual(m.at('AT+CWJAP?'), ['+CWJAP:"Schule"', 'OK']);
  assert.deepEqual(m.at('AT+MQTTUSERCFG=0,1,"station","","",0,0,""'), ['OK']); assert.match(m.at('AT+MQTTCONN?')[0], /^\+MQTTCONN:0,1,/);
  assert.deepEqual(m.at('AT+MQTTCONNCFG=0,7201,0,"","",0,0'), ['ERROR']); assert.deepEqual(m.at('AT+MQTTCONNCFG=0,30,0,"wetter/status","offline",1,1'), ['OK']);
  assert.match(m.at('AT+MQTTCONN?')[0], /^\+MQTTCONN:0,2,/);
  assert.deepEqual(m.at('AT+MQTTCONN=0,"192.168.1.99",1883,0', 4), ['ERROR'], 'dort läuft kein Broker');
  assert.deepEqual(m.at('AT+MQTTCONN=0,"192.168.1.10",1883,0'), ['+MQTTCONNECTED:0,1,"192.168.1.10","1883","",0', 'OK']);
  assert.match(m.at('AT+MQTTCONN?')[0], /^\+MQTTCONN:0,4,/);
  // Abonnements: Abfrage nennt die QoS, die beim Abonnieren stand (bis 0.26.0 immer 1)
  assert.deepEqual(m.at('AT+MQTTSUB=0,"a/b",2'), ['OK']); assert.deepEqual(m.at('AT+MQTTSUB=0,"c",0'), ['OK']); assert.deepEqual(m.at('AT+MQTTSUB=0,"c",0'), ['OK'], 'abonniert einfach noch einmal');
  assert.deepEqual(m.at('AT+MQTTSUB?'), ['+MQTTSUB:0,6,"a/b",2', '+MQTTSUB:0,6,"c",0', 'OK']); assert.match(m.at('AT+MQTTCONN?')[0], /^\+MQTTCONN:0,6,/);
  assert.deepEqual(m.at('AT+MQTTUNSUB=0,"c"'), ['OK']); assert.deepEqual(m.at('AT+MQTTUNSUB=0,"c"'), ['NO UNSUBSCRIBE', 'OK']);
  const alle = m.view().mqtt.packets.map((p) => MQTT_TYPES[p.bytes[0] >> 4]); assert.ok(alle.includes('UNSUBSCRIBE') && alle.includes('UNSUBACK'));
  // WLAN getrennt: Verbindung zum Broker weg
  assert.deepEqual(m.at('AT+CWQAP'), ['+MQTTDISCONNECTED:0', 'WIFI DISCONNECT', 'OK']); assert.deepEqual(m.at('AT+MQTTPUB=0,"a","b",0,0'), ['ERROR']);
  // sauber abmelden: DISCONNECT, kein Last Will
  const n = modul(); n.verbinden(); assert.deepEqual(n.at('AT+MQTTCLEAN=0'), ['OK']);
  assert.equal(MQTT_TYPES[n.view().mqtt.packets.at(-1)!.bytes[0] >> 4], 'DISCONNECT'); assert.deepEqual(n.at('AT+MQTTCONN?'), ['+MQTTCONN:0,0,0,"","","",0', 'OK']);
  // Neustart: OK, dann ready; alles vergessen, Echo wieder an
  assert.deepEqual(n.at('AT+RST', 1), ['OK', 'ready']); assert.deepEqual(n.at('AT+CWJAP?'), ['No AP', 'OK']); assert.equal(n.view().echo, true);
  // Strom weg: keine Antwort; wieder an: ready
  assert.equal(n.sc.command('moduleOff'), true); assert.deepEqual(n.at('AT'), []); assert.equal(n.view().power, false);
  const seq = n.view().at.at(-1)!.seq; assert.equal(n.sc.command('moduleOn'), true); n.advance(0.5 * CLK);
  assert.deepEqual(n.view().at.filter((x) => x.seq > seq).map((x) => x.text), ['ready']); assert.deepEqual(n.at('AT'), ['OK']);
});

test('MQTT-Protokoll wächst nicht ohne Ende: 5000 Nachrichten, die letzten 300 Pakete bleiben sichtbar', () => {
  const b = new MqttBroker(); let t = b.connect(0, 'x', 'X', 'x', 60);
  for (let i = 0; i < 5000; i++) t = b.publish(t, 'x', 'a', String(i), 1, false);
  assert.ok(b.packets.length <= 1501, String(b.packets.length));
  const v = b.view(t).packets; assert.equal(v.length, 300); assert.deepEqual(v.at(-1)!.bytes[0] >> 4, 4);
  for (let i = 1; i < v.length; i++) assert.equal(v[i].seq, v[i - 1].seq + 1);
});

// ------------------------------------------------------------------ mit echten ELFs
const elf = (n: string) => fileURLToPath(new URL(`../../core/test/fixtures/stufen/${n}.elf`, import.meta.url));
function rig(file: string) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(file)));
  // Zeitlich fest (seit 0.17.4): Tempo 1 und je Aufruf genau 50 ms Simulationszeit ohne Rechenzeitgrenze. Vorher
  // lief der Test mit Tempo ∞ und 20 ms Rechenzeit je Aufruf – wie weit die Simulation über das Ziel hinauslief, hing
  // von der Rechnerauslastung ab (bis > 0,5 s). Dann kam z. B. der Sturm erst nach 3,5 s statt 3 s und fiel aus dem
  // Mittelungsfenster der Stufe 5 – der Test war zufällig rot.
  sim.setScene('weather'); sim.setSpeed(1); sim.start();
  let now = 0, con = '';
  const run = (s: number) => {
    while (sim.snapshot().cycles < s * CLK) {
      now += 50; sim.tick(now, 1e9);
      const x = sim.snapshot();
      assert.equal(x.state, 'running', x.message);
      if (x.console) { for (const it of x.console.items) if (it[1] === 2) con += String.fromCharCode(it[2]); sim.markConsoleSent(x.console.last); }
    }
  };
  const v = () => sim.snapshot().scene as WeatherView;
  const pk = () => v().mqtt.packets.map((p) => ({ ...p, type: MQTT_TYPES[p.bytes[0] >> 4], qos: (p.bytes[0] >> 1) & 3, retain: p.bytes[0] & 1 }));
  return { sim, run, v, pk, con: () => con };
}

test('Stufe 1: Temperatur ohne Retain mit QoS 0, Anzeige zeigt sie', () => {
  const r = rig(elf('wetterstation_s1'));
  r.run(4);
  const pubs = r.pk().filter((p) => p.from === 'wetterstation' && p.type === 'PUBLISH');
  assert.ok(pubs.length >= 1);
  assert.ok(pubs.every((p) => p.qos === 0 && p.retain === 0));
  assert.equal(r.v().display.vals.temperatur, '12.0');
  assert.equal(r.v().mqtt.retained.filter((x) => x.from === 'wetterstation').length, 0);
});

test('Stufe 2: vier Topics mit Retain (QoS 0), ein neuer Abonnent bekäme sie sofort', () => {
  const r = rig(elf('wetterstation_s2'));
  r.run(4);
  const ret = r.v().mqtt.retained.filter((x) => x.from === 'wetterstation').map((x) => x.topic).sort();
  assert.deepEqual(ret, ['wetter/helligkeit', 'wetter/regen', 'wetter/temperatur', 'wetter/wind']);
  assert.ok(r.pk().filter((x) => x.from === 'wetterstation' && x.type === 'PUBLISH').every((x) => x.qos === 0 && x.retain === 1));
  assert.equal(r.v().app.vals.helligkeit, '60');
});

test('Stufe 3: QoS 1 – jedes PUBLISH der Station bekommt ein PUBACK, Status online gespeichert', () => {
  const r = rig(elf('wetterstation_s3'));
  r.run(4);
  const p = r.pk();
  const pubs = p.filter((x) => x.from === 'wetterstation' && x.type === 'PUBLISH');
  assert.equal(pubs.length, 5, 'status + 4 Messwerte');
  assert.ok(pubs.every((x) => x.qos === 1 && x.retain === 1));
  assert.equal(p.filter((x) => x.to === 'wetterstation' && x.type === 'PUBACK').length, 5);
  assert.ok(r.v().mqtt.retained.some((x) => x.topic === 'wetter/status' && x.payload === 'online' && x.qos === 1));
});

test('Stufe 4: Messintervall aus wetter/intervall (Retain beim Abonnieren, dann von der App)', () => {
  const r = rig(elf('wetterstation_s4'));
  r.run(3);
  assert.match(r.con(), /Neues Messintervall: 10 s/);
  r.sim.sceneParam('ival', 30);
  r.run(4);
  assert.match(r.con(), /Neues Messintervall: 30 s/);
  assert.equal(r.v().interval, 30);
});

test('Stufe 5: Sturmwarnung mit QoS 2, Last Will nach 1,5 × Keepalive ohne Paket', () => {
  const r = rig(elf('wetterstation_s5'));
  r.run(3);
  r.sim.sceneParam('wind', 70);
  r.run(13);
  const p = r.pk();
  const warn = p.find((x) => x.from === 'wetterstation' && x.type === 'PUBLISH' && x.qos === 2);
  assert.ok(warn, 'PUBLISH wetter/warnung mit QoS 2');
  for (const t of ['PUBREC', 'PUBREL', 'PUBCOMP']) assert.ok(p.some((x) => x.type === t && x.t > warn!.t && (x.from === 'wetterstation' || x.to === 'wetterstation')), t);
  assert.equal(r.v().app.warnung, 'Sturm');
  const last = r.v().mqtt.clients.find((c) => c.id === 'wetterstation')!.lastSeen;
  r.sim.sceneCmd('moduleOff');
  r.run(last + 29);
  assert.equal(r.v().display.online, true, 'vor Ablauf noch online');
  r.run(last + 31);
  assert.equal(r.v().display.online, false, 'Last Will angekommen');
  const will = r.pk().find((x) => x.note && x.type === 'PUBLISH');
  assert.ok(will && Math.abs(will.t - (last + 30)) < 0.05, 'Will um ' + will?.t + ', erwartet ' + (last + 30));
  assert.ok(r.v().mqtt.retained.some((x) => x.topic === 'wetter/status' && x.payload === 'offline'));
});
