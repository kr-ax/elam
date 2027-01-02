/**
 * „Eigener Aufbau“ (seit 0.17.0): aus einer Aufbau-Datei das Paket für das Webview (Zeichnung, Prüfungen,
 * Beschreibung der Ein-/Ausgänge) und die Konfiguration für den Simulator. Ohne VS-Code-Abhängigkeit (testbar).
 */
import { T, getLang } from './i18n.ts';
import { partContacts, buildCircuit, checkAufbau, parseAufbau, pinLabel, partNode, NO_TITLE, PART_NAMES, PART_PINS, type AufbauConfig, type AufbauPart, type PartType, type Problem } from './scenes/aufbau-model.ts';
import { LOGIK_TYPES } from './scenes/logik.ts';
import { renderAufbau, partLabel, library, type AufbauRender, type LibEntry } from './aufbau-art.ts';
export { library, type LibEntry };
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

/** Pegel/Bedeutung eines Bauteil-Anschlusses, wenn ein Port-Pin direkt daran hängt */
const PIN_ROLE: Partial<Record<PartType, Record<string, ['in' | 'out', string]>>> = {
  led: { A: ['out', 'HIGH = an'], K: ['out', 'LOW = an'] },
  'rgb-led': { R: ['out', 'HIGH = rot an'], G: ['out', 'HIGH = grün an'], B: ['out', 'HIGH = blau an'] },
  poti: { S: ['in', '0 … 3,3 V (analogRead)'] },
  tmp36: { U: ['in', 'U = 0,5 V + 10 mV/°C (analogRead)'] },
  summer: { '+': ['out', 'tone() oder PWM = Ton'] },
  servo: { PWM: ['out', 'Puls 0,544 … 2,4 ms alle 20 ms = 0 … 180° (wie Servo.write)'] },
  relais: { S: ['out', 'HIGH = Relais an'] },
  hc595: { DS: ['out', 'Daten (SER)'], SHCP: ['out', 'Schiebetakt, steigende Flanke'], STCP: ['out', 'Übernahme, steigende Flanke'], OE: ['out', 'LOW = Ausgänge an'], MR: ['out', 'LOW = löschen'] },
  hc165: { PL: ['out', 'LOW = Eingänge laden'], CP: ['out', 'Schiebetakt, steigende Flanke'], CE: ['out', 'LOW = Takt frei'], DS: ['out', 'Daten zum Verketten'], Q7: ['in', 'Daten, D7 zuerst'], '/Q7': ['in', 'Daten invertiert, D7 zuerst'] },
  mcp3008: { CS: ['out', 'LOW = ausgewählt'], CLK: ['out', 'Takt|Leitung'], DIN: ['out', 'Kanalwahl'], DOUT: ['in', 'Messwert, 10 Bit'] },
  hct125: Object.fromEntries([1, 2, 3, 4].flatMap((k) => [[k + 'A', ['out', 'wird auf 5 V gewandelt']], [k + 'OE', ['out', 'LOW = Ausgang an']], [k + 'Y', ['in', '5-V-Ausgang']]])),
  rfid: { D0: ['in', 'Daten an die UART, 9600 Baud'], D1: ['in', 'Daten invertiert'], TIR: ['in', 'Karte vor dem Leser = HIGH'], RES: ['out', 'an VCC anschließen'], FORM: ['out', 'an GND anschließen'] },
  wlan: { '6': ['out', 'Befehle an das Modul, 115200 Baud'], '7': ['in', 'Antworten des Moduls, 115200 Baud'] },
  hc74: Object.fromEntries([1, 2].flatMap((k) => [[k + 'D', ['out', 'Daten']], [k + 'CP', ['out', 'Takt, steigende Flanke übernimmt D']], [`/${k}RD`, ['out', 'LOW = Q auf LOW']], [`/${k}SD`, ['out', 'LOW = Q auf HIGH']], [k + 'Q', ['in', 'Ausgang des Flipflops']], [`/${k}Q`, ['in', 'Ausgang des Flipflops, invertiert']]])),
  max7219: { DIN: ['out', 'Daten'], CLK: ['out', 'Takt|Leitung'], CS: ['out', 'steigende Flanke = übernehmen'], DOUT: ['in', 'Daten zum Verketten'] },
  tlc555: { OUT: ['in', 'Ausgang des Timers'], TRIG: ['out', 'LOW-Puls = Start'], RESET: ['out', 'LOW = zurücksetzen'] },
  kondensator: { '1': ['in', 'Kondensatorspannung (analogRead)'], '2': ['in', 'Kondensatorspannung (analogRead)'] },
  spule: { '1': ['in', 'Spannung an der Spule (analogRead)'], '2': ['in', 'Spannung an der Spule (analogRead)'] },
  gabel: { DO: ['in', 'unterbrochen = HIGH, frei = LOW'] },
  pir: { OUT: ['in', 'Bewegung = HIGH'] },
  drehgeber: { CLK: ['in', 'Spur A, fällt beim Rechtsdrehen zuerst'], DT: ['in', 'Spur B'], SW: ['in', 'gedrückt = LOW'] },
  ultraschall: { Trig: ['out', 'HIGH-Puls ab 10 µs = Messung starten'], Echo: ['in', 'Pulsdauer etwa 58 µs je cm (pulseIn)'] },
  bc547: { B: ['out', 'HIGH = Transistor leitet'], C: ['in', 'Transistor leitet = LOW'] },
  drv8833: { IN1: ['out', 'Brücke 1: IN1 HIGH, IN2 LOW = rechts'], IN2: ['out', 'Brücke 1: IN1 LOW, IN2 HIGH = links'], IN3: ['out', 'Brücke 2: IN3 HIGH, IN4 LOW = rechts'], IN4: ['out', 'Brücke 2: IN3 LOW, IN4 HIGH = links'], EEP: ['out', 'LOW = Schlafmodus'], ULT: ['in', 'LOW = Störung (INPUT_PULLUP)'] },
  schrittmotor: { IN1: ['out', 'HIGH = Spule A an'], IN2: ['out', 'HIGH = Spule B an'], IN3: ['out', 'HIGH = Spule C an'], IN4: ['out', 'HIGH = Spule D an'] },
  pcf8574: { SDA: ['out', 'I2C-Daten'], SCL: ['out', 'I2C-Takt'] },
  lm75: { SDA: ['out', 'I2C-Daten'], SCL: ['out', 'I2C-Takt'], OS: ['in', 'Alarm = LOW'] },
  bh1750: { SDA: ['out', 'I2C-Daten'], SCL: ['out', 'I2C-Takt'], ADDR: ['out', 'LOW = Adresse 0x23, HIGH = 0x5C'] },
  ds3231: { SDA: ['out', 'I2C-Daten'], SCL: ['out', 'I2C-Takt'], SQW: ['in', 'Alarm = LOW oder Rechteck'] },
  at24c02: { SDA: ['out', 'I2C-Daten'], SCL: ['out', 'I2C-Takt'], WP: ['out', 'HIGH = Schreibschutz'] },
  lcd1602: { SDA: ['out', 'I2C-Daten'], SCL: ['out', 'I2C-Takt'] },
};

/** Beschreibung der Ein-/Ausgänge: je benutztem Port-Pin die Bauteile im selben Netz (und hinter Widerständen) */
export function aufbauInfo(cfg: AufbauConfig): ScenarioInfo {
  const c = buildCircuit(cfg);
  const partOf = (node: string) => cfg.bauteile.find((p) => p.id === node.split(':')[0]);
  const nodesIn = (net: number): string[] => [...c.netOf].filter(([, x]) => x === net).map(([n]) => n);
  const pinsOf = (p: AufbauPart): string[] => PART_PINS[p.typ].map((q) => partNode(p.id, p.typ, q));
  const io: InfoIo[] = [];
  for (const pin of c.mcuPins) {
    const net = c.netOf.get('MCU:' + pin)!;
    const direct = nodesIn(net).filter((n) => n.includes(':') && !n.startsWith('MCU:'));
    if (pin === 'PC13' && !direct.length) {
      io.push({ pin, arduino: 'B1', dir: 'in', meaning: T('Taster B1 USER auf der Platine'), level: T('gedrückt = LOW (INPUT_PULLUP)') });
      continue;
    }
    if (!direct.length) continue;
    const names: string[] = [];
    let dir: 'in' | 'out' = 'out';
    let level = '';
    for (const n of direct) {
      const p = partOf(n);
      if (!p || p.typ === 'verteiler' || p.typ === 'steckbrett') continue;
      const pinName = n.split(':')[1];
      if (p.typ === 'ntc') {
        const o = c.netOf.get(p.id + ':' + (pinName === '1' ? '2' : '1')), up = o === c.fixedNet.v33 || o === c.fixedNet.v5;
        dir = 'in'; names.push(up ? T('NTC {0} nach 3,3 V', p.id) : o === c.fixedNet.gnd ? T('NTC {0} nach GND', p.id) : partLabel(p));
        level = up ? T('wärmer = höhere Spannung (analogRead)') : o === c.fixedNet.gnd ? T('wärmer = niedrigere Spannung (analogRead)') : T('Spannungsteiler (analogRead)');
        continue;
      }
      if (p.typ === 'widerstand' || p.typ === 'ldr') {
        const other = c.netOf.get(p.id + ':' + (pinName === '1' ? '2' : '1'))!;
        if (other === c.fixedNet.v33 || other === c.fixedNet.v5) { names.push(p.typ === 'ldr' ? T('LDR {0} nach 3,3 V', p.id) : 'Pull-up ' + partLabel(p)); if (p.typ === 'ldr') { dir = 'in'; level = T('heller = höhere Spannung (analogRead)'); } continue; }
        if (other === c.fixedNet.gnd) { names.push(p.typ === 'ldr' ? T('LDR {0} nach GND', p.id) : 'Pull-down ' + partLabel(p)); if (p.typ === 'ldr') { dir = 'in'; level = T('heller = niedrigere Spannung (analogRead)'); } continue; }
        const behind = nodesIn(other).map((m) => partOf(m)).filter((q) => q && q.id !== p.id && q.typ !== 'verteiler' && q.typ !== 'steckbrett');
        for (const q of new Set(behind)) {
          names.push(T('{0} über {1}', partLabel(q!), partLabel(p)));
          if (q!.typ === 'led' || q!.typ === 'ledbalken' || q!.typ === 'siebenseg' || q!.typ === 'rgb-led') level = T('HIGH = an');
          if (q!.typ === 'bc547') level = T('HIGH = Transistor leitet');
          if (q!.typ === 'ldr' || q!.typ === 'ntc' || q!.typ === 'widerstand') { dir = 'in'; level = T('Spannungsteiler (analogRead)'); }
        }
        continue;
      }
      names.push(`${partLabel(p)} (${pinName === 'COM2' ? 'COM' : pinName})`);
      if (p.typ === 'taster' || p.typ === 'schalter' || p.typ === 'reed') {
        dir = 'in';
        const others = pinsOf(p).map((q) => c.netOf.get(q)!).filter((x) => x !== net);
        const what = p.typ === 'taster' ? T('gedrückt') : T('Magnet nah');
        if (others.includes(c.fixedNet.gnd ?? -1)) level = p.typ === 'schalter' ? T('Stellung zur GND-Seite = LOW') : `${what} = LOW`;
        else if (others.includes(c.fixedNet.v33 ?? -1)) level = p.typ === 'schalter' ? T('Stellung zur 3,3-V-Seite = HIGH') : `${what} = HIGH`;
        if (p.eig.prellt) level += (level ? ', ' : '') + T('prellt etwa 5 ms');
        continue;
      }
      if (p.typ === 'dip8' || p.typ === 'endschalter') {
        dir = 'in';
        for (const k of partContacts(p)) {
          if (k.a !== pinName && k.b !== pinName) continue;
          const o = c.netOf.get(p.id + ':' + (k.a === pinName ? k.b : k.a)), w = p.typ === 'dip8' ? 'ON' : k.inv ? T('nicht betätigt') : T('betätigt');
          if (o === c.fixedNet.gnd) level = w + ' = LOW'; else if (o === c.fixedNet.v33) level = w + ' = HIGH';
        }
        continue;
      }
      if (p.typ === 'siebenseg') { level = String(p.eig.gemeinsam ?? '').toLowerCase().startsWith('a') ? T('LOW = Segment an (gem. Anode)') : T('HIGH = Segment an (gem. Kathode)'); continue; }
      if (p.typ === 'ledbalken') { level = pinName.startsWith('A') ? T('HIGH = an') : T('LOW = an'); continue; }
      if (p.typ === 'pcf8574' && /^P\d$/.test(pinName)) { level = T('Portexpander-Ausgang'); continue; }
      if (p.typ === 'hc595' && /^Q/.test(pinName)) { dir = 'in'; level = T('Ausgang des Schieberegisters'); continue; }
      if (p.typ === 'tastatur') { level = pinName[0] === 'R' ? T('Zeile {0}', pinName[1]) : T('Spalte {0}', pinName[1]); dir = pinName[0] === 'R' ? 'in' : 'out'; continue; }
      if (LOGIK_TYPES.includes(p.typ) && p.typ !== 'hc74') { dir = pinName.endsWith('Y') ? 'in' : 'out'; level = dir === 'in' ? T('Ausgang des Gatters') : T('Eingang des Gatters'); continue; }
      const role = PIN_ROLE[p.typ]?.[pinName];
      if (role) { dir = role[0]; level = T(role[1]); }
    }
    io.push({ pin, arduino: pinLabel(pin), dir, meaning: names.join(', ') || T('nichts angeschlossen'), level: level || '–' });
  }
  const timing = [
    { object: T('Schaltung'), text: T('Machinula rechnet die Schaltung vereinfacht: Drähte verbinden ohne Widerstand, LEDs leiten ab ihrer Flussspannung (rot etwa 1,9 V), ein Port-Pin hat etwa 40 Ω Innenwiderstand, Pull-up/-down im Controller etwa 40 kΩ.') },
    { object: T('Bedienung'), text: T('Taster und Tastatur gedrückt halten, Schalter, Endschalter, Lichtschranke, Bewegungsmelder, Reedkontakt und RFID-Karten anklicken, Poti, Drehgeber, Ultraschallsensor, LDR, BH1750, TMP36, NTC und LM75 mit dem Zeiger ansteuern und am Regler einstellen. B1 auf der Platine schaltet PC13 gegen GND, B2 setzt zurück. Im Lauf zeigen die Leitungen ihren Pegel und auf Wunsch den Stromfluss.') },
  ];
  const kinds = [...new Set(cfg.bauteile.map((p) => T(PART_NAMES[p.typ])))];
  return { io, timing, notes: kinds.length ? [T('Bauteile: {0}.', kinds.join(', '))] : [] };
}

const title = (c: AufbauConfig): string => (c.titel === NO_TITLE ? T(NO_TITLE) : c.titel);

export function loadAufbauText(key: string, file: string, text: string): AufbauEntry {
  const { config, errors } = parseAufbau(text);
  if (!config || errors.length) {
    return { key, file, title: config ? title(config) : key, aufgabe: config?.aufgabe ?? '', config: null, errors, checks: [], render: null, info: { io: [], timing: [] } };
  }
  const checks = checkAufbau(buildCircuit(config));
  return { key, file, title: title(config), aufgabe: config.aufgabe, config, errors: [], checks, render: renderAufbau(config), info: aufbauInfo(config) };
}

// ------------------------------------------------------------------ Pins in Sketch übernehmen (seit 0.17.1)

export const PIN_BLOCK_START = '// ---------- Pins (von Machinula aus der Aufbau-Datei) ----------';
export const PIN_BLOCK_END = '// ---------- Ende Pins ----------';
/** Markierungen in beiden Sprachen: Ein vorhandener Block wird auch nach dem Umschalten ersetzt */
const PIN_BLOCK_EN = ['// ---------- Pins (by Machinula from the circuit file) ----------', '// ---------- End of pins ----------'];
/** Anfang der Blöcke, die Versionen bis 0.36.1 (ELAM) in Sketche geschrieben haben: weiter erkennen und ersetzen, sonst stünden die Pins doppelt da */
const PIN_BLOCK_ALT = [['// ---------- Pins (von ELAM aus der Aufbau-Datei) ----------', PIN_BLOCK_END], ['// ---------- Pins (by ELAM from the circuit file) ----------', PIN_BLOCK_EN[1]]];

/** Namen, die der Arduino-Kern selbst als Makro vergibt (pins_arduino_analog.h, pins_arduino.h, Varianten): `const uint32_t PIN_A0` ließe sich nicht bauen */
const PIN_VERGEBEN = /^PIN_(A\d*|SPI_(MOSI|MISO|SCK|SS\d?)|(WIRE|I3C)_(SDA|SCL)|SERIAL((LP)?\d*_(RX|TX))?|NOT_USED|UCPD_TCPP)$/;

/** Konstanten-Block für die Pinbelegung im Stil der Arbeitsvorlage (`const uint32_t PIN_LED = PA5; // D13, …`) */
export function pinBlock(cfg: AufbauConfig, file: string): string {
  const info = aufbauInfo(cfg);
  const c = buildCircuit(cfg);
  const used = new Set<string>();
  const nameFor = (pin: string): string => {
    const net = c.netOf.get('MCU:' + pin)!;
    const nodes = [...c.netOf].filter(([n, x]) => x === net && n.includes(':') && !n.startsWith('MCU:')).map(([n]) => n);
    let cand = '';
    for (const n of nodes) {
      const [id, pn] = n.split(':');
      const p = cfg.bauteile.find((q) => q.id === id);
      if (!p || p.typ === 'verteiler' || p.typ === 'steckbrett') continue;
      if (p.typ === 'widerstand') {
        const other = c.netOf.get(id + ':' + (pn === '1' ? '2' : '1'));
        const behind = [...c.netOf].filter(([m, x]) => x === other && m.includes(':') && !m.startsWith(id + ':') && !m.startsWith('MCU:')).map(([m]) => cfg.bauteile.find((q) => q.id === m.split(':')[0])).find((q) => q && q.typ !== 'verteiler' && q.typ !== 'steckbrett' && q.typ !== 'widerstand');
        if (behind) { cand = behind.id; break; }
        continue;
      }
      const multi = LOGIK_TYPES.includes(p.typ) || ['tastatur', 'rfid', 'wlan', 'drv8833', 'schrittmotor', 'dip8', 'drehgeber', 'ultraschall', 'tlc555', 'hc595', 'hc165', 'mcp3008', 'hct125', 'max7219', 'pcf8574', 'lcd1602', 'lm75', 'bh1750', 'ds3231', 'at24c02', 'rgb-led', 'siebenseg', 'ledbalken', 'servo', 'tmp36', 'poti', 'relais'].includes(p.typ);
      cand = p.typ === 'wlan' && (pn === '6' || pn === '7') ? `${id}_${pn === '7' ? 'RX' : 'TX'}` : multi ? `${id}_${pn.replace('/', 'N').replace('+', 'PLUS').replace('-', 'MINUS').replace('COM2', 'COM')}` : id;
      break;
    }
    let name = ('PIN_' + (cand || (pin === 'PC13' ? 'B1' : pin))).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    let k = 2;
    while (used.has(name) || PIN_VERGEBEN.test(name)) name = `${name.replace(/_\d+$/, '')}_${k++}`;
    used.add(name);
    return name;
  };
  const rows = info.io.filter((r) => r.pin !== 'PC13' || r.arduino !== 'B1' || r.meaning.indexOf('B1') >= 0);
  const lines = rows.map((r) => {
    const name = nameFor(r.pin);
    const comment = `${r.arduino}, ${/I2C/.test(r.level ?? '') ? 'I2C' : r.dir === 'in' ? T('Eingang') : T('Ausgang')}: ${r.meaning}${r.level && r.level !== '–' ? ' – ' + r.level : ''}`;
    return { code: `const uint32_t ${name} = ${r.pin};`, comment };
  });
  const width = Math.max(30, ...lines.map((l) => l.code.length + 2));
  const mark = getLang() === 'en' ? PIN_BLOCK_EN : [PIN_BLOCK_START, PIN_BLOCK_END];
  return [
    mark[0],
    T('// Aufbau: {0}, „{1}“ – bei Änderungen im Aufbau neu übernehmen', file, cfg.titel),
    ...lines.map((l) => l.code.padEnd(width) + '// ' + l.comment),
    mark[1],
  ].join('\n');
}

/** Block in den Sketch einsetzen: vorhandenen ersetzen, sonst nach der letzten #include-Zeile einfügen */
export function applyPinBlock(source: string, block: string): string {
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const b = block.split('\n').join(nl);
  for (const [start, end] of [[PIN_BLOCK_START, PIN_BLOCK_END], PIN_BLOCK_EN, ...PIN_BLOCK_ALT]) {
    const s = source.indexOf(start), e = source.indexOf(end);
    if (s >= 0 && e > s) return source.slice(0, s) + b + source.slice(e + end.length);
  }
  const lines = source.split(/\r?\n/);
  let at = -1;
  lines.forEach((l, i) => { if (/^\s*#include\b/.test(l)) at = i; });
  lines.splice(at + 1, 0, '', ...b.split(nl));
  return lines.join(nl);
}

/** Neue, leere Aufbau-Datei (Verteiler mit GND und 3V3) */
export function newAufbauText(titel: string): string {
  const v = getLang() === 'en' ? 'PR1' : 'V1';   // wie AE_PREFIX in aufbauview.ts
  return asciiOnly(JSON.stringify({
    machinula: MACHINULA_FORMAT, titel, aufgabe: '',
    // Seit 0.18.0 auf dem Raster (18): Verteiler-Löcher, Stifte und Knickpunkte, damit beide Leitungen rechtwinklig laufen
    bauteile: [{ id: v, typ: 'verteiler', x: 44, y: 688, eig: { laenge: 990 } }],
    draehte: [['Platine:CN10-20', v + ':-', 'schwarz', [[612, 432]]], ['Platine:CN7-16', v + ':+', 'rot', [[90, 396]]]],
    texte: [],
  }, null, 2)) + '\n';
}

/** Format der .machinula-Datei (seit 0.18.2: 2 = nur ASCII; Version 1 mit "drähte", "grün" … wird weiter gelesen).
 *  Bis 0.36.1 (ELAM) hießen Endung und Schlüssel .elam und "elam"; der Inhalt ist gleich. */
export const MACHINULA_FORMAT = 2;

/** Aufbau-Datei, auch aus Versionen bis 0.36.1 */
export const isAufbauFile = (name: string): boolean => /\.(machinula|elam)$/i.test(name);

/** Ersten Schlüssel passend zur Endung schreiben: In .elam-Dateien bleibt "elam", damit auch ältere Versionen zu ihnen passen */
export function textForFile(text: string, file: string): string {
  return text.replace(/^(\s*\{\s*)"(?:machinula|elam)"(?=\s*:)/, `$1"${/\.elam$/i.test(file) ? 'elam' : 'machinula'}"`);
}

/** Alle Zeichen außerhalb ASCII als \uXXXX (gültiges JSON; beim Lesen erscheinen wieder Umlaute) */
export function asciiOnly(json: string): string {
  return json.replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

/** Feste Werte (Farben) ohne Umlaute: grün → gruen, weiß → weiss, türkis → tuerkis */
export function asciiWord(v: unknown): unknown {
  return typeof v === 'string' ? v.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss') : v;
}

/** Konfiguration (vom Editor) als Dateitext, gut lesbar: je Bauteil/Draht eine Zeile */
export function aufbauFileText(raw: { titel?: unknown; aufgabe?: unknown; bauteile?: unknown[]; draehte?: unknown[]; 'drähte'?: unknown[]; texte?: unknown[] }): string {
  // Seit 0.18.2 nur ASCII (Format 2): Schlüssel "draehte", Farben ohne Umlaute, freie Texte als \uXXXX
  const part = (p: unknown): unknown => {
    if (!p || typeof p !== 'object') return p;
    const o = { ...(p as Record<string, unknown>) };
    if (o.eig && typeof o.eig === 'object') { const e = { ...(o.eig as Record<string, unknown>) }; if ('farbe' in e) e.farbe = asciiWord(e.farbe); o.eig = e; }
    return o;
  };
  const wire = (w: unknown): unknown => Array.isArray(w) && w.length > 2 ? w.map((x, i) => i === 2 ? asciiWord(x) : x) : w;
  const J = (v: unknown): string => asciiOnly(JSON.stringify(v));
  const parts = (raw.bauteile ?? []).map((p) => '    ' + J(part(p)));
  const wires = (raw.draehte ?? raw['drähte'] ?? []).map((w) => '    ' + J(wire(w)));
  const texts = (raw.texte ?? []).map((t) => '    ' + J(t));
  return [
    '{',
    `  "machinula": ${MACHINULA_FORMAT},`,
    `  "titel": ${J(String(raw.titel ?? ''))},`,
    `  "aufgabe": ${J(String(raw.aufgabe ?? ''))},`,
    '  "bauteile": [', parts.join(',\n'), '  ],',
    '  "draehte": [', wires.join(',\n'), '  ],',
    '  "texte": [', texts.join(',\n'), '  ]',
    '}', '',
  ].filter((l, i, a) => !(l === '' && i < a.length - 1)).join('\n');
}

/** Dateiname aus dem Namen: Kleinbuchstaben, Umlaute ausgeschrieben, sonst nur a–z, 0–9 und Bindestrich */
export function aufbauFileBase(title: string): string {
  const s = title.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const w = getLang() === 'en' ? 'circuit' : 'aufbau';
  return s ? (s.includes('aufbau') || s.includes(w) ? s : `${w}-${s}`) : w;
}

// ------------------------------------------------------------------ Liste für die Ansicht (VS Code und Web-Version)
/** Versuchsaufbau ohne Datei im Projekt; in der Web-Version sind es alle */
export interface MemAufbau { key: string; text: string; dirty: boolean; lastFile?: string }

/** Nachricht an die Oberfläche: Bibliothek und alle Versuchsaufbauten */
export function aufbauListe(aufbau: AufbauEntry[], mem: MemAufbau[]): { lib: unknown; list: unknown[] } {
  return {
    lib: library(),
    list: aufbau.map((a) => {
      const m = mem.find((x) => x.key === a.key);
      return { key: a.key, title: a.title, aufgabe: a.aufgabe, errors: a.errors, checks: a.checks, render: a.render, info: a.info, config: a.config, mem: !!m, dirty: !!m?.dirty, saved: m?.lastFile ? m.lastFile.replace(/^.*[\\/]/, '') : '' };
    }),
  };
}

/** freier Schlüssel für einen Versuchsaufbau im Speicher */
export function memAufbauKey(title: string, used: { key: string }[]): string {
  const base = aufbauFileBase(title);
  for (let n = 1; ; n++) { const k = `(nicht gespeichert)/${base}${n > 1 ? '-' + n : ''}.machinula`; if (!used.some((a) => a.key === k)) return k; }
}
