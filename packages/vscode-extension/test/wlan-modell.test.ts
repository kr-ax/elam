// WLAN-Modul (seit 0.35.1): AT-Modell und Netz ohne Controller. Das Netz spielt der Test, siehe wlan-hilfe.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as net from 'node:net';
import type { NetworkInterfaceInfo } from 'node:os';
import { MqttBroker } from '../src/scenes/mqtt-broker.ts';
import * as P from '../src/scenes/mqtt-proto.ts';
import { lanIp, nodeNet } from '../src/netport.ts';
import { broker, modul, Netz, paket } from './wlan-hilfe.ts';

type M = ReturnType<typeof modul>;
/** Echo aus, WLAN an, mehrere Verbindungen */
const an = (m: M): void => { assert.match(m.at('ATE0'), /OK/); assert.match(m.at('AT+CWJAP="n","p"', 2), /OK/); assert.equal(m.at('AT+CIPMUX=1'), '\r\nOK\r\n'); };
const mqtt = (m: M, neu = 1, s = 0.1): string => { assert.equal(m.at('AT+MQTTUSERCFG=0,1,"c","","",0,0,""'), '\r\nOK\r\n'); return m.at(`AT+MQTTCONN=0,"broker",1883,${neu}`, s); };
const OK = '\r\nOK\r\n', ERR = '\r\nERROR\r\n';

test('Server: niedrigste freie Nummer, höchstens so viele wie AT+CIPSERVERMAXCONN, weitere warten, bis eine frei wird', () => {
  const n = new Netz(), m = modul(n); an(m);
  assert.equal(m.at('AT+CIPSERVERMAXCONN?'), '+CIPSERVERMAXCONN:5\r\n' + OK); assert.equal(m.at('AT+CIPSERVERMAXCONN=6'), ERR);
  assert.equal(m.at('AT+CIPSERVERMAXCONN=2'), OK); assert.equal(m.at('AT+CIPSERVER=1,80'), OK); assert.equal(m.at('AT+CIPSERVERMAXCONN=3'), ERR, 'nur vor AT+CIPSERVER');
  const b = [0, 1, 2].map(() => n.browser()); assert.equal(m.warte(0.1), '0,CONNECT\r\n1,CONNECT\r\n');
  assert.equal(m.at('AT+CIPCLOSE=0'), '0,CLOSED\r\n' + OK + '0,CONNECT\r\n', 'der dritte war in der Schlange'); assert.ok(b[0].zu && !b[2].zu);
  b[1].ev.close(); assert.equal(m.warte(0.1), '1,CLOSED\r\n'); n.browser(); assert.equal(m.warte(0.1), '1,CONNECT\r\n');
});

test('Server: AT+CIPSTO trennt Verbindungen, auf denen nichts ist; Vorgabe 180 s', () => {
  const n = new Netz(), m = modul(n); an(m); assert.equal(m.at('AT+CIPSTO=2'), ERR, 'erst mit Server');
  m.at('AT+CIPSERVER=1,80'); assert.equal(m.at('AT+CIPSTO?'), '+CIPSTO:180\r\n' + OK);
  const a = n.browser(); m.warte(0.1); m.warte(170); assert.equal(a.zu, false); assert.equal(m.warte(11), '0,CLOSED\r\n'); assert.equal(a.zu, true);
  assert.equal(m.at('AT+CIPSTO=2'), OK); const b = n.browser(); m.warte(1.5); b.ev.data(Buffer.from('x')); assert.doesNotMatch(m.warte(1.5), /CLOSED/, 'Daten verlängern'); assert.match(m.warte(1), /0,CLOSED/);
});

test('Passiver Empfang: Meldung einmal, Abholen in Stücken, CLOSED erst nach dem letzten Zeichen, volles Fenster bremst', () => {
  const n = new Netz(), m = modul(n); an(m);
  assert.equal(m.at('AT+CIPRECVDATA=4,10'), ERR); assert.equal(m.at('AT+CIPRECVTYPE=5,1'), OK); assert.match(m.at('AT+CIPRECVTYPE?'), /\+CIPRECVTYPE:0,1\r\n[\s\S]*\+CIPRECVTYPE:4,1\r\n/);
  assert.match(m.at('AT+CIPSTART=4,"TCP","x",80'), /4,CONNECT/); const v = n.offen[0];
  v.ev.data(Buffer.from('Hallo ')); assert.equal(m.warte(0.1), '\r\n+IPD,4,6\r\n'); v.ev.data(Buffer.from('Welt')); assert.equal(m.warte(0.1), '', 'keine zweite Meldung');
  assert.match(m.at('AT+CIPRECVLEN?'), /\+CIPRECVLEN:,,,,10/);
  assert.equal(m.at('AT+CIPRECVDATA=4,8'), '+CIPRECVDATA:8,Hallo We' + OK + '\r\n+IPD,4,2\r\n'); v.ev.close(); assert.equal(m.warte(0.1), '');
  assert.equal(m.at('AT+CIPRECVDATA=4,100'), '+CIPRECVDATA:2,lt' + OK + '4,CLOSED\r\n'); assert.equal(m.at('AT+CIPSEND=4,1'), ERR);
  m.at('AT+CIPSTART=4,"TCP","x",80'); const w = n.offen[1]; w.ev.data(new Uint8Array(20_000).fill(65)); m.warte(0.2); assert.equal(w.halt, true);
  let l = 0; for (let i = 0; i < 40 && l < 20_000; i++) l += Number(/\+CIPRECVDATA:(\d+),/.exec(m.at('AT+CIPRECVDATA=4,1000', 0.2))?.[1] ?? 0); assert.equal(l, 20_000); assert.equal(w.halt, false);
});

test('MQTT: gespeicherte Nachrichten kommen nach dem OK, ein zweites Abonnement liefert sie noch einmal, lange Texte kommen in Teilen', () => {
  const n = new Netz(), b = broker(n, [['a', '1'], ['b', 'ä']]), m = modul(n); an(m); assert.equal(mqtt(m), '+MQTTCONNECTED:0,1,"broker","1883","",1\r\n' + OK);
  const alles = OK + '+MQTTSUBRECV:0,"a",1,1\r\n+MQTTSUBRECV:0,"b",2,ä\r\n';
  assert.equal(m.at('AT+MQTTSUB=0,"#",0'), alles); assert.equal(m.at('AT+MQTTSUB=0,"#",0'), alles);
  b.send('t', 'x'.repeat(2500)); const l = [...m.warte(1).matchAll(/\+MQTTSUBRECV:0,"t",(\d+),(x+)\r\n/g)]; assert.deepEqual(l.map((x) => [Number(x[1]), x[2].length]), [[1018, 1018], [1024, 1024], [458, 458]]);
  assert.equal(m.at('AT+MQTTUNSUB=0,"#"'), OK); assert.equal(m.at('AT+MQTTUNSUB=0,"#"'), 'NO UNSUBSCRIBE\r\n' + OK);
  for (const x of ['AT+MQTTPUB=0,"' + 'x'.repeat(129) + '","",0,0', 'AT+MQTTSUB=0,"' + 'x'.repeat(129) + '",0', 'AT+MQTTPUB=0,"","",0,0']) assert.equal(m.at(x), ERR); assert.equal(m.at('AT+MQTTPUB=0,"' + 'x'.repeat(128) + '","",0,0'), OK);
});

test('MQTT: Broker weg – mit reconnect = 1 nach 10 s neu verbunden und wieder abonniert, mit 0 nicht', () => {
  for (const neu of [1, 0]) {
    const n = new Netz(), b = broker(n), m = modul(n); an(m); mqtt(m, neu); m.at('AT+MQTTSUB=0,"k/a",0'); m.at('AT+MQTTSUB=0,"k/b",1');
    b.weg(); assert.equal(m.warte(0.1), '+MQTTDISCONNECTED:0\r\n'); assert.equal(m.at('AT+MQTTPUB=0,"k","1",0,0'), ERR); assert.match(m.at('AT+MQTTCONN?'), neu ? /\+MQTTCONN:0,3,1,"broker","1883","",1/ : /\+MQTTCONN:0,1,1,"",/);
    b.got.length = 0; m.warte(9.5); assert.equal(n.offen.length, 1); const t = m.warte(1);
    assert.equal(n.offen.length, neu ? 2 : 1); assert.equal(t, neu ? '+MQTTCONNECTED:0,1,"broker","1883","",1\r\n' : ''); assert.deepEqual(b.got.map((x) => x.typ), neu ? ['CONNECT', 'SUBSCRIBE', 'SUBSCRIBE'] : []);
    if (neu) { b.send('k/a', 'wieder da'); assert.equal(m.warte(0.1), '+MQTTSUBRECV:0,"k/a",9,wieder da\r\n'); b.weg(); m.warte(0.1); assert.equal(m.at('AT+MQTTCLEAN=0'), OK); m.warte(30); assert.equal(n.offen.length, 2, 'AT+MQTTCLEAN beendet die Versuche'); }
  }
});

test('MQTT: Eine Gegenstelle, die schweigt oder kein MQTT spricht, hält das Modul nicht auf (bis 0.35.0 hing es bis zum Reset)', () => {
  const n = new Netz(), m = modul(n); an(m);
  assert.equal(mqtt(m, 1, 4.5), ''); assert.equal(m.warte(1), ERR); assert.equal(m.at('AT'), OK); assert.equal(n.offen[0].zu, true);
  m.at('AT+MQTTCLEAN=0'); n.daten = (v) => v.ev.data(Buffer.from('SSH-2.0-OpenSSH_9.6\r\n')); assert.equal(mqtt(m), ERR);
  // verbunden, dann stumm: QoS 1 endet nach 4,5 s, das Lebenszeichen ohne Antwort beendet die Verbindung
  m.at('AT+MQTTCLEAN=0'); n.daten = (v, b) => { if (b[0] === 0x10) v.ev.data(Uint8Array.from(P.connack(false, 0))); }; assert.match(mqtt(m), /OK/);
  assert.equal(m.at('AT+MQTTPUB=0,"a","1",1,0', 4), ''); assert.equal(m.warte(1), ERR); assert.equal(m.at('AT+MQTTPUB=0,"a","1",0,0'), OK); assert.equal(m.warte(125), ''); assert.equal(m.warte(120), '+MQTTDISCONNECTED:0\r\n');
});

test('MQTT: Eine Flut von Nachrichten bremst die Gegenstelle, statt den Speicher zu füllen; Nachrichten über 64 KB werden übersprungen', () => {
  const n = new Netz(), b = broker(n), m = modul(n); an(m); mqtt(m); m.at('AT+MQTTSUB=0,"#",0'); const v = n.offen[0], eins = Buffer.from(paket('fremd/geraet', Buffer.alloc(120, 120)));
  let gesendet = 0; const e = m.e as unknown as { outEdges: unknown[]; outAt: number }; let max = 0;
  for (let i = 0; i < 100; i++) { if (!v.halt) { v.ev.data(Buffer.concat(Array(200).fill(eins))); gesendet += 200; } m.warte(0.05); max = Math.max(max, (e.outEdges.length - e.outAt) / 10); }
  assert.ok(gesendet < 1200, 'gesendet: ' + gesendet); assert.ok(max < 12_000, 'höchstens etwa eine Sekunde Rückstand: ' + max);
  m.warte(60); assert.equal(v.halt, false); b.send('gross', 'y'.repeat(70_000)); b.send('klein', 'z'); assert.equal(m.warte(1), '+MQTTSUBRECV:0,"klein",1,z\r\n');
});

test('HTTP: Bei Status 404 kommt erst der Text, dann ERROR; ohne Antwort nur ERROR', () => {
  const n = new Netz(), m = modul(n); an(m); n.seite = (r, done) => (r.url.endsWith('/weg') ? done(Buffer.from('gibt es nicht'), false) : r.url.endsWith('/tot') ? done(null, false) : done(Buffer.from('Seite'), true));
  assert.equal(m.at('AT+HTTPCLIENT=2,0,"http://h/",,,1'), '+HTTPCLIENT:5,Seite\r\n' + OK); assert.equal(m.at('AT+HTTPCLIENT=2,0,"http://h/weg",,,1'), '+HTTPCLIENT:13,gibt es nicht\r\n' + ERR); assert.equal(m.at('AT+HTTPCLIENT=2,0,"http://h/tot",,,1'), ERR);
});

test('Eingebauter Broker: # und + passen nicht auf $SYS, ein ungültiges Topic beendet die Verbindung wie bei Mosquitto', () => {
  assert.equal(P.topicMatch('#', '$SYS/zeit'), false); assert.equal(P.topicMatch('+/zeit', '$SYS/zeit'), false); assert.equal(P.topicMatch('$SYS/#', '$SYS/zeit'), true); assert.equal(P.topicMatch('a/#', 'a/$x'), true);
  assert.deepEqual(['a', 'a/b c', '/', 'ä/$x'].map(P.validTopic), [true, true, true, true]); assert.deepEqual(['', 'a/#', 'a/+/b', '#'].map(P.validTopic), [false, false, false, false]);
  assert.deepEqual(['#', '+', 'a/#', '+/a/+', '/'].map(P.validFilter), [true, true, true, true, true]); assert.deepEqual(['', 'a#', '#/a', 'a+/b', '##'].map(P.validFilter), [false, false, false, false, false]);
  const m = modul(); m.at('ATE0'); m.at('AT+CWJAP="n","p"', 2); mqtt(m, 0); assert.equal(m.at('AT+MQTTPUB=0,"a/#","1",0,0'), OK + '+MQTTDISCONNECTED:0\r\n'); mqtt(m, 0); assert.match(m.at('AT+MQTTSUB=0,"a#",0'), /\+MQTTDISCONNECTED:0/);
  const b = new MqttBroker(); b.connect(0, 'x', 'X', '', 60, { topic: 'x/status', msg: 'weg', qos: 0, retain: true }); b.reject(1, 'x', P.publish('#', '', 0, false)); assert.equal(b.view(2).retained.find((r) => r.topic === 'x/status')?.payload, 'weg', 'der Last Will geht raus');
});

test('Adresse dieses Rechners: die Karte, über die es ins Netz geht, sonst keine von VirtualBox, VMware, Hyper-V, Docker oder VPN', () => {
  const k = (address: string, mac = '3c:52:82:aa:bb:cc', internal = false): NetworkInterfaceInfo => ({ address, mac, internal, family: 'IPv4', netmask: '255.255.255.0', cidr: address + '/24' });
  const win = { 'Ethernet 3': [k('192.168.56.1', '0a:00:27:00:00:0c')], 'VMware Network Adapter VMnet8': [k('192.168.80.1', '00:50:56:c0:00:08')], 'vEthernet (WSL)': [k('172.20.0.1', '00:15:5d:aa:00:01')], 'WLAN': [k('10.16.4.77')], 'Loopback Pseudo-Interface 1': [k('127.0.0.1', '00:00:00:00:00:00', true)] };
  assert.equal(lanIp(win, null), '10.16.4.77'); assert.equal(lanIp(win, '192.168.56.1'), '10.16.4.77');
  const lin = { lo: [k('127.0.0.1', '', true)], docker0: [k('172.17.0.1', '02:42:11:22:33:44')], enp0s31f6: [k('10.0.0.5')], wlp2s0: [k('10.16.4.80')], tun0: [k('10.8.0.6', '00:00:00:00:00:00')] };
  assert.equal(lanIp(lin, null), '10.0.0.5'); assert.equal(lanIp(lin, '10.16.4.80'), '10.16.4.80'); assert.equal(lanIp({ eth0: [k('169.254.1.2')] }, null), '127.0.0.1'); assert.equal(lanIp({ docker0: [k('172.17.0.1')] }, null), '172.17.0.1', 'besser als nichts');
});

test('Webserver mit Port 80: Sind 80 und 8080 belegt, z. B. von einem zweiten Fenster, nimmt Machinula den nächsten Port', async (t) => {
  const belegt = await Promise.all([80, 8080].map((p) => new Promise<net.Server | null>((r) => { const s = net.createServer(); s.on('error', () => r(null)); s.listen(p, () => r(s)); })));
  try {
    const frei = await new Promise<number | null>((r) => { const s = nodeNet().listen(80, (p) => { r(p); s.close(); }, () => ({ data: () => {}, close: () => {} })); });
    if (frei === null) t.skip('8081 bis 8084 sind auf diesem Rechner auch belegt'); else assert.ok(frei >= 8081 && frei <= 8084, String(frei));
  } finally { belegt.forEach((s) => s?.close()); }
});
