# Machinula – Beispiel „Datenlogger“ (seit Version 0.23.0)

PlatformIO-Projekt mit Aufbau-Datei `aufbau.machinula`: Alle 10 s speichert der NUCLEO-C031C6 Uhrzeit und Temperatur im EEPROM.
Im Explorer **Doppelklick auf `aufbau.machinula`**, dann **Im Machinula-Fenster öffnen**. Dateiformat, Bedienung und alle
Bauteile: siehe [`../aufbau-beispiel/LIESMICH.md`](../aufbau-beispiel/LIESMICH.md).

| Datei | Zweck |
|---|---|
| `aufbau.machinula` | Uhr DS3231 (0x68), Temperatursensor LM75 (0x48), EEPROM 24C02 (0x50) und LCD 1602 (0x27) an einem I2C-Bus (D14/D15) |
| `src/main.cpp` | LCD zeigt Uhrzeit, Temperatur in °C und Zahl der Messungen; B1 gibt alle Messungen auf der Konsole aus |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly, zusätzlich `lib_deps = marcoschwartz/LiquidCrystal_I2C` |

Ausprobieren: Bauen, `aufbau.machinula` öffnen, dann **▶** (Start). Zeiger auf den LM75 setzen und die Temperatur am Regler
ändern. Zeiger auf den 24C02 setzen und das Tabellensymbol anklicken: Die Messungen erscheinen nach und nach im Speicher. Sie bleiben nach B2 (Reset) erhalten.

Aufteilung des EEPROM:

| Adresse | Inhalt |
|---|---|
| 0x00 | Zahl der Messungen (0 … 62) |
| 0x08, 0x0C, 0x10 … | je Messung 4 Bytes: Stunde, Minute, Sekunde, Temperatur in Schritten zu 0,5 °C (Zweierkomplement) |

Sind alle 62 Plätze belegt, speichert der Sketch nichts mehr. **Inhalt löschen** im Kontextmenü und danach B2 beginnen von vorn.

## Lizenz

Beispiel und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE` im Hauptordner), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`). Die Bibliothek LiquidCrystal_I2C lädt PlatformIO beim Bauen selbst herunter.
