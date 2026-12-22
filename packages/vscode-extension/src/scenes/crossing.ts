/**
 * Szene „Bahnübergang mit Zug“: Umwelt-Modell für den Simulator (ohne DOM, ohne vscode, gut testbar).
 *
 * Die Szene treibt die Eingänge des Controllers (Gleiskontakte PA7/PA0, Endlagen PA4/PB1) und liest dessen
 * Ausgänge (Lampen PA1/PA6, Schrankenantrieb PA11). Alle Zeiten kommen aus dem Zyklenzähler der CPU
 * (t = Zyklen / Takt), nie aus der Wanduhr. Pause, Zeitlupe und Einzelschritt gelten daher auch für den Zug.
 *
 * Zug, Kontakte und Autos-Ankünfte werden aus der Zeit BERECHNET (Fahrplan), nicht schrittweise integriert.
 * Zustandsbehaftet sind nur die Schranke (Winkel, Richtung) und die Autos (Warteschlange).
 *
 * Nach jeder Zugfahrt bewertet `evaluateTrain` (reine Funktion) die Flanken der Ausgänge je Teilaufgabe.
 * Die Flanken sammelt die Szene selbst (zyklengenau aus dem GPIO-Protokoll), weil der Ringpuffer der GPIO
 * begrenzt ist (20 000 Einträge) und von anderen Pins überschrieben werden kann.
 *
 * Variante „Servo-Schranke“ (seit 0.9.0, Szene `crossing-servo`): Die Schranke hängt an einem Modellbau-Servo an
 * PC7 (Arduino D9, TIM3_CH2). Pulsbreite 1,0 ms = oben (0°), 2,0 ms = unten (90°), linear dazwischen, außerhalb auf
 * 0°/90° begrenzt; Pulse < 0,5 ms oder > 2,5 ms erkennt der Servo nicht. Der Sollwinkel gilt ab der fallenden Flanke;
 * die Schranke fährt gleichmäßig (90° in 1 s) dorthin. PA11 wird in dieser Variante nicht beachtet.
 *
 * NICHT modelliert: Prellen der Kontakte, elektrische Eigenschaften (Ströme, Lampen-Glühzeit), Trägheit des
 * Schrankenantriebs (Anlauf/Bremsen), Bremsen des Zuges, Gegenverkehr auf dem Gleis, Fußgänger;
 * beim Servo: Totzone, Zittern, kraftloser Servo ohne Pulse (die Schranke bleibt einfach stehen), Stromaufnahme.
 */

import { DEC } from '../i18n.ts';
import type { SimScene, SceneCmd } from './scene.ts';

// ------------------------------------------------------------------ Konstanten (eine Quelle für Modell und Beschreibung)

export const CROSSING = {
  /** Zugtempo in m/s (72 km/h) */
  speed: 20,
  /** Zuglänge in m (Lok und zwei Wagen) */
  length: 60,
  /** Ort des Einschaltkontakts E (m ab linkem Bildrand) */
  contactOnM: 80,
  /** Übergang (Straße) von … bis in m */
  roadFromM: 320,
  roadToM: 330,
  /** Ort des Ausschaltkontakts A */
  contactOffM: 350,
  /** rechter Bildrand */
  rightM: 470,
  /** erster Zug nach Reset (s) */
  firstS: 5,
  /** wählbare Zugabstände (s, Start zu Start) */
  intervals: [30, 35, 45, 60] as readonly number[],
  defaultIntervalS: 35,
  /** Schranke: 90° in dieser Zeit (s) */
  barrierS: 4,
  /** Auswertung am Ende des Nachlaufs (s nach Zugstart) */
  evalS: 28.5,
  /** Autos: alle … s ein Auto (abwechselnd von oben und unten); Überqueren dauert … s */
  carEveryS: 6,
  carCrossS: 2,
  /** erstes Auto nach Reset (s) */
  carFirstS: 3,
  /** so lange nach dem letzten Aufleuchten gilt das Blinklicht für Autofahrer noch als „an“ (s) */
  carLampHoldS: 0.75,
  /** Schranke gilt für Autofahrer als oben bis zu diesem Winkel (°) */
  carBarrierMaxDeg: 2,
  /** höchstens so viele Autos warten je Richtung */
  carQueueMax: 4,
  /** Zeichnung: wartendes Auto (Mitte) so weit vor der Gleismitte (m), Abstand in der Schlange (m).
   *  So weit weg, dass der Schrankenbaum beim Senken ein stehendes Auto nicht berührt. */
  carStopM: 22.5,
  carGapM: 7,
  pins: {
    lampL: 'PA1', lampR: 'PA6', barrier: 'PA11',
    contactOn: 'PA7', contactOff: 'PA0', endDown: 'PA4', endUp: 'PB1',
  },
  /** Variante Servo-Schranke (seit 0.9.0) */
  servo: {
    pin: 'PC7', arduino: 'D9', channel: 'TIM3_CH2',
    /** Pulsbreite für 0° (oben) und 90° (unten) in ms */
    upMs: 1.0, downMs: 2.0,
    /** kürzere/längere Pulse erkennt der Servo nicht (ms) */
    acceptMinMs: 0.5, acceptMaxMs: 2.5,
    /** 90° in … s */
    moveS: 1.0,
    /** Auswertung C0: Periode und Pulsbreite (ms) */
    periodMinMs: 18, periodMaxMs: 22, widthMinMs: 0.9, widthMaxMs: 2.1,
  },
} as const;

/** Zeitpunkte relativ zum Zugstart (s), abgeleitet aus den Konstanten. */
export const TRAIN_T = (() => {
  const v = CROSSING.speed, L = CROSSING.length;
  return {
    onRise: CROSSING.contactOnM / v,                 // 4,0
    onFall: (CROSSING.contactOnM + L) / v,           // 7,0
    roadEnter: CROSSING.roadFromM / v,               // 16,0
    roadLeave: (CROSSING.roadToM + L) / v,           // 19,5
    offRise: CROSSING.contactOffM / v,               // 17,5
    offFall: (CROSSING.contactOffM + L) / v,         // 20,5
    frontRight: CROSSING.rightM / v,                 // 23,5
    gone: (CROSSING.rightM + L) / v,                 // 26,5
    evalAt: CROSSING.evalS,                          // 28,5
  };
})();

/** Phasen eines Zuges (relativ zum Start). „Ruhe“ ist alles außerhalb [onRise; evalAt). */
export const PHASES: ReadonlyArray<{ name: string; from: number; to: number }> = [
  { name: 'Annäherung', from: TRAIN_T.onRise, to: TRAIN_T.roadEnter },
  { name: 'Befahren', from: TRAIN_T.roadEnter, to: TRAIN_T.roadLeave },
  { name: 'Räumen', from: TRAIN_T.roadLeave, to: TRAIN_T.offFall },
  { name: 'Nachlauf', from: TRAIN_T.offFall, to: TRAIN_T.evalAt },
];

export function phaseAt(rel: number): string {
  for (const p of PHASES) if (rel >= p.from && rel < p.to) return p.name;
  return 'Ruhe';
}

// ------------------------------------------------------------------ Auswertung (reine Funktion)

/** Pegelverlauf: Pegel bei `from` und danach die Flanken [Zeit s, Pegel], aufsteigend. */
export interface Signal { init: boolean; edges: Array<[number, boolean]> }

export type CheckStatus = 'pass' | 'fail' | 'open' | 'off';

export interface CheckResult {
  id: 'A1' | 'A2' | 'A3' | 'B1' | 'B2' | 'B3' | 'B4' | 'C0' | 'C1' | 'C2' | 'C3' | 'D1' | 'E1';
  part: 'A' | 'B' | 'C' | 'D' | 'E';
  /** kurze Bezeichnung, z. B. „Blinklicht“ */
  label: string;
  /** pass = ✔, fail = ✘, open = ★ noch offen (neutral), off = grau („nicht programmiert“) */
  status: CheckStatus;
  /** kurzer Text mit Messwert, z. B. „Takt 0,50 Hz – Periode 2,00 s“ */
  text: string;
  star: boolean;
}

export interface TrainResult {
  /** laufende Nummer ab 1 seit dem letzten Zurücksetzen der Auswertung */
  k: number;
  /** Zugstart in s Simulationszeit */
  t0: number;
  checks: CheckResult[];
  summary: 'gesichert' | 'teilweise' | 'ungesichert';
  points: number;
  /** höchstens erreichbare Punkte in benutzten Teilen (★ eingeschlossen) */
  maxPoints: number;
  nearMiss: boolean;
}

export interface EvalInput {
  /** Zugstart (s) */
  t0: number;
  /** Beginn der Ruhephase vor diesem Zug (s); alle Signale beginnen hier */
  from: number;
  PA1: Signal;
  PA6: Signal;
  PA11: Signal;
  /** Schrankenwinkel bei `from` (°) */
  barrier0: number;
  /** seit dem Reset je einmal HIGH gewesen (Stand bei der Auswertung) */
  used: { PA1: boolean; PA6: boolean; PA11: boolean };
  nearMiss?: boolean;
  /** zu viele Flanken – Auswertung nicht möglich */
  overflow?: boolean;
  /** Schranke: 90° in … s (Standard 4) */
  barrierS?: number;
  /**
   * Variante Servo-Schranke: statt PA11 gelten `cmd` (HIGH = Sollwinkel > 0°, „Schranke angesteuert“) und der
   * fertige Schrankenverlauf `track` [s, °]; `pulses` = erkannte und unerkannte Pulse [Beginn s, Breite s].
   * `used.PA11` bedeutet dann „Servo hat einen gültigen Puls bekommen“.
   */
  servo?: { cmd: Signal; track: Array<[number, number]>; pulses: Array<[number, number]> };
}

type Iv = Array<[number, number]>;

/** Zeitabschnitte, in denen das Signal HIGH ist, begrenzt auf [a; b). */
function onIntervals(sig: Signal, a: number, b: number): Iv {
  const out: Iv = [];
  let lvl = sig.init, since = -Infinity;
  for (const [t, l] of sig.edges) {
    if (l === lvl) continue;
    if (lvl) push(out, since, t, a, b);
    lvl = l; since = t;
  }
  if (lvl) push(out, since, Infinity, a, b);
  return out;
}
function push(out: Iv, s: number, e: number, a: number, b: number): void {
  const s1 = Math.max(s, a), e1 = Math.min(e, b);
  if (e1 > s1) out.push([s1, e1]);
}
function union(...ls: Iv[]): Iv {
  const all = ls.flat().sort((x, y) => x[0] - y[0]);
  const out: Iv = [];
  for (const [s, e] of all) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}
function intersect(x: Iv, y: Iv): Iv {
  const out: Iv = [];
  let i = 0, j = 0;
  while (i < x.length && j < y.length) {
    const s = Math.max(x[i][0], y[j][0]), e = Math.min(x[i][1], y[j][1]);
    if (e > s) out.push([s, e]);
    if (x[i][1] < y[j][1]) i++; else j++;
  }
  return out;
}
/** Lücken (LOW-Abschnitte) von iv innerhalb [a; b). */
function gaps(iv: Iv, a: number, b: number): Iv {
  const out: Iv = [];
  let cur = a;
  for (const [s, e] of iv) {
    if (e <= a || s >= b) continue;
    if (s > cur) out.push([cur, Math.min(s, b)]);
    cur = Math.max(cur, e);
  }
  if (cur < b) out.push([cur, b]);
  return out;
}
const total = (iv: Iv): number => iv.reduce((s, [a, b]) => s + (b - a), 0);
function levelAt(sig: Signal, t: number): boolean {
  let l = sig.init;
  for (const [te, le] of sig.edges) { if (te > t) break; l = le; }
  return l;
}
function rises(sig: Signal, a: number, b: number): number[] {
  const out: number[] = [];
  let l = sig.init;
  for (const [t, le] of sig.edges) {
    if (le && !l && t >= a && t < b) out.push(t);
    l = le;
  }
  return out;
}
function edgesIn(sig: Signal, a: number, b: number): number {
  let n = 0, l = sig.init;
  for (const [t, le] of sig.edges) { if (le !== l && t >= a && t < b) n++; l = le; }
  return n;
}
function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Zahl mit Dezimalkomma. */
export function fmt(x: number, d = 1): string {
  return x.toFixed(d).replace('.', DEC).replace(/^-(0([.,]0*)?)$/, '$1');
}

/** Schrankenverlauf aus dem Pegel von PA11: Stützstellen [Zeit, Winkel]; zwischen ihnen linear. */
export function barrierTrack(barrier0: number, pa11: Signal, from: number, to: number, barrierS: number = CROSSING.barrierS): Array<[number, number]> {
  const rate = 90 / barrierS;
  const pts: Array<[number, number]> = [[from, barrier0]];
  let t = from, ang = barrier0, dir = pa11.init ? 1 : -1;
  const advance = (until: number): void => {
    const target = dir > 0 ? 90 : 0;
    const need = Math.abs(target - ang) / rate;
    if (need > 0 && t + need <= until) { t += need; ang = target; pts.push([t, ang]); }
    else if (need > 0) { ang += dir * rate * (until - t); ang = Math.max(0, Math.min(90, ang)); }
    t = until;
  };
  for (const [te, le] of pa11.edges) {
    if (te < from) continue;
    if (te > to) break;
    const nd = le ? 1 : -1;
    if (nd === dir) continue;
    advance(te);
    if (pts[pts.length - 1][0] !== te) pts.push([te, ang]);
    dir = nd;
  }
  advance(to);
  if (pts[pts.length - 1][0] !== to) pts.push([to, ang]);
  return pts;
}
function angleAt(track: Array<[number, number]>, t: number): number {
  if (t <= track[0][0]) return track[0][1];
  for (let i = 1; i < track.length; i++) {
    const [t1, a1] = track[i];
    if (t <= t1) {
      const [t0, a0] = track[i - 1];
      return t1 === t0 ? a1 : a0 + (a1 - a0) * (t - t0) / (t1 - t0);
    }
  }
  return track[track.length - 1][1];
}
/** Abschnitte, in denen die Schranke genau bei `deg` steht. */
function atAngle(track: Array<[number, number]>, deg: number): Iv {
  const out: Iv = [];
  for (let i = 1; i < track.length; i++) {
    if (track[i - 1][1] === deg && track[i][1] === deg) {
      const last = out[out.length - 1];
      if (last && last[1] === track[i - 1][0]) last[1] = track[i][0];
      else out.push([track[i - 1][0], track[i][0]]);
    }
  }
  return out;
}
/** erster Zeitpunkt ≥ a, an dem die Schranke `deg` erreicht (oder dort steht); sonst null */
function reachTime(track: Array<[number, number]>, deg: number, a: number): number | null {
  for (let i = 0; i < track.length; i++) if (track[i][1] === deg && track[i][0] >= a) return track[i][0];
  return angleAt(track, a) === deg ? a : null;
}

/** Ein Blinklicht gilt als „aus“, wenn beide Lampen länger als … s dunkel sind. */
export const BLINK_GAP_S = 0.75;
/** Toleranz je Flanke (s) */
const TOL = 0.02;

// i18n-aus: Auswertung, seit 0.9.0 nicht mehr angezeigt
const LABELS: Record<CheckResult['id'], string> = {
  A1: 'Blinklicht', A2: 'Takt 1 Hz', A3: 'Wechselblinker',
  B1: 'Einschalten', B2: 'bis Zug vorbei', B3: 'Ausschalten', B4: 'Ruhe',
  C1: 'Schranke zu', C2: 'bleibt zu', C3: 'Schranke auf',
  D1: 'Vorwarnzeit', E1: 'Endlagen', C0: 'Servosignal',
};

/** Verlauf auf [a; b] beschneiden (Anfangs- und Endpunkt interpoliert). */
function clipTrack(track: Array<[number, number]>, a: number, b: number): Array<[number, number]> {
  const out: Array<[number, number]> = [[a, angleAt(track, a)]];
  for (const p of track) if (p[0] > a && p[0] < b) out.push([p[0], p[1]]);
  out.push([b, angleAt(track, b)]);
  return out;
}

/**
 * Bewertet eine Zugfahrt (Abschnitt 5 des Auftrags). Zeiten in s absolut; `t0` = Zugstart.
 * Die Signale müssen den Zeitraum [from; t0 + 28,5] abdecken.
 */
export function evaluateTrain(inp: EvalInput, k = 0): TrainResult {
  const t0 = inp.t0;
  const T = (rel: number): number => t0 + rel;
  const end = T(TRAIN_T.evalAt);
  const from = inp.from;
  const usedA = inp.used.PA1 || inp.used.PA6;
  const usedC = inp.used.PA11;
  const usedB = usedA || usedC;
  const usedDE = usedA && usedC;
  const checks: CheckResult[] = [];
  const add = (id: CheckResult['id'], status: CheckStatus, text: string): void => {
    checks.push({ id, part: id[0] as CheckResult['part'], label: LABELS[id], status, text, star: id === 'D1' || id === 'E1' });
  };
  const off = (id: CheckResult['id'], text = 'nicht programmiert'): void => add(id, 'off', text);

  if (inp.overflow) {
    const ids = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', ...(inp.servo ? ['C0'] as const : []), 'C1', 'C2', 'C3', 'D1', 'E1'] as const;
    for (const id of ids) {
      const p = id[0];
      const used = p === 'A' ? usedA : p === 'C' ? usedC : p === 'B' ? usedB : usedDE;
      if (!used) off(id);
      else add(id, id === 'D1' || id === 'E1' ? 'open' : 'fail', 'zu viele Pegelwechsel – Auswertung nicht möglich');
    }
    return finish(checks, k, t0, !!inp.nearMiss);
  }

  const L1 = onIntervals(inp.PA1, from, end);
  const L6 = onIntervals(inp.PA6, from, end);
  const lamps = union(L1, L6);
  const sv = inp.servo;
  const barSig = sv ? sv.cmd : inp.PA11;
  const barName = sv ? 'Servo' : 'PA11';
  const bar = onIntervals(barSig, from, end);
  const track = sv ? clipTrack(sv.track, from, end) : barrierTrack(inp.barrier0, inp.PA11, from, end, inp.barrierS ?? CROSSING.barrierS);
  const activity = union(lamps, bar);
  const firstOn = (iv: Iv, a: number): number | null => { for (const [s, e] of iv) if (e > a) return Math.max(s, a); return null; };

  // ---- A: Blinklicht
  if (!usedA) { off('A1'); off('A2'); off('A3'); }
  else {
    // A1: während „Befahren“ blinkt mindestens eine Lampe (≥ 2 Flanken, ≥ 30 % an)
    const a = T(TRAIN_T.roadEnter), b = T(TRAIN_T.roadLeave), span = b - a;
    const cand: Array<{ n: number; frac: number }> = [];
    if (inp.used.PA1) cand.push({ n: edgesIn(inp.PA1, a, b), frac: total(intersect(L1, [[a, b]])) / span });
    if (inp.used.PA6) cand.push({ n: edgesIn(inp.PA6, a, b), frac: total(intersect(L6, [[a, b]])) / span });
    const ok = cand.find((c) => c.n >= 2 && c.frac >= 0.3);
    if (ok) add('A1', 'pass', `blinkt, ${Math.round(ok.frac * 100)} % an`);
    else {
      const best = cand.reduce((p, c) => (c.frac > p.frac ? c : p), cand[0]);
      if (best.frac === 0) add('A1', 'fail', 'Lampen aus, während der Zug den Übergang befährt');
      else if (best.n < 2 && best.frac > 0.99) add('A1', 'fail', 'Lampe leuchtet dauernd, blinkt nicht');
      else if (best.n < 2) add('A1', 'fail', `blinkt nicht (nur ${best.n} Flanke${best.n === 1 ? '' : 'n'})`);
      else add('A1', 'fail', `Lampe nur ${Math.round(best.frac * 100)} % an (mind. 30 %)`);
    }
    // A2: Takt 1 Hz, Tastverhältnis 40 … 60 %
    const sig = inp.used.PA1 ? inp.PA1 : inp.PA6;
    const pin = inp.used.PA1 ? 'PA1' : 'PA6';
    const r = rises(sig, T(TRAIN_T.onRise), T(TRAIN_T.offFall));
    if (r.length < 2) add('A2', 'fail', `${pin}: zu wenige Blinkimpulse zum Messen`);
    else {
      const per: number[] = [], duty: number[] = [];
      const ivs = onIntervals(sig, from, end);
      for (let i = 1; i < r.length; i++) {
        const p = r[i] - r[i - 1];
        per.push(p);
        const iv = ivs.find(([s]) => Math.abs(s - r[i - 1]) < 1e-9);
        duty.push(iv ? Math.min(iv[1], r[i]) - iv[0] : 0);
      }
      const P = median(per);
      const D = median(duty.map((d, i) => d / per[i]));
      if (P < 0.9 || P > 1.1) add('A2', 'fail', `Takt ${fmt(1 / P, 2)} Hz – Periode ${fmt(P, 2)} s`);
      else if (D < 0.4 || D > 0.6) add('A2', 'fail', `Tastverhältnis ${Math.round(D * 100)} % (soll 40 … 60 %)`);
      else add('A2', 'pass', `Takt ${fmt(1 / P, 2)} Hz, ${Math.round(D * 100)} % an`);
    }
    // A3: Wechselblinker
    if (!(inp.used.PA1 && inp.used.PA6)) off('A3', 'nur eine Lampe programmiert');
    else {
      const wa = T(TRAIN_T.onRise);
      const s0 = firstOn(lamps, wa - 1) ?? null;
      const lastOff = lamps.length ? lamps[lamps.length - 1][1] : null;
      if (s0 === null || lastOff === null || lastOff <= wa) add('A3', 'fail', 'kein Blinken');
      else {
        const bs = Math.max(s0, wa), be = Math.min(lastOff, end);
        const len = be - bs;
        const shrink = (iv: Iv): number => iv.reduce((s, [a, b]) => s + Math.max(0, b - a - TOL), 0);
        const both = shrink(intersect(intersect(L1, L6), [[bs, be]])) / len;
        const none = shrink(gaps(lamps, bs, be)) / len;
        if (both >= 0.05) add('A3', 'fail', `beide Lampen gleichzeitig an: ${Math.round(both * 100)} % der Blinkzeit`);
        else if (none >= 0.05) add('A3', 'fail', `beide Lampen gleichzeitig aus: ${Math.round(none * 100)} % der Blinkzeit`);
        else add('A3', 'pass', 'wechselseitig');
      }
    }
  }

  // ---- B: Reaktion auf die Gleiskontakte
  let lampStart: number | null = null;
  if (!usedB) { off('B1'); off('B2'); off('B3'); off('B4'); }
  else {
    const on = T(TRAIN_T.onRise);
    const before = intersect(activity, [[Math.max(from, on - 1), on]]);
    const ta = firstOn(activity, on);
    if (total(before) > 0) add('B1', 'fail', 'läuft schon ohne Zug (vor dem Einschaltkontakt aktiv)');
    else if (ta === null || ta >= end) add('B1', 'fail', 'keine Reaktion auf den Einschaltkontakt (PA7)');
    else if (ta > T(TRAIN_T.onRise + 1)) add('B1', 'fail', `reagiert ${fmt(ta - on, 1)} s zu spät (soll ≤ 1 s nach PA7)`);
    else add('B1', 'pass', `nach ${fmt(ta - on, 2)} s`);

    // B2: nichts wird vor 19,5 abgeschaltet
    const leave = T(TRAIN_T.roadLeave);
    const bad: string[] = [];
    let lastEnd = -Infinity;
    if (usedA) {
      lampStart = firstOn(lamps, on - 1);
      if (lampStart === null || lampStart >= leave) bad.push('Blinklicht startet nicht');
      else {
        const g = gaps(lamps, lampStart, end).find(([s, e]) => e - s > BLINK_GAP_S);
        const stop = g ? g[0] : end;
        lastEnd = Math.max(lastEnd, stop);
        if (stop < leave - TOL) bad.push(`Blinklicht hört ${fmt(leave - stop, 1)} s zu früh auf`);
      }
    }
    if (usedC) {
      const r = firstOn(bar, on - 1);
      if (r === null || r >= leave) bad.push(sv ? 'Servo senkt die Schranke nicht' : 'PA11 wird nicht HIGH');
      else {
        const iv = bar.find(([s, e]) => e > r)!;
        lastEnd = Math.max(lastEnd, iv[1]);
        if (iv[1] < leave - TOL) bad.push(`Schranke öffnet ${fmt(leave - iv[1], 1)} s zu früh`);
      }
    }
    if (bad.length) add('B2', 'fail', bad.join(' · '));
    else add('B2', 'pass', lastEnd >= end ? 'bleibt an' : `bis ${fmt(lastEnd - t0, 1)} s aktiv`);

    // B3: spätestens bei 28,5 ist alles aus
    const bad3: string[] = [];
    if (usedA && total(intersect(lamps, [[end - 0.8, end]])) > 0) bad3.push(`Blinklicht läuft bei ${fmt(TRAIN_T.evalAt, 1)} s noch`);
    if (usedC && levelAt(barSig, end)) bad3.push(sv ? `Servo bei ${fmt(TRAIN_T.evalAt, 1)} s noch nicht auf „oben“ (1,0 ms)` : `${barName} bei ${fmt(TRAIN_T.evalAt, 1)} s noch HIGH`);
    if (bad3.length) add('B3', 'fail', bad3.join(' · '));
    else {
      const last = activity.length ? activity[activity.length - 1][1] : null;
      add('B3', 'pass', last !== null && last > on ? `aus ab ${fmt(last - t0, 1)} s` : 'alles aus');
    }

    // B4: in der Ruhephase vor dem Zug ist nichts aktiv
    const rest = intersect(activity, [[from, on]]);
    const act = total(rest);
    if (on - from <= 0) add('B4', 'pass', '–');
    else if (act > 0.2) add('B4', 'fail', `in der Ruhephase ${fmt(act, 1)} s aktiv – Autos müssen unnötig warten`);
    else add('B4', 'pass', 'Ruhe');
  }

  // ---- C: Schranke
  if (sv) {
    // C0 (nur Servo): Pulse im Auswertefenster mit Periode 18 … 22 ms und Breite 0,9 … 2,1 ms
    const S = CROSSING.servo;
    const a = T(TRAIN_T.onRise) - 1;
    const ps = sv.pulses.filter(([t]) => t >= a && t < end);
    if (!usedC) off('C0');
    else if (ps.length < 2) add('C0', 'fail', ps.length === 0 ? 'keine Servopulse während der Zugfahrt' : 'nur ein Servopuls');
    else {
      const per = ps.slice(1).map(([t], i) => t - ps[i][0]);
      const P = median(per) * 1000;
      const wMin = Math.min(...ps.map(([, w]) => w)) * 1000, wMax = Math.max(...ps.map(([, w]) => w)) * 1000;
      const gap = Math.max(...per) * 1000;
      if (P < S.periodMinMs || P > S.periodMaxMs) add('C0', 'fail', `Periode ${fmt(P, P < 5 ? 2 : 1)} ms – soll 20 ms (50 Hz)`);
      else if (wMin < S.widthMinMs - 1e-6 || wMax > S.widthMaxMs + 1e-6) add('C0', 'fail', `Pulsbreite ${fmt(wMin, 2)} … ${fmt(wMax, 2)} ms – soll 1,0 … 2,0 ms`);
      else if (gap > 3 * S.periodMaxMs) add('C0', 'fail', `Pulse setzen aus (Lücke ${fmt(gap, 0)} ms)`);
      else add('C0', 'pass', `Periode ${fmt(P, 1)} ms, Puls ${fmt(wMin, 2)} … ${fmt(wMax, 2)} ms`);
    }
  }
  if (!usedC) { off('C1'); off('C2'); off('C3'); }
  else {
    const enter = T(TRAIN_T.roadEnter), leave = T(TRAIN_T.roadLeave);
    const aE = angleAt(track, enter);
    const down = atAngle(track, 90).find(([s, e]) => s <= enter && e >= enter);
    if (aE === 90 && down) add('C1', 'pass', `unten ${fmt(enter - Math.max(down[0], from), 1)} s vor dem Zug`);
    else add('C1', 'fail', `bei Ankunft erst ${Math.round(aE)}°`);
    if (!down) add('C2', 'fail', 'Schranke bei Ankunft nicht unten');
    else if (down[1] < leave - 1e-9) add('C2', 'fail', `Schranke öffnet ${fmt(leave - down[1], 1)} s zu früh`);
    else add('C2', 'pass', 'unten, bis der Zug vorbei ist');
    const aEnd = angleAt(track, end);
    if (aEnd === 0) add('C3', 'pass', 'wieder oben');
    else add('C3', 'fail', aEnd >= 90 ? `Schranke bei ${fmt(TRAIN_T.evalAt, 1)} s noch unten` : `Schranke bei ${fmt(TRAIN_T.evalAt, 1)} s erst bei ${Math.round(90 - aEnd)}° geöffnet`);
  }

  // ---- D/E: Zusatz ★ (nur wenn Lampen und Schranke programmiert)
  if (!usedDE) { off('D1', 'braucht Lampen und Schranke'); off('E1', 'braucht Lampen und Schranke'); }
  else {
    const on = T(TRAIN_T.onRise);
    const fl = firstOn(lamps, on - 1);
    const pr = firstOn(bar, on - 1);
    if (fl === null || pr === null) add('D1', 'open', 'Lampen oder Schranke nicht aktiv');
    else {
      const gap = pr - fl;
      const reach = reachTime(track, 90, pr) ?? end;
      const dark = gaps(lamps, pr, reach).reduce((m, [s, e]) => Math.max(m, e - s), 0);
      if (gap < 3 - TOL) add('D1', 'open', `Schranke senkt sich ${fmt(gap, 1)} s nach Blinkbeginn (soll ≥ 3 s)`);
      else if (dark > BLINK_GAP_S) add('D1', 'open', 'Blinklicht aus, während die Schranke sich senkt');
      else add('D1', 'pass', `${fmt(gap, 1)} s Vorwarnzeit`);
    }
    // E1: Lampen erst aus, wenn die Schranke ganz oben ist
    const bi = pr === null ? undefined : bar.find(([s, e]) => e > pr);
    const fall = bi && bi[1] < end ? bi[1] : null;
    const up = fall === null ? null : reachTime(track, 0, fall);
    const lampIvs = fl === null ? [] : lamps.filter(([, e]) => e > fl);
    const blinkEnd = (() => {
      if (fl === null) return null;
      const g = gaps(lamps, fl, end).find(([s, e]) => e - s > BLINK_GAP_S);
      return g ? g[0] : (lampIvs.length ? lampIvs[lampIvs.length - 1][1] : null);
    })();
    if (up === null || up > end) add('E1', 'open', 'Schranke ist nicht wieder ganz oben');
    else if (blinkEnd === null) add('E1', 'open', 'kein Blinklicht');
    else if (blinkEnd < up - TOL) add('E1', 'open', `Lampen gehen ${fmt(up - blinkEnd, 1)} s vor „Schranke oben“ aus`);
    else add('E1', 'pass', 'Lampen aus erst bei Schranke oben');
  }
  return finish(checks, k, t0, !!inp.nearMiss);
}

function finish(checks: CheckResult[], k: number, t0: number, nearMiss: boolean): TrainResult {
  const st = (id: string): CheckStatus | undefined => checks.find((c) => c.id === id)?.status;
  const a1 = st('A1') === 'pass', c12 = st('C1') === 'pass' && st('C2') === 'pass';
  const summary: TrainResult['summary'] = a1 && c12 && !nearMiss ? 'gesichert' : a1 || c12 ? 'teilweise' : 'ungesichert';
  return {
    k, t0, checks, summary, nearMiss,
    points: checks.filter((c) => c.status === 'pass').length,
    maxPoints: checks.filter((c) => c.status !== 'off').length,
  };
}

// i18n-an
// ------------------------------------------------------------------ Szene (zustandsbehaftet, zyklengenau)

export interface SceneIO {
  /** Treibt einen Eingang des Controllers (null = loslassen) */
  drive(pin: string, level: boolean | null): void;
  /** Aktueller Zyklenzähler */
  now(): number;
}

export interface CarView {
  /** feste Nummer des Autos (für Farbe und Verfolgung über mehrere Bilder) */
  id: number;
  /** 'S' = von oben nach unten, 'N' = von unten nach oben */
  dir: 'S' | 'N';
  /** Weg in m relativ zur Gleismitte in Fahrtrichtung (negativ = noch davor) */
  d: number;
  waiting: boolean;
  nearMiss: boolean;
}

/** Servo-Anzeige (nur Variante Servo-Schranke) */
export interface ServoView {
  pin: string;
  /** letzte Pulsbreite und Periode (ms), null = noch keine */
  widthMs: number | null;
  periodMs: number | null;
  /** letzter Puls wurde erkannt (0,5 … 2,5 ms) */
  recognized: boolean;
  /** Pulse kommen (letzte steigende Flanke vor höchstens 60 ms) */
  active: boolean;
  /** Sollwinkel (°) */
  targetDeg: number;
}

export interface CrossingView {
  id: 'crossing';
  /** Antrieb der Schranke: PA11 HIGH/LOW oder Servo an PC7 (seit 0.9.0) */
  variant: 'pa11' | 'servo';
  servo: ServoView | null;
  /** Simulationszeit (s) */
  t: number;
  intervalS: number;
  train: { visible: boolean; front: number; k: number; rel: number; phase: string };
  /** Sekunden bis zum nächsten automatischen Zug */
  nextTrainS: number;
  canTrainNow: boolean;
  /** Schrankenwinkel 0 (offen) … 90 (zu) */
  barrier: number;
  barrierDir: -1 | 0 | 1;
  inputs: { PA7: boolean; PA0: boolean; PA4: boolean; PB1: boolean };
  outputs: { PA1: boolean; PA6: boolean; PA11: boolean };
  used: { PA1: boolean; PA6: boolean; PA11: boolean };
  /** die letzten 5 Auswertungen, älteste zuerst */
  results: TrainResult[];
  stats: { trains: number; secured: number; partial: number; unsecured: number; streak: number; best: number; points: number; maxPoints: number };
  cars: { list: CarView[]; waitedS: number; nearMiss: boolean; passed: number };
}

const OUT_PINS = ['PA1', 'PA6', 'PA11'] as const;
type OutPin = typeof OUT_PINS[number];
const IN_PINS = ['PA7', 'PA0', 'PA4', 'PB1'] as const;
/** Pins, die die Szene treibt (von der Oberfläche nicht überschreibbar) */
export const CROSSING_OWNED_PINS: readonly string[] = IN_PINS;
const MAX_EDGES = 100_000;

interface Train { t0: number; nearMiss: boolean; evaluated: boolean; restStart: number }
/**
 * Auto. `arrive` = Zeitpunkt, an dem es ungehindert die Haltelinie erreicht hätte (Bezug für die Wartezeit).
 * Bewegung bis zum Warteplatz: ab Zyklus `since` von `fromD` (m) mit `v` (m/s), höchstens bis zum Warteplatz.
 */
interface Car { id: number; dir: 'S' | 'N'; arrive: number; enter: number | null; nearMiss: boolean; fromD: number; since: number; v: number }
/** Anfahrtsweg (m) und -tempo (m/s) neuer Autos; Tempo beim Aufrücken in der Schlange (m/s) */
const CAR_APPROACH_M = 30, CAR_APPROACH_V = 15, CAR_CREEP_V = 6;
type Ev = { at: number; kind: 'start' } | { at: number; kind: 'pin'; pin: string; level: boolean } | { at: number; kind: 'eval'; train: Train }
  | { at: number; kind: 'end' };

export class CrossingScene implements SimScene {
  readonly sceneId: 'crossing' | 'crossing-servo';
  readonly ownedPins: readonly string[] = IN_PINS;
  readonly clockHz: number;
  intervalS: number;
  /** Variante Servo-Schranke (PC7) statt PA11 */
  readonly servoMode: boolean;
  /** Pins, deren Flanken die Szene braucht (vom Simulator aus dem GPIO-Protokoll) */
  readonly watchPins: readonly string[];
  private readonly firstS: number;
  private io: SceneIO | null = null;
  private queue: Ev[] = [];
  private nextStartAt = 0;
  private lastStartAt: number | null = null;
  private trains: Train[] = [];
  private trainCount = 0;
  private lastEvalAt = 0;
  // Ausgänge
  private out: Record<OutPin, boolean> = { PA1: false, PA6: false, PA11: false };
  private used: Record<OutPin, boolean> = { PA1: false, PA6: false, PA11: false };
  private hist: Record<OutPin, { init: boolean; edges: Array<[number, boolean]> }> = {
    PA1: { init: false, edges: [] }, PA6: { init: false, edges: [] }, PA11: { init: false, edges: [] },
  };
  private histFrom = 0;
  private histBarrier = 0;
  private overflow = false;
  // Eingänge (was die Szene treibt)
  private inp: Record<string, boolean> = { PA7: false, PA0: false, PA4: false, PB1: true };
  // Schranke: pos in Zyklen Fahrweg (0 = oben … full = unten)
  private readonly full: number;
  private bPos = 0;
  private bDir: -1 | 0 | 1 = 0;
  private bAt = 0;
  private bTarget = 0;
  // Servo (Variante): letzte Flanken, Messwerte und Verlauf für die Auswertung
  private sRise: number | null = null;
  private sLastRise: number | null = null;
  private sPeriod: number | null = null;
  private sWidth: number | null = null;
  private sRecognized = false;
  /** Schrankenverlauf [Zyklus, Lage] ab histFrom (Lage bei histFrom = sTrackInit) */
  private sTrack: Array<[number, number]> = [];
  private sTrackInit = 0;
  /** „Schranke angesteuert“ (Sollwinkel > 0) als Signal */
  private sCmd: { init: boolean; edges: Array<[number, boolean]> } = { init: false, edges: [] };
  private sPulses: Array<[number, number]> = [];
  // Auswertung
  private results: TrainResult[] = [];
  private stats = { trains: 0, secured: 0, partial: 0, unsecured: 0, streak: 0, best: 0, points: 0, maxPoints: 0 };
  // Autos
  private cars: Car[] = [];
  private nextCarAt = 0;
  private carSeq = 0;
  private carsDue = 0;
  private waitedDone = 0;
  private passed = 0;
  private lastLampOff = -Infinity;
  /** nächstes fälliges Ereignis (Zyklus), für den billigen Vergleich im Ticker (nur lesen) */
  due = 0;

  constructor(opts: { clockHz: number; intervalS?: number; firstS?: number; servo?: boolean }) {
    this.clockHz = opts.clockHz;
    this.intervalS = CrossingScene.validInterval(opts.intervalS);
    this.firstS = opts.firstS ?? CROSSING.firstS;
    this.servoMode = !!opts.servo;
    this.sceneId = this.servoMode ? 'crossing-servo' : 'crossing';
    this.watchPins = this.servoMode ? ['PA1', 'PA6', CROSSING.servo.pin] : ['PA1', 'PA6', 'PA11'];
    this.full = Math.round((this.servoMode ? CROSSING.servo.moveS : CROSSING.barrierS) * this.clockHz);
    this.reset();
  }

  static validInterval(s: number | undefined): number {
    const v = Number(s);
    return CROSSING.intervals.includes(v) ? v : CROSSING.defaultIntervalS;
  }

  private cyc(s: number): number { return Math.round(s * this.clockHz); }
  private sec(c: number): number { return c / this.clockHz; }
  private now(): number { return this.io ? this.io.now() : 0; }

  /** Verbindet die Szene mit (neuer) Hardware und treibt die Eingänge. */
  attach(io: SceneIO): void {
    this.io = io;
    for (const p of IN_PINS) io.drive(p, this.inp[p]);
  }

  /** Lässt alle Eingänge los und trennt die Szene. */
  detach(): void {
    if (this.io) for (const p of IN_PINS) this.io.drive(p, null);
    this.io = null;
  }

  /**
   * Zustand wie nach dem Reset: erster Zug 5 s nach der aktuellen Simulationszeit (nach einem Reset der
   * Simulation also bei t = 5 s), Schranke oben. Die Auswertung wird ebenfalls zurückgesetzt.
   */
  reset(): void {
    const base = this.now();
    this.queue = [];
    this.trains = [];
    this.trainCount = 0;
    this.lastEvalAt = base;
    this.out = { PA1: false, PA6: false, PA11: false };
    this.used = { PA1: false, PA6: false, PA11: false };
    for (const p of OUT_PINS) this.hist[p] = { init: false, edges: [] };
    this.histFrom = base;
    this.histBarrier = 0;
    this.overflow = false;
    this.bPos = 0; this.bDir = 0; this.bAt = base; this.bTarget = 0;
    this.sRise = null; this.sLastRise = null; this.sPeriod = null; this.sWidth = null; this.sRecognized = false;
    this.sTrack = []; this.sTrackInit = 0; this.sCmd = { init: false, edges: [] }; this.sPulses = [];
    this.lastStartAt = null;
    this.nextStartAt = base + this.cyc(this.firstS);
    this.push({ at: this.nextStartAt, kind: 'start' });
    this.cars = [];
    this.nextCarAt = base + this.cyc(CROSSING.carFirstS);
    this.carSeq = 0;
    this.carsDue = base;
    this.lastLampOff = -Infinity;
    this.resetScore();
    this.setInputs({ PA7: false, PA0: false, PA4: false, PB1: true });
    this.updateDue();
  }

  /** Auswertung (Ergebniskarten, Zähler, Wartezeit der Autos) zurücksetzen. Der Zug fährt weiter. */
  resetScore(): void {
    this.results = [];
    this.stats = { trains: 0, secured: 0, partial: 0, unsecured: 0, streak: 0, best: 0, points: 0, maxPoints: 0 };
    this.trainCount = 0;
    this.waitedDone = 0;
    this.passed = 0;
    const now = this.now();
    for (const c of this.cars) if (c.enter === null) c.arrive = Math.max(c.arrive, now);
  }

  private setInputs(v: Record<string, boolean>): void {
    for (const [p, l] of Object.entries(v)) {
      if (this.inp[p] === l) continue;
      this.inp[p] = l;
      this.io?.drive(p, l);
    }
  }

  private push(e: Ev): void {
    this.queue.push(e);
    this.queue.sort((a, b) => a.at - b.at);
  }

  // ---------------------------------------------------------------- Bedienung

  private trainVisible(now: number): Train | null {
    for (const t of this.trains) if (now >= t.t0 && now < t.t0 + this.cyc(TRAIN_T.gone)) return t;
    return null;
  }

  setOption(v: number): void { this.setInterval(v); }

  command(cmd: SceneCmd): boolean {
    if (cmd === 'trainNow') return this.trainNow();
    if (cmd === 'resetScore') { this.resetScore(); return true; }
    return false;
  }

  /** „Nächster Zug jetzt“: nur möglich, wenn kein Zug im Bild ist. */
  trainNow(): boolean {
    const now = this.now();
    this.advanceTo(now);
    if (this.trainVisible(now)) return false;
    this.queue = this.queue.filter((e) => e.kind !== 'start');
    this.startTrain(now);
    this.updateDue();
    return true;
  }

  /** Zugabstand ändern (30/35/45/60 s). Der nächste Zug kommt einen neuen Abstand nach dem letzten Start. */
  setInterval(s: number): void {
    const v = CrossingScene.validInterval(s);
    if (v === this.intervalS) return;
    this.intervalS = v;
    const last = this.lastStartAt;
    if (last === null) return;   // vor dem ersten Zug: bleibt bei firstS
    const now = this.now();
    this.queue = this.queue.filter((e) => e.kind !== 'start');
    this.nextStartAt = Math.max(now, last + this.cyc(v));
    this.push({ at: this.nextStartAt, kind: 'start' });
    this.updateDue();
  }

  // ---------------------------------------------------------------- Ablauf

  /** Ausgangsflanke des Controllers (vom Simulator aus dem GPIO-Protokoll, Zyklus exakt). */
  outputEdge(pin: string, level: boolean, cycle: number): void {
    if (this.servoMode && pin === CROSSING.servo.pin) { this.advanceTo(cycle); this.servoEdge(level, cycle); this.updateDue(); return; }
    if (pin !== 'PA1' && pin !== 'PA6' && pin !== 'PA11') return;
    if (this.servoMode && pin === 'PA11') return;   // Servo-Variante: PA11 hat keine Wirkung
    this.advanceTo(cycle);
    if (this.out[pin] === level) return;
    this.out[pin] = level;
    if (level) this.used[pin] = true;
    const h = this.hist[pin];
    if (h.edges.length < MAX_EDGES) h.edges.push([cycle, level]);
    else this.overflow = true;
    if (pin === 'PA11') this.barrierCommand(level, cycle);
    else if (!level && !this.out.PA1 && !this.out.PA6) this.lastLampOff = cycle;
    this.carsDue = Math.min(this.carsDue, cycle);
    this.updateDue();
  }

  /** Nach jedem CPU-Schritt aufrufen (billig, solange nichts fällig ist). */
  tick(): void {
    const now = this.now();
    if (now < this.due) return;
    this.advanceTo(now);
  }

  /** Zyklen bis zum nächsten eigenen Ereignis (für das Überspringen von Warteschleifen). */
  nextEventCycles(): number {
    return Math.max(0, this.due - this.now());
  }

  private updateDue(): void {
    let d = this.queue.length ? this.queue[0].at : Infinity;
    if (this.carsDue < d) d = this.carsDue;
    this.due = d;
  }

  private advanceTo(c: number): void {
    for (;;) {
      const qn = this.queue.length ? this.queue[0].at : Infinity;
      const cn = this.carsDue;
      const n = Math.min(qn, cn);
      if (n > c) break;
      if (qn <= cn) {
        const e = this.queue.shift()!;
        this.handle(e);
      } else this.runCars(cn);
    }
    this.updateDue();
  }

  private handle(e: Ev): void {
    switch (e.kind) {
      case 'start': this.startTrain(e.at); break;
      case 'pin': this.setInputs({ [e.pin]: e.level }); break;
      case 'eval': this.evaluate(e.train, e.at); break;
      case 'end': this.barrierEnd(e.at); break;
    }
  }

  private startTrain(at: number): void {
    // Ruhephase dieses Zuges beginnt mit der Auswertung des vorigen (auch wenn die noch aussteht)
    const restStart = this.trains.reduce((m, t) => Math.max(m, t.t0 + this.cyc(TRAIN_T.evalAt)), this.lastEvalAt);
    const tr: Train = { t0: at, nearMiss: false, evaluated: false, restStart };
    this.trains.push(tr);
    this.lastStartAt = at;
    const c = (s: number): number => at + this.cyc(s);
    this.push({ at: c(TRAIN_T.onRise), kind: 'pin', pin: 'PA7', level: true });
    this.push({ at: c(TRAIN_T.onFall), kind: 'pin', pin: 'PA7', level: false });
    this.push({ at: c(TRAIN_T.offRise), kind: 'pin', pin: 'PA0', level: true });
    this.push({ at: c(TRAIN_T.offFall), kind: 'pin', pin: 'PA0', level: false });
    this.push({ at: c(TRAIN_T.evalAt), kind: 'eval', train: tr });
    this.nextStartAt = at + this.cyc(this.intervalS);
    this.push({ at: this.nextStartAt, kind: 'start' });
  }

  // ---------------------------------------------------------------- Schranke

  /** Lage (Zyklen Fahrweg, 0 = oben … full = unten) zum Zyklus c: gleichmäßig auf den Sollwert zu. */
  private posAt(c: number): number {
    if (this.bDir === 0) return this.bPos;
    const p = this.bPos + this.bDir * (c - this.bAt);
    return this.bDir > 0 ? Math.min(this.bTarget, p) : Math.max(this.bTarget, p);
  }

  private barrierCommand(down: boolean, c: number): void {
    this.setTarget(down ? this.full : 0, c);
  }

  /** Neuer Sollwert der Schranke (Lage in Zyklen Fahrweg). PA11: 0 oder full; Servo: jeder Wert dazwischen. */
  private setTarget(t: number, c: number): void {
    if (t === this.bTarget && (this.bDir !== 0 || this.posAt(c) === t)) return;   // nichts Neues
    this.bPos = this.posAt(c);
    this.bAt = c;
    this.bTarget = t;
    this.queue = this.queue.filter((e) => e.kind !== 'end');
    this.trackPoint(c, this.bPos);
    if (this.bPos === t) { this.bDir = 0; return; }
    this.bDir = t > this.bPos ? 1 : -1;
    this.setInputs({ PA4: false, PB1: false });
    this.push({ at: c + Math.abs(t - this.bPos), kind: 'end' });
  }

  private barrierEnd(c: number): void {
    this.bPos = this.posAt(c);
    this.bAt = c;
    this.bDir = 0;
    this.trackPoint(c, this.bPos);
    this.setInputs({ PA4: this.bPos === this.full, PB1: this.bPos === 0 });
    this.carsDue = Math.min(this.carsDue, c);
  }

  /** Schrankenwinkel in ° zum Zyklus c */
  barrierDeg(c = this.now()): number {
    return (this.posAt(c) / this.full) * 90;
  }

  private trackPoint(c: number, pos: number): void {
    if (!this.servoMode) return;
    if (this.sTrack.length < MAX_EDGES) this.sTrack.push([c, pos]); else this.overflow = true;
  }

  /** Servo: Flanke an PC7. Der Sollwinkel gilt ab der fallenden Flanke eines erkannten Pulses. */
  private servoEdge(level: boolean, c: number): void {
    const S = CROSSING.servo;
    if (level) {
      if (this.sLastRise !== null) this.sPeriod = c - this.sLastRise;
      this.sLastRise = c;
      this.sRise = c;
      return;
    }
    if (this.sRise === null) return;
    const w = c - this.sRise;
    if (this.sPulses.length < MAX_EDGES) this.sPulses.push([this.sRise, w]); else this.overflow = true;
    this.sRise = null;
    this.sWidth = w;
    const ms = (w / this.clockHz) * 1000;
    this.sRecognized = ms >= S.acceptMinMs && ms <= S.acceptMaxMs;
    if (!this.sRecognized) return;
    this.used.PA11 = true;   // „Schranke programmiert“
    const deg = Math.max(0, Math.min(90, ((ms - S.upMs) / (S.downMs - S.upMs)) * 90));
    const t = Math.round((deg / 90) * this.full);
    const cmd = t > 0;
    const last = this.sCmd.edges.length ? this.sCmd.edges[this.sCmd.edges.length - 1][1] : this.sCmd.init;
    if (cmd !== last) this.sCmd.edges.push([c, cmd]);
    this.setTarget(t, c);
  }

  /** Servo-Verlauf [s, °] von Zyklus fromC bis toC (fromC ≥ histFrom); zwischen den Punkten linear. */
  private servoTrackSec(fromC: number, toC: number): Array<[number, number]> {
    const deg = (pos: number): number => (pos / this.full) * 90;
    const pts: Array<[number, number]> = [[this.sec(this.histFrom), deg(this.sTrackInit)]];
    for (const [c, p] of this.sTrack) pts.push([this.sec(c), deg(p)]);
    const now = this.now();
    pts.push([this.sec(Math.max(now, this.histFrom)), deg(this.posAt(now))]);
    return clipTrack(pts, this.sec(fromC), this.sec(Math.max(fromC, toC)));
  }

  // ---------------------------------------------------------------- Auswertung

  private signalFrom(pin: OutPin, fromC: number): Signal {
    return this.sigFrom(this.hist[pin], fromC);
  }

  private sigFrom(h: { init: boolean; edges: Array<[number, boolean]> }, fromC: number): Signal {
    let init = h.init;
    const edges: Array<[number, boolean]> = [];
    for (const [c, l] of h.edges) {
      if (c <= fromC) init = l;
      else edges.push([this.sec(c), l]);
    }
    return { init, edges };
  }

  private evaluate(tr: Train, at: number): void {
    tr.evaluated = true;
    const from = Math.max(tr.restStart, this.histFrom);
    const barrier0 = this.histBarrierAt(from);
    const res = evaluateTrain({
      t0: this.sec(tr.t0), from: this.sec(from),
      PA1: this.signalFrom('PA1', from), PA6: this.signalFrom('PA6', from), PA11: this.signalFrom('PA11', from),
      barrier0, used: { ...this.used }, nearMiss: tr.nearMiss, overflow: this.overflow,
      servo: this.servoMode ? {
        cmd: this.sigFrom(this.sCmd, from),
        track: this.servoTrackSec(from, at),
        pulses: this.sPulses.filter(([c]) => c > from).map(([c, w]) => [this.sec(c), w / this.clockHz] as [number, number]),
      } : undefined,
    }, ++this.trainCount);
    this.results.push(res);
    if (this.results.length > 5) this.results.shift();
    const s = this.stats;
    s.trains++;
    if (res.summary === 'gesichert') { s.secured++; s.streak++; s.best = Math.max(s.best, s.streak); }
    else { s.streak = 0; if (res.summary === 'teilweise') s.partial++; else s.unsecured++; }
    s.points += res.points;
    s.maxPoints += res.maxPoints;
    this.lastEvalAt = at;
    this.trains = this.trains.filter((t) => !t.evaluated);
    this.prune(at);
  }

  /** Schrankenwinkel (°) zum Zyklus c aus dem gespeicherten Verlauf (c ≥ histFrom). */
  private histBarrierAt(c: number): number {
    if (this.servoMode) { const tr = this.servoTrackSec(this.histFrom, c); return tr[tr.length - 1][1]; }
    const pa = this.signalFrom('PA11', this.histFrom);
    const track = barrierTrack(this.histBarrier, pa, this.sec(this.histFrom), this.sec(Math.max(c, this.histFrom)));
    return track[track.length - 1][1];
  }

  /** Verlauf vor c verwerfen (Pegel und Schrankenwinkel bei c bleiben als Anfangswerte). */
  private prune(c: number): void {
    const keep = this.trains.length ? Math.min(c, ...this.trains.map((t) => t.restStart)) : c;
    if (keep <= this.histFrom) return;
    this.histBarrier = this.histBarrierAt(keep);
    for (const p of OUT_PINS) {
      const h = this.hist[p];
      let init = h.init;
      let i = 0;
      while (i < h.edges.length && h.edges[i][0] <= keep) { init = h.edges[i][1]; i++; }
      h.init = init;
      h.edges = h.edges.slice(i);
    }
    if (this.servoMode) {
      const tr = this.servoTrackSec(keep, keep);
      this.sTrackInit = Math.round((tr[tr.length - 1][1] / 90) * this.full);
      this.sTrack = this.sTrack.filter(([c]) => c > keep);
      let init = this.sCmd.init, i = 0;
      while (i < this.sCmd.edges.length && this.sCmd.edges[i][0] <= keep) { init = this.sCmd.edges[i][1]; i++; }
      this.sCmd = { init, edges: this.sCmd.edges.slice(i) };
      this.sPulses = this.sPulses.filter(([c]) => c > keep);
    }
    this.histFrom = keep;
    this.overflow = false;
  }

  // ---------------------------------------------------------------- Autos (Kür)

  /** Dürfen Autos auf den Übergang fahren? (Lampe aus seit ≥ 0,75 s und Schranke ≤ 2°) */
  private carAllowed(c: number): boolean {
    if (this.out.PA1 || this.out.PA6) return false;
    if (c < this.lastLampOff + this.cyc(CROSSING.carLampHoldS)) return false;
    return this.barrierDeg(c) <= CROSSING.carBarrierMaxDeg + 1e-9;
  }

  /** Frühester Zyklus ≥ c, ab dem die Durchfahrt ohne neue Ausgangsflanken erlaubt wird (Infinity = nie). */
  private allowedFrom(c: number): number {
    if (this.out.PA1 || this.out.PA6) return Infinity;
    let t = Math.max(c, this.lastLampOff + this.cyc(CROSSING.carLampHoldS));
    const lim = (CROSSING.carBarrierMaxDeg / 90) * this.full;
    const p = this.posAt(t);
    if (p > lim) {
      if (this.bDir >= 0) return Infinity;
      t = this.bAt + Math.ceil(this.bPos - lim);
    }
    return t;
  }

  /** Warteplatz (m vor der Gleismitte, negativ) für Platz `slot` in der Schlange (0 = Haltelinie). */
  private static goal(slot: number): number {
    return -CROSSING.carStopM - slot * CROSSING.carGapM;
  }

  /** Lage eines wartenden/anfahrenden Autos zum Zyklus c (m), höchstens bis zu seinem Warteplatz. */
  private carPos(x: Car, slot: number, c: number): number {
    return Math.min(CrossingScene.goal(slot), x.fromD + x.v * this.sec(c - x.since));
  }

  private runCars(c: number): void {
    const every = this.cyc(CROSSING.carEveryS), cross = this.cyc(CROSSING.carCrossS), head = this.cyc(1.2);
    const leaveAll = this.cyc(CROSSING.carCrossS + 2);
    // neue Ankünfte (abwechselnd S/N); sie fahren bis zu ihrem Platz in der Schlange
    while (this.nextCarAt <= c) {
      const dir: 'S' | 'N' = this.carSeq % 2 === 0 ? 'S' : 'N';
      this.carSeq++;
      const waiting = this.cars.filter((x) => x.dir === dir && x.enter === null).length;
      if (waiting < CROSSING.carQueueMax) {
        const t0 = this.nextCarAt;
        this.cars.push({
          id: this.carSeq, dir, arrive: t0 + this.cyc(CAR_APPROACH_M / CAR_APPROACH_V), enter: null, nearMiss: false,
          fromD: CrossingScene.goal(waiting) - CAR_APPROACH_M, since: t0, v: CAR_APPROACH_V,
        });
      }
      this.nextCarAt += every;
    }
    // das vorderste Auto fährt los, wenn es an der Haltelinie steht und die Durchfahrt erlaubt ist
    let next = this.nextCarAt;
    for (const dir of ['S', 'N'] as const) {
      const lane = this.cars.filter((x) => x.dir === dir);
      const lastEnter = lane.reduce((m, x) => (x.enter !== null ? Math.max(m, x.enter) : m), -Infinity);
      const queue = lane.filter((x) => x.enter === null);
      const first = queue[0];
      if (!first) continue;
      const atLine = first.since + this.cyc(Math.max(0, CrossingScene.goal(0) - first.fromD) / first.v);
      const ready = Math.max(atLine, lastEnter + head);
      if (ready > c) { next = Math.min(next, ready); continue; }
      if (this.carAllowed(c)) {
        // Die übrigen rücken ab jetzt sichtbar einen Platz auf (kein Springen)
        queue.slice(1).forEach((x, i) => {
          const slotOld = i + 1;
          const p = this.carPos(x, slotOld, c);
          const moving = p < CrossingScene.goal(slotOld) - 1e-9;
          x.fromD = p; x.since = c; x.v = moving ? x.v : CAR_CREEP_V;
        });
        first.enter = c;
        this.waitedDone += Math.max(0, this.sec(c - first.arrive));
        // Beinahe-Unfall: Auto auf dem Übergang, während der Zug ihn besetzt
        for (const tr of this.trains) {
          const a = tr.t0 + this.cyc(TRAIN_T.roadEnter), b = tr.t0 + this.cyc(TRAIN_T.roadLeave);
          if (c < b && c + cross > a) { first.nearMiss = true; tr.nearMiss = true; }
        }
        next = Math.min(next, c + head);
      } else next = Math.min(next, this.allowedFrom(c));
    }
    // abgefahrene Autos entfernen
    const before = this.cars.length;
    this.cars = this.cars.filter((x) => x.enter === null || c < x.enter + leaveAll);
    this.passed += before - this.cars.length;
    for (const x of this.cars) if (x.enter !== null) next = Math.min(next, x.enter + leaveAll);
    this.carsDue = Math.max(next, c + 1);
  }

  private carsView(now: number): CrossingView['cars'] {
    const list: CarView[] = [];
    let waited = this.waitedDone;
    const t = this.sec(now);
    for (const dir of ['S', 'N'] as const) {
      let slot = 0;
      for (const x of this.cars.filter((y) => y.dir === dir)) {
        if (x.enter === null) {
          const d = this.carPos(x, slot, now);
          const standing = d >= CrossingScene.goal(slot) - 1e-9;
          list.push({ id: x.id, dir, d, waiting: standing && (slot > 0 || t > this.sec(x.arrive)), nearMiss: false });
          waited += Math.max(0, t - this.sec(x.arrive));
          slot++;
        } else {
          const dt = this.sec(now - x.enter);
          // von der Haltelinie über den Übergang: in carCrossS bis gleich weit hinter die Gleismitte
          const v = (2 * CROSSING.carStopM) / CROSSING.carCrossS;
          list.push({ id: x.id, dir, d: -CROSSING.carStopM + dt * v, waiting: false, nearMiss: x.nearMiss });
        }
      }
    }
    return { list, waitedS: waited, nearMiss: this.cars.some((x) => x.nearMiss), passed: this.passed };
  }

  // ---------------------------------------------------------------- Ansicht

  view(): CrossingView {
    const now = this.now();
    const t = this.sec(now);
    const tr = this.trainVisible(now) ?? [...this.trains].reverse().find((x) => now >= x.t0) ?? null;
    const rel = tr ? this.sec(now - tr.t0) : -1;
    const visible = !!tr && rel < TRAIN_T.gone;
    const startEv = this.queue.find((e) => e.kind === 'start');
    return {
      id: 'crossing', t, intervalS: this.intervalS,
      train: {
        visible, front: visible ? rel * CROSSING.speed : 0, k: tr ? this.stats.trains + Math.max(0, this.trains.indexOf(tr)) + 1 : 0,
        rel: tr ? rel : 0, phase: tr && rel < TRAIN_T.evalAt ? phaseAt(rel) : 'Ruhe',
      },
      nextTrainS: startEv ? Math.max(0, this.sec(startEv.at - now)) : 0,
      canTrainNow: !this.trainVisible(now),
      barrier: this.barrierDeg(now),
      barrierDir: this.posAt(now) === this.bTarget ? 0 : this.bDir,
      variant: this.servoMode ? 'servo' : 'pa11',
      servo: this.servoMode ? {
        pin: CROSSING.servo.pin,
        widthMs: this.sWidth === null ? null : (this.sWidth / this.clockHz) * 1000,
        periodMs: this.sPeriod === null ? null : (this.sPeriod / this.clockHz) * 1000,
        recognized: this.sRecognized,
        active: this.sLastRise !== null && now - this.sLastRise <= this.cyc(0.06),
        targetDeg: (this.bTarget / this.full) * 90,
      } : null,
      inputs: { PA7: this.inp.PA7, PA0: this.inp.PA0, PA4: this.inp.PA4, PB1: this.inp.PB1 },
      outputs: { ...this.out },
      used: { ...this.used },
      results: this.results.map((r) => ({ ...r, checks: r.checks.map((c) => ({ ...c })) })),
      stats: { ...this.stats },
      cars: this.carsView(now),
    };
  }
}
