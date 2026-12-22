// 0.22.0, Stufe 3: Timer TLC555 (Komparatoren, Flipflop, Entladeschalter) – Betriebsart nur aus der Verdrahtung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAufbau, buildCircuit, checkAufbau, t555Next, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { AufbauScene, type PinConfig } from '../src/scenes/aufbau.ts';

const HZ = 48e6;
const cfg = (o: object): AufbauConfig => { const r = parseAufbau(JSON.stringify(o)); assert.deepEqual(r.errors, []); return r.config!; };
const near = (a: number, b: number, rel: number, what: string): void => { assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a} statt ${b}`); };
const R = (id: string, ohm: number) => ({ id, typ: 'widerstand', eig: { ohm } });
const C = (id: string, uf: number) => ({ id, typ: 'kondensator', eig: { uf } });
const VERS = [['IC1:VDD', 'Platine:3V3'], ['IC1:GND', 'Platine:GND']];

/** Szene mit Eingängen (Ausnahme: `out` = getriebene Pins); zeichnet die Flanken an den Eingängen auf */
function lauf(config: AufbauConfig, out: Record<string, boolean> = {}) {
  let now = 0;
  const flanken: Array<{ pin: string; t: number; hi: boolean | null }> = [];
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p in out
    ? { mode: 'output', pull: 'none', driven: true, level: out[p] } : { mode: 'input', pull: 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz: HZ, config, pins });
  sc.attach({ drive: (pin, hi) => { flanken.push({ pin, t: now / HZ, hi }); }, now: () => now });
  sc.reset();
  return {
    sc, flanken,
    bis(t: number) { while (now < t * HZ) { now = Math.min(t * HZ, sc.due); sc.tick(); } },
    setze(pin: string, hi: boolean) { out[pin] = hi; sc.ioChanged(); },
    /** Zeiten der Flanken an einem Pin */
    zeiten(pin: string, hi: boolean) { return flanken.filter((f) => f.pin === pin && f.hi === hi).map((f) => f.t); },
  };
}
const astabil = (r1: number, r2: number, uf: number, cont = false): AufbauConfig => cfg({
  bauteile: [{ id: 'IC1', typ: 'tlc555' }, R('R1', r1), R('R2', r2), C('C1', uf), ...(cont ? [C('C2', 0.01)] : [])],
  draehte: [...VERS, ['IC1:RESET', 'Platine:3V3'], ['Platine:3V3', 'R1:1'], ['R1:2', 'IC1:DISCH'], ['IC1:DISCH', 'R2:1'], ['R2:2', 'IC1:THRES'],
    ['IC1:THRES', 'IC1:TRIG'], ['IC1:THRES', 'C1:1'], ['C1:2', 'Platine:GND'], ['IC1:OUT', 'Platine:PA0'], ...(cont ? [['IC1:CONT', 'C2:1'], ['C2:2', 'Platine:GND']] : [])],
});

test('Funktionstabelle: RESET vor TRIG vor THRES, sonst speichern', () => {
  const u = { vdd: 3.3, reset: 3.3, trig: 1.5, thres: 1.5, cont: 2.2 };
  assert.equal(t555Next(false, u), false); assert.equal(t555Next(true, u), true);
  assert.equal(t555Next(false, { ...u, trig: 1.0 }), true);
  assert.equal(t555Next(true, { ...u, thres: 2.3 }), false);
  assert.equal(t555Next(false, { ...u, trig: 1.0, thres: 2.3 }), true, 'TRIG geht vor THRES');
  assert.equal(t555Next(true, { ...u, trig: 1.0, reset: 0 }), false, 'RESET geht vor');
  assert.equal(t555Next(true, { ...u, cont: 1.2, thres: 1.5 }), false, 'CONT verschiebt die Schwelle');
  assert.equal(t555Next(true, { ...u, reset: null }), false, 'offener RESET');
});

for (const [r1, r2, uf, cont] of [[1000, 10000, 0.1, false], [4700, 47000, 10, false], [1000, 4700, 0.1, true], [10000, 100000, 0.01, false]] as const) {
  test(`astabil: f ≈ 1,44/((R1+2·R2)·C), Tastgrad (R1+R2)/(R1+2·R2) – ${r1}/${r2} Ω, ${uf} µF${cont ? ', CONT mit 10 nF' : ''}`, () => {
    // Formel und genauer Wert: Der Entladeschalter hat 30 Ω, R1 hebt DISCH beim Entladen deshalb etwas an
    const f = 1.44 / ((r1 + 2 * r2) * uf * 1e-6), l = lauf(astabil(r1, r2, uf, cont));
    const ud = 3.3 * 30 / (r1 + 30), ri = r2 + r1 * 30 / (r1 + 30);
    const tH = Math.log(2) * (r1 + r2) * uf * 1e-6, tL = Math.log((2.2 - ud) / (1.1 - ud)) * ri * uf * 1e-6;
    l.bis(20 / f);                                  // CONT-Kondensator zuerst einschwingen lassen
    const auf = l.zeiten('PA0', true).filter((t) => t > 12 / f), ab = l.zeiten('PA0', false).filter((t) => t > auf[0]);
    assert.ok(auf.length >= 5, `Flanken: ${auf.length}`);
    near(4 / (auf[4] - auf[0]), f, 0.05, 'Frequenz nach Formel');
    near((auf[4] - auf[0]) / 4, tH + tL, 0.005, 'Periodendauer');
    near(ab[0] - auf[0], tH, 0.005, 'Impulsdauer');
  });
}

test('monostabil: Puls ≈ 1,1·R·C nach Trigger, RESET bricht ab', () => {
  const l = lauf(cfg({
    bauteile: [{ id: 'IC1', typ: 'tlc555' }, R('R1', 10000), C('C1', 1)],
    draehte: [...VERS, ['IC1:RESET', 'Platine:PA4'], ['Platine:3V3', 'R1:1'], ['R1:2', 'IC1:DISCH'], ['IC1:DISCH', 'IC1:THRES'], ['IC1:THRES', 'C1:1'],
      ['C1:2', 'Platine:GND'], ['IC1:TRIG', 'Platine:PA1'], ['IC1:OUT', 'Platine:PA0']],
  }), { PA1: true, PA4: true });
  l.bis(0.05);
  assert.equal(l.zeiten('PA0', true).length, 0, 'ohne Trigger kein Puls');
  l.setze('PA1', false); l.bis(0.0501); l.setze('PA1', true); l.bis(0.1);
  near(l.zeiten('PA0', false).at(-1)! - l.zeiten('PA0', true)[0], 1.1 * 0.01, 0.05, 'Pulsdauer');
  near(l.zeiten('PA0', true)[0], 0.05, 0.001, 'Beginn mit dem Trigger');
  l.setze('PA1', false); l.bis(0.1001); l.setze('PA1', true); l.bis(0.103); l.setze('PA4', false); l.bis(0.12);
  near(l.zeiten('PA0', false).at(-1)!, 0.103, 0.001, 'RESET beendet den Puls');
});

test('bistabil ohne Kondensator: Taster setzen und rücksetzen', () => {
  const l = lauf(cfg({
    bauteile: [{ id: 'IC1', typ: 'tlc555' }, R('R1', 10000), R('R2', 10000), { id: 'S1', typ: 'taster' }, { id: 'S2', typ: 'taster' }],
    draehte: [...VERS, ['IC1:THRES', 'Platine:GND'], ['IC1:TRIG', 'R1:1'], ['R1:2', 'Platine:3V3'], ['IC1:TRIG', 'S1:1'], ['S1:2', 'Platine:GND'],
      ['IC1:RESET', 'R2:1'], ['R2:2', 'Platine:3V3'], ['IC1:RESET', 'S2:1'], ['S2:2', 'Platine:GND'], ['IC1:OUT', 'Platine:PA0']],
  }));
  const out = (): number => l.sc.view().chips.IC1.out!;
  const druck = (n: string): void => { l.sc.param(n, 1, 0); l.sc.param(n, 0, 0); };
  assert.equal(out(), 0); druck('b3'); assert.equal(out(), 1); druck('b4'); assert.equal(out(), 0);
});

test('Versorgung, Summer am Ausgang, Prüfung', () => {
  const c = astabil(1000, 10000, 0.1);
  const mitBz = { ...c, bauteile: [...c.bauteile, { ...c.bauteile[0], id: 'BZ1', typ: 'summer' as const, eig: {} }], draehte: [...c.draehte, { from: 'IC1:OUT', to: 'BZ1:+', farbe: '', punkte: [] }, { from: 'BZ1:-', to: 'Platine:GND', farbe: '', punkte: [] }] };
  const l = lauf(mitBz); l.bis(0.02);
  near(l.sc.view().buzz.BZ1, 1.44 / (21000 * 1e-7), 0.05, 'Tonhöhe');
  assert.deepEqual(checkAufbau(buildCircuit(c)), []);
  const ohne = { ...c, draehte: c.draehte.filter((w) => w.from !== 'IC1:VDD' && w.from !== 'IC1:RESET') };
  const p = checkAufbau(buildCircuit(ohne)).map((x) => x.text);
  assert.ok(p.some((t) => /VDD ist nicht/.test(t)) && p.some((t) => /RESET ist nicht/.test(t)), p.join(' | '));
  const m = lauf(ohne); m.bis(0.01);
  assert.equal(m.sc.view().chips.IC1.on, false); assert.equal(m.zeiten('PA0', true).length, 0);
});
