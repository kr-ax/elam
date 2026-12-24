// Echtzeituhr (RM0490 24), Fenster-Watchdog (23) und PWR (5), seit 0.31.0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStm32c031Bus, attachStm32c031Gpio, attachStm32c031Rtc, attachStm32c031Wwdg, attachStm32c031Pwr } from '../src/index.ts';

const RTC = 0x4000_2800, CSR1 = 0x4002_105c, CSR2 = 0x4002_1060, APB1 = 0x4002_103c, HZ = 48e6;
const [TR, DR, SSR, ICSR, PRER, CR, WPR, CALR, SHIFTR, ALRMAR, ALRMASSR, SR, MISR, SCR] = [0, 4, 8, 12, 16, 0x18, 0x24, 0x28, 0x2c, 0x40, 0x44, 0x50, 0x54, 0x5c].map((o) => RTC + o) as number[];

function uhr(quelle: 'LSE' | 'LSI' = 'LSE') {
  const bus = createStm32c031Bus(), irqs: number[] = [];
  let now = 0;
  const gpio = attachStm32c031Gpio(bus);
  const rtc = attachStm32c031Rtc(bus, { now: () => now, clockHz: HZ, rcc: (o) => gpio.rccRegister(o), raise: (n) => irqs.push(n) });
  gpio.onRtcReset = () => rtc.reset(true); gpio.onRccWrite = (o) => { if (o === 0x5c || o === 0x60) rtc.clockChanged(); };
  bus.write32(APB1, 1 << 10);
  if (quelle === 'LSI') bus.write32(CSR2, 1);
  bus.write32(CSR1, quelle === 'LSE' ? 1 | (1 << 8) | (1 << 15) : (2 << 8) | (1 << 15));
  /** Zeit bis `now + n` in Ereignisschritten */
  const vor = (n: number): void => { const ziel = now + n; while (now < ziel) { const d = rtc.ticksToNextEvent(); now = Math.min(ziel, now + Math.max(d, 0)); rtc.tick(); if (d === 0 && rtc.ticksToNextEvent() === 0) assert.fail('Ereignis bleibt stehen'); } };
  const auf = (): void => { bus.write32(WPR, 0xca); bus.write32(WPR, 0x53); };
  const stelle = (tr: number, dr: number, cr = 0): void => {
    auf(); bus.write32(ICSR, 0x80); vor(Math.ceil((2 * HZ) / 32000) + 1); assert.equal(bus.read32(ICSR) & 0x40, 0x40);
    bus.write32(CR, cr); bus.write32(TR, tr); bus.write32(DR, dr); bus.write32(ICSR, 0);
  };
  const lies = (): [number, number] => { bus.read32(SSR); return [bus.read32(TR), bus.read32(DR)]; };
  return { bus, gpio, rtc, irqs, vor, auf, stelle, lies, get now() { return now; } };
}

test('RTC: ohne Takt keine Einstellung, ohne Schlüssel kein Schreiben; RSF und INITF kommen 2 Takte später', () => {
  const u = uhr();
  u.bus.write32(ICSR, 0x80); assert.equal(u.bus.read32(ICSR) & 0x80, 0, 'gesperrt');
  u.auf(); u.bus.write32(ICSR, 0x80); assert.equal(u.bus.read32(ICSR) & 0xc0, 0x80); u.vor(2929); assert.equal(u.bus.read32(ICSR) & 0x40, 0); u.vor(2); assert.equal(u.bus.read32(ICSR) & 0x40, 0x40);
  u.bus.write32(ICSR, 0); assert.equal(u.bus.read32(ICSR) & 0x20, 0); u.vor(9000); assert.equal(u.bus.read32(ICSR) & 0x20, 0x20);
  // RSF fällt beim Löschen, bei SHIFTR und beim Wechsel von BYPSHAD; zwei RTC-Takte später steht es wieder (24.3.10)
  const rsf = (): boolean => (u.bus.read32(ICSR) & 0x20) !== 0;
  for (const [was, tu] of [['ICSR', () => u.bus.write32(ICSR, 0)], ['SHIFTR', () => u.bus.write32(SHIFTR, 5)], ['BYPSHAD', () => { u.bus.write32(CR, 0x20); assert.equal(rsf(), false); u.vor(9000); assert.equal(rsf(), false, 'bei BYPSHAD nie'); u.bus.write32(CR, 0); }]] as Array<[string, () => void]>) {
    assert.equal(rsf(), true, was); tu(); assert.equal(rsf(), false, was); u.vor(2920); assert.equal(rsf(), false, was); u.vor(20); assert.equal(rsf(), true, was);
  }
  u.bus.write32(CSR1, (1 << 8) | 1); u.bus.write32(ICSR, 0x80); u.vor(HZ); assert.equal(u.bus.read32(ICSR) & 0x40, 0, 'RTCEN = 0');
  u.bus.write32(APB1, 0); assert.equal(u.bus.read32(PRER), 0, 'ohne RTCAPBEN liest alles 0');
});

test('RTC: Sekunde nach 48 000 000 Takten, Jahreswechsel, Schaltjahr und Wochentag; LSI mit 32 000 Hz läuft langsamer', () => {
  const u = uhr(); u.stelle(0x23_59_59, (0x26 << 16) | (4 << 13) | 0x1231); u.vor(4 * 1465);   // Donnerstag, 31.12.2026
  u.vor(HZ - 8000); assert.deepEqual(u.lies(), [0x23_59_59, (0x26 << 16) | (4 << 13) | 0x1231]);
  u.vor(16000); assert.deepEqual(u.lies(), [0, (0x27 << 16) | (5 << 13) | 0x0101]); assert.equal(u.rtc.text, '2027-01-01 00:00:00');
  u.stelle(0x23_59_58, (0x28 << 16) | (1 << 13) | 0x0228); u.vor(3 * HZ); assert.equal(u.lies()[1], (0x28 << 16) | (2 << 13) | 0x0229);
  const l = uhr('LSI'); l.stelle(0, 0x262101); l.vor(1024 * HZ); assert.equal(l.lies()[0], 0x00_16_39, '1024 s · 32 000 / 32 768 = 1000 s, davon 4 Takte ab');
});

test('RTC: AM/PM, SSR zählt abwärts, Lesen von SSR hält TR und DR fest, SHIFTR und CALR', () => {
  const u = uhr(); u.stelle((1 << 22) | 0x11_59_59, 0x262101, 0x40); u.vor(4 * 1465);
  assert.equal(u.bus.read32(TR), (1 << 22) | 0x11_59_59); u.bus.read32(DR);
  u.vor(HZ / 4); const ss = u.bus.read32(SSR); assert.ok(Math.abs(ss - 191) <= 1, `SSR ${ss}`);
  u.vor(HZ); assert.equal(u.bus.read32(TR), (1 << 22) | 0x11_59_59, 'festgehalten'); u.bus.read32(DR); assert.equal(u.bus.read32(TR), 0x12_00_00, '12 Uhr nachts = 12 AM'); u.bus.read32(DR);
  const s = u.bus.read32(SSR); u.bus.read32(DR); u.bus.write32(SHIFTR, 0x8000_0000 | 128); assert.equal((u.bus.read32(SSR) + 256 - s) % 256, 128, 'eine halbe Sekunde vor'); u.bus.read32(DR);
  const k = uhr(); k.stelle(0, 0x262101); k.vor(6000); k.bus.write32(CALR, 0x8000); k.vor(2048 * HZ); assert.equal(k.lies()[0], 0x00_34_09, '+488,5 ppm: 2049 s');
});

test('RTC: Startwert von ICSR ist 7; mit LSI und mit LSE läuft die Uhr über einen Systemreset weiter (RM0490 6.2.10, 24.6.4)', () => {
  assert.equal(uhr().bus.read32(ICSR), 7);
  for (const q of ['LSE', 'LSI'] as const) {
    const u = uhr(q); u.stelle(0, 0x262101); u.vor(10 * HZ); const vor = u.lies()[0];
    u.gpio.reset(); u.rtc.clockChanged(); u.rtc.reset(); u.bus.write32(APB1, 1 << 10);         // Systemreset: RCC_CSR2.LSION = 0, RCC_CSR1 bleibt
    assert.equal(u.bus.read32(CSR2) & 1, 0); u.vor(HZ); u.vor(20 * HZ);                          // bis 0.31.0 blieb die Uhr mit LSI hier stehen
    assert.ok([0x30, 0x31].includes(u.lies()[0]) && vor < 0x11, `${q}: ${u.lies()[0].toString(16)}`);
  }
});

test('RTC: Alarm gegen ein Modell, das jede Sekunde prüft (alle Masken, Datum und Wochentag, 12 und 24 Stunden)', () => {
  let z = 7; const zufall = (n: number): number => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return (z >>> 8) % n; };
  const bcd = (v: number): number => (Math.floor(v / 10) << 4) | (v % 10);
  for (let i = 0; i < 150; i++) {
    const u = uhr(), pm = zufall(2) === 1, t0 = Date.UTC(2000 + zufall(90), zufall(12), 1 + zufall(28), zufall(24), zufall(60), zufall(60)) / 1000;
    const felder = (s: number): { t: number; h: number; tag: number; wt: number; m: number; s: number } => {
      const d = new Date(s * 1000), h = d.getUTCHours(), hb = pm ? (h >= 12 ? 64 : 0) | bcd(h % 12 || 12) : bcd(h), wt = d.getUTCDay() || 7;
      return { t: (hb << 16) | (bcd(d.getUTCMinutes()) << 8) | bcd(d.getUTCSeconds()), h: hb, tag: bcd(d.getUTCDate()), wt, m: bcd(d.getUTCMinutes()), s: bcd(d.getUTCSeconds()) };
    };
    const f = felder(t0), d0 = new Date(t0 * 1000);
    u.stelle(f.t, (bcd(d0.getUTCFullYear() - 2000) << 16) | (f.wt << 13) | (bcd(d0.getUTCMonth() + 1) << 8) | f.tag, pm ? 0x40 : 0);
    const ziel = felder(t0 + 1 + zufall([50, 4000, 90_000, 400_000][i % 4]!)), masken = zufall(16), nachTag = zufall(2) === 1;
    const alrm = ((ziel.t | ((nachTag ? ziel.wt | 0x40 : ziel.tag) << 24) | (masken & 1 ? 0x80 : 0) | (masken & 2 ? 0x8000 : 0) | (masken & 4 ? 0x80_0000 : 0)) + (masken & 8 ? 0x8000_0000 : 0)) >>> 0;
    u.bus.write32(ALRMAR, alrm); u.bus.write32(CR, (pm ? 0x40 : 0) | 0x1100);
    let s = t0 + 1;
    for (;; s++) { const x = felder(s); if ((masken & 1 || x.s === ziel.s) && (masken & 2 || x.m === ziel.m) && (masken & 4 || x.h === ziel.h) && (masken & 8 || (nachTag ? x.wt === ziel.wt : x.tag === ziel.tag))) break; }
    const rest = (u.rtc.due - u.now) / HZ; assert.ok(Math.abs(rest - (s - t0)) < 0.001, `Fall ${i}: ${rest} statt ${s - t0}`);
    u.vor(u.rtc.due - u.now - 1); assert.equal(u.bus.read32(SR), 0); assert.deepEqual(u.irqs, []);
    u.vor(1); assert.equal(u.bus.read32(SR), 1); assert.equal(u.bus.read32(MISR), 1); assert.deepEqual(u.irqs, [2]); assert.equal(u.rtc.irqLine, true);
    assert.equal(u.rtc.text, new Date(s * 1000).toISOString().slice(0, 19).replace('T', ' '), 'die Uhr zeigt genau die Alarmzeit');
    u.bus.write32(SCR, 1); assert.equal(u.rtc.irqLine, false);
  }
});

test('RTC: Alarm mit Sekundenbruchteilen; ohne ALRAIE nur das Flag; RTCRST setzt zurück, Systemreset nicht', () => {
  const u = uhr(); u.stelle(0, 0x262101); const t0 = u.now;
  u.bus.write32(ALRMAR, 0x8080_8080); u.bus.write32(ALRMASSR, (8 << 24) | 63); u.bus.write32(CR, 0x100);   // SS = 63: nach 0,75 s jeder Sekunde
  u.vor(HZ * 0.74); assert.equal(u.bus.read32(SR), 0); u.vor(HZ * 0.02); assert.equal(u.bus.read32(SR), 1); assert.deepEqual(u.irqs, []);
  u.bus.write32(SCR, 1); u.vor(HZ * 0.9); assert.equal(u.bus.read32(SR), 0); u.vor(HZ * 0.12); assert.equal(u.bus.read32(SR), 1); assert.ok(u.now > t0);
  u.rtc.reset(); assert.equal(u.bus.read32(CR), 0x100); assert.equal(u.bus.read32(ICSR) & 0x30, 0x10, 'INITS bleibt, RSF ist weg');
  u.bus.write32(CSR1, 1 << 16); assert.equal(u.bus.read32(CR), 0); assert.equal(u.rtc.due, Infinity); assert.equal(u.bus.read32(PRER), 0x7f_00ff);
});

test('RTC: Alarm genau auf der nächsten Teilerstufe und Taktwechsel mitten im Einstellen', () => {
  for (let ab = 1; ab <= 3; ab++) {                                              // ALRMASSR: alle 15 Bits von SS vergleichen, alles andere ausgeblendet
    const u = uhr(); u.stelle(0, 0x262101); u.vor(HZ / 2); u.auf(); const ss = u.bus.read32(SSR); u.bus.read32(DR);
    u.bus.write32(ALRMAR, 0x8080_8080); u.bus.write32(ALRMASSR, (15 << 24) | (ss - ab)); u.bus.write32(CR, 0x1100);
    let schritte = 0; while (u.bus.read32(SSR) !== ss - ab) { u.bus.read32(DR); assert.equal(u.bus.read32(SR), 0, `${ab} Stufen vorher`); u.vor(1000); assert.ok(schritte++ < 1000); }
    u.vor(1); assert.equal(u.bus.read32(SR), 1, `nach ${ab} Stufen`); assert.equal(u.irqs.length, 1);
  }
  const u = uhr(); u.auf(); u.bus.write32(CSR1, 1 | (1 << 8)); u.bus.write32(ICSR, 0x80); u.vor(HZ);      // INIT ohne Takt: INITF kommt erst, wenn RTCEN wieder steht
  assert.equal(u.bus.read32(ICSR) & 0x40, 0); u.bus.write32(CSR1, 1 | (1 << 8) | (1 << 15)); u.vor(1400); assert.equal(u.bus.read32(ICSR) & 0x40, 0); u.vor(2000); assert.equal(u.bus.read32(ICSR) & 0x40, 0x40);
});

test('RTC: nach 200 zufälligen Zugriffen geht die Uhr auf einen Takt genau', () => {
  const u = uhr(); u.stelle(0, 0x262101); u.vor(5860); const t0 = u.now;
  let z = 3; for (let i = 0; i < 200; i++) { z = (Math.imul(z, 1103515245) + 12345) >>> 0; u.vor((z >>> 8) % 3_000_000); u.lies(); u.bus.write32(CR, i & 1 ? 0x100 : 0); }
  const s = (u.now - t0) / HZ, ist = Date.parse(u.rtc.text.replace(' ', 'T') + 'Z') / 1000 - Date.UTC(2026, 0, 1) / 1000 - (u.rtc.text.startsWith('2026') ? 0 : 0);
  assert.equal(ist, Math.floor(s));
});

test('WWDG: 43,7 ms bei WDGTB = 3 (Beispiel im Handbuch), EWI eine Stufe vorher, Fenster und T6 = 0', () => {
  const bau = () => { const bus = createStm32c031Bus(), irqs: number[] = []; let now = 0, resets = 0, takt = 1 << 11;
    const w = attachStm32c031Wwdg(bus, { now: () => now, rcc: () => takt, raise: (n) => irqs.push(n), onReset: () => { resets++; w.reset(); } });
    return { bus, w, irqs, bis: (n: number): void => { while (w.due <= n) { now = w.due; w.tick(); } now = n; }, get resets() { return resets; }, set takt(v: number) { takt = v; } }; };
  const B = 0x4000_2c00, a = bau();
  a.bus.write32(B + 4, 0x7f | (3 << 11) | 0x200); a.bus.write32(B, 0xff);
  a.bis(63 * 32768 - 1); assert.deepEqual(a.irqs, []); a.bis(63 * 32768); assert.deepEqual(a.irqs, [0]); assert.equal(a.w.irqLine, true); assert.equal(a.bus.read32(B) & 0x7f, 0x40);
  a.bus.write32(B + 8, 0); assert.equal(a.w.irqLine, false);
  assert.equal(a.resets, 0); a.bis(64 * 32768 - 1); assert.equal(a.resets, 0); a.bis(64 * 32768); assert.equal(a.resets, 1);   // 2 097 152 Takte = 43,69 ms
  const b = bau(); b.bus.write32(B + 4, 0x60); b.bus.write32(B, 0xff); b.bis(31 * 4096); b.bus.write32(B, 0xff); assert.equal(b.resets, 0, 'im Fenster'); b.bis(40 * 4096); b.bus.write32(B, 0xff); assert.equal(b.resets, 1, 'zu früh');
  const c = bau(); c.bus.write32(B, 0x80 | 0x3f); assert.equal(c.resets, 1);
  const e = bau(); e.bus.write32(B, 0x80 | 0x40); assert.equal(e.resets, 0, 'T = 0x40 geht noch eine Stufe'); assert.equal(e.w.irqLine, false, 'ohne EWI'); e.bis(4095); assert.equal(e.resets, 0); e.bis(4096); assert.equal(e.resets, 1);
  const d = bau(); d.takt = 0; d.bus.write32(B, 0xff); assert.equal(d.w.running, false); assert.equal(d.bus.read32(B), 0);
});

test('PWR: Betriebsart, Weck-Pins mit Polung, Pulls und Merker über Standby und Shutdown', () => {
  const bus = createStm32c031Bus(); let geweckt = 0; const pegel: Record<string, boolean | null> = { A0: true };
  const p = attachStm32c031Pwr(bus, { rcc: () => 1 << 28, padLevel: (port, pin) => pegel[port + pin] ?? null, onWakeup: () => geweckt++ }), B = 0x4000_7000;
  assert.equal(p.mode, 'stop'); bus.write32(B, 3); assert.equal(p.mode, 'standby'); bus.write32(B, 4); assert.equal(p.mode, 'shutdown');
  bus.write32(B + 12, 1); bus.write32(B + 8, 0x8401); assert.equal(p.wakeupPending, false, 'A0 ist HIGH, geweckt wird bei LOW');
  p.pinChanged('A', 0, true); p.pinChanged('B', 0, false); assert.equal(geweckt, 0); p.pinChanged('A', 0, false); assert.equal(geweckt, 1); assert.equal(bus.read32(B + 16), 1);
  bus.write32(B + 24, 0x101); assert.equal(p.wakeupPending, false); bus.write32(B + 12, 0); assert.equal(p.wakeupPending, true, 'Pegel liegt schon an');
  bus.write32(B + 24, 1); bus.write32(B + 0x28, 0x40); bus.write32(B + 0x2c, 0x80); assert.deepEqual(p.pulls('B'), [0x40, 0x80]); bus.write32(B + 0x70, 0x1234_5678);
  p.setStandbyFlag(); p.reset('standby'); assert.deepEqual([bus.read32(B), bus.read32(B + 8), bus.read32(B + 16), bus.read32(B + 0x70)], [0x208, 0x8401, 0x100, 0x5678]);
  p.reset(); assert.deepEqual([bus.read32(B + 8), bus.read32(B + 16), bus.read32(B + 0x70)], [0x8000, 0x100, 0x5678]);
  p.reset('shutdown'); assert.deepEqual([bus.read32(B + 16), bus.read32(B + 0x70)], [0, 0]);
});
