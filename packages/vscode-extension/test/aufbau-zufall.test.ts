// Zufällige Schaltungen (seit 0.27.0): Spannungen und Ströme werden mit den Kirchhoffschen Regeln nachgerechnet, ohne den
// Rechenweg von solve() zu benutzen. Eine Schaltung aus Widerständen, Quellen und Dioden hat genau eine Lösung; erfüllt das
// Ergebnis an jedem Knoten die Knotenregel und jede Kennlinie, ist es richtig.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAufbau, buildCircuit, solve, checkAufbau, terminalNode, partNode, partContacts, ldrOhm, normColor, num, PART_PINS, PART_TYPES, VDD, R_OUT, R_PULL, LED_RS, LED_VF,
  D_VF, D_RS, T_VBE, T_RB, T_VCE, T_RCE, T_B, type AufbauConfig, type Circuit, type McuPinState, type PartType, type SolveResult,
} from '../src/scenes/aufbau-model.ts';

type Rnd = (n: number) => number;
const rng = (seed: number): Rnd => { let s = (seed * 2654435761) >>> 0 || 1; return (n) => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; }; };

const PINS = ['PA0', 'PA5', 'PA8', 'PB3', 'PB4', 'PB5', 'PB6', 'PC13'];
interface Fall { config: AufbauConfig; c: Circuit; mcu: Map<string, McuPinState>; closed: Map<string, boolean>; pos: Map<string, number>; light: Map<string, number> }

/** Zufallsschaltung; `ruhig` = ohne direkte Verbindung verschiedener Versorgungen */
function schaltung(z: Rnd, typen: readonly PartType[]): Fall {
  const teile = Array.from({ length: 2 + z(8) }, (_, i) => ({
    id: 'X' + i, typ: typen[z(typen.length)],
    eig: { ohm: [47, 220, 1000, 4700, 10_000, 100_000][z(6)], farbe: ['rot', 'gelb', 'gruen', 'blau', 'weiss'][z(5)], gemeinsam: z(2) ? 'anode' : 'kathode' },
  }));
  const anschluss = (): string => { const p = teile[z(teile.length)], q = PART_PINS[p.typ]; return p.id + ':' + q[z(q.length)]; };
  const platine = ['GND', 'GND', 'GND', '3V3', '3V3', '5V', ...PINS];
  const draehte = Array.from({ length: teile.length + z(14) }, () => [anschluss(), z(3) ? 'Platine:' + platine[z(platine.length)] : anschluss()]);
  const { config, errors } = parseAufbau(JSON.stringify({ machinula: 2, bauteile: teile, draehte }));
  assert.deepEqual(errors, []);
  const c = buildCircuit(config!);
  const mcu = new Map(PINS.map((p) => [p, { driven: z(2) === 0, level: z(2) === 0, pull: (['none', 'up', 'down'] as const)[z(3)] }]));
  const closed = new Map<string, boolean>([['B1', z(4) === 0]]), pos = new Map<string, number>(), light = new Map<string, number>();
  for (const p of config!.bauteile) {
    closed.set(p.id, z(2) === 0); pos.set(p.id, z(101) / 100); light.set(p.id, z(101) / 100);
    for (const k of partContacts(p)) closed.set(k.key, z(2) === 0);
  }
  return { config: config!, c, mcu, closed, pos, light };
}

/** Rechnet das Ergebnis nach; liefert Verstöße als Text. */
function pruefe(f: Fall, r: SolveResult): string[] {
  const { config, c } = f, fehler: string[] = [];
  const netz = (n: string): number => c.netOf.get(n)!;
  const U = (n: string): number | null => r.v[netz(n)];
  // Knoten, die ein geschlossener Kontakt verbindet, bilden zusammen einen Knoten
  const chef = Array.from({ length: c.netCount }, (_, i) => i);
  const g = (i: number): number => { while (chef[i] !== i) i = chef[i]; return i; };
  const verbinde = (a: string, b: string): void => { chef[g(netz(a))] = g(netz(b)); };
  if (f.closed.get('B1')) verbinde('MCU:PC13', 'GND');
  for (const p of config.bauteile) {
    if ((p.typ === 'taster' || p.typ === 'reed') && f.closed.get(p.id)) verbinde(p.id + ':1', p.id + ':2');
    if (p.typ === 'schalter') verbinde(p.id + (f.closed.get(p.id) ? ':3' : ':1'), p.id + ':2');
    for (const k of partContacts(p)) if (!!f.closed.get(k.key) !== !!k.inv) verbinde(p.id + ':' + k.a, p.id + ':' + k.b);
  }
  const summe = new Map<number, number>();                              // Strom, der in den Knoten hineinfließt
  const gross = new Map<number, number>();
  const fest = new Map<number, number[]>();
  for (const [n, V] of [['GND', 0], ['3V3', VDD], ['5V', 5]] as const) if (c.netOf.has(n)) fest.set(g(netz(n)), [...(fest.get(g(netz(n))) ?? []), V]);
  const kurz = new Set([...fest].filter(([, vs]) => new Set(vs).size > 1).map(([k]) => k));
  const rein = (n: string, i: number): void => { const k = g(netz(n)); summe.set(k, (summe.get(k) ?? 0) + i); gross.set(k, Math.max(gross.get(k) ?? 0, Math.abs(i))); };
  const strom = (a: string, b: string, i: number): void => { rein(a, -i); rein(b, i); };
  const V = (n: string): number => (kurz.has(g(netz(n))) ? 0 : U(n) ?? 0);
  const offen = (n: string): boolean => U(n) === null && !kurz.has(g(netz(n)));
  const ohm = (a: string, b: string, R: number): void => {
    if (offen(a) !== offen(b)) fehler.push(`Widerstand ${a}–${b}: ein Ende offen, das andere nicht`);
    if (!offen(a)) strom(a, b, (V(a) - V(b)) / Math.max(1, R));
    else grenzen.push([a, b, 0], [b, a, 0]);
  };
  // Offene Knoten haben keine Spannung. Dann muss es Spannungen geben, mit denen dort alle Dioden sperren und kein Widerstand Strom
  // führt: Ungleichungen U(a) − U(k) ≤ w, lösbar genau dann, wenn kein Weg zwischen zwei Knoten mit Spannung sie verletzt.
  const grenzen: Array<[string, string, number]> = [];
  /** Diode a → k: leitet mit I = (U − U_F)/R oder sperrt mit U ≤ U_F */
  const diode = (key: string, a: string, k: string, vf: number, rs: number, I: number): void => {
    if (g(netz(a)) === g(netz(k))) { if (I !== 0) fehler.push(`${key}: Strom trotz Kurzschluss`); return; }
    grenzen.push([a, k, vf]);
    if (offen(a) || offen(k)) { if (I > 1e-9) fehler.push(`${key}: Strom ${I} trotz offenem Anschluss`); return; }
    const u = V(a) - V(k);
    if (I > 0 ? Math.abs((u - vf) / rs - I) > 1e-6 : u > vf + 1e-3) fehler.push(`${key}: U = ${u.toFixed(4)} V, I = ${I} passt nicht zur Kennlinie`);
    strom(a, k, I);
  };
  for (const p of config.bauteile) {
    const n = (q: string): string => partNode(p.id, p.typ, q);
    if (p.typ === 'widerstand') ohm(n('1'), n('2'), num(p.eig.ohm, 220));
    if (p.typ === 'ldr') ohm(n('1'), n('2'), ldrOhm(f.light.get(p.id)!));
    if (p.typ === 'poti') { const R = num(p.eig.ohm, 10_000), x = f.pos.get(p.id)!; ohm(n('1'), n('S'), R * x); ohm(n('S'), n('2'), R * (1 - x)); }
    const led = (k: string): number => r.led.get(k)!;
    if (p.typ === 'led') diode(p.id, n('A'), n('K'), LED_VF[normColor(p.eig.farbe)], LED_RS, led(p.id));
    if (p.typ === 'rgb-led') for (const [q, vf] of [['R', 1.9], ['G', 2.9], ['B', 2.9]] as const) diode(p.id + ':' + q, n(q), n('K'), vf, LED_RS, led(p.id + ':' + q));
    if (p.typ === 'siebenseg') for (const s of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp']) {
      const an = p.eig.gemeinsam === 'anode';
      diode(p.id + ':' + s, an ? n('COM') : n(s), an ? n(s) : n('COM'), LED_VF[normColor(p.eig.farbe)], LED_RS, led(p.id + ':' + s));
    }
    if (p.typ === 'ledbalken') for (let i = 1; i <= 10; i++) diode(p.id + ':' + i, n('A' + i), n('K' + i), i <= 6 ? 2.1 : i <= 8 ? 2.0 : 1.9, LED_RS, led(p.id + ':' + i));
    if (p.typ === 'diode') diode(p.id, n('A'), n('K'), D_VF, D_RS, r.semi.get(p.id)!);
    if (p.typ === 'bc547') {
      const ib = r.semi.get(p.id + ':B')!, ic = r.semi.get(p.id + ':C')!;
      diode(p.id + ':B', n('B'), n('E'), T_VBE, T_RB, ib);
      if (g(netz(n('C'))) !== g(netz(n('E')))) {
        if (ib === 0 && ic !== 0) fehler.push(`${p.id}: Kollektorstrom ohne Basisstrom`);
        if (ic > T_B * ib + 1e-5) fehler.push(`${p.id}: I_C ${ic} > B · I_B ${T_B * ib}`);
        if (!offen(n('C')) && !offen(n('E')) && ic > 0) {
          const u = V(n('C')) - V(n('E')), satt = (u - T_VCE) / T_RCE;
          if (Math.abs(ic - Math.min(satt, T_B * ib)) > 1e-5) fehler.push(`${p.id}: U_CE ${u.toFixed(4)}, I_C ${ic}, erwartet ${Math.min(satt, T_B * ib)}`);
        }
        strom(n('C'), n('E'), ic);
      }
    }
  }
  for (const pin of c.mcuPins) {
    const st = f.mcu.get(pin), n = 'MCU:' + pin;
    if (!st) continue;
    if (st.driven) rein(n, ((st.level ? VDD : 0) - V(n)) / R_OUT);
    else if (st.pull !== 'none') rein(n, ((st.pull === 'up' ? VDD : 0) - V(n)) / R_PULL);
    if (st.driven && Math.abs(r.pinCurrent.get(pin)! - ((st.level ? VDD : 0) - V(n)) / R_OUT) > 1e-9) fehler.push(`${pin}: gemeldeter Strom falsch`);
  }
  // Knotenregel an allen Knoten ohne feste Spannung; feste Knoten müssen ihre Spannung haben
  const genau = config.bauteile.some((p) => p.typ === 'bc547') ? 1.1e-6 : 1e-7;       // Transistor: Schwelle 1 µA zwischen gesättigt und gesperrt
  for (const [k, i] of summe) if (!fest.has(k) && Math.abs(i) > genau + 1e-6 * gross.get(k)!) fehler.push(`Knoten ${[...c.netOf].filter(([, x]) => g(x) === k).map(([n]) => n)}: Summe ${i} A`);
  for (const [k, vs] of fest) for (let i = 0; i < c.netCount; i++) if (g(i) === k) {
    if (kurz.has(k)) { if (r.state[i] !== 'kurz') fehler.push(`Netz ${i}: Kurzschluss nicht gemeldet`); }
    else if (r.v[i] !== vs[0]) fehler.push(`Netz ${i}: ${r.v[i]} statt ${vs[0]} V`);
  }
  // Netze, die ein Kontakt verbindet, haben dieselbe Spannung
  for (let i = 0; i < c.netCount; i++) if (r.v[i] !== r.v[g(i)] || r.state[i] !== r.state[g(i)]) fehler.push(`Netz ${i} und ${g(i)} sind verbunden, aber verschieden`);
  if (r.v.some((x) => x !== null && !Number.isFinite(x))) fehler.push('Spannung ist keine Zahl');
  // untere Schranke der Spannung an offenen Knoten: U(k) ≥ U(a) − w
  const min = new Map<number, number>();
  const unten = (n: string): number | undefined => (offen(n) ? min.get(g(netz(n))) : V(n));
  for (let runde = 0; runde < 60; runde++) for (const [a, k, w] of grenzen) {
    const u = unten(a);
    if (u !== undefined && offen(k) && u - w > (min.get(g(netz(k))) ?? -Infinity) + 1e-9) min.set(g(netz(k)), u - w);
  }
  for (const [a, k, w] of grenzen) if (offen(a) && !offen(k) && (unten(a) ?? -Infinity) - w > V(k) + 1e-3) fehler.push(`${a} → ${k}: gilt als offen, aber über Dioden in Reihe müsste Strom fließen (${(unten(a)! - w - V(k)).toFixed(3)} V zu viel)`);
  return fehler;
}

const loese = (f: Fall): SolveResult => solve(f.c, { mcu: f.mcu, closed: f.closed, pos: f.pos, light: f.light });
const zeige = (f: Fall): string => JSON.stringify({ teile: f.config.bauteile.map((p) => [p.id, p.typ, p.eig.ohm, p.eig.farbe, p.eig.gemeinsam]), draehte: f.config.draehte.map((w) => w.from + '–' + w.to), mcu: [...f.mcu].map(([p, s]) => p + (s.driven ? (s.level ? '=1' : '=0') : ':' + s.pull)).join(' '), zu: [...f.closed].filter(([, v]) => v).map(([k]) => k).join(' ') });

test('Knotenregel und Kennlinien: Widerstände, Potis, LEDs, Dioden, Anzeigen, Kontakte (4000 Zufallsschaltungen)', () => {
  const typen: PartType[] = ['widerstand', 'widerstand', 'led', 'led', 'poti', 'ldr', 'diode', 'rgb-led', 'siebenseg', 'ledbalken', 'taster', 'schalter', 'reed', 'dip8', 'endschalter', 'verteiler'];
  for (let i = 1; i <= 4000; i++) {
    const f = schaltung(rng(i), typen), e = pruefe(f, loese(f));
    assert.deepEqual(e, [], `Fall ${i}: ${zeige(f)}`);
  }
});

test('Transistor BC547 in Zufallsschaltungen: gesättigt, Verstärkerbetrieb, gesperrt (2000 Schaltungen)', () => {
  const typen: PartType[] = ['bc547', 'bc547', 'widerstand', 'widerstand', 'widerstand', 'led', 'poti', 'diode', 'taster'];
  for (let i = 1; i <= 2000; i++) {
    const f = schaltung(rng(i + 50_000), typen), e = pruefe(f, loese(f));
    assert.deepEqual(e, [], `Fall ${i}: ${zeige(f)}`);
  }
});

/** Kleine Schaltung: Teile als [id, typ, eig], Drähte als „a–b“; PB4 ist HIGH */
function rechne(teile: Array<[string, PartType, object?]>, draehte: string): (n: string) => number {
  const { config, errors } = parseAufbau(JSON.stringify({ bauteile: teile.map(([id, typ, eig]) => ({ id, typ, eig: eig ?? {} })), draehte: draehte.split(/\s+/).map((d) => d.split('–')) }));
  assert.deepEqual(errors, []);
  const c = buildCircuit(config!);
  const r = solve(c, { mcu: new Map([['PB4', { driven: true, level: true, pull: 'none' }]]), closed: new Map(), pos: new Map() });
  return (n) => (n.startsWith('U ') ? r.v[c.netOf.get(terminalNode(n.slice(2), config!.bauteile))!] ?? NaN : r.led.get(n) ?? r.semi.get(n) ?? NaN);
}
const nahe = (ist: number, soll: number, tol = 0.01): void => assert.ok(Math.abs(ist - soll) <= tol * Math.abs(soll), `${ist} statt ${soll}`);

test('Reihenschaltung: zwei rote LEDs an 5 V leuchten (I = (5 − 2 · 1,9) / (220 + 30)), Reihenfolge egal; drei an 5 V bleiben dunkel', () => {
  const R: [string, PartType, object] = ['R1', 'widerstand', { ohm: 220 }];
  for (const d of ['Platine:5V–R1:1 R1:2–L1:A L1:K–L2:A L2:K–Platine:GND', 'Platine:5V–L1:A L1:K–L2:A L2:K–R1:1 R1:2–Platine:GND', 'Platine:5V–L1:A L1:K–R1:1 R1:2–L2:A L2:K–Platine:GND']) {
    const i = rechne([R, ['L1', 'led'], ['L2', 'led']], d);
    nahe(i('L1'), 1.2 / 250); nahe(i('L2'), 1.2 / 250);
  }
  const drei = rechne([R, ['L1', 'led'], ['L2', 'led'], ['L3', 'led']], 'Platine:5V–R1:1 R1:2–L1:A L1:K–L2:A L2:K–L3:A L3:K–Platine:GND');
  assert.deepEqual(['L1', 'L2', 'L3'].map(drei), [0, 0, 0], '3 · 1,9 V > 5 V');
  const verpolt = rechne([R, ['L1', 'led'], ['L2', 'led']], 'Platine:5V–R1:1 R1:2–L1:A L1:K–L2:K L2:A–Platine:GND');
  assert.deepEqual(['L1', 'L2'].map(verpolt), [0, 0], 'eine LED verpolt');
});

test('Port-Pin über 1N4148 und LED; Brückengleichrichter; Dioden-ODER', () => {
  const a = rechne([['R1', 'widerstand', { ohm: 100 }], ['D1', 'diode'], ['L1', 'led']], 'Platine:PB4–R1:1 R1:2–D1:A D1:K–L1:A L1:K–Platine:GND');
  nahe(a('L1'), (3.3 - D_VF - 1.9) / (R_OUT + 100 + D_RS + LED_RS));
  for (const [p, m] of [['5V', 'GND'], ['GND', '5V']]) {
    const b = rechne([['D1', 'diode'], ['D2', 'diode'], ['D3', 'diode'], ['D4', 'diode'], ['R1', 'widerstand', { ohm: 1000 }]],
      `Platine:${p}–D1:A Platine:${p}–D3:K Platine:${m}–D2:A Platine:${m}–D4:K D1:K–R1:1 D2:K–R1:1 D3:A–R1:2 D4:A–R1:2`);
    nahe(b('U R1:1') - b('U R1:2'), (5 - 2 * D_VF) * 1000 / (1000 + 2 * D_RS));
  }
  const o = rechne([['D1', 'diode'], ['D2', 'diode'], ['R1', 'widerstand', { ohm: 10_000 }]], 'Platine:3V3–D1:A Platine:GND–D2:A D1:K–R1:1 D2:K–R1:1 R1:2–Platine:GND');
  nahe(o('U R1:1'), 3.3 - D_VF, 0.001); assert.equal(o('D2'), 0);
});

test('Transistor: Last am Kollektor (gesättigt) und Last am Emitter (Emitterfolger, U_E ≈ U_B − 0,7 V)', () => {
  const RB: [string, PartType, object] = ['RB', 'widerstand', { ohm: 1000 }], RL: [string, PartType, object] = ['RL', 'widerstand', { ohm: 220 }];
  const k = rechne([RB, RL, ['T1', 'bc547'], ['L1', 'led']], 'Platine:PB4–RB:1 RB:2–T1:B Platine:5V–RL:1 RL:2–L1:A L1:K–T1:C T1:E–Platine:GND');
  nahe(k('L1'), (5 - 1.9 - T_VCE) / (220 + LED_RS + T_RCE)); assert.ok(k('U T1:C') < 0.12);
  const e = rechne([RB, RL, ['T1', 'bc547'], ['L1', 'led']], 'Platine:PB4–RB:1 RB:2–T1:B Platine:5V–T1:C T1:E–RL:1 RL:2–L1:A L1:K–Platine:GND');
  const ib = (3.3 - T_VBE - 1.9) / (R_OUT + 1000 + T_RB + (T_B + 1) * (220 + LED_RS));
  nahe(e('T1:B'), ib); nahe(e('L1'), (T_B + 1) * ib); assert.ok(e('L1') > 0.0025, 'LED leuchtet, aber schwächer');
});
