/**
 * I2C-Sensoren im Versuchsaufbau (seit 0.23.0), Verhalten nach Datenblatt, Zeiten = typische Werte.
 * LM75 (TI SNIS153 / National): Zeigerregister, Temperatur 9 Bit (0,5 °C), Konfiguration, THYST, TOS, Ausgang OS.
 * BH1750 (ROHM BH1750FVI): Befehle, Messzeit 120 ms / 16 ms, MTreg, Rohwert = lx · 1,2 · MTreg/69.
 * Zeit in Sekunden, von der Szene über `now` geliefert. Die Szene ruft `advance()`, bevor sich die Messgröße ändert.
 */
import type { I2cDevice } from '@m0plus/core';

export const LM75_TCONV = 0.1;
export const LM75_MIN = -55, LM75_MAX = 125;
export const lm75Grad = (x: number): number => Math.min(LM75_MAX, Math.max(LM75_MIN, x));

export class Lm75 {
  readonly dev: I2cDevice;
  attached = false;
  /** Umgebungstemperatur in °C */
  temp = 20;
  /** Alarm aktiv (unabhängig von der Polarität) */
  alarm = false;
  private on = false;
  private reg = [0, 0, 150, 160];   // Temperatur, Konfiguration, THYST 75 °C, TOS 80 °C (in 0,5 °C)
  private ptr = 0;
  private n = 0;                     // Bytes seit START
  private hi = 0;
  private count = 0;                 // Messungen in Folge jenseits der Schwelle (Fault Queue)
  private wantLow = false;           // Interrupt-Betrieb: als Nächstes zählt das Unterschreiten von THYST
  private next = Infinity;           // Ende der laufenden Messung
  private now: () => number;
  /** nach jedem Buszugriff; os = Ausgang OS hat sich geändert */
  private changed: (os: boolean) => void;
  constructor(address: number, now: () => number, changed: (os: boolean) => void) {
    this.now = now; this.changed = changed;
    this.dev = {
      address,
      start: (rd) => this.touch(() => { this.advance(); this.n = 0; if (rd && this.intMode) this.alarm = false; this.restart(); }),
      write: (b) => { this.touch(() => this.write(b)); return true; },
      read: () => this.read(),
      stop: () => this.touch(() => this.restart()),
    };
  }
  private touch(f: () => void): void { const os = this.osLow; f(); this.changed(os !== this.osLow); }
  private get intMode(): boolean { return (this.reg[1] & 2) !== 0; }
  private get shutdown(): boolean { return (this.reg[1] & 1) !== 0; }
  /** Transistor an OS leitet (zieht nach GND) */
  get osLow(): boolean { return this.on && this.alarm !== ((this.reg[1] & 4) !== 0); }
  get due(): number { return this.next; }
  power(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    this.reg = [0, 0, 150, 160]; this.ptr = 0; this.n = 0; this.count = 0; this.alarm = false; this.wantLow = false;
    this.restart();
  }
  /** Ein Zugriff über den Bus bricht die laufende Messung ab, danach beginnt sie neu */
  private restart(): void { this.next = this.on && !this.shutdown ? this.now() + LM75_TCONV : Infinity; }
  /** Fertige Messungen übernehmen */
  advance(): void {
    const t = this.now();
    // Nach 6 gleichen Messungen ändert sich nichts mehr: lange Pausen überspringen
    if (t - this.next > 20 * LM75_TCONV) this.next += Math.floor((t - this.next) / LM75_TCONV - 12) * LM75_TCONV;
    while (this.next <= t + 1e-9) { this.next += LM75_TCONV; this.convert(); }
  }
  private convert(): void {
    this.reg[0] = Math.round(lm75Grad(this.temp) * 2);
    const low = this.intMode ? this.wantLow : this.alarm;
    const hit = low ? this.reg[0] < this.reg[2] : this.reg[0] > this.reg[3];
    this.count = hit ? this.count + 1 : 0;
    if (this.count < [1, 2, 4, 6][(this.reg[1] >> 3) & 3]) return;
    this.count = 0;
    if (this.intMode) { this.alarm = true; this.wantLow = !low; } else this.alarm = !low;
  }
  private write(b: number): void {
    const k = this.n++;
    if (k === 0) { this.ptr = b & 3; return; }
    if (this.ptr === 0) return;
    if (this.ptr === 1) {
      const was = this.reg[1];
      this.reg[1] = b & 0x1f;
      if ((was ^ b) & 2) { this.count = 0; this.wantLow = this.alarm; }
      if (this.shutdown) { this.count = 0; if (this.intMode) this.alarm = false; }
      return;
    }
    if (k & 1) this.hi = b; else this.reg[this.ptr] = ((this.hi << 24) >> 23) | (b >> 7);
  }
  private read(): number {
    if (this.ptr === 1) return this.reg[1];
    return this.n++ & 1 ? (this.reg[this.ptr] & 1) << 7 : (this.reg[this.ptr] >> 1) & 0xff;
  }
}

export const BH_MAX_LX = 100_000;
export const bhLux = (x: number): number => Math.min(BH_MAX_LX, Math.max(0, x));

export class Bh1750 {
  readonly dev: I2cDevice;
  attached = false;
  lux = 300;
  private on = false;
  private awake = false;
  private mode = 0;                  // Messbefehl, 0 = keine Messung
  private mt = 69;
  private mtRun = 69;                // MTreg der laufenden Messung
  private data = 0;
  private out = 0;
  private n = 0;
  private next = Infinity;
  private now: () => number;
  constructor(now: () => number) {
    this.now = now;
    this.dev = {
      address: 0x23,
      start: () => { this.advance(); this.n = 0; this.out = this.data; },
      write: (b) => { if (this.n++ === 0) this.command(b); return true; },   // je Übertragung ein Befehl
      read: () => (this.n++ & 1 ? this.out & 0xff : this.out >> 8),
    };
  }
  power(on: boolean): void {
    if (on === this.on) return;
    this.on = on; this.awake = false; this.mode = 0; this.mt = 69; this.data = 0; this.next = Infinity;
  }
  private get span(): number { return ((this.mode & 3) === 3 ? 0.016 : 0.12) * (this.mtRun / 69); }
  advance(): void {
    const t = this.now();
    if (this.next > t + 1e-9) return;
    const q = this.mode & 3;
    const roh = this.lux * 1.2 * (this.mtRun / 69) * (q === 1 ? 2 : 1);
    this.data = Math.min(0xffff, q === 3 ? Math.round(roh / 4) * 4 : Math.round(roh));
    if (this.mode & 0x20) { this.mode = 0; this.awake = false; this.next = Infinity; return; }   // Einzelmessung → Ruhezustand
    this.mtRun = this.mt;
    const s = this.span;
    this.next += s * Math.max(1, Math.floor((t - this.next) / s + 1e-9) + 1);
  }
  private command(b: number): void {
    if (b === 0x00) { this.awake = false; this.mode = 0; this.next = Infinity; }
    else if (b === 0x01) { this.awake = true; this.mode = 0; this.next = Infinity; }
    else if (b === 0x07) { if (this.awake) this.data = 0; }
    else if ([0x10, 0x11, 0x13, 0x20, 0x21, 0x23].includes(b)) { this.awake = true; this.mode = b; this.mtRun = this.mt; this.next = this.now() + this.span; }
    else if ((b & 0xf8) === 0x40) this.mt = ((b & 7) << 5) | (this.mt & 0x1f);
    else if ((b & 0xe0) === 0x60) this.mt = (this.mt & 0xe0) | (b & 0x1f);
  }
}
