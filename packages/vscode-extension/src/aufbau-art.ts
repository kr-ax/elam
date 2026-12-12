/**
 * Zeichnungen für „Eigener Aufbau“ (seit 0.17.0): NUCLEO-C031C6 als Draufsicht nach UM2953 und die Bauteile
 * der Bibliothek. Läuft in der Erweiterung (nicht im Webview): Aus der Aufbau-Datei entsteht ein fertiges
 * Zeichenpaket (`AufbauRender`), das das Webview nur einsetzt und nach dem Snapshot einfärbt.
 *
 * Bewegliche Teile tragen Klassen, die das Webview ändert: `ae-glow` (Leuchten, opacity), `ae-dome` (LED-Kuppel,
 * opacity), `ae-cap` (Tasterkappe gedrückt), `ae-ptr` (Poti-Zeiger, rotate), `ae-sl` (Schieber, translate).
 * Entwurf der Zeichnungen: Projekt-Docs `claude/steckbrett/p2-bauteile.py`, `nucleo-platine.py`.
 */
import { BOARD, BOARD_PINS, COL, LOCKED, findBoardPin, isPortPin, rowY } from './scenes/nucleo-board.ts';
import { PART_PINS, normColor, terminalNode, type AufbauConfig, type AufbauPart, type PartType } from './scenes/aufbau-model.ts';

const f = (x: number): string => (Math.round(x * 100) / 100).toString();

export const ART_DEFS = `
<linearGradient id="ae-lead" x1="0" x2="1"><stop offset="0" stop-color="#8f969e"/><stop offset=".5" stop-color="#e3e6e9"/><stop offset="1" stop-color="#8f969e"/></linearGradient>
<linearGradient id="ae-leadh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f969e"/><stop offset=".5" stop-color="#e3e6e9"/><stop offset="1" stop-color="#8f969e"/></linearGradient>
<linearGradient id="ae-resb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3e2bd"/><stop offset=".45" stop-color="#e2c48e"/><stop offset="1" stop-color="#a98450"/></linearGradient>
<linearGradient id="ae-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
<linearGradient id="ae-shadev" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".35" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
<radialGradient id="ae-metal" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#f4f5f6"/><stop offset="1" stop-color="#9ba1a8"/></radialGradient>
<radialGradient id="ae-capk" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#5a5e66"/><stop offset=".7" stop-color="#22252a"/><stop offset="1" stop-color="#0d0e10"/></radialGradient>
<radialGradient id="ae-knob" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fafafa"/><stop offset=".8" stop-color="#c7ccd2"/><stop offset="1" stop-color="#9aa1a9"/></radialGradient>
<linearGradient id="ae-pcbb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a5cc7"/><stop offset="1" stop-color="#1c3f94"/></linearGradient>
<filter id="ae-glowf" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="ae-sh" x="-5%" y="-5%" width="110%" height="115%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-opacity=".45"/></filter>
<filter id="ae-psh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity=".5"/></filter>
<pattern id="ae-grid" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#263044"/></pattern>`;

// ---------------------------------------------------------------- Bauteile

interface Art { svg: string; w: number; h: number; pins: Record<string, [number, number]>; scale: number }

const leadv = (x: number, y1: number, y2: number, w = 2.2): string => `<rect x="${f(x - w / 2)}" y="${f(Math.min(y1, y2))}" width="${w}" height="${f(Math.abs(y2 - y1))}" fill="url(#ae-lead)" rx="${w / 2}"/>`;
const leadh = (y: number, x1: number, x2: number, w = 2.2): string => `<rect x="${f(Math.min(x1, x2))}" y="${f(y - w / 2)}" width="${f(Math.abs(x2 - x1))}" height="${w}" fill="url(#ae-leadh)" rx="${w / 2}"/>`;

const BAND = ['#1a1a1a', '#7c4a1e', '#c62828', '#ef6c00', '#f9d71c', '#2e7d32', '#1565c0', '#7b1fa2', '#9e9e9e', '#fafafa'];
/** Farbringe (4 Ringe: zwei Ziffern, Multiplikator, Toleranz gold) */
export function resistorBands(ohm: number): string[] {
  const r = Math.max(1, Math.round(ohm));
  let exp = Math.max(0, Math.floor(Math.log10(r)) - 1);
  let digits = Math.round(r / 10 ** exp);
  if (digits >= 100) { digits = Math.round(digits / 10); exp++; }
  const d1 = Math.floor(digits / 10), d2 = digits % 10;
  return [BAND[d1], BAND[d2], BAND[Math.min(9, exp)], '#c9a227'];
}

function resistor(id: string, ohm: number): Art {
  const y = 12;
  const body = 'M26,4 C29,4 30,5.6 32,5.6 H48 C50,5.6 51,4 54,4 C58.5,4 61,7.5 61,12 C61,16.5 58.5,20 54,20 C51,20 50,18.4 48,18.4 H32 C30,18.4 29,20 26,20 C21.5,20 19,16.5 19,12 C19,7.5 21.5,4 26,4 Z';
  let s = leadh(y, 0, 21) + leadh(y, 59, 80) + `<path d="${body}" fill="url(#ae-resb)" stroke="#8a6a3c" stroke-width=".6"/>`;
  s += `<clipPath id="ae-rc-${id}"><path d="${body}"/></clipPath><g clip-path="url(#ae-rc-${id})">`;
  resistorBands(ohm).forEach((c, i) => { s += `<rect x="${[24.5, 33, 38.5, 51.5][i]}" y="0" width="3.4" height="24" fill="${c}"/>`; });
  s += `<path d="${body}" fill="url(#ae-shade)"/></g>`;
  return { svg: s, w: 80, h: 24, pins: { '1': [0, y], '2': [80, y] }, scale: 0.75 };
}

const LED_COL: Record<string, string> = { rot: '#ff3030', gruen: '#2fd162', gelb: '#ffd23f', blau: '#3b82f6', weiss: '#f1f5f9' };
function led(color: string): Art {
  const c = LED_COL[color] ?? LED_COL.rot;
  let s = `<circle class="ae-glow" cx="20" cy="22" r="24" fill="${c}" opacity="0" filter="url(#ae-glowf)"/>`;
  s += leadv(14, 44, 80) + leadv(26, 44, 73);
  s += `<path d="M5,38 H35 V44 H5 Z" fill="${c}"/><path d="M5,38 H35 V44 H5 Z" fill="#000" opacity=".22"/><rect x="33" y="38" width="2" height="6" fill="#000" opacity=".25"/>`;
  s += `<path class="ae-dome" d="M7,39 V18 A13,13 0 0 1 33,18 V39 Z" fill="${c}" opacity=".78"/>`;
  s += `<path d="M13.2,39 V29 h1.6 V39 Z M22,39 V31 h-1 l1.5,-3 h6 l1.5,3 h-1 V39 h-1.6 V32 h-3.8 V39 Z" fill="#000" opacity=".13"/>`;
  s += `<path d="M7,39 V18 A13,13 0 0 1 33,18 V39 Z" fill="url(#ae-shadev)" opacity=".55"/>`;
  s += `<path d="M11.5,34 V18.5 A8.5,8.5 0 0 1 16.5,10.5" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.2" stroke-linecap="round"/>`;
  s += `<circle class="ae-glow" cx="20" cy="20" r="7" fill="#fff" opacity="0"/>`;
  return { svg: s, w: 40, h: 80, pins: { A: [14, 80], K: [26, 73] }, scale: 0.9 };
}

function rgbled(): Art {
  let s = '';
  for (const [k, c] of [['R', '#ff3030'], ['G', '#2fd162'], ['B', '#3b82f6']]) s += `<circle class="ae-glow" data-k="${k}" cx="23" cy="24" r="24" fill="${c}" opacity="0" filter="url(#ae-glowf)"/>`;
  s += [[11, 84], [19, 92], [27, 84], [35, 84]].map(([x, l]) => leadv(x, 52, l)).join('');
  s += '<path d="M6,48 H40 V54 H6 Z" fill="#e6e8ea"/><path d="M8,49 V18 A15,15 0 0 1 38,18 V49 Z" fill="#e8ecf2" opacity=".85"/>';
  s += '<path d="M8,49 V18 A15,15 0 0 1 38,18 V49 Z" fill="url(#ae-shadev)" opacity=".5"/>';
  s += '<path d="M13,44 V19 A10,10 0 0 1 19,10" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2.4" stroke-linecap="round"/>';
  s += '<text x="9" y="100" font-size="6.5" fill="#9aa7bd">R</text><text x="17" y="100" font-size="6.5" fill="#9aa7bd">K</text><text x="25" y="100" font-size="6.5" fill="#9aa7bd">G</text><text x="33" y="100" font-size="6.5" fill="#9aa7bd">B</text>';
  return { svg: s, w: 46, h: 92, pins: { R: [11, 84], K: [19, 92], G: [27, 84], B: [35, 84] }, scale: 0.9 };
}

function button(): Art {
  let s = [10, 42].map((x) => leadv(x, 44, 62)).join('');
  s += '<rect x="2" y="2" width="48" height="46" rx="3" fill="#1d1f23"/><rect x="4" y="4" width="44" height="42" rx="2" fill="url(#ae-metal)"/>';
  for (const [cx, cy] of [[9, 9], [43, 9], [9, 41], [43, 41]]) s += `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#2b2e33"/><circle cx="${cx - 0.6}" cy="${cy - 0.6}" r="1" fill="#777"/>`;
  s += '<circle cx="26" cy="25" r="16.5" fill="#15171a"/><circle class="ae-cap" cx="26" cy="25" r="14" fill="url(#ae-capk)"/><ellipse class="ae-hl" cx="21" cy="19" rx="5" ry="3" fill="#fff" opacity=".18"/>';
  return { svg: s, w: 52, h: 62, pins: { '1': [10, 62], '2': [42, 62] }, scale: 0.75 };
}

function slideswitch(): Art {
  let s = [16, 32, 48].map((x) => leadv(x, 36, 56)).join('');
  s += '<rect x="2" y="10" width="60" height="28" rx="3" fill="#202227"/><rect x="2" y="10" width="60" height="28" rx="3" fill="url(#ae-shade)"/><rect x="10" y="17" width="44" height="14" rx="2" fill="#0e0f11"/>';
  s += '<g class="ae-sl"><rect x="12" y="4" width="20" height="22" rx="2.5" fill="#e9eaec"/><rect x="12" y="4" width="20" height="22" rx="2.5" fill="url(#ae-shadev)" opacity=".5"/>';
  for (let i = 0; i < 4; i++) s += `<line x1="16" y1="${8 + i * 4.5}" x2="28" y2="${8 + i * 4.5}" stroke="#b9bcc1" stroke-width="1.2"/>`;
  s += '</g><text x="13" y="66" font-size="7" fill="#9aa7bd">1</text><text x="29" y="66" font-size="7" fill="#9aa7bd">2</text><text x="45" y="66" font-size="7" fill="#9aa7bd">3</text>';
  return { svg: s, w: 64, h: 56, pins: { '1': [16, 56], '2': [32, 56], '3': [48, 56] }, scale: 0.75 };
}

function pot(): Art {
  let s = [14, 32, 50].map((x) => leadv(x, 54, 78)).join('');
  s += '<rect x="2" y="8" width="60" height="50" rx="4" fill="url(#ae-pcbb)"/><rect x="2" y="8" width="60" height="50" rx="4" fill="url(#ae-shade)"/><circle cx="32" cy="33" r="22" fill="#1d1f23"/>';
  for (let i = 0; i < 24; i++) {
    const a = (i * 15 * Math.PI) / 180;
    s += `<line x1="${f(32 + 19 * Math.cos(a))}" y1="${f(33 + 19 * Math.sin(a))}" x2="${f(32 + 22 * Math.cos(a))}" y2="${f(33 + 22 * Math.sin(a))}" stroke="#3c4047" stroke-width="1.6"/>`;
  }
  s += '<circle class="ae-knob" cx="32" cy="33" r="17" fill="url(#ae-knob)"/><g class="ae-ptr"><line x1="32" y1="33" x2="32" y2="19" stroke="#2b2e33" stroke-width="3.2" stroke-linecap="round"/></g>';
  s += '<text x="10" y="76" font-size="7" fill="#9aa7bd">1</text><text x="35" y="76" font-size="7" fill="#9aa7bd">S</text><text x="53" y="76" font-size="7" fill="#9aa7bd">2</text>';
  return { svg: s, w: 64, h: 78, pins: { '1': [14, 78], S: [32, 78], '2': [50, 78] }, scale: 0.75 };
}

function rail(len: number): Art {
  const L = Math.max(120, len);
  let s = `<rect x="0" y="0" width="${L}" height="48" rx="5" fill="#eceae2" stroke="#c9c4b4"/>`;
  s += `<line x1="22" y1="6" x2="${L - 10}" y2="6" stroke="#2563eb" stroke-width="1.4"/><line x1="22" y1="42" x2="${L - 10}" y2="42" stroke="#dc2626" stroke-width="1.4"/>`;
  for (let x = 28; x < L - 10; x += 12) s += `<rect x="${x - 1.8}" y="12.2" width="3.6" height="3.6" fill="#5b5b5b"/><rect x="${x - 1.8}" y="32.2" width="3.6" height="3.6" fill="#5b5b5b"/>`;
  s += '<text x="6" y="18" font-size="11" fill="#2563eb" font-weight="700">−</text><text x="6" y="38" font-size="11" fill="#dc2626" font-weight="700">+</text>';
  return { svg: s, w: L, h: 48, pins: { '-': [28, 14], '+': [28, 34] }, scale: 1 };
}

function artFor(p: AufbauPart): Art {
  switch (p.typ) {
    case 'widerstand': return resistor(p.id, Number(p.eig.ohm ?? 220) || 220);
    case 'led': return led(normColor(p.eig.farbe));
    case 'rgb-led': return rgbled();
    case 'taster': return button();
    case 'schalter': return slideswitch();
    case 'poti': return pot();
    case 'verteiler': return rail(Number(p.eig.laenge ?? 600) || 600);
  }
}

function fmtOhm(o: number): string {
  if (o >= 1e6) return (o / 1e6).toString().replace('.', ',') + ' MΩ';
  if (o >= 1e3) return (o / 1e3).toString().replace('.', ',') + ' kΩ';
  return o + ' Ω';
}
const COLOR_NAME: Record<string, string> = { rot: 'rot', gruen: 'grün', gelb: 'gelb', blau: 'blau', weiss: 'weiß' };
export function partLabel(p: AufbauPart): string {
  if (p.typ === 'widerstand') return `${p.id} ${fmtOhm(Number(p.eig.ohm ?? 220) || 220)}`;
  if (p.typ === 'led') return `${p.id} ${COLOR_NAME[normColor(p.eig.farbe)]}`;
  if (p.typ === 'poti') return `${p.id} Poti ${fmtOhm(Number(p.eig.ohm ?? 10000) || 10000)}`;
  if (p.typ === 'taster') return `${p.id} Taster${p.eig.prellt ? ' (prellt)' : ''}`;
  if (p.typ === 'schalter') return `${p.id} Schalter`;
  if (p.typ === 'verteiler') return '';
  return p.id;
}

// ---------------------------------------------------------------- Platine

const X = (rx: number): number => BOARD.ox + BOARD.k * rx;
const Y = (ry: number): number => BOARD.oy + BOARD.k * ry;
const K = BOARD.k;

function chip(x: number, y: number, sz: number, t: string): string {
  let o = `<rect x="${f(x)}" y="${f(y)}" width="${f(sz)}" height="${f(sz)}" fill="#1f2327" rx="2"/>`;
  const st = sz / 9;
  for (let i = 1; i <= 8; i++) {
    o += `<rect x="${f(x + i * st - 1)}" y="${f(y - 4)}" width="2" height="4" fill="#b5b9bd"/><rect x="${f(x + i * st - 1)}" y="${f(y + sz)}" width="2" height="4" fill="#b5b9bd"/>`;
    o += `<rect x="${f(x - 4)}" y="${f(y + i * st - 1)}" width="4" height="2" fill="#b5b9bd"/><rect x="${f(x + sz)}" y="${f(y + i * st - 1)}" width="4" height="2" fill="#b5b9bd"/>`;
  }
  return o + `<circle cx="${f(x + 6)}" cy="${f(y + 6)}" r="2" fill="#3a3f45"/><text x="${f(x + sz / 2)}" y="${f(y + sz / 2 + 3)}" font-size="${sz < 50 ? 6 : 7}" text-anchor="middle" fill="#9ca3af">${t}</text>`;
}
function hdr(x: number, y: number, nx: number, ny: number, horizontal: boolean, jump = false): string {
  const p = 14 * K;
  let s = `<rect x="${f(x - 1)}" y="${f(y - 1)}" width="${f(nx * p + 2)}" height="${f(ny * p + 2)}" fill="#16181c"/>`;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) s += `<rect x="${f(x + i * p + 3)}" y="${f(y + j * p + 3)}" width="4.5" height="4.5" fill="#d4a72c"/>`;
  if (jump) s += `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.min(nx, 2) * p)}" height="${f(p * (horizontal ? 1 : 2))}" fill="#111" rx="1.5"/>`;
  return s;
}

/** Platine mit allen Stiften. `wiredOuter`: Außen-Stifte mit Draht (Beschriftung rückt nach oben). */
export function boardSvg(wiredOuter: Set<string>): string {
  const x0 = BOARD.ox, y0 = BOARD.oy, W = BOARD.w, H = BOARD.h;
  const o: string[] = [];
  o.push(`<path d="M${f(x0 + 8)},${y0} H${f(x0 + W - 8)} Q${f(x0 + W)},${y0} ${f(x0 + W)},${y0 + 8} V${f(y0 + H - 8)} Q${f(x0 + W)},${f(y0 + H)} ${f(x0 + W - 8)},${f(y0 + H)} H${f(X(445))} L${f(X(420))},${f(Y(708))} H${f(X(225))} L${f(X(200))},${f(y0 + H)} H${x0 + 8} Q${x0},${f(y0 + H)} ${x0},${f(y0 + H - 8)} V${y0 + 8} Q${x0},${y0} ${x0 + 8},${y0} Z" fill="#f2f3f1" stroke="#c8cbc6" stroke-width="1.5"/>`);
  o.push(`<line x1="${x0}" y1="${f(Y(207))}" x2="${f(x0 + W)}" y2="${f(Y(207))}" stroke="#c9ccc7" stroke-width="1"/>`);
  for (const [a, b] of [[150, 215], [232, 330], [345, 440], [455, 520]]) o.push(`<rect x="${f(X(a))}" y="${f(Y(203))}" width="${f(K * (b - a))}" height="4" rx="2" fill="#0f1522"/>`);
  for (let i = 0; i < 14; i++) o.push(`<path d="M${f(X(120 + i * 22))},${f(Y(230))} v${40 + (i % 3) * 12} l12,12 h${20 + i * 3}" fill="none" stroke="#e3e5e2" stroke-width="1.3"/>`);
  o.push(`<rect x="${f(X(365))}" y="${f(Y(-6))}" width="${f(K * 70)}" height="${f(K * 42)}" rx="3" fill="#b7bcc2" stroke="#7d848c"/><rect x="${f(X(378))}" y="${f(Y(4))}" width="${f(K * 44)}" height="${f(K * 14)}" rx="2" fill="#6b7280"/>`);
  o.push(`<text x="${f(X(442))}" y="${f(Y(44))}" font-size="6.5" fill="#1e3a8a">CN1 USB</text>`);
  o.push(chip(X(268), Y(82), K * 58, 'STM32F103'));
  o.push(hdr(X(16), Y(18), 1, 2, false), hdr(X(556), Y(18), 1, 2, false), hdr(X(185), Y(14), 1, 3, false, true), hdr(X(272), Y(12), 2, 1, true, true), hdr(X(70), Y(70), 1, 6, false));
  o.push(`<text x="${f(X(60))}" y="${f(Y(140))}" font-size="6.5" fill="#1e3a8a" transform="rotate(-90 ${f(X(60))} ${f(Y(140))})">SWD</text><text x="${f(X(16))}" y="${f(Y(80))}" font-size="6" fill="#1e3a8a">JP2</text><text x="${f(X(556))}" y="${f(Y(80))}" font-size="6" fill="#1e3a8a">JP3</text>`);
  o.push(`<rect x="${f(X(498))}" y="${f(Y(18))}" width="8" height="8" fill="#fde2e2" stroke="#c99"/><text x="${f(X(490))}" y="${f(Y(14))}" font-size="6" fill="#1e3a8a">LD1</text>`);
  for (let i = 0; i < 10; i++) o.push(`<rect x="${f(X(420 + i * 13))}" y="${f(Y(70 + (i % 2) * 6))}" width="6" height="3.5" fill="#c9a26b"/>`);
  for (const [rx, ry] of [[92, 236], [500, 242], [370, 676]]) o.push(`<circle cx="${f(X(rx))}" cy="${f(Y(ry))}" r="${f(K * 15)}" fill="#e0e2df"/><circle cx="${f(X(rx))}" cy="${f(Y(ry))}" r="${f(K * 10)}" fill="#0f1522"/>`);
  o.push(`<rect x="${f(X(196))}" y="${f(Y(218))}" width="${f(K * 56)}" height="${f(K * 56)}" rx="3" fill="#cfd2d6" stroke="#9aa0a6"/><circle class="ae-b1" cx="${f(X(224))}" cy="${f(Y(246))}" r="${f(K * 17)}" fill="#2563eb" stroke="#1e3a8a" stroke-width="1.5"/>`);
  o.push(`<rect x="${f(X(336))}" y="${f(Y(218))}" width="${f(K * 56)}" height="${f(K * 56)}" rx="3" fill="#cfd2d6" stroke="#9aa0a6"/><circle cx="${f(X(364))}" cy="${f(Y(246))}" r="${f(K * 17)}" fill="#4b5563" stroke="#222" stroke-width="1.5"/>`);
  o.push(`<text x="${f(X(215))}" y="${f(Y(292))}" font-size="7" fill="#1e3a8a">B1 USER</text><text x="${f(X(350))}" y="${f(Y(292))}" font-size="7" fill="#1e3a8a">B2 RESET</text>`);
  o.push(`<rect class="ae-ld4" x="${f(X(456))}" y="${f(Y(228))}" width="7" height="5" fill="#bfe8c9" stroke="#7a9"/><rect x="${f(X(440))}" y="${f(Y(228))}" width="7" height="5" fill="#bfe8c9" stroke="#7a9"/><text x="${f(X(452))}" y="${f(Y(222))}" font-size="6" fill="#1e3a8a">LD3 LD4</text>`);
  o.push(hdr(X(355), Y(304), 4, 2, true, true), `<text x="${f(X(355))}" y="${f(Y(352))}" font-size="6" fill="#1e3a8a">JP5 (5-V-Auswahl)</text>`);
  o.push(hdr(X(272), Y(325), 2, 1, true, true), `<text x="${f(X(272))}" y="${f(Y(360))}" font-size="6" fill="#1e3a8a">IDD JP6</text>`);
  o.push(`<rect x="${f(X(160))}" y="${f(Y(318))}" width="${f(K * 50)}" height="${f(K * 40)}" fill="#374151"/><rect x="${f(X(170))}" y="${f(Y(306))}" width="${f(K * 30)}" height="${f(K * 14)}" fill="#9ca3af"/>`);
  o.push(`<circle cx="${f(X(285))}" cy="${f(Y(405))}" r="${f(K * 22)}" fill="#3ba3db"/><text x="${f(X(285))}" y="${f(Y(409))}" font-size="6.5" fill="#fff" text-anchor="middle" font-weight="700">STM32</text>`);
  o.push(chip(X(252), Y(462), K * 80, 'STM32C031C6'), `<text x="${f(X(262))}" y="${f(Y(560))}" font-size="7" fill="#1e3a8a">LQFP48 · U7</text>`);
  o.push(`<text x="${f(X(392))}" y="${f(Y(520))}" font-size="${f(K * 58)}" font-style="italic" font-weight="900" fill="#1f6fb5" font-family="Arial Black,Inter,sans-serif">ST</text>`);
  o.push(`<rect x="${f(X(220))}" y="${f(Y(577))}" width="${f(K * 212)}" height="${f(K * 78)}" fill="#fff" stroke="#333" stroke-width=".8"/><text x="${f(X(326))}" y="${f(Y(612))}" font-size="10.5" font-weight="700" text-anchor="middle" fill="#111">NUCLEO-C031C6</text><text x="${f(X(326))}" y="${f(Y(632))}" font-size="7" text-anchor="middle" fill="#555">STM32 Nucleo-64</text>`);
  o.push(`<rect x="${f(X(205))}" y="${f(Y(662))}" width="${f(K * 76)}" height="${f(K * 26)}" fill="#1d4ed8"/><text x="${f(X(243))}" y="${f(Y(681))}" font-size="8" fill="#fff" text-anchor="middle" font-weight="700">MB1717C</text>`);
  for (const [xo, xi, lab] of [[COL.c7o, COL.c7i, 'CN7'], [COL.c10i, COL.c10o, 'CN10']] as const) {
    o.push(`<rect x="${f(Math.min(xo, xi) - 8)}" y="${f(rowY(1) - 9)}" width="${f(Math.abs(xi - xo) + 16)}" height="${18 * 18 + 18}" rx="1.5" fill="#16181c"/>`);
    o.push(`<text x="${f((xo + xi) / 2)}" y="${f(rowY(19) + 20)}" font-size="7" text-anchor="middle" fill="#1e3a8a">${lab}</text>`);
  }
  for (const [x, r0, n] of [[COL.al, 5, 8], [COL.al, 14, 6], [COL.ar, 2, 10], [COL.ar, 12, 8]] as const) o.push(`<rect x="${f(x - 8)}" y="${f(rowY(r0) - 9)}" width="16" height="${18 * (n - 1) + 18}" rx="1.5" fill="#0b0c0e"/>`);
  o.push(`<text x="${f(COL.al)}" y="${f(rowY(13) + 3)}" font-size="6.5" text-anchor="middle" fill="#1e3a8a">CN8</text><text x="${f(COL.al)}" y="${f(rowY(4) + 5)}" font-size="6.5" text-anchor="middle" fill="#1e3a8a">CN6</text>`);
  // Stifte (Morpho) und Buchsen (Arduino); data-pin für Mauszeiger-Hinweis
  const tip = (p: (typeof BOARD_PINS)[number]): string => {
    const where = `${p.header} Pin ${p.num}${p.header === 'CN7' || p.header === 'CN10' ? ' (ST morpho)' : ' (Arduino)'}`;
    if (p.signal === 'UNKLAR') return `${where}: nicht verwendbar – Belegung im Handbuch UM2953 unklar`;
    if (p.signal === 'NC') return `${where}: nicht angeschlossen`;
    const name = p.arduino ? `${p.signal} · ${p.arduino}` : p.signal;
    const also = BOARD_PINS.filter((q) => q.signal === p.signal && q.id !== p.id && isPortPin(p.signal)).map((q) => q.arduino ? `${q.header} ${q.arduino}` : q.id);
    return `${name} – ${where}${LOCKED[p.signal] ? ' – belegt: ' + LOCKED[p.signal] : ''}${also.length ? ' – auch an ' + also.join(', ') : ''}`;
  };
  for (const p of BOARD_PINS) {
    const lock = !!LOCKED[p.signal], dead = p.signal === 'NC' || p.signal === 'UNKLAR';
    if (p.header === 'CN7' || p.header === 'CN10') {
      o.push(`<rect class="ae-pin" data-pin="${p.id}" x="${f(p.x - 3.2)}" y="${f(p.y - 3.2)}" width="6.4" height="6.4" fill="${lock || dead ? '#8b8b8b' : '#d4a72c'}" stroke="#7a5c10" stroke-width=".6"><title>${tip(p)}</title></rect>`);
    } else {
      o.push(`<g class="ae-pin" data-pin="${p.id}"><title>${tip(p)}</title><rect x="${f(p.x - 3.4)}" y="${f(p.y - 3.4)}" width="6.8" height="6.8" fill="#2a2d33"/><rect x="${f(p.x - 1.6)}" y="${f(p.y - 1.6)}" width="3.2" height="3.2" fill="#8a7330"/></g>`);
      if (p.silk && p.signal !== 'NC') {
        const left = p.header === 'CN6' || p.header === 'CN8';
        o.push(`<text x="${f(left ? p.x + 11 : p.x - 11)}" y="${f(p.y + 2.5)}" font-size="7" ${left ? '' : 'text-anchor="end" '}fill="#1e3a8a">${p.silk}</text>`);
      }
    }
  }
  ['PD1', 'PD2', 'E5V', 'GND'].forEach((l, i) => o.push(`<text x="${f(COL.c7i + 9)}" y="${f(rowY(1 + i) + 2.5)}" font-size="6.5" fill="#6b7280">${i === 1 ? '?' : l}</text>`));
  o.push(`<text x="${f(COL.c10i - 9)}" y="${f(rowY(1) + 2.5)}" font-size="6.5" text-anchor="end" fill="#6b7280">PD3</text>`);
  // Außenbeschriftung der Morpho-Außenreihen
  for (const p of BOARD_PINS) {
    const outerL = p.header === 'CN7' && p.num % 2 === 1, outerR = p.header === 'CN10' && p.num % 2 === 0;
    if (!outerL && !outerR) continue;
    let l = p.signal === 'UNKLAR' ? '? (unklar)' : p.signal;
    let c = l === 'NC' ? '#7d8aa3' : l === 'VDD' ? '#f87171' : l === 'GND' || l === 'AGND' ? '#9ca3af' : '#cbd5e1';
    if (LOCKED[p.signal]) { l = '🔒 ' + l; c = '#8b93a3'; }
    if (p.signal === 'UNKLAR') c = '#7d8aa3';
    const wired = wiredOuter.has(p.id);
    if (outerL) o.push(`<text x="${x0 - 8}" y="${f(p.y + (wired ? -4 : 3))}" font-size="${wired ? 7.5 : 8.5}" text-anchor="end" fill="${c}" font-weight="${wired ? 700 : 400}">${l}</text>`);
    else o.push(`<text x="${f(x0 + W + 8)}" y="${f(p.y + (wired ? -4 : 3))}" font-size="${wired ? 7.5 : 8.5}" fill="${c}" font-weight="${wired ? 700 : 400}">${l}</text>`);
  }
  return o.join('');
}

// ---------------------------------------------------------------- Zeichenpaket

export interface RenderPart { id: string; idx: number; typ: PartType; transform: string; svg: string; label: string; lx: number; ly: number; box: [number, number, number, number] }
export interface RenderWire { points: Array<[number, number]>; color: string; node: string }
export interface AufbauRender { width: number; height: number; defs: string; board: string; parts: RenderPart[]; wires: RenderWire[]; pins: Record<string, [number, number]> }

const WIRE_COL: Record<string, string> = {
  schwarz: '#111827', rot: '#dc2626', gruen: '#22c55e', grün: '#22c55e', gelb: '#eab308', blau: '#3b82f6', orange: '#f59e0b',
  weiss: '#e5e7eb', weiß: '#e5e7eb', violett: '#a855f7', lila: '#a855f7', pink: '#e879f9', grau: '#9ca3af', braun: '#92400e', tuerkis: '#06b6d4', türkis: '#06b6d4',
};

/** Weltkoordinaten eines Bauteil-Anschlusses */
function placePin(p: AufbauPart, a: Art, px: number, py: number): [number, number] {
  const k = a.scale, cx = a.w / 2, cy = a.h / 2;
  const dx = px - cx, dy = py - cy;
  const r = (p.drehung * Math.PI) / 180;
  const rx = dx * Math.cos(r) - dy * Math.sin(r), ry = dx * Math.sin(r) + dy * Math.cos(r);
  return [p.x + k * (cx + rx), p.y + k * (cy + ry)];
}

export function renderAufbau(cfg: AufbauConfig): AufbauRender {
  const pins: Record<string, [number, number]> = {};
  const parts: RenderPart[] = [];
  const rails: Array<{ id: string; x1: number; x2: number; yMinus: number; yPlus: number }> = [];
  cfg.bauteile.forEach((p, idx) => {
    const a = artFor(p);
    const transform = `translate(${f(p.x)},${f(p.y)}) scale(${a.scale})${p.drehung ? ` rotate(${p.drehung} ${f(a.w / 2)} ${f(a.h / 2)})` : ''}`;
    for (const [name, [px, py]] of Object.entries(a.pins)) pins[p.id + ':' + name] = placePin(p, a, px, py);
    const corners = [[0, 0], [a.w, 0], [0, a.h], [a.w, a.h]].map(([x, y]) => placePin(p, a, x, y));
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    const box: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (p.typ === 'verteiler') rails.push({ id: p.id, x1: p.x + 22, x2: p.x + a.w - 10, yMinus: p.y + 14, yPlus: p.y + 34 });
    parts.push({ id: p.id, idx, typ: p.typ, transform, svg: a.svg, label: partLabel(p), lx: (box[0] + box[2]) / 2, ly: box[1] - 7, box });
  });
  for (const bp of BOARD_PINS) pins['Platine:' + bp.id] = [bp.x, bp.y];
  const endpoint = (t: string, toward: [number, number] | null): [number, number] => {
    const k = t.indexOf(':');
    const who = t.slice(0, k), pin = t.slice(k + 1);
    if (who.toLowerCase() === 'platine') { const bp = findBoardPin(pin)!; return [bp.x, bp.y]; }
    const r = rails.find((x) => x.id === who);
    if (r) {
      const x = toward ? Math.min(r.x2, Math.max(r.x1, toward[0])) : r.x1;
      return [x, pin === '-' ? r.yMinus : r.yPlus];
    }
    return pins[t] ?? [0, 0];
  };
  const wires: RenderWire[] = cfg.draehte.map((w) => {
    const mid = w.punkte;
    const aGuess = endpoint(w.from, mid[0] ?? null);
    const bGuess = endpoint(w.to, mid.length ? mid[mid.length - 1] : aGuess);
    const a = endpoint(w.from, mid[0] ?? bGuess);
    const b = bGuess;
    const pts: Array<[number, number]> = mid.length ? [a, ...mid, b] : a[0] === b[0] || a[1] === b[1] ? [a, b] : [a, [b[0], a[1]], b];
    const fromBoard = w.from.toLowerCase().startsWith('platine:') ? findBoardPin(w.from.slice(8)) : undefined;
    const toBoard = w.to.toLowerCase().startsWith('platine:') ? findBoardPin(w.to.slice(8)) : undefined;
    const sig = fromBoard?.signal ?? toBoard?.signal;
    const ends = [w.from, w.to];
    const auto = sig === 'GND' || sig === 'AGND' || ends.some((t) => /:-$/.test(t)) ? '#111827' : sig === '3V3' || sig === '5V' || ends.some((t) => /:\+$/.test(t)) ? '#dc2626' : '#22c55e';
    const key = w.farbe.toLowerCase().trim();
    return { points: pts, color: WIRE_COL[key] ?? (/^#[0-9a-f]{6}$/i.test(key) ? key : auto), node: terminalNode(w.from) };
  });
  // Außenreihen mit Draht (Beschriftung rückt hoch)
  const wiredOuter = new Set<string>();
  for (const w of cfg.draehte) for (const t of [w.from, w.to]) {
    if (!t.toLowerCase().startsWith('platine:')) continue;
    const bp = findBoardPin(t.slice(8))!;
    if ((bp.header === 'CN7' && bp.num % 2 === 1) || (bp.header === 'CN10' && bp.num % 2 === 0)) wiredOuter.add(bp.id);
    else if (isPortPin(bp.signal)) {
      // Draht an der Arduino-Buchse: gleiche Außenreihe nicht verschieben
    }
  }
  let maxX = 1010, maxY = 740;
  for (const p of parts) { maxX = Math.max(maxX, p.box[2] + 30); maxY = Math.max(maxY, p.box[3] + 30); }
  for (const w of wires) for (const [x, y] of w.points) { maxX = Math.max(maxX, x + 30); maxY = Math.max(maxY, y + 30); }
  return { width: Math.ceil(maxX), height: Math.ceil(maxY), defs: ART_DEFS, board: boardSvg(wiredOuter), parts, wires, pins };
}

/** Bauteil-Vorschau für die Bibliothek (Stufe 0.17.x) */
export function partThumb(typ: PartType): string {
  const fake: AufbauPart = { id: 'T', typ, x: 0, y: 0, drehung: 0, eig: typ === 'led' ? { farbe: 'rot' } : {} };
  return artFor(fake).svg;
}

export { PART_PINS };
