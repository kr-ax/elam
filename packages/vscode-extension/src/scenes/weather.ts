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
 * WLAN-Modul: ESP32-C3 mit ESP-AT-Firmware (`esp-at.ts`, bis 0.34.0 als ESP-01S), 115200 Baud 8N1. Das Netz dahinter ist simuliert
 * (`SimNet` in esp-net.ts): Broker (scenes/mqtt-broker.ts) und zwei Clients (Anzeige im Haus, App) laufen in der Szene, Netzlaufzeit
 * je Paket 4 ms. Webseiten, TCP und UDP antworten hier nicht.
 * Keepalive: das Modul sendet PINGREQ, wenn es Keepalive Sekunden lang nichts gesendet hat; der Broker trennt nach 1,5 ×
 * Keepalive ohne Paket und sendet den Last Will. „WLAN-Modul stromlos“ (sceneCmd moduleOff): Modul schweigt sofort.
 *
 * Jede Flanke an PC7, PA10 und PB7 ist ein eigenes Szenen-Ereignis (`due`, Regel 0.8.1). Zeit nur aus cpu.cycles.
 *
 * NICHT modelliert: Prellen der Reedkontakte, Trägheit des Anemometers, Eigenerwärmung/Toleranz des TMP36; beim Modul siehe esp-at.ts.
 */
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import { EspAt, type AtLine } from './esp-at.ts';
import { SimNet } from './esp-net.ts';
import { MqttBroker, BROKER, type MqttPacketLog, type MqttClientView, type MqttSubView, type MqttRetainView } from './mqtt-broker.ts';

export const WEATHER = {
  temp: { pin: 'PA0', arduino: 'A0', part: 'TMP36' },
  light: { pin: 'PA1', arduino: 'A1', part: 'Lichtsensor' },
  wind: { pin: 'PC7', arduino: 'D9', part: 'Anemometer' },
  rain: { pin: 'PA10', arduino: 'D2', part: 'Regenwippe' },
  tx: { pin: 'PB6', arduino: 'D1', fn: 'USART1_TX' },
  rx: { pin: 'PB7', arduino: 'D0', fn: 'USART1_RX' },
  module: 'ESP32-C3 (ESP-AT)', baud: 115200, vcc: 3.3,
  broker: { ip: '192.168.1.10', port: 1883, name: 'Broker (Mosquitto)' },
  kmhPerHz: 2.4, mmPerTip: 0.2794, tipLowMs: 50,
  temp0: 12, light0: 60, wind0: 14, rain0: 0,
  /** Regen: Kippen je Minute für „kein / Regen / Starkregen“ (zeitgerafft, damit man etwas sieht) */
  rainRates: [0, 6, 30] as readonly number[],
  /** Netzlaufzeit je Paket (s) */
  net: 0.004,
  clients: [
    { id: 'wetterstation', name: 'Wetterstation', role: 'NUCLEO + WLAN-Modul (dein Sketch)' },
    { id: 'anzeige', name: 'Anzeige im Haus', role: 'abonniert wetter/#' },
    { id: 'app', name: 'App', role: 'abonniert wetter/#, sendet wetter/intervall' },
  ],
  ival0: 10, sturmKmh: 60,
} as const;

export { atArgs, type AtLine } from './esp-at.ts';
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

interface Act { at: number; fn: () => void }
const STA = 'wetterstation';

export class WeatherScene implements SimScene {
  readonly sceneId = 'weather' as const;
  readonly ownedPins: readonly string[] = [WEATHER.wind.pin, WEATHER.rain.pin, WEATHER.rx.pin];
  readonly watchPins: readonly string[] = [WEATHER.tx.pin];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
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
  // Modul und Netz
  private readonly esp: EspAt;
  // Broker und Clients
  private broker = new MqttBroker();
  private acts: Act[] = [];
  private lastPkt = '';
  private interval: number | null = null;
  private disp = { online: null as boolean | null, vals: {} as Record<string, string> };
  private appV = { online: null as boolean | null, vals: {} as Record<string, string>, warnung: '', intervall: String(WEATHER.ival0) };
  private clientPing = Infinity;
  private t0 = 0;

  constructor(opts: { clockHz: number }) {
    this.clockHz = opts.clockHz;
    this.esp = new EspAt({ clockHz: opts.clockHz, now: () => this.now(), drive: (v) => this.io?.drive(WEATHER.rx.pin, v), planned: () => this.plan(), net: this.simNet() });
  }

  private simNet(): SimNet {
    this.broker.dt = WEATHER.net;
    this.broker.onDeliver = (to, topic, payload, _qos, _retain, t) => this.later(t, () => this.delivered(to, topic, payload));
    const n = new SimNet(this.broker, { id: STA, name: 'Wetterstation', role: 'NUCLEO', known: (h, p) => h === WEATHER.broker.ip && p === WEATHER.broker.port });
    n.onPacket = (x) => { this.lastPkt = x; };
    n.onLost = (t) => { this.esp.later(t, () => this.esp.mqttLost()); };
    return n;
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
    this.acts = []; this.lastPkt = ''; this.interval = null;
    this.broker = new MqttBroker();
    this.esp.net = this.simNet();
    this.esp.reset();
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

  command(cmd: SceneCmd): boolean {
    if (cmd !== 'moduleOff' && cmd !== 'moduleOn') return false;
    this.esp.setPower(cmd === 'moduleOn');
    return true;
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

  // ---------------------------------------------------------------- Modul und Broker
  outputEdge(pin: string, level: boolean, cycle: number): void { if (pin === WEATHER.tx.pin) this.esp.edge(level, cycle); }
  /** Aktion von Broker und Clients zum Zeitpunkt s */
  private later(s: number, fn: () => void): void {
    this.acts.push({ at: Math.max(this.now(), this.cyc(s)), fn });
    this.acts.sort((a, b) => a.at - b.at);
    this.plan();
  }
  private delivered(to: string, topic: string, payload: string): void {
    if (to === STA) {
      if (!this.esp.connected || !this.esp.power) return;
      this.esp.mqttIn(topic, payload);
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
      this.esp?.due ?? Infinity,
      this.acts.length ? this.acts[0].at : Infinity,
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
      if (n >= this.esp.due) { this.esp.tick(); did = true; }
      if (this.acts.length && this.acts[0].at <= n) { const a = this.acts.shift()!; a.fn(); did = true; }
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
    const e = this.esp, at = e.at.filter((x) => x.t <= s + 1e-9);
    return {
      id: 'weather', t: s,
      temp: this.temp, light: this.light, wind: this.wind, rain: this.rainRate, rainTips: this.rainTips, windLevel: this.windLevel,
      power: e.power, wifi: e.wifi, connected: e.connected, echo: e.echo, waiting: e.waiting(), framing: e.framing,
      at: at.slice(-6), lastPkt: this.lastPkt, interval: this.interval,
      display: { online: this.disp.online, vals: { ...this.disp.vals } },
      app: { online: this.appV.online, vals: { ...this.appV.vals }, warnung: this.appV.warnung, intervall: this.appV.intervall },
      broker: { online: m.clients.filter((x) => x.online).length, clients: m.clients.length, subs: m.subs.length, retained: m.retained.length },
      mqtt: { ...m, at: at.slice(-200) },
    };
  }
}

export { BROKER };
