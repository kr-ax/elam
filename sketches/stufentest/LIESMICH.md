# Machinula – Stufentest (alle Stufen aller Schüler-Sketche)

Dieses PlatformIO-Projekt baut jede Stufe jedes Schüler-Sketches als eigene `firmware.elf`.
`src/` enthält je Stufe eine Kopie des Sketches aus `sketches/main_*.cpp`; geändert ist **nur** die Zeile
`#define STUFE …`. Die Originale bleiben unberührt.

## So geht’s

0. Nur im Quelltext-Paket (`sketches/stufentest/`): zuerst `python erzeuge.py` ausführen – das legt `src/` und
   `platformio.ini` aus den aktuellen `main_*.cpp` an. Der Ordner `boards/` (Board-Datei) liegt schon bei.
1. Ordner `machinula-stufentest` in VS Code öffnen (PlatformIO-Erweiterung installiert).
2. Bauen: oben rechts auf das Häkchen ✓ (PlatformIO: Build) klicken – oder ein **PlatformIO-Terminal** öffnen
   (im normalen PowerShell-Terminal ist `pio` unbekannt) und eingeben:

   ```
   pio run
   ```

   Das baut alle 64 Stufen. Der erste Durchlauf lädt die Plattform und die Keypad-Bibliothek und dauert länger;
   danach holt sich jede Stufe den Arduino-Core aus dem Zwischenspeicher (`.pio/cache`).
3. Die ELFs liegen danach gesammelt in **`elf/`** (z. B. `elf/servomotor_s1.elf`).
4. Den Ordner `elf/` zippen und im Chat hochladen. Ich prüfe jede ELF im Simulator: Symbole (`nm`) und Verhalten
   in der passenden Lernsituation.

Bricht eine Stufe mit einem Fehler ab, baut `pio run` die übrigen trotzdem weiter. Die Fehlermeldung bitte mitschicken.

## In Teilen bauen (falls alles auf einmal zu lange dauert)

Zuerst die fünf neuen Szenarien – sie sind noch nie mit Stufen-ELFs geprüft worden:

```
pio run -e codeschloss_s1 -e codeschloss_s2 -e codeschloss_s3 -e codeschloss_s4 -e drehzahl_s1 -e drehzahl_s2 -e drehzahl_s3 -e drehzahl_s4 -e rfid_s1 -e rfid_s2 -e rfid_s3 -e rfid_s4 -e meldeleuchten_s1 -e meldeleuchten_s2 -e meldeleuchten_s3 -e meldeleuchten_s4 -e i2c_ampel_s1 -e i2c_ampel_s2 -e i2c_ampel_s3 -e i2c_ampel_s4
```

Danach die Motoren und ADC-Szenen:

```
pio run -e servomotor_s1 -e servomotor_s2 -e servomotor_s3 -e servomotor_s4 -e schrittmotor_s1 -e schrittmotor_s2 -e schrittmotor_s3 -e schrittmotor_s4 -e schrittmotor_s5 -e tank_s1 -e tank_s2 -e tank_s3 -e tank_s4 -e daemmerung_s1 -e daemmerung_s2 -e daemmerung_s3
```

Zum Schluss der Rest:

```
pio run -e foerderband_s1 -e foerderband_s2 -e foerderband_s3 -e foerderband_s4 -e foerderband_s5 -e servo_schranke_s1 -e servo_schranke_s2 -e servo_schranke_s3 -e servo_schranke_s4 -e bahnuebergang_s1 -e bahnuebergang_s2 -e bahnuebergang_s3 -e bahnuebergang_s4 -e bahnuebergang_s5 -e bahnuebergang_s6 -e prellen_s0 -e prellen_s1 -e prellen_s2 -e prellen_s3
```

## Übersicht

| Sketch | Stufen | Lernsituation |
|---|---|---|
| `main_codeschloss.cpp` | 1–4 | Codeschloss mit Matrixtastatur (GPIO) |
| `main_drehzahl.cpp` | 1–4 | Drehzahlmessung mit Capture-Compare (Timer) |
| `main_rfid.cpp` | 1–4 | Zutritt mit RFID-Karte (UART) |
| `main_meldeleuchten.cpp` | 1–4 | Meldeleuchten mit Schieberegister (SPI) |
| `main_i2c_ampel.cpp` | 1–4 | Ampel über I2C-Portexpander (I2C) |
| `main_servomotor.cpp` | 1–4 | Servomotor (PWM) |
| `main_schrittmotor.cpp` | 1–5 | Schrittmotor mit H-Brücke (GPIO) |
| `main_tank.cpp` | 1–4 | Wassertank (ADC) |
| `main_daemmerung.cpp` | 1–3 | Dämmerungsschalter (ADC) |
| `main_foerderband.cpp` | 1–5 | Flaschen-Förderband (PWM) |
| `main_servo_schranke.cpp` | 1–4 | Schranke mit Servo (PWM) |
| `main_bahnuebergang.cpp` | 1–6 | Bahnübergang mit Zug (Timer) |
| `main_prellen.cpp` | 0–3 | Besucherzähler (Prellen) |

Einstellungen wie bei den Musterlösungen (`platform = ststm32`, `board = nucleo_c031c6` mit eigenem `boards/`-Eintrag,
`board_build.mcu/variant/arduino.variant_h`, `-DSTM32C031xx`, `lib_deps = chris--a/Keypad@^3.1.1` – Keypad wird nur
beim Codeschloss eingebunden).
