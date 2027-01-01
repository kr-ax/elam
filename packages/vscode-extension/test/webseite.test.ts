// Feld „Webseite“ am WLAN-Modul (seit 0.36.0): Machinula fragt den Webserver des Programms, simuliert und im „echten“ Netz, mit der fertigen Firmware der Vorlagen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../src/simulator.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';
import { webAntwort, type WebAntwort } from '../src/scenes/esp-net.ts';
import { simCommand, webPfad } from '../src/simcommand.ts';
import { simLoop, type FromWorker } from '../src/simloop.ts';

const R = join(import.meta.dirname, '..', '..', '..');
const ordner = (n: string) => (n.startsWith('en-') ? 'template-webpage-' + n.slice(3) : 'vorlage-webseite-' + n);
const aufbau = (n: string) => loadAufbauText('a.machinula', 'a.machinula', readFileSync(join(R, 'sketches', ordner(n), 'aufbau.machinula'), 'utf8')).config!;
const elf = (n: string) => new Uint8Array(readFileSync(join(R, 'sketches', ordner(n), 'firmware.elf')));
function lauf(n: string, netz: unknown = null) {
  const sim = new Simulator(48e6, netz as never);
  sim.load(elf(n)); sim.setSpeed(1); sim.setScene('aufbau', { aufbau: aufbau(n) }); sim.setInputs({});
  let uhr = Date.now() + 1;
  const tick = (): void => { uhr += 10; sim.tick(uhr, 1000); };
  const run = (s: number): void => { const z = sim.snapshot().simSeconds + s; while (sim.snapshot().simSeconds < z) tick(); };
  const wlan = () => (sim.snapshot().scene as any).chips.WLAN1.wlan;
  const frage = (pfad: string, methode: 'GET' | 'POST' = 'GET', text = '') => { const e: { a: WebAntwort | null; stopp: () => void } = { a: null, stopp: () => {} }; e.stopp = sim.web('WLAN1', { methode, pfad, text }, (a) => { e.a = a; }); return e; };
  const hole = (pfad: string): WebAntwort => { const e = frage(pfad); for (let i = 0; i < 1500 && !e.a; i++) tick(); return e.a!; };
  return { sim, tick, run, wlan, frage, hole, szene: () => sim.snapshot().scene as any };
}

test('Buttons: Seite laden, LED schalten, Anfrage läuft über die UART', () => {
  const l = lauf('buttons');
  assert.equal(l.frage('/').a!.ok, false, 'vor dem Start keine Antwort');
  l.sim.start(); l.run(1); assert.equal(l.wlan().server, false);
  l.run(3); assert.equal(l.wlan().server, true);
  const t = l.sim.snapshot().simSeconds, s = l.hole('/');
  assert.equal(s.status, 200); assert.match(s.typ, /text\/html/); assert.match(s.text, /Die LED ist <b>aus/);
  assert.ok(l.sim.snapshot().simSeconds - t > 550 * 10 / 115200, 'mindestens die Zeit der Zeichen auf der Leitung');
  assert.match(l.hole('/an').text, /<b>an</); assert.equal(l.sim.snapshot().pins.find((p) => p.name === 'PA15')!.outHigh, true);
  assert.match(l.hole('/aus').text, /<b>aus</); assert.equal(l.sim.snapshot().pins.find((p) => p.name === 'PA15')!.outHigh, false);
});

test('Raum: Seite, Skript und alle Stellwerte', () => {
  const l = lauf('raum'); l.sim.start(); l.run(4);
  assert.match(l.hole('/').text, /<script src="\/js">/); assert.match(l.hole('/js').text, /AbortSignal\.timeout/);
  for (const p of ['/l?80', '/r?1', '/s?120']) l.hole(p);
  assert.match(l.hole('/werte').text, /^21\.\d;80;1;120$/); assert.equal(l.szene().relay.K1, true);
});

test('Englische Vorlagen: eigene Texte, gleiches Verhalten', () => {
  const b = lauf('en-buttons'); b.sim.start(); b.run(4); assert.match(b.hole('/on').text, /The LED is <b>on</); assert.match(b.hole('/').text, /LED off/);
  const r = lauf('en-room'); r.sim.start(); r.run(4); assert.match(r.hole('/').text, /Temperature/); r.hole('/l?40'); assert.match(r.hole('/werte').text, /;40;0;90$/);
});

test('Mehr Anfragen als Verbindungen: alle bekommen eine Antwort, POST geht', () => {
  const l = lauf('raum'); l.sim.start(); l.run(4);
  const e = Array.from({ length: 12 }, () => l.frage('/werte')), p = l.frage('/werte', 'POST', 'a=1');
  l.run(12);
  assert.ok(e.every((x) => x.a?.ok)); assert.ok(p.a?.ok);
  for (let i = 0; i < 100; i++) assert.ok(l.hole('/werte').ok, 'Abruf ' + i);
});

test('Pause: Anfrage wartet; Abbruch, Reset und keine Antwort des Programms', () => {
  const l = lauf('buttons'); l.sim.start(); l.run(4);
  l.sim.pause(); const e = l.frage('/an'); for (let i = 0; i < 2000; i++) l.tick();
  assert.equal(e.a, null); l.sim.start(); l.run(1); assert.ok(e.a!.ok);
  const f = l.frage('/'); f.stopp(); assert.equal(f.a!.ok, false); assert.ok(l.hole('/').ok, 'danach geht es weiter');
  const g = l.frage('/'); l.sim.reset(); assert.equal(g.a!.ok, false); assert.equal(l.wlan().server, false);
  l.sim.start(); l.run(4); assert.ok(l.hole('/').ok, 'nach dem Reset');
});

test('Echtes Netz: derselbe innere Weg, die Adresse bleibt am Modul', async () => {
  const netz = { ip: () => '192.168.1.23', listen: (p: number, r: (p: number) => void) => { queueMicrotask(() => r(p)); return { close() {} }; } };
  const l = lauf('raum', netz); l.sim.sceneParam('n0', 1); l.sim.start();
  for (let i = 0; i < 45; i++) { l.run(0.1); await null; }
  assert.equal(l.wlan().url, 'http://192.168.1.23:8081');
  let a: WebAntwort | null = null; l.sim.web('WLAN1', { methode: 'GET', pfad: '/l?30', text: '' }, (x) => { a = x; });
  for (let i = 0; i < 100 && !a; i++) { l.run(0.01); await null; }
  assert.match(a!.text, /;30;0;90$/);
});

test('Antwort auswerten: Stücke, ohne Content-Length, Umlaute', () => {
  const b = (s: string) => new TextEncoder().encode(s);
  assert.equal(webAntwort(b('HTTP/1.1 200 OK\r\nContent-Le'), true), null);
  assert.equal(webAntwort(b('HTTP/1.1 200 OK\r\nContent-Length: 5\r\n\r\nabc'), true), null);
  assert.equal(webAntwort(b('HTTP/1.1 404 X\r\nContent-Length: 2\r\n\r\nä'), false)!.text, 'ä');
  assert.equal(webAntwort(b('HTTP/1.0 200 OK\r\n\r\nabc'), false), null); assert.equal(webAntwort(b('HTTP/1.0 200 OK\r\n\r\nabc'), true)!.text, 'abc');
});

test('Befehle der Oberfläche: nur Pfade auf dem Controller, jede Anfrage wird beantwortet', async () => {
  for (const p of ['/', '/l?80', '/a//b']) assert.ok(webPfad(p), p);
  for (const p of ['', 'x', '//example.org/', 'http://x/', '/a b', '/a\r\nX: 1', '/' + 'a'.repeat(900)]) assert.ok(!webPfad(p), JSON.stringify(p));
  const post: any[] = []; const sim = { web: (...a: unknown[]) => post.push(a), webStop: (n: number) => post.push(n) } as never;
  simCommand(sim, { cmd: 'web', value: { nr: 1, teil: 'WLAN1', pfad: '//boese.example/' } }); assert.equal(post[0][2].pfad, '/');
  const m: FromWorker[] = []; const an = simLoop((x) => m.push(x), (f) => setTimeout(f, 0));
  an({ type: 'web', nr: 7, teil: 'WLAN1', anfrage: { methode: 'GET', pfad: '/', text: '' } });
  assert.deepEqual(m.filter((x) => x.type === 'web').map((x: any) => [x.nr, x.antwort.ok]), [[7, false]]);
});
