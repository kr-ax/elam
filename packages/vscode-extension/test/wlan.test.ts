// WLAN-Modul ESP32-C3 im Versuchsaufbau (seit 0.35.0): AT-Befehle, Prüfungen, Bibliothek PinWlan als echte Firmware, simuliertes Netz und
// echtes Netz über netport.ts gegen Dienste, die der Test selbst auf 127.0.0.1 öffnet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as net from 'node:net';
import * as dgram from 'node:dgram';
import * as http from 'node:http';
import { atArgs } from '../src/scenes/esp-at.ts';
import * as P from '../src/scenes/mqtt-proto.ts';
import { nodeNet } from '../src/netport.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';
import { buildCircuit, checkAufbau } from '../src/scenes/aufbau-model.ts';
import { cfg, elf, GUT, lauf, modul } from './wlan-hilfe.ts';

test('AT-Argumente: Escapes, ausgelassene Werte', () => {
  assert.deepEqual(atArgs('0,"a\\,b\\"c\\\\",1883,1'), [0, 'a,b"c\\', 1883, 1]);
  assert.deepEqual(atArgs('2,0,"http://x",,,1'), [2, 0, 'http://x', undefined, undefined, 1]);
  assert.equal(atArgs('x'), null);
});

test('Modul: TCP/IP-Befehle, Fehler ohne WLAN, simuliertes Netz ohne Webseiten, Zeile über 256 Zeichen, Neustart', () => {
  const m = modul();
  assert.match(m.at('ATE0'), /OK/);
  for (const x of ['AT+CIPSTART="TCP","a",80', 'AT+HTTPCLIENT=2,0,"http://a",,,1', 'AT+CIPSERVER=1,80', 'AT+CIPDOMAIN="a"', 'AT+PING="a"']) assert.equal(m.at(x), '\r\nERROR\r\n', x);
  assert.match(m.at('AT+CWJAP="Netz","pw"', 2), /WIFI CONNECTED\r\nWIFI GOT IP\r\n\r\nOK/);
  assert.match(m.at('AT+CIFSR'), /\+CIFSR:STAIP,"192\.168\.1\.50"/);
  assert.equal(m.at('AT+CIPSERVER=1,80'), '\r\nERROR\r\n', 'erst AT+CIPMUX=1');
  assert.equal(m.at('AT+CIPMUX=1'), '\r\nOK\r\n'); assert.equal(m.at('AT+CIPSERVER=1,80'), '\r\nOK\r\n');
  assert.equal(m.at('AT+CIPMUX=0'), '\r\nERROR\r\n', 'nicht bei offenem Server');
  assert.equal(m.at('AT+HTTPCLIENT=2,0,"http://a",,,1', 4), '\r\nERROR\r\n'); assert.equal(m.at('AT+CIPSTART=4,"TCP","a",80', 4), '\r\nERROR\r\n');
  assert.equal(m.at('AT+MQTTPUB=0,"t","' + 'x'.repeat(240) + '",0,0'), '\r\nERROR\r\n');
  assert.equal(m.at('AT'), '\r\nOK\r\n');
  assert.match(m.at('AT+RST', 0.5), /OK[\s\S]*ready/); assert.match(m.at('AT'), /^AT\r\n\r\nOK/, 'Echo nach dem Neustart wieder an');
});

test('MQTT-Paket CONNECT mit Benutzer und Passwort', () => {
  assert.deepEqual(P.connect('c', 60, true, undefined, 'u', 'p'), [16, 19, 0, 4, 77, 81, 84, 84, 4, 0xc2, 0, 60, 0, 1, 99, 0, 1, 117, 0, 1, 112]);
});

test('Prüfung: richtig verdrahtet, vertauscht, falscher Pin, 5 V an 3V3, ohne Versorgung, RFID-Leser an derselben Leitung', () => {
  const t = (d: string[][], m: object[] = []): string => checkAufbau(buildCircuit(cfg(d, m))).map((p) => `${p.level}: ${p.text}`).join('\n');
  assert.equal(t(GUT), '');
  assert.equal(t([['WLAN1:3V3', 'Platine:3V3'], ...GUT.slice(1)]), '', 'Versorgung über 3V3');
  assert.match(t([...GUT.slice(0, 2), ['WLAN1:7', 'Platine:D1'], ['WLAN1:6', 'Platine:D0']]), /vertauscht/);
  assert.match(t([...GUT.slice(0, 2), ['WLAN1:7', 'Platine:D4'], ['WLAN1:6', 'Platine:D3']]), /7 hängt an PB10[\s\S]*6 hängt an PB3/);
  assert.match(t([['WLAN1:3V3', 'Platine:5V'], ...GUT.slice(1)]), /fehler: .*zerstört/);
  assert.match(t(GUT.slice(2)), /GND[\s\S]*5V/);
  assert.match(t([...GUT, ['WLAN1:20', 'Platine:D5']]), /20 ohne Funktion/);
  assert.match(t([...GUT, ['RF1:D0', 'Platine:D0']], [{ id: 'RF1', typ: 'rfid', x: 990, y: 60 }]), /RF1 D0 und WLAN1 7 liegen an einer Leitung/);
});

test('Beispiel sketches/aufbau-wlan im simulierten Netz: B1 schaltet die LED über den Broker', () => {
  const e = loadAufbauText('a', 'a', readFileSync(join(import.meta.dirname, '..', '..', '..', 'sketches', 'aufbau-wlan', 'aufbau.machinula'), 'utf8'));
  assert.deepEqual([e.errors, e.checks], [[], []]);
  const l = lauf(elf('aufbau', 'aufbau-wlan.elf'), e.config!); l.sim.start(); l.run(3);
  assert.match(l.con(), /WLAN: ok\s+Broker: ok\s+Abo: ok\s+Webserver: ok/);
  assert.deepEqual(l.chip().chips.WLAN1.wlan, { echt: false, kann: false, wifi: true, mqtt: true, url: null, server: true });
  l.sim.sceneParam('n0', 1); l.run(0.1); assert.equal(l.chip().chips.WLAN1.wlan.echt, false, 'ohne Zugang zum Netz gibt es kein echtes Netz');
  const druck = (): void => { l.sim.sceneParam('B1', 1); l.run(0.15); l.sim.sceneParam('B1', 0); l.run(0.3); };
  assert.equal(l.chip().led.LED1, 0); druck(); l.run(0.1); assert.ok(l.chip().led.LED1 > 0.3); assert.match(l.con(), /licht = an/);
  druck(); l.run(0.1); assert.equal(l.chip().led.LED1, 0); assert.match(l.con(), /licht = aus/);
});

test('falsche Baudrate zählt als Rahmenfehler; ohne Versorgung schweigt das Modul', () => {
  const m = modul(); m.at('AT'); assert.equal(m.e.framing, 0); m.roh('AT\r\n', 9600); assert.ok(m.e.framing > 2);
  const o = lauf(elf('partinfo', 'wlan.elf'), cfg(GUT.slice(1))); o.sim.start(); o.run(1); assert.equal(o.chip().chips.WLAN1.on, false);
});

/** kleiner Broker über TCP: CONNACK, SUBACK, verteilt PUBLISH (QoS 0) */
function mqttServer(port: number): Promise<{ close(): void; got: string[]; send(t: string, m: string): void }> {
  const socks: net.Socket[] = [], got: string[] = [];
  const srv = net.createServer((s) => { socks.push(s); s.on('error', () => {}); let b = Buffer.alloc(0); s.on('data', (d) => { b = Buffer.concat([b, d]); while (b.length >= 2 && b.length >= 2 + b[1]) { const p = b.subarray(0, 2 + b[1]), t = p[0] >> 4; b = b.subarray(2 + p[1]);
    if (t === 1) s.write(Buffer.from(P.connack(false, 0))); if (t === 8) s.write(Buffer.from(P.suback((p[2] << 8) | p[3], [0]))); if (t === 3) got.push(p.subarray(4).toString('utf8')); if (t === 12) s.write(Buffer.from(P.pingresp())); } }); });
  return new Promise((r) => srv.listen(port, '127.0.0.1', () => r({ got, send: (t, m) => socks.forEach((s) => s.write(Buffer.from(P.publish(t, m, 0, false)))), close: () => { socks.forEach((s) => s.destroy()); srv.close(); } })));
}

// Projekte aus der Zeit von 0.35.0 haben noch die alte Bibliothek, sie müssen weiter laufen. netz-elamwlan.cpp ist das Programm aus 0.36.1,
// unverändert mit dem alten Namen ElamWlan, gebaut mit lib/PinWlan (ElamWlan.h leitet weiter, seit 0.37.0)
for (const [was, datei] of [['Bibliothek', 'netz.elf'], ['Bibliothek von 0.35.0', 'netz-0.35.0.elf'], ['Altes Programm mit ElamWlan', 'netz-elamwlan.elf']]) test(was + ' im echten Netz: Web, TCP, UDP, MQTT, eigener Webserver, Verbindungsabbruch', { timeout: 90_000 }, async () => {
  const web = http.createServer((q, a) => { let d = ''; q.on('data', (x) => { d += x; }); q.on('end', () => { a.statusCode = q.url === '/weg' ? 404 : 200; a.end(q.method === 'POST' ? 'bekommen ' + d + ' ' + q.headers['content-type'] : q.url === '/gross' ? 'x'.repeat(5000) : 'Wert 21,4 °C\r\nPfad ' + q.url); }); });
  await new Promise<void>((r) => web.listen(18080, '127.0.0.1', r));
  const tcp = net.createServer((s) => { s.on('error', () => {}); s.on('data', (d) => s.write('Echo:' + d)); }); await new Promise<void>((r) => tcp.listen(15000, '127.0.0.1', r));
  const udp = dgram.createSocket('udp4'); udp.on('message', (d, r) => udp.send('Pong:' + d, r.port, r.address)); await new Promise<void>((r) => udp.bind(15001, '127.0.0.1', r));
  const mq = await mqttServer(18883);
  const l = lauf(elf('wlan', datei), cfg(GUT), nodeNet());
  try {
    l.sim.sceneParam('n0', 1); assert.equal(l.chip().chips.WLAN1.wlan.echt, true);
    l.sim.start();
    await l.echt(() => /server (ok|FEHLER)/.test(l.con()));
    const c = l.con();
    assert.match(c, /get ok\r\nWert 21,4 °C\r\nPfad \/wert\?a=1,2\r\n/); assert.match(c, /get404 FEHLER/);
    assert.match(c, /post ok\r\nbekommen \{"t": 21\.5\} application\/json/); assert.match(c, /gross ok\r\n1500\r\n/);
    assert.match(c, /tcp: Echo:Hallo\nWelt/); assert.match(c, /udp: Pong:Ping/); assert.match(c, /zu FEHLER\r\nmqtt ok\r\nsub ok\r\nserver ok/);
    assert.match(l.chip().chips.WLAN1.wlan.url ?? '', /^http:\/\/[\d.]+:18081$/);
    await l.echt(() => mq.got.length > 0); assert.match(mq.got[0], /k\/temp21,"0" °C/);
    mq.send('k/licht', 'an, "x" °'); mq.send('k/licht', 'zwei');
    await l.echt(() => /k\/licht = zwei/.test(l.con())); assert.match(l.con(), /k\/licht = an, "x" °/);
    let seite = ''; void fetch('http://127.0.0.1:18081/an').then((r) => r.text()).then((t) => { seite = t; });
    await l.echt(() => seite !== ''); assert.equal(seite, '<h1>Pfad /an</h1>');
    // Eine Seite holt mehrere Dateien nacheinander (claude/BEFUND-ELAM-Webserver-0.35.0.md): Die alte Bibliothek trennte manchmal schon die nächste Verbindung
    if (datei !== 'netz-0.35.0.elf') {
      let fertig = false; const falsch: string[] = [];
      void (async () => { for (let i = 0; i < 30; i++) { const p = ['/', '/js', '/werte'][i % 3]; const t = await fetch('http://127.0.0.1:18081' + p, { headers: { Connection: 'close' } }).then((r) => r.text(), String); if (t !== `<h1>Pfad ${p}</h1>`) falsch.push(`${i} ${p}: ${t}`); } fertig = true; })();
      await l.echt(() => fertig); assert.ok(fertig); assert.deepEqual(falsch, []);
    }
    mq.close(); await l.echt(() => !l.chip().chips.WLAN1.wlan.mqtt); await l.echt(() => /pub FEHLER/.test(l.con())); assert.match(l.con(), /pub FEHLER/);
    // Zurück auf simuliert: Server zu, Adresse weg
    l.sim.sceneParam('n0', 0); assert.equal(l.chip().chips.WLAN1.wlan.url, null);
    await new Promise((r) => setTimeout(r, 50)); await assert.rejects(fetch('http://127.0.0.1:18081/an'));
  } finally { l.sim.setScene(null); web.close(); web.closeAllConnections(); tcp.close(); udp.close(); mq.close(); }
});

test('Bibliothek PinWlan: in allen Vorlagen und im Beispiel derselbe Code, nur die Kommentare sind übersetzt', () => {
  const S = join(import.meta.dirname, '..', '..', '..', 'sketches'), code = (d: string, f: string, roh = false): string => { const t = readFileSync(join(S, d, 'lib', 'PinWlan', f), 'utf8'); return roh ? t : t.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''); };
  for (const f of ['PinWlan.h', 'PinWlan.cpp', 'ElamWlan.h']) { assert.equal(code('template-blinkly', f), code('vorlage-blinkly', f)); assert.doesNotMatch(code('template-blinkly', f, true), /[äöüß]/); }
  // Jede deutsche Kopie ist Zeichen für Zeichen gleich, auch die in Vorlagen, die später dazukommen
  const kopien = readdirSync(S).filter((d) => !d.startsWith('template-') && existsSync(join(S, d, 'lib', 'PinWlan'))); assert.ok(kopien.length >= 4, kopien.join());
  for (const d of kopien) for (const f of ['PinWlan.h', 'PinWlan.cpp', 'ElamWlan.h', 'LIESMICH.md', 'library.properties']) assert.equal(code(d, f, true), code('vorlage-blinkly', f, true), d + '/' + f);
  for (const d of ['template-webpage-buttons', 'template-webpage-room']) for (const f of ['PinWlan.h', 'PinWlan.cpp', 'ElamWlan.h', 'README.md', 'library.properties']) assert.equal(code(d, f, true), code('template-blinkly', f, true), d + '/' + f);
});
