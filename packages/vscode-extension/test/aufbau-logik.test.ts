// Logikbausteine 74HC, Matrixtastatur, RFID-Leser und NTC im Versuchsaufbau (seit 0.34.0): Kennwerte, Verhalten, Prüfungen
// und die Beispielcodes der Beschreibungen als echte Firmware.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Simulator } from '../src/simulator.ts';
import { AufbauScene, type AufbauView, type PinConfig } from '../src/scenes/aufbau.ts';
import { buildCircuit, checkAufbau, ntcOhm, parseAufbau, PART_PINS, TASTEN, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { hc14Dn, hc14Up } from '../src/scenes/logik.ts';
import { RFID } from '../src/scenes/rfid.ts';
import { aufbauInfo, pinBlock } from '../src/aufbau-info.ts';

const HZ = 48e6;
type Teil = [string, string, Record<string, unknown>?];
const cfg = (teile: Teil[], draehte: Array<[string, string]>): AufbauConfig => {
  const r = parseAufbau(JSON.stringify({ machinula: 2, titel: 't', bauteile: teile.map(([id, typ, eig]) => ({ id, typ, x: 0, y: 0, eig })), draehte }));
  assert.deepEqual(r.errors, []);
  return r.config!;
};
const an = (id: string, vcc = '3V3'): Array<[string, string]> => [[id + ':VCC', 'Platine:' + vcc], [id + ':GND', 'Platine:GND']];
/** Szene ohne Controller: Pins stellt der Test */
function lab(c: AufbauConfig, out: Record<string, boolean> = {}) {
  let now = 0;
  const drive = new Map<string, boolean | null>(), flanken: Array<[number, string, boolean | null]> = [];
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => ({ mode: p in out ? 'output' : 'input', pull: 'none', driven: p in out, level: !!out[p] }));
  const s = new AufbauScene({ clockHz: HZ, config: c, pins });
  s.attach({ now: () => now, drive: (p: string, v: boolean | null) => { drive.set(p, v); flanken.push([now, p, v]); } } as never);
  s.reset();
  return {
    s, drive, flanken,
    set(p: string, v: boolean) { now += 480; out[p] = v; s.outputEdge(p, v, now); },
    par(n: string, v: number) { return s.param(n, v, now); },
    run(sek: number) { const end = now + Math.round(sek * HZ); while (s.due <= end) { now = Math.max(now, s.due); s.tick(); } now = end; },
    v(node: string): number | null { const w = s.view(); return w.v[w.netOf[node]]; },
    view: () => s.view(),
  };
}
const texte = (c: AufbauConfig): string => checkAufbau(buildCircuit(c)).map((p) => `${p.level}: ${p.text}`).join('\n');

test('Kennwerte: NTC nach Datenblatt, Schwellen des 74HC14', () => {
  for (const [t, r] of [[0, 32560], [25, 10000], [50, 3605], [85, 1070], [100, 677]]) assert.ok(Math.abs(ntcOhm(t) / r - 1) < 0.01, `${t} °C: ${ntcOhm(t)}`);
  assert.deepEqual([hc14Up(2), hc14Up(4.5), hc14Dn(2), hc14Dn(4.5)].map((x) => x.toFixed(2)), ['1.18', '2.38', '0.52', '1.40']);
  assert.ok(Math.abs(hc14Up(3.3) - 1.804) < 0.001 && Math.abs(hc14Dn(3.3) - 0.978) < 0.001);
});

test('Gatter: Wahrheitstabellen aller vier Gatter, auch in Reihe', () => {
  const soll: Record<string, string> = { hc00: '1110', hc08: '0001', hc32: '0111', hc86: '0110' };
  for (const [typ, tab] of Object.entries(soll)) for (const k of [1, 2, 3, 4]) {
    const l = lab(cfg([['IC1', typ]], [...an('IC1'), [`IC1:${k}A`, 'Platine:D5'], [`IC1:${k}B`, 'Platine:D6'], [`IC1:${k}Y`, 'Platine:D4']]), { PB4: false, PB5: false });
    let got = '';
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { l.set('PB4', !!a); l.set('PB5', !!b); got += l.drive.get('PB10') ? 1 : 0; }
    assert.equal(got, tab, `${typ} Gatter ${k}`);
  }
  // EXOR aus vier NAND-Gattern
  const x = lab(cfg([['IC1', 'hc00']], [...an('IC1'), ['IC1:1A', 'Platine:D5'], ['IC1:2A', 'Platine:D5'], ['IC1:1B', 'Platine:D6'], ['IC1:3B', 'Platine:D6'],
    ['IC1:1Y', 'IC1:2B'], ['IC1:1Y', 'IC1:3A'], ['IC1:2Y', 'IC1:4A'], ['IC1:3Y', 'IC1:4B'], ['IC1:4Y', 'Platine:D4']]), { PB4: false, PB5: false });
  let got = '';
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { x.set('PB4', !!a); x.set('PB5', !!b); got += x.drive.get('PB10') ? 1 : 0; }
  assert.equal(got, '0110');
  // lange Kette: sechs Inverter in drei Bausteinen = 18-mal umgekehrt
  const kette: Array<[string, string]> = [], n = (i: number): string => `IC${Math.floor(i / 6) + 1}:${(i % 6) + 1}`;
  for (let i = 0; i < 17; i++) kette.push([n(i) + 'Y', n(i + 1) + 'A']);
  const y = lab(cfg([['IC1', 'hc14'], ['IC2', 'hc14'], ['IC3', 'hc14']], [...an('IC1'), ...an('IC2'), ...an('IC3'), ...kette, ['IC1:1A', 'Platine:D5'], ['IC3:6Y', 'Platine:D4']]), { PB4: false });
  for (const v of [true, false, true]) { y.set('PB4', v); assert.equal(y.drive.get('PB10'), v); }
});

test('Speicher aus zwei NAND-Gattern hält seinen Zustand und startet mit einem festen', () => {
  const l = lab(cfg([['IC1', 'hc00']], [...an('IC1'), ['IC1:1A', 'Platine:D5'], ['IC1:2B', 'Platine:D6'], ['IC1:1Y', 'IC1:2A'], ['IC1:2Y', 'IC1:1B'], ['IC1:1Y', 'Platine:D4'], ['IC1:2Y', 'Platine:D7']]), { PB4: true, PB5: true });
  const q = (): string => `${l.drive.get('PB10') ? 1 : 0}${l.drive.get('PA15') ? 1 : 0}`;
  assert.ok(['01', '10'].includes(q()), q());
  l.set('PB4', false); assert.equal(q(), '10'); l.set('PB4', true); assert.equal(q(), '10', 'gespeichert');
  l.set('PB5', false); assert.equal(q(), '01'); l.set('PB5', true); assert.equal(q(), '01', 'gespeichert');
});

test('D-Flipflop: Flanke, Setzen, Rücksetzen, Teiler durch 4, Schieberegister', () => {
  const fest: Array<[string, string]> = [['IC1:/2RD', 'Platine:3V3'], ['IC1:/2SD', 'Platine:3V3']];
  const l = lab(cfg([['IC1', 'hc74']], [...an('IC1'), ...fest, ['IC1:1D', 'Platine:D5'], ['IC1:1CP', 'Platine:D6'], ['IC1:/1RD', 'Platine:D8'], ['IC1:/1SD', 'Platine:D9'], ['IC1:1Q', 'Platine:D4'], ['IC1:/1Q', 'Platine:D7']]),
    { PB4: true, PB5: false, PA9: true, PC7: true });
  const q = (): string => `${l.drive.get('PB10') ? 1 : 0}${l.drive.get('PA15') ? 1 : 0}`;
  assert.equal(q(), '01');
  l.set('PB5', true); assert.equal(q(), '10', 'steigende Flanke übernimmt');
  l.set('PB4', false); l.set('PB5', false); assert.equal(q(), '10', 'fallende Flanke nicht');
  l.set('PB5', true); assert.equal(q(), '01');
  l.set('PC7', false); assert.equal(q(), '10', '/SD'); l.set('PA9', false); assert.equal(q(), '11', 'beide LOW');
  l.set('PC7', true); assert.equal(q(), '01', '/RD'); l.set('PA9', true); assert.equal(q(), '01');
  const hoch: Array<[string, string]> = ['/1RD', '/1SD', '/2RD', '/2SD'].map((p) => ['IC1:' + p, 'Platine:3V3']);
  const t = lab(cfg([['IC1', 'hc74']], [...an('IC1'), ...hoch, ['IC1:/1Q', 'IC1:1D'], ['IC1:/2Q', 'IC1:2D'], ['IC1:1Q', 'IC1:2CP'], ['IC1:1CP', 'Platine:D6'], ['IC1:2Q', 'Platine:D4']]), { PB5: false });
  let s = '';
  for (let i = 0; i < 8; i++) { t.set('PB5', true); s += t.drive.get('PB10') ? 1 : 0; t.set('PB5', false); }
  assert.equal(s, '11001100');
  // gemeinsamer Takt: Das zweite Flipflop übernimmt den alten Wert des ersten
  const sr = lab(cfg([['IC1', 'hc74'], ['IC2', 'hc74']], [...an('IC1'), ...an('IC2'), ...hoch, ...hoch.map(([a, b]) => [a.replace('IC1', 'IC2'), b] as [string, string]),
    ['IC1:1D', 'Platine:D5'], ['IC1:1Q', 'IC1:2D'], ['IC1:2Q', 'IC2:1D'], ['IC2:1Q', 'Platine:D4'], ['IC1:1CP', 'Platine:D6'], ['IC1:2CP', 'Platine:D6'], ['IC2:1CP', 'Platine:D6']]), { PB4: true, PB5: false });
  s = '';
  for (let i = 0; i < 5; i++) { sr.set('PB5', true); s += sr.drive.get('PB10') ? 1 : 0; sr.set('PB5', false); sr.set('PB4', false); }
  assert.equal(s, '00100', 'das Bit wandert mit jedem Takt eine Stufe weiter');
});

test('74HC14 mit RC-Glied: Taktgeber mit der Frequenz aus den Schwellen, auch am Summer; Taster entprellt', () => {
  const R = 10_000, C = 1e-6, up = hc14Up(3.3), dn = hc14Dn(3.3);
  const T = R * C * (Math.log((3.3 - dn) / (3.3 - up)) + Math.log(up / dn));   // laden und entladen zwischen den Schwellen
  const l = lab(cfg([['IC1', 'hc14'], ['R1', 'widerstand', { ohm: R }], ['C1', 'kondensator', { uf: 1 }], ['BZ1', 'summer']],
    [...an('IC1'), ['IC1:1Y', 'R1:1'], ['R1:2', 'IC1:1A'], ['C1:1', 'IC1:1A'], ['C1:2', 'Platine:GND'], ['IC1:1Y', 'IC1:2A'], ['IC1:2Y', 'Platine:D4'], ['IC1:2Y', 'BZ1:+'], ['BZ1:-', 'Platine:GND']]));
  l.run(0.3);
  const f = l.flanken.filter(([, p, v]) => p === 'PB10' && v === true).map(([t]) => t / HZ), n = f.length - 2;
  const per = (f[f.length - 1] - f[1]) / n;
  assert.ok(Math.abs(per / T - 1) < 0.02, `${per} statt ${T}`);
  assert.ok(Math.abs(l.view().buzz.BZ1 * T - 1) < 0.02, 'Summer');
  const zahl = (typ: string): number => {
    const e = lab(cfg([['IC1', typ], ['R1', 'widerstand', { ohm: 10000 }], ['S1', 'taster', { prellt: true }], ...(typ === 'hc14' ? [['C1', 'kondensator', { uf: 1 }]] as Teil[] : [])],
      [...an('IC1'), ['R1:1', 'Platine:3V3'], ['R1:2', 'IC1:1A'], ['S1:1', 'IC1:1A'], ['S1:2', 'Platine:GND'], ['IC1:1Y', 'Platine:D2'],
        ...(typ === 'hc14' ? [['C1:1', 'IC1:1A'], ['C1:2', 'Platine:GND']] : [['IC1:1B', 'Platine:3V3']]) as Array<[string, string]>]));
    e.run(0.1); e.flanken.length = 0;
    e.par('b2', 1); e.run(0.1); e.par('b2', 0); e.run(0.1);
    return e.flanken.filter(([, p]) => p === 'PA10').length;
  };
  assert.equal(zahl('hc14'), 2, 'mit RC-Glied je eine Flanke beim Drücken und Loslassen');
  assert.ok(zahl('hc00') > 6, 'ohne RC-Glied kommt das Prellen durch');
});

test('Logikbaustein ohne Versorgung treibt nichts, an 5 V liefert er 5 V', () => {
  const l = lab(cfg([['IC1', 'hc00']], [['IC1:1A', 'Platine:D5'], ['IC1:1Y', 'Platine:D4']]), { PB4: false });
  assert.equal(l.drive.get('PB10'), null); assert.equal(l.view().chips.IC1.on, false);
  const f = lab(cfg([['IC1', 'hc00']], [...an('IC1', '5V'), ['IC1:1A', 'Platine:GND'], ['IC1:1B', 'Platine:GND']]));
  assert.ok(Math.abs(f.v('IC1:1Y')! - 5) < 0.01);
});

test('Matrixtastatur: jede Taste verbindet genau ihre Zeile mit ihrer Spalte', () => {
  const Z = ['D2', 'D3', 'D4', 'D5'], S = ['D6', 'D7', 'D8', 'D9'], ZP = ['PA10', 'PB3', 'PB10', 'PB4'], SP = ['PB5', 'PA15', 'PA9', 'PC7'];
  const w = [...Z.map((d, i) => [`KEY1:R${i + 1}`, 'Platine:' + d]), ...S.map((d, i) => [`KEY1:C${i + 1}`, 'Platine:' + d])] as Array<[string, string]>;
  for (let k = 0; k < 16; k++) {
    const l = lab(cfg([['KEY1', 'tastatur']], w), Object.fromEntries(SP.map((p) => [p, false])));
    assert.ok(l.par('k0', 2 * k + 1));
    assert.deepEqual(ZP.map((p) => l.drive.get(p)), ZP.map((_, i) => (i === k >> 2 ? false : null)), TASTEN[k]);
    l.set(SP[k & 3], true); assert.equal(l.drive.get(ZP[k >> 2]), true, 'folgt der Spalte ' + (k & 3));
    l.par('k0', 2 * k); assert.equal(l.drive.get(ZP[k >> 2]), null, 'losgelassen offen');
  }
  const p = lab(cfg([['KEY1', 'tastatur', { prellt: true }]], w), { PB5: false });
  p.par('k0', 1); p.run(0.01);
  assert.ok(p.flanken.filter(([, x]) => x === 'PA10').length >= 7, 'prellt');
  assert.equal(p.par('k0', 40), false, 'Taste gibt es nicht');
});

test('RFID-Leser: Telegramm mit 9600 Baud an D0, D1 invertiert, TIR, einmal je Karte', () => {
  const w: Array<[string, string]> = [...an('RF1'), ['RF1:RES', 'Platine:3V3'], ['RF1:FORM', 'Platine:GND'], ['RF1:D0', 'Platine:D0'], ['RF1:D1', 'Platine:D4'], ['RF1:TIR', 'Platine:D5']];
  const bytes = (l: ReturnType<typeof lab>, pin: string, inv = false): number[] => {
    const e = l.flanken.filter(([, p]) => p === pin), bit = HZ / 9600, at = (t: number): boolean => { let v = !inv; for (const [x, , y] of e) if (x <= t) v = !!y; return v !== inv; };
    const out: number[] = [];
    for (let i = 0, t = 0; i < e.length; i++) {
      if (e[i][0] < t || !!e[i][2] !== inv) continue;
      t = e[i][0] + bit / 2;
      let b = 0;
      for (let k = 0; k < 8; k++) if (at(t + (k + 1) * bit)) b |= 1 << k;
      assert.ok(at(t + 9 * bit), 'Stoppbit'); out.push(b); t += 9.4 * bit;
    }
    return out;
  };
  for (const n of [1, 2, 3]) {
    const l = lab(cfg([['RF1', 'rfid']], w));
    assert.deepEqual([l.drive.get('PB7'), l.drive.get('PB10'), l.drive.get('PB4')], [true, false, false], 'Ruhe');
    l.flanken.length = 0;
    l.par('c0', n); l.run(0.1);
    assert.deepEqual(bytes(l, 'PB7'), [...RFID.cards[n - 1].bytes]); assert.deepEqual(bytes(l, 'PB10', true), [...RFID.cards[n - 1].bytes]);
    assert.equal(l.drive.get('PB4'), true, 'TIR');
    l.flanken.length = 0; l.par('c0', n); l.run(0.5); assert.equal(l.flanken.length, 0, 'liegende Karte sendet nicht noch einmal');
    l.par('c0', 0); assert.equal(l.drive.get('PB4'), false);
  }
  for (const weg of ['RF1:RES', 'RF1:FORM']) {
    const l = lab(cfg([['RF1', 'rfid']], w.filter(([a]) => a !== weg)));
    l.flanken.length = 0; l.par('c0', 1); l.run(0.1);
    assert.equal(l.flanken.filter(([, p]) => p === 'PB7').length, 0, 'ohne ' + weg);
  }
});

test('Prüfungen: richtige Aufbauten ohne Warnung, typische Fehler mit', () => {
  const rf: Array<[string, string]> = [...an('RF1'), ['RF1:RES', 'Platine:3V3'], ['RF1:FORM', 'Platine:GND'], ['RF1:D0', 'Platine:D0']];
  assert.equal(texte(cfg([['RF1', 'rfid']], rf)), '');
  assert.match(texte(cfg([['RF1', 'rfid']], an('RF1'))), /RES ist nicht mit VCC[\s\S]*FORM ist nicht mit GND/);
  assert.match(texte(cfg([['RF1', 'rfid']], [...rf.slice(0, 4), ['RF1:D0', 'Platine:D4']])), /D0 hängt an PB10 – dort kann keine UART empfangen/);
  assert.match(texte(cfg([['RF1', 'rfid']], [...rf.slice(0, 4), ['RF1:D1', 'Platine:D0']])), /D1 liefert die Daten invertiert/);
  assert.match(texte(cfg([['RF1', 'rfid']], [...an('RF1', '5V'), ['RF1:RES', 'Platine:5V'], ['RF1:FORM', 'Platine:GND'], ['RF1:D0', 'Platine:D0']])), /RF1 legt 5 V an PB7/);
  const rest: Array<[string, string]> = ['2A', '2B', '3A', '3B', '4A', '4B'].map((p) => ['IC1:' + p, 'Platine:GND']);
  assert.equal(texte(cfg([['IC1', 'hc08']], [...an('IC1'), ...rest, ['IC1:1A', 'Platine:D5'], ['IC1:1B', 'Platine:D6'], ['IC1:1Y', 'Platine:D4']])), '');
  assert.match(texte(cfg([['IC1', 'hc08']], [...an('IC1'), ['IC1:1A', 'Platine:D5'], ['IC1:1B', 'Platine:D6']])), /Eingänge 2A, 2B, 3A, 3B, 4A, 4B sind nicht angeschlossen/);
  assert.match(texte(cfg([['IC1', 'hc08'], ['S1', 'taster']], [...an('IC1'), ...rest, ['IC1:1A', 'S1:1'], ['S1:2', 'Platine:GND'], ['IC1:1B', 'Platine:D6']])), /1A ohne Pull-Widerstand/);
  assert.match(texte(cfg([['IC1', 'hc08']], [...an('IC1'), ...rest, ['IC1:1A', 'Platine:D5'], ['IC1:1B', 'Platine:D6'], ['IC1:1Y', 'IC1:2Y']])), /fehler: IC1 1Y und IC1 2Y liegen an einer Leitung/);
  assert.match(texte(cfg([['IC1', 'hc08']], [...an('IC1', '5V'), ...rest, ['IC1:1A', 'Platine:D5'], ['IC1:1B', 'Platine:D6']])), /1A, 1B bekommen 3,3 V/);
  assert.match(texte(cfg([['IC1', 'hc08']], rest)), /VCC ist nicht mit 3V3/);
});

test('Pins für den Sketch: Namen sind eindeutig und gültig', () => {
  const c = cfg([['IC1', 'hc74'], ['KEY1', 'tastatur'], ['NTC1', 'ntc'], ['R1', 'widerstand', { ohm: 10000 }]],
    [['IC1:1Q', 'Platine:D4'], ['IC1:/1Q', 'Platine:D5'], ['KEY1:R1', 'Platine:D2'], ['KEY1:C1', 'Platine:D3'], ['NTC1:1', 'Platine:3V3'], ['NTC1:2', 'Platine:A1'], ['R1:1', 'Platine:A1'], ['R1:2', 'Platine:GND']]);
  const b = pinBlock(c, 'x.machinula');
  for (const n of ['PIN_IC1_1Q', 'PIN_IC1_N1Q', 'PIN_KEY1_R1', 'PIN_KEY1_C1', 'PIN_NTC1']) assert.match(b, new RegExp(`const uint32_t ${n} = `), b);
  const a1 = aufbauInfo(c).io.find((r) => r.pin === 'PA1')!;
  assert.equal(a1.dir, 'in'); assert.match(a1.meaning, /NTC NTC1 nach 3,3 V/); assert.equal(a1.level, 'wärmer = höhere Spannung (analogRead)');
});

// ------------------------------------------------------------------ Beispielcodes als Firmware
function firmware(typ: string, c: AufbauConfig) {
  const sim = new Simulator();
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, 'fixtures', 'partinfo', typ + '.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: c }); sim.setInputs({}); sim.start();
  let now = Date.now() + 1;
  return {
    sim, run(ms: number) { for (let t = 0; t < ms; t += 10) { now += 10; sim.tick(now, 5000); } },
    text(): string { const k = sim.snapshot().console; return k ? k.items.map((x: any) => String.fromCharCode(x[2])).join('').replace(/\r/g, '') : ''; },
    live(): string[] { return (sim.snapshot().scene as AufbauView).live.map((p) => p.text); },
  };
}

test('Beispiel Tastatur: alle 16 Tasten, auch mit Prellen, ohne Laufzeit-Warnung', () => {
  const w = [...['D2', 'D3', 'D4', 'D5'].map((d, i) => [`KEY1:R${i + 1}`, 'Platine:' + d]), ...['D6', 'D7', 'D8', 'D9'].map((d, i) => [`KEY1:C${i + 1}`, 'Platine:' + d])] as Array<[string, string]>;
  const f = firmware('tastatur', cfg([['KEY1', 'tastatur', { prellt: true }]], w));
  f.run(200);
  for (let k = 0; k < 16; k++) { f.sim.sceneParam('k0', 2 * k + 1); f.run(90); f.sim.sceneParam('k0', 2 * k); f.run(90); }
  assert.equal(f.text().replace(/\n/g, ''), TASTEN); assert.deepEqual(f.live(), []);
  f.sim.sceneParam('k0', 1); f.sim.sceneParam('k0', 3); f.run(100);
  assert.deepEqual(f.live(), [], 'zwei Tasten in einer Zeile: kein Kurzschluss');
});

test('Beispiel RFID-Leser: Konsole zeigt die Nummern der Karten', () => {
  const f = firmware('rfid', cfg([['RF1', 'rfid']], [...an('RF1'), ['RF1:RES', 'Platine:3V3'], ['RF1:FORM', 'Platine:GND'], ['RF1:D0', 'Platine:D0']]));
  f.run(200);
  for (const n of [1, 3, 2]) { f.sim.sceneParam('c0', n); f.run(200); }
  assert.deepEqual(f.text().trim().split('\n'), [0, 2, 1].map((i) => 'Karte: ' + RFID.cards[i].id));
});

test('Beispiel NTC: Temperatur auf 1 °C genau', () => {
  const f = firmware('ntc', cfg([['NTC1', 'ntc', { temperatur: 20 }], ['R1', 'widerstand', { ohm: 10000 }]], [['NTC1:1', 'Platine:3V3'], ['NTC1:2', 'Platine:A1'], ['R1:1', 'Platine:A1'], ['R1:2', 'Platine:GND']]));
  for (const t of [20, 0, 60, 100]) {
    f.sim.sceneParam('t0', t); f.run(1300);
    const x = Number(f.text().trim().split('\n').pop()!.replace('Temperatur: ', ''));
    assert.ok(Math.abs(x - t) < 1, `${t} °C: ${x}`);
  }
});

test('Beispiele der Logikbausteine', () => {
  for (const [typ, y] of [['hc00', '1110'], ['hc08', '0001'], ['hc32', '0111'], ['hc86', '0110']]) {
    const f = firmware(typ, cfg([['IC1', typ]], [...an('IC1'), ['IC1:1A', 'Platine:D5'], ['IC1:1B', 'Platine:D6'], ['IC1:1Y', 'Platine:D4']]));
    f.run(300);
    assert.equal(f.text(), 'A B | Y\n' + [...y].map((v, i) => `${i >> 1} ${i & 1} | ${v}\n`).join(''), typ);
  }
  const t = firmware('hc14', cfg([['IC1', 'hc14'], ['R1', 'widerstand', { ohm: 10000 }], ['C1', 'kondensator', { uf: 1 }], ['S1', 'taster', { prellt: true }]],
    [...an('IC1'), ['R1:1', 'Platine:3V3'], ['R1:2', 'IC1:1A'], ['C1:1', 'IC1:1A'], ['C1:2', 'Platine:GND'], ['S1:1', 'IC1:1A'], ['S1:2', 'Platine:GND'], ['IC1:1Y', 'Platine:D2']]));
  t.run(300);
  const vor = t.text().trim().split('\n').filter(Boolean).length;
  for (let i = 0; i < 5; i++) { t.sim.sceneParam('b3', 1); t.run(100); t.sim.sceneParam('b3', 0); t.run(100); }
  assert.equal(t.text().trim().split('\n').filter(Boolean).length - vor, 5, t.text());
  const h: Array<[string, string]> = ['/1RD', '/1SD', '/2RD', '/2SD'].map((p) => ['IC1:' + p, 'Platine:3V3']);
  const d = firmware('hc74', cfg([['IC1', 'hc74']], [...an('IC1'), ...h, ['IC1:2D', 'Platine:GND'], ['IC1:2CP', 'Platine:GND'], ['IC1:/1Q', 'IC1:1D'], ['IC1:1CP', 'Platine:D5'], ['IC1:1Q', 'Platine:D4']]));
  d.run(2200);
  assert.deepEqual(d.text().trim().split('\n').slice(0, 4), ['Flanke 1: Q = 1', 'Flanke 2: Q = 0', 'Flanke 3: Q = 1', 'Flanke 4: Q = 0']);
});

test('Aufbau noch einmal geschickt (Start aus dem Bearbeiten): Zustand bleibt, kein zusätzlicher Tastendruck', () => {
  const c = cfg([['IC1', 'hc14'], ['R1', 'widerstand', { ohm: 10000 }], ['C1', 'kondensator', { uf: 1 }]], [...an('IC1'), ['R1:1', 'Platine:3V3'], ['R1:2', 'IC1:1A'], ['C1:1', 'IC1:1A'], ['C1:2', 'Platine:GND'], ['IC1:1Y', 'Platine:D2']]);
  const f = firmware('hc14', c);
  f.run(100); f.sim.setScene('aufbau', { aufbau: structuredClone(c) }); f.run(400);
  assert.equal(f.text(), '');
  f.sim.setScene('aufbau', { aufbau: { ...c, bauteile: c.bauteile.map((p) => (p.id === 'C1' ? { ...p, eig: { uf: 10 } } : p)) } }); f.run(400);
  assert.equal(f.text(), 'Anzahl: 1\n', 'geänderter Aufbau beginnt neu');
});

test('Pinbelegung: 14 Stifte, Versorgung an 7 und 14', () => {
  for (const t of ['hc00', 'hc08', 'hc32', 'hc86', 'hc14', 'hc74'] as const) { assert.equal(new Set(PART_PINS[t]).size, 14); assert.equal(PART_PINS[t][6], 'GND'); assert.equal(PART_PINS[t][13], 'VCC'); }
});
