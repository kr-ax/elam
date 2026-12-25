/**
 * MQTT 3.1.1 (OASIS-Standard, 29.10.2014): Pakete als Bytes erzeugen (Entwurf 08.12.2026 für das Szenario
 * „Wetterstation mit MQTT“). Ohne DOM, gut testbar. Die Oberfläche zerlegt die Bytes selbst (Bereich „MQTT“ → Pakete),
 * damit dort genau das steht, was „auf der Leitung“ liegt.
 *
 * Abschnitte im Standard: 2.2 Fixed Header (Typ, Flags DUP/QoS/RETAIN, Remaining Length), 3.1 CONNECT (mit Will),
 * 3.2 CONNACK, 3.3 PUBLISH, 3.4 PUBACK, 3.5 PUBREC, 3.6 PUBREL (Flags 0010), 3.7 PUBCOMP, 3.8 SUBSCRIBE (Flags 0010),
 * 3.9 SUBACK, 3.12 PINGREQ, 3.13 PINGRESP, 3.14 DISCONNECT.
 * 3.10 UNSUBSCRIBE (Flags 0010), 3.11 UNSUBACK.
 * Benutzername und Passwort seit 0.35.0 (echter Broker). NICHT: MQTT 5.
 */

export const MQTT_TYPES = ['', 'CONNECT', 'CONNACK', 'PUBLISH', 'PUBACK', 'PUBREC', 'PUBREL', 'PUBCOMP', 'SUBSCRIBE', 'SUBACK',
  'UNSUBSCRIBE', 'UNSUBACK', 'PINGREQ', 'PINGRESP', 'DISCONNECT'] as const;

const utf8 = (s: string) => Array.from(new TextEncoder().encode(s));
const str = (s: string) => { const b = utf8(s); return [b.length >> 8, b.length & 255, ...b]; };
const u16 = (n: number) => [(n >> 8) & 255, n & 255];

/** Remaining Length (Abschnitt 2.2.3): 7 Bit je Byte, Bit 7 = „es folgt noch ein Byte“. */
export function remLen(n: number): number[] {
  const out: number[] = [];
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; out.push(d); } while (n > 0);
  return out;
}
const pack = (type: number, flags: number, body: number[]) => [(type << 4) | flags, ...remLen(body.length), ...body];

export interface Will { topic: string; msg: string; qos: number; retain: boolean }

export function connect(clientId: string, keepalive: number, clean: boolean, will?: Will, user = '', pass = ''): number[] {
  let flags = (clean ? 2 : 0) | (user ? 128 | (pass ? 64 : 0) : 0);
  if (will) flags |= 4 | (will.qos << 3) | (will.retain ? 32 : 0);
  const body = [...str('MQTT'), 4, flags, ...u16(keepalive), ...str(clientId)];
  if (will) body.push(...str(will.topic), ...str(will.msg));
  if (user) body.push(...str(user), ...(pass ? str(pass) : []));
  return pack(1, 0, body);
}
export const connack = (sessionPresent: boolean, code: number) => pack(2, 0, [sessionPresent ? 1 : 0, code]);
export function publish(topic: string, payload: string, qos: number, retain: boolean, id = 0, dup = false): number[] {
  const body = [...str(topic), ...(qos > 0 ? u16(id) : []), ...utf8(payload)];
  return pack(3, (dup ? 8 : 0) | (qos << 1) | (retain ? 1 : 0), body);
}
export const puback = (id: number) => pack(4, 0, u16(id));
export const pubrec = (id: number) => pack(5, 0, u16(id));
export const pubrel = (id: number) => pack(6, 2, u16(id));
export const pubcomp = (id: number) => pack(7, 0, u16(id));
export function subscribe(id: number, subs: Array<[string, number]>): number[] {
  const body = [...u16(id)];
  subs.forEach(([t, q]) => body.push(...str(t), q));
  return pack(8, 2, body);
}
export const suback = (id: number, codes: number[]) => pack(9, 0, [...u16(id), ...codes]);
export function unsubscribe(id: number, topics: string[]): number[] { const body = [...u16(id)]; topics.forEach((t) => body.push(...str(t))); return pack(10, 2, body); }
export const unsuback = (id: number) => pack(11, 0, u16(id));
export const pingreq = () => pack(12, 0, []);
export const pingresp = () => pack(13, 0, []);
export const disconnect = () => pack(14, 0, []);

/** Topic beim Senden: nicht leer, ohne + und # (4.7.1, 4.7.3). Filter beim Abonnieren: + allein in seiner Ebene, # allein und nur am Ende. */
export const validTopic = (t: string): boolean => t.length > 0 && !/[+#\0]/.test(t);
export const validFilter = (f: string): boolean => f.length > 0 && !f.includes('\0') && f.split('/').every((e, i, a) => (e === '#' ? i === a.length - 1 : e === '+' || !/[+#]/.test(e)));
/** Passt ein Topic auf einen Filter mit + und # (Abschnitt 4.7)? Ein + oder # am Anfang passt nicht auf Topics mit $, z. B. $SYS (4.7.2). */
export function topicMatch(filter: string, topic: string): boolean {
  const f = filter.split('/'), t = topic.split('/');
  if (topic[0] === '$' && (f[0] === '#' || f[0] === '+')) return false;
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length) return false;
    if (f[i] !== '+' && f[i] !== t[i]) return false;
  }
  return f.length === t.length;
}
