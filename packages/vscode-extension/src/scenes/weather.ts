/**
 * Szene „Wetterstation mit MQTT (UART + WLAN-Modul)“ (seit 0.16.0): Umwelt-Modell für den Simulator (ohne DOM).
 *
 * Pins (UM2953 Tab. 11/12, DS13867; UART wie Formelsammlung, `Uart Serial1(PB7, PB6)` im neuen STM32duino-Kern):
 *   TEMPERATUR   PA0  (A0)  TMP36 (Analog Devices): U = 0,5 V + 10 mV/°C · T
 *   HELLIGKEIT   PA1  (A1)  Lichtsensor im Spannungsteiler, 0 … 3,3 V ≙ 0 … 100 %
 *   WIND         PC7  (D9)  Anemometer, Reedkontakt gegen GND: je Umdrehung eine halbe Umdrehung geschlossen (LOW),
 *                           1 Umdrehung/s ≙ 2,4 km/h (SparkFun Weather Meter Kit SEN-15901) → braucht INPUT_PULLUP
 *   REGEN        PA10 (D2)  Regenwippe, Reedkontakt gegen GND, je Kippen 50 ms geschlossen, 1 Kippen ≙ 0,2794 mm
 *   WLAN TX      PB6  (D1)  USART1_TX des Controllers → RX des WLAN-Moduls (Szene dekodiert die Flanken)
 *   WLAN RX      PB7  (D0)  TX des WLAN-Moduls → USART1_RX des Controllers (Szene treibt den Pegel)
 *
 * WLAN-Modul: ESP-01S (ESP8266) mit ESP-AT-Firmware, 115200 Baud 8N1. Befehle enden mit CR LF; Echo ist an (ATE0/ATE1).
 * Antworten: Echo der Zeile, dann „\r\nOK\r\n“ bzw. „\r\nERROR\r\n“. Umgesetzt (Syntax nach docs.espressif.com,
 * „MQTT AT Commands“): AT, ATE0/1, AT+RST, AT+GMR, AT+CWMODE, AT+CWJAP, AT+CWQAP, AT+MQTTUSERCFG, AT+MQTTCONNCFG,
 * AT+MQTTCONN(?), AT+MQTTPUB, AT+MQTTSUB(?), AT+MQTTUNSUB, AT+MQTTCLEAN; Meldungen WIFI CONNECTED, WIFI GOT IP,
 * +MQTTCONNECTED, +MQTTSUBRECV, ready. Das Modul arbeitet eine Zeile nach der anderen ab (weitere warten).
 * Broker (scenes/mqtt-broker.ts) und zwei Clients (Anzeige im Haus, App) laufen in der Szene. Netzlaufzeit je Paket 4 ms.
 * Keepalive: das Modul sendet PINGREQ, wenn es Keepalive Sekunden lang nichts gesendet hat; der Broker trennt nach 1,5 ×
 * Keepalive ohne Paket und sendet den Last Will. „WLAN-Modul stromlos“ (sceneCmd moduleOff): Modul schweigt sofort.
 *
 * Jede Flanke an PC7, PA10 und PB7 ist ein eigenes Szenen-Ereignis (`due`, Regel 0.8.1). Zeit nur aus cpu.cycles.
 *
 * NICHT modelliert: WLAN-Suche/Fehler beim Verbinden (jede SSID klappt), TLS/WebSocket (scheme ≠ 1 → ERROR), Benutzer/
 * Passwort am Broker, „busy p…“ (Zeilen warten stattdessen), AT+MQTTPUBRAW, lange Nachrichten in mehreren
 * +MQTTSUBRECV, automatisches Wiederverbinden, Pegel der Leitung bei stromlosem Modul (bleibt HIGH), Bootmeldungen mit
 * 74880 Baud, Prellen der Reedkontakte, Trägheit des Anemometers, Eigenerwärmung/Toleranz des TMP36.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import { MqttBroker, BROKER, type MqttPacketLog, type MqttClientView, type MqttSubView, type MqttRetainView } from './mqtt-broker.ts';

export const WEATHER = {
  temp: { pin: 'PA0', arduino: 'A0', part: 'TMP36' },
  light: { pin: 'PA1', arduino: 'A1', part: 'Lichtsensor' },
  wind: { pin: 'PC7', arduino: 'D9', part: 'Anemometer' },
  rain: { pin: 'PA10', arduino: 'D2', part: 'Regenwippe' },
  tx: { pin: 'PB6', arduino: 'D1', fn: 'USART1_TX' },
  rx: { pin: 'PB7', arduino: 'D0', fn: 'USART1_RX' },
  module: 'ESP-01S (ESP-AT)', baud: 115200, vcc: 3.3,
  broker: { ip: '192.168.1.10', port: 1883, name: 'Broker (Mosquitto)' },
  kmhPerHz: 2.4, mmPerTip: 0.2794, tipLowMs: 50,
  temp0: 12, light0: 60, wind0: 14, rain0: 0,
  /** Regen: Kippen je Minute für „kein / Regen / Starkregen“ (zeitgerafft, damit man etwas sieht) */
  rainRates: [0, 6, 30] as readonly number[],
  /** Netzlaufzeit je Paket (s), Antwortzeit des Moduls auf einen einfachen Befehl (s) */
  net: 0.004, cmdS: 0.002,
  /** WLAN: Zeit bis WIFI CONNECTED und bis WIFI GOT IP (s) */
  wifiS: 1.2, ipS: 0.4,
  clients: [
    { id: 'wetterstation', name: 'Wetterstation', role: 'NUCLEO + WLAN-Modul (dein Sketch)' },
    { id: 'anzeige', name: 'Anzeige im Haus', role: 'abonniert wetter/#' },
    { id: 'app', name: 'App', role: 'abonniert wetter/#, sendet wetter/intervall' },
  ],
  ival0: 10, sturmKmh: 60,
} as const;

export interface AtLine { seq: number; t: number; dir: 'tx' | 'rx'; text: string }
export interface WeatherView {
  id: 'weather';
  t: number;
  temp: number; light: number; wind: number; rain: number; rainTips: number;
  windLevel: boolean;
  power: boolean; wifi: boolean; connected: boolean; echo: boolean;
  /** Zeichen einer angefangenen Zeile, die schon länger auf CR LF wartet (sonst leer) */
  waiting: string;
  /** Rahmenfehler beim Empfang (falsche Baudrate) */
  framing: number;
  at: AtLine[];
  lastPkt: string;
  interval: number | null;
  display: { online: boolean | null; vals: Record<string, string> };
  app: { online: boolean | null; vals: Record<string, string>; warnung: string; intervall: string };
  broker: { online: number; clients: number; subs: number; retained: number };
  mqtt: { t: number; clients: MqttClientView[]; subs: MqttSubView[]; retained: MqttRetainView[]; packets: MqttPacketLog[]; at: AtLine[] };
}

interface Act { at: number; fn: () => void; mod: boolean }
const STA = 'wetterstation';

/** Werte einer AT-Befehlszeile zerlegen: Zahlen und "Texte" mit \-Escapes, durch Kommas getrennt. */
export function atArgs(s: string): Array<string | number> | null {
  const out: Array<string | number> = [];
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
      if (!/^-?\d+$/.test(raw)) return null;
      out.push(Number(raw)); i = j;
    }
    if (i >= s.length) break;
    if (s[i] !== ',') return null;
    i++;
  }
  return out;
}

/** Empfangene Bytes (je Zeichen eins) als UTF-8-Text; ungültige Folgen bleiben, wie sie sind (bis 0.26.0 wurde aus „°C“ „Â°C“) */
function utf8Text(bin: string): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } catch { return bin; }
}

export class WeatherScene implements SimScene {
  readonly sceneId = 'weather' as const;
  readonly ownedPins: readonly string[] = [WEATHER.wind.pin, WEATHER.rain.pin, WEATHER.rx.pin];
  readonly watchPins: readonly string[] = [WEATHER.tx.pin];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly bitC: number;
  // Umwelt
  private temp: number = WEATHER.temp0;
  private light: number = WEATHER.light0;
  private wind: number = WEATHER.wind0;
  private rainRate = 0;
  private windLevel = true;
  private windDue = Infinity;
  private rainTips = 0;
  private rainDue = Infinity;
  private rainUpDue = Infinity;
  // UART Empfang (PB6)
  private txLine = false;
  private rxStart: number | null = null;
  private rxEdges: Array<[number, boolean]> = [];
  private rxLevelBefore = true;
  private rxBuf = '';
  private rxBufAt = 0;
  private framing = 0;
  // UART Senden (PB7)
  private outEdges: Array<[number, boolean]> = [];
  private outBusy = 0;
  private outLevel = true;
  // Modul
  private power = true;
  private echo = true;
  private busy = false;
  private lines: string[] = [];
  private cwmode = 1;
  private wifi = false;
  private user: { id: string } | null = null;
  private conncfg: { ka: number; clean: boolean; will?: { topic: string; msg: string; qos: number; retain: boolean } } | null = null;
  private connected = false;
  private host = '';
  private subs: string[] = [];
  private lastSent = 0;
  private pingDue = Infinity;
  // Broker und Clients
  private broker = new MqttBroker();
  private acts: Act[] = [];
  private at: AtLine[] = [];
  private atSeq = 0;
  private lastPkt = '';
  private interval: number | null = null;
  private disp = { online: null as boolean | null, vals: {} as Record<string, string> };
  private appV = { online: null as boolean | null, vals: {} as Record<string, string>, warnung: '', intervall: String(WEATHER.ival0) };
  private clientPing = Infinity;
  private t0 = 0;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
    this.bitC = opts.clockHz / WEATHER.baud;
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  private sec(c: number): number { return c / this.clockHz; }
  private cyc(s: number): number { return Math.round(s * this.clockHz); }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    const c = this.now();
    this.t0 = c;
    this.windLevel = true; this.rainTips = 0; this.rainUpDue = Infinity;
    this.io?.drive(WEATHER.wind.pin, null); this.io?.drive(WEATHER.rain.pin, null);
    this.planWind(c); this.planRain(c);
    this.txLine = false; this.rxStart = null; this.rxEdges = []; this.rxBuf = ''; this.framing = 0;
    this.outEdges = []; this.outBusy = c; this.outLevel = true; this.io?.drive(WEATHER.rx.pin, true);
    this.acts = []; this.at = []; this.atSeq = 0; this.lastPkt = ''; this.interval = null;
    this.moduleReset(true);
    this.broker = new MqttBroker();
    this.broker.dt = WEATHER.net;
    this.broker.onDeliver = (to, topic, payload, _qos, _retain, t) => this.later(t, () => this.delivered(to, topic, payload), false);
    this.disp = { online: null, vals: {} };
    this.appV = { online: null, vals: {}, warnung: '', intervall: String(WEATHER.ival0) };
    // Anzeige und App verbinden sich gleich zu Beginn; die App legt das Messintervall als Retain-Nachricht ab.
    const s0 = this.sec(c);
    let t = this.broker.connect(s0 + 0.05, 'anzeige', 'Anzeige im Haus', 'Client', 60);
    t = this.broker.subscribe(t + 0.01, 'anzeige', [['wetter/#', 1]]);
    t = this.broker.connect(t + 0.05, 'app', 'App', 'Client', 60);
    t = this.broker.subscribe(t + 0.01, 'app', [['wetter/#', 1]]);
    this.broker.publish(t + 0.05, 'app', 'wetter/intervall', String(WEATHER.ival0), 2, true);
    this.clientPing = s0 + 60;
    this.plan();
  }

  private moduleReset(on: boolean): void {
    this.power = on; this.echo = true; this.busy = false; this.lines = []; this.cwmode = 1; this.wifi = false;
    this.user = null; this.conncfg = null; this.connected = false; this.host = ''; this.subs = []; this.pingDue = Infinity;
    this.rxBuf = '';
  }

  command(cmd: SceneCmd): boolean {
    const c = this.now();
    if (cmd === 'moduleOff') {
      if (!this.power) return true;
      this.moduleReset(false);
      this.outEdges = []; this.outLevel = true; this.io?.drive(WEATHER.rx.pin, true);
      this.acts = this.acts.filter((a) => !a.mod);
      this.plan();
      return true;
    }
    if (cmd === 'moduleOn') {
      if (this.power) return true;
      this.moduleReset(true);
      this.outBusy = c;
      this.later(this.sec(c) + 0.3, () => this.send('\r\nready\r\n', 'ready'));
      this.plan();
      return true;
    }
    return false;
  }

  param(name: string, value: number, cycle: number): boolean {
    const c = Math.max(cycle, this.now());
    if (name === 'temp') { this.temp = Math.max(-40, Math.min(60, value)); return true; }
    if (name === 'light') { this.light = Math.max(0, Math.min(100, value)); return true; }
    if (name === 'wind') { this.wind = Math.max(0, Math.min(150, value)); this.planWind(c); this.plan(); return true; }
    if (name === 'rain') { this.rainRate = Math.max(0, value); this.planRain(c); this.plan(); return true; }
    if (name === 'ival') {
      const v = Math.round(value);
      this.appV.intervall = String(v);
      this.broker.publish(this.sec(c) + 0.01, 'app', 'wetter/intervall', String(v), 2, true);
      this.plan();
      return true;
    }
    return false;
  }

  analogVoltage(pin: string): number | null {
    if (pin === WEATHER.temp.pin) return Math.max(0, Math.min(WEATHER.vcc, 0.5 + 0.01 * this.temp));
    if (pin === WEATHER.light.pin) return (WEATHER.vcc * this.light) / 100;
    return null;
  }

  // ---------------------------------------------------------------- Sensoren
  private planWind(c: number): void {
    const f = this.wind / WEATHER.kmhPerHz;
    this.windDue = f < 0.05 ? Infinity : c + Math.max(1, Math.round(this.clockHz / (2 * f)));
  }
  private planRain(c: number): void {
    this.rainDue = this.rainRate > 0 ? c + Math.round((60 / this.rainRate) * this.clockHz) : Infinity;
  }

  // ---------------------------------------------------------------- UART
  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (pin !== WEATHER.tx.pin) return;
    const prev = this.txLine;
    this.txLine = level;
    if (this.rxStart !== null) { this.rxEdges.push([cycle, level]); return; }
    if (prev && !level) { this.rxStart = cycle; this.rxEdges = []; this.rxLevelBefore = false; this.plan(); }
  }
  /** Pegel an PB6 zum Zyklus c innerhalb des laufenden Bytes */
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
    else if (this.power) this.byteIn(b);
    let lv = stop;
    for (const [ec, v] of rest) {
      if (this.rxStart === null && lv && !v) { this.rxStart = ec; this.rxEdges = []; }
      else if (this.rxStart !== null) this.rxEdges.push([ec, v]);
      lv = v;
    }
  }
  private byteIn(b: number): void {
    const ch = String.fromCharCode(b);
    if (!this.rxBuf) this.rxBufAt = this.now();
    this.rxBuf += ch;
    if (this.rxBuf.length > 300) this.rxBuf = this.rxBuf.slice(-300);
    if (this.rxBuf.endsWith('\r\n')) {
      const line = utf8Text(this.rxBuf.slice(0, -2));
      this.rxBuf = '';
      if (line.length) { this.log('tx', line); this.lines.push(line); this.nextLine(); }
    }
  }
  /** Text an PB7 senden (hinter allem, was schon in der Leitung steht); `logText` erscheint im AT-Protokoll */
  private send(text: string, logText?: string | string[]): void {
    if (!this.power) return;
    const c = Math.max(this.now(), this.outBusy);
    let s = c + this.bitC;
    for (const b of new TextEncoder().encode(text)) {      // UTF-8 wie auf der Leitung: „°“ sind zwei Bytes
      const ed: Array<[number, boolean]> = [[s, false]];
      for (let j = 0; j < 8; j++) ed.push([s + (j + 1) * this.bitC, ((b >> j) & 1) !== 0]);
      ed.push([s + 9 * this.bitC, true]);
      for (const [ec, v] of ed) this.outEdges.push([Math.round(ec), v]);
      s += 10 * this.bitC;
    }
    this.outBusy = Math.round(s);
    if (logText !== undefined) (Array.isArray(logText) ? logText : [logText]).forEach((l) => this.log('rx', l, c));
    this.plan();
  }
  private log(dir: 'tx' | 'rx', text: string, c = this.now()): void {
    this.at.push({ seq: ++this.atSeq, t: this.sec(c), dir, text });
    if (this.at.length > 300) this.at.shift();
  }

  // ---------------------------------------------------------------- AT-Befehle
  /** Aktion zum Zeitpunkt s; `mod` = gehört zum WLAN-Modul (fällt weg, wenn es stromlos wird) */
  private later(s: number, fn: () => void, mod = true): void {
    this.acts.push({ at: Math.max(this.now(), this.cyc(s)), fn, mod });
    this.acts.sort((a, b) => a.at - b.at);
    this.plan();
  }
  private nextLine(): void {
    if (this.busy || !this.lines.length) return;
    const line = this.lines.shift()!;
    this.busy = true;
    if (this.echo) this.send(line + '\r\n');
    this.later(this.sec(this.now()) + WEATHER.cmdS, () => this.exec(line));
  }
  private done(text: string | null, extra: string[] = []): void {
    const body = extra.map((l) => l + '\r\n').join('') + (text ? '\r\n' + text + '\r\n' : '');
    if (body) this.send(body, [...extra, ...(text ? [text] : [])]);
    this.busy = false;
    this.nextLine();
  }
  private ok(extra: string[] = []): void { this.done('OK', extra); }
  private err(): void { this.done('ERROR'); }

  private exec(line: string): void {
    const s = this.sec(this.now());
    if (line === 'ATE0') { this.echo = false; this.ok(); return; }      // bis 0.26.0 kam ERROR, das Echo blieb an
    if (line === 'ATE1') { this.echo = true; this.ok(); return; }
    const m = /^AT(\+[A-Z]+)?(\?|=(.*))?$/.exec(line);
    if (!m) { this.err(); return; }
    const cmd = m[1] ?? '', q = m[2] === '?', a = m[3] !== undefined ? atArgs(m[3]) : [];
    if (!a) { this.err(); return; }
    switch (cmd) {
      case '': if (q || a.length) this.err(); else this.ok(); return;
      case '+RST':
        this.ok();
        this.later(s + 0.3, () => { const keep = this.power; this.moduleReset(keep); this.send('\r\nready\r\n', 'ready'); });
        return;
      case '+GMR': this.ok(['AT version:2.2.0.0 (ESP8266, Simulation in ELAM)']); return;
      case '+CWMODE':
        if (q) { this.ok(['+CWMODE:' + this.cwmode]); return; }
        if (a.length !== 1 || ![0, 1, 2, 3].includes(a[0] as number)) { this.err(); return; }
        this.cwmode = a[0] as number; if (this.cwmode === 0 || this.cwmode === 2) this.wifi = false; this.ok(); return;
      case '+CWJAP': {
        if (q) { this.ok(this.wifi ? ['+CWJAP:"Schule"'] : ['No AP']); return; }
        if (a.length < 2 || typeof a[0] !== 'string' || typeof a[1] !== 'string' || !(a[0] as string).length || !(this.cwmode & 1)) { this.err(); return; }
        if (this.wifi) { this.wifi = false; this.send('WIFI DISCONNECT\r\n', 'WIFI DISCONNECT'); }
        this.later(s + WEATHER.wifiS, () => { this.send('WIFI CONNECTED\r\n', 'WIFI CONNECTED'); });
        this.later(s + WEATHER.wifiS + WEATHER.ipS, () => { this.wifi = true; this.send('WIFI GOT IP\r\n', 'WIFI GOT IP'); this.ok(); });
        return;
      }
      case '+CWQAP':
        if (this.connected) this.lostConn();
        this.wifi = false; this.ok(['WIFI DISCONNECT']); return;
      case '+MQTTUSERCFG':
        if (a.length !== 8 || a[0] !== 0 || a[1] !== 1 || typeof a[2] !== 'string' || !(a[2] as string).length || this.connected) { this.err(); return; }
        this.user = { id: a[2] as string }; this.ok(); return;
      case '+MQTTCONNCFG': {
        if (a.length !== 7 || a[0] !== 0 || !this.user || this.connected) { this.err(); return; }
        const [, ka, dis, wt, wm, wq, wr] = a;
        if (typeof ka !== 'number' || ka < 0 || ka > 7200 || (dis !== 0 && dis !== 1) || typeof wt !== 'string' || typeof wm !== 'string'
          || typeof wq !== 'number' || wq < 0 || wq > 2 || (wr !== 0 && wr !== 1)) { this.err(); return; }
        this.conncfg = { ka: ka === 0 ? 120 : ka, clean: dis === 0, ...(wt ? { will: { topic: wt, msg: wm, qos: wq, retain: wr === 1 } } : {}) };
        this.ok(); return;
      }
      case '+MQTTCONN': {
        if (q) {
          const st = !this.user ? 0 : this.connected ? (this.subs.length ? 6 : 4) : this.conncfg ? 2 : 1;
          this.ok([this.user ? '+MQTTCONN:0,' + st + ',1,"' + this.host + '","' + WEATHER.broker.port + '","",1' : '+MQTTCONN:0,0,0,"","","",0']);
          return;
        }
        if (a.length < 4 || a[0] !== 0 || typeof a[1] !== 'string' || typeof a[2] !== 'number' || !this.user || !this.wifi || this.connected) { this.err(); return; }
        if (a[1] !== WEATHER.broker.ip || a[2] !== WEATHER.broker.port) { this.later(s + 3, () => this.err()); return; }   // kein Broker dort
        const cfg = this.conncfg ?? { ka: 120, clean: true };
        const t = this.broker.connect(s + WEATHER.net, STA, 'Wetterstation', 'NUCLEO', cfg.ka, cfg.will);
        this.lastPkt = 'CONNECT';
        this.later(t, () => {
          this.connected = true; this.host = a[1] as string; this.subs = []; this.sent(t);
          this.ok(['+MQTTCONNECTED:0,1,"' + this.host + '",' + WEATHER.broker.port + ',"",' + a[3]]);
        });
        return;
      }
      case '+MQTTPUB': {
        if (a.length < 5 || a[0] !== 0 || typeof a[1] !== 'string' || typeof a[2] !== 'string' || typeof a[3] !== 'number' || a[3] < 0 || a[3] > 2
          || (a[4] !== 0 && a[4] !== 1) || !this.connected || !(a[1] as string).length) { this.err(); return; }
        const t = this.broker.publish(s + WEATHER.net, STA, a[1] as string, a[2] as string, a[3] as number, a[4] === 1);
        this.lastPkt = 'PUBLISH ' + a[1];
        const qos = a[3] as number;
        // OK, sobald die Veröffentlichung beim Broker abgeschlossen ist (QoS 0 sofort, sonst nach der Quittung)
        const doneAt = qos === 0 ? s + WEATHER.net : qos === 1 ? s + 3 * WEATHER.net : s + 5 * WEATHER.net;
        this.later(Math.min(doneAt, t), () => { this.sent(s); this.ok(); });
        return;
      }
      case '+MQTTSUB': {
        if (q) { this.ok(this.subs.map((x) => '+MQTTSUB:0,6,"' + x + '",' + (this.broker.subs.find((b) => b.client === STA && b.filter === x)?.qos ?? 0))); return; }
        if (a.length < 3 || a[0] !== 0 || typeof a[1] !== 'string' || typeof a[2] !== 'number' || a[2] < 0 || a[2] > 2 || !this.connected) { this.err(); return; }
        if (this.subs.includes(a[1] as string)) { this.done(null, ['ALREADY SUBSCRIBE']); return; }
        if (this.subs.length >= 10) { this.err(); return; }
        this.subs.push(a[1] as string);
        const ackAt = s + 3 * WEATHER.net;
        this.broker.subscribe(s + WEATHER.net, STA, [[a[1] as string, a[2] as number]]);
        this.lastPkt = 'SUBSCRIBE ' + a[1];
        this.later(ackAt, () => { this.sent(s); this.ok(); });
        return;
      }
      case '+MQTTUNSUB': {
        if (a.length !== 2 || a[0] !== 0 || typeof a[1] !== 'string' || !this.connected) { this.err(); return; }
        if (!this.subs.includes(a[1] as string)) { this.done(null, ['NO UNSUBSCRIBE']); return; }
        this.subs = this.subs.filter((x) => x !== a[1]);
        const t = this.broker.unsubscribe(s + WEATHER.net, STA, a[1] as string);
        this.later(t, () => { this.sent(s); this.ok(); });
        return;
      }
      case '+MQTTCLEAN':
        if (a.length !== 1 || a[0] !== 0) { this.err(); return; }
        if (this.connected) { this.broker.disconnect(s + WEATHER.net, STA); this.lastPkt = 'DISCONNECT'; }
        this.connected = false; this.user = null; this.conncfg = null; this.subs = []; this.pingDue = Infinity;
        this.ok(); return;
      default: this.err();
    }
  }
  /** Das Modul hat ein Paket gesendet (Keepalive beginnt neu) */
  private sent(s: number): void {
    this.lastSent = s;
    const ka = this.conncfg?.ka ?? 120;
    this.pingDue = this.connected ? this.cyc(s + ka) : Infinity;
  }
  private lostConn(): void {
    this.connected = false; this.subs = []; this.pingDue = Infinity;
    this.send('+MQTTDISCONNECTED:0\r\n', '+MQTTDISCONNECTED:0');
  }
  private delivered(to: string, topic: string, payload: string): void {
    if (to === STA) {
      if (!this.connected || !this.power) return;
      const l = '+MQTTSUBRECV:0,"' + topic + '",' + new TextEncoder().encode(payload).length + ',' + payload;
      this.send(l + '\r\n', l);
      if (topic === 'wetter/intervall') this.interval = Number(payload);
      return;
    }
    const k = topic.startsWith('wetter/') ? topic.slice(7) : topic;
    const tgt = to === 'anzeige' ? this.disp : to === 'app' ? this.appV : null;
    if (!tgt) return;
    if (k === 'status') tgt.online = payload === 'online';
    else if (k === 'warnung') { if (tgt === this.appV) this.appV.warnung = payload; }
    else if (k === 'intervall') { if (tgt === this.appV) this.appV.intervall = payload; }
    else tgt.vals[k] = payload;
  }

  // ---------------------------------------------------------------- Ablauf
  private plan(): void {
    const s = this.broker.nextTimeout();
    this.due = Math.min(
      this.windDue, this.rainDue, this.rainUpDue,
      this.outEdges.length ? this.outEdges[0][0] : Infinity,
      this.rxStart !== null ? Math.ceil(this.rxStart + 9.5 * this.bitC) + 1 : Infinity,
      this.acts.length ? this.acts[0].at : Infinity,
      this.pingDue,
      Number.isFinite(s) ? this.cyc(s) + 1 : Infinity,
      this.cyc(this.clientPing),
    );
  }

  tick(): void {
    const n = this.now();
    for (let guard = 0; guard < 10000; guard++) {
      let did = false;
      if (n >= this.windDue) {
        this.windLevel = !this.windLevel;
        this.io?.drive(WEATHER.wind.pin, this.windLevel ? null : false);
        this.planWind(this.windDue); did = true;
      }
      if (n >= this.rainDue) {
        this.rainTips++; this.io?.drive(WEATHER.rain.pin, false);
        this.rainUpDue = this.rainDue + Math.round((WEATHER.tipLowMs / 1000) * this.clockHz);
        this.planRain(this.rainDue); did = true;
      }
      if (n >= this.rainUpDue) { this.io?.drive(WEATHER.rain.pin, null); this.rainUpDue = Infinity; did = true; }
      while (this.outEdges.length && this.outEdges[0][0] <= n) {
        const [, v] = this.outEdges.shift()!;
        if (v !== this.outLevel) { this.outLevel = v; this.io?.drive(WEATHER.rx.pin, v); }
        did = true;
      }
      if (this.rxStart !== null && n >= this.rxStart + 9.5 * this.bitC) { this.finishByte(); did = true; }
      if (this.acts.length && this.acts[0].at <= n) { const a = this.acts.shift()!; a.fn(); did = true; }
      if (n >= this.pingDue) {
        const s = this.sec(this.pingDue);
        this.broker.ping(s, STA); this.lastPkt = 'PINGREQ'; this.sent(s); did = true;
      }
      if (n >= this.cyc(this.clientPing)) {
        const s = this.clientPing;
        this.broker.ping(s, 'anzeige'); this.broker.ping(s + 0.02, 'app'); this.clientPing = s + 60; did = true;
      }
      const to = this.broker.nextTimeout();
      if (Number.isFinite(to) && n >= this.cyc(to)) { this.broker.check(this.sec(n)); did = true; }
      if (!did) break;
    }
    this.plan();
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  view(): WeatherView {
    const c = this.now(), s = this.sec(c);
    const m = this.broker.view(s);
    const at = this.at.filter((x) => x.t <= s + 1e-9);
    const waiting = this.rxBuf && c - this.rxBufAt > 0.5 * this.clockHz ? utf8Text(this.rxBuf).replace(/\r/g, '\\r').replace(/\n/g, '\\n') : '';
    return {
      id: 'weather', t: s,
      temp: this.temp, light: this.light, wind: this.wind, rain: this.rainRate, rainTips: this.rainTips, windLevel: this.windLevel,
      power: this.power, wifi: this.wifi, connected: this.connected, echo: this.echo, waiting, framing: this.framing,
      at: at.slice(-6), lastPkt: this.lastPkt, interval: this.interval,
      display: { online: this.disp.online, vals: { ...this.disp.vals } },
      app: { online: this.appV.online, vals: { ...this.appV.vals }, warnung: this.appV.warnung, intervall: this.appV.intervall },
      broker: { online: m.clients.filter((x) => x.online).length, clients: m.clients.length, subs: m.subs.length, retained: m.retained.length },
      mqtt: { ...m, at: at.slice(-200) },
    };
  }
}

export { BROKER };
