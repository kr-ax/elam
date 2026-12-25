/**
 * Netz hinter dem WLAN-Modul (`esp-at.ts`, seit 0.35.0).
 * `SimNet`: simulierter Broker, sonst nichts – Webseiten, TCP und UDP antworten nicht.
 * `RealNet`: echtes Netz über einen `NetPort`. Den gibt nur VS Code mit (`netport.ts`); im Browser fehlt er.
 */
import { MqttBroker } from './mqtt-broker.ts';
import * as P from './mqtt-proto.ts';
import type { EspAt, EspHttp, EspMqttCfg, EspNet, EspProto } from './esp-at.ts';

/** Netzlaufzeit je Paket (s) und so lange wartet das Modul auf eine Adresse, die nicht antwortet */
const NET = 0.004, STUMM = 3;

export class SimNet implements EspNet {
  readonly broker: MqttBroker;
  private readonly id: string;
  private readonly name: string;
  private readonly role: string;
  private readonly known: (host: string, port: number) => boolean;
  private on = false;
  onPacket: (text: string) => void = () => {};
  constructor(broker: MqttBroker, o: { id: string; name: string; role: string; known: (host: string, port: number) => boolean }) {
    this.broker = broker; this.id = o.id; this.name = o.name; this.role = o.role; this.known = o.known;
  }
  ip(): string { return '192.168.1.50'; }
  mqttConnect(s: number, host: string, port: number, cfg: EspMqttCfg, done: (t: number, ok: boolean) => void): void {
    if (!this.known(host, port)) { done(s + STUMM, false); return; }   // kein Broker dort
    const t = this.broker.connect(s + NET, this.id, this.name, this.role, cfg.ka, cfg.will);
    this.on = true; this.onPacket('CONNECT'); done(t, true);
  }
  mqttPublish(s: number, topic: string, msg: string, qos: number, retain: boolean, done: (t: number, ok: boolean) => void): void {
    const t = this.broker.publish(s + NET, this.id, topic, msg, qos, retain);
    this.onPacket('PUBLISH ' + topic);
    // OK, sobald die Veröffentlichung beim Broker abgeschlossen ist (QoS 0 sofort, sonst nach der Quittung)
    done(Math.min(s + (qos === 0 ? 1 : qos === 1 ? 3 : 5) * NET, t), true);
  }
  mqttSubscribe(s: number, topic: string, qos: number, done: (t: number, ok: boolean) => void): void {
    this.broker.subscribe(s + NET, this.id, [[topic, qos]]);
    this.onPacket('SUBSCRIBE ' + topic); done(s + 3 * NET, true);
  }
  mqttUnsubscribe(s: number, topic: string, done: (t: number, ok: boolean) => void): void { done(this.broker.unsubscribe(s + NET, this.id, topic), true); }
  mqttClose(s: number): void { this.broker.disconnect(s + NET, this.id); this.on = false; this.onPacket('DISCONNECT'); }
  mqttPing(s: number): void { if (this.on) { this.broker.ping(s, this.id); this.onPacket('PINGREQ'); } }
  mqttQos(topic: string): number { return this.broker.subs.find((b) => b.client === this.id && b.filter === topic)?.qos ?? 0; }
  open(s: number, _id: number, _p: EspProto, _h: string, _port: number, _l: number | undefined, done: (t: number, ok: boolean) => void): void { done(s + STUMM, false); }
  write(s: number, _id: number, _b: number[], done: (t: number, ok: boolean) => void): void { done(s, false); }
  close(): void {}
  listen(s: number, _port: number | null, done: (t: number, ok: boolean) => void): void { done(s + NET, true); }
  http(s: number, _r: EspHttp, done: (t: number, body: Uint8Array | null) => void): void { done(s + STUMM, null); }
  resolve(s: number, _h: string, done: (t: number, ip: string | null) => void): void { done(s + STUMM, null); }
  /** ohne DISCONNECT: Der Broker merkt es erst über den Keepalive */
  drop(): void { this.on = false; }
}

/** Offene Verbindung im echten Netz */
export interface NetSock { write(bytes: Uint8Array, done: (ok: boolean) => void): void; close(): void }
export interface NetEvents { open?: () => void; data: (bytes: Uint8Array) => void; close: () => void }
/** Zugang zum Netz des Rechners; `close` kommt genau einmal, auch wenn die Verbindung nicht zustande kommt */
export interface NetPort {
  ip(): string;
  open(proto: EspProto, host: string, port: number, local: number | undefined, ev: NetEvents): NetSock;
  /** `ready` nennt den wirklich benutzten Port oder null (belegt, verboten) */
  listen(port: number, ready: (port: number | null) => void, conn: (sock: NetSock) => NetEvents | null): { close(): void };
  http(req: EspHttp, done: (body: Uint8Array | null) => void): void;
  resolve(host: string, done: (ip: string | null) => void): void;
}

const utf = new TextDecoder();

export class RealNet implements EspNet {
  private readonly p: NetPort;
  private readonly now: () => number;
  /** das Modul an diesem Netz (gibt es erst nach dem Netz) */
  esp!: EspAt;
  private socks = new Map<number, NetSock>();
  private srv: { close(): void } | null = null;
  /** Adresse, unter der man den Server im Browser erreicht */
  url: string | null = null;
  private gen = 0;
  // MQTT
  private mq: NetSock | null = null;
  private buf: number[] = [];
  private pid = 0;
  private wait = new Map<string, (ok: boolean) => void>();
  private qos = new Map<string, number>();
  private qos2 = new Set<number>();

  constructor(p: NetPort, now: () => number) { this.p = p; this.now = now; }
  ip(): string { return this.p.ip(); }

  open(_s: number, id: number, proto: EspProto, host: string, port: number, local: number | undefined, done: (t: number, ok: boolean) => void): void {
    const g = this.gen;
    let open = false;
    this.socks.set(id, this.p.open(proto, host, port, local, {
      open: () => { if (g === this.gen) { open = true; done(this.now(), true); } },
      data: (b) => { if (g === this.gen) this.esp.dataIn(id, b); },
      close: () => { if (g !== this.gen) return; this.socks.delete(id); if (open) this.esp.closed(id); else done(this.now(), false); },
    }));
  }
  write(_s: number, id: number, bytes: number[], done: (t: number, ok: boolean) => void): void {
    const k = this.socks.get(id);
    if (k) k.write(Uint8Array.from(bytes), (ok) => done(this.now(), ok)); else done(this.now(), false);
  }
  close(id: number): void { const k = this.socks.get(id); this.socks.delete(id); k?.close(); }
  listen(_s: number, port: number | null, done: (t: number, ok: boolean) => void): void {
    this.srv?.close(); this.srv = null; this.url = null;
    if (port === null) { done(this.now(), true); return; }
    const g = this.gen;
    this.srv = this.p.listen(port, (real) => {
      if (g !== this.gen) return;
      if (real !== null) this.url = 'http://' + this.p.ip() + (real === 80 ? '' : ':' + real);
      done(this.now(), real !== null);
    }, (sock) => {
      const id = g === this.gen ? this.esp.incoming() : null;
      if (id === null) return null;
      this.socks.set(id, sock);
      const mine = (): boolean => g === this.gen && this.socks.get(id) === sock;
      return { data: (b) => { if (mine()) this.esp.dataIn(id, b); }, close: () => { if (mine()) { this.socks.delete(id); this.esp.closed(id); } } };
    });
  }
  http(_s: number, req: EspHttp, done: (t: number, body: Uint8Array | null) => void): void { this.p.http(req, (b) => done(this.now(), b)); }
  resolve(_s: number, host: string, done: (t: number, ip: string | null) => void): void { this.p.resolve(host, (ip) => done(this.now(), ip)); }
  drop(): void {
    this.gen++;
    for (const k of this.socks.values()) k.close();
    this.socks.clear(); this.srv?.close(); this.srv = null; this.url = null;
    const m = this.mq; this.mq = null; m?.close();
    this.buf = []; this.wait.clear(); this.qos.clear(); this.qos2.clear();
  }

  // ---------------------------------------------------------------- MQTT 3.1.1 über TCP (bei scheme 2 über TLS)
  mqttConnect(_s: number, host: string, port: number, cfg: EspMqttCfg, done: (t: number, ok: boolean) => void): void {
    const g = this.gen;
    this.buf = []; this.wait.clear(); this.qos.clear(); this.qos2.clear();
    let fertig = false;
    const end = (ok: boolean): void => { if (!fertig) { fertig = true; done(this.now(), ok); } };
    const sock: NetSock = this.p.open(cfg.tls ? 'ssl' : 'tcp', host, port, undefined, {
      open: () => {
        if (g !== this.gen || this.mq !== sock) return;
        this.wait.set('CONNACK', (ok) => { if (!ok) { this.mq = null; sock.close(); } end(ok); });
        this.tx(P.connect(cfg.id, cfg.ka, true, cfg.will, cfg.user, cfg.pass));
      },
      data: (b) => { if (this.mq === sock) this.rx(b); },
      close: () => {
        if (this.mq !== sock) return;
        this.mq = null;
        const w = [...this.wait.values()]; this.wait.clear();
        if (!fertig) { end(false); return; }
        w.forEach((f) => f(false));
        this.esp.mqttLost();
      },
    });
    this.mq = sock;
  }
  private tx(b: number[]): void { this.mq?.write(Uint8Array.from(b), () => {}); }
  private next(): number { this.pid = (this.pid % 65535) + 1; return this.pid; }
  mqttPublish(_s: number, topic: string, msg: string, qos: number, retain: boolean, done: (t: number, ok: boolean) => void): void {
    if (!this.mq) { done(this.now(), false); return; }
    const id = qos ? this.next() : 0, b = P.publish(topic, msg, qos, retain, id);
    if (!qos) { this.mq.write(Uint8Array.from(b), (ok) => done(this.now(), ok)); return; }
    this.wait.set((qos === 1 ? 'PUBACK' : 'PUBCOMP') + id, (ok) => done(this.now(), ok));
    this.tx(b);
  }
  mqttSubscribe(_s: number, topic: string, qos: number, done: (t: number, ok: boolean) => void): void {
    if (!this.mq) { done(this.now(), false); return; }
    const id = this.next();
    this.wait.set('SUBACK' + id, (ok) => { if (ok) this.qos.set(topic, qos); done(this.now(), ok); });
    this.tx(P.subscribe(id, [[topic, qos]]));
  }
  mqttUnsubscribe(_s: number, topic: string, done: (t: number, ok: boolean) => void): void {
    if (!this.mq) { done(this.now(), false); return; }
    const id = this.next();
    this.wait.set('UNSUBACK' + id, (ok) => { this.qos.delete(topic); done(this.now(), ok); });
    this.tx(P.unsubscribe(id, [topic]));
  }
  mqttClose(): void { const m = this.mq; this.tx(P.disconnect()); this.mq = null; m?.close(); }
  mqttPing(): void { this.tx(P.pingreq()); }
  mqttQos(topic: string): number { return this.qos.get(topic) ?? 0; }

  private answer(key: string, ok: boolean): void { const f = this.wait.get(key); if (f) { this.wait.delete(key); f(ok); } }
  private rx(b: Uint8Array): void {
    for (const x of b) this.buf.push(x);
    for (;;) {
      let n = 0, mul = 1, i = 1, more = true;
      while (more) { if (i >= this.buf.length) return; const x = this.buf[i++]; n += (x & 127) * mul; mul *= 128; more = (x & 128) !== 0; if (i > 5) { this.buf = []; return; } }
      if (this.buf.length < i + n) return;
      const typ = this.buf[0] >> 4, flags = this.buf[0] & 15, d = this.buf.slice(i, i + n), id = (d[0] << 8) | d[1];
      this.buf = this.buf.slice(i + n);
      const name = P.MQTT_TYPES[typ];
      if (name === 'CONNACK') this.answer('CONNACK', d[1] === 0);
      else if (name === 'PUBLISH') {
        const q = (flags >> 1) & 3, len = (d[0] << 8) | d[1], topic = utf.decode(Uint8Array.from(d.slice(2, 2 + len))), k = 2 + len + (q ? 2 : 0), pid = (d[2 + len] << 8) | d[3 + len];
        if (q === 1) this.tx(P.puback(pid));
        if (q === 2) this.tx(P.pubrec(pid));
        if (q !== 2 || !this.qos2.has(pid)) this.esp.mqttIn(topic, Uint8Array.from(d.slice(k)));
        if (q === 2) this.qos2.add(pid);
      } else if (name === 'PUBREC') this.tx(P.pubrel(id));
      else if (name === 'PUBREL') { this.qos2.delete(id); this.tx(P.pubcomp(id)); }
      else if (name === 'PUBACK' || name === 'PUBCOMP' || name === 'UNSUBACK') this.answer(name + id, true);
      else if (name === 'SUBACK') this.answer('SUBACK' + id, d[2] !== 128);
    }
  }
}
