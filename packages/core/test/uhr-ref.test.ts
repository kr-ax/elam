// RTC, unabhängiger Watchdog und Fenster-Watchdog gegen eigene Modelle, die Takt für Takt zählen (seit 0.31.1).
// Quellen: RM0490 Rev 6, Kapitel 22 (IWDG), 23 (WWDG) und 24 (RTC). Die Modelle teilen keinen Code mit den Bausteinen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bus, createStm32c031Bus, attachStm32c031Gpio, attachStm32c031Iwdg, attachStm32c031Rtc, attachStm32c031Wwdg } from '../src/index.ts';

const HZ = 48e6;
function zufall(start: number): (n: number) => number { let z = start; return (n) => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return Math.floor((z / 2 ** 32) * n); }; }
const bcd = (v: number): number => (Math.floor(v / 10) << 4) | (v % 10);
const TAGE = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Uhr als Zählkette: Teilerstufe → Sekunde → … → Jahr; der Alarm wird bei jeder Stufe verglichen */
class Uhr {
  S = 255; ss = 255; h = 0; m = 0; s = 0; d = 1; mo = 1; y = 0; wd = 1; pm = 0; alrm = 0; alrmss = 0; flag = false;
  monat(): number { return this.mo === 2 && this.y % 4 === 0 ? 29 : TAGE[this.mo - 1]!; }
  tr(): number { return ((this.pm ? (this.h >= 12 ? 0x40 : 0) | bcd(this.h % 12 || 12) : bcd(this.h)) << 16) | (bcd(this.m) << 8) | bcd(this.s); }
  dr(): number { return (bcd(this.y) << 16) | (this.wd << 13) | (bcd(this.mo) << 8) | bcd(this.d); }
  tag(): void { this.wd = (this.wd % 7) + 1; if (++this.d > this.monat()) { this.d = 1; if (++this.mo > 12) { this.mo = 1; this.y++; } } }
  sekunde(): void { if (++this.s > 59) { this.s = 0; if (++this.m > 59) { this.m = 0; if (++this.h > 23) { this.h = 0; this.tag(); } } } }
  takt(): void {
    if (this.ss === 0) { this.ss = this.S; this.sekunde(); } else this.ss--;
    const n = (this.alrmss >>> 24) & 15, a = this.alrm, t = this.tr(), dr = this.dr();
    if (n === 0 ? this.ss !== this.S : ((this.ss ^ this.alrmss) & ((1 << n) - 1)) !== 0) return;
    for (const [maske, feld] of [[0x80, 0x7f], [0x8000, 0x7f00], [0x80_0000, 0x7f_0000]] as const) if (!(a & maske) && (a ^ t) & feld) return;
    if (!(a >>> 31) && (a & 0x4000_0000 ? ((a >>> 24) & 15) !== ((dr >>> 13) & 7) : ((a >>> 24) & 0x3f) !== (dr & 0x3f))) return;
    this.flag = true;
  }
}

test('RTC gegen eine Zählkette: Teiler, Kalender, 12 und 24 Stunden, Alarm mit Masken und Bruchteilen, Sommerzeit, LSE, LSI und HSE/32', () => {
  const z = zufall(31), RTC = 0x4000_2800;
  for (let i = 0; i < 160; i++) {
    const bus = createStm32c031Bus(), gpio = attachStm32c031Gpio(bus), u = new Uhr(); let now = 0;
    const rtc = attachStm32c031Rtc(bus, { now: () => now, clockHz: HZ, rcc: (o) => gpio.rccRegister(o), raise: () => {} });
    gpio.onRtcReset = () => rtc.reset(true); gpio.onRccWrite = () => rtc.clockChanged();
    const w = (r: number, v: number): void => bus.write32(RTC + r, v >>> 0), l = (r: number): number => bus.read32(RTC + r);
    const bis = (ziel: number): void => { while (now < ziel) { now = Math.min(ziel, now + Math.max(1, rtc.ticksToNextEvent())); rtc.tick(); } };
    const sel = 1 + z(3), f = [0, 32_768, 32_000, HZ / 32][sel]!;           // RTCSEL: LSE, LSI, HSE/32
    bus.write32(0x4002_103c, 1 << 10); if (sel === 2) bus.write32(0x4002_1060, 1);
    bus.write32(0x4002_105c, (sel === 1 ? 1 : 0) | (sel << 8) | (1 << 15));
    w(0x24, 0xca); w(0x24, 0x53); w(0x0c, 0x80); bis(Math.ceil((2 * HZ) / f) + 2); assert.equal(l(0x0c) & 0x40, 0x40, 'INITF');
    // Teiler und eine Uhrzeit nahe an den Überträgen
    const A = [127, 0, 1, 3, 31, 63, z(128)][z(7)]!; u.S = z(3) ? 3 + z(300) : 255; u.pm = z(2); u.y = z(100); u.mo = 1 + z(12); u.d = z(2) ? u.monat() : 1 + z(u.monat()); u.wd = 1 + z(7);
    u.h = z(2) ? 23 : z(24); u.m = z(2) ? 59 : z(60); u.s = z(2) ? 55 + z(5) : z(60); u.ss = u.S;
    w(0x18, u.pm << 6); w(0x10, u.S); w(0x10, (A << 16) | u.S); w(0, u.tr()); w(4, u.dr());
    // Alarm in den nächsten Minuten, jede Maske zufällig
    const a = Object.assign(new Uhr(), u); for (let k = z(200); k > 0; k--) a.sekunde();
    const mask = z(16), ms = z(3) ? 0 : 1 + z(15);
    u.alrm = (a.tr() | ((z(2) ? 0x40 | a.wd : bcd(a.d)) << 24) | (mask & 1 ? 0x80 : 0) | (mask & 2 ? 0x8000 : 0) | (mask & 4 ? 0x80_0000 : 0) | (mask & 8 ? 1 << 31 : 0)) >>> 0;
    u.alrmss = (ms << 24) | (ms ? z(u.S + 1) : 0); w(0x40, u.alrm); w(0x44, u.alrmss);
    w(0x0c, 0); const start = now + (4 * HZ) / f, stufe = ((A + 1) * HZ) / f; w(0x18, (u.pm << 6) | 0x1100);
    let takte = 0;
    for (let k = 0; k < 10; k++) {
      const ziel = takte + 1 + z([3, 300, 20_000, 40_000][z(4)]!);
      bis(Math.floor(start + (ziel + 0.5) * stufe));                       // Mitte der Stufe: Rundung spielt keine Rolle
      for (; takte < ziel; takte++) u.takt();
      const was = `Fall ${i}.${k}, PREDIV ${A}/${u.S}, ALRMAR ${u.alrm.toString(16)}, ALRMASSR ${u.alrmss.toString(16)}`;
      assert.deepEqual([l(8), l(0).toString(16), l(4).toString(16), l(0x50) & 1], [u.ss, u.tr().toString(16), u.dr().toString(16), u.flag ? 1 : 0], was);
      if (u.flag && z(2)) { w(0x5c, 1); u.flag = false; }
      const zeit = z(6);
      if (zeit === 0) { w(0x18, (u.pm << 6) | 0x1100 | (1 << 16)); if (++u.h > 23) { u.h = 0; u.tag(); } }   // Sommerzeit: +1 h
      if (zeit === 1) { w(0x18, (u.pm << 6) | 0x1100 | (1 << 17)); if (u.h > 0) u.h--; }                      // Winterzeit: −1 h, nicht über Mitternacht
    }
  }
});

test('IWDG gegen einen Zähler im LSI-Takt: Teiler, Nachladen, Fenster, Schreibschutz, PVU/RVU/WVU und Zeitpunkt des Resets', () => {
  const z = zufall(22), LSI = 1500; let resets = 0;
  for (let i = 0; i < 1500; i++) {
    const bus = new Bus(); let t = 0, reset = -1;
    const m = attachStm32c031Iwdg(bus, { now: () => t, clockHz: HZ, onReset: () => { reset = t; } });
    const w = (r: number, v: number): void => bus.write32(0x4000_3000 + r, v);
    let run = false, offen = false, pr = 0, rlr = 0xfff, win = 0xfff, cnt = 0xfff, phase = 0, pv = 0, rv = 0, wv = 0, lsi = 0, tot = -1;
    const schritt = (): number => 4 << pr;
    for (let k = 0; k < 14 && tot < 0; k++) {
      const was = z(9), v = z(300);
      if (was === 0) { w(0, 0xcccc); offen = false; if (!run) { run = true; cnt = 0xfff; phase = 0; } }
      else if (was === 1) { w(0, 0x5555); offen = true; }
      else if (was === 2) { w(0, 0xaaaa); offen = false; if (run && cnt > win) tot = lsi; else { cnt = rlr; phase = 0; } }
      else if (was === 3) { w(4, v & 3); if (offen && !pv) { pr = v & 3; pv = 5; phase = 0; } }
      else if (was === 4) { w(8, 20 + v); if (offen && !rv) { rlr = 20 + v; rv = 5 * schritt(); } }
      else if (was === 5) { const x = z(4) ? 0xfff : v; w(16, x); if (offen && !wv) { win = x; cnt = rlr; phase = 0; wv = 5 * schritt(); } }
      const ziel = lsi + 1 + z([3, 60, 3000, 20_000][z(4)]!);
      while (t < ziel * LSI && reset < 0) { t = Math.min(ziel * LSI, t + Math.max(1, m.ticksToNextEvent())); m.tick(); }
      while (lsi < ziel && tot < 0) { lsi++; if (pv) pv--; if (rv) rv--; if (wv) wv--; if (run && ++phase >= schritt()) { phase = 0; if (--cnt < 0) tot = lsi; } }
      assert.equal(reset, tot < 0 ? -1 : tot * LSI, `Fall ${i}.${k}: Reset (PR ${pr}, RLR ${rlr}, WINR ${win})`);
      if (tot < 0) assert.equal(bus.read32(0x4000_300c), (pv ? 1 : 0) | (rv ? 2 : 0) | (wv ? 4 : 0), `Fall ${i}.${k}: SR`); else resets++;
    }
  }
  assert.ok(resets > 200, `${resets} Resets`);
});

test('WWDG gegen einen Zähler im Takt PCLK/4096: Teiler, Fenster, Vorwarnung und Zeitpunkt des Resets', () => {
  const z = zufall(23); let resets = 0;
  for (let i = 0; i < 1500; i++) {
    const bus = createStm32c031Bus(); let t = 0, reset = -1;
    const m = attachStm32c031Wwdg(bus, { now: () => t, rcc: () => 1 << 11, raise: () => {}, onReset: () => { reset = t; } });
    const w = (r: number, v: number): void => bus.write32(0x4000_2c00 + r, v), l = (r: number): number => bus.read32(0x4000_2c00 + r);
    let an = false, T = 0x7f, win = 0x7f, tb = 0, ewif = false, block = 0, tot = -1;
    for (let k = 0; k < 14 && tot < 0; k++) {
      const was = z(6);
      if (was < 2) { const v = 0x41 + z(63), ein = z(3) ? 0x80 : 0, frueh = an && T > win; w(0, ein | v); if (ein) an = true; T = v; if (an && frueh) tot = block; }
      else if (was === 2) { tb = z(8); win = 0x40 + z(64); w(4, (tb << 11) | win | (z(2) << 9)); }
      else if (was === 3) { w(8, 0); ewif = false; }
      const ziel = block + 1 + z([4, 40, 400][z(3)]!);
      while (t < ziel * 4096 && reset < 0) { t = Math.min(ziel * 4096, t + Math.max(1, m.ticksToNextEvent())); m.tick(); }
      while (block < ziel && tot < 0) if (++block % (1 << tb) === 0) { T = (T - 1) & 0x7f; if (an && T === 0x40) ewif = true; if (an && T === 0x3f) tot = block; }
      assert.equal(reset, tot < 0 ? -1 : tot * 4096, `Fall ${i}.${k}: Reset (WDGTB ${tb}, W ${win.toString(16)}, T ${T.toString(16)})`);
      if (tot < 0) assert.deepEqual([l(0), l(8)], [(an ? 0x80 : 0) | T, ewif ? 1 : 0], `Fall ${i}.${k}: CR und EWIF`); else resets++;
    }
  }
  assert.ok(resets > 200, `${resets} Resets`);
});
