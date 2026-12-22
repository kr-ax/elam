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
