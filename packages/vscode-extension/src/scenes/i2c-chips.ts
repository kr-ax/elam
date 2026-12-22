/**
 * Echtzeituhr DS3231 und I2C-EEPROMs 24C02 / AT24C32 im Versuchsaufbau (seit 0.23.0), Verhalten nach Datenblatt.
 * Zeit in Sekunden der Simulation, von der Szene über `now` geliefert.
 */
import type { I2cDevice } from '@m0plus/core';

/** Uhrzeit des PCs als Ortszeit; für Tests austauschbar */
export const wallClock = { now: (): Date => new Date() };

/** Felder der Uhr: Sekunde, Minute, Stunde (0 … 23), Wochentag 1 … 7 (Montag = 1), Tag, Monat, Jahr (00 … 99) */
type Zeit = [s: number, min: number, h: number, wt: number, tag: number, mon: number, jahr: number];
const zeitVon = (d: Date): Zeit => [d.getSeconds(), d.getMinutes(), d.getHours(), ((d.getDay() + 6) % 7) + 1, d.getDate(), d.getMonth() + 1, d.getFullYear() % 100];
const bcd = (x: number): number => (Math.floor(x / 10) << 4) | x % 10;
const unbcd = (x: number): number => (x >> 4) * 10 + (x & 15);
/** Tage des Monats, Schaltjahr alle 4 Jahre (gültig bis 2099, wie im Baustein) */
const tage = (mon: number, jahr: number): number => (mon === 2 ? (jahr % 4 ? 28 : 29) : [4, 6, 9, 11].includes(mon) ? 30 : 31);

/** `eig.startzeit`: "pc" (Vorgabe), "ungestellt" oder "JJJJ-MM-TTThh:mm[:ss]" (2000 … 2099) */
export function startzeit(x: unknown): 'pc' | 'ungestellt' | Zeit {
  if (x === 'ungestellt') return x;
  const m = /^(20\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d))?$/.exec(String(x ?? ''));
  if (!m) return 'pc';
  const [j, mo, t, h, mi, s] = m.slice(1).map((q) => Number(q ?? 0));
  if (mo < 1 || mo > 12 || t < 1 || t > tage(mo, j % 100) || h > 23 || mi > 59 || s > 59) return 'pc';
  return zeitVon(new Date(j, mo - 1, t, h, mi, s));
}

export const DS_TCONV = 0.125;
export const dsGrad = (x: number): number => Math.min(85, Math.max(-40, x));
const SQW_HZ = [1, 1024, 4096, 8192];

export class Ds3231 {
  readonly dev: I2cDevice;
  attached = false;
  /** Temperatur des Bausteins in °C (Auflösung 0,25 °C) */
  temp = 20;
  /** Ausgang INT/SQW ist angeschlossen: Rechteck als Flanken melden */
  sqwUsed = false;
  private start: 'pc' | 'ungestellt' | Zeit;
  private z: Zeit = [0, 0, 0, 1, 1, 1, 0];
  private jhd = 0;                   // Jahrhundertbit (Register 05h, Bit 7)
  private h12 = 0;                   // 12-Stunden-Anzeige (Register 02h, Bit 6)
  private al = [0, 0, 0, 0, 0, 0, 0];   // Alarmregister 07h … 0Dh
  private ctl = 0x1c;
  private st = 0x08;
  private aging = 0;
  private conv = -1;                 // Ende einer mit CONV gestarteten Messung
  private t0 = 0;                    // Beginn der laufenden Sekunde
  private seen = 0;
  private pcSync = false;            // PC-Zeit beim nächsten Lauf übernehmen
  private on = false;
  private ptr = 0;
  private n = 0;
  private buf: number[] = [];
  private now: () => number;
  /** nach jedem Buszugriff; int = Ausgang INT/SQW hat sich geändert */
  private changed: (int: boolean) => void;
  constructor(start: unknown, now: () => number, changed: (int: boolean) => void) {
    this.start = startzeit(start); this.now = now; this.changed = changed;
    if (this.start === 'pc') this.pcSync = true;
    else if (this.start === 'ungestellt') this.st = 0x88;   // OSF: Oszillator stand, Zeit ungültig
    else this.z = [...this.start];
    this.dev = {
      address: 0x68,
      start: () => { this.advance(); this.n = 0; this.latch(); },
      write: (b) => { this.touch(() => this.write(b)); return true; },
      read: () => { if (this.ptr === 0) this.latch(); const v = this.reg(this.ptr); this.next(); return v; },
    };
  }
  private touch(f: () => void): void { const a = this.intLow; f(); this.low = this.intLow; this.changed(a !== this.low); }
  private latch(): void { this.buf = this.zeitReg(); }
  private next(): void { this.ptr = this.ptr >= 0x12 ? 0 : this.ptr + 1; }
  power(on: boolean): void { this.on = on; }
  /** Reset oder neues Programm: Die Uhr läuft dank Batterie weiter, nur die Simulationszeit beginnt neu */
  rebase(): void {
    const t = this.now(), frac = Math.min(1, Math.max(0, this.seen - this.t0));
    if (this.conv >= 0) this.conv = t;
    this.t0 = t - frac; this.seen = t;
    if (this.start === 'pc') this.pcSync = true;
    this.ptr = 0; this.n = 0;
  }
  private sync(t: number): void {
    const d = wallClock.now();
    this.z = zeitVon(d); this.t0 = t - d.getMilliseconds() / 1000;
    if (t > 0) this.pcSync = false;
  }
  advance(): void {
    const t = this.now();
    if (this.pcSync) this.sync(t);
    this.seen = t;
    if (this.conv >= 0 && t >= this.conv - 1e-9) { this.conv = -1; this.ctl &= ~0x20; }
    while (t - this.t0 >= 1 - 1e-9) { this.t0 += 1; this.tick(); }
  }
  private tick(): void {
    const z = this.z;
    if (++z[0] > 59) {
      z[0] = 0;
      if (++z[1] > 59) {
        z[1] = 0;
        if (++z[2] > 23) {
          z[2] = 0; z[3] = (z[3] % 7) + 1;
          if (++z[4] > tage(z[5], z[6])) {
            z[4] = 1;
            if (++z[5] > 12) { z[5] = 1; if (++z[6] > 99) { z[6] = 0; this.jhd ^= 0x80; } }
          }
        }
      }
    }
    if (this.match(this.al.slice(0, 4))) this.st |= 1;
    if (z[0] === 0 && this.match([0, ...this.al.slice(4)])) this.st |= 2;   // Alarm 2 hat keine Sekunden: bei Sekunde 00
  }
  /** Register Sekunde, Minute, Stunde, Tag vergleichen; Bit 7 = 1: Stelle zählt nicht */
  private match(a: number[]): boolean {
    const r = this.zeitReg();
    return a.every((x, i) => (x & 0x80) !== 0 || (i < 3 ? (x & 0x7f) === r[i] : x & 0x40 ? (x & 0x0f) === r[3] : (x & 0x3f) === r[4]));
  }
  private zeitReg(): number[] {
    const [s, min, h, wt, tag, mon, jahr] = this.z;
    return [bcd(s), bcd(min), this.h12 ? 0x40 | (h >= 12 ? 0x20 : 0) | bcd(h % 12 || 12) : bcd(h), wt, bcd(tag), bcd(mon) | this.jhd, bcd(jahr)];
  }
  private reg(k: number): number {
    if (k < 7) return this.buf[k];
    if (k < 0x0e) return this.al[k - 7];
    if (k === 0x0e) return this.ctl;
    if (k === 0x0f) return this.st | (this.conv >= 0 ? 4 : 0);
    if (k === 0x10) return this.aging;
    const q = Math.round(dsGrad(this.temp) * 4);
    return k === 0x11 ? (q >> 2) & 0xff : (q & 3) << 6;
  }
  private write(b: number): void {
    if (this.n++ === 0) { this.ptr = b <= 0x12 ? b : 0; this.latch(); return; }
    const k = this.ptr, z = this.z;
    this.next();
    // Wer die Uhr stellt, bekommt nach Reset nicht wieder die PC-Zeit
    if (k < 7) { this.pcSync = false; if (this.start === 'pc') this.start = [...z]; }
    if (k === 0) { z[0] = unbcd(b & 0x7f); this.t0 = this.now(); }   // Schreiben der Sekunden beginnt eine neue Sekunde
    else if (k === 1) z[1] = unbcd(b & 0x7f);
    else if (k === 2) { this.h12 = b & 0x40; z[2] = this.h12 ? (unbcd(b & 0x1f) % 12) + (b & 0x20 ? 12 : 0) : unbcd(b & 0x3f); }
    else if (k === 3) z[3] = b & 7;
    else if (k === 4) z[4] = unbcd(b & 0x3f);
    else if (k === 5) { z[5] = unbcd(b & 0x1f); this.jhd = b & 0x80; }
    else if (k === 6) z[6] = unbcd(b);
    else if (k < 0x0e) this.al[k - 7] = b;
    else if (k === 0x0e) { if (b & 0x20 && this.conv < 0) this.conv = this.now() + DS_TCONV; this.ctl = (b & 0xdf) | (this.conv >= 0 ? 0x20 : 0); }
    else if (k === 0x0f) this.st = (this.st & b & 0x83) | (b & 8);   // OSF, A2F, A1F lassen sich nur löschen
    else if (k === 0x10) this.aging = b;
  }
  private get sqw(): number { return this.ctl & 4 ? 0 : SQW_HZ[(this.ctl >> 3) & 3]; }
  /** Transistor an INT/SQW leitet (zieht nach GND) */
  get intLow(): boolean {
    if (!this.on) return false;
    if (!this.sqw) return (this.st & this.ctl & 3) !== 0;
    return this.sqwUsed && Math.floor((this.now() - this.t0) * 2 * this.sqw + 1e-6) % 2 === 0;   // zweite Hälfte der Periode HIGH
  }
  private low = false;
  /** bis jetzt weiterlaufen; true = INT/SQW hat sich seit dem letzten Aufruf geändert */
  poll(): boolean { this.advance(); const l = this.intLow, c = l !== this.low; this.low = l; return c; }
  /** nächster Zeitpunkt, an dem sich INT/SQW ändern kann */
  get due(): number {
    if (!this.on || !this.sqwUsed) return Infinity;
    if (this.sqw) return this.t0 + (Math.floor((this.now() - this.t0) * 2 * this.sqw + 1e-6) + 1) / (2 * this.sqw);
    return this.ctl & 3 && !this.intLow ? this.t0 + 1 : Infinity;
  }
  /** Uhrzeit für die Anzeige */
  text(): string { this.advance(); const p = (x: number): string => String(x).padStart(2, '0'); return `${p(this.z[2])}:${p(this.z[1])}:${p(this.z[0])}`; }
}

/** EEPROM: `size` Bytes, Seiten zu `page` Bytes, `wide` = Speicheradresse in 2 Bytes, `twr` = Schreibzeit in s */
export interface EepromKind { size: number; page: number; wide: boolean; twr: number }
export const AT24C02: EepromKind = { size: 256, page: 8, wide: false, twr: 0.005 };
export const AT24C32: EepromKind = { size: 4096, page: 32, wide: true, twr: 0.01 };

export class Eeprom {
  readonly dev: I2cDevice;
  attached = false;
  /** Adresse nach A2 A1 A0 */
  addr: number;
  /** Schreibschutz WP */
  wp = false;
  /** zuletzt geschriebene Speicheradressen */
  mark: number[] = [];
  readonly mem: Uint8Array;
  private k: EepromKind;
  private now: () => number;
  private until = -1;                // Ende des Schreibvorgangs
  private ptr = 0;
  private n = 0;
  private page = new Map<number, number>();
  constructor(addr: number, k: EepromKind, mem: Uint8Array, now: () => number) {
    this.addr = addr; this.k = k; this.mem = mem; this.now = now;
    const self = this;
    this.dev = {
      // Während des Schreibens antwortet der Baustein nicht auf seine Adresse
      get address() { return self.busy ? -1 : self.addr; },
      start: () => { this.n = 0; this.page.clear(); },
      write: (b) => { this.write(b); return true; },
      read: () => { const v = this.mem[this.ptr]; this.ptr = (this.ptr + 1) % this.k.size; return v; },
      stop: () => this.commit(),
    };
  }
  get busy(): boolean { return this.now() < this.until - 1e-9; }
  /** Einschalten oder Reset der Simulationszeit: Der Inhalt bleibt */
  restart(): void { this.until = -1; this.ptr = 0; this.n = 0; this.page.clear(); }
  clear(): void { this.mem.fill(0xff); this.mark = []; }
  private write(b: number): void {
    const a = this.n++, { size, page, wide } = this.k;
    if (a === 0) { this.ptr = wide ? (b << 8) % size : b % size; return; }
    if (wide && a === 1) { this.ptr = (this.ptr & 0xff00) | b; return; }
    this.page.set(this.ptr, b);
    this.ptr = (this.ptr & ~(page - 1)) | ((this.ptr + 1) & (page - 1));   // am Seitenende weiter am Seitenanfang
  }
  private commit(): void {
    if (this.page.size && !this.wp) {
      for (const [a, b] of this.page) this.mem[a] = b;
      this.mark = [...this.page.keys()];
      this.until = this.now() + this.k.twr;
    }
    this.page.clear();
  }
}
