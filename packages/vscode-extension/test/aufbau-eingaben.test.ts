// 0.22.0, Stufe 4: Eingabe-Bauteile (DIP-Schalter, Endschalter, Gabellichtschranke, HC-SR501, KY-040, HC-SR04P).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAufbau, buildCircuit, checkAufbau, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { AufbauScene, type PinConfig } from '../src/scenes/aufbau.ts';
import { aufbauInfo, pinBlock } from '../src/aufbau-info.ts';

const HZ = 48e6;
const cfg = (typ: string, draehte: string[][], eig: object = {}): AufbauConfig => {
  const r = parseAufbau(JSON.stringify({ bauteile: [{ id: 'X1', typ, eig }], draehte })); assert.deepEqual(r.errors, []); return r.config!;
};
const texte = (c: AufbauConfig): string => checkAufbau(buildCircuit(c)).map((p) => p.text).join('\n');
/** Eingänge mit Pull-up (`up`), Ausgänge in `out`; Flanken an den Eingängen mit Zeit */
function lauf(config: AufbauConfig, up: string[] = [], out: Record<string, boolean> = {}) {
  let now = 0;
  const flanken: Array<{ pin: string; t: number; hi: boolean | null }> = [], pegel: Record<string, boolean | null> = {};
  const pins = (ps: readonly string[]): PinConfig[] => ps.map((p) => (p in out
    ? { mode: 'output', pull: 'none', driven: true, level: out[p] } : { mode: 'input', pull: up.includes(p) ? 'up' : 'none', driven: false, level: false }) as PinConfig);
  const sc = new AufbauScene({ clockHz: HZ, config, pins });
  sc.attach({ drive: (pin, hi) => { pegel[pin] = hi; flanken.push({ pin, t: now / HZ, hi }); }, now: () => now });
  sc.reset(); flanken.length = 0;
  return {
    sc, flanken, pegel,
    bis(t: number) { while (now < t * HZ) { now = Math.min(t * HZ, sc.due); sc.tick(); } },
    setze(pin: string, hi: boolean) { out[pin] = hi; sc.ioChanged(); },
    param(n: string, v: number) { return sc.param(n, v, now); },
  };
}

test('DIP-Schalter: Schalter n verbindet Pin n mit 17 − n, unabhängig; Startstellung als Zahl', () => {
  const c = cfg('dip8', [['X1:1', 'Platine:D2'], ['X1:16', 'Platine:GND'], ['X1:8', 'Platine:D7'], ['X1:9', 'Platine:GND']], { stellung: 128 });
  const l = lauf(c, ['PA10', 'PA15']);
  assert.deepEqual([l.pegel.PA10, l.pegel.PA15], [true, false]);
  l.param('d0', 3); assert.deepEqual([l.pegel.PA10, l.pegel.PA15], [false, false]);
  l.param('d0', 16); assert.deepEqual([l.pegel.PA10, l.pegel.PA15], [false, true]);
  assert.equal(l.param('d0', 19), false, 'Schalter 9 gibt es nicht');
  assert.match(texte(c), /X1 an PA10, PA15 schaltet gegen GND .*INPUT_PULLUP/);
  assert.equal(aufbauInfo(c).io.find((r) => r.pin === 'PA10')!.level, 'ON = LOW');
  assert.match(pinBlock(c, 'a.machinula'), /PIN_X1_1 = PA10;[\s\S]*PIN_X1_8 = PA15;/);
});

test('Endschalter: Umschalter COM–NC / COM–NO', () => {
  const c = cfg('endschalter', [['X1:COM', 'Platine:GND'], ['X1:NC', 'Platine:D2'], ['X1:NO', 'Platine:D7']]);
  const l = lauf(c, ['PA10', 'PA15']);
  assert.deepEqual([l.pegel.PA10, l.pegel.PA15], [false, true]);
  l.param('s0', 1); assert.deepEqual([l.pegel.PA10, l.pegel.PA15], [true, false]);
  assert.deepEqual(['PA10', 'PA15'].map((p) => aufbauInfo(c).io.find((r) => r.pin === p)!.level), ['nicht betätigt = LOW', 'betätigt = LOW']);
});

test('Gabellichtschranke: frei LOW, unterbrochen HIGH; ohne Versorgung offen, 5 V → Warnung', () => {
  const w = (v: string) => cfg('gabel', [['X1:VCC', 'Platine:' + v], ['X1:GND', 'Platine:GND'], ['X1:DO', 'Platine:D2']]);
  const l = lauf(w('3V3'));
  assert.equal(l.pegel.PA10, false); l.param('m0', 1); assert.equal(l.pegel.PA10, true); l.param('m0', 0); assert.equal(l.pegel.PA10, false);
  assert.equal(texte(w('3V3')), ''); assert.match(texte(w('5V')), /X1 legt 5 V an PA10/);
  const o = cfg('gabel', [['X1:GND', 'Platine:GND'], ['X1:DO', 'Platine:D2']]);
  assert.equal(lauf(o).pegel.PA10 ?? null, null); assert.match(texte(o), /VCC ist nicht mit 3V3\/5V verbunden/);
});

test('Bewegungsmelder: HIGH für die Haltezeit, neue Bewegung verlängert, braucht 5 V', () => {
  const w = (v: string) => cfg('pir', [['X1:VCC', 'Platine:' + v], ['X1:GND', 'Platine:GND'], ['X1:OUT', 'Platine:D2']], { halte: 2 });
  const l = lauf(w('5V'));
  l.bis(1); l.param('m0', 1); l.bis(2); l.param('m0', 1); l.bis(6);
  assert.deepEqual(l.flanken.map((f) => [f.t, f.hi]), [[1, true], [4, false]]);
  assert.equal(texte(w('5V')), '');
  const k = lauf(w('3V3')); k.param('m0', 1); assert.ok(!k.pegel.PA10); assert.match(texte(w('3V3')), /braucht 5 V an VCC/);
});

test('Drehgeber: rechts fällt CLK zuerst, links DT; volle Folge je Raste, keine geht verloren', () => {
  const c = cfg('drehgeber', [['X1:+', 'Platine:3V3'], ['X1:GND', 'Platine:GND'], ['X1:CLK', 'Platine:D2'], ['X1:DT', 'Platine:D3'], ['X1:SW', 'Platine:D4']]);
  const l = lauf(c, ['PB10']);
  assert.deepEqual([l.pegel.PA10, l.pegel.PB3, l.pegel.PB10], [true, true, true]);
  const folge = () => l.flanken.splice(0).map((f) => f.pin + (f.hi ? '+' : '-')).join(' ');
  l.param('e0', 1); l.bis(0.1); assert.equal(folge(), 'PA10- PB3- PA10+ PB3+');
  l.param('e0', -1); l.bis(0.2); assert.equal(folge(), 'PB3- PA10- PB3+ PA10+');
  l.param('e0', 1); l.param('e0', 1); l.param('e0', -1); l.bis(0.3);
  assert.equal(folge(), 'PA10- PB3- PA10+ PB3+ PA10- PB3- PA10+ PB3+ PB3- PA10- PB3+ PA10+');
  assert.equal(l.sc.view().pos.X1, 1);
  l.param('b0', 1); assert.equal(l.pegel.PB10, false); l.param('b0', 0); assert.equal(l.pegel.PB10, true);
  assert.match(texte(c), /^X1 an PB10 schaltet gegen GND ohne Pull-up/);
});

test('Ultraschall: Echo-Puls 58,3 µs je cm; zu kurzer Trig-Puls und Trig während der Messung zählen nicht', () => {
  const c = cfg('ultraschall', [['X1:VCC', 'Platine:3V3'], ['X1:GND', 'Platine:GND'], ['X1:Trig', 'Platine:D5'], ['X1:Echo', 'Platine:D6']], { abstand: 100 });
  const l = lauf(c, [], { PB4: false });
  const puls = (t: number, us: number): void => { l.bis(t); l.setze('PB4', true); l.bis(t + us * 1e-6); l.setze('PB4', false); };
  const dauer = (): number[] => { const f = l.flanken.splice(0).filter((x) => x.pin === 'PB5'), o: number[] = []; for (let i = 0; i + 1 < f.length; i += 2) o.push((f[i + 1].t - f[i].t) * 1e6); return o; };
  puls(0.01, 10); puls(0.012, 10); l.bis(0.1);
  let d = dauer(); assert.equal(d.length, 1); assert.ok(Math.abs(d[0] - 5831) < 1, String(d));
  puls(0.1, 5); l.bis(0.2); assert.deepEqual(dauer(), []);
  for (const [cm, soll] of [[2, 116.6], [400, 23324], [900, 23324]]) { l.param('p0', cm); const t = 0.2 + cm / 1000; puls(t, 12); l.bis(t + 0.03); d = dauer(); assert.ok(d.length === 1 && Math.abs(d[0] - soll) < 1, `${cm} cm: ${d}`); }
  assert.equal(texte(c), '');
});
