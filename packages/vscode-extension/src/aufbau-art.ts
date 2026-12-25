/**
 * Zeichnungen für „Eigener Aufbau“ (seit 0.17.0): NUCLEO-C031C6 als Draufsicht nach UM2953 und die Bauteile
 * der Bibliothek. Läuft in der Erweiterung (nicht im Webview): Aus der Aufbau-Datei entsteht ein fertiges
 * Zeichenpaket (`AufbauRender`), das das Webview nur einsetzt und nach dem Snapshot einfärbt.
 *
 * Bewegliche Teile tragen Klassen, die das Webview ändert: `ae-glow` (Leuchten, opacity), `ae-dome` (LED-Kuppel,
 * opacity), `ae-cap` (Tasterkappe gedrückt), `ae-ptr` (Poti-Zeiger, rotate), `ae-sl` (Schieber, translate).
 * Entwurf der Zeichnungen: Projekt-Docs `claude/steckbrett/p2-bauteile.py`, `nucleo-platine.py`.
 */
import { T, getLang } from './i18n.ts';
import { EN } from './i18n/en/index.ts';
import { BOARD, BOARD_PINS, COL, GRID, LOCKED, findBoardPin, isPortPin, rowY } from './scenes/nucleo-board.ts';
import { PART_PINS, PART_NAMES, PART_TYPES, terminalNode, type AufbauConfig, type AufbauPart, type PartType } from './scenes/aufbau-model.ts';
import { artFor, partLabel, partThumb, PART_DEFS, type Art } from './aufbau-parts.ts';
export { partLabel };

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
<linearGradient id="ae-btnm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f3f5"/><stop offset=".45" stop-color="#c3c8ce"/><stop offset="1" stop-color="#8a9099"/></linearGradient>
<radialGradient id="ae-btnb" cx=".38" cy=".33" r=".78"><stop offset="0" stop-color="#7fb6ff"/><stop offset=".55" stop-color="#2563eb"/><stop offset="1" stop-color="#1636a0"/></radialGradient>
<radialGradient id="ae-btnk" cx=".38" cy=".33" r=".78"><stop offset="0" stop-color="#6b7079"/><stop offset=".55" stop-color="#2a2d33"/><stop offset="1" stop-color="#0c0d10"/></radialGradient>
${PART_DEFS}
<pattern id="ae-grid" x="-9" y="-9" width="18" height="18" patternUnits="userSpaceOnUse"><circle class="ae-dot" cx="9" cy="9" r="1.1" fill="#2c3850"/></pattern>`;

// Bauteile: aufbau-parts.ts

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
  // Taster B1 (blau, USER) und B2 (schwarz, RESET): Metallgehäuse 6×6 mm mit Lötbeinen, Ring, gewölbte Kappe (seit 0.17.6)
  const tact = (cx: number, cy: number, cls: string, cap: string, label: string): string => {
    const s = K * 56, h = s / 2, r1 = K * 21, r2 = K * 16.5;
    const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => `<rect x="${f(cx + dx * (h + 2.5) - 2.5)}" y="${f(cy + dy * (h - 7) - 2)}" width="5" height="4" rx=".8" fill="#b9bec4" stroke="#7d848c" stroke-width=".5"/>`).join('');
    return `<g class="${cls}" cursor="pointer">${legs}`
      + `<rect x="${f(cx - h + 1)}" y="${f(cy - h + 2)}" width="${f(s)}" height="${f(s)}" rx="3.5" fill="#000" opacity=".22"/>`
      + `<rect x="${f(cx - h)}" y="${f(cy - h)}" width="${f(s)}" height="${f(s)}" rx="3.5" fill="url(#ae-btnm)" stroke="#7d848c" stroke-width=".8"/>`
      + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => `<circle cx="${f(cx + dx * (h - 4))}" cy="${f(cy + dy * (h - 4))}" r="1.6" fill="#8a9099"/>`).join('')
      + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r1)}" fill="#16181c"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r1 - 1.4)}" fill="none" stroke="#3a3e45" stroke-width="1"/>`
      + `<g class="ae-bcap" data-cx="${f(cx)}" data-cy="${f(cy)}"><circle cx="${f(cx)}" cy="${f(cy + 1)}" r="${f(r2)}" fill="#000" opacity=".35"/>`
      + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r2)}" fill="url(#${cap})"/>`
      + `<ellipse class="ae-bhl" cx="${f(cx - r2 * 0.32)}" cy="${f(cy - r2 * 0.38)}" rx="${f(r2 * 0.42)}" ry="${f(r2 * 0.24)}" fill="#fff" opacity=".45" transform="rotate(-30 ${f(cx - r2 * 0.32)} ${f(cy - r2 * 0.38)})"/></g>`
      + `<circle class="ae-bdown" cx="${f(cx)}" cy="${f(cy)}" r="${f(r2)}" fill="#000" opacity="0"/></g>`
      + `<rect x="${f(cx - 22)}" y="${f(cy + h + 5)}" width="44" height="11" rx="3" fill="#e7eaee" stroke="#c3c8ce" stroke-width=".6"/>`
      + `<text x="${f(cx)}" y="${f(cy + h + 13.2)}" font-size="7" font-weight="700" text-anchor="middle" fill="#1e3a8a">${label}</text>`;
  };
  o.push(tact(X(224), Y(246), 'ae-b1', 'ae-btnb', 'B1 USER'), tact(X(364), Y(246), 'ae-b2', 'ae-btnk', 'B2 RESET'));
  { // seit 0.18.0: USER-LED LD4 (PA5) so deutlich wie B1/B2 – Gehäuse, Leuchtschein, Schild „LD4 USER“; LD3 klein daneben
    const lx = X(456), ly = Y(228);
    o.push(`<rect x="${f(X(436))}" y="${f(ly + 1)}" width="6" height="4" fill="#fde2e2" stroke="#c99" stroke-width=".6"/><text x="${f(X(436) + 3)}" y="${f(ly - 3)}" font-size="5.5" text-anchor="middle" fill="#1e3a8a">LD3</text>`);
    o.push(`<circle class="ae-ld4-glow" cx="${f(lx + 5)}" cy="${f(ly + 3.5)}" r="13" fill="#22c55e" opacity="0"/>`);
    o.push(`<rect x="${f(lx - 2)}" y="${f(ly - 1.5)}" width="14" height="10" rx="1.5" fill="#d1d5db" stroke="#6b7280" stroke-width=".6"/>`);
    o.push(`<rect class="ae-ld4" x="${f(lx + 1)}" y="${f(ly + 1)}" width="8" height="5" rx="1" fill="#14532d" stroke="#166534" stroke-width=".5"/>`);
    o.push(`<rect x="${f(lx - 9)}" y="${f(ly + 11)}" width="28" height="9" rx="2" fill="#fff" stroke="#cbd5e1" stroke-width=".6"/><text x="${f(lx + 5)}" y="${f(ly + 17.5)}" font-size="6.2" font-weight="700" text-anchor="middle" fill="#1e3a8a">LD4 USER</text>`);
  }
  o.push(hdr(X(355), Y(304), 4, 2, true, true), `<text x="${f(X(355))}" y="${f(Y(352))}" font-size="6" fill="#1e3a8a">${T('JP5 (5-V-Auswahl)')}</text>`);
  o.push(hdr(X(272), Y(325), 2, 1, true, true), `<text x="${f(X(272))}" y="${f(Y(360))}" font-size="6" fill="#1e3a8a">IDD JP6</text>`);
  o.push(`<rect x="${f(X(160))}" y="${f(Y(318))}" width="${f(K * 50)}" height="${f(K * 40)}" fill="#374151"/><rect x="${f(X(170))}" y="${f(Y(306))}" width="${f(K * 30)}" height="${f(K * 14)}" fill="#9ca3af"/>`);
  o.push(`<circle cx="${f(X(285))}" cy="${f(Y(405))}" r="${f(K * 22)}" fill="#d7dad6" stroke="#c3c7c1" stroke-width=".8"/>`); // seit 0.18.2 neutral grau, ohne Markenschrift
  o.push(chip(X(252), Y(462), K * 80, 'STM32C031C6'), `<text x="${f(X(262))}" y="${f(Y(560))}" font-size="7" fill="#1e3a8a">LQFP48 · U7</text>`);
  // seit 0.18.2: kein nachgebildetes Hersteller-Logo mehr (Markenrecht); Name steht als normaler Text im weißen Feld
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
    if (p.signal === 'UNKLAR') return T('{0}: nicht verwendbar – Belegung im Handbuch UM2953 unklar', where);
    if (p.signal === 'NC') return T('{0}: nicht angeschlossen', where);
    const name = p.arduino ? `${p.signal} · ${p.arduino}` : p.signal;
    const also = BOARD_PINS.filter((q) => q.signal === p.signal && q.id !== p.id && isPortPin(p.signal)).map((q) => q.arduino ? `${q.header} ${q.arduino}` : q.id);
    // A4/A5: Werkseinstellung SB8/SB9 ein, SB7/SB10 aus → PA11/PA12 (ADC); umgelötet wären es PB9/PB8 (I2C), UM2953 Tab. 10/11
    const sb = p.header === 'CN8' && (p.num === 5 || p.num === 6) ? T(' – ab Werk {0} (ADC); nach Umlöten von SB7–SB10 wäre es {1}', p.signal, p.num === 5 ? 'PB9 (SDA)' : 'PB8 (SCL)') : '';
    return `${name} – ${where}${LOCKED[p.signal] ? T(' – belegt: {0}', T(LOCKED[p.signal])) : ''}${also.length ? T(' – auch an {0}', also.join(', ')) : ''}${sb}`;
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
  // Innenreihen der Morpho-Leisten (seit 0.18.2 alle Stifte beschriftet): zwischen Stift und Arduino-Buchse, zur Platinenmitte hin
  for (const p of BOARD_PINS) {
    const inL = p.header === 'CN7' && p.num % 2 === 0, inR = p.header === 'CN10' && p.num % 2 === 1;
    if (!inL && !inR) continue;
    const l = p.signal === 'UNKLAR' ? '?' : p.signal;
    const k = l === 'NC' || l === '?' ? 'ae-i-nc' : isPortPin(p.signal) ? 'ae-i' : 'ae-i-pwr';
    const c = k === 'ae-i' ? '#1f2937' : k === 'ae-i-nc' ? '#9ca3af' : '#6b7280';
    o.push(`<text class="${k}" x="${f(inL ? COL.c7i + 10 : COL.c10i - 10)}" y="${f(p.y + 2)}" font-size="${l.length > 4 ? 4.6 : 5.6}" ${inL ? '' : 'text-anchor="end" '}fill="${c}"${k === 'ae-i' ? ' font-weight="600"' : ''}>${l}</text>`);
  }
  // Außenbeschriftung der Morpho-Außenreihen
  for (const p of BOARD_PINS) {
    const outerL = p.header === 'CN7' && p.num % 2 === 1, outerR = p.header === 'CN10' && p.num % 2 === 0;
    if (!outerL && !outerR) continue;
    let l = p.signal === 'UNKLAR' ? T('? (unklar)') : p.signal;
    // Farben für die dunkle Fläche; im hellen Theme setzt CSS (Klassen ae-o-…) dunkle Töne (seit 0.18.0)
    let c = l === 'NC' ? '#7d8aa3' : l === 'VDD' ? '#f87171' : l === 'GND' || l === 'AGND' ? '#9ca3af' : '#cbd5e1';
    let k = l === 'NC' ? 'ae-o-nc' : l === 'VDD' ? 'ae-o-vdd' : l === 'GND' || l === 'AGND' ? 'ae-o-gnd' : 'ae-o';
    if (LOCKED[p.signal]) { l = '🔒 ' + l; c = '#8b93a3'; k = 'ae-o-nc'; }
    if (p.signal === 'UNKLAR') { c = '#7d8aa3'; k = 'ae-o-nc'; }
    const wired = wiredOuter.has(p.id);
    if (outerL) o.push(`<text class="${k}" x="${x0 - 8}" y="${f(p.y + (wired ? -4 : 3))}" font-size="${wired ? 8 : 9}" text-anchor="end" fill="${c}" font-weight="${wired ? 700 : 400}">${l}</text>`);
    else o.push(`<text class="${k}" x="${f(x0 + W + 8)}" y="${f(p.y + (wired ? -4 : 3))}" font-size="${wired ? 8 : 9}" fill="${c}" font-weight="${wired ? 700 : 400}">${l}</text>`);
  }
  return o.join('');
}

// ---------------------------------------------------------------- Zeichenpaket

export interface RenderPart { id: string; idx: number; typ: PartType; transform: string; svg: string; label: string; lx: number; ly: number; box: [number, number, number, number]; bez?: boolean }
export interface RenderWire { points: Array<[number, number]>; color: string; node: string; hidden: boolean }
export interface RenderText { text: string; x: number; y: number; size: number; color: string }
export interface AufbauRender { width: number; height: number; defs: string; board: string; parts: RenderPart[]; wires: RenderWire[]; texts: RenderText[]; pins: Record<string, [number, number]>;
  /** Platinen-Anschlüsse, an die kein Draht darf (Konsole, Debug, NC, unklar) – für den Editor */
  blocked: string[] }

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

/**
 * Seit 0.18.0: Bauteil so verschieben, dass sein erster Anschluss (beim Steckbrett das Loch o-1) auf dem Panelraster
 * (GRID = 18) liegt. Alle Anschlüsse eines Bauteils haben Abstände in ganzen Rastern, also liegen dann alle auf dem Raster
 * – auch nach Drehen. Der Editor rastet beim Absetzen genauso ein (aePlace in aufbauview.ts); alte Dateien werden beim
 * Zeichnen eingerastet.
 */
export function gridAlign(p: AufbauPart, a: Art = artFor(p)): AufbauPart {
  const first = Object.values(a.pins)[0];
  if (!first) return p;
  const [x, y] = placePin(p, a, first[0], first[1]);
  const dx = Math.round(x / GRID) * GRID - x, dy = Math.round(y / GRID) * GRID - y;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return p;
  return { ...p, x: p.x + dx, y: p.y + dy };
}

/** Knickpunkt neben einem Anschluss, der fast (< 1/2 Raster) auf gleicher Höhe/Linie liegt, genau ausrichten */
function alignNear(pts: Array<[number, number]>, end: 0 | 1): void {
  if (pts.length < 3) return;
  const e = end === 0 ? 0 : pts.length - 1, q = end === 0 ? 1 : pts.length - 2, r = end === 0 ? 2 : pts.length - 3;
  const P = pts[e], Q = pts[q], N = pts[r];
  const dy = Math.abs(Q[1] - P[1]), dx = Math.abs(Q[0] - P[0]);
  if (dy > 0.01 && dy < GRID / 2 && dy <= dx) { const old = Q[1]; pts[q] = [Q[0], P[1]]; if (r !== e && Math.abs(N[1] - old) < 0.01) pts[r] = [N[0], P[1]]; }
  else if (dx > 0.01 && dx < GRID / 2) { const old = Q[0]; pts[q] = [P[0], Q[1]]; if (r !== e && Math.abs(N[0] - old) < 0.01) pts[r] = [P[0], N[1]]; }
}

export function renderAufbau(cfg: AufbauConfig): AufbauRender {
  cfg = { ...cfg, bauteile: cfg.bauteile.map((p) => gridAlign(p)) };
  const pins: Record<string, [number, number]> = {};
  const parts: RenderPart[] = [];
  const rails: Array<{ id: string; x1: number; x2: number; yMinus: number; yPlus: number }> = [];
  cfg.bauteile.forEach((p, idx) => {
    const a = artFor(p);
    const transform = `translate(${f(p.x)},${f(p.y)}) scale(${a.scale})${p.drehung ? ` rotate(${p.drehung} ${f(a.w / 2)} ${f(a.h / 2)})` : ''}`;
    for (const [name, [px, py]] of Object.entries(a.pins)) pins[p.id + ':' + name] = placePin(p, a, px, py);
    const [e0, e1, e2, e3] = a.ext ?? [0, 0, a.w, a.h];
    const corners = [[e0, e1], [e2, e1], [e0, e3], [e2, e3]].map(([x, y]) => placePin(p, a, x, y));
    // Seit 0.18.0 gehören die Beinchen zur Box (z. B. LED-Balken, 7-Segment, LCD): die Bezeichnung steht darüber, nie darauf
    if (p.typ !== 'steckbrett' && p.typ !== 'verteiler') for (const [px, py] of Object.values(a.pins)) corners.push(placePin(p, a, px, py));
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    const box: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    if (p.typ === 'verteiler') rails.push({ id: p.id, x1: p.x + 22, x2: p.x + a.w - 10, yMinus: p.y + 14, yPlus: p.y + 32 });
    parts.push({ id: p.id, idx, typ: p.typ, transform, svg: a.svg, label: partLabel(p), lx: (box[0] + box[2]) / 2 + (p.bez ? p.bez[0] : 0), ly: box[1] - 7 + (p.bez ? p.bez[1] : 0), box, bez: !!p.bez });
  });
  for (const bp of BOARD_PINS) pins['Platine:' + bp.id] = [bp.x, bp.y];
  const blocked = BOARD_PINS.filter((bp) => LOCKED[bp.signal] || bp.signal === 'NC' || bp.signal === 'UNKLAR').map((bp) => 'Platine:' + bp.id);
  const endpoint = (t: string, toward: [number, number] | null): [number, number] => {
    const k = t.indexOf(':');
    const who = t.slice(0, k), pin = t.slice(k + 1);
    if (who.toLowerCase() === 'platine') { const bp = findBoardPin(pin)!; return [bp.x, bp.y]; }
    const r = rails.find((x) => x.id === who);
    if (r) {
      // auf das nächste Loch der Schiene (Raster 18 px ab x1 + 6) einrasten
      const h0 = r.x1 + 6, hN = h0 + Math.floor((r.x2 - h0 - 0.01) / 18) * 18;
      const tx = toward ? toward[0] : h0;
      const x = Math.min(hN, Math.max(h0, h0 + Math.round((tx - h0) / 18) * 18));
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
    let pts: Array<[number, number]> = mid.length ? [a, ...mid.map((q) => [q[0], q[1]] as [number, number])] .concat([b]) : Math.abs(a[0] - b[0]) < 0.01 || Math.abs(a[1] - b[1]) < 0.01 ? [a, b] : [a, [b[0], a[1]], b];
    alignNear(pts, 0); alignNear(pts, 1);
    // Ende an einer Schiene: senkrecht ins Loch, kleiner Versatz zum Einrasten oben am vorigen Punkt
    const isRail = (t: string): boolean => rails.some((r) => r.id === t.slice(0, t.indexOf(':')));
    if (isRail(w.to) && pts.length >= 2) {
      const e = pts[pts.length - 1], q = pts[pts.length - 2];
      if (Math.abs(q[0] - e[0]) > 0.5 && Math.abs(q[0] - e[0]) < 18) pts = [...pts.slice(0, -1), [e[0], q[1]], e];
    }
    if (isRail(w.from) && pts.length >= 2) {
      const e = pts[0], q = pts[1];
      if (Math.abs(q[0] - e[0]) > 0.5 && Math.abs(q[0] - e[0]) < 18) pts = [e, [e[0], q[1]], ...pts.slice(1)];
    }
    const fromBoard = w.from.toLowerCase().startsWith('platine:') ? findBoardPin(w.from.slice(8)) : undefined;
    const toBoard = w.to.toLowerCase().startsWith('platine:') ? findBoardPin(w.to.slice(8)) : undefined;
    const sig = fromBoard?.signal ?? toBoard?.signal;
    const ends = [w.from, w.to];
    const auto = sig === 'GND' || sig === 'AGND' || ends.some((t) => /:-$/.test(t)) ? '#111827' : sig === '3V3' || sig === '5V' || ends.some((t) => /:\+$/.test(t)) ? '#dc2626' : '#22c55e';
    const key = w.farbe.toLowerCase().trim();
    return { points: pts, color: WIRE_COL[key] ?? (/^#[0-9a-f]{6}$/i.test(key) ? key : auto), node: terminalNode(w.from, cfg.bauteile), hidden: key === 'keine' };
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
  const texts = cfg.texte.map((t) => ({ text: t.text, x: t.x, y: t.y, size: t.groesse, color: t.farbe }));
  for (const t of texts) { maxX = Math.max(maxX, t.x + t.text.length * t.size * 0.6 + 20); maxY = Math.max(maxY, t.y + 20); }
  return { width: Math.ceil(maxX), height: Math.ceil(maxY), defs: ART_DEFS, board: boardSvg(wiredOuter), parts, wires, texts, pins, blocked };
}

/** Bibliothek für den Editor: je Typ Zeichnung, Größe auf der Fläche und Anschlüsse */
export interface LibEntry { typ: PartType; name: string; /** Name in der anderen Sprache (Suche) */ alt: string; group: string; svg: string; w: number; h: number; scale: number; pins: Record<string, [number, number]> }
const GROUPS: Array<[string, PartType[]]> = [
  ['Grundlagen', ['widerstand', 'led', 'rgb-led', 'taster', 'schalter', 'dip8', 'poti', 'drehgeber', 'tastatur', 'kondensator', 'spule', 'diode', 'bc547']],
  ['Versorgung', ['verteiler', 'steckbrett']],
  ['Sensoren', ['ldr', 'bh1750', 'tmp36', 'ntc', 'lm75', 'reed', 'endschalter', 'gabel', 'pir', 'ultraschall', 'rfid']],
  ['Aktoren', ['summer', 'servo', 'relais', 'motor', 'drv8833', 'schrittmotor']],
  ['Anzeigen', ['siebenseg', 'ledbalken', 'max7219']],
  ['Logik', ['hc00', 'hc08', 'hc32', 'hc86', 'hc14', 'hc74']],
  ['Bausteine', ['tlc555', 'hc595', 'hc165', 'mcp3008', 'hct125', 'pcf8574', 'lcd1602', 'ds3231', 'at24c02', 'wlan']],
];
export function library(): LibEntry[] {
  const out: LibEntry[] = [];
  for (const [group, types] of GROUPS) for (const typ of types) {
    const a: Art = partThumb(typ);
    out.push({ typ, name: T(PART_NAMES[typ]), alt: getLang() === 'en' ? PART_NAMES[typ] : EN[PART_NAMES[typ]] ?? '', group: T(group), svg: a.svg, w: a.w, h: a.h, scale: a.scale, pins: typ === 'steckbrett' ? {} : a.pins });
  }
  return out;
}
export { PART_PINS, PART_TYPES };
