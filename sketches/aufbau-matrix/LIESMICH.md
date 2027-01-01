# Machinula – Beispiel „Matrixanzeige“ (seit Version 0.24.0)

PlatformIO-Projekt mit Aufbau-Datei `aufbau.machinula`: Ein Poti liefert einen Wert, eine 8×8-LED-Matrix zeigt ihn an.
Im Explorer **Doppelklick auf `aufbau.machinula`**, dann **Im Machinula-Fenster öffnen**. Dateiformat, Bedienung und alle
Bauteile: siehe [`../aufbau-beispiel/LIESMICH.md`](../aufbau-beispiel/LIESMICH.md).

| Datei | Zweck |
|---|---|
| `aufbau.machinula` | Poti am A/D-Wandler MCP3008, DIP-Schalter am 74HC165, LED-Matrix mit MAX7219 über den Pegelwandler 74HCT125 |
| `src/main.cpp` | liest Poti und Schalter, schreibt das Bild direkt in die Register des MAX7219 (ohne Bibliothek) |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly |

Ausprobieren: Bauen, `aufbau.machinula` öffnen, dann **▶** (Start). Zeiger auf das Poti setzen und den Regler verschieben,
DIP-Schalter anklicken.

| DIP 1 | DIP 2 | Ansicht |
|---|---|---|
| aus | aus | Balken |
| aus | ON | Punkt |
| ON | aus | Zahl von 0 bis 99 |
| ON | ON | Verlauf, alle 250 ms ein neuer Wert |

DIP 3 und 4 wählen die Helligkeit: Registerwert 0, 3, 7 oder 15.

| Leitung | Pins |
|---|---|
| SPI für MCP3008 und Matrix | D13 (Takt), D11 (Daten zum Baustein), D12 (Daten vom MCP3008) |
| CS | D10 (MCP3008), D9 (Matrix) |
| 74HC165 | D6 (PL), D5 (CP), D4 (Q7) |

Der 74HC165 hat eigene Pins, weil sein Ausgang Q7 immer aktiv ist und den MCP3008 an D12 stören würde. Der MAX7219
erkennt HIGH erst ab 3,5 V, deshalb hebt der 74HCT125 seine drei Signale von 3,3 V auf 5 V an.

## Lizenz

Beispiel und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE` im Hauptordner), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`).
