# Machinula – Beispiel „Takt mit dem Timer TLC555“ (seit Version 0.22.0)

PlatformIO-Projekt mit Aufbau-Datei `aufbau.machinula`: Der TLC555 läuft astabil, der Sketch misst seinen Takt mit `pulseIn`.
Dateiformat und Bedienung: siehe [`../aufbau-beispiel/LIESMICH.md`](../aufbau-beispiel/LIESMICH.md).

| Datei | Zweck |
|---|---|
| `aufbau.machinula` | TLC555 mit R1 = 1 kΩ, R2 = 47 kΩ, C1 = 10 µF an 3,3 V; OUT an PB2 (CN10-18) und LED1 |
| `src/main.cpp` | gibt Frequenz und Tastgrad auf der Konsole aus |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly |

Rechnung: `f ≈ 1,44 / ((R1 + 2 · R2) · C1) = 1,5 Hz`, `Tastgrad = (R1 + R2) / (R1 + 2 · R2) = 50,5 %`.

`pulseIn` misst mit STM32duino nur an Pins mit den Nummern 0 bis 7 richtig (z. B. PB2, PB5), an PA8 oder PA15 nicht.

Ausprobieren: im Lauf Rechtsklick auf die Leitung am Kondensator setzt eine Messspitze. Unter **Signale** pendelt die Kurve
zwischen 1,1 V (⅓ VDD) und 2,2 V (⅔ VDD). Andere Werte für R2 und C1 wählen und die Frequenz vorher ausrechnen.

## Lizenz

Beispiel und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE` im Hauptordner), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`).
