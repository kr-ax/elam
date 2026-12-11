#!/usr/bin/env python3
"""Erzeugt src/stm32c031-pins.ts aus test/fixtures/lqfp48-pins.json (Quelle: DS13867 Rev 4, Tab. 12-20).
Die JSON-Datei wird mit tools/verify_pins_vs_datasheet.py gegen das Datenblatt-PDF geprüft."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((root / 'test/fixtures/lqfp48-pins.json').read_text())
lines = []
for p in d['pins']:
    af = ', '.join('null' if a is None else json.dumps(a) for a in p['af'])
    add = ', '.join(json.dumps(a) for a in p['additional'])
    lines.append(f"  {{ pin: {p['pin']}, name: '{p['name']}', port: '{p['port']}', bit: {p['bit']}, io: '{p['io']}', "
                 f"af: [{af}], additional: [{add}] }},")
out = f"""/**
 * Pinbelegung des STM32C031C6T6 im Gehäuse LQFP48 (GENERIERT von tools/gen_pins.py – nicht von Hand ändern).
 * Quelle: Datenblatt DS13867 Rev 4, Tabellen 12–20 (Spalte LQFP48).
 */
import type {{ GpioPortName }} from './stm32c031-gpio.ts';

/** I/O-Struktur laut Datenblatt: FT = 5-V-tolerant, _a = mit Analogschalter, _f = Fm+-fähig, RST/FT = NRST-Pin. */
export type PinIoStructure = 'FT' | 'FT_a' | 'FT_f' | 'RST/FT';

export interface PackagePin {{
  /** Pinnummer am Gehäuse (1–48). */
  readonly pin: number;
  /** Portname, z. B. "PA5". */
  readonly name: string;
  readonly port: GpioPortName;
  /** Pinnummer im Port (0–15). */
  readonly bit: number;
  readonly io: PinIoStructure;
  /** Alternativfunktionen AF0…AF15; `null` = keine Funktion zugeordnet. */
  readonly af: readonly (string | null)[];
  /** Zusatzfunktionen (analog, Wake-up, Oszillator …). */
  readonly additional: readonly string[];
}}

/** Alle 45 GPIO-Pins des LQFP48 in Pinnummern-Reihenfolge. */
export const LQFP48_PINS: readonly PackagePin[] = [
{chr(10).join(lines)}
];

/** Versorgungspins des LQFP48 (Pinnummer → Name). */
export const LQFP48_POWER: Readonly<Record<number, string>> = {{ 5: 'VREF+', 6: 'VDD/VDDA', 7: 'VSS/VSSA' }};
"""
(root / 'src/stm32c031-pins.ts').write_text(out)
print('geschrieben:', len(d['pins']), 'Pins')
