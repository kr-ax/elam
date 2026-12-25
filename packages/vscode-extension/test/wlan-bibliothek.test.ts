// Bibliothek ElamWlan (seit 0.35.1) als echte Firmware (fixtures/wlan/pruef.elf) an einem Netz, das der Test spielt, siehe wlan-hilfe.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { broker, GUT, Netz, pruef } from './wlan-hilfe.ts';

type G = ReturnType<typeof pruef>;
const start = (n = new Netz()): G => { const g = pruef(n); assert.equal(g.ruf('B', 'n', 'p').ok, true); return g; };
const GET = (p: string): string => `GET ${p} HTTP/1.1\r\nHost: 10.0.0.2\r\nUser-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64)\r\nAccept: text/html,application/xhtml+xml,*/*;q=0.8\r\n\r\n`;
/** wie loop(): fragen, bis eine Anfrage da ist */
const frage = (g: G, s = 3): string | null => { for (let i = 0; i < s * 20; i++) { const r = g.ruf('q'); if (r.ok) return r.texte[0]; g.lauf(0.03); } return null; };

test('Webserver: 12 Browser auf einmal bekommen alle ihre eigene Antwort (bis 0.35.0 nur vier)', { timeout: 120_000 }, () => {
  const g = start(); assert.equal(g.ruf('V', '80').ok, true); assert.equal(g.ruf('V', '80').ok, true, 'zweiter Aufruf');
  const b = Array.from({ length: 12 }, (_, i) => g.n.browser(GET('/s' + i)));
  for (let i = 0; i < 12; i++) { const p = frage(g, 8); assert.ok(p); assert.equal(g.ruf('A', 'Seite ' + p).ok, true); }
  g.lauf(0.1); b.forEach((x, i) => { assert.match(x.antwort, /^HTTP\/1\.1 200 OK\r\n/); assert.ok(x.antwort.endsWith('\r\n\r\nSeite /s' + i), x.antwort); });
  assert.equal(frage(g, 0.2), null);
  // reihum: Für jeden bedienten Browser steht sofort ein neuer da, trotzdem kommen die ersten vier unter den ersten acht an die Reihe
  let n = 0; const nach = (): void => { if (n++ < 20) g.n.browser(GET('/neu' + n), true, nach); }, erste = [0, 1, 2, 3].map((i) => g.n.browser(GET('/erster' + i), true, nach));
  for (let i = 0; i < 8; i++) { assert.ok(frage(g, 8)); assert.equal(g.ruf('A', 'da').ok, true); g.lauf(0.01); }
  assert.deepEqual(erste.map((x) => /da$/.test(x.antwort)), [true, true, true, true]);
});

// claude/BEFUND-ELAM-Webserver-0.35.0.md: answer() schickte gleich AT+CIPCLOSE. Hatte der Browser schon aufgelegt und sich neu verbunden, traf es die
// neue Verbindung mit derselben Nummer, und die Antwort blieb leer.
test('Webserver: Eine Seite holt /, /js und /werte direkt nacheinander, 120 Abrufe ohne Ausfall, höchstens zwei Verbindungen zugleich', { timeout: 120_000 }, () => {
  const g = start(); g.ruf('V', '80'); const pfade = ['/', '/js', '/werte'], N = 120, b: Array<ReturnType<Netz['browser']>> = [], esp = [...(g.l.sim as unknown as { scene: { wlan: Map<string, { esp: { links: Map<number, string> } }> } }).scene.wlan.values()][0].esp; let max = 0;
  // kurze Anfragen wie von curl passen in ein Stück, lange wie von einem Browser nicht: abwechselnd zehn von jeder Art
  const anfrage = (i: number): string => (Math.floor(i / 10) % 2 ? GET(pfade[i % 3]).replace('\r\n\r\n', '\r\nAccept-Language: de-DE,de;q=0.9\r\nCookie: ' + 'x'.repeat(300) + '\r\n\r\n') : `GET ${pfade[i % 3]} HTTP/1.1\r\nHost: x\r\n\r\n`);
  const naechste = (i: number): void => { if (i < N) b[i] = g.n.browser(anfrage(i), true, () => naechste(i + 1)); };
  naechste(0);
  for (let i = 0; i < N; i++) { const p = frage(g, 6); assert.equal(p, pfade[i % 3], `Abruf ${i + 1}: ${JSON.stringify(b[i]?.antwort)}`); assert.equal(g.ruf('A', `Teil ${i} von ${p}`).ok, true); g.lauf(0.002); max = Math.max(max, esp.links.size); assert.ok(b[i].antwort.endsWith(`\r\n\r\nTeil ${i} von ${p}`), `Abruf ${i + 1}: ${JSON.stringify(b[i].antwort)}`); }
  assert.ok(max <= 2, 'Nach der Antwort wird die Nummer gleich wieder frei, das echte Modul hat nur vier für Browser: ' + max);
});

test('Webserver: große Seite, Umlaute, leere Antwort 404, POST, PUT 405, Anfrage in Stücken, langer Pfad, ein Browser legt vorher auf', { timeout: 120_000 }, () => {
  const g = start(); g.ruf('V', '80');
  const eine = (text: string, ...f: string[]): { p: string | null; a: string; ok: boolean } => { const b = g.n.browser(text), p = frage(g, 2), r = p === null ? { ok: false } : g.ruf(...f); g.lauf(0.1); return { p, a: b.antwort, ok: r.ok }; };
  const gross = eine(GET('/gross'), 'a', '5000'); assert.equal(gross.ok, true); assert.match(gross.a, /Content-Length: 5000\r\n\r\nabc/); assert.equal(gross.a.split('\r\n\r\n')[1].length, 5000);
  assert.ok(Buffer.from(eine(GET('/'), 'A', 'Grüße °C').a, 'latin1').toString('utf8').endsWith('Content-Length: 11\r\n\r\nGrüße °C'));
  assert.match(eine(GET('/leer'), 'A', '').a, /^HTTP\/1\.1 404 Not Found/); assert.deepEqual([eine('POST /led?wert=50 HTTP/1.1\r\nContent-Length: 6\r\n\r\nwert=7', 'A', 'ok').p, eine(GET('/' + 'x'.repeat(900)), 'A', 'ok').p], ['/led?wert=50', '/' + 'x'.repeat(900)]);
  for (const m of ['PUT', 'DELETE', 'HEAD', 'OPTIONS']) { const r = eine(m + ' /x HTTP/1.1\r\n\r\n', 'A', 'nie'); assert.equal(r.p, null); assert.match(r.a, /^HTTP\/1\.1 405 Method Not Allowed/); }
  assert.match(eine(GET('/favicon.ico'), 'A', 'nie').a, /404/);
  const t = g.n.browser('GE'); assert.equal(frage(g, 0.3), null); t.ev.data(Buffer.from('T /tei')); assert.equal(frage(g, 0.3), null); t.ev.data(Buffer.from('l HTTP/1.1\r\n\r\n')); assert.equal(frage(g), '/teil'); assert.equal(g.ruf('A', 'da').ok, true); g.lauf(0.1); assert.match(t.antwort, /\r\n\r\nda$/);
  const w = g.n.browser(GET('/weg')); assert.equal(frage(g), '/weg'); w.zu = true; w.ev.close(); g.lauf(0.1); assert.equal(g.ruf('A', 'x').ok, false); assert.equal(w.antwort, '');
  // ohne answer() bekommt der Browser bei der nächsten Frage 404
  const o = g.n.browser(GET('/ohne')); assert.equal(frage(g), '/ohne'); g.ruf('q'); g.lauf(0.1); assert.match(o.antwort, /404/);
});

test('Webserver: Browser, die nur verbunden sind, blockieren nicht; die eigene Verbindung mit connect() bleibt immer frei', { timeout: 120_000 }, () => {
  const g = start(); g.ruf('V', '80'); const still = [0, 1, 2, 3].map(() => g.n.browser()); g.lauf(0.1); g.ruf('q');
  assert.equal(g.ruf('c', 'server', '5000').ok, true); g.n.offen[0].ev.data(Buffer.from('fuer mich')); g.lauf(0.05); assert.deepEqual(g.ruf('R').texte, ['fuer mich']);
  const b = g.n.browser(GET('/fuenf')); assert.equal(frage(g, 8), '/fuenf'); assert.equal(g.ruf('A', 'ja').ok, true); g.lauf(0.1); assert.match(b.antwort, /ja$/); assert.ok(still.some((x) => x.zu), 'nach 5 s ohne Anfrage getrennt');
  g.n.offen[0].ev.data(Buffer.from('noch da')); g.lauf(0.05); assert.deepEqual(g.ruf('R').texte, ['noch da']);
});

test('TCP und UDP: große Mengen vollständig, alle Zeichen, neu verbinden ohne close(), send nach dem Auflegen', { timeout: 120_000 }, () => {
  const g = start(), n = g.n; const lies = (): string => { let t = ''; for (let i = 0, leer = 0; i < 60 && leer < 4; i++) { const r = g.ruf('R'); if (r.ok) { t += r.texte[0]; leer = 0; } else { leer++; g.lauf(0.02); } } return t; };
  assert.equal(g.ruf('c', 'server', '5000').ok, true); assert.deepEqual([n.offen[0].proto, n.offen[0].host, n.offen[0].port], ['tcp', 'server', 5000]);
  assert.equal(g.ruf('S', 'Hallo\nWelt').ok, true); assert.equal(n.offen[0].aus.toString(), 'Hallo\nWelt'); assert.equal(g.ruf('R').ok, false);
  const gross = Array.from({ length: 1600 }, (_, i) => i + ';').join(''); n.offen[0].ev.data(Buffer.from(gross)); const da = lies(); assert.equal(da.length, gross.length); assert.ok(da === gross);
  n.offen[0].ev.data(Buffer.from('\r\nOK\r\n+IPD,4,9\r\n4,CLOSED\r\n>')); assert.equal(lies(), '\r\nOK\r\n+IPD,4,9\r\n4,CLOSED\r\n>');
  n.offen[0].ev.data(Buffer.from('letzte Worte')); n.offen[0].ev.close(); assert.equal(lies(), 'letzte Worte'); const s = g.ruf('S', 'x'); assert.equal(s.ok, false); assert.ok(s.ms < 100);
  assert.equal(g.ruf('c', 'server', '5000').ok, true); assert.equal(g.ruf('c', 'server', '5001').ok, true); assert.equal(n.offen[1].zu, true); g.ruf('C'); assert.equal(n.offen[2].zu, true);
  assert.equal(g.ruf('u', 'server', '7').ok, true); n.offen[3].ev.data(Buffer.from('eins')); n.offen[3].ev.data(Buffer.from('zwei')); assert.equal(lies(), 'einszwei');
});

test('Web-Client: Antwort bei 404, JSON-Kopfzeile auch für Listen, und nach einer viel zu langsamen Seite stimmt die Reihenfolge wieder', { timeout: 120_000 }, () => {
  const g = start(), n = g.n; n.seite = (r, done) => (r.url.endsWith('/weg') ? done(Buffer.from('gibt es nicht'), false) : done(Buffer.from('Seite ' + r.url.slice(-1) + (r.body && ' ' + r.body)), true));
  const w = g.ruf('G', 'http://h/weg'); assert.deepEqual([w.ok, w.texte], [false, ['gibt es nicht']]); assert.deepEqual(g.ruf('G', 'http://h/1').texte, ['Seite 1']);
  assert.deepEqual(g.ruf('P', 'http://h/2', '[1,2]').texte, ['Seite 2 [1,2]']); assert.deepEqual(n.anfragen.at(-1)!.headers, [['Content-Type', 'application/json']]);
  g.ruf('P', 'http://h/3', 'a=1'); assert.deepEqual(n.anfragen.at(-1)!.headers, [['Content-Type', 'application/x-www-form-urlencoded']]);
  // Das Netz antwortet erst nach 21 s, die Bibliothek gibt nach 20 s auf. Bis 0.35.0 gehörte danach jede Antwort zum Aufruf davor.
  let spaet: (() => void) | null = null; n.seite = (_r, done) => { spaet = () => done(Buffer.from('zu spät'), true); };
  const l = g.ruf('G', 'http://h/4'); assert.equal(l.ok, false); assert.ok(l.ms >= 20_000 && l.ms < 21_000, String(l.ms)); n.seite = (r, done) => done(Buffer.from('Seite ' + r.url.slice(-1)), true); spaet!();
  for (const i of ['5', '6', '7']) assert.deepEqual(g.ruf('G', 'http://h/' + i).texte, ['Seite ' + i]);
});

test('MQTT: acht Nachrichten warten, dann fällt die älteste weg; Sonderzeichen, zu lange Nachricht; nach einem Ausfall des Brokers geht der Empfang weiter', { timeout: 120_000 }, () => {
  const g = start(), b = broker(g.n, [1, 2, 3, 4, 5, 6].map((i) => ['r/' + i, 'wert' + i])); assert.equal(g.ruf('M', 'broker', 'c', '1883').ok, true); assert.equal(g.ruf('s', 'r/#').ok, true);
  const alle = (): string[] => { const l: string[] = []; for (;;) { const r = g.ruf('r'); if (!r.ok) return l; l.push(r.texte.join('=')); } };
  g.lauf(0.1); assert.deepEqual(alle(), [1, 2, 3, 4, 5, 6].map((i) => `r/${i}=wert${i}`), 'gespeicherte Nachrichten, bis 0.35.0 kamen vier an');
  assert.equal(g.ruf('p', 'a', 'x "y", \\z °').ok, true); const p = b.got.at(-1)!; assert.equal(p.b.subarray(5).toString(), 'x "y", \\z °');
  const vorher = b.got.length; assert.equal(g.ruf('p', 'a', 'x'.repeat(240)).ok, false); assert.equal(b.got.length, vorher);
  // während publish() warten: höchstens 8 bleiben, die neuesten
  for (let i = 0; i < 10; i++) { b.send('t', String(i)); g.ruf('p', 'a', '1'); } g.lauf(0.05); assert.deepEqual(alle(), Array.from({ length: 8 }, (_, i) => 't=' + (i + 2)));
  b.weg(); for (let i = 0; i < 11; i++) { g.lauf(1); alle(); } b.send('r/9', 'wieder da'); g.lauf(0.05); assert.deepEqual(alle(), ['r/9=wieder da']);
});

test('Ohne Modul oder ohne begin(): false, ohne dass das Programm hängt; RX und TX im Programm vertauscht: Hinweis', { timeout: 120_000 }, () => {
  const g = pruef(new Netz()); for (const f of [['M', 'b', 'n', '1883'], ['p', 'a', '1'], ['s', 'a'], ['V', '80'], ['G', 'http://h/'], ['c', 'h', '1'], ['q'], ['r'], ['R']]) { const r = g.ruf(...f); assert.equal(r.ok, false, f[0]); assert.ok(r.ms < 50, f[0] + ' ' + r.ms); }
  assert.equal(g.ruf('B', 'n', 'p').ok, true, 'begin() danach geht');
  const o = pruef(new Netz(), GUT.slice(1)), t = o.ruf('B', 'n', 'p'); assert.equal(t.ok, false); assert.ok(t.ms > 5000 && t.ms < 7500, String(t.ms)); assert.ok(o.ruf('p', 'a', '1').ms < 50);
  const v = pruef(new Netz()); v.ruf('T'); assert.equal(v.ruf('B', 'n', 'p').ok, false, 'wie auf der Platine (bis 0.35.0 ging es im Simulator)');
  assert.deepEqual(v.l.chip().live.map((x) => [x.text, x.pin]), [['WLAN1: PB7 ist im Programm ein Ausgang, dort sendet aber das Modul.', 'PB7']]);
});
