/**
 * „Eigener Aufbau“ (seit 0.17.0): aus einer Aufbau-Datei das Paket für das Webview (Zeichnung, Prüfungen,
 * Beschreibung der Ein-/Ausgänge) und die Konfiguration für den Simulator. Ohne VS-Code-Abhängigkeit (testbar).
 */
import { buildCircuit, checkAufbau, parseAufbau, pinLabel, PART_NAMES, type AufbauConfig, type Problem } from './scenes/aufbau-model.ts';
import { renderAufbau, partLabel, type AufbauRender } from './aufbau-art.ts';
import type { InfoIo, ScenarioInfo } from './scenarios.ts';

export interface AufbauEntry {
  key: string;
  file: string;
  title: string;
  aufgabe: string;
  config: AufbauConfig | null;
  errors: string[];
  checks: Problem[];
  render: AufbauRender | null;
  info: ScenarioInfo;
}

/** Beschreibung der Ein-/Ausgänge: je benutztem Port-Pin die Bauteile im selben Netz (und hinter Widerständen) */
export function aufbauInfo(cfg: AufbauConfig): ScenarioInfo {
  const c = buildCircuit(cfg);
  const partOf = (node: string) => cfg.bauteile.find((p) => p.id === node.split(':')[0]);
  const nodesIn = (net: number): string[] => [...c.netOf].filter(([n, x]) => x === net).map(([n]) => n);
  const io: InfoIo[] = c.mcuPins.map((pin) => {
    const net = c.netOf.get('MCU:' + pin)!;
    const direct = nodesIn(net).filter((n) => n.includes(':') && !n.startsWith('MCU:'));
    const names: string[] = [];
    let dir: 'in' | 'out' = 'out';
    let level = '';
    for (const n of direct) {
      const p = partOf(n);
      if (!p) continue;
      const pinName = n.split(':')[1];
      if (p.typ === 'widerstand') {
        const other = c.netOf.get(p.id + ':' + (pinName === '1' ? '2' : '1'))!;
        const behind = nodesIn(other).filter((m) => m.includes(':') && !m.startsWith('MCU:') && !m.startsWith(p.id + ':')).map((m) => partOf(m)).filter((q) => q && q.typ !== 'verteiler');
        const isGnd = other === c.fixedNet.gnd, isVcc = other === c.fixedNet.v33;
        if (isVcc) { names.push(`Pull-up ${partLabel(p)}`); continue; }
        if (isGnd) { names.push(`Pull-down ${partLabel(p)}`); continue; }
        for (const q of behind) {
          names.push(`${partLabel(q!)} über ${partLabel(p)}`);
          if (q!.typ === 'led') level = 'HIGH = an';
        }
        continue;
      }
      if (p.typ === 'verteiler') continue;
      names.push(`${partLabel(p)} (${pinName})`);
      if (p.typ === 'taster' || p.typ === 'schalter') {
        dir = 'in';
        const others = (p.typ === 'taster' ? ['1', '2'] : ['1', '2', '3']).map((q) => c.netOf.get(p.id + ':' + q)!).filter((x) => x !== net);
        if (others.includes(c.fixedNet.gnd ?? -1)) level = p.typ === 'taster' ? 'gedrückt = LOW' : 'Stellung zur GND-Seite = LOW';
        else if (others.includes(c.fixedNet.v33 ?? -1)) level = p.typ === 'taster' ? 'gedrückt = HIGH' : 'Stellung zur 3,3-V-Seite = HIGH';
        if (p.eig.prellt) level += (level ? ', ' : '') + 'prellt etwa 5 ms';
      }
      if (p.typ === 'poti' && pinName === 'S') { dir = 'in'; level = '0 … 3,3 V (analogRead)'; }
      if (p.typ === 'led' && pinName === 'A') level = 'HIGH = an';
      if (p.typ === 'led' && pinName === 'K') level = 'LOW = an';
    }
    return { pin, arduino: pinLabel(pin), dir, meaning: names.join(', ') || 'nichts angeschlossen', level: level || '–' };
  });
  const timing = [
    { object: 'Schaltung', text: 'ELAM rechnet die Schaltung vereinfacht: Drähte verbinden ohne Widerstand, LEDs leiten ab ihrer Flussspannung (rot etwa 1,9 V), ein Port-Pin hat etwa 40 Ω Innenwiderstand, Pull-up/-down im Controller etwa 40 kΩ.' },
    { object: 'Bedienung', text: 'Taster gedrückt halten, Schalter anklicken, Poti mit dem Mausrad drehen oder nach oben/unten ziehen. Im Lauf zeigen die Leitungen ihren Pegel.' },
  ];
  const kinds = [...new Set(cfg.bauteile.map((p) => PART_NAMES[p.typ]))];
  return { io, timing, notes: kinds.length ? [`Bauteile: ${kinds.join(', ')}.`] : [] };
}

export function loadAufbauText(key: string, file: string, text: string): AufbauEntry {
  const { config, errors } = parseAufbau(text);
  if (!config || errors.length) {
    return { key, file, title: config?.titel ?? file, aufgabe: config?.aufgabe ?? '', config: null, errors, checks: [], render: null, info: { io: [], timing: [] } };
  }
  const checks = checkAufbau(buildCircuit(config));
  return { key, file, title: config.titel, aufgabe: config.aufgabe, config, errors: [], checks, render: renderAufbau(config), info: aufbauInfo(config) };
}
