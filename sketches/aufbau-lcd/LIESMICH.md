# ELAM – Beispiel „Temperatur auf dem LCD“ (seit ELAM 0.17.4)

PlatformIO-Projekt mit Aufbau-Datei `aufbau.elam`: Temperatursensor TMP36 und I2C-Anzeige LCD 1602 am NUCLEO-C031C6.
Im Explorer **Doppelklick auf `aufbau.elam`**, dann **Im ELAM-Fenster öffnen** – oder in ELAM oben in der Auswahl der
Lernsituation (Gruppe **Versuchsaufbauten**) wählen. Dateiformat, Bedienung und alle
Bauteile: siehe [`../aufbau-beispiel/LIESMICH.md`](../aufbau-beispiel/LIESMICH.md).

| Datei | Zweck |
|---|---|
| `aufbau.elam` | LCD 1602 mit I2C-Modul (Adresse 0x27) an D14/D15 und 5 V, TMP36 an PB12 (CN10-14) und 3,3 V, Verteiler, Beschriftung |
| `src/main.cpp` | LCD zeigt „Temperatur:“ und den Wert in °C; B1 auf dem NUCLEO schaltet die Hintergrundbeleuchtung um |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly, zusätzlich `lib_deps = marcoschwartz/LiquidCrystal_I2C` |

Ausprobieren: Bauen, `aufbau.elam` doppelt anklicken und „Im ELAM-Fenster öffnen“, dann **▶** (Start). Unter
**Signale** sieht man seit ELAM 0.18.2 jedes I2C-Byte an PB8/PB9. Die Temperatur am TMP36 mit
dem Regler ändern (Zeiger auf den Sensor setzen), B1 auf der Platine anklicken.

Rechnung im Sketch: `U = roh · 3300 mV / 4095`, `ϑ = (U − 500 mV) / 10 mV/°C` (Datenblatt TMP36).

## Lizenz

Beispiel und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE`), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`). Die Bibliothek LiquidCrystal_I2C lädt PlatformIO beim Bauen selbst herunter.
