/**
 * Zeichnungen der Eingabe-Bauteile (seit 0.22.0): DIP-Schalter 8-fach, Endschalter, Gabellichtschranke,
 * Bewegungsmelder HC-SR501, Drehgeber KY-040, Ultraschallsensor HC-SR04P. Maßstab wie in aufbau-parts.ts:
 * 12 Einheiten × 1,5 = 18 px = 1 Raster. Bewegliche Teile: `ae-sl` (Schieber, data-k = Nummer), `ae-lever`
 * (Hebel), `ae-mag` (Blende bzw. Person), `ae-relon` (Modul-LED), `ae-ptr` (Drehknopf), `ae-obst`/`ae-obarr` (Hindernis, Pfeil), `ae-hit` (Klickfläche).
 */
import type { Art } from './aufbau-parts.ts';

const f = (x: number): string => (Math.round(x * 100) / 100).toString();
const leadv = (x: number, y1: number, y2: number, w = 2.2): string => `<rect x="${f(x - w / 2)}" y="${f(y1)}" width="${w}" height="${f(y2 - y1)}" fill="url(#ae-lead)" rx="${w / 2}"/>`;
export const lab = (x: number, y: number, t: string, size = 5, fill = '#9aa7bd'): string => `<text x="${f(x)}" y="${f(y)}" font-size="${size}" fill="${fill}" text-anchor="middle">${t}</text>`;
export const hole = (x: number, y: number, r = 3): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="#0f1522" stroke="#c9b26a" stroke-width=".8"/>`;
/** Stiftleiste nach unten: Beine ab `y`, Namen auf der Platine über den Stiften */
export function header(x0: number, y: number, names: string[], len = 12): { svg: string; pins: Record<string, [number, number]> } {
  let svg = `<rect x="${x0 - 6}" y="${y - 7}" width="${names.length * 12}" height="8" rx="1" fill="#16181c"/>`;
  const pins: Record<string, [number, number]> = {};
  names.forEach((n, i) => {
    const x = x0 + i * 12;
    svg += leadv(x, y - 4, y + len) + lab(x, y - 9.5, n, n.length > 3 ? 3.9 : 4.6, '#f1f5f9');
    pins[n] = [x, y + len];
  });
  return { svg, pins };
}

/** DIP-Schalter 8-fach (DIP-16): Schalter n verbindet Pin n (unten) mit Pin 17 − n (oben); ON = oben */
export function dipswitch(on = 0): Art {
  let s = '';
  const pins: Record<string, [number, number]> = {};
  for (let i = 0; i < 8; i++) {
    const x = 4 + i * 12;
    s += leadv(x, 34, 42, 4) + leadv(x, -6, 2, 4);
    pins[String(i + 1)] = [x, 42]; pins[String(16 - i)] = [x, -6];
  }
  s += '<rect x="-4" y="1" width="100" height="34" rx="2" fill="#c62828"/><rect x="-4" y="1" width="100" height="34" rx="2" fill="url(#ae-shade)" opacity=".5"/>';
  s += '<text x="-1.5" y="7.4" font-size="5" fill="#fff" font-weight="700">ON</text>';
  for (let i = 0; i < 8; i++) {
    const x = 4 + i * 12;
    s += `<rect x="${x - 3.4}" y="9" width="6.8" height="17" rx="1" fill="#4a0d0d"/>`;
    s += `<g class="ae-sl" data-k="${i + 1}"${(on >> i) & 1 ? ' transform="translate(0,-8.4)"' : ''}><rect x="${x - 2.8}" y="18" width="5.6" height="7.4" rx="1" fill="#f4f5f6"/><line x1="${x - 1.6}" y1="21.7" x2="${x + 1.6}" y2="21.7" stroke="#b9bcc1"/></g>`;
    s += lab(x, 32.4, String(i + 1), 5.4, '#fff') + lab(x, 50, String(i + 1), 4.8) + lab(x, -10, String(16 - i), 4.8);
  }
  // Klickflächen, größer als die Schieber
  for (let i = 0; i < 8; i++) s += `<rect class="ae-hit" data-k="${i + 1}" x="${-2 + i * 12}" y="1" width="12" height="34" fill="#000" fill-opacity="0"/>`;
  return { svg: s, w: 92, h: 42, pins, scale: 1.5, ext: [-6, -17, 98, 53] };
}

/** Endschalter mit Rollenhebel (Umschalter): COM–NC in Ruhe, COM–NO betätigt */
export function limitswitch(on = false): Art {
  let s = [14, 38, 62].map((x) => `<rect x="${x - 2.5}" y="50" width="5" height="12" fill="url(#ae-lead)"/>` + leadv(x, 60, 68)).join('');
  s += '<rect x="34" y="19" width="6" height="5" rx="1.5" fill="#c62828"/>';
  s += '<rect x="2" y="23" width="72" height="29" rx="2.5" fill="#24272c"/><rect x="2" y="23" width="72" height="29" rx="2.5" fill="url(#ae-shade)" opacity=".5"/>';
  s += '<circle cx="14" cy="44" r="3.6" fill="#0d0e10"/><circle cx="62" cy="31" r="3.6" fill="#0d0e10"/>';
  s += `<g class="ae-lever"${on ? ' transform="rotate(10 8 22)"' : ''}>` + '<path d="M8,23 L66,8" stroke="#8f969e" stroke-width="2.6" stroke-linecap="round"/><path d="M8,22.4 L66,7.4" stroke="#e3e6e9" stroke-width="1" stroke-linecap="round"/><circle cx="67" cy="5" r="5.4" fill="#e9eaec" stroke="#8f969e"/><circle cx="67" cy="5" r="1.6" fill="#6b7280"/></g>';
  s += lab(14, 49.4, 'COM', 5, '#cbd5e1') + lab(38, 49.4, 'NO', 5, '#cbd5e1') + lab(62, 49.4, 'NC', 5, '#cbd5e1');
  return { svg: s, w: 76, h: 68, pins: { COM: [14, 68], NO: [38, 68], NC: [62, 68] }, scale: 1.5 };
}

/** Gabellichtschranke als Modul mit Komparator LM393 */
export function lightgate(): Art {
  const h = header(24, 76, ['VCC', 'GND', 'DO']);
  let s = '<rect x="0" y="22" width="72" height="54" rx="2.5" fill="url(#ae-pcbb)"/>' + hole(7, 69) + hole(65, 69);
  s += '<rect x="48" y="46" width="14" height="9" rx="1" fill="#1f2226"/>' + lab(55, 52, 'LM393', 3.6, '#c8ccd1');
  s += '<rect x="10" y="30" width="52" height="13" rx="1.5" fill="#1a1b1e"/><rect x="10" y="2" width="18" height="34" rx="1.5" fill="#26292e"/><rect x="44" y="2" width="18" height="34" rx="1.5" fill="#26292e"/>';
  s += '<rect x="10" y="2" width="18" height="34" rx="1.5" fill="url(#ae-shadev)" opacity=".4"/><rect x="44" y="2" width="18" height="34" rx="1.5" fill="url(#ae-shadev)" opacity=".4"/>';
  s += '<rect x="26" y="10" width="2" height="8" fill="#7f1d1d"/><rect x="44" y="10" width="2" height="8" fill="#475569"/><line class="ae-beam" x1="28" y1="14" x2="44" y2="14" stroke="#ff5a5a" stroke-width="1.4" stroke-dasharray="2.4 1.6"/>';
  s += '<g class="ae-mag" opacity="0"><rect x="32.5" y="-14" width="7" height="42" rx="1" fill="#d7dbe0" stroke="#8f969e" stroke-width=".7"/></g>';
  s += '<rect x="11" y="49" width="6" height="4" rx=".8" fill="#14532d"/><rect class="ae-relon" x="11" y="49" width="6" height="4" rx=".8" fill="#4ade80" opacity="0"/>';
  return { svg: s + h.svg, w: 72, h: 88, pins: h.pins, scale: 1.5, ext: [0, -14, 72, 88] };
}

/** Bewegungsmelder HC-SR501: Kuppel, zwei Einsteller; Person = Bewegung */
export function pir(): Art {
  const h = header(36, 78, ['VCC', 'OUT', 'GND']);
  let s = '<rect x="0" y="0" width="96" height="78" rx="2.5" fill="#1b6b3a"/><rect x="0" y="0" width="96" height="78" rx="2.5" fill="url(#ae-shade)" opacity=".35"/>' + hole(6, 39) + hole(90, 39);
  s += '<rect x="19" y="3" width="58" height="58" rx="3" fill="#eef0f2" stroke="#b6bbc1" stroke-width=".8"/><circle cx="48" cy="32" r="27" fill="#fbfcfd" stroke="#c9cdd2"/>';
  for (const r of [9, 18]) s += `<circle cx="48" cy="32" r="${r}" fill="none" stroke="#cfd4da" stroke-width=".9"/>`;
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; s += `<line x1="${f(48 + 9 * Math.cos(a))}" y1="${f(32 + 9 * Math.sin(a))}" x2="${f(48 + 26 * Math.cos(a))}" y2="${f(32 + 26 * Math.sin(a))}" stroke="#cfd4da" stroke-width=".9"/>`; }
  s += '<circle class="ae-relon" cx="48" cy="32" r="27" fill="#f59e0b" opacity="0"/>';
  for (const x of [11, 85]) s += `<rect x="${x - 6}" y="61" width="12" height="12" rx="1" fill="#e08a1e"/><circle cx="${x}" cy="67" r="4" fill="#f7c777"/><path d="M${x - 3},67 h6 M${x},64 v6" stroke="#8a5310" stroke-width="1.1"/>`;
  s += '<g class="ae-mag" opacity="0"><circle cx="112" cy="14" r="6" fill="#fbbf24"/><path d="M112,21 V41 M112,41 L103,58 M112,41 L122,56 M112,26 L101,35 M112,26 L123,33" stroke="#fbbf24" stroke-width="4.4" stroke-linecap="round" fill="none"/></g>';
  return { svg: s + h.svg, w: 96, h: 90, pins: h.pins, scale: 1.5, ext: [0, 0, 126, 90] };
}

/** Drehgeber KY-040 (20 Rasten je Umdrehung) mit Taster */
export function encoder(): Art {
  const h = header(12, 72, ['CLK', 'DT', 'SW', '+', 'GND']);
  let s = '<rect x="0" y="0" width="72" height="72" rx="2.5" fill="#23262b"/><rect x="0" y="0" width="72" height="72" rx="2.5" fill="url(#ae-shade)" opacity=".35"/>' + hole(7, 8) + hole(65, 8);
  s += '<rect x="13" y="5" width="46" height="46" rx="3" fill="url(#ae-metal)" stroke="#7d848c" stroke-width=".7"/><circle cx="36" cy="28" r="21" fill="#0d0e10"/>';
  s += '<g class="ae-ptr" data-cx="36" data-cy="28" data-a0="0" data-a1="360"><circle cx="36" cy="28" r="19.5" fill="#33373e"/>';
  for (let i = 0; i < 20; i++) { const a = (i * Math.PI) / 10; s += `<line x1="${f(36 + 16.5 * Math.cos(a))}" y1="${f(28 + 16.5 * Math.sin(a))}" x2="${f(36 + 19.5 * Math.cos(a))}" y2="${f(28 + 19.5 * Math.sin(a))}" stroke="#6b7079" stroke-width="1.4"/>`; }
  s += '<circle class="ae-cap" cx="36" cy="28" r="14" fill="url(#ae-knob)"/><line x1="36" y1="24" x2="36" y2="15.5" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round"/></g>';
  return { svg: s + h.svg, w: 72, h: 84, pins: h.pins, scale: 1.5 };
}

/** Lage des Hindernisses über dem Sensor (Oberkante) bei `cm` und Pfeil dazwischen; gleiche Formel in aufbauview.ts */
export const obstY = (cm: number): number => -12 - 38 * Math.sqrt((cm - 2) / 398);
export const obstArrow = (y: number): string => (y > -16 ? '' : `M72,-1 V${f(y + 7)} M69.5,${f(y + 10)} L72,${f(y + 7)} L74.5,${f(y + 10)} M69.5,-4 L72,-1 L74.5,-4`);
/** Ultraschallsensor HC-SR04P (3,3 V): Hindernis im Abstand per Mausrad; `cm` = null: ohne Hindernis (Bibliothek) */
export function ultrasonic(cm: number | null): Art {
  const h = header(54, 60, ['VCC', 'Trig', 'Echo', 'GND']);
  let s = '<rect x="0" y="0" width="144" height="60" rx="2.5" fill="url(#ae-pcbb)"/>' + hole(6, 6) + hole(138, 6) + hole(6, 54) + hole(138, 54);
  for (const [x, t] of [[31, 'T'], [113, 'R']] as const) {
    s += `<circle cx="${x}" cy="30" r="23" fill="url(#ae-metal)" stroke="#7d848c"/><circle cx="${x}" cy="30" r="17.5" fill="#1a1b1e"/><circle cx="${x}" cy="30" r="15.5" fill="#3a3e45"/>`;
    for (let k = -12; k <= 12; k += 4) { const d = Math.sqrt(15.5 ** 2 - k * k); s += `<path d="M${x + k},${f(30 - d)} V${f(30 + d)} M${f(x - d)},${30 + k} H${f(x + d)}" stroke="#7d848c" stroke-width=".7"/>`; }
    s += lab(x < 72 ? 60 : 84, 14, t, 7, '#dbe8ff');
  }
  s += '<rect x="61" y="22" width="22" height="9" rx="2" fill="#c3c8ce" stroke="#7d848c" stroke-width=".7"/>' + lab(72, 42, 'HC-SR04P', 5.2, '#dbe8ff');
  if (cm !== null) {
    const y = obstY(cm);
    s += `<path class="ae-obarr" d="${obstArrow(y)}" stroke="#94a3b8" stroke-width="1.3" fill="none"/>`;
    s += `<g class="ae-obst" transform="translate(0,${f(y)})"><rect x="22" y="0" width="84" height="6" rx="1.5" fill="#c08a4a" stroke="#7a5426" stroke-width=".7"/></g>`;
  }
  return { svg: s + h.svg, w: 144, h: 72, pins: h.pins, scale: 1.5, ext: cm === null ? undefined : [0, -52, 144, 72] };
}
