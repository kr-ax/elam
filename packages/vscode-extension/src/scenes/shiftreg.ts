/**
 * Szene „Meldeleuchten mit Schieberegister (SPI)“ (seit 0.13.0): Schieberegister 74HC595 (z. B. Texas Instruments
 * SN74HC595) an SPI1, acht Meldeleuchten H1–H8 am Schaltschrank, zwei Taster.
 *   SRCLK (Schiebetakt) ← PA5 (D13, SPI1_SCK)      SER (Daten) ← PA7 (D11, SPI1_MOSI)
 *   RCLK (Übernahme)    ← PB0 (D10, GPIO)           OE an GND, SRCLR an +3,3 V (fest)
 *   Taster „Störung Motor“ PA10 (D2) und „Quittieren“ PB3 (D3), je gegen GND (Eingang mit Pull-up)
 * Leuchten: H1 = QA (Bit 0) … H8 = QH (Bit 7).
 *
 * Baustein-Logik nach Datenblatt (Funktionstabelle): steigende Flanke an SRCLK → Schieberegister schiebt um eine
 * Stelle (QA' ← SER, QB' ← QA', …); steigende Flanke an RCLK → Ausgangsregister ← Schieberegister. Mit SPI MSB zuerst
 * landet Bit 7 nach 8 Takten in QH, Bit 0 in QA. Gerechnet aus den Pinflanken (outputEdge), also unabhängig davon,
 * ob SPI oder „von Hand“ (digitalWrite/shiftOut) gesendet wird.
 *
 * Bedienung: Taster über `param('b1' | 'b2', 1/0)` (mindestens 120 ms gedrückt). Checkbox „Nach jedem Telegramm
 * anhalten“ (`param('pause', 1/0)`): hält nach jeder steigenden Flanke an RCLK an.
 *
 * NICHT modelliert: OE (Ausgänge immer an), SRCLR, QH' (Kaskadierung), Laufzeiten/Setup-Zeiten, Ausgangsstrom.
 */
import { M, type Msg } from '../i18n.ts';
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';

export const SHIFTREG = {
  sck: 'PA5', sckArduino: 'D13',
  ser: 'PA7', serArduino: 'D11',
  rclk: 'PB0', rclkArduino: 'D10',
  b1: 'PA10', b1Arduino: 'D2',
  b2: 'PB3', b2Arduino: 'D3',
  lamps: ['Betrieb', 'Störung Motor', 'Not-Halt', 'Tür offen', 'Druck zu niedrig', 'Temperatur hoch', 'Füllstand min', 'Wartung'],
  lampColors: ['#3cff6e', '#ff4d4d', '#ff4d4d', '#ffcf3a', '#ffcf3a', '#ff4d4d', '#ffcf3a', '#4aa3ff'],
  minHoldMs: 120,
} as const;

export interface ShiftTransfer {
  /** Zyklus der ersten steigenden SRCLK-Flanke und Zyklen aller Flanken */
  clocks: number[];
  bits: boolean[];
  /** Zyklus der RCLK-Flanke (null = noch nicht übernommen) */
  latch: number | null;
  /** übernommener Wert */
  value: number;
}

export interface ShiftRegView {
  id: 'shiftreg';
  t: number;
  shift: number;
  out: number;
  /** Anzahl Takte seit der letzten Übernahme */
  pending: number;
  transfers: ShiftTransfer[];
  sck: boolean; ser: boolean; rclk: boolean;
  b1: boolean; b2: boolean;
  pause: boolean;
}

export class ShiftRegScene implements SimScene {
  readonly sceneId = 'shiftreg' as const;
  readonly ownedPins: readonly string[] = [SHIFTREG.b1, SHIFTREG.b2];
  readonly watchPins: readonly string[] = [SHIFTREG.sck, SHIFTREG.ser, SHIFTREG.rclk];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private shift = 0;
  private out = 0;
  private lv: Record<string, boolean> = {};
  private cur: ShiftTransfer | null = null;
  private transfers: ShiftTransfer[] = [];
  private held = { b1: false, b2: false };
  private pressedAt = { b1: -Infinity, b2: -Infinity };
  private releaseAt: Record<'b1' | 'b2', number> = { b1: Infinity, b2: Infinity };
  private pause = false;
  private pauseMsg: Msg | null = null;

  constructor(opts: { clockHz: number }) { this.clockHz = opts.clockHz; }
  private now(): number { return this.io ? this.io.now() : 0; }
  attach(io: SceneIO): void { this.io = io; }
  detach(): void { this.io = null; }

  reset(): void {
    this.shift = 0; this.out = 0; this.lv = {}; this.cur = null; this.transfers = [];
    this.held = { b1: false, b2: false }; this.releaseAt = { b1: Infinity, b2: Infinity }; this.due = Infinity; this.pauseMsg = null;
    this.io?.drive(SHIFTREG.b1, null); this.io?.drive(SHIFTREG.b2, null);
  }

  command(_cmd: SceneCmd): boolean { return false; }
  takePause(): Msg | null { const m = this.pauseMsg; this.pauseMsg = null; return m; }

  param(name: string, value: number, cycle: number): boolean {
    if (name === 'pause') { this.pause = value !== 0; return true; }
    if (name !== 'b1' && name !== 'b2') return false;
    const on = value !== 0;
    const pin = name === 'b1' ? SHIFTREG.b1 : SHIFTREG.b2;
    if (on) {
      this.held[name] = true; this.pressedAt[name] = cycle; this.releaseAt[name] = Infinity;
      this.io?.drive(pin, false);
    } else {
      this.releaseAt[name] = Math.max(cycle, this.pressedAt[name] + Math.round(SHIFTREG.minHoldMs / 1000 * this.clockHz));
      if (cycle >= this.releaseAt[name]) this.release(name);
    }
    this.due = Math.min(this.releaseAt.b1, this.releaseAt.b2);
    return true;
  }

  private release(k: 'b1' | 'b2'): void {
    this.held[k] = false; this.releaseAt[k] = Infinity;
    this.io?.drive(k === 'b1' ? SHIFTREG.b1 : SHIFTREG.b2, null);
  }

  tick(): void {
    const n = this.now();
    for (const k of ['b1', 'b2'] as const) if (n >= this.releaseAt[k]) this.release(k);
    this.due = Math.min(this.releaseAt.b1, this.releaseAt.b2);
  }

  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }

  outputEdge(pin: string, level: boolean, cycle: number): void {
    const was = this.lv[pin] ?? false;
    this.lv[pin] = level;
    if (!level || was) return;                       // nur steigende Flanken
    if (pin === SHIFTREG.sck) {
      const ser = this.lv[SHIFTREG.ser] ?? false;
      this.shift = ((this.shift << 1) | (ser ? 1 : 0)) & 0xff;
      if (!this.cur || this.cur.latch !== null) this.cur = { clocks: [], bits: [], latch: null, value: 0 };
      if (this.cur.clocks.length < 32) { this.cur.clocks.push(cycle); this.cur.bits.push(ser); }
    } else if (pin === SHIFTREG.rclk) {
      this.out = this.shift;
      const tr = this.cur && this.cur.latch === null ? this.cur : { clocks: [], bits: [], latch: null, value: 0 };
      tr.latch = cycle; tr.value = this.out;
      this.transfers.push(tr); if (this.transfers.length > 4) this.transfers.shift();
      this.cur = null;
      if (this.pause) this.pauseMsg = M('Übernommen (RCLK): Ausgänge = 0b{0}. Weiter mit ▶ Start.', this.out.toString(2).padStart(8, '0'));
    }
  }

  view(): ShiftRegView {
    const all = [...this.transfers, ...(this.cur ? [this.cur] : [])].map((t) => ({ ...t, clocks: [...t.clocks], bits: [...t.bits] }));
    return {
      id: 'shiftreg', t: this.now() / this.clockHz,
      shift: this.shift, out: this.out, pending: this.cur ? this.cur.clocks.length : 0,
      transfers: all.slice(-4),
      sck: this.lv[SHIFTREG.sck] ?? false, ser: this.lv[SHIFTREG.ser] ?? false, rclk: this.lv[SHIFTREG.rclk] ?? false,
      b1: this.held.b1, b2: this.held.b2, pause: this.pause,
    };
  }
}
