/**
 * WLAN-Modul ESP32-C3 mit ESP-AT-Firmware an einer UART (seit 0.35.0 eigene Datei; bis 0.34.0 Teil der Wetterstation, dort als ESP-01S).
 * Genutzt von `weather.ts` und vom Bauteil `wlan` im Versuchsaufbau. Ohne DOM, ohne Node: Was „hinter“ dem Modul liegt, ist ein `EspNet`
 * (`esp-net.ts`: simuliertes Netz mit eigenem Broker oder echtes Netz über einen Anschluss, den nur VS Code mitgibt).
 *
 * 115200 Baud 8N1. Befehle enden mit CR LF und sind mit Ende höchstens 256 Zeichen lang; Echo ist an (ATE0/ATE1).
 * Syntax nach docs.espressif.com, ESP-AT User Guide für ESP32-C3 („Basic“, „Wi-Fi“, „TCP/IP“, „HTTP“ und „MQTT AT Commands“):
 * AT, ATE0/1, AT+RST, AT+GMR, AT+CWMODE, AT+CWJAP, AT+CWQAP, AT+CIFSR, AT+CIPMUX, AT+CIPSTART (TCP, UDP, SSL), AT+CIPSEND,
 * AT+CIPCLOSE, AT+CIPSERVER, AT+CIPSERVERMAXCONN, AT+CIPSTO, AT+CIPRECVTYPE, AT+CIPRECVDATA, AT+CIPRECVLEN, AT+CIPDOMAIN,
 * AT+HTTPCLIENT, AT+HTTPCGET, AT+HTTPCPOST, AT+MQTTUSERCFG, AT+MQTTCONNCFG, AT+MQTTCONN, AT+MQTTPUB, AT+MQTTSUB, AT+MQTTUNSUB, AT+MQTTCLEAN.
 *
 * Seit 0.35.1 mit den Texten und Abläufen der Firmware ESP32-C3-MINI-1-AT-V4.1.1.0 abgeglichen (Handbuch und Programmdatei, nicht am
 * echten Modul): passiver Empfang, Grenze für Browser, mit reconnect = 1 verbindet sich das Modul nach 10 s neu und abonniert wieder,
 * Nachrichten über 1024 Bytes kommen in Teilen, ein doppeltes AT+MQTTSUB gibt nur OK, bei Status 400 und mehr kommt erst der Text, dann ERROR.
 *
 * NICHT modelliert: WLAN-Suche und Fehler beim Verbinden (jede SSID klappt), „busy p…“ (Zeilen warten stattdessen),
 * Durchgangsbetrieb (AT+CIPMODE), Zertifikate, AT+PING, AT+CIPSNTP…, AT+MQTTPUBRAW, Bootmeldungen,
 * Pegel der Leitung bei stromlosem Modul (bleibt HIGH).
 */
import { remLen, type Will } from './mqtt-proto.ts';

export const ESP = {
  baud: 115200,
  /** Antwortzeit auf einen einfachen Befehl; WLAN: Zeit bis WIFI CONNECTED und bis WIFI GOT IP (s) */
  cmdS: 0.002, wifiS: 1.2, ipS: 0.4,
  gmr: 'AT version:4.1.1.0 (ESP32-C3, Simulation in Machinula)',
  maxLine: 256, links: 5,
  /** größtes Datenpaket in einer Meldung +IPD, +HTTPCLIENT … */
  chunk: 1460,
  /** Empfangspuffer des MQTT-Teils (Bytes, mit Kopf des Pakets); Abstand der Versuche, den Broker wieder zu erreichen (s) */
  mqttBuf: 1024, wiederS: 10,
  /** Der Server trennt Verbindungen, auf denen so lange nichts war (s) */
  stoS: 180,
} as const;

export interface AtLine { seq: number; t: number; dir: 'tx' | 'rx'; text: string }
export interface EspMqttCfg { id: string; user: string; pass: string; tls: boolean; ka: number; will?: Will }
export type EspProto = 'tcp' | 'udp' | 'ssl';
export interface EspHttp { method: string; url: string; headers: Array<[string, string]>; body: string }

/** Netz hinter dem Modul. Alle Zeiten in Sekunden; `done` darf sofort oder später kommen, `t` = Zeitpunkt, ab dem es gilt. */
export interface EspNet {
  /** Adresse des Moduls im Netz */
  ip(): string;
  mqttConnect(s: number, host: string, port: number, cfg: EspMqttCfg, done: (t: number, ok: boolean) => void): void;
  mqttPublish(s: number, topic: string, msg: string, qos: number, retain: boolean, done: (t: number, ok: boolean) => void): void;
  mqttSubscribe(s: number, topic: string, qos: number, done: (t: number, ok: boolean) => void): void;
  mqttUnsubscribe(s: number, topic: string, done: (t: number, ok: boolean) => void): void;
  mqttClose(s: number): void;
  mqttPing(s: number): void;
  mqttQos(topic: string): number;
  open(s: number, id: number, proto: EspProto, host: string, port: number, local: number | undefined, done: (t: number, ok: boolean) => void): void;
  write(s: number, id: number, bytes: number[], done: (t: number, ok: boolean) => void): void;
  close(id: number): void;
  /** Server an diesem Port öffnen (null = schließen) */
  listen(s: number, port: number | null, done: (t: number, ok: boolean) => void): void;
  /** `body` null = keine Antwort; `ok` = Status unter 400 */
  http(s: number, req: EspHttp, done: (t: number, body: Uint8Array | null, ok: boolean) => void): void;
  /** Eine Verbindungsnummer ist frei geworden: Wartet noch ein Browser? */
  frei?(): void;
  resolve(s: number, host: string, done: (t: number, ip: string | null) => void): void;
  /** Modul stromlos, neu gestartet oder WLAN weg: alles ohne Abschied beenden */
  drop(): void;
}

type Arg = string | number | undefined;
/** Werte einer AT-Befehlszeile zerlegen: Zahlen und "Texte" mit \-Escapes, durch Kommas getrennt; ausgelassene Werte sind undefined. */
export function atArgs(s: string): Arg[] | null {
  const out: Arg[] = [];
  let i = 0;
  while (i <= s.length) {
    if (s[i] === '"') {
      let v = ''; i++;
      while (i < s.length && s[i] !== '"') { if (s[i] === '\\' && i + 1 < s.length) i++; v += s[i]; i++; }
      if (s[i] !== '"') return null;
      i++; out.push(v);
    } else {
      let j = i; while (j < s.length && s[j] !== ',') j++;
      const raw = s.slice(i, j).trim();
      if (raw === '') out.push(undefined);
      else if (!/^-?\d+$/.test(raw)) return null;
      else out.push(Number(raw));
      i = j;
    }
    if (i >= s.length) break;
    if (s[i] !== ',') return null;
    i++;
  }
  return out;
}

/** Empfangene Bytes (je Zeichen eins) als UTF-8-Text; ungültige Folgen bleiben, wie sie sind (bis 0.26.0 wurde aus „°C“ „Â°C“) */
export function utf8Text(bin: string): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } catch { return bin; }
}
const enc = (s: string): number[] => Array.from(new TextEncoder().encode(s));
const bytes = (s: string): number => enc(s).length;
const str = (x: Arg): x is string => typeof x === 'string';
const isPort = (x: Arg): x is number => typeof x === 'number' && x > 0 && x < 65536;

interface Act { at: number; fn: () => void }

export interface EspOpts {
  clockHz: number;
  now: () => number;
  /** Pegel am Sendeanschluss des Moduls (TX) */
  drive: (level: boolean) => void;
  /** `due` hat sich geändert */
  planned: () => void;
  net: EspNet;
}

export class EspAt {
  due = Infinity;
  power = true;
  echo = true;
  wifi = false;
  connected = false;
  framing = 0;
  /** Port des Servers oder null */
  server: number | null = null;
  readonly at: AtLine[] = [];
  /** empfangene und noch nicht beendete Zeile, seit … (Zyklen) */
  rxBuf = '';
  rxBufAt = 0;
  private readonly o: EspOpts;
  private readonly bitC: number;
  net: EspNet;
  // UART vom Controller zum Modul
  private line = false;
  private rxStart: number | null = null;
  private rxEdges: Array<[number, boolean]> = [];
  // UART vom Modul zum Controller
  private outEdges: Array<[number, boolean]> = [];
  private outAt = 0;
  private outBusy = 0;
  private outLevel = true;
  // Modul
  private busy = false;
  /** startet gerade: Zeichen gehen verloren, bis „ready“ kommt */
  private boot = false;
  private lines: string[] = [];
  private cwmode = 1;
  private ssid = '';
  private user: { id: string; user: string; pass: string; tls: boolean } | null = null;
  private conncfg: { ka: number; will?: Will } | null = null;
  private host = '';
  private port = 0;
  /** AT+MQTTCONN mit reconnect = 1: nach einem Abbruch selbst neu verbinden; wächst mit jeder neuen Verbindung, damit alte Versuche enden */
  private wieder = false;
  private versuch = 0;
  private subs = new Map<string, number>();
  private pingDue = Infinity;
  private mux = false;
  private links = new Map<number, 'opening' | 'open'>();
  /** Verbindungen von Browsern und wann zuletzt etwas darauf war (s) */
  private gaeste = new Map<number, number>();
  private maxGaeste: number = ESP.links;
  private sto: number = ESP.stoS;
  private stoDue = Infinity;
  /** passiver Empfang: Daten bleiben im Modul, bis AT+CIPRECVDATA sie holt; `zu` = Gegenstelle hat schon aufgelegt */
  private passiv: boolean[] = [];
  private wartet = new Map<number, { b: number[]; zu: boolean }>();
  /** AT+CIPSEND und AT+HTTPCPOST: so viele Bytes gehören zu den Daten */
  private raw: { n: number; got: number[]; done: (b: number[]) => void } | null = null;
  private acts: Act[] = [];
  private atSeq = 0;
  /** wächst mit jedem Neustart; späte Antworten aus dem Netz gehören dann nicht mehr dazu */
  private gen = 0;

  constructor(o: EspOpts) { this.o = o; this.net = o.net; this.bitC = o.clockHz / ESP.baud; }

  private sec(c = this.o.now()): number { return c / this.o.clockHz; }
  private cyc(s: number): number { return Math.round(s * this.o.clockHz); }

  /** Neustart der Simulation */
  reset(): void {
    this.line = false; this.rxStart = null; this.rxEdges = []; this.framing = 0;
    this.at.length = 0; this.atSeq = 0;
    this.outBusy = this.o.now();
    this.quiet();
    this.fresh(true);
    this.plan();
  }
  private quiet(): void { this.outEdges = []; this.outAt = 0; this.outLevel = true; this.o.drive(true); }
  private fresh(on: boolean): void {
    this.gen++; this.boot = false;
    this.net.drop();
    this.power = on; this.echo = true; this.busy = false; this.lines = []; this.cwmode = 1; this.wifi = false; this.ssid = '';
    this.user = null; this.conncfg = null; this.connected = false; this.host = ''; this.subs.clear(); this.pingDue = Infinity;
    this.wieder = false; this.versuch++;
    this.mux = false; this.links.clear(); this.server = null; this.raw = null; this.rxBuf = ''; this.acts = [];
    this.gaeste.clear(); this.maxGaeste = ESP.links; this.sto = ESP.stoS; this.stoDue = Infinity; this.passiv = []; this.wartet.clear();
  }
  private starte(): void {
    this.fresh(true);
    this.boot = true;
    this.later(this.sec() + 0.3, () => { this.boot = false; this.send('\r\nready\r\n', 'ready'); });
  }
  /** Versorgung an- oder abschalten */
  setPower(on: boolean): void {
    if (on === this.power) return;
    if (on) { this.outBusy = this.o.now(); this.starte(); } else { this.fresh(false); this.quiet(); }
    this.plan();
  }
  /** anderes Netz (Umschalter im Versuchsaufbau): Das Modul startet neu */
  setNet(net: EspNet): void {
    this.net.drop();
    this.net = net;
    if (this.power) this.starte(); else this.fresh(false);
  }

  // ---------------------------------------------------------------- UART
  /** Flanke am Empfangsanschluss des Moduls (RX) */
  edge(level: boolean, cycle: number): void {
    const prev = this.line;
    this.line = level;
    if (this.rxStart !== null) { this.rxEdges.push([cycle, level]); return; }
    if (prev && !level) { this.rxStart = cycle; this.rxEdges = []; this.plan(); }
  }
  private levelAt(c: number): boolean {
    let lv = false;
    for (const [ec, v] of this.rxEdges) { if (ec <= c) lv = v; else break; }
    return lv;
  }
  private finishByte(): void {
    const s = this.rxStart!;
    let b = 0;
    for (let j = 0; j < 8; j++) if (this.levelAt(s + (1.5 + j) * this.bitC)) b |= 1 << j;
    const stop = this.levelAt(s + 9.5 * this.bitC);
    this.rxStart = null;
    // Flanken nach dem Stoppbit gehören schon zum nächsten Byte
    const rest = this.rxEdges.filter(([ec]) => ec > s + 9.5 * this.bitC);
    this.rxEdges = [];
    if (!stop) this.framing++;
    else if (this.power && !this.boot) this.byteIn(b);
    let lv = stop;
    for (const [ec, v] of rest) {
      if (this.rxStart === null && lv && !v) { this.rxStart = ec; this.rxEdges = []; }
      else if (this.rxStart !== null) this.rxEdges.push([ec, v]);
      lv = v;
    }
  }
  private byteIn(b: number): void {
    if (this.raw) {
      const r = this.raw;
      r.got.push(b);
      if (r.got.length >= r.n) { this.raw = null; this.log('tx', utf8Text(String.fromCharCode(...r.got)).replace(/\r/g, '\\r').replace(/\n/g, '\\n')); r.done(r.got); }
      return;
    }
    if (!this.rxBuf) this.rxBufAt = this.o.now();
    this.rxBuf += String.fromCharCode(b);
    if (this.rxBuf.length > 2 * ESP.maxLine) this.rxBuf = this.rxBuf.slice(-2 * ESP.maxLine);
    if (this.rxBuf.endsWith('\r\n')) {
      const long = this.rxBuf.length > ESP.maxLine, line = utf8Text(this.rxBuf.slice(0, -2));
      this.rxBuf = '';
      if (line.length) { this.log('tx', line); this.lines.push(long ? '' : line); this.nextLine(); }   // zu lange Zeile: ERROR
    }
  }
  /** Bytes senden (hinter allem, was schon in der Leitung steht); `logText` erscheint im AT-Protokoll */
  send(text: string | number[], logText?: string | string[]): void {
    if (!this.power) return;
    const c = Math.max(this.o.now(), this.outBusy);
    let s = c + this.bitC;
    for (const b of typeof text === 'string' ? enc(text) : text) {      // UTF-8 wie auf der Leitung: „°“ sind zwei Bytes
      this.outEdges.push([Math.round(s), false]);
      for (let j = 0; j < 8; j++) this.outEdges.push([Math.round(s + (j + 1) * this.bitC), ((b >> j) & 1) !== 0]);
      this.outEdges.push([Math.round(s + 9 * this.bitC), true]);
      s += 10 * this.bitC;
    }
    this.outBusy = Math.round(s);
    if (logText !== undefined) (Array.isArray(logText) ? logText : [logText]).forEach((l) => this.log('rx', l, c));
    this.plan();
  }
  private log(dir: 'tx' | 'rx', text: string, c = this.o.now()): void {
    this.at.push({ seq: ++this.atSeq, t: this.sec(c), dir, text });
    if (this.at.length > 300) this.at.shift();
  }

  // ---------------------------------------------------------------- AT-Befehle
  /** Aktion des Moduls zum Zeitpunkt s; fällt weg, wenn es stromlos wird oder neu startet. Liefert eine Funktion, die sie absagt. */
  later(s: number, fn: () => void): () => void {
    const a: Act = { at: Math.max(this.o.now(), this.cyc(s)), fn };
    this.acts.push(a);
    this.acts.sort((x, y) => x.at - y.at);
    this.plan();
    return () => { const i = this.acts.indexOf(a); if (i >= 0) this.acts.splice(i, 1); };
  }
  /** Antwort aus dem Netz: gilt ab t, aber nur, solange das Modul nicht neu gestartet ist */
  private reply<A extends unknown[]>(fn: (...a: A) => void): (t: number, ...a: A) => void {
    const g = this.gen;
    return (t, ...a) => { if (g === this.gen) this.later(t, () => fn(...a)); };
  }
  private nextLine(): void {
    if (this.busy || !this.lines.length) return;
    const line = this.lines.shift()!;
    this.busy = true;
    if (this.echo) this.send(line + '\r\n');
    this.later(this.sec() + ESP.cmdS, () => this.exec(line));
  }
  private done(text: string | null, extra: string[] = []): void {
    const body = extra.map((l) => l + '\r\n').join('') + (text ? '\r\n' + text + '\r\n' : '');
    if (body) this.send(body, [...extra, ...(text ? [text] : [])]);
    this.busy = false;
    this.nextLine();
  }
  private ok(extra: string[] = []): void { this.done('OK', extra); }
  private err(extra: string[] = []): void { this.done('ERROR', extra); }
  /** OK und „>“, danach kommen n Bytes Daten ohne Zeilenende */
  private prompt(n: number, done: (b: number[]) => void): void {
    this.send('\r\nOK\r\n\r\n>', ['OK', '>']);
    this.rxBuf = '';
    this.raw = { n, got: [], done };
  }
  /** Meldung mit Daten: <kopf><Länge>,<Daten> in Stücken */
  private data(kopf: string, sep: string, bytes: Uint8Array | number[]): void {
    for (let i = 0; i < bytes.length; i += ESP.chunk) {
      const part = Array.from(bytes.slice(i, i + ESP.chunk));
      const txt = utf8Text(String.fromCharCode(...part)).replace(/\r/g, '\\r').replace(/\n/g, '\\n');
      this.send([...enc(kopf + part.length + sep), ...part, 13, 10], kopf + part.length + sep + (txt.length > 200 ? txt.slice(0, 200) + ' …' : txt));
    }
  }

  private exec(line: string): void {
    const s = this.sec();
    if (line === 'ATE0') { this.echo = false; this.ok(); return; }      // bis 0.26.0 kam ERROR, das Echo blieb an
    if (line === 'ATE1') { this.echo = true; this.ok(); return; }
    const m = /^AT(\+[A-Z]+)?(\?|=([\s\S]*))?$/.exec(line);
    if (!m) { this.err(); return; }
    const cmd = m[1] ?? '', q = m[2] === '?', a = m[3] !== undefined ? atArgs(m[3]) : [];
    if (!a) { this.err(); return; }
    switch (cmd) {
      case '': if (q || a.length) this.err(); else this.ok(); return;
      case '+RST':
        this.lines = []; this.ok(); this.starte(); return;
      case '+GMR': this.ok([ESP.gmr]); return;
      case '+CWMODE':
        if (q) { this.ok(['+CWMODE:' + this.cwmode]); return; }
        if (a.length !== 1 || ![0, 1, 2, 3].includes(a[0] as number)) { this.err(); return; }
        this.cwmode = a[0] as number; if (this.cwmode === 0 || this.cwmode === 2) this.offline(); this.ok(); return;
      case '+CWJAP': {
        if (q) { this.ok(this.wifi ? ['+CWJAP:"' + this.ssid + '"'] : ['No AP']); return; }
        const ssid = a[0];
        if (a.length < 2 || !str(ssid) || !str(a[1]) || !ssid.length || !(this.cwmode & 1)) { this.err(); return; }
        if (this.wifi) { this.offline(); this.send('WIFI DISCONNECT\r\n', 'WIFI DISCONNECT'); }
        this.later(s + ESP.wifiS, () => { this.send('WIFI CONNECTED\r\n', 'WIFI CONNECTED'); });
        this.later(s + ESP.wifiS + ESP.ipS, () => { this.wifi = true; this.ssid = ssid; this.send('WIFI GOT IP\r\n', 'WIFI GOT IP'); this.ok(); });
        return;
      }
      case '+CWQAP': this.offline(); this.ok(['WIFI DISCONNECT']); return;
      case '+CIFSR': this.ok([...(this.wifi ? ['+CIFSR:STAIP,"' + this.net.ip() + '"'] : []), '+CIFSR:STAMAC,"7c:df:a1:00:00:01"']); return;
    }
    if (cmd.startsWith('+MQTT')) this.mqtt(cmd, q, a, s);
    else if (cmd.startsWith('+CIP')) this.cip(cmd, q, a, s);
    else if (cmd.startsWith('+HTTPC')) this.httpc(cmd, q, a, s);
    else this.err();
  }

  // ---------------------------------------------------------------- MQTT
  private mqtt(cmd: string, q: boolean, a: Arg[], s: number): void {
    const [link, topic] = a;
    /** Topics dürfen im Modul höchstens 128 Bytes lang sein */
    const istTopic = (x: Arg): x is string => str(x) && x.length > 0 && bytes(x) <= 128;
    switch (cmd) {
      case '+MQTTUSERCFG':
        if (a.length !== 8 || link !== 0 || (a[1] !== 1 && a[1] !== 2) || !str(a[2]) || !a[2].length || !str(a[3]) || !str(a[4]) || bytes(a[3]) > 64 || bytes(a[4]) > 64 || this.host) { this.err(); return; }
        this.user = { id: a[2], user: a[3], pass: a[4], tls: a[1] === 2 }; this.ok(); return;
      case '+MQTTCONNCFG': {
        if (a.length !== 7 || link !== 0 || !this.user || this.host) { this.err(); return; }
        const [, ka, dis, wt, wm, wq, wr] = a;
        if (typeof ka !== 'number' || ka < 0 || ka > 7200 || (dis !== 0 && dis !== 1) || !str(wt) || !str(wm) || bytes(wt) > 128 || bytes(wm) > 128
          || typeof wq !== 'number' || wq < 0 || wq > 2 || (wr !== 0 && wr !== 1)) { this.err(); return; }
        this.conncfg = { ka: ka === 0 ? 120 : ka, ...(wt ? { will: { topic: wt, msg: wm, qos: wq, retain: wr === 1 } } : {}) };
        this.ok(); return;
      }
      case '+MQTTCONN': {
        const scheme = this.user?.tls ? 2 : 1;
        if (q) {
          const st = !this.user ? 0 : this.connected ? (this.subs.size ? 6 : 4) : this.host ? 3 : this.conncfg ? 2 : 1;
          this.ok([this.user ? '+MQTTCONN:0,' + st + ',' + scheme + ',"' + this.host + '","' + this.port + '","",' + (this.wieder || !this.host ? 1 : 0) : '+MQTTCONN:0,0,0,"","","",0']);
          return;
        }
        const host = a[1], port = a[2], wieder = a[3] === 1;
        if (a.length < 4 || link !== 0 || !str(host) || !host.length || bytes(host) > 128 || !isPort(port) || !this.user || !this.wifi || this.host) { this.err(); return; }
        this.net.mqttConnect(s, host, port, { ...this.user, ka: this.conncfg?.ka ?? 120, will: this.conncfg?.will }, this.reply((ok: boolean) => {
          if (!ok) { this.err(); return; }
          this.connected = true; this.host = host; this.port = port; this.wieder = wieder; this.versuch++; this.subs.clear(); this.sent();
          this.ok([this.verbunden()]);
        }));
        return;
      }
      case '+MQTTPUB': {
        const [, , msg, qos, ret] = a;
        if (a.length < 5 || link !== 0 || !istTopic(topic) || !str(msg) || typeof qos !== 'number' || qos < 0 || qos > 2 || (ret !== 0 && ret !== 1) || !this.connected) { this.err(); return; }
        this.net.mqttPublish(s, topic, msg, qos, ret === 1, this.reply((ok: boolean) => { if (ok) { this.sent(s); this.ok(); } else this.err(); }));
        return;
      }
      case '+MQTTSUB': {
        if (q) { this.ok([...this.subs.keys()].map((x) => '+MQTTSUB:0,6,"' + x + '",' + this.net.mqttQos(x))); return; }
        const qos = a[2];
        if (a.length < 3 || link !== 0 || !istTopic(topic) || typeof qos !== 'number' || qos < 0 || qos > 2 || !this.connected) { this.err(); return; }
        if (this.subs.size >= 10 && !this.subs.has(topic)) { this.err(); return; }
        // schon abonniert: Das Modul abonniert einfach noch einmal, gespeicherte Nachrichten kommen dann erneut
        this.net.mqttSubscribe(s, topic, qos, this.reply((ok: boolean) => { if (ok) { this.subs.set(topic, qos); this.sent(s); this.ok(); } else this.err(); }));
        return;
      }
      case '+MQTTUNSUB':
        if (a.length !== 2 || link !== 0 || !istTopic(topic) || !this.connected) { this.err(); return; }
        if (!this.subs.delete(topic)) { this.ok(['NO UNSUBSCRIBE']); return; }
        this.net.mqttUnsubscribe(s, topic, this.reply((ok: boolean) => { if (ok) { this.sent(s); this.ok(); } else this.err(); }));
        return;
      case '+MQTTCLEAN':
        if (a.length !== 1 || link !== 0) { this.err(); return; }
        if (this.connected || this.host) this.net.mqttClose(s);
        this.connected = false; this.user = null; this.conncfg = null; this.host = ''; this.subs.clear(); this.pingDue = Infinity;
        this.wieder = false; this.versuch++;
        this.ok(); return;
      default: this.err();
    }
  }
  private verbunden(): string { return '+MQTTCONNECTED:0,' + (this.user?.tls ? 2 : 1) + ',"' + this.host + '","' + this.port + '","",' + (this.wieder ? 1 : 0); }
  /** Das Modul hat ein Paket gesendet (Keepalive beginnt neu) */
  private sent(s = this.sec()): void { this.pingDue = this.connected ? this.cyc(s + (this.conncfg?.ka ?? 120)) : Infinity; this.plan(); }
  /** Broker weg; mit reconnect = 1 versucht es das Modul alle 10 s von selbst und abonniert danach wieder */
  mqttLost(): void {
    if (!this.connected) return;
    this.connected = false; this.pingDue = Infinity;
    this.send('+MQTTDISCONNECTED:0\r\n', '+MQTTDISCONNECTED:0');
    if (this.wieder) this.neuVerbinden(++this.versuch); else { this.host = ''; this.subs.clear(); }
  }
  private neuVerbinden(v: number): void {
    this.later(this.sec() + ESP.wiederS, () => {
      if (v !== this.versuch || !this.user || !this.wifi) { if (v === this.versuch && this.user) this.neuVerbinden(v); return; }
      this.net.mqttConnect(this.sec(), this.host, this.port, { ...this.user, ka: this.conncfg?.ka ?? 120, will: this.conncfg?.will }, this.reply((ok: boolean) => {
        if (v !== this.versuch) return;
        if (!ok) { this.neuVerbinden(v); return; }
        this.connected = true; this.sent();
        this.send(this.verbunden() + '\r\n', this.verbunden());
        for (const [t, q] of this.subs) this.net.mqttSubscribe(this.sec(), t, q, () => {});
      }));
    });
  }
  /** Nachricht vom Broker; was nicht in den Empfangspuffer passt, meldet das Modul in Teilen mit demselben Topic */
  mqttIn(topic: string, payload: string | Uint8Array): void {
    if (!this.connected || !this.power) return;
    const b = typeof payload === 'string' ? enc(payload) : Array.from(payload), n = 2 + bytes(topic);
    let i = 0, platz = Math.max(1, ESP.mqttBuf - 1 - remLen(n + b.length).length - n);
    do {
      const teil = b.slice(i, i + platz), kopf = '+MQTTSUBRECV:0,"' + topic + '",' + teil.length + ',';
      this.send([...enc(kopf), ...teil, 13, 10], kopf + utf8Text(String.fromCharCode(...teil)));
      i += platz; platz = ESP.mqttBuf;
    } while (i < b.length);
  }
  /** WLAN weg: alle Verbindungen fallen */
  private offline(): void {
    if (this.wifi) this.net.drop();
    this.mqttLost();
    for (const id of [...this.links.keys()]) this.closed(id);
    this.server = null; this.wifi = false;
  }

  // ---------------------------------------------------------------- TCP, UDP, Server
  private cip(cmd: string, q: boolean, a: Arg[], s: number): void {
    const pre = (id: number): string => (this.mux ? id + ',' : '');
    /** Verbindungsnummer vorn, nur bei AT+CIPMUX=1 */
    const id = this.mux ? a[0] : 0, r = this.mux ? a.slice(1) : a;
    const idOk = typeof id === 'number' && id >= 0 && id < ESP.links;
    switch (cmd) {
      case '+CIPMUX':
        if (q) { this.ok(['+CIPMUX:' + (this.mux ? 1 : 0)]); return; }
        if (a.length !== 1 || (a[0] !== 0 && a[0] !== 1) || (this.mux !== (a[0] === 1) && (this.links.size > 0 || this.server !== null))) { this.err(); return; }
        this.mux = a[0] === 1; this.ok(); return;
      case '+CIPSTART': {
        const [typ, host, port, local] = r, proto = ({ TCP: 'tcp', UDP: 'udp', SSL: 'ssl' } as Record<string, EspProto>)[String(typ)];
        if (!idOk || !proto || !str(host) || !host.length || bytes(host) > 64 || !isPort(port) || !this.wifi) { this.err(); return; }
        if (this.links.has(id)) { this.err(['ALREADY CONNECTED']); return; }
        this.links.set(id, 'opening');
        this.net.open(s, id, proto, host, port, proto === 'udp' && isPort(local) ? local : undefined, this.reply((ok: boolean) => {
          if (!ok) { this.links.delete(id); this.err(); return; }
          this.links.set(id, 'open');
          this.ok([pre(id) + 'CONNECT']);
        }));
        return;
      }
      case '+CIPSEND': {
        const n = r[0];
        if (!idOk || typeof n !== 'number' || n < 1 || n > 8192 || this.links.get(id) !== 'open') { this.err(); return; }
        this.prompt(n, (b) => {
          if (this.links.get(id) !== 'open') { this.err(); return; }
          this.benutzt(id);
          this.send('\r\nRecv ' + n + ' bytes\r\n', 'Recv ' + n + ' bytes');
          this.net.write(this.sec(), id, b, this.reply((ok: boolean) => this.done(ok ? 'SEND OK' : 'SEND FAIL')));
        });
        return;
      }
      case '+CIPCLOSE': {
        if (this.mux && a[0] === ESP.links) { for (const k of [...this.links.keys()]) this.trenne(k); this.ok(); return; }
        if (!idOk || !this.links.has(id)) { this.err(); return; }
        this.trenne(id, false);
        this.ok([pre(id) + 'CLOSED']); this.net.frei?.(); return;
      }
      case '+CIPSERVER': {
        if (q) { this.ok(['+CIPSERVER:' + (this.server === null ? 0 : '1,' + this.server + ',"TCP",0')]); return; }
        if (a[0] === 0) {
          this.server = null; this.net.listen(s, null, () => {});
          if (a[1] === 1) for (const k of [...this.links.keys()]) this.trenne(k);
          this.ok(); return;
        }
        const port = a[1] ?? 333;
        if (a[0] !== 1 || !isPort(port) || !this.mux || !this.wifi) { this.err(); return; }
        if (this.server === port) { this.ok(['no change']); return; }
        if (this.server !== null) { this.err(); return; }
        this.net.listen(s, port, this.reply((ok: boolean) => { if (!ok) { this.err(); return; } this.server = port; this.ok(); this.net.frei?.(); }));
        return;
      }
      case '+CIPSERVERMAXCONN':
        if (q) { this.ok(['+CIPSERVERMAXCONN:' + this.maxGaeste]); return; }
        if (a.length !== 1 || typeof a[0] !== 'number' || a[0] < 1 || a[0] > ESP.links || this.server !== null) { this.err(); return; }   // nur vor AT+CIPSERVER
        this.maxGaeste = a[0]; this.ok(); return;
      case '+CIPSTO':
        if (q) { this.ok(['+CIPSTO:' + this.sto]); return; }
        if (a.length !== 1 || typeof a[0] !== 'number' || a[0] < 0 || a[0] > 7200 || this.server === null) { this.err(); return; }
        this.sto = a[0]; this.wache(); this.ok(); return;
      case '+CIPRECVMODE':       // ältere Schreibweise für alle Verbindungen
      case '+CIPRECVTYPE': {
        if (q) { this.ok(Array.from({ length: ESP.links }, (_, k) => '+CIPRECVTYPE:' + k + ',' + (this.passiv[k] ? 1 : 0))); return; }
        const alle = cmd === '+CIPRECVMODE', k = alle ? ESP.links : this.mux ? a[0] : 0, m = alle ? a[0] : r[0];
        if ((alle ? a : r).length !== 1 || typeof k !== 'number' || k < 0 || k > ESP.links || (m !== 0 && m !== 1)) { this.err(); return; }
        for (let j = 0; j < ESP.links; j++) if (k === ESP.links || j === k) this.passiv[j] = m === 1;
        this.ok(); return;
      }
      case '+CIPRECVDATA': {
        const n = r[0], w = idOk ? this.wartet.get(id) : undefined;
        if (!idOk || r.length !== 1 || typeof n !== 'number' || n < 1 || !this.passiv[id] || !w?.b.length) { this.err(); return; }
        const teil = w.b.splice(0, n), kopf = '+CIPRECVDATA:' + teil.length + ',';
        this.send([...enc(kopf), ...teil], kopf + utf8Text(String.fromCharCode(...teil.slice(0, 200))).replace(/\r/g, '\\r').replace(/\n/g, '\\n') + (teil.length > 200 ? ' …' : ''));
        this.benutzt(id);
        this.ok();
        if (w.b.length) this.melde(id); else { this.wartet.delete(id); if (w.zu) this.closed(id); }
        return;
      }
      case '+CIPRECVLEN':
        if (!q) { this.err(); return; }
        this.ok(['+CIPRECVLEN:' + Array.from({ length: ESP.links }, (_, k) => (this.links.has(k) ? String(this.wartet.get(k)?.b.length ?? 0) : '')).join(',')]); return;
      case '+CIPDOMAIN': {
        const host = a[0];
        if (!str(host) || !host.length || !this.wifi) { this.err(); return; }
        this.net.resolve(s, host, this.reply((ip: string | null) => (ip ? this.ok(['+CIPDOMAIN:"' + ip + '"']) : this.err())));
        return;
      }
      default: this.err();
    }
  }
  /** Verbindung von hier aus beenden */
  private trenne(id: number, melden = true): void {
    this.net.close(id); this.wartet.delete(id);
    if (melden) this.closed(id); else { this.links.delete(id); this.gaeste.delete(id); this.wache(); }
  }
  private benutzt(id: number): void { if (this.gaeste.has(id)) { this.gaeste.set(id, this.sec()); this.wache(); } }
  /** Wer AT+CIPSTO lang nichts schickt und nichts bekommt, wird getrennt: nächster Termin */
  private wache(): void { this.stoDue = this.gaeste.size && this.sto ? this.cyc(Math.min(...this.gaeste.values()) + this.sto) : Infinity; this.plan(); }
  /** Ein Browser hat den Server angesprochen: niedrigste freie Verbindungsnummer oder null, wenn keine frei ist */
  incoming(): number | null {
    if (this.server === null || !this.power || this.gaeste.size >= this.maxGaeste) return null;
    for (let k = 0; k < ESP.links; k++) if (!this.links.has(k)) {
      this.links.set(k, 'open'); this.gaeste.set(k, this.sec()); this.wache();
      this.send(k + ',CONNECT\r\n', k + ',CONNECT'); return k;
    }
    return null;
  }
  /** passiver Empfang: so viele Bytes liegen bereit */
  private melde(id: number): void { const l = '+IPD,' + (this.mux ? id + ',' : '') + this.wartet.get(id)!.b.length; this.send('\r\n' + l + '\r\n', l); }
  /** Daten von der Gegenstelle */
  dataIn(id: number, b: Uint8Array): void {
    if (!this.links.has(id)) return;
    this.benutzt(id);
    if (!this.passiv[id]) { this.send('\r\n'); this.data('+IPD,' + (this.mux ? id + ',' : ''), ':', b); return; }
    const w = this.wartet.get(id);
    if (w) { for (const x of b) w.b.push(x); return; }        // die nächste Meldung kommt erst, wenn etwas abgeholt ist
    this.wartet.set(id, { b: Array.from(b), zu: false });
    this.melde(id);
  }
  /** Nimmt das Modul gerade nichts mehr an? Passiver Empfang: Fenster von 5760 Bytes voll; sonst kommt die UART nicht nach (½ s Rückstand).
   *  Ohne diese Bremse lief der Speicher voll, z. B. mit einem Abo auf # an einem öffentlichen Broker (0.35.0). */
  voll(id = -1): boolean { return this.passiv[id] ? (this.wartet.get(id)?.b.length ?? 0) >= 5760 : this.outBusy - this.o.now() > this.o.clockHz / 2; }
  /** Gegenstelle hat die Verbindung beendet; bei passivem Empfang meldet das Modul es erst, wenn alles abgeholt ist */
  closed(id: number): void {
    const w = this.wartet.get(id);
    if (w?.b.length) { w.zu = true; return; }
    if (!this.links.delete(id)) return;
    this.gaeste.delete(id); this.wartet.delete(id); this.wache();
    const l = (this.mux ? id + ',' : '') + 'CLOSED';
    this.send(l + '\r\n', l);
    this.net.frei?.();
  }

  // ---------------------------------------------------------------- HTTP
  private httpc(cmd: string, q: boolean, a: Arg[], s: number): void {
    const url = (x: Arg): x is string => str(x) && /^https?:\/\/[^\s/]+/i.test(x);
    // Auch bei einem Fehler wie 404 kommt zuerst der Text der Antwort und danach ERROR
    const run = (req: EspHttp, ok: string, bad: string): void => this.net.http(this.sec(), req, this.reply((body: Uint8Array | null, gut: boolean) => {
      if (body) this.data(cmd + ':', ',', body);
      this.done(body && gut ? ok : bad);
    }));
    if (q || !this.wifi) { this.err(); return; }
    if (cmd === '+HTTPCLIENT') {
      const method = [, 'HEAD', 'GET', 'POST', 'PUT', 'DELETE'][Number(a[0])], art = ['application/x-www-form-urlencoded', 'application/json', 'multipart/form-data', 'text/xml'][Number(a[1])];
      const tls = a[5] === 2, u = url(a[2]) ? a[2] : str(a[3]) && a[3].length ? (tls ? 'https://' : 'http://') + a[3] + (str(a[4]) ? a[4] : '/') : null;
      const mitDaten = method === 'POST' || method === 'PUT';
      if (!method || !art || !u || a.length < 6 || (a[5] !== undefined && a[5] !== 1 && a[5] !== 2) || (u.startsWith('https') && !tls)) { this.err(); return; }
      const rest = a.slice(6), body = mitDaten && str(rest[0]) ? String(rest.shift()) : '';
      run({ method, url: u, body, headers: [...(mitDaten ? [['Content-Type', art] as [string, string]] : []), ...rest.filter(str).map(kopf)] }, 'OK', 'ERROR');
    } else if (cmd === '+HTTPCGET') {
      if (!url(a[0])) { this.err(); return; }
      run({ method: 'GET', url: a[0], body: '', headers: [] }, 'OK', 'ERROR');
    } else if (cmd === '+HTTPCPOST') {
      const u = a[0], n = a[1], h = a.slice(3).filter(str).map(kopf);
      if (!url(u) || typeof n !== 'number' || n < 1 || n > 8192) { this.err(); return; }
      this.prompt(n, (b) => run({ method: 'POST', url: u, body: utf8Text(String.fromCharCode(...b)), headers: h.some(([k]) => /^content-type$/i.test(k)) ? h : [['Content-Type', 'application/x-www-form-urlencoded'], ...h] }, 'SEND OK', 'SEND FAIL'));
    } else this.err();
  }

  // ---------------------------------------------------------------- Ablauf
  private plan(): void {
    this.due = Math.min(
      this.outAt < this.outEdges.length ? this.outEdges[this.outAt][0] : Infinity,
      this.rxStart !== null ? Math.ceil(this.rxStart + 9.5 * this.bitC) + 1 : Infinity,
      this.acts.length ? this.acts[0].at : Infinity,
      this.pingDue, this.stoDue,
    );
    this.o.planned();
  }
  tick(): void {
    const n = this.o.now();
    for (let guard = 0; guard < 10000; guard++) {
      let did = false;
      while (this.outAt < this.outEdges.length && this.outEdges[this.outAt][0] <= n) {
        const v = this.outEdges[this.outAt++][1];
        if (v !== this.outLevel) { this.outLevel = v; this.o.drive(v); }
        did = true;
      }
      if (this.outAt && this.outAt >= this.outEdges.length) { this.outEdges = []; this.outAt = 0; }
      if (this.rxStart !== null && n >= this.rxStart + 9.5 * this.bitC) { this.finishByte(); did = true; }
      if (this.acts.length && this.acts[0].at <= n) { this.acts.shift()!.fn(); did = true; }
      if (n >= this.pingDue) { const s = this.sec(this.pingDue); this.net.mqttPing(s); this.sent(s); did = true; }
      if (n >= this.stoDue) { this.stoDue = Infinity; for (const [k, t] of [...this.gaeste]) if (this.sec() - t >= this.sto - 1e-6) this.trenne(k); this.wache(); did = true; }
      if (!did) break;
    }
    this.plan();
  }
  /** Zeichen einer angefangenen Zeile, die schon länger auf CR LF wartet (sonst leer) */
  waiting(): string {
    return this.rxBuf && this.o.now() - this.rxBufAt > 0.5 * this.o.clockHz ? utf8Text(this.rxBuf).replace(/\r/g, '\\r').replace(/\n/g, '\\n') : '';
  }
}
const kopf = (h: string): [string, string] => { const i = h.indexOf(':'); return i < 0 ? [h.trim(), ''] : [h.slice(0, i).trim(), h.slice(i + 1).trim()]; };
