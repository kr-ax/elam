/**
 * Netz hinter dem WLAN-Modul (`esp-at.ts`, seit 0.35.0).
 * `SimNet`: simulierter Broker und das Feld „Webseite“ in Machinula (seit 0.36.0) – fremde Webseiten, TCP und UDP antworten nicht.
 * `RealNet`: echtes Netz über einen `NetPort`. Den gibt nur VS Code mit (`netport.ts`); im Browser fehlt er.
 */
import { MqttBroker } from './mqtt-broker.ts';
import * as P from './mqtt-proto.ts';
import type { EspAt, EspHttp, EspMqttCfg, EspNet, EspProto } from './esp-at.ts';

/** Netzlaufzeit je Paket (s) und so lange wartet das Modul auf eine Adresse, die nicht antwortet */
const NET = 0.004, STUMM = 3;
/** So lange wartet das Modul auf die Antwort des Brokers beim Verbinden und auf eine Quittung (s). Das muss kürzer sein als die Geduld der
 *  Bibliothek `PinWlan` (bis 0.35.0: 15 s und 5 s), sonst gehört jede Antwort zum Befehl davor. Ohne Grenze hing das Modul an einer
 *  Gegenstelle, die schweigt, bis zum nächsten Reset (0.35.0). */
const T_BROKER = 5, T_QUITTUNG = 4.5;
/** größere MQTT-Nachrichten überspringt Machinula (Bytes) */
const MAX_NACHRICHT = 65536;
/** höchstens so viele Bytes bekommt das Modul auf einmal */
const STUECK = 1460;

/** Offene Verbindung im echten Netz; `halt(true)` = vorerst nichts mehr lesen (die Gegenstelle merkt es und wartet) */
export interface NetSock { write(bytes: Uint8Array, done: (ok: boolean) => void): void; close(): void; halt?(an: boolean): void }
export interface NetEvents { open?: () => void; data: (bytes: Uint8Array) => void; close: () => void }
/** Zugang zum Netz des Rechners; `close` kommt genau einmal, auch wenn die Verbindung nicht zustande kommt */
export interface NetPort {
  ip(): string;
  open(proto: EspProto, host: string, port: number, local: number | undefined, ev: NetEvents): NetSock;
  /** `ready` nennt den wirklich benutzten Port oder null (belegt, verboten); `conn` = ein Browser hat sich verbunden */
  listen(port: number, ready: (port: number | null) => void, conn: (sock: NetSock) => NetEvents): { close(): void };
  http(req: EspHttp, done: (body: Uint8Array | null, ok: boolean) => void): void;
  resolve(host: string, done: (ip: string | null) => void): void;
}

const utf = new TextDecoder();
const plus = (a: Uint8Array, b: Uint8Array): Uint8Array => { if (!a.length) return b; const c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; };

/** Daten für das Modul: nur so viel, wie es gerade annimmt, der Rest wartet hier und bremst die Gegenstelle */
class Zulauf {
  private rest = new Uint8Array(0);
  private zu = false;
  private an = false;
  private readonly o: { nimm: (b: Uint8Array) => number; voll: () => boolean; ende: () => void; halt: (an: boolean) => void; spaeter: (fn: () => void) => void };
  /** `nimm` liefert, wie viele Bytes es genommen hat (0 = es fehlt noch etwas) */
  constructor(o: Zulauf['o']) { this.o = o; }
  data(b: Uint8Array): void { this.rest = plus(this.rest, b) as Uint8Array<ArrayBuffer>; if (!this.an) this.weiter(); }
  close(): void { this.zu = true; if (!this.an) this.weiter(); }
  private weiter(): void {
    while (this.rest.length) {
      if (this.o.voll()) {
        if (!this.an) { this.an = true; this.o.halt(true); }
        this.o.spaeter(() => { this.weiter(); });
        return;
      }
      const n = this.o.nimm(this.rest);
      if (!n) break;
      this.rest = this.rest.slice(n);
    }
    if (this.an) { this.an = false; this.o.halt(false); }
    if (this.zu) { this.zu = false; this.o.ende(); }
  }
}

/** Anfrage von Machinula selbst (Feld „Webseite“, seit 0.36.0) und ihr Ergebnis; `ok` = false: keine Antwort bekommen */
export interface WebAnfrage { methode: 'GET' | 'POST' | 'PUT' | 'DELETE'; pfad: string; text: string }
export interface WebAntwort { ok: boolean; status: number; typ: string; text: string }
const KEINE: WebAntwort = { ok: false, status: 0, typ: '', text: '' };
/** So lange wartet das Feld „Webseite“ auf das nächste Stück der Antwort (s, simulierte Zeit) und so groß darf sie sein (Bytes) */
const T_WEB = 10, MAX_WEB = 262144;

/** Browser am Server des Moduls, gemeinsam für beide Netze: echte Verbindungen und das Feld „Webseite“ in Machinula */
abstract class Gastgeber {
  /** das Modul an diesem Netz (gibt es erst nach dem Netz) */
  esp!: EspAt;
  protected readonly now: () => number;
  protected socks = new Map<number, NetSock>();
  /** Browser, für die gerade keine Verbindungsnummer frei ist (bis zu 50). Das echte Modul weist sie ab, hier warten sie. */
  protected schlange: Array<() => boolean> = [];
  protected gen = 0;
  /** laufende Anfragen von Machinula; Aufruf = ohne Antwort beenden */
  private anfragen = new Set<() => void>();
  constructor(now: () => number) { this.now = now; }

  /** Zulauf einer Verbindung `id`; `gilt` = sie gehört noch dem Programm */
  protected zulauf(id: number, sock: () => NetSock | undefined, gilt: () => boolean, ende: () => void): Zulauf {
    return new Zulauf({
      nimm: (b) => { if (gilt()) this.esp.dataIn(id, b.subarray(0, STUECK)); return Math.min(b.length, STUECK); },
      voll: () => gilt() && this.esp.voll(id), ende: () => { if (gilt()) ende(); },
      halt: (an) => sock()?.halt?.(an), spaeter: (fn) => this.esp.later(this.now() + 0.05, fn),
    });
  }
  /** Ein Browser hat sich verbunden */
  protected besuch(sock: NetSock): NetEvents {
    const g = this.gen;
    let id: number | null = null, weg = false;
    const vorher: Uint8Array[] = [];
    const gilt = (): boolean => g === this.gen && id !== null && this.socks.get(id) === sock;
    let z: Zulauf | null = null;
    /** eine freie Nummer nehmen; true = aus der Schlange nehmen */
    const rein = (): boolean => {
      if (weg || g !== this.gen) return true;
      id = this.esp.incoming();
      if (id === null) return false;
      const nr = id;
      this.socks.set(nr, sock);
      z = this.zulauf(nr, () => sock, gilt, () => { this.socks.delete(nr); this.esp.closed(nr); });
      for (const b of vorher.splice(0)) z.data(b);
      sock.halt?.(false);
      return true;
    };
    if (this.schlange.length || !rein()) { if (this.schlange.length < 50) this.schlange.push(rein); else sock.close(); }
    return {
      data: (b) => { if (z) { if (gilt()) z.data(b); } else { vorher.push(b); sock.halt?.(true); } },
      close: () => { weg = true; if (z && gilt()) z.close(); },
    };
  }
  frei(): void { while (this.schlange.length && this.schlange[0]()) this.schlange.shift(); }
  /** Machinula ruft eine Seite des Controllers ab, wie ein Browser im selben Netz: Die Anfrage geht über die UART zum Programm.
   *  Alle Zeiten sind simuliert, in der Pause wartet die Anfrage also mit. Liefert eine Funktion, die sie abbricht. Ist die Anfrage
   *  schon beim Programm, bleibt die Verbindung bis zu seiner Antwort offen: Sonst bekäme der nächste Browser die Nummer und die Antwort dazu. */
  web(r: WebAnfrage, fertig: (a: WebAntwort) => void): () => void {
    let da = new Uint8Array(0), aus = false, drin = false, egal = false, halt = (): void => {}, ev: NetEvents | null = null;
    const ende = (a: WebAntwort): void => {
      if (aus) return;
      aus = true; halt(); this.anfragen.delete(abbruch);
      ev?.close(); if (!egal) fertig(a);
    };
    const abbruch = (): void => ende(KEINE);
    const warte = (): void => { halt(); halt = this.esp.later(this.now() + T_WEB, abbruch); };
    const pruefe = (zu: boolean): void => {
      const a = webAntwort(da, zu);
      if (a) ende(a); else if (zu || da.length > MAX_WEB) abbruch();
    };
    this.anfragen.add(abbruch);
    warte();
    const sock: NetSock = {
      halt: (an) => { if (!an) drin = true; },
      // Auswerten erst nach der Laufzeit im Netz: Das Modul meldet zuerst SEND OK, dann CLOSED
      write: (b, done) => { if (aus) { done(false); return; } da = plus(da, b) as Uint8Array<ArrayBuffer>; done(true); warte(); this.esp.later(this.now() + NET, () => pruefe(false)); },
      close: () => { if (!aus) pruefe(true); },
    };
    const e = this.besuch(sock);
    if (aus) return () => {};
    ev = e;
    const text = new TextEncoder().encode(r.text);
    const kopf = r.methode + ' ' + r.pfad + ' HTTP/1.1\r\nHost: ' + this.ip() + '\r\n' + (r.methode === 'POST' || r.methode === 'PUT' ? 'Content-Type: application/x-www-form-urlencoded\r\nContent-Length: ' + text.length + '\r\n' : '') + 'Connection: close\r\n\r\n';
    e.data(plus(new TextEncoder().encode(kopf), text));
    return () => { if (aus || egal) return; if (!drin) { abbruch(); return; } egal = true; fertig(KEINE); };
  }
  /** Netz weg: alle Verbindungen fallen, Anfragen von Machinula enden ohne Antwort */
  protected alleWeg(): void {
    this.gen++;
    for (const f of [...this.anfragen]) f();
    for (const k of this.socks.values()) k.close();
    this.socks.clear(); this.schlange = [];
  }
  abstract ip(): string;
}
/** Antwort eines Webservers auswerten; null = es fehlt noch etwas. Ohne Content-Length endet sie mit der Verbindung (`zu`). */
export function webAntwort(b: Uint8Array, zu: boolean): WebAntwort | null {
  let i = 0;
  while (i + 3 < b.length && !(b[i] === 13 && b[i + 1] === 10 && b[i + 2] === 13 && b[i + 3] === 10)) i++;
  if (i + 3 >= b.length) return null;
  const kopf = utf.decode(b.subarray(0, i)).split('\r\n'), m = /^HTTP\/1\.\d (\d{3})/.exec(kopf[0]);
  if (!m) return null;
  const feld = (n: string): string => { const z = kopf.find((k) => k.toLowerCase().startsWith(n + ':')); return z ? z.slice(n.length + 1).trim() : ''; };
  const l = feld('content-length'), n = /^\d+$/.test(l) ? Number(l) : null, rest = b.subarray(i + 4);
  if (n === null ? !zu : rest.length < n) return null;
  return { ok: true, status: Number(m[1]), typ: feld('content-type'), text: utf.decode(n === null ? rest : rest.subarray(0, n)) };
}

export class SimNet extends Gastgeber implements EspNet {
  readonly broker: MqttBroker;
  private readonly id: string;
  private readonly name: string;
  private readonly role: string;
  private readonly known: (host: string, port: number) => boolean;
  private on = false;
  onPacket: (text: string) => void = () => {};
  /** Der Broker hat die Verbindung beendet */
  onLost: (t: number) => void = () => {};
  constructor(broker: MqttBroker, o: { id: string; name: string; role: string; known: (host: string, port: number) => boolean; now?: () => number }) {
    super(o.now ?? (() => 0));
    this.broker = broker; this.id = o.id; this.name = o.name; this.role = o.role; this.known = o.known;
  }
  ip(): string { return '192.168.1.50'; }
  mqttConnect(s: number, host: string, port: number, cfg: EspMqttCfg, done: (t: number, ok: boolean) => void): void {
    if (!this.known(host, port)) { done(s + STUMM, false); return; }   // kein Broker dort
    const t = this.broker.connect(s + NET, this.id, this.name, this.role, cfg.ka, cfg.will);
    this.on = true; this.onPacket('CONNECT'); done(t, true);
  }
  mqttPublish(s: number, topic: string, msg: string, qos: number, retain: boolean, done: (t: number, ok: boolean) => void): void {
    this.onPacket('PUBLISH ' + topic);
    if (!P.validTopic(topic)) { this.verstoss(s, P.publish(topic, msg, qos, retain, qos ? 1 : 0), qos === 0, done); return; }
    const t = this.broker.publish(s + NET, this.id, topic, msg, qos, retain);
    // OK, sobald die Veröffentlichung beim Broker abgeschlossen ist (QoS 0 sofort, sonst nach der Quittung)
    done(Math.min(s + (qos === 0 ? 1 : qos === 1 ? 3 : 5) * NET, t), true);
  }
  mqttSubscribe(s: number, topic: string, qos: number, done: (t: number, ok: boolean) => void): void {
    this.onPacket('SUBSCRIBE ' + topic);
    if (!P.validFilter(topic)) { this.verstoss(s, P.subscribe(1, [[topic, qos]]), qos === 0, done); return; }
    this.broker.subscribe(s + NET, this.id, [[topic, qos]]);
    done(s + 3 * NET, true);
  }
  /** Topic mit + oder # beim Senden, Filter wie „a#“: Der Broker beendet die Verbindung, so wie Mosquitto (MQTT 3.1.1, 4.7 und 4.8) */
  private verstoss(s: number, paket: number[], sofort: boolean, done: (t: number, ok: boolean) => void): void {
    done(s + NET, sofort);
    this.broker.reject(s + NET, this.id, paket); this.on = false;
    this.onLost(s + 2 * NET);
  }
  mqttUnsubscribe(s: number, topic: string, done: (t: number, ok: boolean) => void): void { done(this.broker.unsubscribe(s + NET, this.id, topic), true); }
  mqttClose(s: number): void { if (!this.on) return; this.broker.disconnect(s + NET, this.id); this.on = false; this.onPacket('DISCONNECT'); }
  mqttPing(s: number): void { if (this.on) { this.broker.ping(s, this.id); this.onPacket('PINGREQ'); } }
  mqttQos(topic: string): number { return this.broker.subs.find((b) => b.client === this.id && b.filter === topic)?.qos ?? 0; }
  open(s: number, _id: number, _p: EspProto, _h: string, _port: number, _l: number | undefined, done: (t: number, ok: boolean) => void): void { done(s + STUMM, false); }
  write(s: number, id: number, b: number[], done: (t: number, ok: boolean) => void): void { const k = this.socks.get(id); if (k) k.write(Uint8Array.from(b), (ok) => done(s + NET, ok)); else done(s, false); }
  close(id: number): void { const k = this.socks.get(id); this.socks.delete(id); k?.close(); }
  listen(s: number, _port: number | null, done: (t: number, ok: boolean) => void): void { done(s + NET, true); }
  http(s: number, _r: EspHttp, done: (t: number, body: Uint8Array | null, ok: boolean) => void): void { done(s + STUMM, null, false); }
  resolve(s: number, _h: string, done: (t: number, ip: string | null) => void): void { done(s + STUMM, null); }
  /** ohne DISCONNECT: Der Broker merkt es erst über den Keepalive */
  drop(): void { this.on = false; this.alleWeg(); }
}

export class RealNet extends Gastgeber implements EspNet {
  private readonly p: NetPort;
  private srv: { close(): void } | null = null;
  /** Adresse, unter der man den Server im Browser erreicht */
  url: string | null = null;
  // MQTT
  private mq: NetSock | null = null;
  private pid = 0;
  private wait = new Map<string, (ok: boolean) => void>();
  private qos = new Map<string, number>();
  private qos2 = new Set<number>();
  private pong = true;

  constructor(p: NetPort, now: () => number) { super(now); this.p = p; }
  ip(): string { return this.p.ip(); }

  open(_s: number, id: number, proto: EspProto, host: string, port: number, local: number | undefined, done: (t: number, ok: boolean) => void): void {
    const g = this.gen;
    let open = false;
    const gilt = (): boolean => g === this.gen && this.socks.get(id) === sock;
    const z = this.zulauf(id, () => sock, gilt, () => { this.socks.delete(id); this.esp.closed(id); });
    const sock: NetSock = this.p.open(proto, host, port, local, {
      open: () => { if (gilt()) { open = true; done(this.now(), true); } },
      data: (b) => { if (gilt() && !(proto === 'udp' && this.esp.voll(id))) z.data(b); },   // UDP: Was nicht mehr passt, geht verloren
      close: () => { if (!gilt()) return; if (open) z.close(); else { this.socks.delete(id); done(this.now(), false); } },
    });
    this.socks.set(id, sock);
  }
  write(_s: number, id: number, bytes: number[], done: (t: number, ok: boolean) => void): void {
    const k = this.socks.get(id);
    if (!k) { done(this.now(), false); return; }
    const end = this.einmal(T_QUITTUNG, done);
    k.write(Uint8Array.from(bytes), end);
  }
  close(id: number): void { const k = this.socks.get(id); this.socks.delete(id); k?.close(); }
  /** Antwort höchstens einmal, nach `s` Sekunden mit false */
  private einmal(s: number, done: (t: number, ok: boolean) => void): (ok: boolean) => void {
    let fertig = false;
    const end = (ok: boolean): void => { if (!fertig) { fertig = true; stopp(); done(this.now(), ok); } };
    const stopp = this.esp.later(this.now() + s, () => end(false));
    return end;
  }
  listen(_s: number, port: number | null, done: (t: number, ok: boolean) => void): void {
    this.srv?.close(); this.srv = null; this.url = null; this.schlange = [];
    if (port === null) { done(this.now(), true); return; }
    const g = this.gen;
    this.srv = this.p.listen(port, (real) => {
      if (g !== this.gen) return;
      if (real !== null) this.url = 'http://' + this.p.ip() + (real === 80 ? '' : ':' + real);
      done(this.now(), real !== null);
    }, (sock) => this.besuch(sock));
  }
  http(_s: number, req: EspHttp, done: (t: number, body: Uint8Array | null, ok: boolean) => void): void { this.p.http(req, (b, ok) => done(this.now(), b, ok)); }
  resolve(_s: number, host: string, done: (t: number, ip: string | null) => void): void { this.p.resolve(host, (ip) => done(this.now(), ip)); }
  drop(): void {
    this.alleWeg(); this.srv?.close(); this.srv = null; this.url = null;
    const m = this.mq; this.mq = null; m?.close();
    this.wait.clear(); this.qos.clear(); this.qos2.clear();
  }

  // ---------------------------------------------------------------- MQTT 3.1.1 über TCP (bei scheme 2 über TLS)
  mqttConnect(_s: number, host: string, port: number, cfg: EspMqttCfg, done: (t: number, ok: boolean) => void): void {
    const g = this.gen;
    const alt = this.mq; this.mq = null; alt?.close();
    this.wait.clear(); this.qos.clear(); this.qos2.clear(); this.pong = true; this.weg = 0; this.vor = { n: 0 };
    let fertig = false;
    const end = (ok: boolean): void => { if (fertig) return; fertig = true; if (!ok && this.mq === sock) { this.mq = null; sock.close(); } done(this.now(), ok); };
    const gilt = (): boolean => g === this.gen && this.mq === sock;
    const z = new Zulauf({
      nimm: (b) => this.rx(b), voll: () => gilt() && (this.vor.n > STUECK || this.esp.voll()), halt: (an) => sock.halt?.(an), spaeter: (fn) => this.esp.later(this.now() + 0.05, fn),
      ende: () => {
        if (!gilt()) return;
        this.mq = null;
        const w = [...this.wait.values()]; this.wait.clear();
        if (!fertig) { end(false); return; }
        w.forEach((f) => f(false));
        this.esp.mqttLost();
      },
    });
    const sock: NetSock = this.p.open(cfg.tls ? 'ssl' : 'tcp', host, port, undefined, {
      open: () => {
        if (!gilt()) return;
        this.wait.set('CONNACK', end);
        this.esp.later(this.now() + T_BROKER, () => end(false));
        this.tx(P.connect(cfg.id, cfg.ka, true, cfg.will, cfg.user, cfg.pass));
      },
      data: (b) => { if (gilt()) z.data(b); },
      close: () => { if (gilt()) z.close(); },
    });
    this.mq = sock;
  }
  private tx(b: number[]): void { this.mq?.write(Uint8Array.from(b), () => {}); }
  private next(): number { this.pid = (this.pid % 65535) + 1; return this.pid; }
  mqttPublish(_s: number, topic: string, msg: string, qos: number, retain: boolean, done: (t: number, ok: boolean) => void): void {
    if (!this.mq) { done(this.now(), false); return; }
    const id = qos ? this.next() : 0, end = this.einmal(T_QUITTUNG, done);
    if (qos) this.wait.set((qos === 1 ? 'PUBACK' : 'PUBCOMP') + id, end);
    this.mq.write(Uint8Array.from(P.publish(topic, msg, qos, retain, id)), (ok) => { if (!qos || !ok) end(ok); });
  }
  /** Bei QoS 0 wartet das Modul nicht auf die Bestätigung. So kommen gespeicherte Nachrichten erst nach dem OK. */
  mqttSubscribe(_s: number, topic: string, qos: number, done: (t: number, ok: boolean) => void): void {
    if (!this.mq) { done(this.now(), false); return; }
    const id = this.next(), end = this.einmal(T_QUITTUNG, done);
    this.qos.set(topic, qos);
    if (qos) this.wait.set('SUBACK' + id, end);
    this.tx(P.subscribe(id, [[topic, qos]]));
    if (!qos) end(true);
  }
  mqttUnsubscribe(_s: number, topic: string, done: (t: number, ok: boolean) => void): void {
    if (!this.mq) { done(this.now(), false); return; }
    const id = this.next();
    this.wait.set('UNSUBACK' + id, this.einmal(T_QUITTUNG, done));
    this.qos.delete(topic);
    this.tx(P.unsubscribe(id, [topic]));
  }
  mqttClose(): void { const m = this.mq; this.tx(P.disconnect()); this.mq = null; m?.close(); }
  /** Kommt bis zum nächsten Lebenszeichen keine Antwort, ist die Verbindung tot */
  mqttPing(): void {
    if (!this.pong && !this.esp.voll()) { const m = this.mq; this.mq = null; m?.close(); this.esp.mqttLost(); return; }
    this.pong = false; this.tx(P.pingreq());
  }
  mqttQos(topic: string): number { return this.qos.get(topic) ?? 0; }

  private answer(key: string, ok: boolean): void { const f = this.wait.get(key); if (f) { this.wait.delete(key); f(ok); } }
  /** Rest einer zu großen Nachricht, der noch zu überspringen ist */
  private weg = 0;
  /** Bytes in Nachrichten, die das Modul gleich bekommt; je Verbindung ein neuer Zähler */
  private vor = { n: 0 };
  /** ein Paket auswerten; liefert seine Länge oder 0, wenn noch etwas fehlt */
  private rx(b: Uint8Array): number {
    if (this.weg) { const n = Math.min(this.weg, b.length); this.weg -= n; return n; }
    if (this.wait.has('CONNACK') && b[0] !== 0x20) { this.falsch(); return b.length; }     // z. B. SSH oder ein Webserver
    let n = 0, mul = 1, i = 1;
    for (;;) { if (i >= b.length) return 0; const x = b[i++]; n += (x & 127) * mul; mul *= 128; if (!(x & 128)) break; if (i > 4) { this.falsch(); return b.length; } }
    if (n > MAX_NACHRICHT) { this.weg = i + n; return this.rx(b); }
    if (b.length < i + n) return 0;
    const typ = b[0] >> 4, flags = b[0] & 15, d = b.subarray(i, i + n), id = (d[0] << 8) | d[1], name = P.MQTT_TYPES[typ];
    if (name === 'CONNACK') this.answer('CONNACK', d[1] === 0);
    else if (name === 'PUBLISH') {
      const q = (flags >> 1) & 3, len = (d[0] << 8) | d[1], topic = utf.decode(d.subarray(2, 2 + len)), k = 2 + len + (q ? 2 : 0), pid = (d[2 + len] << 8) | d[3 + len];
      if (q === 1) this.tx(P.puback(pid));
      if (q === 2) this.tx(P.pubrec(pid));
      const text = Uint8Array.from(d.subarray(k));
      if (q !== 2 || !this.qos2.has(pid)) {
        const vor = this.vor;
        vor.n += n;
        this.esp.later(this.now(), () => { vor.n -= n; this.esp.mqttIn(topic, text); });   // hinter einem OK, das gerade ansteht
      }
      if (q === 2) this.qos2.add(pid);
    } else if (name === 'PUBREC') this.tx(P.pubrel(id));
    else if (name === 'PUBREL') { this.qos2.delete(id); this.tx(P.pubcomp(id)); }
    else if (name === 'PUBACK' || name === 'PUBCOMP' || name === 'UNSUBACK') this.answer(name + id, true);
    else if (name === 'SUBACK') this.answer('SUBACK' + id, d[2] !== 128);
    else if (name === 'PINGRESP') this.pong = true;
    return i + n;
  }
  /** Die Gegenstelle spricht kein MQTT */
  private falsch(): void { if (this.wait.has('CONNACK')) this.answer('CONNACK', false); else { const m = this.mq; this.mq = null; m?.close(); this.esp.mqttLost(); } }
}
