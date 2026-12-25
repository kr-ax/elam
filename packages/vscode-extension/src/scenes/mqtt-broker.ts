/**
 * Simulierter MQTT-Broker (Entwurf 08.12.2026, Szenario „Wetterstation mit MQTT“): verwaltet Clients, Abonnements,
 * Retain-Speicher und Last Will und schreibt jedes Paket als Bytes in ein Protokoll (für den Bereich „MQTT“).
 * Ohne DOM, ohne Netz. Zeit in Sekunden (später aus cpu.cycles).
 *
 * Regeln nach MQTT 3.1.1: Zustellung mit QoS = min(QoS beim Senden, QoS des Abonnements) (4.3); Retain: letzte Nachricht
 * je Topic speichern, leere Nutzlast löscht (3.3.1.3); neue Abonnenten bekommen gespeicherte Nachrichten mit RETAIN = 1;
 * Will wird gesendet, wenn der Client 1,5 × Keepalive nichts geschickt hat (3.1.2.10) – nicht nach DISCONNECT.
 * NICHT modelliert: Sitzungen (Clean Session = 0), Wiederholen nach Zeitüberschreitung (DUP), Warteschlangen für
 * Offline-Clients, Benutzer/Passwort, $SYS-Topics.
 */
import { M, T, TM, type Msg } from '../i18n.ts';
import * as P from './mqtt-proto.ts';

export interface MqttPacketLog { seq: number; t: number; from: string; to: string; bytes: number[]; note?: string }
type Log = Omit<MqttPacketLog, 'note'> & { note?: Msg };
export interface MqttClientView { id: string; name: string; role: string; online: boolean; keepalive: number; lastSeen: number; will: P.Will | null; since: number; reason: string }
export interface MqttSubView { client: string; filter: string; qos: number }
export interface MqttRetainView { topic: string; payload: string; qos: number; t: number; from: string }

export const BROKER = 'broker';

export class MqttBroker {
  readonly clients: MqttClientView[] = [];
  readonly subs: MqttSubView[] = [];
  readonly retained: MqttRetainView[] = [];
  readonly packets: Log[] = [];
  private seq = 0;
  private ids = new Map<string, number>();
  /** Zustellung an einen Client (z. B. Wetterstation → +MQTTSUBRECV) */
  onDeliver: (client: string, topic: string, payload: string, qos: number, retain: boolean, t: number) => void = () => {};
  /** Abstand zwischen zwei Paketen eines Ablaufs (s) */
  dt = 0.004;

  private note: Msg = '';
  log(t: number, from: string, to: string, bytes: number[]): number {
    this.packets.push({ seq: ++this.seq, t, from, to, bytes, ...(this.note ? { note: this.note } : {}) });
    if (this.packets.length > 1500) this.packets.splice(0, 500);      // die Ansicht zeigt höchstens 300; sonst wächst die Liste ohne Ende
    const c = this.client(from);
    if (c && to === BROKER) c.lastSeen = t;
    return t + this.dt;
  }
  client(id: string) { return this.clients.find((c) => c.id === id); }
  private nextId(id: string) { const n = (this.ids.get(id) ?? 0) + 1; this.ids.set(id, n); return n; }

  connect(t: number, id: string, name: string, role: string, keepalive: number, will?: P.Will): number {
    t = this.log(t, id, BROKER, P.connect(id, keepalive, true, will));
    let c = this.client(id);
    if (!c) { c = { id, name, role, online: true, keepalive, lastSeen: t, will: will ?? null, since: t, reason: '' }; this.clients.push(c); }
    Object.assign(c, { online: true, keepalive, will: will ?? null, since: t, reason: '' });
    for (let i = this.subs.length - 1; i >= 0; i--) if (this.subs[i].client === id) this.subs.splice(i, 1);  // Clean Session
    return this.log(t, BROKER, id, P.connack(false, 0));
  }
  subscribe(t: number, id: string, list: Array<[string, number]>): number {
    const pid = this.nextId(id);
    t = this.log(t, id, BROKER, P.subscribe(pid, list));
    list.forEach(([f, q]) => { const s = this.subs.find((x) => x.client === id && x.filter === f); if (s) s.qos = q; else this.subs.push({ client: id, filter: f, qos: q }); });
    t = this.log(t, BROKER, id, P.suback(pid, list.map(([, q]) => q)));
    for (const r of this.retained) for (const [f, q] of list) if (P.topicMatch(f, r.topic)) { t = this.deliver(t, id, r.topic, r.payload, Math.min(q, r.qos), true); break; }
    return t;
  }
  /** Client → Broker mit Quittung je nach QoS, danach Zustellung an alle passenden Abonnenten. */
  publish(t: number, from: string, topic: string, payload: string, qos: number, retain: boolean): number {
    const pid = qos > 0 ? this.nextId(from) : 0;
    t = this.log(t, from, BROKER, P.publish(topic, payload, qos, retain, pid));
    if (qos === 1) t = this.log(t, BROKER, from, P.puback(pid));
    if (qos === 2) { t = this.log(t, BROKER, from, P.pubrec(pid)); t = this.log(t, from, BROKER, P.pubrel(pid)); t = this.log(t, BROKER, from, P.pubcomp(pid)); }
    return this.route(t, from, topic, payload, qos, retain);
  }
  private route(t: number, from: string, topic: string, payload: string, qos: number, retain: boolean): number {
    if (retain) {
      const i = this.retained.findIndex((r) => r.topic === topic);
      if (i >= 0) this.retained.splice(i, 1);
      if (payload !== '') this.retained.push({ topic, payload, qos, t, from });
    }
    const done = new Set<string>();
    for (const s of this.subs) {
      const c = this.client(s.client);
      if (!c || !c.online || done.has(s.client) || !P.topicMatch(s.filter, topic)) continue;
      done.add(s.client);
      t = this.deliver(t, s.client, topic, payload, Math.min(qos, s.qos), false);
    }
    return t;
  }
  private deliver(t: number, to: string, topic: string, payload: string, qos: number, retain: boolean): number {
    const pid = qos > 0 ? this.nextId(BROKER + to) : 0;
    t = this.log(t, BROKER, to, P.publish(topic, payload, qos, retain, pid));
    this.onDeliver(to, topic, payload, qos, retain, t);
    if (qos === 1) t = this.log(t, to, BROKER, P.puback(pid));
    if (qos === 2) { t = this.log(t, to, BROKER, P.pubrec(pid)); t = this.log(t, BROKER, to, P.pubrel(pid)); t = this.log(t, to, BROKER, P.pubcomp(pid)); }
    return t;
  }
  unsubscribe(t: number, id: string, filter: string): number {
    const pid = this.nextId(id);
    t = this.log(t, id, BROKER, P.unsubscribe(pid, [filter]));
    const i = this.subs.findIndex((x) => x.client === id && x.filter === filter);
    if (i >= 0) this.subs.splice(i, 1);
    return this.log(t, BROKER, id, P.unsuback(pid));
  }
  /** nächster Zeitpunkt (s), zu dem ein Keepalive abläuft (für die Ereignisplanung) */
  nextTimeout(): number {
    let m = Infinity;
    for (const c of this.clients) if (c.online && c.keepalive > 0) m = Math.min(m, c.lastSeen + 1.5 * c.keepalive);
    return m;
  }
  /** Verbindung ohne Paket weg (z. B. Modul stromlos): nichts loggen, Broker merkt es erst über den Keepalive. */
  ping(t: number, id: string): number { t = this.log(t, id, BROKER, P.pingreq()); return this.log(t, BROKER, id, P.pingresp()); }
  disconnect(t: number, id: string): number {
    t = this.log(t, id, BROKER, P.disconnect());
    const c = this.client(id); if (c) Object.assign(c, { online: false, since: t, reason: 'DISCONNECT' });
    return t;
  }
  /** Paket mit ungültigem Topic: Der Broker beendet die Verbindung (4.8), der Will geht raus. */
  reject(t: number, id: string, paket: number[]): number {
    t = this.log(t, id, BROKER, paket);
    const c = this.client(id);
    return c?.online ? this.gone(c, t, 'Topic ungültig') : t;
  }
  private gone(c: MqttClientView, t: number, reason: string): number {
    Object.assign(c, { online: false, since: t, reason });
    if (c.will) { const w = c.will; this.note = M('Last Will von {0}', M(c.name)); t = this.route(t, c.id, w.topic, w.msg, w.qos, w.retain); this.note = ''; }
    return t;
  }
  /** Keepalive prüfen: nach 1,5 × Keepalive ohne Paket gilt der Client als getrennt, der Will geht raus. */
  check(t: number): number {
    for (const c of this.clients) {
      if (!c.online || c.keepalive === 0 || t - c.lastSeen < 1.5 * c.keepalive) continue;
      t = this.gone(c, c.lastSeen + 1.5 * c.keepalive, 'Keepalive abgelaufen');
    }
    return t;
  }
  view(now: number) {
    return {
      t: now,
      clients: this.clients.map((c) => ({ ...c, name: T(c.name), role: T(c.role), reason: c.reason && T(c.reason) })),
      subs: this.subs.map((s) => ({ ...s })),
      retained: this.retained.map((r) => ({ ...r })),
      packets: this.packets.filter((p) => p.t <= now + 1e-9).slice(-300).map((p): MqttPacketLog => ({ ...p, note: p.note && TM(p.note) })),
    };
  }
}
