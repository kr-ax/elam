// Aufbau-Dateien (seit 0.27.0): beschädigte und unsinnige .machinula-Dateien dürfen Machinula nicht zum Absturz bringen. Sie ergeben einen
// Aufbau oder eine verständliche Meldung. Was lesbar ist, übersteht Speichern und Laden unverändert und läuft im Simulator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseAufbau, normColor, PART_TYPES, PART_PINS, type AufbauConfig, type PartType } from '../src/scenes/aufbau-model.ts';
import { loadAufbauText, aufbauFileText, aufbauListe, pinBlock, applyPinBlock } from '../src/aufbau-info.ts';
import { setLang } from '../src/i18n.ts';
import { Simulator } from '../src/simulator.ts';

const SK = new URL('../../../sketches/', import.meta.url);
const DATEIEN = readdirSync(SK, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.machinula')).map((f) => readFileSync(new URL(f.replace(/\\/g, '/'), SK), 'utf8'));
const ELF = new Uint8Array(readFileSync(new URL('../loesungen/ampel.elf', import.meta.url)));

const zufall = (seed: number) => {
  const r = (): number => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) / 0x100_0000; };
  const i = (n: number): number => Math.floor(r() * n);
  return { r, i, aus: <T>(a: readonly T[]): T => a[i(a.length)] };
};
type Z = ReturnType<typeof zufall>;
const MUELL: unknown[] = [null, {}, [], '', 'abc', -1, 0, 1e308, '1e500', -1e9, 0.0001, true, false, '☃', '12', '0x10', [1, 2], { a: 1 }, 'constructor', '__proto__', ' 220 '];
const EIG = ['ohm', 'farbe', 'gemeinsam', 'uf', 'mh', 'halte', 'adresse', 'prellt', 'laenge', 'text', 'name', 'spannung', 'wert', 'start', 'temperatur', 'hell', 'lux', 'drehzahl', 'art', 'stellung', 'zeit'];

/** Konfiguration in der Form, in der der Editor sie speichert */
const roh = (c: AufbauConfig): Parameters<typeof aufbauFileText>[0] => ({ ...c, draehte: c.draehte.map((w) => [w.from, w.to, w.farbe, ...(w.punkte.length ? [w.punkte] : [])]) });

/** ein Zeichen, eine Zeile oder das Ende beschädigt */
function zeichenfehler(z: Z, text: string): string {
  for (let k = 0; k <= z.i(4); k++) {
    const i = z.i(text.length);
    text = z.aus([() => text.slice(0, i) + text.slice(i + 1 + z.i(20)), () => text.slice(0, i) + String.fromCharCode(32 + z.i(95)) + text.slice(i), () => text.slice(0, i), () => text.slice(0, i) + text.slice(z.i(text.length))])();
  }
  return text;
}
/** einzelne Werte gelöscht oder durch Unsinn ersetzt */
function wertfehler(z: Z, o: Record<string, unknown> | unknown[]): void {
  const k = z.aus(Object.keys(o)), a = o as Record<string, unknown>;
  if (k === undefined) return;
  if (a[k] && typeof a[k] === 'object' && z.r() < 0.85) return wertfehler(z, a[k] as unknown[]);
  if (z.i(4) === 0) { if (Array.isArray(o)) o.splice(Number(k), 1); else delete a[k]; } else a[k] = z.aus(MUELL);
}
/** beliebige Bauteile mit unsinnigen Eigenschaften und zufälligen Leitungen */
function wild(z: Z): Record<string, unknown> {
  const typen = [...PART_TYPES] as PartType[];
  const bauteile = Array.from({ length: 1 + z.i(6) }, (_, i) => ({ id: 'T' + i, typ: z.aus(typen), x: z.i(900), y: z.i(900), drehung: z.aus([0, 90, 180, 270, 45]), eig: Object.fromEntries(EIG.filter(() => z.r() < 0.5).map((e) => [e, z.r() < 0.6 ? z.aus(MUELL) : z.i(1000)])) }));
  const an = (): string => {
    if (z.r() < 0.4) return 'Platine:' + z.aus(['D2', 'D3', 'D4', 'D13', 'D14', 'D15', 'A0', 'A1', 'GND', '3V3', '5V', 'CN10-20', 'PB8', 'PB9', 'D9', 'D11']);
    const p = z.aus(bauteile);
    return p.id + ':' + (p.typ === 'steckbrett' ? z.aus(['a1', 'j30', 'o+3', 'u-7', 'e12', 'f12']) : z.aus(PART_PINS[p.typ]));
  };
  return { machinula: 2, titel: z.aus(['Prüfung ÄÖÜ ß 5 Ω', '', 'x']), aufgabe: '„Aufgabe“ <b>\n\\n</b>', bauteile, draehte: Array.from({ length: z.i(16) }, () => [an(), an(), z.aus(['rot', 'grün', '#123456']), z.r() < 0.3 ? [[z.i(100), z.i(100)], [z.i(100), z.i(100)]] : []]), texte: z.r() < 0.5 ? [{ text: 'Größe', x: 3, y: 4, groesse: 20 }] : [] };
}
const endlich = (o: unknown, pfad: string): void => {
  if (typeof o === 'number') assert.ok(Number.isFinite(o), `${pfad} = ${o}`);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) endlich(v, pfad + '.' + k);
};

test('800 beschädigte Dateien: Aufbau oder Meldung, nie ein Absturz; Speichern und Laden ändert nichts; lesbare laufen im Simulator', () => {
  const z = zufall(5);
  let lesbar = 0, gelaufen = 0, meldungen = 0;
  try {
    for (let n = 0; n < 800; n++) {
      const art = z.i(4);
      let text: string;
      if (art === 0) text = zeichenfehler(z, z.aus(DATEIEN));
      else { const j = art === 3 ? wild(z) : JSON.parse(z.aus(DATEIEN)); for (let k = z.i(4); k > 0; k--) wertfehler(z, j); text = JSON.stringify(j); }
      setLang(n % 2 ? 'en' : 'de');
      const wo = `Datei ${n}: ${text.slice(0, 1500)}`;
      let e: ReturnType<typeof loadAufbauText>;
      try { e = loadAufbauText('k', 'aufbau.machinula', text); } catch (x) { assert.fail(`${(x as Error).stack}\n${wo}`); }
      assert.ok(e.config || e.errors.length > 0, 'weder Aufbau noch Meldung: ' + wo);
      assert.doesNotMatch(JSON.stringify([e.errors, e.checks, e.render, e.info]), /undefined|NaN/, wo);
      endlich(e, 'eintrag');
      aufbauListe([e], []);
      if (!e.config) { meldungen++; continue; }
      lesbar++;
      const zweit = parseAufbau(aufbauFileText(roh(e.config)));
      assert.deepEqual(zweit.errors, [], wo);
      assert.deepEqual(zweit.config, parseAufbau(aufbauFileText(roh(zweit.config!))).config, 'zweites Speichern ändert den Aufbau: ' + wo);
      assert.equal(zweit.config!.bauteile.length, e.config.bauteile.length); assert.equal(zweit.config!.draehte.length, e.config.draehte.length);
      assert.match(applyPinBlock('#include <Arduino.h>\nvoid setup() {}\n', pinBlock(e.config, 'aufbau.machinula')), /#include <Arduino\.h>[\s\S]*void setup/);
      if (n % 5) continue;
      gelaufen++;
      const s = new Simulator();
      s.load(ELF); s.setScene('aufbau', { aufbau: e.config, key: 'k' }); s.start();
      let jetzt = Date.now();
      for (let k = 0; k < 8; k++) {
        jetzt += 2; s.tick(jetzt, 1e9);
        assert.equal(s.getState(), 'running', s.snapshot().message + ' ' + wo);
        for (let q = 0; q < 4; q++) s.sceneParam(z.aus(['b', 'd', 'm', 'e', 'p', 's', 'l', 't', 'x']) + z.i(e.config.bauteile.length || 1), z.aus([0, 1, 50, 100, -40, 300, 0.5]));
        endlich(s.snapshot().scene, 'szene');
      }
    }
  } finally { setLang('de'); }
  assert.ok(lesbar > 300 && meldungen > 100 && gelaufen > 60, `lesbar ${lesbar}, mit Meldung ${meldungen}, im Simulator ${gelaufen}`);
});

test('Alle mitgelieferten Dateien und je ein Bauteil jeder Sorte: Inhalt nach Speichern und Laden gleich', () => {
  for (const t of DATEIEN) { const a = parseAufbau(t); assert.deepEqual(a.errors, []); assert.deepEqual(parseAufbau(aufbauFileText(roh(a.config!))).config, a.config); }
  for (const typ of PART_TYPES) {
    const a = parseAufbau(JSON.stringify({ titel: 'Straße „Ω“', aufgabe: 'a\nb', bauteile: [{ id: 'X', typ, x: 1.5, y: -2, drehung: 270, eig: { farbe: 'gelb', ohm: 47, text: 'ä€😀' }, bez: [3, 4] }], draehte: [], texte: [{ text: 'grün', x: 1, y: 2, groesse: 12, farbe: '#00ff00' }] }));
    assert.deepEqual(a.errors, [], typ);
    const text = aufbauFileText(roh(a.config!));
    assert.match(text, /^[\x00-\x7f]*$/, 'nur ASCII');
    assert.deepEqual(parseAufbau(text).config, a.config, typ);
  }
});

test('Meldungen ohne „undefined“; unsinnige Farben und Koordinaten werden ersetzt oder begrenzt (vorher Absturz bei Farbe „constructor“)', () => {
  const f = (j: unknown): string => parseAufbau(JSON.stringify(j)).errors.join(' | ');
  assert.match(f({ bauteile: [{ id: 'R1' }] }), /unbekannter Typ „“/);
  assert.match(f({ bauteile: [], draehte: [[null, 'Platine:D2']] }), /Anschluss „“ ohne Doppelpunkt/);
  assert.equal(normColor('constructor'), 'rot'); assert.equal(normColor('__proto__'), 'rot'); assert.equal(normColor('GRÜN'), 'gruen');
  const c = parseAufbau(JSON.stringify({ bauteile: [{ id: 'V', typ: 'verteiler', x: 1e308, y: '-1e400', eig: { laenge: 1e300 } }] })).config!;
  assert.deepEqual([c.bauteile[0].x, c.bauteile[0].y], [1e5, 0]);
  assert.ok(JSON.stringify(loadAufbauText('k', 'f', aufbauFileText(roh(c))).render).length < 1e6, 'Zeichnung bleibt klein');
  setLang('en'); try { assert.match(f({ draehte: [1] }), /expected \[from, to, color, points\]/); } finally { setLang('de'); }
});
