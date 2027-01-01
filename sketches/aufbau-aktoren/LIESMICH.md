# Machinula – Beispiel „Motor mit Zeigerinstrument“ (seit Version 0.22.0)

PlatformIO-Projekt mit Aufbau-Datei `aufbau.machinula`: Ein Poti stellt Drehzahl und Drehrichtung eines Motors ein, ein
Schrittmotor zeigt den Wert als Zeiger an. Dateiformat und Bedienung: siehe [`../aufbau-beispiel/LIESMICH.md`](../aufbau-beispiel/LIESMICH.md).

| Datei | Zweck |
|---|---|
| `aufbau.machinula` | Kleinmotor am DRV8833 (IN1 = D9, IN2 = D5), Schrittmotor 28BYJ-48 (D4, D3, D2, D1), LED über BC547 (D12), Poti an A0 |
| `src/main.cpp` | liest das Poti, steuert Motor, Zeiger und LED ohne `delay` |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly |

Ausprobieren: Zeiger auf das Poti setzen und am Regler drehen. In der Mitte steht der Motor, der Zeiger zeigt nach oben.
Die Wartezeit von 2 ms in `loop()` auf 1 verkleinern: Der Schrittmotor verliert Schritte, Machinula meldet das.

Echter Aufbau: Motor und Schrittmotor aus einer eigenen 5-V-Versorgung speisen und die GND-Anschlüsse verbinden.

## Lizenz

Beispiel und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE` im Hauptordner), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`).
