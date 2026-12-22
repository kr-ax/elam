/**
 * Zeichnungen der Aktoren und Halbleiter (seit 0.22.0): Transistor BC547, Diode 1N4148, Kleinmotor, Motortreiber DRV8833,
 * Schrittmotor 28BYJ-48 mit Treiberplatine ULN2003. Maßstab wie in aufbau-parts.ts: 12 Einheiten × 1,5 = 18 px = 1 Raster.
 * Bewegliche Teile: `ae-relon` (leitet), `ae-ptr` (Flügel bzw. Abtriebswelle), `ae-blur` (Flügel bei schneller Drehung),
 * `ae-dir` (Richtungspfeil, data-k = Brücke; links herum gespiegelt), `ae-seg` (LED A–D, data-k = 1 … 4), `ae-val` (Drehzahl, Winkel).
 */
import type { Art } from './aufbau-parts.ts';

const f = (x: number): string => (Math.round(x * 100) / 100).toString();
const leadv = (x: number, y1: number, y2: number, w = 2.2): string => `<rect x="${f(x - w / 2)}" y="${f(y1)}" width="${w}" height="${f(y2 - y1)}" fill="url(#ae-lead)" rx="${w / 2}"/>`;
const lab = (x: number, y: number, t: string, size = 5, fill = '#9aa7bd'): string => `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${fill}" text-anchor="middle">${t}</text>`;
const hole = (x: number, y: number, r = 3): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0f1522" stroke="#c9b26a" stroke-width=".8"/>`;
const AMBER = '#fbbf24';

/** NPN-Transistor BC547 (TO-92): flache Seite vorn, Beine C, B, E */
export function transistor(): Art {
  const body = 'M4,34 V12 Q4,4 12,4 H28 Q36,4 36,12 V34 Z';
  let s = [8, 20, 32].map((x) => leadv(x, 34, 62)).join('');
  s += `<path d="${body}" fill="#1c1d20"/><path d="${body}" fill="url(#ae-shadev)" opacity=".35"/>`;
  s += '<text x="20" y="13.5" font-size="6" fill="#c8ccd1" text-anchor="middle" font-weight="700">BC</text><text x="20" y="20.5" font-size="6" fill="#c8ccd1" text-anchor="middle" font-weight="700">547B</text>';
  s += `<path class="ae-relon" d="M8,31 V26 H32 V31 M29.6,28.4 L32,31.4 L34.4,28.4" fill="none" stroke="${AMBER}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>`;
  s += lab(8, 70, 'C', 6) + lab(20, 70, 'B', 6) + lab(32, 70, 'E', 6);
  return { svg: s, w: 40, h: 62, pins: { C: [8, 62], B: [20, 62], E: [32, 62] }, scale: 1.5, ext: [0, 4, 40, 71] };
}

/** Diode 1N4148 (Glasgehäuse DO-35): schwarzer Ring = Kathode */
export function diode(): Art {
  const y = 12;
  let s = `<rect x="0" y="${y - 1.1}" width="48" height="2.2" rx="1.1" fill="url(#ae-leadh)"/>`;
  s += '<rect x="15" y="7" width="18" height="10" rx="3.4" fill="#d9692b"/><rect x="21" y="9.4" width="6" height="5.2" rx="1" fill="#5b2a12" opacity=".55"/><rect x="28" y="7" width="3.2" height="10" fill="#17181b"/>';
  s += '<rect x="15" y="7" width="18" height="10" rx="3.4" fill="url(#ae-shade)"/><rect x="17" y="8.4" width="10" height="1.4" rx=".7" fill="#fff" opacity=".55"/>';
  s += `<path class="ae-relon" d="M16,2.6 H31 M28.4,0 L31.4,2.6 L28.4,5.2" fill="none" stroke="${AMBER}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0"/>`;
  s += lab(5, 22, 'A', 5.4) + lab(43, 22, 'K', 5.4);
  return { svg: s, w: 48, h: 24, pins: { A: [0, y], K: [48, y] }, scale: 1.5 };   // 72 px = 4 Raster
}

/** Kleinmotor (Bauform 130) von vorn mit Flügel; + an Anschluss 1 und − an 2 = rechts herum */
export function dcmotor(): Art {
  const cx = 36, cy = 34;
  let s = leadv(30, 56, 82) + leadv(42, 56, 82);
  s += '<rect x="24" y="54" width="24" height="9" rx="2" fill="#e9eaec" stroke="#b9bcc1" stroke-width=".7"/>';
  s += `<path d="M20,14 A26,26 0 0 1 52,14 V54 A26,26 0 0 1 20,54 Z" fill="url(#ae-metal)" stroke="#7d848c" stroke-width=".8"/><path d="M20,14 A26,26 0 0 1 52,14 V54 A26,26 0 0 1 20,54 Z" fill="url(#ae-shadev)" opacity=".45"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="8" fill="#c3c8ce" stroke="#7d848c" stroke-width=".7"/>`;
  s += `<circle class="ae-blur" cx="${cx}" cy="${cy}" r="25" fill="#5ea2f7" opacity="0"/>`;
  s += `<g class="ae-ptr" data-cx="${cx}" data-cy="${cy}" data-a0="0" data-a1="360"><g class="ae-blade">`;
  for (const a of [0, 120, 240]) s += `<path transform="rotate(${a} ${cx} ${cy})" d="M${cx - 2},${cy - 3} C${cx - 9},${cy - 12} ${cx - 8},${cy - 23} ${cx + 1},${cy - 25} C${cx + 7},${cy - 21} ${cx + 5},${cy - 10} ${cx + 2.4},${cy - 3} Z" fill="${a ? '#3b82f6' : '#f59e0b'}" stroke="#0f1522" stroke-opacity=".35" stroke-width=".7"/>`;
  s += `</g><circle cx="${cx}" cy="${cy}" r="4.6" fill="#1f56b0"/><circle cx="${cx}" cy="${cy}" r="1.7" fill="#e3e6e9"/></g>`;
  // Richtungspfeil als Bogen außen; links herum: an der Mittelachse gespiegelt
  s += `<g class="ae-dir" data-k="1" data-cx="${cx}" opacity="0"><path d="M10.5,18 A30,30 0 0 1 61.5,18 M61.8,10.6 L61.8,18.6 L54,17.2" fill="none" stroke="${AMBER}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  s += `<text class="ae-val" x="${cx}" y="-4" font-size="8" fill="#cbd5e1" text-anchor="middle"></text>`;
  s += lab(24, 79, '1', 6) + lab(48, 79, '2', 6);
  return { svg: s, w: 72, h: 82, pins: { '1': [30, 82], '2': [42, 82] }, scale: 1.5, ext: [4, -11, 68, 82] };
}

/** Motortreiber-Modul DRV8833 (zwei H-Brücken): unten Eingänge und Versorgung, oben Ausgänge */
export function drv8833(): Art {
  const bot = ['IN1', 'IN2', 'VCC', 'GND', 'IN3', 'IN4'], top = ['EEP', 'OUT1', 'OUT2', 'OUT3', 'OUT4', 'ULT'];
  const pins: Record<string, [number, number]> = {};
  let s = '';
  for (let i = 0; i < 6; i++) {
    const x = 6 + i * 12;
    s += leadv(x, -8, 6) + leadv(x, 58, 76);
    pins[top[i]] = [x, -8]; pins[bot[i]] = [x, 76];
  }
  s += '<rect x="-3" y="0" width="78" height="66" rx="2.5" fill="#7a1f2b"/><rect x="-3" y="0" width="78" height="66" rx="2.5" fill="url(#ae-shade)" opacity=".4"/>';
  s += '<rect x="0" y="1" width="72" height="7" rx="1" fill="#16181c"/><rect x="0" y="58" width="72" height="7" rx="1" fill="#16181c"/>';
  top.forEach((n, i) => { s += lab(6 + i * 12, 14, n, n.length > 3 ? 4 : 4.6, '#f1f5f9'); });
  bot.forEach((n, i) => { s += lab(6 + i * 12, 55.4, n, 4.6, '#f1f5f9'); });
  for (let i = 0; i < 8; i++) s += `<rect x="${f(22.4 + i * 3.6)}" y="24.6" width="1.8" height="19" fill="#c3c8ce"/>`;
  s += '<rect x="20" y="27" width="32" height="14" rx="1" fill="#1f2226"/><circle cx="23.4" cy="38" r="1.1" fill="#4b5058"/>' + lab(36, 36, 'DRV8833', 5.4, '#c8ccd1');
  for (const [x, t] of [[9, '472'], [63, '100']] as const) s += `<rect x="${x - 5}" y="30" width="10" height="6" rx=".6" fill="#26292e"/><rect x="${x - 5}" y="30" width="2" height="6" fill="#d5d9dd"/><rect x="${x + 3}" y="30" width="2" height="6" fill="#d5d9dd"/>` + lab(x, 34.4, t, 3.4, '#e5e7eb');
  for (const [k, x] of [[1, 24], [2, 48]] as const) s += `<g class="ae-dir" data-k="${k}" data-cx="${x}" opacity="0"><path d="M${x - 6},19.4 H${x + 6} M${x + 3.4},16.8 L${x + 6.4},19.4 L${x + 3.4},22" fill="none" stroke="${AMBER}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return { svg: s, w: 72, h: 68, pins, scale: 1.5, ext: [-3, -8, 75, 76] };
}

/** Farben der Motorleitungen am Stecker: rot = Mitte (+5 V), dann Spule D … A */
const COIL = ['#e23b3b', '#f08a24', '#f4d03f', '#f29ac0', '#3b82f6'];
/** Schrittmotor 28BYJ-48 mit Treiberplatine ULN2003: Zeiger an der Abtriebswelle, LEDs A–D zeigen die Spulen */
export function stepper(): Art {
  const names = ['IN1', 'IN2', 'IN3', 'IN4', '-', '+'], pins: Record<string, [number, number]> = {};
  const cx = 134, cy = 34;
  let s = '';
  COIL.forEach((c, i) => { const y = 24 + i * 3.4; s += `<path d="M70,${f(y)} C82,${f(y)} 84,${f(29 + i * 2.2)} 100,${f(29 + i * 2.2)}" fill="none" stroke="${c}" stroke-width="1.9"/>`; });
  s += '<rect x="0" y="0" width="76" height="72" rx="2.5" fill="#1b6b3a"/><rect x="0" y="0" width="76" height="72" rx="2.5" fill="url(#ae-shade)" opacity=".35"/>' + hole(5, 5) + hole(71, 5);
  ['A', 'B', 'C', 'D'].forEach((t, i) => {
    const x = 17 + i * 11;
    s += `<rect x="${x - 3}" y="5" width="6" height="7" rx="1" fill="#4a1010"/><rect class="ae-seg" data-k="${i + 1}" x="${x - 3}" y="5" width="6" height="7" rx="1" fill="#ff3030" opacity=".12"/>` + lab(x, 18.4, t, 5, '#f1f5f9');
  });
  for (let i = 0; i < 8; i++) s += `<rect x="${f(11 + i * 5)}" y="23" width="2.4" height="26" fill="#c3c8ce"/>`;
  s += '<rect x="8" y="26" width="43" height="20" rx="1.5" fill="#1f2226"/><path d="M8,32 A4,4 0 0 1 8,40 Z" fill="#0d0e10"/>' + lab(30, 38.4, 'ULN2003A', 6.4, '#c8ccd1');
  s += '<rect x="58" y="20" width="14" height="22" rx="1.5" fill="#f1f2f3" stroke="#b9bcc1" stroke-width=".7"/>';
  COIL.forEach((c, i) => { s += `<rect x="61" y="${f(23 + i * 3.4)}" width="11" height="2" rx=".6" fill="${c}"/>`; });
  s += '<rect x="2" y="64" width="72" height="8" rx="1" fill="#16181c"/>';
  names.forEach((n, i) => { const x = 8 + i * 12; s += leadv(x, 68, 84) + lab(x, 61, n === '-' ? '−' : n, n.length > 1 ? 5 : 7, '#f1f5f9'); pins[n] = [x, 84]; });
  // Motor von vorn: Befestigungslaschen, Gehäuse, außermittige Abtriebswelle mit Zeigerscheibe
  s += '<rect x="98" y="26" width="12" height="16" rx="2" fill="#3a7be0"/><rect x="104" y="28" width="60" height="12" rx="6" fill="#aeb4bb" stroke="#7d848c" stroke-width=".7"/>';
  s += `<circle cx="${cx}" cy="${cy}" r="26" fill="url(#ae-metal)" stroke="#7d848c" stroke-width=".8"/><circle cx="${cx}" cy="${cy}" r="21" fill="#141a26" stroke="#7d848c" stroke-width=".6"/>`;
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, r = i % 3 ? 18.6 : 17; s += `<line x1="${f(cx + r * Math.sin(a))}" y1="${f(cy - r * Math.cos(a))}" x2="${f(cx + 20.4 * Math.sin(a))}" y2="${f(cy - 20.4 * Math.cos(a))}" stroke="#94a3b8" stroke-width="${i % 3 ? 0.8 : 1.4}"/>`; }
  s += `<g class="ae-ptr" data-cx="${cx}" data-cy="${cy}" data-a0="0" data-a1="360"><path d="M${cx},${cy - 16} L${cx + 3.6},${cy + 2} A4.6,4.6 0 1 1 ${cx - 3.6},${cy + 2} Z" fill="#fbfbfb" stroke="#c9cdd2" stroke-width=".6"/><circle cx="${cx}" cy="${cy}" r="3.4" fill="#d9a93a"/><rect x="${cx - 1.9}" y="${cy - 3.2}" width="3.8" height="6.4" fill="#f0c75e"/></g>`;
  s += `<text class="ae-val" x="${cx}" y="72" font-size="8" fill="#cbd5e1" text-anchor="middle"></text>` + lab(cx, 4, '28BYJ-48', 5);
  return { svg: s, w: 164, h: 84, pins, scale: 1.5, ext: [0, -2, 164, 84] };
}
