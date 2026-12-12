/**
 * „Eigener Aufbau“ (seit 0.17.0): Aufbau-Datei `*.elam` lesen und prüfen, Netze bilden und die Schaltung rechnen.
 *
 * Datei (JSON):
 *   { "elam": 1, "titel": "…", "aufgabe": "…",
 *     "bauteile": [ { "id": "LED1", "typ": "led", "x": 760, "y": 320, "eig": { "farbe": "rot" } }, … ],
 *     "drähte":   [ [ "Platine:D7", "R1:1", "grün", [[x, y], …] ], … ] }
 * Anschlüsse heißen `Bauteil:Pin`; an der Platine `Platine:<Leistenpin | Arduino-Name | Port-Pin | GND | 3V3 | 5V>`.
 *
 * Rechenmodell (bewusst einfach, keine SPICE-Simulation):
 *  - Drähte und geschlossene Taster/Schalter verbinden widerstandslos → Netze.
 *  - Feste Spannungen: GND 0 V, 3V3 3,3 V, 5V 5 V. Port-Pin als Ausgang: 3,3 V bzw. 0 V über 40 Ω (Innenwiderstand);
 *    als Eingang mit Pull-up/Pull-down: 40 kΩ nach 3,3 V bzw. 0 V; sonst hochohmig.
 *  - Widerstand und Poti als Widerstände; LED als Diode mit Flussspannung U_F und 15 Ω Bahnwiderstand (leitet nur
 *    in Flussrichtung, wird iterativ ein-/ausgeschaltet).
 *  - Netz ohne Verbindung zu einer Spannungsquelle → „offen“. Feste Quellen mit verschiedener Spannung im selben
 *    Netz → „Kurzschluss“. Strom aus einem Port-Pin über 25 mA → „überlastet“.
 */
import { BOARD_PINS, LOCKED, findBoardPin, isPortPin } from './nucleo-board.ts';

export const VDD = 3.3;
export const R_OUT = 40;
export const R_PULL = 40_000;
export const I_MAX_PIN = 0.025;
export const LED_RS = 15;
export const LED_VF: Readonly<Record<string, number>> = { rot: 1.9, gelb: 2.0, gruen: 2.1, blau: 2.9, weiss: 2.9 };
export const LED_I_MAX = 0.02;

export type PartType = 'widerstand' | 'led' | 'rgb-led' | 'taster' | 'schalter' | 'poti' | 'verteiler';
export const PART_PINS: Readonly<Record<PartType, readonly string[]>> = {
  widerstand: ['1', '2'], led: ['A', 'K'], 'rgb-led': ['R', 'G', 'B', 'K'], taster: ['1', '2'],
  schalter: ['1', '2', '3'], poti: ['1', 'S', '2'], verteiler: ['-', '+'],
};
export const PART_NAMES: Readonly<Record<PartType, string>> = {
  widerstand: 'Widerstand', led: 'LED', 'rgb-led': 'RGB-LED', taster: 'Taster', schalter: 'Schiebeschalter', poti: 'Poti', verteiler: 'Verteiler',
};

export interface AufbauPart {
  id: string;
  typ: PartType;
  x: number;
  y: number;
  drehung: 0 | 90 | 180 | 270;
  eig: Record<string, string | number | boolean>;
}
export interface AufbauWire { from: string; to: string; farbe: string; punkte: Array<[number, number]> }
export interface AufbauConfig { titel: string; aufgabe: string; bauteile: AufbauPart[]; draehte: AufbauWire[] }
export interface Problem { level: 'fehler' | 'warnung' | 'hinweis'; text: string }

const TYPES = Object.keys(PART_PINS) as PartType[];

function num(v: unknown, d: number): number { const n = Number(v); return Number.isFinite(n) ? n : d; }

export function normColor(c: unknown): string {
  const s = String(c ?? '').toLowerCase().replace('ü', 'ue').replace('ß', 'ss');
  return s in LED_VF ? s : 'rot';
}

/** Liest die Datei. `errors` = Fehler, wegen derer der Aufbau nicht benutzt werden kann. */
export function parseAufbau(text: string): { config: AufbauConfig | null; errors: string[] } {
  let raw: any;
  try { raw = JSON.parse(text); } catch (e) { return { config: null, errors: [`Datei ist kein gültiges JSON: ${(e as Error).message}`] }; }
  if (!raw || typeof raw !== 'object') return { config: null, errors: ['Datei enthält kein JSON-Objekt.'] };
  const errors: string[] = [];
  const bauteile: AufbauPart[] = [];
  const ids = new Set<string>();
  for (const [i, p] of (Array.isArray(raw.bauteile) ? raw.bauteile : []).entries()) {
    const id = String(p?.id ?? '').trim();
    const typ = String(p?.typ ?? '').trim().toLowerCase() as PartType;
    if (!id || !/^[A-Za-z][A-Za-z0-9_]{0,11}$/.test(id)) { errors.push(`Bauteil ${i + 1}: ungültige id „${id}“ (Buchstabe, dann Buchstaben/Ziffern, höchstens 12 Zeichen).`); continue; }
    if (id.toLowerCase() === 'platine') { errors.push('Die id „Platine“ ist für das NUCLEO reserviert.'); continue; }
    if (ids.has(id)) { errors.push(`Bauteil-id „${id}“ kommt doppelt vor.`); continue; }
    if (!TYPES.includes(typ)) { errors.push(`Bauteil ${id}: unbekannter Typ „${p?.typ}“ (möglich: ${TYPES.join(', ')}).`); continue; }
    ids.add(id);
    const d = num(p.drehung, 0);
    bauteile.push({ id, typ, x: num(p.x, 0), y: num(p.y, 0), drehung: (d === 90 || d === 180 || d === 270 ? d : 0), eig: p.eig && typeof p.eig === 'object' ? p.eig : {} });
  }
  const draehte: AufbauWire[] = [];
  const list = Array.isArray(raw['drähte']) ? raw['drähte'] : Array.isArray(raw.draehte) ? raw.draehte : [];
  for (const [i, w] of list.entries()) {
    if (!Array.isArray(w) || w.length < 2) { errors.push(`Draht ${i + 1}: erwartet [von, nach, farbe, punkte].`); continue; }
    const from = String(w[0]).trim(), to = String(w[1]).trim();
    const pts: Array<[number, number]> = Array.isArray(w[3]) ? w[3].filter((q: unknown) => Array.isArray(q) && q.length === 2).map((q: number[]) => [num(q[0], 0), num(q[1], 0)] as [number, number]) : [];
    let ok = true;
    for (const t of [from, to]) {
      const msg = checkTerminal(t, bauteile);
      if (msg) { errors.push(`Draht ${i + 1} (${from} → ${to}): ${msg}`); ok = false; }
    }
    if (ok) draehte.push({ from, to, farbe: String(w[2] ?? ''), punkte: pts });
  }
  const config: AufbauConfig = {
    titel: String(raw.titel ?? '').trim() || 'Ohne Titel',
    aufgabe: String(raw.aufgabe ?? '').trim(),
    bauteile, draehte,
  };
  return { config, errors };
}

function checkTerminal(t: string, parts: AufbauPart[]): string | null {
  const k = t.indexOf(':');
  if (k < 0) return `Anschluss „${t}“ ohne Doppelpunkt (Bauteil:Pin).`;
  const who = t.slice(0, k), pin = t.slice(k + 1);
  if (who.toLowerCase() === 'platine') {
    const bp = findBoardPin(pin);
    if (!bp) return `Die Platine hat keinen Anschluss „${pin}“.`;
    if (bp.signal === 'NC') return `${bp.id} ist nicht angeschlossen (NC).`;
    if (bp.signal === 'UNKLAR') return `${bp.id} ist nicht verwendbar (Belegung im Handbuch UM2953 unklar).`;
    if (LOCKED[bp.signal]) return `${bp.signal} ist belegt: ${LOCKED[bp.signal]}.`;
    return null;
  }
  const p = parts.find((x) => x.id === who);
  if (!p) return `Bauteil „${who}“ gibt es nicht.`;
  if (!PART_PINS[p.typ].includes(pin)) return `${PART_NAMES[p.typ]} ${who} hat keinen Anschluss „${pin}“ (möglich: ${PART_PINS[p.typ].join(', ')}).`;
  return null;
}

/** Knoten-Name eines Anschlusses: Port-Pin "MCU:PA15", Versorgung "GND"/"3V3"/"5V"/…, sonst "R1:1". */
export function terminalNode(t: string): string {
  const k = t.indexOf(':');
  const who = t.slice(0, k), pin = t.slice(k + 1);
  if (who.toLowerCase() === 'platine') {
    const bp = findBoardPin(pin)!;
    if (isPortPin(bp.signal)) return 'MCU:' + bp.signal;
    if (bp.signal === 'AGND') return 'GND';
    if (bp.signal === 'VDD' || bp.signal === 'IOREF' || bp.signal === 'AVDD') return '3V3';
    if (bp.signal === 'E5V' || bp.signal === '5V-USB-CHG') return '5V';
    return bp.signal;
  }
  return who + ':' + pin;
}

// ------------------------------------------------------------------------- Netze

export interface Circuit {
  config: AufbauConfig;
  /** alle Knoten (Anschlüsse) → Netz-Nummer */
  netOf: Map<string, number>;
  netCount: number;
  /** Port-Pins im Aufbau, sortiert */
  mcuPins: string[];
  fixedNet: { gnd: number | null; v33: number | null; v5: number | null };
}

class UF {
  p: number[];
  constructor(n: number) { this.p = Array.from({ length: n }, (_, i) => i); }
  f(a: number): number { while (this.p[a] !== a) { this.p[a] = this.p[this.p[a]]; a = this.p[a]; } return a; }
  u(a: number, b: number): void { this.p[this.f(a)] = this.f(b); }
}

export function buildCircuit(config: AufbauConfig): Circuit {
  const nodes: string[] = [];
  const idx = new Map<string, number>();
  const add = (n: string): number => { let i = idx.get(n); if (i === undefined) { i = nodes.length; nodes.push(n); idx.set(n, i); } return i; };
  for (const p of config.bauteile) for (const pin of PART_PINS[p.typ]) add(p.id + ':' + pin);
  for (const w of config.draehte) { add(terminalNode(w.from)); add(terminalNode(w.to)); }
  const uf = new UF(nodes.length);
  for (const w of config.draehte) uf.u(idx.get(terminalNode(w.from))!, idx.get(terminalNode(w.to))!);
  const roots = new Map<number, number>();
  const netOf = new Map<string, number>();
  nodes.forEach((n, i) => { const r = uf.f(i); if (!roots.has(r)) roots.set(r, roots.size); netOf.set(n, roots.get(r)!); });
  const mcuPins = nodes.filter((n) => n.startsWith('MCU:')).map((n) => n.slice(4)).sort();
  return {
    config, netOf, netCount: roots.size, mcuPins,
    fixedNet: { gnd: netOf.get('GND') ?? null, v33: netOf.get('3V3') ?? null, v5: netOf.get('5V') ?? null },
  };
}

// ------------------------------------------------------------------------- Rechnen

/** Zustand eines Port-Pins aus Sicht der Schaltung */
export interface McuPinState {
  /** der Controller treibt den Pin aktiv (Push-Pull-Ausgang, Open-Drain LOW, Alternativfunktion) */
  driven: boolean;
  level: boolean;
  pull: 'none' | 'up' | 'down';
}

export interface SolveInput {
  mcu: Map<string, McuPinState>;
  /** Kontakt geschlossen je Taster (part id) bzw. Stellung je Schalter (0 = 1–2, 1 = 2–3) */
  closed: Map<string, boolean>;
  /** Poti-Stellung 0 … 1 je part id */
  pos: Map<string, number>;
}

export type NetState = 'high' | 'low' | 'mid' | 'offen' | 'kurz';
export interface SolveResult {
  /** Spannung je Netz (null = offen) */
  v: Array<number | null>;
  state: NetState[];
  /** Strom je LED (A → K, in A; bei RGB-LED je Farbe "id:R") */
  led: Map<string, number>;
  /** Strom aus jedem treibenden Port-Pin (A, positiv = Pin liefert) */
  pinCurrent: Map<string, number>;
  /** Pegel, den die Schaltung an nicht getriebenen Port-Pins anlegt (null = offen) */
  external: Map<string, boolean | null>;
  /** Spannung an jedem Port-Pin (für den ADC), null = offen */
  pinVoltage: Map<string, number | null>;
}

interface Diode { key: string; a: number; k: number; vf: number }

/** Dioden (LEDs) der Schaltung in Netz-Nummern */
function diodes(c: Circuit): Diode[] {
  const out: Diode[] = [];
  for (const p of c.config.bauteile) {
    if (p.typ === 'led') out.push({ key: p.id, a: c.netOf.get(p.id + ':A')!, k: c.netOf.get(p.id + ':K')!, vf: LED_VF[normColor(p.eig.farbe)] });
    if (p.typ === 'rgb-led') for (const [col, vf] of [['R', 1.9], ['G', 2.9], ['B', 2.9]] as const) out.push({ key: p.id + ':' + col, a: c.netOf.get(p.id + ':' + col)!, k: c.netOf.get(p.id + ':K')!, vf });
  }
  return out;
}

export function solve(c: Circuit, inp: SolveInput, ledOnHint?: Set<string>): SolveResult & { ledOn: Set<string> } {
  const N = c.netCount;
  // 1. widerstandslose Verbindungen durch Taster/Schalter → Gruppen
  const uf = new UF(N);
  for (const p of c.config.bauteile) {
    const n = (pin: string): number => c.netOf.get(p.id + ':' + pin)!;
    if (p.typ === 'taster' && inp.closed.get(p.id)) uf.u(n('1'), n('2'));
    if (p.typ === 'schalter') { if (inp.closed.get(p.id)) uf.u(n('2'), n('3')); else uf.u(n('1'), n('2')); }
  }
  const g = (net: number): number => uf.f(net);
  // 2. feste Spannungen je Gruppe
  const fixedV = new Map<number, number>();
  const short = new Set<number>();
  for (const [net, V] of [[c.fixedNet.gnd, 0], [c.fixedNet.v33, VDD], [c.fixedNet.v5, 5]] as const) {
    if (net === null) continue;
    const gr = g(net);
    if (fixedV.has(gr) && fixedV.get(gr) !== V) short.add(gr);
    else fixedV.set(gr, V);
  }
  // 3. Elemente: Leitwerte zwischen Gruppen, Thevenin-Quellen (Port-Pins)
  type Cond = { a: number; b: number; G: number };
  const conds: Cond[] = [];
  for (const p of c.config.bauteile) {
    const n = (pin: string): number => g(c.netOf.get(p.id + ':' + pin)!);
    if (p.typ === 'widerstand') conds.push({ a: n('1'), b: n('2'), G: 1 / Math.max(1, num(p.eig.ohm, 220)) });
    if (p.typ === 'poti') {
      const R = Math.max(10, num(p.eig.ohm, 10_000));
      const x = Math.min(1, Math.max(0, inp.pos.get(p.id) ?? num(p.eig.start, 50) / 100));
      conds.push({ a: n('1'), b: n('S'), G: 1 / Math.max(1, R * x) });
      conds.push({ a: n('S'), b: n('2'), G: 1 / Math.max(1, R * (1 - x)) });
    }
  }
  type Src = { gr: number; V: number; G: number; pin?: string };
  const srcs: Src[] = [];
  for (const pin of c.mcuPins) {
    const st = inp.mcu.get(pin);
    const gr = g(c.netOf.get('MCU:' + pin)!);
    if (!st) continue;
    if (st.driven) srcs.push({ gr, V: st.level ? VDD : 0, G: 1 / R_OUT, pin });
    else if (st.pull === 'up') srcs.push({ gr, V: VDD, G: 1 / R_PULL });
    else if (st.pull === 'down') srcs.push({ gr, V: 0, G: 1 / R_PULL });
  }
  const ds = diodes(c).map((d) => ({ ...d, a: g(d.a), k: g(d.k) }));
  let on = new Set<string>(ledOnHint ?? []);
  let V = new Map<number, number>();
  let driven = new Set<number>();
  for (let iter = 0; iter < 12; iter++) {
    const res = linearSolve(conds, srcs, ds.filter((d) => on.has(d.key)), fixedV, short);
    V = res.V; driven = res.driven;
    const next = new Set<string>();
    for (const d of ds) {
      const va = V.get(d.a), vk = V.get(d.k);
      if (va === undefined || vk === undefined) continue;
      const wasOn = on.has(d.key);
      if (wasOn ? (va - vk - d.vf) / LED_RS > 1e-6 : va - vk > d.vf + 1e-6) next.add(d.key);
    }
    const same = next.size === on.size && [...next].every((k) => on.has(k));
    on = next;
    if (same) break;
  }
  const res = linearSolve(conds, srcs, ds.filter((d) => on.has(d.key)), fixedV, short);
  V = res.V; driven = res.driven;
  // Ergebnis je Netz
  const v: Array<number | null> = [];
  const state: NetState[] = [];
  for (let net = 0; net < N; net++) {
    const gr = g(net);
    if (short.has(gr)) { v.push(null); state.push('kurz'); continue; }
    const x = V.get(gr);
    if (x === undefined || !driven.has(gr)) { v.push(null); state.push('offen'); continue; }
    v.push(x);
    state.push(x >= 0.7 * VDD ? 'high' : x <= 0.3 * VDD ? 'low' : 'mid');
  }
  const led = new Map<string, number>();
  for (const d of ds) {
    if (!on.has(d.key)) { led.set(d.key, 0); continue; }
    led.set(d.key, Math.max(0, ((V.get(d.a) ?? 0) - (V.get(d.k) ?? 0) - d.vf) / LED_RS));
  }
  const pinCurrent = new Map<string, number>();
  for (const s of srcs) if (s.pin) pinCurrent.set(s.pin, (s.V - (short.has(s.gr) ? 0 : V.get(s.gr) ?? s.V)) * s.G);
  const external = new Map<string, boolean | null>();
  const pinVoltage = new Map<string, number | null>();
  for (const pin of c.mcuPins) {
    const net = c.netOf.get('MCU:' + pin)!;
    pinVoltage.set(pin, v[net]);
    const st = inp.mcu.get(pin);
    if (st?.driven) continue;
    external.set(pin, state[net] === 'offen' ? null : state[net] === 'kurz' ? false : (v[net] ?? 0) >= VDD / 2);
  }
  return { v, state, led, pinCurrent, external, pinVoltage, ledOn: on };
}

/** Knotenanalyse über die Gruppen; liefert Spannungen der von Quellen erreichbaren Gruppen. */
function linearSolve(
  conds: Array<{ a: number; b: number; G: number }>,
  srcs: Array<{ gr: number; V: number; G: number }>,
  ledsOn: Array<{ a: number; k: number; vf: number }>,
  fixedV: Map<number, number>, short: Set<number>,
): { V: Map<number, number>; driven: Set<number> } {
  // Erreichbarkeit: Gruppen, die über Leitwerte mit einer festen Gruppe oder einer Quelle verbunden sind
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number): void => {
    if (a === b) return;
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  };
  for (const c of conds) link(c.a, c.b);
  for (const d of ledsOn) link(d.a, d.k);
  const driven = new Set<number>();
  const stack: number[] = [...fixedV.keys(), ...short, ...srcs.map((s) => s.gr)];
  while (stack.length) { const x = stack.pop()!; if (driven.has(x)) continue; driven.add(x); for (const y of adj.get(x) ?? []) stack.push(y); }
  const fixed = (gr: number): number | undefined => (short.has(gr) ? 0 : fixedV.get(gr));
  const unknown = [...driven].filter((gr) => fixed(gr) === undefined);
  const col = new Map<number, number>(unknown.map((gr, i) => [gr, i]));
  const n = unknown.length;
  const A = Array.from({ length: n }, () => new Float64Array(n + 1));
  const stamp = (a: number, b: number, G: number): void => {
    const ia = col.get(a), ib = col.get(b);
    const fa = fixed(a), fb = fixed(b);
    if (ia !== undefined) { A[ia][ia] += G; if (ib !== undefined) A[ia][ib] -= G; else if (fb !== undefined) A[ia][n] += G * fb; }
    if (ib !== undefined) { A[ib][ib] += G; if (ia !== undefined) A[ib][ia] -= G; else if (fa !== undefined) A[ib][n] += G * fa; }
  };
  for (const c of conds) if (c.a !== c.b) stamp(c.a, c.b, c.G);
  for (const s of srcs) { const i = col.get(s.gr); if (i !== undefined) { A[i][i] += s.G; A[i][n] += s.G * s.V; } }
  for (const d of ledsOn) {
    if (d.a === d.k) continue;
    const G = 1 / LED_RS;
    stamp(d.a, d.k, G);
    const ia = col.get(d.a), ik = col.get(d.k);
    if (ia !== undefined) A[ia][n] += G * d.vf;
    if (ik !== undefined) A[ik][n] -= G * d.vf;
  }
  // winziger Leitwert gegen Masse, damit Teilnetze nur aus Dioden/Eingängen lösbar bleiben
  for (let i = 0; i < n; i++) A[i][i] += 1e-12;
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[piv][i])) piv = r;
    [A[i], A[piv]] = [A[piv], A[i]];
    const d = A[i][i];
    if (Math.abs(d) < 1e-15) continue;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = A[r][i] / d;
      if (f === 0) continue;
      for (let k = i; k <= n; k++) A[r][k] -= f * A[i][k];
    }
  }
  const V = new Map<number, number>();
  for (const [gr, x] of fixedV) V.set(gr, x);
  for (const gr of short) V.set(gr, 0);
  unknown.forEach((gr, i) => V.set(gr, A[i][i] !== 0 ? A[i][n] / A[i][i] : 0));
  return { V, driven };
}

// ------------------------------------------------------------------------- Prüfungen (ohne Firmware)

/** Prüfungen am Aufbau selbst: Kurzschluss der Versorgung, LED ohne Vorwiderstand, Taster ohne Pull-Widerstand … */
export function checkAufbau(c: Circuit): Problem[] {
  const out: Problem[] = [];
  const { gnd, v33, v5 } = c.fixedNet;
  if (gnd !== null && (gnd === v33 || gnd === v5)) out.push({ level: 'fehler', text: 'Kurzschluss: Versorgung (3V3/5V) ist direkt mit GND verbunden.' });
  if (v33 !== null && v33 === v5) out.push({ level: 'fehler', text: 'Kurzschluss: 3V3 und 5V sind direkt verbunden.' });
  const partsIn = (net: number): string[] => [...c.netOf].filter(([n, x]) => x === net && !n.startsWith('MCU:') && !['GND', '3V3', '5V'].includes(n)).map(([n]) => n);
  const hasType = (net: number, typ: PartType): boolean => partsIn(net).some((n) => c.config.bauteile.find((p) => p.id === n.split(':')[0])?.typ === typ);
  const isSource = (net: number): boolean => net === v33 || net === v5 || c.mcuPins.some((p) => c.netOf.get('MCU:' + p) === net);
  const isSink = (net: number): boolean => net === gnd || c.mcuPins.some((p) => c.netOf.get('MCU:' + p) === net);
  for (const p of c.config.bauteile) {
    const legs: Array<[string, string]> = p.typ === 'led' ? [['A', 'K']] : p.typ === 'rgb-led' ? [['R', 'K'], ['G', 'K'], ['B', 'K']] : [];
    for (const [a, k] of legs) {
      const na = c.netOf.get(p.id + ':' + a)!, nk = c.netOf.get(p.id + ':' + k)!;
      if (isSource(na) && isSink(nk)) {
        out.push({ level: 'warnung', text: `${p.id}${legs.length > 1 ? ' (' + a + ')' : ''}: LED ohne Vorwiderstand – in Wirklichkeit fließt zu viel Strom.` });
      }
    }
  }
  for (const pin of c.mcuPins) {
    const net = c.netOf.get('MCU:' + pin)!;
    for (const p of c.config.bauteile) {
      if (p.typ !== 'taster' && p.typ !== 'schalter') continue;
      const pins = PART_PINS[p.typ].map((q) => c.netOf.get(p.id + ':' + q)!);
      if (!pins.includes(net)) continue;
      const others = pins.filter((x) => x !== net);
      const toGnd = others.includes(gnd ?? -1), toVcc = others.includes(v33 ?? -1) || others.includes(v5 ?? -1);
      const pullR = hasType(net, 'widerstand');
      if (toGnd && !pullR) out.push({ level: 'hinweis', text: `${p.id} an ${pin} schaltet gegen GND ohne Pull-up-Widerstand → im Sketch INPUT_PULLUP.` });
      if (toVcc && !pullR) out.push({ level: 'hinweis', text: `${p.id} an ${pin} schaltet gegen 3,3 V ohne Pull-down-Widerstand → im Sketch INPUT_PULLDOWN.` });
      if (others.includes(v5 ?? -1)) out.push({ level: 'warnung', text: `${p.id} legt 5 V an ${pin} – besser 3,3 V verwenden.` });
    }
  }
  for (const p of c.config.bauteile) {
    if (p.typ !== 'verteiler') continue;
    const nm = c.netOf.get(p.id + ':-')!, np = c.netOf.get(p.id + ':+')!;
    const used = (n: number): boolean => partsIn(n).some((x) => !x.startsWith(p.id + ':'));
    if (used(nm) && nm !== gnd) out.push({ level: 'hinweis', text: `Verteiler ${p.id}: Schiene − ist nicht mit GND der Platine verbunden.` });
    if (used(np) && np !== v33 && np !== v5) out.push({ level: 'hinweis', text: `Verteiler ${p.id}: Schiene + ist nicht mit 3V3 der Platine verbunden.` });
  }
  return out;
}

/** Arduino-Name eines Port-Pins (erste Arduino-Leiste), sonst Morpho-Leistenpin */
export function pinLabel(signal: string): string {
  const a = BOARD_PINS.find((p) => p.signal === signal && p.arduino);
  if (a) return a.arduino!;
  const m = BOARD_PINS.find((p) => p.signal === signal);
  return m ? m.id : '–';
}
