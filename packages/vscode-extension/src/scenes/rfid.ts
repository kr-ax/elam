/**
 * Szene „Zutritt mit RFID-Karte (UART)“ (seit 0.13.0): Schaltschranktür mit RFID-Leser ID Innovations ID-12LA,
 * grüner und roter LED und Türöffner (Pins wie beim Codeschloss).
 *   Leser TX (Pin D0 des ID-12LA, ASCII-Ausgang) → PB7 (D0 am NUCLEO) = USART1_RX (AF0)
 *   LED grün PB0 (D10), LED rot PA7 (D11), Türöffner PA6 (D12)
 * Datenblatt ID-12LA (ID Innovations), „Data Formats“: ASCII, 9600 Baud, keine Parität, 1 Stoppbit;
 *   STX (02h) · 10 ASCII-Zeichen Kartennummer · 2 ASCII-Zeichen Prüfsumme · CR · LF · ETX (03h) = 16 Bytes.
 *   Prüfsumme = XOR der 5 Datenbytes (die 10 Zeichen als Hex-Zahlen).
 *
 * Bedienung: Karte anklicken (`param('card', 0 … 2)`) = Karte vor den Leser halten → der Leser sendet einen Rahmen.
 * Während ein Rahmen läuft, wird ein weiterer Klick ignoriert. Checkbox „Nach jedem Telegramm anhalten“
 * (`param('pause', 1/0)`): nach dem Stoppbit von ETX hält die Simulation an (`takePause`).
 *
 * Pinsignal: Ruhe HIGH; je Byte Startbit LOW, 8 Datenbits LSB zuerst, Stoppbit HIGH; Bitzeit = Takt / 9600.
 * Jede Flanke ist ein eigenes Szenen-Ereignis (`due`, Regel 0.8.1). Die Bytes zählen zum Busmonitor.
 *
 * NICHT modelliert: Lesereichweite/Antenne, Wiederholung bei liegender Karte (der echte Leser sendet einmal je
 * Annäherung), Wiegand- und Magnetstreifen-Ausgabe, Pin „Tag in Range“, Toleranzen der Baudrate.
 */
import { M, type Msg } from '../i18n.ts';
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

const hex2 = (b: number): string => b.toString(16).toUpperCase().padStart(2, '0');
function card(name: string, id: string): { name: string; id: string; check: string; bytes: number[] } {
  let x = 0;
  for (let i = 0; i < 10; i += 2) x ^= parseInt(id.slice(i, i + 2), 16);
  const check = hex2(x);
  const text = id + check;
  return { name, id, check, bytes: [0x02, ...[...text].map((c) => c.charCodeAt(0)), 0x0d, 0x0a, 0x03] };
}

export const RFID = {
  rx: 'PB7', rxArduino: 'D0', usart: 'USART1',
  green: 'PB0', greenArduino: 'D10',
  red: 'PA7', redArduino: 'D11',
  door: 'PA6', doorArduino: 'D12',
  baud: 9600,
  cards: [card('Meister Huber', '0A003F9C21'), card('Azubi Kaya', '0A003F7B5E'), card('fremde Karte', '1F00A3C407')],
} as const;

export interface RfidFrame {
  card: number;
  /** Zyklus des ersten Startbits */
  at: number;
  bytes: number[];
}

export interface RfidView {
  id: 'rfid';
  t: number;
  cycle: number;
  clockHz: number;
  bitCycles: number;
  /** Rahmen läuft gerade (Karte wird gelesen) */
  sending: number | null;
  /** letzte Rahmen (neueste zuletzt, höchstens 3) */
  frames: RfidFrame[];
  /** Pegel an PB7 */
  line: boolean;
  green: boolean;
  red: boolean;
  door: boolean;
  pause: boolean;
}

export class RfidScene implements SimScene {
  readonly sceneId = 'rfid' as const;
  readonly ownedPins: readonly string[] = [RFID.rx];
  readonly watchPins: readonly string[] = [RFID.green, RFID.red, RFID.door];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly pinLevel: (pin: string) => boolean;
  private readonly bitC: number;
  private edges: Array<[number, boolean]> = [];
  private line = true;
  private sending: number | null = null;
  private frameEnd = 0;
  private frames: RfidFrame[] = [];
  private pause = false;
  private pauseMsg: Msg | null = null;
  /** nur für Tests (Vergleichstest): Verzögerung der nächsten Karte in ms */
  private delayMs = 0;

  constructor(opts: { clockHz: number; pinLevel: (pin: string) => boolean }) {
    this.clockHz = opts.clockHz;
    this.pinLevel = opts.pinLevel;
    this.bitC = Math.round(opts.clockHz / RFID.baud);
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.edges = []; this.line = true; this.sending = null; this.frames = []; this.due = Infinity; this.pauseMsg = null;
    this.io?.drive(RFID.rx, true);
  }

  command(_cmd: SceneCmd): boolean { return false; }
  takePause(): Msg | null { const m = this.pauseMsg; this.pauseMsg = null; return m; }

  param(name: string, value: number, cycle: number): boolean {
    if (name === 'pause') { this.pause = value !== 0; return true; }
    if (name === 'cardDelayMs') { this.delayMs = Math.max(0, value); return true; }   // nur für Tests
    if (name !== 'card') return false;
    const k = Math.round(value);
    if (k < 0 || k >= RFID.cards.length) return false;
    if (this.sending !== null) return true;   // Rahmen läuft noch
    const bytes = RFID.cards[k].bytes;
    const t0 = cycle + this.bitC + Math.round((this.delayMs / 1000) * this.clockHz);   // kurz nach dem Klick
    this.delayMs = 0;
    const ed: Array<[number, boolean]> = [];
    bytes.forEach((b, i) => {
      const s = t0 + i * 10 * this.bitC;
      ed.push([s, false]);
      for (let j = 0; j < 8; j++) ed.push([s + (j + 1) * this.bitC, ((b >> j) & 1) !== 0]);
      ed.push([s + 9 * this.bitC, true]);
    });
    // nur echte Pegelwechsel behalten
    let lv = true;
    this.edges = ed.filter(([, v]) => { const keep = v !== lv; lv = v; return keep; });
    this.sending = k;
    this.frameEnd = t0 + bytes.length * 10 * this.bitC;
    this.frames.push({ card: k, at: t0, bytes: [...bytes] });
    if (this.frames.length > 3) this.frames.shift();
    this.plan();
    return true;
  }

  private plan(): void {
    this.due = this.edges.length ? this.edges[0][0] : this.sending !== null ? this.frameEnd : Infinity;
  }

  tick(): void {
    const n = this.now();
    while (this.edges.length && this.edges[0][0] <= n) {
      const [, v] = this.edges.shift()!;
      this.line = v;
      this.io?.drive(RFID.rx, v);
    }
    if (!this.edges.length && this.sending !== null && n >= this.frameEnd) {
      const c = RFID.cards[this.sending];
      this.sending = null;
      if (this.pause) this.pauseMsg = M('Telegramm vollständig: Karte „{0}“ ({1} Bytes). Weiter mit ▶ Start.', M(c.name), c.bytes.length);
    }
    this.plan();
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }
  outputEdge(): void { /* nur Anzeige: Pegel kommen aus pinLevel */ }

  view(): RfidView {
    const lv = (p: string) => (this.io ? this.pinLevel(p) : false);
    const c = this.now();
    return {
      id: 'rfid', t: c / this.clockHz, cycle: c, clockHz: this.clockHz, bitCycles: this.bitC,
      sending: this.sending, frames: this.frames.map((f) => ({ ...f, bytes: [...f.bytes] })),
      line: this.line, green: lv(RFID.green), red: lv(RFID.red), door: lv(RFID.door), pause: this.pause,
    };
  }
}
