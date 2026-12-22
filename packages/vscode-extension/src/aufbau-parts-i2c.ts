/**
 * Zeichnungen der I2C-Sensormodule (seit 0.23.0): LM75 als Modul CJMCU-75, BH1750 als Modul GY-302.
 * Maßstab wie in aufbau-parts-ein.ts: 12 Einheiten × 1,5 = 18 px = 1 Raster. `ae-relon`: LED am Ausgang OS.
 */
import type { Art } from './aufbau-parts.ts';
import { header, hole, lab } from './aufbau-parts-ein.ts';

const smd = (x: number, y: number, w = 9, h = 4.6, body = '#1f2226'): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx=".5" fill="#c9cfd5"/><rect x="${x + 1.8}" y="${y}" width="${w - 3.6}" height="${h}" fill="${body}"/>`;
const smdv = (x: number, y: number, body = '#1f2226'): string => `<rect x="${x}" y="${y}" width="4.6" height="9" rx=".5" fill="#c9cfd5"/><rect x="${x}" y="${y + 1.8}" width="4.6" height="5.4" fill="${body}"/>`;
const pcb = (h: number, fill: string): string => `<rect x="0" y="0" width="64" height="${h}" rx="1.5" fill="${fill}"/><rect x="0" y="0" width="64" height="${h}" rx="1.5" fill="url(#ae-shade)" opacity=".3"/>`;

/** Temperatursensor LM75 (Modul CJMCU-75): Pull-ups 10 kΩ, LED an OS, Adresse über Lötbrücken auf der Rückseite */
export function lm75(): Art {
  const h = header(8, 82, ['VCC', 'GND', 'SDA', 'SCL', 'OS']);
  let s = pcb(82, '#6d2a86') + hole(12, 13, 5.5);
  s += [0, 1, 2, 3].map((i) => `<rect x="${31.4 + i * 6}" y="7" width="3" height="30" fill="url(#ae-lead)"/>`).join('');
  s += '<rect x="29" y="12" width="26" height="20" rx="1" fill="#1f2226"/><rect x="29" y="12" width="26" height="20" rx="1" fill="url(#ae-shade)" opacity=".5"/><circle cx="32.4" cy="28.6" r="1.4" fill="#0d0e10"/>';
  s += lab(42, 24.2, 'LM75', 6.4, '#c8ccd1');
  s += smdv(6, 45, '#b08a4a') + [15, 24, 33].map((x) => smdv(x, 45)).join('') + smdv(42, 45);
  s += '<rect x="51" y="45" width="4.6" height="9" rx=".5" fill="#c9cfd5"/><rect x="51" y="46.8" width="4.6" height="5.4" fill="#5b1a1a"/>';
  s += '<circle class="ae-relon" cx="53.3" cy="49.5" r="9" fill="#ff3030" opacity="0" filter="url(#ae-glowf)"/><rect class="ae-relon" x="51" y="46.8" width="4.6" height="5.4" fill="#ff6b6b" opacity="0"/>';
  return { svg: s + h.svg, w: 64, h: 94, pins: h.pins, scale: 1.5 };
}

/** Lichtsensor BH1750 (Modul GY-302): Spannungsregler 3,3 V, Pull-ups 4,7 kΩ, ADDR mit Pull-down */
export function bh1750(): Art {
  const h = header(8, 82, ['VCC', 'GND', 'SCL', 'SDA', 'ADDR']);
  let s = pcb(82, '#1d4fa8') + hole(9, 9, 5) + hole(55, 9, 5);
  s += [0, 1, 2].map((i) => `<rect x="21.6" y="${19 + i * 6}" width="20.8" height="2.6" fill="url(#ae-lead)"/>`).join('');
  s += '<rect x="24" y="16" width="16" height="17" rx="1" fill="#e9e4d2" stroke="#b9b29a" stroke-width=".6"/><rect x="28" y="20" width="8" height="9" rx=".8" fill="#4a3f63"/><path d="M29,28 L35,21" stroke="#a79bd0" stroke-width="1.1"/>';
  s += lab(32, 41, 'BH1750', 5.6, '#dbe8ff');
  s += '<rect x="8" y="49" width="12" height="8" rx=".8" fill="#1f2226"/>' + [10, 16].map((x) => `<rect x="${x - 1}" y="57" width="2.4" height="2.4" fill="#c9cfd5"/>`).join('') + '<rect x="12.8" y="46.6" width="2.4" height="2.4" fill="#c9cfd5"/>' + lab(14, 54.6, '662K', 4, '#c8ccd1');
  s += smd(26, 47) + smd(26, 54.5) + smd(41, 47, 9, 4.6, '#b08a4a') + smd(41, 54.5);
  return { svg: s + h.svg, w: 64, h: 94, pins: h.pins, scale: 1.5 };
}

/** Echtzeituhr DS3231 (Modul ZS-042): EEPROM AT24C32, Pull-ups 4,7 kΩ (Widerstandsnetzwerke), LED an VCC; Batterie auf der Rückseite */
export function ds3231(): Art {
  const h = header(12, 112, ['32K', 'SQW', 'SCL', 'SDA', 'VCC', 'GND']);
  let s = '<rect x="0" y="0" width="84" height="112" rx="1.5" fill="#173a7a"/><rect x="0" y="0" width="84" height="112" rx="1.5" fill="url(#ae-shade)" opacity=".3"/>';
  s += hole(7, 7, 3.6) + hole(77, 7, 3.6);
  // Durchgangsleiste (nur Bild)
  s += ['SCL', 'SDA', 'VCC', 'GND'].map((n, i) => `<circle cx="${24 + i * 12}" cy="6" r="2.6" fill="#0f1522" stroke="#c9b26a" stroke-width="1.5"/>` + lab(24 + i * 12, 14, n, 3.8, '#dbe8ff')).join('');
  // AT24C32 (SO-8) und Lötbrücken A0 … A2
  s += [0, 1, 2, 3].map((i) => `<rect x="${12.4 + i * 5.4}" y="20" width="2.4" height="20" fill="url(#ae-lead)"/>`).join('');
  s += '<rect x="10" y="23.4" width="21.4" height="13.2" rx=".8" fill="#1f2226"/><circle cx="12.6" cy="34" r="1" fill="#0d0e10"/>' + lab(20.7, 31.6, '24C32', 5, '#c8ccd1');
  s += [0, 1, 2].map((i) => `<rect x="${42 + i * 12}" y="23" width="4" height="4.6" fill="#c9cfd5"/><rect x="${42 + i * 12}" y="29.4" width="4" height="4.6" fill="#c9cfd5"/>` + lab(44 + i * 12, 40.4, 'A' + i, 4.2, '#dbe8ff')).join('');
  // DS3231 (SO-16)
  s += Array.from({ length: 8 }, (_, i) => `<rect x="${13.6 + i * 6.2}" y="46" width="2.8" height="30" fill="url(#ae-lead)"/>`).join('');
  s += '<rect x="10" y="50.6" width="50" height="20.8" rx="1" fill="#1f2226"/><rect x="10" y="50.6" width="50" height="20.8" rx="1" fill="url(#ae-shade)" opacity=".5"/><circle cx="13.6" cy="67.8" r="1.4" fill="#0d0e10"/>' + lab(35, 63.4, 'DS3231', 7.4, '#c8ccd1');
  // Widerstandsnetzwerke, Kondensator, LED an VCC
  s += [47, 61].map((y) => `<rect x="67" y="${y}" width="9" height="11" rx=".6" fill="#1f2226"/>` + [0, 1, 2, 3].map((k) => `<rect x="65.4" y="${y + 0.9 + k * 2.6}" width="2.2" height="1.5" fill="#c9cfd5"/><rect x="75.4" y="${y + 0.9 + k * 2.6}" width="2.2" height="1.5" fill="#c9cfd5"/>`).join('') + lab(71.5, y + 7, '472', 3.8, '#c8ccd1')).join('');
  s += smd(12, 83, 9, 4.6, '#b08a4a') + smd(26, 83) + '<rect x="62" y="83" width="9" height="4.6" rx=".5" fill="#c9cfd5"/><rect x="63.8" y="83" width="5.4" height="4.6" fill="#5b1a1a"/>';
  s += '<circle class="ae-relon" cx="66.5" cy="85.3" r="9" fill="#ff3030" opacity="0" filter="url(#ae-glowf)"/><rect class="ae-relon" x="63.8" y="83" width="5.4" height="4.6" fill="#ff6b6b" opacity="0"/>';
  return { svg: s + h.svg, w: 84, h: 124, pins: h.pins, scale: 1.5 };
}
