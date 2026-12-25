/**
 * Zeichnungen (seit 0.34.0): Matrixtastatur 4×4, RFID-Leser ID-12LA auf Adapterplatine, NTC 10 kΩ sowie die
 * Innenschaltungen der Logikbausteine 74HC00/08/32/86/14/74 für die Bauteilbeschreibung.
 * Adapterplatine: Lage der Anschlüsse nach SparkFun RFID_Breakout.brd (JP4, JP5), 9 Raster zwischen den Reihen.
 */
import type { Art } from './aufbau-parts.ts';
import { header, lab } from './aufbau-parts-ein.ts';
import { PART_PINS, TASTEN, type PartType } from './scenes/aufbau-model.ts';

const f = (x: number): string => (Math.round(x * 100) / 100).toString();
const leadv = (x: number, y1: number, y2: number, w = 2.2): string => `<rect x="${f(x - w / 2)}" y="${f(y1)}" width="${w}" height="${f(y2 - y1)}" fill="url(#ae-lead)" rx="${w / 2}"/>`;

/** Folientastatur 4×4 (verkleinert): Taste k verbindet Zeile R(k div 4 + 1) mit Spalte C(k mod 4 + 1) */
export function keypad44(): Art {
  const h = header(18, 142, ['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4']);
  let s = '<path d="M12,122 H108 V143 H12 Z" fill="#16181c"/>';
  s += '<rect x="0" y="0" width="120" height="126" rx="5" fill="#23272e"/><rect x="0" y="0" width="120" height="126" rx="5" fill="url(#ae-shade)" opacity=".3"/><rect x="3" y="3" width="114" height="120" rx="3.5" fill="none" stroke="#e5e7eb" stroke-width=".7" opacity=".55"/>';
  for (let k = 0; k < 16; k++) {
    const x = 7 + (k % 4) * 27.2, y = 7.5 + Math.floor(k / 4) * 28.6, red = !/[0-9]/.test(TASTEN[k]);
    s += `<g class="ae-key ae-hit" data-k="${k}"><rect x="${f(x)}" y="${f(y)}" width="24.4" height="25" rx="3.4" fill="${red ? '#b3261e' : '#1f5fbf'}"/>`
      + `<rect x="${f(x)}" y="${f(y)}" width="24.4" height="25" rx="3.4" fill="url(#ae-shade)" opacity=".55"/>`
      + `<rect class="ae-keyon" x="${f(x)}" y="${f(y)}" width="24.4" height="25" rx="3.4" fill="#000" fill-opacity="0" stroke="#fbbf24" stroke-width="2.2" stroke-opacity="0"/>`
      + `<text x="${f(x + 12.2)}" y="${f(y + 17.6)}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${TASTEN[k]}</text></g>`;
  }
  return { svg: s + h.svg, w: 120, h: 154, pins: h.pins, scale: 1.5 };
}

const CARD_COL = ['#2f7de1', '#2fa866', '#d9822b'];
/** Lage der Karte n: neben dem Leser und davor (gleiche Werte in aufbauview.ts) */
const card = (n: number): string => `<g class="ae-card" data-k="${n + 1}" transform="translate(132,${9 + n * 36})"><rect width="50" height="31" rx="3" fill="${CARD_COL[n]}"/><rect class="ae-cardf" width="50" height="31" rx="3" fill="url(#ae-shade)" fill-opacity=".5" stroke="#fbbf24" stroke-width="2" stroke-opacity="0"/>`
  + `<text x="25" y="20" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">${n + 1}</text></g>`;
/** RFID-Leser ID-12LA auf Adapterplatine; die drei Karten zeigt das Webview nur im Lauf */
export function rfidReader(): Art {
  const bot = ['VCC', 'READ', 'D0', 'D1', 'FORM', 'TIR'], top = ['GND', 'RES', 'ANT1', 'ANT2', 'CP'];
  const pins: Record<string, [number, number]> = {};
  let s = '<rect x="0" y="0" width="120" height="120" rx="2.5" fill="#b3261e"/><rect x="0" y="0" width="120" height="120" rx="2.5" fill="url(#ae-shade)" opacity=".35"/>';
  const pad = (n: string, x: number, y: number, up: boolean): void => {
    pins[n] = [x, y];
    s += `<circle cx="${x}" cy="${y}" r="3.4" fill="#d8dce1" stroke="#c9a44a" stroke-width="1.3"/>` + lab(x, up ? y + 9.6 : y - 6, n, n.length > 3 ? 3.9 : 4.8, '#fff');
  };
  bot.forEach((n, i) => pad(n, 36 + i * 12, 114, false));
  top.forEach((n, i) => pad(n, 36 + i * 12, 6, true));
  s += '<rect x="6" y="18" width="108" height="84" rx="3" fill="#17191d"/><rect x="6" y="18" width="108" height="84" rx="3" fill="url(#ae-shade)" opacity=".45"/>';
  s += '<rect x="13" y="25" width="94" height="70" rx="8" fill="none" stroke="#3a3f47" stroke-width="1.2"/>' + '<text x="60" y="59" font-size="13" font-weight="700" fill="#c8ccd1" text-anchor="middle">ID-12LA</text>' + lab(60, 71, 'RFID 125 kHz', 6.5);
  s += `<g class="ae-cards" display="none">${[0, 1, 2].map(card).join('')}</g>`;
  return { svg: s, w: 120, h: 120, pins, scale: 1.5 };
}

/** WLAN-Modul ESP32-C3 SuperMini (22,5 × 18 mm, USB-C oben), Reihen im Abstand 15,24 mm */
export function wlanModul(): Art {
  const L = ['5V', 'GND', '3V3', '4', '3', '2', '1', '0'], R = ['5', '6', '7', '8', '9', '10', '20', '21'];
  const pins: Record<string, [number, number]> = {};
  let s = '<rect x="0" y="6" width="84" height="106" rx="4" fill="#17191d" stroke="#30363f" stroke-width=".8"/><rect x="0" y="6" width="84" height="106" rx="4" fill="url(#ae-shade)" opacity=".3"/>';
  s += '<rect x="26" y="0" width="32" height="24" rx="4" fill="#b9bfc7" stroke="#7d848d" stroke-width=".8"/><rect x="31" y="2" width="22" height="4" rx="2" fill="#4a505a"/>';
  s += '<rect x="28" y="42" width="28" height="28" rx="1.5" fill="#2b2f36" stroke="#5a616c" stroke-width=".7"/>' + lab(42, 54, 'ESP32', 7, '#d5d9de') + lab(42, 63, 'C3', 8, '#d5d9de');
  s += '<rect x="24" y="30" width="9" height="6" rx="1" fill="#d8dce1"/><rect x="51" y="30" width="9" height="6" rx="1" fill="#d8dce1"/>' + lab(28.5, 40, 'BOOT', 3.6, '#9aa7bd') + lab(55.5, 40, 'RST', 3.6, '#9aa7bd');
  s += '<rect class="ae-wled" x="38" y="78" width="8" height="4" rx="1" fill="#28405c"/><circle class="ae-wglow" cx="42" cy="80" r="7" fill="#4aa3ff" opacity="0"/>';
  s += '<rect x="26" y="96" width="32" height="11" rx="1" fill="#c94f4f"/><path d="M29,104 V99 H34 V104 H39 V99 H44 V104 H49 V99 H54" fill="none" stroke="#f3d9d9" stroke-width="1"/>';
  const pad = (n: string, x: number, y: number, l: boolean): void => {
    pins[n] = [x, y];
    s += `<circle cx="${x}" cy="${y}" r="3.6" fill="#0f1522" stroke="#d4b25c" stroke-width="1.6"/><text x="${l ? x + 5.6 : x - 5.6}" y="${y + 2}" font-size="5.6" font-weight="700" fill="#f1f5f9" text-anchor="${l ? 'start' : 'end'}">${n}</text>`;
  };
  L.forEach((n, i) => pad(n, 6, 18 + i * 12, true)); R.forEach((n, i) => pad(n, 78, 18 + i * 12, false));
  return { svg: s, w: 84, h: 112, pins, scale: 1.5 };
}

/** NTC 10 kΩ (Bauform NTCLE100E3103): grauer Lack, Farbringe braun, schwarz, orange */
export function ntc(): Art {
  let s = leadv(14, 32, 64) + leadv(26, 32, 64);
  const body = 'M20,4 C30,4 34,11 33,19 C32,28 29,33 26,37 H14 C11,33 8,28 7,19 C6,11 10,4 20,4 Z';
  s += `<clipPath id="ae-ntcc"><path d="${body}"/></clipPath><path d="${body}" fill="#8d9299"/><g clip-path="url(#ae-ntcc)"><rect x="4" y="4" width="32" height="6" fill="#7c4a1e"/><rect x="4" y="13" width="32" height="5" fill="#1a1a1a"/><rect x="4" y="21" width="32" height="5" fill="#ef6c00"/></g>`;
  s += `<path d="${body}" fill="url(#ae-shadev)" opacity=".6"/>`;
  return { svg: s, w: 40, h: 64, pins: { '1': [14, 64], '2': [26, 64] }, scale: 1.5 };
}

const over = (t: string): string => (t[0] === '/' ? `<tspan text-decoration="overline">${t.slice(1)}</tspan>` : t);

/** Innenschaltung in Draufsicht mit Schaltzeichen nach DIN EN 60617 (320 × 176) */
export function innen(typ: PartType): string {
  const pins = PART_PINS[typ], W = '#dbe3ef', P = 42, X0 = 34, yb = 142, yt = 34;
  const px = (n: number): number => (n <= 7 ? X0 + (n - 1) * P : X0 + (14 - n) * P);   // Pin 1 unten links, Pin 14 oben links
  let s = `<rect x="6" y="${yt}" width="308" height="${yb - yt}" rx="6" fill="#1a1e26" stroke="#5b6b82" stroke-width="1.5"/><path d="M6,79 A9,9 0 0 1 6,97 Z" fill="#0f1522" stroke="#5b6b82" stroke-width="1.5"/>`;
  for (let n = 1; n <= 14; n++) {
    const b = n <= 7, x = px(n), y = b ? yb : yt - 9;
    s += `<rect x="${x - 7}" y="${y}" width="14" height="9" fill="url(#ae-lead)"/><text x="${x}" y="${b ? yb + 23 : yt - 13}" font-size="11" font-weight="700" fill="currentColor" text-anchor="middle">${over(pins[n - 1])}</text>`
      + `<text x="${x}" y="${y + 7.3}" font-size="7.5" font-weight="700" fill="#1a1e26" text-anchor="middle">${n}</text>`;
  }
  const box = (x: number, y: number, w: number, h: number): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0f1522" stroke="${W}" stroke-width="1.6"/>`;
  const wire = (d: string): string => `<path d="${d}" fill="none" stroke="${W}" stroke-width="1.5"/>`;
  const dot = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="3" fill="#1a1e26" stroke="${W}" stroke-width="1.5"/>`;
  const t = (x: number, y: number, v: string, z = 13): string => `<text x="${x}" y="${y}" font-size="${z}" font-weight="700" fill="${W}" text-anchor="middle">${v}</text>`;
  if (typ === 'hc74') {
    // je Hälfte vier Eingänge nebeneinander, Ausgänge rechts daneben
    for (const [b, r, d, cp, sd, q, nq] of [[true, 1, 2, 3, 4, 5, 6], [false, 13, 12, 11, 10, 9, 8]] as Array<[boolean, ...number[]]>) {
      const y = b ? 98 : 48, h = 30, e = b ? y + h : y, o = b ? yb : yt, x = px(r) - 14, w = 3 * P + 28;
      s += box(x, y, w, h);
      [[r, 'R', 1], [d, '1D', 0], [cp, 'C1', 0], [sd, 'S', 1]].forEach(([n, l, neg]) => {
        const X = px(n as number), a = neg ? e + (b ? 3 : -3) : e;
        s += wire(`M${X},${o} V${a + (neg ? (b ? 3 : -3) : 0)}`) + (neg ? dot(X, a) : '') + t(X, b ? e - 5 : e + 14, String(l), 10.5);
        if (l === 'C1') s += wire(b ? `M${X - 4},${e} L${X},${e - 5} L${X + 4},${e}` : `M${X - 4},${e} L${X},${e + 5} L${X + 4},${e}`).replace('fill="none"', 'fill="#0f1522"');
      });
      const xr = x + w, y1 = b ? y + 21 : y + 9, y2 = b ? y + 8 : y + 22;
      s += wire(`M${xr},${y1} H${px(q)} V${o}`) + dot(xr + 3, y2) + wire(`M${xr + 6},${y2} H${px(nq)} V${o}`);
    }
  } else if (typ === 'hc14') {
    for (const [a, y0] of [[1, 2], [3, 4], [5, 6], [13, 12], [11, 10], [9, 8]]) {
      const b = a <= 7, x = px(a), y = b ? 99 : 51, h = 26, e = b ? y + h : y, o = b ? yb : yt;
      s += box(x - 14, y, 28, h) + wire(`M${x},${o} V${e}`) + dot(x + 17, y + h / 2) + wire(`M${x + 20},${y + h / 2} H${px(y0)} V${o}`);
      s += wire(`M${x - 8},${y + 18} H${x + 2} V${y + 8} M${x + 8},${y + 8} H${x - 2} V${y + 18}`);   // Hysterese-Zeichen
    }
  } else {
    const sym = { hc00: '&amp;', hc08: '&amp;', hc32: '≥1', hc86: '=1' }[typ as 'hc00' | 'hc08' | 'hc32' | 'hc86'];
    for (const [a, c, q] of [[1, 2, 3], [4, 5, 6], [13, 12, 11], [10, 9, 8]]) {
      const b = a <= 7, x1 = px(a), x2 = px(c), y = b ? 97 : 51, h = 28, e = b ? y + h : y, o = b ? yb : yt, xr = x2 + 12, m = y + h / 2, neg = typ === 'hc00';
      s += box(x1 - 12, y, x2 - x1 + 24, h) + wire(`M${x1},${o} V${e} M${x2},${o} V${e}`) + t((x1 + x2) / 2, m + 5.5, sym, 15);
      s += (neg ? dot(xr + 3, m) : '') + wire(`M${xr + (neg ? 6 : 0)},${m} H${px(q)} V${o}`);
    }
  }
  return s;
}
