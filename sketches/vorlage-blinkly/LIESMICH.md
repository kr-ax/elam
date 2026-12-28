# ELAM – Arbeitsvorlage „Blinkly“

Fertiges PlatformIO-Projekt für das NUCLEO-C031C6 – Ausgangspunkt für eigene Programme im Simulator ELAM
(dieselbe Vorlage für die Arduino IDE: [`vorlage-arduino`](../vorlage-arduino))
und auf dem echten Board.

## Inhalt

| Datei | Zweck |
|---|---|
| `platformio.ini` | Board, Framework, Pinbelegung des NUCLEO, Baudrate 9600 |
| `boards/nucleo_c031c6.json` | Board-Beschreibung – **nicht löschen** (sonst „Unknown board ID“); beruht auf PlatformIO (Apache 2.0), siehe `boards/LIESMICH.md` |
| `lib/ElamWlan` | Bibliothek für das WLAN-Modul ESP32-C3, wird nur mit `#include <ElamWlan.h>` benutzt, siehe `lib/ElamWlan/LIESMICH.md` |
| `src/main.cpp` | Blinkly: LED LD4 (PA5) blinkt mit 1 Hz, Ausgabe auf der Konsole |
| `aufbau.elam` | Versuchsaufbau „Blinkly mit LED an D13“ (LED mit 220 Ω an PA5) – **Doppelklick, dann „Im ELAM-Fenster öffnen“** zeigt diesen Aufbau in ELAM |
| `.vscode/extensions.json` | schlägt PlatformIO und ELAM zur Installation vor |

## Neues Projekt aus der Vorlage

1. Ordner kopieren und umbenennen (z. B. `ampel-mueller`).
2. Ordner in VS Code öffnen (*Datei → Ordner öffnen*).
3. `src/main.cpp` bearbeiten – Name, Klasse, Datum eintragen.
4. Bauen: oben rechts auf das Häkchen ✓ klicken. Die Datei entsteht unter `.pio/build/nucleo_c031c6/firmware.elf`.
5. Simulator: im Explorer **Doppelklick auf `aufbau.elam`**, dann **Im ELAM-Fenster öffnen**. ELAM öffnet sich mit dem
   Versuchsaufbau, findet die `firmware.elf` automatisch und lädt sie nach jedem neuen Build neu (ohne zu starten).
   **▶** (Start) drücken – LED1 blinkt mit LD4.
   Für eine Lernsituation: oben in ELAM auswählen (oder Befehlspalette `Strg+Umschalt+P` → **ELAM: Simulator öffnen**).
6. Echtes Board: Board per USB anschließen, unten in der Statusleiste auf den Pfeil → (Upload) klicken.
   Konsole: Stecker-Symbol (Serial Monitor), Baudrate 9600.

Hinweis: Im normalen PowerShell-Terminal ist der Befehl `pio` unbekannt – Häkchen ✓ benutzen oder über
*PlatformIO: New Terminal* ein PlatformIO-Terminal öffnen.

## Lizenz

Vorlage und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE`), Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`). Die Bibliothek Keypad wird von PlatformIO beim Bauen heruntergeladen und ist nicht Teil der Vorlage.
