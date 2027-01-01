// Versuchsaufbau mit Problemen für die Prüfung des Prüfkastens (seit 0.18.0): LED ohne Vorwiderstand (Warnung),
// TMP36 ohne GND (Hinweis), Taster ohne Pull-up (Hinweis). Aufruf: node tools/ui-check/gen-pk.ts [Ausgabeordner]
import { writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const text = JSON.stringify({
  machinula: 1, titel: 'Fehlersuche', aufgabe: 'Finde die Fehler im Aufbau.',
  bauteile: [
    { id: 'LED1', typ: 'led', x: 760, y: 300, eig: { farbe: 'rot' } },
    { id: 'S1', typ: 'taster', x: 760, y: 520, eig: {} },
    { id: 'T1', typ: 'tmp36', x: 900, y: 420, eig: {} },
    { id: 'V1', typ: 'verteiler', x: 44, y: 688, eig: { laenge: 990 } },
  ],
  'drähte': [
    ['Platine:CN10-20', 'V1:-', 'schwarz', [[612, 432]]], ['Platine:CN7-16', 'V1:+', 'rot', [[90, 396]]],
    ['Platine:CN10-18', 'LED1:A', 'grün'], ['LED1:K', 'V1:-', 'schwarz'],
    ['Platine:CN10-28', 'S1:1', 'gelb'], ['S1:2', 'V1:-', 'schwarz'],
    ['T1:+', 'V1:+', 'rot'], ['T1:U', 'Platine:CN8-1', 'blau'],
  ],
});
const e = loadAufbauText('fehler.machinula', 'fehler.machinula', text);
const pkg = { key: e.key, title: e.title, aufgabe: e.aufgabe, errors: e.errors, checks: e.checks, render: e.render, info: e.info, config: e.config };
writeFileSync(join(OUT, 'pk-data.json'), JSON.stringify({ list: [pkg], lib: library() }));
console.log('ok', e.checks.map((c) => c.level + ':' + c.part).join(' '));
