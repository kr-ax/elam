// WLAN-Modul ESP32-C3 im Versuchsaufbau (seit 0.35.0): AT-Befehle, Prüfungen, Bibliothek ElamWlan als echte Firmware, simuliertes Netz und
// echtes Netz über netport.ts gegen Dienste, die der Test selbst auf 127.0.0.1 öffnet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as net from 'node:net';
import * as dgram from 'node:dgram';
import * as http from 'node:http';
import { EspAt, atArgs } from '../src/scenes/esp-at.ts';
import { SimNet } from '../src/scenes/esp-net.ts';
import { MqttBroker } from '../src/scenes/mqtt-broker.ts';
import * as P from '../src/scenes/mqtt-proto.ts';
import { nodeNet } from '../src/netport.ts';
import { Simulator } from '../src/simulator.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';
import { buildCircuit, checkAufbau, type AufbauConfig } from '../src/scenes/aufbau-model.ts';

const HZ = 48_000_000, FX = join(import.meta.dirname, 'fixtures');
const elf = (...p: string[]): Uint8Array => new Uint8Array(readFileSync(join(FX, ...p)));

/** Modul ohne Controller: Zeilen hineinschicken, Antworten lesen */
function modul() {
  let now = 0, level = true, start = -1, bits: Array<[number, boolean]> = [], out = '';
  const bit = HZ / 115200;
  const broker = new MqttBroker();
  const net = new SimNet(broker, { id: 'M', name: 'M', role: '', known: (_h, p) => p === 1883 });
  const e: EspAt = new EspAt({ clockHz: HZ, now: () => now, planned: () => {}, net, drive: (v) => { if (v !== level) { level = v; bits.push([now, v]); } } });
  broker.onDeliver = (_to, t, p, _q, _r, at) => e.later(at, () => e.mqttIn(t, p));
  e.reset(); e.edge(true, 0);
  const lies = (): void => {   // Flanken → Bytes
    const at = (c: number): boolean => { let l = true; for (const [t, v] of bits) if (t <= c) l = v; return l; };
    const bytes: number[] = [];
    for (let i = 0, ende = 0; i < bits.length; i++) if (!bits[i][1] && bits[i][0] >= ende) { start = bits[i][0]; let b = 0; for (let k = 0; k < 8; k++) if (at(start + (1.5 + k) * bit)) b |= 1 << k; bytes.push(b); ende = start + 9.4 * bit; }
    out = Buffer.from(bytes).toString('utf8'); bits = bits.length ? [[bits[0][0] - 1, true], ...[]] : [];
  };
  const bis = (c: number): void => { while (e.due <= c) { now = Math.max(now, e.due); e.tick(); } now = c; };
  const roh = (t: string, baud = 115200): void => { const bit = HZ / baud; for (const b of Buffer.from(t, 'utf8')) { let l = true; const f = (v: boolean, c: number): void => { if (v !== l) { l = v; bis(Math.round(c)); e.edge(v, now); } }; const s = now + bit; f(false, s); for (let k = 0; k < 8; k++) f(((b >> k) & 1) === 1, s + (k + 1) * bit); f(true, s + 9 * bit); bis(Math.round(s + 10 * bit)); } };
  return { e, broker, roh, at(t: string, s = 0.1): string { bits = []; roh(t + '\r\n'); bis(now + Math.round(s * HZ)); lies(); return out; } };
}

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

const cfg = (draehte: string[][], mehr: object[] = []): AufbauConfig => {
  const e = loadAufbauText('w.elam', 'w.elam', JSON.stringify({ titel: 'W', bauteile: [{ id: 'WLAN1', typ: 'wlan', x: 700, y: 100 }, ...mehr], draehte }));
  assert.deepEqual(e.errors, []); return e.config!;
};
const GUT = [['WLAN1:5V', 'Platine:5V'], ['WLAN1:GND', 'Platine:GND'], ['WLAN1:7', 'Platine:D0'], ['WLAN1:6', 'Platine:D1']];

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

function lauf(file: Uint8Array, c: AufbauConfig, netz: ReturnType<typeof nodeNet> | null = null) {
  const sim = new Simulator(HZ, netz); let now = Date.now(), con = '';
  sim.load(file); sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c, key: 'w' }); sim.setInputs({});
  const lies = (): void => { const k = sim.snapshot().console as { items: number[][]; last: number } | null; if (k) { con += Buffer.from(k.items.filter((i) => i[1] === 2).map((i) => i[2])).toString('latin1'); sim.markConsoleSent(k.last); } };
  const chip = () => (sim.snapshot().scene as unknown as { chips: Record<string, { on: boolean; wlan: { echt: boolean; kann: boolean; wifi: boolean; mqtt: boolean; url: string | null } }>; led: Record<string, number>; live: Array<{ text: string }> });
  return { sim, chip, con: () => Buffer.from(con, 'latin1').toString('utf8'),
    run(s: number): void { const z = sim.snapshot().simSeconds + s; while (sim.snapshot().simSeconds < z) { now += 10; sim.tick(now, 1000); lies(); } },
    async echt(bis: () => boolean, max = 40): Promise<void> { const t0 = Date.now(); while (!bis() && Date.now() - t0 < max * 1000) { sim.tick(Date.now(), 10); lies(); await new Promise((r) => setTimeout(r, 1)); } } };
}

test('Beispiel sketches/aufbau-wlan im simulierten Netz: B1 schaltet die LED über den Broker', () => {
  const e = loadAufbauText('a', 'a', readFileSync(join(import.meta.dirname, '..', '..', '..', 'sketches', 'aufbau-wlan', 'aufbau.elam'), 'utf8'));
  assert.deepEqual([e.errors, e.checks], [[], []]);
  const l = lauf(elf('aufbau', 'aufbau-wlan.elf'), e.config!); l.sim.start(); l.run(3);
  assert.match(l.con(), /WLAN: ok\s+Broker: ok\s+Abo: ok\s+Webserver: ok/);
  assert.deepEqual(l.chip().chips.WLAN1.wlan, { echt: false, kann: false, wifi: true, mqtt: true, url: null });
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

test('Bibliothek im echten Netz: Web, TCP, UDP, MQTT, eigener Webserver, Verbindungsabbruch', { timeout: 90_000 }, async () => {
  const web = http.createServer((q, a) => { let d = ''; q.on('data', (x) => { d += x; }); q.on('end', () => { a.statusCode = q.url === '/weg' ? 404 : 200; a.end(q.method === 'POST' ? 'bekommen ' + d + ' ' + q.headers['content-type'] : q.url === '/gross' ? 'x'.repeat(5000) : 'Wert 21,4 °C\r\nPfad ' + q.url); }); });
  await new Promise<void>((r) => web.listen(18080, '127.0.0.1', r));
  const tcp = net.createServer((s) => { s.on('error', () => {}); s.on('data', (d) => s.write('Echo:' + d)); }); await new Promise<void>((r) => tcp.listen(15000, '127.0.0.1', r));
  const udp = dgram.createSocket('udp4'); udp.on('message', (d, r) => udp.send('Pong:' + d, r.port, r.address)); await new Promise<void>((r) => udp.bind(15001, '127.0.0.1', r));
  const mq = await mqttServer(18883);
  const l = lauf(elf('wlan', 'netz.elf'), cfg(GUT), nodeNet());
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
    mq.close(); await l.echt(() => !l.chip().chips.WLAN1.wlan.mqtt); await l.echt(() => /pub FEHLER/.test(l.con())); assert.match(l.con(), /pub FEHLER/);
    // Zurück auf simuliert: Server zu, Adresse weg
    l.sim.sceneParam('n0', 0); assert.equal(l.chip().chips.WLAN1.wlan.url, null);
    await new Promise((r) => setTimeout(r, 50)); await assert.rejects(fetch('http://127.0.0.1:18081/an'));
  } finally { l.sim.setScene(null); web.close(); web.closeAllConnections(); tcp.close(); udp.close(); mq.close(); }
});

test('Bibliothek ElamWlan: in Vorlagen und Beispiel derselbe Code, nur die Kommentare sind übersetzt', () => {
  const S = join(import.meta.dirname, '..', '..', '..', 'sketches'), code = (d: string, f: string, roh = false): string => { const t = readFileSync(join(S, d, 'lib', 'ElamWlan', f), 'utf8'); return roh ? t : t.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ''); };
  for (const f of ['ElamWlan.h', 'ElamWlan.cpp']) { assert.equal(code('template-blinkly', f), code('vorlage-blinkly', f)); assert.equal(code('aufbau-wlan', f, true), code('vorlage-blinkly', f, true)); assert.doesNotMatch(code('template-blinkly', f, true), /[äöüß]/); }
});
