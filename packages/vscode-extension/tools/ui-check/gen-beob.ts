// Zustände für lang.py, Teil „Beobachten und Prozessor“ (seit 0.25.0): derselbe Augenblick je einmal deutsch und englisch,
// weil Pipeline-, Stack- und MQTT-Texte fertig aus dem Simulator kommen.
// Aufruf: node tools/ui-check/gen-beob.ts /tmp/m0-ui
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { setLang } from '../../src/i18n.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const elf = (n: string): Uint8Array => new Uint8Array(readFileSync(new URL('../../' + n, import.meta.url)));
type Pair = { de: any; en: any };
const pair = (s: Simulator): Pair => {
  const de = JSON.parse(JSON.stringify(s.snapshot())); setLang('en');
  const en = JSON.parse(JSON.stringify(s.snapshot())); setLang('de');
  return { de, en };
};
const patch = (p: Pair, f: (s: any) => void): Pair => { const c = structuredClone(p); f(c.de); f(c.en); return c; };

// Prozessor: Timer-Firmware, alle Ansichten offen; je Ereignisart der Pipeline ein Takt
const a = new Simulator();
a.load(elf('../core/test/fixtures/timer-ampel-tim3.elf'));
a.setTimerView(true); a.setStackView(true); a.setPipelineView(true); a.setMemoryView(0x20000000); a.setTimingView(true);
const start = pair(a);
a.setSpeed(1); a.start();
let now = 0;
while (a.snapshot().cycles < 48e6 * 1.2) { now += 4; a.tick(now, 2000); }
const running = pair(a);
a.setDebug(true);
const isr = running.de.timers.find((t: any) => t.touched).handler as string;
const fn = a.functions().find((f) => f.name === isr)!;
a.toggleBreakpoint(fn.address + 4);
for (let i = 0; i < 9000 && a.snapshot().state === 'running'; i++) { now += 4; a.tick(now, 2000); }
a.toggleBreakpoint(a.functions().find((f) => f.name === 'loop')!.address);
const isrHalt = pair(a);          // Haltepunkt im Interrupt-Handler: Ausnahme-Frame auf dem Stack
const listing = a.listing(), functions = a.functions();
const pipe: Record<string, Pair> = {};
const kinds: Array<[string, RegExp]> = [['stall', /^Stall: Load/], ['daten', /^Stall: Daten/], ['fwd', /^Forwarding/], ['sprung', /^Sprung/], ['liest', /^ID liest/]];
for (const mode of ['forward', 'stall'] as const) {
  a.setPipelineMode(mode);
  for (let i = 0; i < 3000; i++) {
    a.pipelineStep();
    const s = a.snapshot(), p = s.pipeline!, ev = p.events.join('\n');
    const add = (k: string): void => { pipe[k] ??= pair(a); };
    for (const [k, re] of kinds) if (p.events.some((e) => re.test(e))) add(k);
    const m = p.stages[3].slot, w = p.stages[4].slot, id = p.stages[1].slot;
    if (m?.dp.mem) { add(m.dp.mem.load ? 'laden' : 'speichern'); if (m.dp.mem.words.length > 4) add('viele' + (m.dp.mem.load ? 'laden' : '')); }
    if (w?.dp.executed && !w.dp.writes.length) add('nichts');
    if (id?.state === 'stalled') add('wartet');
    if (/Ausnahme/.test(ev)) add('ausnahme');
  }
}
const stack = {
  unten: patch(isrHalt, (s) => { s.stack.state = 'overflow'; }), aussen: patch(isrHalt, (s) => { s.stack.state = 'outside'; s.stack.words = []; }),
  leer: patch(isrHalt, (s) => { s.stack.state = 'empty'; s.stack.words = []; }), viel: patch(isrHalt, (s) => { s.stack.truncated = true; }),
};
// Timer: seltene Zustände (Texte im Blockschaltbild)
const tm = (f: (t: any) => void): Pair => patch(running, (s) => { f(s.timers.find((t: any) => t.touched)); });
const timer = {
  laeuft: running, geschrieben: tm((t) => { t.psc = 47999; t.pscActive = 65535; t.arr = 999; t.arrActive = 65535; t.dier = 0; t.sr = 1; }),
  zentriert: tm((t) => { t.mode = 'center'; t.down = true; t.arpe = true; t.repCount = 1; t.rcr = 3; t.ccr = [500, 0, 0, 0]; t.ccrActive = [500, 0, 0, 0]; t.ccOutput = [true, false, true, true]; }),
  aus: tm((t) => { t.clock = false; t.cen = false; t.touched = false; t.down = true; t.isrEntries = 1; }),
};

// Signale: Busleitungen mit Bytes, dazu die Konsole
let lauf = 0;   // jede Folge mit eigener Epoche, sonst hielte die Seite sie für die Fortsetzung der vorigen
function seq(file: string, scene: string | null, secs: number, card?: number): { snaps: any[]; end: Pair } {
  const s = new Simulator(); s.load(elf(file)); s.setScene(scene as never); s.setSpeed(Infinity); s.setTimingView(true); s.start();
  let t = Date.now(), sent = false; const snaps: any[] = [], ep = 100 * ++lauf;
  const eigen = (x: any): any => { if (x.timing) x.timing.epoch += ep; if (x.console) x.console.epoch += ep; return x; };
  while (s.snapshot().cycles < secs * 48e6) {
    if (card !== undefined && !sent && s.snapshot().cycles > .3 * 48e6) { s.sceneParam('card', card); sent = true; }
    t += 16; s.tick(t, 5);
    const x = JSON.parse(JSON.stringify(s.snapshot()));
    if (x.timing) s.markTimingSent(x.timing.last);
    if (x.console) s.markConsoleSent(x.console.last);
    snaps.push(eigen(x));
  }
  s.pause(); const end = pair(s); eigen(end.de); eigen(end.en); return { snaps, end };
}
const signale = {
  uart: { ls: 'rfid-zutritt', ...seq('../core/test/fixtures/stufen/rfid_s2.elf', 'rfid', .5, 0) },
  spi: { ls: 'meldeleuchten', ...seq('loesungen/meldeleuchten.elf', 'shiftreg', .6) },
  i2c: { ls: 'i2c-ampel', ...seq('../core/test/fixtures/stufen/i2c_ampel_s4.elf', 'pcf8574', 1) },
  schleife: { ls: 'ampel-schleife', ...seq('../core/test/fixtures/ampel-serial-pa11-pa1-pa6.elf', null, 3) },
};

// MQTT: verbunden, danach Modul stromlos (Last Will, Grund „Keepalive abgelaufen“)
const w = new Simulator(); w.load(elf('loesungen/wetterstation-mqtt.elf')); w.setScene('weather'); w.setSpeed(Infinity); w.start();
let t = Date.now();
const until = (s: number): void => { while (w.snapshot().cycles < s * 48e6) { t += 16; w.tick(t, 5); } };
until(12); const mqtt: Record<string, Pair> = { verbunden: pair(w) };
w.sceneCmd('moduleOff'); until(120); w.pause(); mqtt.getrennt = pair(w);

writeFileSync(join(OUT, 'beob.json'), JSON.stringify({ start, running, isrHalt, listing, functions, pipe, stack, timer, signale, mqtt }));
console.log('ok', Object.keys(pipe).join(' '), '| Stack', isrHalt.de.stack.words.length, '| MQTT', mqtt.getrennt.de.scene.mqtt.clients.map((c: any) => c.name + ' ' + c.reason).join(', '));
