// Seit 0.18.0: alle Anschlüsse (Platine, Bauteile in allen Drehlagen, Steckbrett- und Verteiler-Löcher) liegen auf dem
// Panelraster (18 Zeichenpunkte = 2,54 mm). Leitungen zwischen Punkten gleicher Höhe sind waagrecht.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderAufbau } from '../src/aufbau-art.ts';
import { PART_TYPES, type AufbauConfig } from '../src/scenes/aufbau-model.ts';
import { BOARD_PINS, GRID } from '../src/scenes/nucleo-board.ts';

const onGrid = (v: number): boolean => Math.abs(v / GRID - Math.round(v / GRID)) < 1e-6;
const cfg = (bauteile: AufbauConfig['bauteile'], draehte: AufbauConfig['draehte'] = []): AufbauConfig => ({ titel: 't', aufgabe: '', bauteile, draehte, texte: [] });

test('Stifte der Platine liegen auf dem Raster', () => {
  for (const bp of BOARD_PINS) assert.ok(onGrid(bp.x) && onGrid(bp.y), `${bp.id}: ${bp.x}, ${bp.y}`);
});

test('alle Bauteile in allen Drehlagen: Anschlüsse auf dem Raster (auch an krummen Positionen)', () => {
  for (const typ of PART_TYPES) for (const drehung of [0, 90, 180, 270] as const) for (const [x, y] of [[700, 300], [713.3, 291.7], [705.5, 333.25]]) {
    const r = renderAufbau(cfg([{ id: 'X1', typ, x, y, drehung, eig: {} }]));
    const own = Object.entries(r.pins).filter(([k]) => k.startsWith('X1:'));
    assert.ok(own.length > 0, typ);
    for (const [k, [px, py]] of own) assert.ok(onGrid(px) && onGrid(py), `${typ} ${drehung}° bei ${x},${y}: ${k} = ${px.toFixed(2)}, ${py.toFixed(2)}`);
  }
});

test('Verteiler: Löcher beider Schienen auf dem Raster', () => {
  const r = renderAufbau(cfg([{ id: 'V1', typ: 'verteiler', x: 41.3, y: 693.7, drehung: 0, eig: { laenge: 600 } }, { id: 'R1', typ: 'widerstand', x: 200, y: 600, drehung: 90, eig: {} }],
    [{ from: 'R1:1', to: 'V1:+', farbe: '', punkte: [] }, { from: 'R1:2', to: 'V1:-', farbe: '', punkte: [] }]));
  for (const w of r.wires) { const e = w.points[w.points.length - 1]; assert.ok(onGrid(e[0]) && onGrid(e[1]), `Schienenende ${e}`); }
});

test('Leitung Bauteil ↔ Steckbrett auf gleicher Höhe ist waagrecht', () => {
  const r = renderAufbau(cfg([
    { id: 'BB1', typ: 'steckbrett', x: 601.7, y: 402.2, drehung: 0, eig: {} },
    { id: 'R1', typ: 'widerstand', x: 300.4, y: 471.1, drehung: 0, eig: {} },
  ], [{ from: 'R1:2', to: 'BB1:a1', farbe: '', punkte: [] }]));
  const a = r.pins['R1:2'], b = r.pins['BB1:a1'];
  // nach dem Einrasten: gleiche Zeile → genau eine waagrechte Strecke; sonst rechtwinklig mit einem Knick
  for (let i = 1; i < r.wires[0].points.length; i++) {
    const [p, q] = [r.wires[0].points[i - 1], r.wires[0].points[i]];
    assert.ok(Math.abs(p[0] - q[0]) < 1e-6 || Math.abs(p[1] - q[1]) < 1e-6, `Teilstück schräg: ${p} → ${q} (${a} → ${b})`);
  }
});

test('alte Knickpunkte knapp neben einem Anschluss werden genau ausgerichtet', () => {
  const r = renderAufbau(cfg([{ id: 'P1', typ: 'poti', x: 700, y: 342.6, drehung: 90, eig: {} }],
    [{ from: 'Platine:CN10-9', to: 'P1:1', farbe: 'schwarz', punkte: [[640, 341.6], [640, 359.6]] }]));
  const pts = r.wires[0].points;
  for (let i = 1; i < pts.length; i++) assert.ok(Math.abs(pts[i - 1][0] - pts[i][0]) < 1e-6 || Math.abs(pts[i - 1][1] - pts[i][1]) < 1e-6, `schräg: ${JSON.stringify(pts)}`);
});

test('neuer Versuchsaufbau: Leitungen von 3,3 V und GND laufen rechtwinklig in die Löcher des Verteilers', async () => {
  const { newAufbauText } = await import('../src/aufbau-info.ts');
  const { parseAufbau } = await import('../src/scenes/aufbau-model.ts');
  const r = renderAufbau(parseAufbau(newAufbauText('x')).config!);
  for (const w of r.wires) {
    for (let i = 1; i < w.points.length; i++) { const [p, q] = [w.points[i - 1], w.points[i]]; assert.ok(Math.abs(p[0] - q[0]) < 1e-6 || Math.abs(p[1] - q[1]) < 1e-6, JSON.stringify(w.points)); }
    assert.equal(w.points.length, 3, 'genau ein Knick: ' + JSON.stringify(w.points));
  }
});

test('Bauteilbezeichnung überdeckt in keiner Drehlage Bauteil oder Beinchen', () => {
  for (const typ of PART_TYPES) {
    if (typ === 'verteiler' || typ === 'steckbrett') continue;
    for (const drehung of [0, 90, 180, 270] as const) {
      const r = renderAufbau(cfg([{ id: 'X1', typ, x: 700, y: 300, drehung, eig: {} }]));
      const p = r.parts[0];
      if (!p.label) continue;
      const w = p.label.length * 10.5 * 0.62, h = 10.5;          // Schrift 10,5 px, Grundlinie bei ly
      const lab = [p.lx - w / 2, p.ly - h, p.lx + w / 2, p.ly + 2];
      const pinsIn = Object.entries(r.pins).filter(([k]) => k.startsWith('X1:')).map(([, q]) => q);
      for (const [px, py] of pinsIn) assert.ok(!(px > lab[0] && px < lab[2] && py > lab[1] && py < lab[3]), `${typ} ${drehung}°: Beinchen ${px},${py} unter der Bezeichnung`);
      assert.ok(lab[3] <= p.box[1], `${typ} ${drehung}°: Bezeichnung (${lab[3]}) ragt in die Box (${p.box[1]})`);
    }
  }
});
