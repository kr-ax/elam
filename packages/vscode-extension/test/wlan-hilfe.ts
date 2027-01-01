// Hilfen für die Tests zum WLAN-Modul: Modul ohne Controller, Aufbau mit Firmware, ein Netz, das der Test selbst spielt, und Aufrufe von
// fixtures/wlan/pruef.elf (Quelle pruef.cpp).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EspAt, type EspHttp, type EspNet, type EspProto } from '../src/scenes/esp-at.ts';
import { RealNet, SimNet, type NetEvents, type NetPort, type NetSock } from '../src/scenes/esp-net.ts';
import { MqttBroker } from '../src/scenes/mqtt-broker.ts';
import * as P from '../src/scenes/mqtt-proto.ts';
import { Simulator } from '../src/simulator.ts';
import { loadAufbauText } from '../src/aufbau-info.ts';
import type { AufbauConfig } from '../src/scenes/aufbau-model.ts';

export const HZ = 48_000_000, FX = join(import.meta.dirname, 'fixtures');
export const elf = (...p: string[]): Uint8Array => new Uint8Array(readFileSync(join(FX, ...p)));
export const cfg = (draehte: string[][], mehr: object[] = []): AufbauConfig => {
  const e = loadAufbauText('w.machinula', 'w.machinula', JSON.stringify({ titel: 'W', bauteile: [{ id: 'WLAN1', typ: 'wlan', x: 700, y: 100 }, ...mehr], draehte }));
  assert.deepEqual(e.errors, []); return e.config!;
};
export const GUT = [['WLAN1:5V', 'Platine:5V'], ['WLAN1:GND', 'Platine:GND'], ['WLAN1:7', 'Platine:D0'], ['WLAN1:6', 'Platine:D1']];

/** Modul ohne Controller: Zeilen hineinschicken, Antworten lesen. Ohne `port` hängt es am eingebauten Broker. */
export function modul(port?: Netz) {
  let now = 0, level = true, bits: Array<[number, boolean]> = [];
  const bit = HZ / 115200, broker = new MqttBroker();
  const sim = new SimNet(broker, { id: 'M', name: 'M', role: '', known: (_h, p) => p === 1883 });
  const real = port ? new RealNet(port, () => now / HZ) : null, netz: EspNet = real ?? sim;
  const e: EspAt = new EspAt({ clockHz: HZ, now: () => now, planned: () => {}, net: netz, drive: (v) => { if (v !== level) { level = v; bits.push([now, v]); } } });
  if (real) real.esp = e;
  broker.onDeliver = (_to, t, p, _q, _r, at) => e.later(at, () => e.mqttIn(t, p));
  sim.onLost = (t) => e.later(t, () => e.mqttLost());
  e.reset(); e.edge(true, 0);
  /** Flanken → Bytes, ein unfertiges Byte bleibt für das nächste Mal */
  const lies = (): string => {
    const out: number[] = []; let i = 0;
    while (i < bits.length) {
      if (bits[i][1]) { i++; continue; }
      const t0 = bits[i][0], ende = t0 + 9.5 * bit; if (ende > now) break;
      let b = 0, k = i, lv = false; for (let j = 0; j < 8; j++) { while (k < bits.length && bits[k][0] <= t0 + (1.5 + j) * bit) lv = bits[k++][1]; if (lv) b |= 1 << j; }
      out.push(b); while (i < bits.length && bits[i][0] <= ende) i++;
    }
    bits = bits.slice(i); return Buffer.from(out).toString('utf8');
  };
  const bis = (c: number): void => { for (;;) { port?.lauf(); if (e.due > c) break; now = Math.max(now, e.due); e.tick(); } now = Math.max(now, c); };
  const roh = (t: string, baud = 115200): void => { const bt = HZ / baud; for (const b of Buffer.from(t, 'utf8')) { let l = true; const f = (v: boolean, c: number): void => { if (v !== l) { l = v; bis(Math.round(c)); e.edge(v, now); } }; const s = now + bt; f(false, s); for (let k = 0; k < 8; k++) f(((b >> k) & 1) === 1, s + (k + 1) * bt); f(true, s + 9 * bt); bis(Math.round(s + 10 * bt)); } };
  return { e, broker, real, roh, sekunden: () => now / HZ,
    /** `s` Sekunden weiter; liefert, was das Modul in dieser Zeit gesendet hat */
    warte(s: number): string { bis(now + Math.round(s * HZ)); return lies(); },
    at(t: string, s = 0.1): string { lies(); bits = []; roh(t + '\r\n'); return this.warte(s); } };
}

/** Eine Verbindung des Moduls, die der Test beobachtet und bedient */
export interface Verbindung { proto: EspProto; host: string; port: number; ev: NetEvents; aus: Buffer; zu: boolean; halt: boolean }
/** Netz, das der Test spielt. Ereignisse kommen erst mit `lauf()`, also nie mitten in einem Aufruf des Moduls. */
export class Netz implements NetPort {
  private q: Array<() => void> = [];
  readonly offen: Verbindung[] = [];
  readonly anfragen: EspHttp[] = [];
  /** was auf eine neue Verbindung geschieht; Vorgabe: sie steht */
  neu: (v: Verbindung) => void = (v) => v.ev.open?.();
  /** Daten vom Modul */
  daten: (v: Verbindung, b: Buffer) => void = () => {};
  seite: (r: EspHttp, done: (body: Uint8Array | null, ok: boolean) => void) => void = (_r, done) => done(Buffer.from('ok'), true);
  hoert: number | null = null;
  private conn: ((s: NetSock) => NetEvents) | null = null;
  bald(fn: () => void): void { this.q.push(fn); }
  lauf(): void { for (let i = 0; this.q.length && i < 1000; i++) for (const f of this.q.splice(0)) f(); }
  ip(): string { return '10.0.0.2'; }
  open(proto: EspProto, host: string, port: number, _l: number | undefined, ev: NetEvents): NetSock {
    const v: Verbindung = { proto, host, port, ev, aus: Buffer.alloc(0), zu: false, halt: false };
    this.offen.push(v); this.bald(() => this.neu(v));
    return { write: (b, done) => { const x = Buffer.from(b); v.aus = Buffer.concat([v.aus, x]); this.bald(() => { done(!v.zu); this.daten(v, x); }); }, close: () => { v.zu = true; }, halt: (an) => { v.halt = an; } };
  }
  listen(port: number, ready: (p: number | null) => void, conn: (s: NetSock) => NetEvents): { close(): void } {
    this.conn = conn; this.hoert = port; this.bald(() => ready(port)); return { close: () => { this.hoert = null; this.conn = null; } };
  }
  /** ein Browser verbindet sich und schickt `text`; legt auf, sobald die Antwort laut Content-Length vollständig ist, und tut dann sofort `danach` */
  browser(text = '', selbstAuflegen = true, danach: () => void = () => {}): { antwort: string; zu: boolean; ev: NetEvents } {
    const b = { antwort: '', zu: false, ev: null as unknown as NetEvents };
    b.ev = this.conn!({ write: (d, done) => { b.antwort += Buffer.from(d).toString('latin1'); this.bald(() => { done(!b.zu);
      const m = /Content-Length: (\d+)\r\n\r\n([\s\S]*)$/.exec(b.antwort); if (selbstAuflegen && m && m[2].length >= Number(m[1]) && !b.zu) { b.zu = true; b.ev.close(); danach(); } }); }, close: () => { b.zu = true; } });
    if (text) b.ev.data(Buffer.from(text, 'latin1'));
    return b;
  }
  http(r: EspHttp, done: (body: Uint8Array | null, ok: boolean) => void): void { this.anfragen.push(r); this.bald(() => this.seite(r, done)); }
  resolve(_h: string, done: (ip: string | null) => void): void { this.bald(() => done('10.0.0.9')); }
}
/** Der Test spielt den Broker: CONNACK, SUBACK, UNSUBACK, PINGRESP; `gespeichert` kommt nach jedem SUBACK */
export function broker(n: Netz, gespeichert: Array<[string, string]> = []): { got: Array<{ typ: string; b: Buffer }>; send(t: string, m: string | Uint8Array): void; weg(): void } {
  const got: Array<{ typ: string; b: Buffer }> = [], rest = new Map<Verbindung, Buffer>(); let v0: Verbindung | null = null;
  n.daten = (v, x) => {
    if (v.proto === 'udp') return;
    let b = Buffer.concat([rest.get(v) ?? Buffer.alloc(0), x]);
    for (;;) {
      let len = 0, i = 1, mul = 1; for (; i < b.length; i++) { len += (b[i] & 127) * mul; mul *= 128; if (!(b[i] & 128)) { i++; break; } }
      if (b.length < 2 || b.length < i + len) break;
      const p = b.subarray(0, i + len), typ = P.MQTT_TYPES[p[0] >> 4]; b = b.subarray(i + len); got.push({ typ, b: Buffer.from(p) });
      const ein = (a: number[]): void => v.ev.data(Uint8Array.from(a));
      if (typ === 'CONNECT') { v0 = v; ein(P.connack(false, 0)); }
      if (typ === 'SUBSCRIBE') { const r = P.suback((p[i] << 8) | p[i + 1], [0]); for (const [t, m] of gespeichert) r.push(...P.publish(t, m, 0, true)); ein(r); }
      if (typ === 'UNSUBSCRIBE') ein(P.unsuback((p[i] << 8) | p[i + 1])); if (typ === 'PINGREQ') ein(P.pingresp());
    }
    rest.set(v, Buffer.from(b));
  };
  return { got, send: (t, m) => { const b = typeof m === 'string' ? Buffer.from(m) : Buffer.from(m); v0!.ev.data(paket(t, b)); }, weg: () => { v0!.zu = true; v0!.ev.close(); } };
}
/** PUBLISH mit beliebigen Bytes */
export function paket(t: string, b: Buffer): Uint8Array { const k = Buffer.from(t), n = 2 + k.length + b.length, l: number[] = []; let r = n; do { l.push(r > 127 ? (r % 128) | 128 : r); r = Math.floor(r / 128); } while (r > 0); return Uint8Array.from([0x30, ...l, k.length >> 8, k.length & 255, ...k, ...b]); }

/** Firmware im Versuchsaufbau */
export function lauf(file: Uint8Array, c: AufbauConfig, netz: NetPort | null = null) {
  const sim = new Simulator(HZ, netz); let now = Date.now(), con = '';
  sim.load(file); sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c, key: 'w' }); sim.setInputs({});
  const lies = (): void => { const k = sim.snapshot().console as { items: number[][]; last: number } | null; if (k) { con += Buffer.from(k.items.filter((i) => i[1] === 2).map((i) => i[2])).toString('latin1'); sim.markConsoleSent(k.last); } };
  const chip = () => (sim.snapshot().scene as unknown as { chips: Record<string, { on: boolean; wlan: { echt: boolean; kann: boolean; wifi: boolean; mqtt: boolean; url: string | null } }>; led: Record<string, number>; live: Array<{ text: string; pin?: string }> });
  return { sim, chip, lies, con: () => Buffer.from(con, 'latin1').toString('utf8'), roh: () => con,
    run(s: number): void { const z = sim.snapshot().simSeconds + s; while (sim.snapshot().simSeconds < z) { now += 10; sim.tick(now, 1000); lies(); } },
    async echt(bis: () => boolean, max = 40): Promise<void> { const t0 = Date.now(); while (!bis() && Date.now() - t0 < max * 1000) { sim.tick(Date.now(), 10); lies(); await new Promise((r) => setTimeout(r, 1)); } } };
}

/** Programm fixtures/wlan/pruef.elf an einem gespielten Netz: Aufrufe der Bibliothek, so schnell der Rechner kann */
export function pruef(n: Netz, draehte = GUT) {
  const l = lauf(elf('wlan', 'pruef.elf'), cfg(draehte), n); let ab = 0, now = Date.now();
  l.sim.sceneParam('n0', 1); l.sim.start();
  const schritt = (): void => { now += 2; l.sim.tick(now, 1000); n.lauf(); l.lies(); };
  const bis = (f: () => boolean, s: number): void => { const z = l.sim.snapshot().simSeconds + s; while (!f()) { if (l.sim.snapshot().simSeconds > z) throw new Error('keine Antwort: ' + JSON.stringify(l.con().slice(ab))); schritt(); } };
  bis(() => l.con().includes('bereit\n'), 2); ab = l.roh().length;
  return { l, n,
    /** Aufruf mit Feldern; liefert Ergebnis, Texte und Dauer in Millisekunden */
    ruf(...f: string[]): { ok: boolean; texte: string[]; ms: number } {
      const b = [...Buffer.from(f.map((x) => x.replace(/\n/g, '\x1e')).join('\x1f') + '\n', 'utf8')];
      for (let i = 0; i < b.length; i += 200) { l.sim.consoleInput(2, b.slice(i, i + 200)); if (b.length > 200) this.lauf(0.02); }
      const texte: string[] = []; let ok = false, ms = -1;
      const lies = (): boolean => { let i = ab; const c = l.roh(); texte.length = 0;
        while (i < c.length) { if (c[i] === ':') { const p = c.indexOf(':', i + 1), k = Number(c.slice(i + 1, p)); if (p < 0 || c.length < p + k + 2) return false; texte.push(Buffer.from(c.slice(p + 1, p + 1 + k), 'latin1').toString('utf8')); i = p + 2 + k; continue; }
          const e = c.indexOf('\n', i); if (e < 0) return false; const z = c.slice(i, e); i = e + 1; if (z === '=1' || z === '=0') ok = z === '=1'; if (z[0] === '#') { ms = Number(z.slice(1)); ab = i; return true; } }
        return false; };
      bis(lies, 60); return { ok, texte, ms };
    },
    lauf(s: number): void { const z = l.sim.snapshot().simSeconds + s; while (l.sim.snapshot().simSeconds < z) { schritt(); } } };
}
