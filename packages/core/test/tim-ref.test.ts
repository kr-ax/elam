// Gegenprobe für die Timer (seit 0.27.0): Ein eigenes, bewusst einfaches Modell zählt nach RM0490 (Kapitel 17/18)
// jeden Takt einzeln; mit Zufallswerten muss das schnelle Modell in jedem Takt denselben Stand haben.
// Dazu feste Fälle aus den Bildern und Beschreibungen des Handbuchs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStm32c031Bus, attachStm32c031Timer, STM32C031_TIM1, STM32C031_TIM3, STM32C031_TIM14, STM32C031_TIM16, TIM_REG, type TimerConfig,
} from '../src/index.ts';

const R = TIM_REG;
const CEN = 1, UDIS = 2, URS = 4, OPM = 8, DIR = 16, ARPE = 128;

function make(cfg: TimerConfig) {
  const bus = createStm32c031Bus();
  let t = 0;
  const edges: Array<[number, boolean | null]> = [];
  const tim = attachStm32c031Timer(bus, cfg, {
    now: () => t, raise: () => {}, rcc: (off) => (off === cfg.rccOffset ? 1 << cfg.rccBit : 0),
    onOutput: (c) => edges.push([c, tim.outputLevel(0)]),
  });
  return { tim, edges, w: (reg: number, v: number) => bus.write32(cfg.base + reg, v), r: (reg: number) => bus.read32(cfg.base + reg), at: (c: number) => { t = c; tim.sync(); } };
}

/** Vergleichsmodell: ein Aufruf von tick() = ein Timertakt. */
class Ref {
  cr1 = 0; sr = 0; ccmr = 0; ccer = 0; cnt = 0; pc = 0; down = false; rep = 0; updates = 0;
  psc = 0; pscS = 0; arr = 0xffff; arrS = 0xffff; rcr = 0; rcrS = 0;
  ccr = [0, 0]; ccrS = [0, 0]; ref = [false, false];
  private readonly cfg: TimerConfig;
  constructor(cfg: TimerConfig) { this.cfg = cfg; }
  get cms(): number { return this.cfg.upDown ? (this.cr1 >> 5) & 3 : 0; }
  get dir(): boolean { return this.cms ? this.down : this.cfg.upDown && (this.cr1 & DIR) !== 0; }
  mode(ch: number): number { return (this.ccmr >> (ch * 8 + 4)) & 7; }
  pre(ch: number): boolean { return ((this.ccmr >> (ch * 8 + 3)) & 1) !== 0; }
  load(): void {
    this.pscS = this.psc; this.arrS = this.arr; this.rcrS = this.rcr; this.rep = this.rcr;
    for (const c of [0, 1]) if (this.pre(c)) this.ccrS[c] = this.ccr[c];
  }
  /** Zähler hat einen neuen Stand: Vergleich je Kanal */
  match(): void {
    for (const c of [0, 1]) {
      if (this.cnt !== this.ccrS[c]) continue;
      const m = this.mode(c);
      if (m === 1) this.ref[c] = true; if (m === 2) this.ref[c] = false; if (m === 3) this.ref[c] = !this.ref[c];
      if (this.cms === 1 && !this.dir) continue;       // CMS = 01: Flag nur abwärts
      if (this.cms === 2 && this.dir) continue;        // CMS = 10: Flag nur aufwärts
      this.sr |= 2 << c;
    }
  }
  /** Über- oder Unterlauf; true = Update-Ereignis (dann sind die Schattenregister schon neu) */
  private wrap(): void {
    let uev = true;
    if (this.cfg.repetition) { if (this.rep > 0) { this.rep--; uev = false; } else this.rep = this.rcrS; }
    if (uev && !(this.cr1 & UDIS)) { this.load(); this.sr |= 1; this.updates++; if (this.cr1 & OPM) this.cr1 &= ~CEN; }
  }
  tick(): void {
    if (!(this.cr1 & CEN)) return;
    if (this.pc < this.pscS) { this.pc++; return; }
    this.pc = 0;
    const high = [0, 1].filter((c) => this.ccrS[c] > this.arrS);
    if (this.cms) {
      if (!this.down) {
        if (this.cnt < this.arrS - 1) this.cnt++;
        else { for (const c of high) this.sr |= 2 << c; this.wrap(); this.cnt = this.arrS; this.down = true; }
      } else if (this.cnt > 1) this.cnt--;
      else { this.wrap(); this.cnt = 0; this.down = false; }
    } else if (this.dir) {
      if (this.cnt > 0) this.cnt--;
      else { for (const c of high) this.sr |= 2 << c; this.wrap(); this.cnt = this.arrS; }
    } else if (this.cnt === this.arrS) { for (const c of high) this.sr |= 2 << c; this.wrap(); this.cnt = 0; }
    else this.cnt = (this.cnt + 1) & 0xffff;
    this.match();
  }
  ug(): void {
    this.pc = 0; this.down = false;
    if (!(this.cr1 & UDIS)) { this.load(); if (!(this.cr1 & URS)) { this.sr |= 1; this.updates++; } }   // die Anzeige zählt nur Ereignisse mit UIF
    this.cnt = this.dir ? this.arrS : 0;
  }
  out(ch: number): boolean | null {
    if (!((this.ccer >> (ch * 4)) & 1)) return null;
    const m = this.mode(ch), c = this.ccrS[ch];
    const act = this.dir ? this.cnt <= c : this.cnt < c;
    const r = m === 6 ? act : m === 7 ? !act : m === 4 ? false : m === 5 ? true : this.ref[ch];
    return r !== (((this.ccer >> (ch * 4 + 1)) & 1) !== 0);
  }
}

function rng(seed: number): (n: number) => number {
  let s = seed >>> 0 || 1;
  return (n) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
}

test('Zufällige Einstellungen und Änderungen im Lauf: jeder Takt stimmt mit dem Vergleichsmodell überein', () => {
  for (let fall = 0; fall < 1200; fall++) {
    const z = rng(fall * 7919 + 1);
    const cfg = [STM32C031_TIM3, STM32C031_TIM1, STM32C031_TIM16, STM32C031_TIM14][z(4)];
    const zwei = cfg.channels > 1;
    const m = make(cfg), f = new Ref(cfg);
    const protokoll: string[] = [];
    const minArr = 4;
    const arr = (): number => minArr + z(12);
    const w = (reg: number, v: number, name: string): void => { m.w(reg, v); protokoll.push(`${name}=${v.toString(16)}`); };
    // --- Einrichtung bei stehendem Zähler
    const modus = cfg.upDown ? [0, DIR, 0x20, 0x40, 0x60][z(5)] : 0;
    const cr1 = modus | (z(2) ? ARPE : 0) | (z(8) === 0 ? OPM : 0) | (z(8) === 0 ? URS : 0) | (z(10) === 0 ? UDIS : 0);
    const oc = (): number => ([1, 2, 3, 6, 7][z(5)] << 4) | (z(2) << 3);
    f.cr1 = cr1; w(R.CR1, cr1, 'CR1');
    f.ccmr = oc() | (zwei ? oc() << 8 : 0); w(R.CCMR1, f.ccmr, 'CCMR1');
    f.psc = z(4); w(R.PSC, f.psc, 'PSC');
    f.arr = arr(); if (!(cr1 & ARPE)) f.arrS = f.arr; w(R.ARR, f.arr, 'ARR');
    if (cfg.repetition) { f.rcr = z(3) === 0 ? z(4) : 0; w(R.RCR, f.rcr, 'RCR'); w(R.BDTR, 0x8000, 'BDTR'); }
    const setCcr = (c: number, v: number): void => { f.ccr[c] = v; if (!f.pre(c)) f.ccrS[c] = v; w(c ? R.CCR2 : R.CCR1, v, `CCR${c + 1}`); };
    setCcr(0, z(minArr + 1)); if (zwei) setCcr(1, z(minArr + 1));
    f.ug(); w(R.EGR, 1, 'EGR');
    if (f.cr1 & UDIS) { f.arrS = m.tim.view().arrActive; f.pscS = m.tim.view().pscActive; }     // ohne Update bleiben die Startwerte
    f.sr = 0; w(R.SR, 0, 'SR');
    f.ccer = 1 | (z(2) << 1) | (zwei ? 0x10 | (z(2) << 5) : 0); w(R.CCER, f.ccer, 'CCER');
    f.cr1 |= CEN; w(R.CR1, f.cr1, 'CR1');
    // --- Lauf mit Änderungen
    const T = 200 + z(200);
    for (let c = 1; c <= T; c++) {
      f.tick(); m.at(c);
      const v = m.tim.view();
      const ist = { cnt: v.cnt, pc: v.pscCount, sr: v.sr & 7, cen: v.cen, down: v.down, upd: v.updates, o1: m.tim.outputLevel(0), o2: zwei ? m.tim.outputLevel(1) : null };
      const soll = { cnt: f.cnt, pc: f.pc, sr: f.sr & (zwei ? 7 : 3), cen: (f.cr1 & CEN) !== 0, down: f.dir, upd: f.updates, o1: f.out(0), o2: zwei ? f.out(1) : null };
      assert.deepEqual(ist, soll, `Fall ${fall} (${cfg.name}), Takt ${c}: ${protokoll.join(' ')}`);
      if (z(12) !== 0) continue;
      protokoll.push(`@${c}`);
      switch (z(6)) {
        case 0: f.psc = z(4); w(R.PSC, f.psc, 'PSC'); break;
        case 1: { const a = Math.max(arr(), f.cnt + 2); f.arr = a; if (!(f.cr1 & ARPE)) f.arrS = a; w(R.ARR, a, 'ARR'); break; }
        case 2: { const k = zwei ? z(2) : 0; let v2 = z(minArr + 1); if (v2 === f.cnt) v2 = (v2 + 1) % (minArr + 1); setCcr(k, v2); break; }
        case 3: f.sr &= ~7; w(R.SR, ~7 >>> 0, 'SR'); break;
        case 4: f.cr1 ^= CEN; w(R.CR1, (f.cr1 & ~DIR) | (modus === DIR ? DIR : 0), 'CR1'); break;
        default: if (cfg.repetition) { f.rcr = z(3); w(R.RCR, f.rcr, 'RCR'); }
      }
    }
  }
});

test('RM0490 Bild 93: zentriertes PWM mit ARR = 8 – Ausgang und CCxIF je nach CMS', () => {
  // Zählerstand 0 1 2 3 4 5 6 7 8 7 6 5 4 3 2 1 | 0 …; HIGH aufwärts solange CNT < CCRx, abwärts solange CNT ≤ CCRx
  const bild: Record<number, string> = {
    4: 'HHHHLLLLLLLLHHHH', 7: 'HHHHHHHLLHHHHHHH', 8: 'HHHHHHHHHHHHHHHH', 9: 'HHHHHHHHHHHHHHHH', 0: 'LLLLLLLLLLLLLLLL',
  };
  const flag: Record<number, Record<number, number[]>> = {      // CCRx → CMS → Takte einer Periode mit neuem CCxIF
    4: { 1: [12], 2: [4], 3: [4, 12] }, 7: { 1: [9], 2: [7], 3: [7, 9] }, 8: { 1: [8], 2: [], 3: [8] }, 9: { 1: [8], 2: [8], 3: [8] }, 0: { 1: [], 2: [16], 3: [16] },
  };
  for (const ccr of [0, 4, 7, 8, 9]) for (const cms of [1, 2, 3]) {
    const m = make(STM32C031_TIM3);
    m.w(R.ARR, 8); m.w(R.CCR1, ccr); m.w(R.CCMR1, 6 << 4); m.w(R.CCER, 1); m.w(R.CR1, CEN | (cms << 5));
    let s = '';
    const tr: number[] = [];
    for (let c = 0; c <= 16; c++) {
      m.at(c);
      if (c < 16) s += m.tim.outputLevel(0) ? 'H' : 'L';
      if (m.r(R.SR) & 2) { tr.push(c); m.w(R.SR, ~2 >>> 0); }
    }
    assert.equal(s, bild[ccr], `CCR ${ccr}, CMS ${cms}`);
    assert.deepEqual(tr, flag[ccr][cms], `CC1IF bei CCR ${ccr}, CMS ${cms}`);
  }
});

test('Zentriertes PWM: Tastgrad = CCRx / ARR', () => {
  for (const ccr of [0, 1, 25, 50, 99, 100]) {
    const m = make(STM32C031_TIM3);
    m.w(R.ARR, 100); m.w(R.CCR1, ccr); m.w(R.CCMR1, 6 << 4); m.w(R.CCER, 1); m.w(R.CR1, CEN | 0x20);
    let hoch = 0;
    for (let c = 200; c < 400; c++) { m.at(c); if (m.tim.outputLevel(0)) hoch++; }
    assert.equal(hoch / 200, ccr / 100, `CCR ${ccr}`);
  }
});

test('ARPE abwärts und zentriert: ein neuer ARR gilt schon für die Periode, die mit dem Update beginnt', () => {
  const d = make(STM32C031_TIM3);
  d.w(R.ARR, 5); d.w(R.CR1, ARPE | DIR); d.w(R.EGR, 1); d.w(R.SR, 0); d.w(R.CR1, ARPE | DIR | CEN);
  d.at(2); d.w(R.ARR, 9);
  d.at(5); assert.equal(d.r(R.CNT), 0);
  d.at(6); assert.equal(d.r(R.CNT), 9, 'neuer Wert (RM0490 18.3.2, Downcounting mode)');
  const c = make(STM32C031_TIM3);
  c.w(R.ARR, 5); c.w(R.CR1, ARPE | 0x20); c.w(R.EGR, 1); c.w(R.SR, 0); c.w(R.CR1, ARPE | 0x20 | CEN);
  c.at(2); c.w(R.ARR, 9);
  c.at(5); assert.equal(c.r(R.CNT), 9, 'zentriert: oben mit dem neuen Wert geladen');
  c.at(6); assert.equal(c.r(R.CNT), 8);
});

test('CCRx > ARR: CCxIF wird beim Überlauf (abwärts: Unterlauf) gesetzt', () => {
  for (const dir of [0, DIR]) {
    const m = make(STM32C031_TIM3);
    m.w(R.ARR, 9); m.w(R.CCR1, 20); m.w(R.CR1, dir); m.w(R.EGR, 1); m.w(R.SR, 0); m.w(R.CR1, dir | CEN);
    m.at(9); assert.equal(m.r(R.SR) & 3, 0);
    m.at(10); assert.equal(m.r(R.SR) & 3, 3, dir ? 'abwärts' : 'aufwärts');
  }
});

test('CCRx mit Vorladung: der neue Wert gilt schon beim Vergleich mit dem Zählerstand nach dem Überlauf', () => {
  const m = make(STM32C031_TIM3);
  m.w(R.ARR, 9); m.w(R.CCMR1, 1 << 3); m.w(R.CCR1, 5); m.w(R.EGR, 1); m.w(R.SR, 0); m.w(R.CR1, CEN);
  m.at(6); m.w(R.SR, 0); m.w(R.CCR1, 0);
  m.at(9); assert.equal(m.r(R.SR) & 2, 0);
  m.at(10); assert.equal(m.r(R.SR) & 2, 2, 'CNT = 0 = neuer CCR1');
  const k = make(STM32C031_TIM3);
  k.w(R.ARR, 9); k.w(R.CCMR1, 1 << 3); k.w(R.CCR1, 0); k.w(R.EGR, 1); k.w(R.SR, 0); k.w(R.CR1, CEN);
  k.at(6); k.w(R.CCR1, 5);
  k.at(10); assert.equal(k.r(R.SR) & 2, 0, 'alter Wert 0 gilt nicht mehr');
  k.at(15); assert.equal(k.r(R.SR) & 2, 2);
});

test('Zeitsprünge: Treffer, Flags und Ausgangszustand wie beim taktweisen Zählen (auch CCRx > ARR, alle CMS, Umschalten)', () => {
  for (let fall = 0; fall < 600; fall++) {
    const z = rng(fall * 104729 + 3);
    const cfg = [STM32C031_TIM3, STM32C031_TIM1, STM32C031_TIM16][z(3)];
    const arr = 2 + z(9), ccr = z(arr + 3), psc = z(4), rcr = cfg.repetition ? z(3) : 0, oc = [0, 1, 2, 3, 6][z(5)];
    const cr1 = (cfg.upDown ? [0, DIR, 0x20, 0x40, 0x60][z(5)] : 0) | CEN;
    const n = 1 + z(2500);
    const lauf = (schritt: number) => {
      const m = make(cfg);
      m.w(R.PSC, psc); m.w(R.ARR, arr); if (cfg.repetition) { m.w(R.RCR, rcr); m.w(R.BDTR, 0x8000); }
      m.w(R.CCMR1, oc << 4); m.w(R.CCR1, ccr); m.w(R.CR1, cr1 & ~CEN); m.w(R.EGR, 1); m.w(R.SR, 0); m.w(R.CR1, cr1);
      for (let c = 0; c < n; c += schritt) m.at(Math.min(n, c + schritt));
      m.w(R.CCER, 1);                                   // Ausgang erst jetzt einschalten: OCxREF muss trotzdem stimmen
      const v = m.tim.view();
      return { cnt: v.cnt, pc: v.pscCount, sr: v.sr, upd: v.updates, rep: v.repCount, down: v.down, cc: v.ccMatches[0], out: m.tim.outputLevel(0), wann: v.updateCycles };
    };
    assert.deepEqual(lauf(n), lauf(1), `Fall ${fall}: ${cfg.name} psc=${psc} arr=${arr} ccr=${ccr} rcr=${rcr} oc=${oc} cr1=${cr1.toString(16)} n=${n}`);
  }
});

test('Gemeldetes nächstes Ereignis kommt nie zu spät: vorher weder Interrupt noch Flanke', () => {
  for (let fall = 0; fall < 500; fall++) {
    const z = rng(fall * 15485863 + 5);
    const cfg = [STM32C031_TIM3, STM32C031_TIM1, STM32C031_TIM16, STM32C031_TIM14][z(4)];
    const bus = createStm32c031Bus();
    let t = 0;
    const ereignisse: number[] = [];
    const tim = attachStm32c031Timer(bus, cfg, {
      now: () => t, raise: () => ereignisse.push(t), rcc: (off) => (off === cfg.rccOffset ? 1 << cfg.rccBit : 0), onOutput: (c) => ereignisse.push(c),
    });
    const w = (reg: number, v: number): void => bus.write32(cfg.base + reg, v);
    const cr1 = (cfg.upDown ? [0, DIR, 0x20, 0x40, 0x60][z(5)] : 0) | (z(2) ? ARPE : 0);
    const arr = 2 + z(12);
    w(R.CR1, cr1); w(R.PSC, z(5)); w(R.ARR, arr); w(R.CCR1, z(arr + 3)); w(R.CCMR1, [0, 1, 2, 3, 6, 7][z(6)] << 4);
    if (cfg.repetition) { w(R.RCR, z(3)); w(R.BDTR, 0x8000); }
    w(R.EGR, 1); w(R.SR, 0); w(R.DIER, z(4)); w(R.CCER, z(2)); w(R.CR1, cr1 | CEN);
    for (let runde = 0; runde < 25; runde++) {
      w(R.SR, 0); ereignisse.length = 0;
      const start = t, n = tim.ticksToNextIrqEvent();
      const bis = Number.isFinite(n) ? n : 400;
      assert.ok(n >= 1, `Fall ${fall}: ${n}`);
      for (let k = 1; k < bis; k++) { t = start + k; tim.sync(); assert.deepEqual(ereignisse, [], `Fall ${fall} (${cfg.name}), Runde ${runde}: gemeldet in ${n}, Ereignis schon nach ${k}`); }
      t = start + bis; tim.sync();
      if (!Number.isFinite(n)) { assert.deepEqual(ereignisse, [], `Fall ${fall}: kein Ereignis gemeldet, aber eins eingetreten`); break; }
    }
  }
});

test('Ausgänge aller Kanäle: OCx und OCxN nach RM0490 Tabelle „Output control bits for complementary OCx and OCxN“', () => {
  for (const cfg of [STM32C031_TIM1, STM32C031_TIM3, STM32C031_TIM16, STM32C031_TIM14]) for (let ch = 0; ch < cfg.channels; ch++) {
    const paar = cfg === STM32C031_TIM1 ? ch < 3 : cfg === STM32C031_TIM16;                    // Kanäle mit OCxN
    for (let bits = 0; bits < 32; bits++) {
      const e = bits & 1, p = (bits >> 1) & 1, ne = (bits >> 2) & 1, np = (bits >> 3) & 1, moe = bits >> 4;
      if (!paar && (ne || np)) continue;
      if (!cfg.repetition && !moe) continue;
      const m = make(cfg), ccmr = ch < 2 ? R.CCMR1 : R.CCMR2, ccrReg = [R.CCR1, R.CCR2, R.CCR3, R.CCR4][ch];
      m.w(R.ARR, 9); m.w(ccrReg, 4); m.w(ccmr, 6 << ((ch & 1) * 8 + 4));
      if (cfg.repetition) m.w(R.BDTR, moe ? 0x8000 : 0);
      m.w(R.CCER, (e | (p << 1) | (ne << 2) | (np << 3)) << (ch * 4)); m.w(R.CR1, CEN);
      for (let c = 0; c < 20; c++) {
        m.at(c);
        const ref = c % 10 < 4, aktiv = moe === 1 || !cfg.repetition;
        const soll = aktiv && e ? ref !== (p === 1) : null, sollN = aktiv && ne ? (e ? !ref : ref) !== (np === 1) : null, wo = `${cfg.name} CH${ch + 1} CCER=${bits.toString(2)} Takt ${c}`;
        assert.equal(m.tim.outputLevel(ch), soll, 'OCx ' + wo);
        if (paar) assert.equal(m.tim.outputLevelN(ch), sollN, 'OCxN ' + wo);
        for (let q = 0; q < 4; q++) if (q !== ch) assert.equal(m.tim.outputLevel(q), null, 'andere Kanäle bleiben frei ' + wo);
      }
    }
  }
});

test('Vorladung und CCxIF je Kanal: jeder Kanal hat seine eigenen Bits in CCMR1/CCMR2, SR und CCRx', () => {
  for (const cfg of [STM32C031_TIM1, STM32C031_TIM3]) for (let ch = 0; ch < 4; ch++) for (const pre of [0, 1]) {
    const m = make(cfg), ccmr = ch < 2 ? R.CCMR1 : R.CCMR2, ccrReg = [R.CCR1, R.CCR2, R.CCR3, R.CCR4][ch], sh = (ch & 1) * 8;
    m.w(R.ARR, 9); for (const r of [R.CCR1, R.CCR2, R.CCR3, R.CCR4]) m.w(r, 200);
    m.w(ccmr, pre << (sh + 3)); m.w(ccrReg, 5); m.w(R.EGR, 1); m.w(R.SR, 0); m.w(R.CR1, CEN);
    m.at(4); assert.equal(m.r(R.SR), 0); m.at(5); assert.equal(m.r(R.SR), 2 << ch, `CC${ch + 1}IF`);
    m.w(R.SR, 0); m.w(ccrReg, 7); assert.equal(m.r(ccrReg), 7);
    m.at(7); assert.equal(m.r(R.SR), pre ? 0 : 2 << ch, 'neuer Wert ' + (pre ? 'erst nach dem Update' : 'sofort'));
    m.at(10); m.w(R.SR, 0); m.at(15); assert.equal(m.r(R.SR), 0); m.at(17); assert.equal(m.r(R.SR), 2 << ch);
    // CCxG setzt das Flag von Hand
    m.w(R.SR, 0); m.w(R.EGR, 2 << ch); assert.equal(m.r(R.SR), 2 << ch);
  }
});

test('Fälligkeit (due, wake): nur bei Bedarf aufgerufen meldet der Timer dieselben Interrupts und Flanken im selben Takt wie bei tick() nach jedem Takt', () => {
  let s = 0x77; const z = (n: number): number => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; };
  let aufrufe = 0, takte = 0, meldungen = 0;
  for (let fall = 0; fall < 240; fall++) {
    const cfg = [STM32C031_TIM1, STM32C031_TIM3, STM32C031_TIM14, STM32C031_TIM16][fall % 4];
    const bau = (sparsam: boolean) => {
      const bus = createStm32c031Bus(), log: string[] = []; let t = 0, faellig = -Infinity, belegt = 0, laenge = 9;   // belegt: bis dahin steht der IRQ an oder sein Handler läuft
      const tim = attachStm32c031Timer(bus, cfg, {
        now: () => t, rcc: (off) => (off === cfg.rccOffset ? 1 << cfg.rccBit : 0), irqBusy: () => t < belegt, wake: () => { faellig = -Infinity; },
        raise: (n) => { if (t >= belegt) { log.push(`${t} IRQ ${n}`); belegt = t + laenge; } }, onOutput: (c) => log.push(`${c} ${tim.outputLevel(0)}${tim.outputLevel(1)}`),
      });
      return { log, w: (r: number, v: number): void => bus.write32(cfg.base + r, v), sr: (): number => bus.read32(cfg.base + R.SR), lang: (n: number): void => { laenge = n; },
        takt(): void { t++; if (sparsam && t < faellig) return; if (sparsam) aufrufe++; tim.tick(); faellig = tim.due; } };
    };
    const a = bau(false), b = bau(true), beide = (f: (x: typeof a) => void): void => { f(a); f(b); };
    beide((x) => { x.w(R.PSC, 0); x.w(R.BDTR, 0x8000); });
    for (let k = 0; k < 40; k++) {
      const reg = [R.CR1, R.CR1, R.ARR, R.CCR1, R.CCR2, R.CCMR1, R.CCER, R.DIER, R.SR, R.EGR, R.PSC, R.CNT][z(12)];
      const v = reg === R.CR1 ? 1 | (z(256) & (cfg.upDown ? 0xfe : 0x8e)) : reg === R.CCMR1 ? ((z(8) << 4) | (z(8) << 12) | (z(2) << 3)) : reg === R.CCER ? z(0x34) & 0x33 : reg === R.DIER ? z(8) : reg === R.EGR ? z(8) : reg === R.SR ? 0 : reg === R.PSC ? z(4) : 1 + z(30);
      const dauer = 1 + z(60), lang = 1 + z(20);
      beide((x) => { x.lang(lang); x.w(reg, v); for (let i = 0; i < dauer; i++) x.takt(); }); takte += dauer;
      assert.equal(b.sr(), a.sr(), `${cfg.name} Fall ${fall}, Schritt ${k}: SR`);
    }
    assert.deepEqual(b.log, a.log, `${cfg.name} Fall ${fall}`); meldungen += a.log.length;
  }
  assert.ok(meldungen > 15_000, `${meldungen} Meldungen`); assert.ok(aufrufe < takte * 0.8, `${aufrufe} Aufrufe in ${takte} Takten`);
});
