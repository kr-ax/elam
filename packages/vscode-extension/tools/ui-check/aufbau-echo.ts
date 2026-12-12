// Hilfsprozess für aufbau.py (seit 0.17.1): spielt die Erweiterung beim Speichern aus dem Editor nach.
// Liest je Zeile {"key", "config"} (Dateiformat wie `aufbauSave`), schreibt je Zeile das neue Paket wie `postAufbau`.
import { createInterface } from 'node:readline';
import { aufbauFileText, loadAufbauText } from '../../src/aufbau-info.ts';

const rl = createInterface({ input: process.stdin });
rl.on('line', (line) => {
  const { key, config } = JSON.parse(line);
  const e = loadAufbauText(key, key, aufbauFileText(config));
  process.stdout.write(JSON.stringify({ key: e.key, title: e.title, aufgabe: e.aufgabe, errors: e.errors, checks: e.checks, render: e.render, info: e.info, config: e.config }) + '\n');
});
