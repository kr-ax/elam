# Machinula – Beispiel „WLAN mit MQTT und Webserver“ (seit Version 0.35.0)

PlatformIO-Projekt mit Aufbau-Datei `aufbau.machinula`: Der NUCLEO-C031C6 schickt über das WLAN-Modul ESP32-C3 die Temperatur an einen
MQTT-Broker und schaltet eine LED, wenn eine Nachricht ankommt. Im Explorer **Doppelklick auf `aufbau.machinula`**, dann
**Im Machinula-Fenster öffnen**. Dateiformat, Bedienung und alle Bauteile: siehe [`../aufbau-beispiel/LIESMICH.md`](../aufbau-beispiel/LIESMICH.md).

| Datei | Zweck |
|---|---|
| `aufbau.machinula` | WLAN-Modul an D0/D1, Temperatursensor TMP36 an A0, LED mit Vorwiderstand an D7 |
| `src/main.cpp` | Temperatur alle 5 s senden, LED über MQTT und über eine eigene Webseite schalten |
| `lib/PinWlan` | Bibliothek für das WLAN-Modul, liegt auch in der Arbeitsvorlage |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly |

**Mit simuliertem Netz (Vorgabe):** Bauen, `aufbau.machinula` öffnen, **▶** (Start). B1 drücken: Das Programm schickt `an` an den eingebauten
Broker, bekommt die Nachricht zurück und schaltet die LED ein.

**Mit echtem Netz (nur in VS Code, Tempo 1×):**

1. In `src/main.cpp` Topics und Namen ändern, damit ihr niemandem in die Quere kommt.
2. Rechtsklick auf das WLAN-Modul → **Echtes Netz**, dann **▶**.
3. In einer MQTT-App denselben Broker und das Topic `…/licht` benutzen und `an` oder `aus` senden.
4. Zeiger auf das Modul setzen: Dort steht die Adresse der Webseite, z. B. `http://192.168.1.23:8080`.

Auf einem öffentlichen Broker kann jeder mitlesen und auch senden. Schickt nichts Persönliches.

## Lizenz

Beispiel, Sketch und Bibliothek PinWlan: GNU GPL Version 3 oder später (siehe `LICENSE`), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der
Apache License 2.0 (siehe `boards/LIESMICH.md`).
