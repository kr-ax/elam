/**
 * Zeichnungen der Bauteile für „Eigener Aufbau“ (seit 0.17.0, alle Bauteile seit 0.17.2).
 *
 * Maßstab: Auf der Zeichenfläche entspricht das Rastermaß 2,54 mm 18 Bildpunkten (wie die Stiftleisten der
 * Platine). Jede Zeichnung hat eigene Einheiten; `scale` bringt den Abstand benachbarter Anschlüsse auf 18 px
 * (bzw. ein Vielfaches), damit Bauteile in das Steckbrett passen.
 * Bewegliche Teile tragen Klassen, die das Webview ändert: `ae-glow` (Leuchten), `ae-dome` (LED-Kuppel),
 * `ae-cap`/`ae-hl` (Tasterkappe), `ae-ptr` (Zeiger: Poti, Servo-Hebel; Drehpunkt in data-cx/data-cy), `ae-sl`
 * (Schieber), `ae-seg` (Segment/Balken mit data-k), `ae-mag` (Magnet), `ae-wave` (Schallwellen), `ae-relon`
 * (Relais-LED/Lampe), `ae-lcd` (Textzeilen data-row), `ae-val` (Wertanzeige, z. B. Temperatur).
 * Entwurf: Projekt-Docs `claude/steckbrett/p2-bauteile.py`.
 */
import { DEC, T } from './i18n.ts';
import { dipswitch, limitswitch, lightgate, pir, encoder, ultrasonic } from './aufbau-parts-ein.ts';
import { lm75, bh1750, ds3231 } from './aufbau-parts-i2c.ts';
import { keypad44, ntc, rfidReader, wlanModul } from './aufbau-parts-logik.ts';
import { LOGIK_NAME } from './scenes/logik.ts';
import { transistor, diode, dcmotor, drv8833, stepper } from './aufbau-parts-akt.ts';
import { num, usCm, normColor, capFarad, spule, PART_PINS, BB_COLS, type AufbauPart, type PartType } from './scenes/aufbau-model.ts';

export interface Art { svg: string; w: number; h: number; pins: Record<string, [number, number]>; scale: number;
  /** sichtbare Ausdehnung, falls größer als 0 … w × 0 … h (Beschriftung der Beine) – für Name, Wertanzeige, Auswahl */
  ext?: [number, number, number, number] }

const f = (x: number): string => (Math.round(x * 100) / 100).toString();
const leadv = (x: number, y1: number, y2: number, w = 2.2): string => `<rect x="${f(x - w / 2)}" y="${f(Math.min(y1, y2))}" width="${w}" height="${f(Math.abs(y2 - y1))}" fill="url(#ae-lead)" rx="${w / 2}"/>`;
const leadh = (y: number, x1: number, x2: number, w = 2.2): string => `<rect x="${f(Math.min(x1, x2))}" y="${f(y - w / 2)}" width="${f(Math.abs(x2 - x1))}" height="${w}" fill="url(#ae-leadh)" rx="${w / 2}"/>`;
const pinLabel = (x: number, y: number, t: string, size = 6, anchor = 'middle'): string => `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="#9aa7bd" text-anchor="${anchor}">${t}</text>`;

const BAND = ['#1a1a1a', '#7c4a1e', '#c62828', '#ef6c00', '#f9d71c', '#2e7d32', '#1565c0', '#7b1fa2', '#9e9e9e', '#fafafa'];
/** Farbringe (zwei Ziffern, Multiplikator, Toleranz gold) */
export function resistorBands(ohm: number): string[] {
  const r = Math.max(1, Math.round(ohm));
  let exp = Math.max(0, Math.floor(Math.log10(r)) - 1);
  let digits = Math.round(r / 10 ** exp);
  if (digits >= 100) { digits = Math.round(digits / 10); exp++; }
  return [BAND[Math.floor(digits / 10)], BAND[digits % 10], BAND[Math.min(9, exp)], '#c9a227'];
}

function resistor(id: string, ohm: number): Art {
  const y = 12;
  const body = 'M26,4 C29,4 30,5.6 32,5.6 H48 C50,5.6 51,4 54,4 C58.5,4 61,7.5 61,12 C61,16.5 58.5,20 54,20 C51,20 50,18.4 48,18.4 H32 C30,18.4 29,20 26,20 C21.5,20 19,16.5 19,12 C19,7.5 21.5,4 26,4 Z';
  let s = leadh(y, 0, 21) + leadh(y, 59, 80) + `<path d="${body}" fill="url(#ae-resb)" stroke="#8a6a3c" stroke-width=".6"/>`;
  s += `<clipPath id="ae-rc-${id}"><path d="${body}"/></clipPath><g clip-path="url(#ae-rc-${id})">`;
  resistorBands(ohm).forEach((c, i) => { s += `<rect x="${[24.5, 33, 38.5, 51.5][i]}" y="0" width="3.4" height="24" fill="${c}"/>`; });
  s += `<path d="${body}" fill="url(#ae-shade)"/></g>`;
  return { svg: s, w: 80, h: 24, pins: { '1': [0, y], '2': [80, y] }, scale: 0.9 };   // 72 px = 4 Raster
}

export const LED_COL: Record<string, string> = { rot: '#ff3030', gruen: '#2fd162', gelb: '#ffd23f', blau: '#3b82f6', weiss: '#f1f5f9' };
function led(color: string): Art {
  const c = LED_COL[color] ?? LED_COL.rot;
  let s = `<circle class="ae-glow" cx="20" cy="22" r="24" fill="${c}" opacity="0" filter="url(#ae-glowf)"/>`;
  s += leadv(14, 44, 70) + leadv(26, 44, 58);   // Kathode 12 Einheiten (= 1 Raster) kürzer
  s += `<path d="M5,38 H35 V44 H5 Z" fill="${c}"/><path d="M5,38 H35 V44 H5 Z" fill="#000" opacity=".22"/><rect x="33" y="38" width="2" height="6" fill="#000" opacity=".25"/>`;
  s += `<path class="ae-dome" d="M7,39 V18 A13,13 0 0 1 33,18 V39 Z" fill="${c}" opacity=".78"/>`;
  s += `<path d="M13.2,39 V29 h1.6 V39 Z M22,39 V31 h-1 l1.5,-3 h6 l1.5,3 h-1 V39 h-1.6 V32 h-3.8 V39 Z" fill="#000" opacity=".13"/>`;
  s += `<path d="M7,39 V18 A13,13 0 0 1 33,18 V39 Z" fill="url(#ae-shadev)" opacity=".55"/>`;
  s += `<path d="M11.5,34 V18.5 A8.5,8.5 0 0 1 16.5,10.5" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/>`;
  s += `<circle class="ae-glow" cx="20" cy="20" r="7" fill="#fff" opacity="0" data-hl="1"/>`;
  return { svg: s, w: 40, h: 70, pins: { A: [14, 70], K: [26, 58] }, scale: 1.5 };
}

function rgbled(): Art {
  let s = '';
  for (const [k, c] of [['R', '#ff3030'], ['G', '#2fd162'], ['B', '#3b82f6']]) s += `<circle class="ae-glow" data-k="${k}" cx="23" cy="24" r="24" fill="${c}" opacity="0" filter="url(#ae-glowf)"/>`;
  s += [[5, 60], [17, 72], [29, 60], [41, 60]].map(([x, l]) => leadv(x, 48, l)).join('');   // K 1 Raster länger
  s += '<path d="M4,42 H42 V48 H4 Z" fill="#e6e8ea"/><path d="M7,43 V20 A16,16 0 0 1 39,20 V43 Z" fill="#e8ecf2" opacity=".85"/>';
  s += '<path d="M7,43 V20 A16,16 0 0 1 39,20 V43 Z" fill="url(#ae-shadev)" opacity=".5"/>';
  s += '<path d="M12,38 V21 A11,11 0 0 1 18,11" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2.4" stroke-linecap="round"/>';
  s += pinLabel(5, 79, 'R') + pinLabel(17, 79, 'K') + pinLabel(29, 79, 'G') + pinLabel(41, 79, 'B');
  return { svg: s, w: 46, h: 72, pins: { R: [5, 60], K: [17, 72], G: [29, 60], B: [41, 60] }, scale: 1.5 };
}

function button(): Art {
  let s = [10, 42].map((x) => leadv(x, 44, 56)).join('');
  s += '<rect x="2" y="2" width="48" height="46" rx="3" fill="#1d1f23"/><rect x="4" y="4" width="44" height="42" rx="2" fill="url(#ae-metal)"/>';
  for (const [cx, cy] of [[9, 9], [43, 9], [9, 41], [43, 41]]) s += `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#2b2e33"/><circle cx="${cx - 0.6}" cy="${cy - 0.6}" r="1" fill="#777"/>`;
  s += '<circle cx="26" cy="25" r="16.5" fill="#15171a"/><circle class="ae-cap" cx="26" cy="25" r="14" fill="url(#ae-capk)"/><ellipse class="ae-hl" cx="21" cy="19" rx="5" ry="3" fill="#fff" opacity=".18"/>';
  return { svg: s, w: 52, h: 56, pins: { '1': [10, 56], '2': [42, 56] }, scale: 1.125 };   // 36 px = 2 Raster
}

function slideswitch(): Art {
  let s = [16, 32, 48].map((x) => leadv(x, 36, 52)).join('');
  s += '<rect x="2" y="10" width="60" height="28" rx="3" fill="#202227"/><rect x="2" y="10" width="60" height="28" rx="3" fill="url(#ae-shade)"/><rect x="10" y="17" width="44" height="14" rx="2" fill="#0e0f11"/>';
  s += '<g class="ae-sl"><rect x="12" y="4" width="20" height="22" rx="2.5" fill="#e9eaec"/><rect x="12" y="4" width="20" height="22" rx="2.5" fill="url(#ae-shadev)" opacity=".5"/>';
  for (let i = 0; i < 4; i++) s += `<line x1="16" y1="${8 + i * 4.5}" x2="28" y2="${8 + i * 4.5}" stroke="#b9bcc1" stroke-width="1.2"/>`;
  s += '</g>' + pinLabel(16, 60, '1', 6) + pinLabel(32, 60, '2', 6) + pinLabel(48, 60, '3', 6);
  return { svg: s, w: 64, h: 52, pins: { '1': [16, 52], '2': [32, 52], '3': [48, 52] }, scale: 1.125 };
}

function pot(): Art {
  let s = [14, 32, 50].map((x) => leadv(x, 54, 70)).join('');
  s += '<rect x="2" y="8" width="60" height="50" rx="4" fill="url(#ae-pcbb)"/><rect x="2" y="8" width="60" height="50" rx="4" fill="url(#ae-shade)"/><circle cx="32" cy="33" r="22" fill="#1d1f23"/>';
  for (let i = 0; i < 24; i++) {
    const a = (i * 15 * Math.PI) / 180;
    s += `<line x1="${f(32 + 19 * Math.cos(a))}" y1="${f(33 + 19 * Math.sin(a))}" x2="${f(32 + 22 * Math.cos(a))}" y2="${f(33 + 22 * Math.sin(a))}" stroke="#3c4047" stroke-width="1.6"/>`;
  }
  s += '<circle cx="32" cy="33" r="17" fill="url(#ae-knob)"/><g class="ae-ptr" data-cx="32" data-cy="33" data-a0="-135" data-a1="135"><line x1="32" y1="33" x2="32" y2="19" stroke="#2b2e33" stroke-width="3.2" stroke-linecap="round"/></g>';
  s += pinLabel(10, 68, '1', 6) + pinLabel(36, 68, 'S', 6) + pinLabel(54, 68, '2', 6);
  return { svg: s, w: 64, h: 70, pins: { '1': [14, 70], S: [32, 70], '2': [50, 70] }, scale: 1 };
}

function rail(len: number): Art {
  const L = Math.min(6000, Math.max(120, len));
  let s = `<rect x="0" y="0" width="${L}" height="48" rx="5" fill="#eceae2" stroke="#c9c4b4"/>`;
  s += `<line x1="22" y1="6" x2="${L - 10}" y2="6" stroke="#2563eb" stroke-width="1.4"/><line x1="22" y1="42" x2="${L - 10}" y2="42" stroke="#dc2626" stroke-width="1.4"/>`;
  for (let x = 28; x < L - 10; x += 18) s += `<rect x="${x - 1.8}" y="12.2" width="3.6" height="3.6" fill="#5b5b5b"/><rect x="${x - 1.8}" y="30.2" width="3.6" height="3.6" fill="#5b5b5b"/>`;
  s += '<text x="6" y="18" font-size="11" fill="#2563eb" font-weight="700">−</text><text x="6" y="36" font-size="11" fill="#dc2626" font-weight="700">+</text>';
  return { svg: s, w: L, h: 48, pins: { '-': [28, 14], '+': [28, 32] }, scale: 1 };   // Lochabstand 18 = Raster
}

// Steckbrett: Spalte c (1 … 30) bei x = 30 + (c − 1) · 18; Reihen a–e, f–j, Schienen o−, o+ (oben), u+, u− (unten)
export const BB = { w: 30 + 29 * 18 + 30, h: 338, rows: { 'o-': 14, 'o+': 32, a: 68, b: 86, c: 104, d: 122, e: 140, f: 194, g: 212, h: 230, i: 248, j: 266, 'u+': 302, 'u-': 320 } as Record<string, number> };
export const bbX = (c: number): number => 30 + (c - 1) * 18;
function breadboard(): Art {
  const W = BB.w, H = BB.h;
  let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="#efede6" stroke="#cfcab9"/>`;
  s += `<rect x="0" y="158" width="${W}" height="18" fill="#e2ded2"/><rect x="0" y="44" width="${W}" height="2" fill="#dcd8cb"/><rect x="0" y="288" width="${W}" height="2" fill="#dcd8cb"/>`;
  for (const [k, c] of [['o-', '#2563eb'], ['o+', '#dc2626'], ['u+', '#dc2626'], ['u-', '#2563eb']] as const) {
    const y = BB.rows[k];
    s += `<line x1="22" y1="${y + (k.endsWith('-') ? -7 : 7) * (k[0] === 'o' ? 1 : -1)}" x2="${W - 22}" y2="${y + (k.endsWith('-') ? -7 : 7) * (k[0] === 'o' ? 1 : -1)}" stroke="${c}" stroke-width="1.3"/>`;
    s += `<text x="8" y="${y + 4}" font-size="11" fill="${c}" font-weight="700">${k.endsWith('-') ? '−' : '+'}</text>`;
  }
  const hole = (x: number, y: number): string => `<rect x="${f(x - 2.3)}" y="${f(y - 2.3)}" width="4.6" height="4.6" rx=".6" fill="#4a4a4a"/>`;
  for (let c = 1; c <= BB_COLS; c++) {
    for (const r of ['o-', 'o+', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'u+', 'u-']) s += hole(bbX(c), BB.rows[r]);
    if (c === 1 || c % 5 === 0) s += `<text x="${bbX(c)}" y="56" font-size="7" fill="#8a8578" text-anchor="middle">${c}</text><text x="${bbX(c)}" y="284" font-size="7" fill="#8a8578" text-anchor="middle">${c}</text>`;
  }
  for (const r of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']) s += `<text x="14" y="${BB.rows[r] + 2.5}" font-size="7" fill="#8a8578" text-anchor="middle">${r}</text>`;
  const pins: Record<string, [number, number]> = {};
  for (let c = 1; c <= BB_COLS; c++) for (const r of Object.keys(BB.rows)) pins[r + c] = [bbX(c), BB.rows[r]];
  return { svg: s, w: W, h: H, pins, scale: 1 };
}

function ldr(): Art {
  let s = leadv(14, 30, 64) + leadv(26, 30, 64);
  s += '<circle cx="20" cy="17" r="14" fill="#d9c79f" stroke="#a88f5c"/><circle cx="20" cy="17" r="14" fill="url(#ae-shade)"/>';
  s += '<path d="M11,9 H29 V12.5 H11 V16 H29 V19.5 H11 V23 H29 V26 H13" fill="none" stroke="#b0322a" stroke-width="1.5" stroke-linejoin="round"/>';
  s += '<rect x="8" y="6" width="3" height="22" fill="#c9cfd5"/><rect x="29" y="6" width="3" height="22" fill="#c9cfd5"/>';
  return { svg: s, w: 40, h: 64, pins: { '1': [14, 64], '2': [26, 64] }, scale: 1.5 };
}

function tmp36(): Art {
  let s = [8, 20, 32].map((x) => leadv(x, 34, 62)).join('');
  s += '<path d="M4,34 V12 Q4,4 12,4 H28 Q36,4 36,12 V34 Z" fill="#1c1d20"/><path d="M4,34 V12 Q4,4 12,4 H28 Q36,4 36,12 V34 Z" fill="url(#ae-shadev)" opacity=".35"/>';
  s += '<text x="20" y="17" font-size="6" fill="#c8ccd1" text-anchor="middle" font-weight="700">TMP</text><text x="20" y="25" font-size="6" fill="#c8ccd1" text-anchor="middle" font-weight="700">36</text>';
  s += pinLabel(8, 70, '+') + pinLabel(20, 70, 'U') + pinLabel(32, 70, '−');
  return { svg: s, w: 40, h: 62, pins: { '+': [8, 62], U: [20, 62], '-': [32, 62] }, scale: 1.5 };
}

function reed(): Art {
  let s = leadh(30, 0, 100, 2);
  s += '<g class="ae-mag" opacity="0"><rect x="30" y="0" width="40" height="11" rx="2" fill="#d32f2f"/><rect x="50" y="0" width="20" height="11" rx="2" fill="#1565c0"/><text x="40" y="8.5" font-size="7" fill="#fff" text-anchor="middle" font-weight="700">N</text><text x="60" y="8.5" font-size="7" fill="#fff" text-anchor="middle" font-weight="700">S</text></g>';
  s += '<rect x="20" y="21" width="60" height="18" rx="9" fill="#cfe8f5" fill-opacity=".5" stroke="#8dbdd3" stroke-width=".8"/>';
  s += '<path class="ae-reed1" d="M22,30 L52,28.6" stroke="#4b5563" stroke-width="2.6" stroke-linecap="round"/><path d="M48,31.4 L78,30" stroke="#4b5563" stroke-width="2.6" stroke-linecap="round"/>';
  s += '<rect x="26" y="23.5" width="48" height="3" rx="1.5" fill="#fff" opacity=".6"/>';
  return { svg: s, w: 100, h: 40, pins: { '1': [0, 30], '2': [100, 30] }, scale: 0.72 };   // 72 px
}

function buzzer(): Art {
  let s = leadv(20, 40, 58) + leadv(32, 40, 58);
  s += '<circle cx="26" cy="22" r="20" fill="url(#ae-buzz)" stroke="#000"/><circle cx="26" cy="22" r="15" fill="none" stroke="#26292e" stroke-width="1.2"/><circle cx="26" cy="22" r="3.5" fill="#000"/>';
  s += '<text x="12" y="16" font-size="8" fill="#c9ccd1" font-weight="700">+</text>';
  s += '<g class="ae-wave" opacity="0"><path d="M50,12 q6,10 0,20 M55,7 q10,15 0,30" stroke="#f5c542" stroke-width="2" fill="none" stroke-linecap="round"/></g>';
  return { svg: s, w: 60, h: 58, pins: { '+': [20, 58], '-': [32, 58] }, scale: 1.5 };
}

function servo(): Art {
  let s = '<path d="M60,48 C70,48 74,60 70,76 L70,90" fill="none" stroke="#7a4a1e" stroke-width="2.4"/><path d="M60,51 C76,52 82,64 82,76 L82,90" fill="none" stroke="#d32f2f" stroke-width="2.4"/><path d="M60,54 C84,56 94,66 94,76 L94,90" fill="none" stroke="#f39c12" stroke-width="2.4"/>';
  s += '<rect x="64" y="86" width="36" height="12" rx="1.5" fill="#1a1a1a"/>' + [70, 82, 94].map((x) => leadv(x, 98, 104)).join('');
  s += '<rect x="2" y="30" width="62" height="7" rx="2" fill="url(#ae-servob)"/><circle cx="7" cy="33.5" r="2" fill="#0f1522"/><circle cx="59" cy="33.5" r="2" fill="#0f1522"/>';
  s += '<rect x="9" y="18" width="48" height="40" rx="3" fill="url(#ae-servob)"/><rect x="9" y="18" width="48" height="40" rx="3" fill="url(#ae-shade)" opacity=".6"/>';
  s += '<text x="36" y="50" font-size="8" fill="#dbe8ff" text-anchor="middle" font-weight="700">SG90</text><circle cx="22" cy="24" r="10" fill="#2f6bd0"/><circle cx="22" cy="24" r="6" fill="#f2f2f2"/>';
  s += '<g class="ae-ptr" data-cx="22" data-cy="24" data-a0="90" data-a1="-90"><path d="M22,18 L48,21.5 A3,3 0 0 1 48,26.5 L22,30 A6,6 0 0 1 22,18 Z" fill="#fbfbfb" stroke="#c9cdd2"/>' + [0, 1, 2, 3, 4].map((i) => `<circle cx="${28 + i * 4.6}" cy="24" r="1.1" fill="#b6bbc1"/>`).join('') + '</g><circle cx="22" cy="24" r="2.4" fill="#9aa1a9"/>';
  s += pinLabel(70, 112, 'GND', 5.5) + pinLabel(82, 112, 'V+', 5.5) + pinLabel(94, 112, 'PWM', 5.5);
  s += '<text class="ae-val" x="36" y="10" font-size="8" fill="#cbd5e1" text-anchor="middle"></text>';
  return { svg: s, w: 104, h: 104, pins: { GND: [70, 104], 'V+': [82, 104], PWM: [94, 104] }, scale: 1.5 };
}

function relay(): Art {
  let s = '<rect x="0" y="0" width="100" height="64" rx="3" fill="url(#ae-pcbb)"/>';
  s += '<rect x="6" y="6" width="44" height="36" rx="2" fill="#1f4fd0"/><rect x="6" y="6" width="44" height="36" rx="2" fill="url(#ae-shade)" opacity=".6"/>';
  s += '<text x="28" y="22" font-size="6" fill="#e8efff" text-anchor="middle" font-weight="700">SRD-05VDC</text><text x="28" y="31" font-size="5.5" fill="#cdd9ff" text-anchor="middle">-SL-C</text>';
  s += '<rect x="58" y="6" width="36" height="34" rx="3" fill="#2b2d31"/><circle cx="76" cy="20" r="9" fill="#555" class="ae-lamp"/><circle class="ae-relon" cx="76" cy="20" r="9" fill="#ffd23f" opacity="0"/><path d="M71,26 h10 v6 h-10 Z" fill="#8a8f96"/><text x="76" y="38.5" font-size="4.5" fill="#cbd5e1" text-anchor="middle">' + T('Lampe') + '</text>';
  s += '<circle class="ae-relon" cx="10" cy="54" r="2.6" fill="#ef4444" opacity="0"/><circle cx="10" cy="54" r="2.6" fill="none" stroke="#7f1d1d"/>';
  s += [28, 40, 52].map((x) => `<rect x="${x - 3}" y="52" width="6" height="6" fill="#d4a72c"/>` + leadv(x, 58, 64)).join('');
  s += pinLabel(28, 50, 'S', 5) + pinLabel(40, 50, '+', 5) + pinLabel(52, 50, '−', 5);
  return { svg: s, w: 100, h: 64, pins: { S: [28, 64], '+': [40, 64], '-': [52, 64] }, scale: 1.5 };
}

const SEG_PATH: Record<string, string> = {
  a: 'M17,12 l2.7,-2.7 h20.6 l2.7,2.7 l-2.7,2.7 h-20.6 Z', g: 'M17,40 l2.7,-2.7 h20.6 l2.7,2.7 l-2.7,2.7 h-20.6 Z', d: 'M17,68 l2.7,-2.7 h20.6 l2.7,2.7 l-2.7,2.7 h-20.6 Z',
  f: 'M15,14 l2.7,2.7 v20.6 l-2.7,2.7 l-2.7,-2.7 v-20.6 Z', b: 'M45,14 l2.7,2.7 v20.6 l-2.7,2.7 l-2.7,-2.7 v-20.6 Z',
  e: 'M15,42 l2.7,2.7 v20.6 l-2.7,2.7 l-2.7,-2.7 v-20.6 Z', c: 'M45,42 l2.7,2.7 v20.6 l-2.7,2.7 l-2.7,-2.7 v-20.6 Z',
};
function seg7(color: string): Art {
  const c = LED_COL[color] ?? LED_COL.rot;
  // Anschlüsse wie 5161AS: oben g f COM a b, unten e d COM c dp (Rastermaß 12 Einheiten)
  const top = ['g', 'f', 'COM2', 'a', 'b'], bot = ['e', 'd', 'COM', 'c', 'dp'];
  let s = top.map((_, i) => leadv(6 + i * 12, -10, 0)).join('') + bot.map((_, i) => leadv(6 + i * 12, 84, 98)).join('');   // unten 108 Einheiten unter oben = 9 Raster
  s += '<rect x="-2" y="0" width="56" height="84" rx="2" fill="#1a1b1e"/><rect x="-2" y="0" width="56" height="84" rx="2" fill="url(#ae-shadev)" opacity=".3"/>';
  s += '<g transform="skewX(-7) translate(5,0)">';
  for (const [k, d] of Object.entries(SEG_PATH)) s += `<path class="ae-seg" data-k="${k}" d="${d}" fill="${c}" opacity=".12"/>`;
  s += '</g>' + `<circle class="ae-seg" data-k="dp" cx="49" cy="71" r="2.8" fill="${c}" opacity=".12"/>`;
  top.forEach((n, i) => { s += pinLabel(6 + i * 12, -13, n === 'COM2' ? 'COM' : n, 5); });
  bot.forEach((n, i) => { s += pinLabel(6 + i * 12, 105, n, 5); });
  const pins: Record<string, [number, number]> = {};
  top.forEach((n, i) => { pins[n] = [6 + i * 12, -10]; });
  bot.forEach((n, i) => { pins[n] = [6 + i * 12, 98]; });
  return { svg: s, w: 54, h: 108, pins, scale: 1.5 };
}

function ledbar(): Art {
  let s = '';
  for (let i = 0; i < 10; i++) s += leadv(6 + i * 12, -10, 0) + leadv(6 + i * 12, 40, 50);
  s += '<rect x="-2" y="0" width="124" height="40" rx="2" fill="#1a1b1e"/>';
  for (let i = 0; i < 10; i++) {
    const c = i < 6 ? '#2fd162' : i < 8 ? '#ffd23f' : '#ff3030';
    s += `<rect class="ae-seg" data-k="${i + 1}" x="${2 + i * 12}" y="6" width="8" height="28" rx="1" fill="${c}" opacity=".15"/>`;
  }
  s += pinLabel(6, -13, 'A1', 5) + pinLabel(114, -13, 'A10', 5) + pinLabel(6, 57, 'K1', 5) + pinLabel(114, 57, 'K10', 5);
  const pins: Record<string, [number, number]> = {};
  for (let i = 0; i < 10; i++) { pins['A' + (i + 1)] = [6 + i * 12, -10]; pins['K' + (i + 1)] = [6 + i * 12, 50]; }
  return { svg: s, w: 124, h: 60, pins, scale: 1.5 };
}

/**
 * DIP-Gehäuse (Draufsicht, Kerbe links): Pin 1 unten links, unten nach rechts, oben zurück nach links.
 * `tall`: Pinnamen senkrecht (lange Namen beim TLC555)
 */
export function dip(name: string, pinNames: readonly string[], tall = false): Art {
  const n = pinNames.length / 2, w = 4 + (n - 1) * 12;
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `<rect x="${4 + i * 12 - 2}" y="34" width="4" height="8" fill="url(#ae-lead)"/><rect x="${4 + i * 12 - 2}" y="-6" width="4" height="8" fill="url(#ae-lead)"/>`;
  }
  s += `<rect x="-4" y="1" width="${w + 12}" height="34" rx="2" fill="#1f2226"/><rect x="-4" y="1" width="${w + 12}" height="34" rx="2" fill="url(#ae-shade)" opacity=".5"/>`;
  s += '<path d="M-4,12 A6,6 0 0 1 -4,24 Z" fill="#0d0e10"/><circle cx="3" cy="29" r="1.8" fill="#34383e"/>';
  s += `<text x="${(w + 4) / 2}" y="21" font-size="9" fill="#c8ccd1" text-anchor="middle" font-weight="700">${name}</text>`;
  const pins: Record<string, [number, number]> = {};
  pinNames.forEach((pn, k) => {
    const bottom = k < n;
    const x = bottom ? 4 + k * 12 : 4 + (2 * n - 1 - k) * 12;
    const y = bottom ? 42 : -6;
    pins[pn] = [x, y];
    s += tall ? `<text transform="translate(${x + 7.2},${bottom ? 45 : -9}) rotate(-90)" font-size="4.8" fill="#9aa7bd" text-anchor="${bottom ? 'end' : 'start'}">${pn}</text>` : pinLabel(x, bottom ? 50 : -10, pn, 4.6);
  });
  return { svg: s, w: w + 4, h: 42, pins, scale: 1.5, ext: tall ? [-6, -27, w + 10, 63] : [-6, -17, w + 10, 53] };   // Reihenabstand 36 Einheiten = 54 px = 3 Raster
}

/** Kondensator: ab 1 µF Elko (Pin 1 = +, heller Streifen = −), darunter Keramik; Beine im Abstand 1 Raster */
function capacitor(uf: number): Art {
  let s = leadv(14, 44, 64) + leadv(26, 44, 64);
  const t = fmtUf(uf);
  if (uf >= 1) {
    s += '<path d="M4,7 A16,4 0 0 1 36,7 V43 A16,4 0 0 1 4,43 Z" fill="#26407a"/><path d="M27,10.4 C31,9.8 34,8.8 36,7 V43 C34,44.8 31,45.8 27,46.4 Z" fill="#c9d3e6"/>';
    s += '<path d="M4,7 A16,4 0 0 1 36,7 V43 A16,4 0 0 1 4,43 Z" fill="url(#ae-shadev)" opacity=".45"/><ellipse cx="20" cy="7" rx="16" ry="4" fill="#c3c8cf"/><path d="M13,7 H27 M20,4.6 V9.4" stroke="#8b929c" stroke-width=".8"/>';
    s += [18, 28, 38].map((y) => `<rect x="29.5" y="${y}" width="4" height="1.6" fill="#26407a"/>`).join('');
    s += `<text transform="translate(18.4,28) rotate(-90)" font-size="7.4" fill="#e8edf7" text-anchor="middle" font-weight="700">${t}</text>`;
    s += pinLabel(8, 60, '+', 9);
  } else {
    s += '<path d="M14,46 C14,40 9,38 8,31 A12.5,12.5 0 1 1 32,31 C31,38 26,40 26,46 Z" fill="#c98a3a"/><path d="M14,46 C14,40 9,38 8,31 A12.5,12.5 0 1 1 32,31 C31,38 26,40 26,46 Z" fill="url(#ae-shadev)" opacity=".45"/>';
    s += `<text x="20" y="31" font-size="6.2" fill="#3a2408" text-anchor="middle" font-weight="700">${t}</text>`;
  }
  return { svg: s, w: 40, h: 64, pins: { '1': [14, 64], '2': [26, 64] }, scale: 1.5 };
}

/** Spule Bourns RLB1014: Ferritkern mit Wicklung, Schrumpfschlauch durchsichtig gezeichnet, 8,7 mm × 12 mm, Beine im Abstand 5 mm (2 Raster) */
function coil(mh: number): Art {
  let s = leadv(10, 56, 76) + leadv(34, 56, 76);
  // Wicklung aus Kupferlackdraht zwischen den Ferritscheiben
  s += '<path d="M5,14 A17,4.2 0 0 0 39,14 V48 A17,4.2 0 0 1 5,48 Z" fill="#8a4a1c"/>';
  for (let y = 15; y <= 46; y += 2.6) s += `<path d="M5,${f(y)} A17,4.2 0 0 0 39,${f(y)}" fill="none" stroke="#d98a45" stroke-width="1.3"/>`;
  s += '<path d="M2,8 V14 A20,5 0 0 0 42,14 V8 Z" fill="#2c2f34"/><path d="M2,48 V54 A20,5 0 0 0 42,54 V48 A20,5 0 0 1 2,48 Z" fill="#2c2f34"/>';
  s += '<path d="M2,8 A20,5 0 0 1 42,8 V54 A20,5 0 0 1 2,54 Z" fill="url(#ae-shadev)" opacity=".28"/><ellipse cx="22" cy="8" rx="20" ry="5" fill="#4a4e55"/>';
  s += `<rect x="7" y="27" width="30" height="12" rx="2" fill="#1f2226" opacity=".88"/><text x="22" y="35.8" font-size="7.4" fill="#e8edf7" text-anchor="middle" font-weight="700">${fmtMh(mh)}</text>`;
  return { svg: s, w: 44, h: 76, pins: { '1': [10, 76], '2': [34, 76] }, scale: 1.5 };
}

function lcd(): Art {
  let s = '<rect x="0" y="0" width="200" height="86" rx="3" fill="#13703a"/>' + [[6, 6], [194, 6], [6, 80], [194, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#0f1522"/>`).join('');
  s += '<rect x="22" y="12" width="164" height="62" rx="2" fill="#111"/><rect class="ae-bl" x="28" y="20" width="152" height="46" fill="#7f9a35"/>';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 16; c++) s += `<rect x="${31 + c * 9.2}" y="${24 + r * 20}" width="8" height="16" fill="#000" opacity=".06"/>`;
  s += '<text class="ae-lcd" data-row="0" x="31.5" y="37" font-size="13.4" font-family="DejaVu Sans Mono,Consolas,monospace" fill="#1f3d0c" xml:space="preserve"></text>';
  s += '<text class="ae-lcd" data-row="1" x="31.5" y="57" font-size="13.4" font-family="DejaVu Sans Mono,Consolas,monospace" fill="#1f3d0c" xml:space="preserve"></text>';
  s += '<rect x="-12" y="25" width="12" height="48" fill="#1a1a1a"/>' + ['GND', 'VCC', 'SDA', 'SCL'].map((n, i) => leadh(31 + i * 12, -18, -12) + pinLabel(-1, 33 + i * 12, n, 4.2, 'middle')).join('');
  s += '<text x="100" y="83" font-size="5" fill="#a7f3d0" text-anchor="middle">' + T('LCD 1602 · I2C-Modul (PCF8574)') + '</text>';
  return { svg: s, w: 200, h: 86, pins: { GND: [-18, 31], VCC: [-18, 43], SDA: [-18, 55], SCL: [-18, 67] }, scale: 1.5 };
}

/**
 * LED-Matrix 8×8 mit MAX7219 (Modul FC-16, von vorn): Eingang rechts, Ausgang links. Zeile 0 (DIG0) oben, D7 links.
 * `ae-px`: LED, data-r = Zeile, data-b = Bit.
 */
function matrix(): Art {
  const names = PART_PINS.max7219, pins: Record<string, [number, number]> = {};
  let s = '<rect x="12" y="1" width="132" height="110" rx="1.5" fill="#1d4fa8"/><rect x="12" y="1" width="132" height="110" rx="1.5" fill="url(#ae-shade)" opacity=".3"/>';
  names.forEach((n, i) => {
    const right = i < 5, y = 32 + (i % 5) * 12, x = right ? 156 : 0;
    s += `<rect x="${right ? 142 : 0}" y="${y - 1.1}" width="14" height="2.2" rx="1.1" fill="url(#ae-lead)"/>`;
    s += `<text x="${right ? 141.4 : 14.6}" y="${y + 1.4}" font-size="3.9" fill="#f1f5f9" text-anchor="${right ? 'end' : 'start'}">${n.replace('2', '')}</text>`;
    pins[n] = [x, y];
  });
  s += '<rect x="25" y="3" width="106" height="106" rx="1.5" fill="#17181b"/><rect x="25" y="3" width="106" height="106" rx="1.5" fill="url(#ae-shade)" opacity=".25"/>';
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) s += `<circle cx="${32.5 + k * 13}" cy="${10.5 + r * 13}" r="5" fill="#3a3d42"/>`;
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) s += `<circle class="ae-px" data-r="${r}" data-b="${7 - k}" cx="${32.5 + k * 13}" cy="${10.5 + r * 13}" r="5" fill="#ff3b30" opacity="0"/>`;
  return { svg: s, w: 156, h: 112, pins, scale: 1.5 };
}

export function artFor(p: AufbauPart): Art {
  switch (p.typ) {
    case 'widerstand': return resistor(p.id, Number(p.eig.ohm ?? 220) || 220);
    case 'led': return led(normColor(p.eig.farbe));
    case 'rgb-led': return rgbled();
    case 'taster': return button();
    case 'schalter': return slideswitch();
    case 'poti': return pot();
    case 'verteiler': return rail(Number(p.eig.laenge ?? 600) || 600);
    case 'steckbrett': return breadboard();
    case 'ldr': return ldr();
    case 'tmp36': return tmp36();
    case 'reed': return reed();
    case 'summer': return buzzer();
    case 'servo': return servo();
    case 'relais': return relay();
    case 'siebenseg': return seg7(normColor(p.eig.farbe));
    case 'ledbalken': return ledbar();
    case 'hc595': return dip('74HC595', PART_PINS.hc595);
    case 'pcf8574': return dip('PCF8574', PART_PINS.pcf8574);
    case 'lcd1602': return lcd();
    case 'kondensator': return capacitor(capFarad(p) * 1e6);
    case 'tlc555': return dip('TLC555', PART_PINS.tlc555, true);
    case 'dip8': return dipswitch(num(p.eig.stellung, 0));
    case 'endschalter': return limitswitch(!!p.eig.betaetigt);
    case 'gabel': return lightgate();
    case 'pir': return pir();
    case 'drehgeber': return encoder();
    case 'ultraschall': return ultrasonic(usCm(p.eig.abstand));
    case 'bc547': return transistor();
    case 'diode': return diode();
    case 'motor': return dcmotor();
    case 'drv8833': return drv8833();
    case 'schrittmotor': return stepper();
    case 'lm75': return lm75();
    case 'bh1750': return bh1750();
    case 'ds3231': return ds3231();
    case 'at24c02': return dip('24C02', PART_PINS.at24c02);
    case 'hc165': return dip('74HC165', PART_PINS.hc165);
    case 'mcp3008': return dip('MCP3008', PART_PINS.mcp3008, true);
    case 'hct125': return dip('74HCT125', PART_PINS.hct125);
    case 'tastatur': return keypad44();
    case 'rfid': return rfidReader();
    case 'wlan': return wlanModul();
    case 'ntc': return ntc();
    case 'hc00': case 'hc08': case 'hc32': case 'hc86': case 'hc14': case 'hc74': return dip(LOGIK_NAME[p.typ]!, PART_PINS[p.typ]);
    case 'max7219': return matrix();
    case 'spule': return coil(spule(p).mH);
  }
}

/** zusätzliche Verläufe für die neuen Bauteile */
export const PART_DEFS = `
<radialGradient id="ae-buzz" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#3a3d43"/><stop offset="1" stop-color="#0c0d0f"/></radialGradient>
<linearGradient id="ae-servob" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a7be0"/><stop offset="1" stop-color="#1f56b0"/></linearGradient>`;

export const COLOR_NAME: Record<string, string> = { rot: 'rot', gruen: 'grün', gelb: 'gelb', blau: 'blau', weiss: 'weiß' };
export function fmtOhm(o: number): string {
  if (o >= 1e6) return (o / 1e6).toString().replace('.', DEC) + ' MΩ';
  if (o >= 1e3) return (o / 1e3).toString().replace('.', DEC) + ' kΩ';
  return o + ' Ω';
}
export function fmtUf(uf: number): string {
  const r = (x: number): string => String(Number(x.toPrecision(3))).replace('.', DEC);
  return uf >= 1 ? r(uf) + ' µF' : uf >= 1e-3 ? r(uf * 1e3) + ' nF' : r(uf * 1e6) + ' pF';
}
export const fmtMh = (mh: number): string => (mh >= 1 ? String(mh).replace('.', DEC) + ' mH' : Math.round(mh * 1000) + ' µH');
export function partLabel(p: AufbauPart): string {
  switch (p.typ) {
    case 'widerstand': return `${p.id} ${fmtOhm(Number(p.eig.ohm ?? 220) || 220)}`;
    case 'led': return `${p.id} ${T(COLOR_NAME[normColor(p.eig.farbe)])}`;
    case 'poti': return T('{0} Poti {1}', p.id, fmtOhm(Number(p.eig.ohm ?? 10000) || 10000));
    case 'taster': return p.id + ' ' + T('Taster') + (p.eig.prellt ? T(' (prellt)') : '');
    case 'schalter': return p.id + ' ' + T('Schalter');
    case 'verteiler': case 'steckbrett': return '';
    case 'ldr': return `${p.id} LDR`;
    case 'tmp36': return `${p.id} TMP36`;
    case 'reed': return p.id + ' ' + T('Reedkontakt');
    case 'summer': return p.id + ' ' + T('Summer');
    case 'servo': return p.id + ' ' + T('Servo');
    case 'relais': return p.id + ' ' + T('Relais-Modul');
    case 'siebenseg': return p.id + ' ' + (String(p.eig.gemeinsam ?? 'kathode').toLowerCase().startsWith('a') ? T('7-Segment (gem. Anode)') : T('7-Segment (gem. Kathode)'));
    case 'ledbalken': return p.id + ' ' + T('LED-Balken');
    case 'hc595': return `${p.id} 74HC595`;
    case 'pcf8574': return `${p.id} PCF8574`;
    case 'kondensator': return `${p.id} ${fmtUf(capFarad(p) * 1e6)}`;
    case 'tlc555': return `${p.id} TLC555`;
    case 'dip8': return p.id + ' ' + T('DIP-Schalter|Bauteil');
    case 'endschalter': return p.id + ' ' + T('Endschalter');
    case 'gabel': return p.id + ' ' + T('Gabellichtschranke');
    case 'pir': return p.id + ' ' + T('Bewegungsmelder');
    case 'drehgeber': return p.id + ' ' + T('Drehgeber');
    case 'ultraschall': return p.id + ' ' + T('Ultraschall');
    case 'lcd1602': return `${p.id} LCD 1602`;
    case 'bc547': return `${p.id} BC547`;
    case 'diode': return `${p.id} 1N4148`;
    case 'motor': return p.id + ' ' + T('Motor');
    case 'drv8833': return `${p.id} DRV8833`;
    case 'schrittmotor': return p.id + ' ' + T('Schrittmotor');
    case 'lm75': return `${p.id} LM75`;
    case 'bh1750': return `${p.id} BH1750`;
    case 'ds3231': return `${p.id} DS3231`;
    case 'at24c02': return `${p.id} 24C02`;
    case 'hc165': return `${p.id} 74HC165`;
    case 'mcp3008': return `${p.id} MCP3008`;
    case 'hct125': return `${p.id} 74HCT125`;
    case 'tastatur': return p.id + ' ' + T('Tastatur');
    case 'rfid': return `${p.id} ID-12LA`;
    case 'wlan': return `${p.id} ESP32-C3`;
    case 'ntc': return `${p.id} NTC`;
    case 'hc00': case 'hc08': case 'hc32': case 'hc86': case 'hc14': case 'hc74': return `${p.id} ${LOGIK_NAME[p.typ]}`;
    case 'max7219': return `${p.id} MAX7219`;
    case 'spule': return `${p.id} ${fmtMh(spule(p).mH)}`;
    default: return p.id;
  }
}
/** Typ für die Bibliothek (Vorschau) */
export function partThumb(typ: PartType): Art {
  if (typ === 'ultraschall') return ultrasonic(null);
  return artFor({ id: 'T', typ, x: 0, y: 0, drehung: 0, eig: typ === 'led' ? { farbe: 'rot' } : typ === 'verteiler' ? { laenge: 200 } : {} });
}
