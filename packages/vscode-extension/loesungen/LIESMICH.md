# Musterlösungen (seit 0.12.0)

Je Szenario eine ELF `<Szenario-ID>.elf` (ID wie in `src/scenarios.ts`). Die Erweiterung lädt sie, wenn im Szenario
die Checkbox „Musterlösung“ angekreuzt ist. Quellen: `sketches/loesungen/loesung_*.cpp` (mit PlatformIO gebaut).

| Datei | Quelle |
|---|---|
| bahnuebergang.elf | `loesung_bahnuebergang.cpp` (= `main_bahnuebergang.cpp` Stufe 6, ELF des Nutzers 26.11.2026; verhält sich wie Fixture `bahnuebergang-stufe6.elf`) |
| besucherzaehler.elf | `loesung_besucherzaehler.cpp` (= `main_prellen.cpp` Stufe 3 mit CHANGE + Abtastzeit 10 ms, ELF des Nutzers 26.11.2026, 0.12.1; neu gebaut mit 9600 Baud 30.11.2026, 0.13.10) |
| daemmerung.elf | `loesung_daemmerung.cpp` (Stufe 2 + Abtastzeit 20 ms, ELF des Nutzers 26.11.2026, 0.12.1) |
| blinkly.elf | `loesung_blinkly.cpp` (ELF des Nutzers 26.11.2026) |
| ampel.elf | `loesung_ampel.cpp` (ELF des Nutzers 26.11.2026) |
| ampel-schleife.elf | `loesung_ampel_schleife.cpp` (= `main.cpp`, ELF des Nutzers 26.11.2026) |
| ampel-schleife-7seg.elf | `loesung_ampel_schleife_7seg.cpp` (= `main_7seg.cpp`, ELF des Nutzers 26.11.2026) |
| foerderband.elf | `loesung_foerderband.cpp` (Stufe 3 + Abtastzeit 10 ms, ELF des Nutzers 26.11.2026, 0.12.1) |
| schrittmotor.elf | `loesung_schrittmotor.cpp` (Stufe 3, ELF des Nutzers 26.11.2026) |
| servo-schranke.elf | `loesung_servo_schranke.cpp` (ELF des Nutzers 26.11.2026) |
| servomotor.elf | `loesung_servomotor.cpp` (Stufe 3, ELF des Nutzers 26.11.2026) |
| wassertank.elf | `loesung_wassertank.cpp` (Stufe 4★ mit Hysterese 40–60 % + Abtastzeit 20 ms, ELF des Nutzers 27.11.2026, 0.12.2; neu gebaut mit 9600 Baud 30.11.2026, 0.13.10) |

Seit 0.13.0 (ELFs des Nutzers 28.11.2026, geprüft mit `test/loesungen.test.ts`):

| Datei | Quelle |
|---|---|
| codeschloss.elf | `loesung_codeschloss.cpp` (= `main_codeschloss.cpp` Stufe 3, braucht `lib_deps = chris--a/Keypad@^3.1.1`) |
| drehzahl.elf | `loesung_drehzahl.cpp` (= `main_drehzahl.cpp` Stufe 3) |
| rfid-zutritt.elf | `loesung_rfid_zutritt.cpp` (= `main_rfid.cpp` Stufe 3) |
| meldeleuchten.elf | `loesung_meldeleuchten.cpp` (= `main_meldeleuchten.cpp` Stufe 3) |
| i2c-ampel.elf | `loesung_i2c_ampel.cpp` (= `main_i2c_ampel.cpp` Stufe 3) |

PlatformIO-Einstellungen zum Neubauen: `sketches/pio-vorlage/platformio.ini` und `sketches/pio-vorlage/boards/nucleo_c031c6.json`
(im Quelltext-Paket). Alle Stufen der Schüler-Sketche auf einmal: `sketches/stufentest/` (`python erzeuge.py`, dann bauen).
Arbeitsvorlage für eigene Projekte: `sketches/vorlage-blinkly/` (vollständiges PlatformIO-Projekt). Alle Sketche nutzen seit 0.13.8 `Serial.begin(9600)`;
seit 0.13.10 sind auch alle eingebauten ELFs mit 9600 gebaut.

Seit 0.15.1 (ELF des Nutzers 03.12.2026, geprüft mit `test/bottles.test.ts` und `test/fastforward-diff.test.ts`):

| Datei | Quelle |
|---|---|
| foerderband-zaehler.elf | `loesung_foerderband_zaehler.cpp` (Musterlösung + Serial-Zusatz; gebaut mit `sketches/nachbauen/`) |

Seit 0.15.3 (von Claude gebaut mit PlatformIO, Framework 4.30100.0, `sketches/nachbauen/`; geprüft mit `test/awning.test.ts`,
`test/fastforward-diff.test.ts` und `test/loesungen.test.ts`):

| Datei | Quelle |
|---|---|

Seit 0.16.0 (von Claude gebaut mit PlatformIO, **neuer STM32duino-Kern 3.x, Framework 4.30100.0**, `sketches/nachbauen/`;
geprüft mit `test/weather.test.ts`, `test/rfid.test.ts`, `test/stufen-elf.test.ts`, `test/fastforward-diff.test.ts` und `test/loesungen.test.ts`):

| Datei | Quelle |
|---|---|
| wetterstation-mqtt.elf | `loesung_wetterstation.cpp` (= `main_wetterstation.cpp` mit STUFE 5: MQTT über ESP-AT, QoS 0/1/2, Retain, Abo, Last Will) |
| rfid-zutritt.elf | `loesung_rfid_zutritt.cpp` neu gebaut: `Uart Serial1(PB7, PB6);` statt `HardwareSerial` (neuer Kern) |

Seit 0.21.0 (gebaut von Claude mit PlatformIO, framework-arduinoststm32 4.30100.0 = STM32duino 3.1.0, 20.12.2026;
geprüft mit `test/awning.test.ts`, `test/loesungen.test.ts` und `test/fastforward-diff.test.ts`; Kopie auch in
`packages/core/test/fixtures/markise.elf`):

| Datei | Quelle |
|---|---|
| markise.elf | `loesung_markise.cpp` (= `main_markise.cpp` mit allen Aufgaben; Entprellen mit CHANGE und 30 ms Ruhe) |
