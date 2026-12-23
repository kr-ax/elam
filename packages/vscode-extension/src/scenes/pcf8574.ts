/**
 * Szene „Ampel über I2C-Portexpander (I2C)“ (seit 0.13.0): Einfahrt einer Lagerhalle mit Ampel (rot, gelb, grün) und
 * Taster „Einfahrt anfordern“, angeschlossen über den Portexpander PCF8574 (Texas Instruments / NXP) an I2C1.
 *   SDA ↔ PB9 (D14, I2C1_SDA AF6), SCL ← PB8 (D15, I2C1_SCL AF6), Pull-up-Widerstände auf dem Modul (Szene hält
 *   beide Leitungen von außen auf HIGH; LOW kommt vom Open-Drain-Ausgang des Controllers bzw. vom ACK im Signal).
 *   Adresse 0x20 (A2 = A1 = A0 = GND).
 *   P0 = LED rot, P1 = LED gelb, P2 = LED grün – jeweils über Vorwiderstand an +3,3 V → leuchtet bei Bit = 0.
 *   P7 = Taster gegen GND („Einfahrt anfordern“). P3 … P6 frei.
 *
 * Baustein nach Datenblatt: Schreiben (Adresse + R/W = 0, dann 1 Byte) setzt die 8 Ausgänge (Latch). Ein Ausgang mit 1
 * ist „quasi-bidirektional“: nur schwach HIGH (Stromquelle ~100 µA), ein Taster gegen GND zieht ihn auf LOW. Ein
 * Ausgang mit 0 zieht kräftig nach GND. Lesen (Adresse + R/W = 1) liefert die Pegel an P0 … P7. Darum muss man P7
 * vorher auf 1 schreiben, um den Taster lesen zu können.
 *
 * Bedienung: Taster über `param('btn', 1/0)` (mindestens 120 ms). Checkbox „Nach jedem Telegramm anhalten“
 * (`param('pause', 1/0)`): hält nach jeder STOP-Bedingung an – auch bei falscher Adresse (NACK).
 *
 * NICHT modelliert: Interrupt-Ausgang INT, Einschaltwert (alle Ausgänge 1 = alle LEDs aus – das gilt hier auch),
 * Ausgangsströme, Adressvarianten PCF8574A (0x38 …).
 */
import { M, type Msg } from '../i18n.ts';
import type { SimScene, SceneCmd, SceneIO } from './scene.ts';
import type { Stm32C031I2cModel, I2cDevice, I2cTransfer } from '@m0plus/core';

export const PCF = {
  scl: 'PB8', sclArduino: 'D15',
  sda: 'PB9', sdaArduino: 'D14',
  address: 0x20,
  minHoldMs: 120,
} as const;

export interface PcfView {
  id: 'pcf8574';
  t: number;
  /** Latch (zuletzt geschriebenes Byte) */
  latch: number;
  /** Pegel an P0 … P7 */
  pins: number;
  btn: boolean;
  red: boolean; yellow: boolean; green: boolean;
  transfers: I2cTransfer[];
  total: number;
  pause: boolean;
}

export class PcfScene implements SimScene {
  readonly sceneId = 'pcf8574' as const;
  readonly ownedPins: readonly string[] = [PCF.scl, PCF.sda];
  readonly watchPins: readonly string[] = [];
  due = Infinity;
  readonly clockHz: number;
  private io: SceneIO | null = null;
  private readonly i2c: () => Stm32C031I2cModel | null;
  private latch = 0xff;
  private btn = false;
  private pressedAt = -Infinity;
  private releaseAt = Infinity;
  private pause = false;
  private pauseMsg: Msg | null = null;
  private dev: I2cDevice;

  constructor(opts: { clockHz: number; i2c: () => Stm32C031I2cModel | null }) {
    this.clockHz = opts.clockHz;
    this.i2c = opts.i2c;
    this.dev = {
      address: PCF.address,
      pins: { scl: [PCF.scl], sda: [PCF.sda] },   // seit 0.27.0: ohne AF6 an PB8/PB9 kommt beim Baustein nichts an
      write: (b) => { this.latch = b & 0xff; return true; },
      read: () => this.pinsNow(),
    };
  }

  private now(): number { return this.io ? this.io.now() : 0; }
  /** Pegel P0 … P7: Latch-Bit 0 → LOW; Latch-Bit 1 → HIGH, außer der Taster an P7 zieht nach GND */
  private pinsNow(): number { return this.latch & (this.btn ? 0x7f : 0xff); }

  attach(io: SceneIO): void {
    this.io = io;
    const bus = this.i2c();
    if (bus) {
      bus.attachDevice(this.dev);
      bus.onStop = (t) => {
        if (!this.pause) return;
        const adr = '0x' + t.address.toString(16).padStart(2, '0'), bytes = t.bytes.map((b) => '0x' + b.value.toString(16).toUpperCase().padStart(2, '0')).join(' ');
        this.pauseMsg = !t.addrAck ? M('Telegramm fertig (STOP): Adresse {0} ohne Antwort (NACK). Weiter mit ▶ Start.', adr)
          : t.read ? M('Telegramm fertig (STOP): Lesen von {0}: {1}. Weiter mit ▶ Start.', adr, bytes) : M('Telegramm fertig (STOP): Schreiben an {0}: {1}. Weiter mit ▶ Start.', adr, bytes);
      };
    }
  }
  detach(): void {
    const bus = this.i2c();
    if (bus) { bus.detachDevice(this.dev); bus.onStop = null; }
    this.io = null;
  }

  reset(): void {
    this.latch = 0xff; this.btn = false; this.releaseAt = Infinity; this.due = Infinity; this.pauseMsg = null;
    this.io?.drive(PCF.scl, true);
    this.io?.drive(PCF.sda, true);
  }

  command(_cmd: SceneCmd): boolean { return false; }
  takePause(): Msg | null { const m = this.pauseMsg; this.pauseMsg = null; return m; }

  param(name: string, value: number, cycle: number): boolean {
    if (name === 'pause') { this.pause = value !== 0; return true; }
    if (name !== 'btn') return false;
    if (value !== 0) { this.btn = true; this.pressedAt = cycle; this.releaseAt = Infinity; }
    else {
      this.releaseAt = Math.max(cycle, this.pressedAt + Math.round(PCF.minHoldMs / 1000 * this.clockHz));
      if (cycle >= this.releaseAt) { this.btn = false; this.releaseAt = Infinity; }
    }
    this.due = this.releaseAt;
    return true;
  }

  tick(): void {
    if (this.now() >= this.releaseAt) { this.btn = false; this.releaseAt = Infinity; }
    this.due = this.releaseAt;
  }
  nextEventCycles(): number { return Math.max(0, this.due - this.now()); }
  outputEdge(): void { /* keine beobachteten Ausgänge */ }

  view(): PcfView {
    const bus = this.i2c();
    const p = this.pinsNow();
    return {
      id: 'pcf8574', t: this.now() / this.clockHz,
      latch: this.latch, pins: p, btn: this.btn,
      red: (p & 1) === 0, yellow: (p & 2) === 0, green: (p & 4) === 0,
      transfers: bus ? bus.transfers().slice(-4) : [], total: bus ? bus.transfersTotal : 0,
      pause: this.pause,
    };
  }
}
