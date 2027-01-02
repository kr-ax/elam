# Vorlage „Blinkly“ für die Arduino IDE

Arduino-Sketch für das NUCLEO-C031C6 – Ausgangspunkt für eigene Programme im Simulator Machinula, wenn man lieber mit der
**Arduino IDE** als mit PlatformIO arbeitet. Inhalt und Aufgabe sind dieselben wie in [`vorlage-blinkly`](../vorlage-blinkly).

## Einmal einrichten (Arduino IDE 2)

1. Die Arduino IDE startet auf Englisch. **File → Preferences…** (Datei → Einstellungen…) öffnen und bei **Language** (Sprache)
   **Deutsch** wählen.
2. Im selben Fenster bei **Additional Boards Manager URLs** (Zusätzliche Boardverwalter-URLs) eintragen:
   `https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json`
3. Mit **OK** bestätigen. Die Arduino IDE startet neu, jetzt auf Deutsch.
4. Links die **Board-Verwaltung** (Boards Manager) öffnen, nach `STM32` suchen und **STM32 MCU based boards** von
   STMicroelectronics installieren (geprüft mit Version 3.1.0). Das dauert einige Minuten.
5. **Werkzeuge → Board → STM32 MCU based boards → Nucleo-64** (Tools → Board → …) wählen. Bei **Werkzeuge → Board part number**
   ist **Nucleo C031C6** schon eingestellt. Sonst dort auswählen.

## Arbeiten

1. Den Ordner `Blinkly` kopieren und umbenennen – **Ordner und `.ino`-Datei müssen gleich heißen** (z. B. `Ampel/Ampel.ino`).
2. Sketch in der Arduino IDE öffnen und schreiben.
3. **Sketch → Kompilierte Binärdatei exportieren** (`Strg+Alt+S`). Es entsteht
   `build/STMicroelectronics.stm32.Nucleo_64/<Sketch>.ino.elf`.
4. In **VS Code** mit **Datei → Ordner öffnen…** (File → Open Folder…) den Sketch-Ordner öffnen (oder den Sketchbook-Ordner, in dem
   die Sketch-Ordner liegen). Oben erscheint ein Balken: Dort auf **Verwalten** (Manage) klicken, dann auf **Vertrauen** (Trust).
   Das Fenster danach mit **✕** schließen.
5. Im Explorer **Doppelklick auf `aufbau.machinula`**, dann **Im Machinula-Fenster öffnen**: Machinula öffnet sich mit dem Versuchsaufbau „Blinkly mit
   LED an D13“ (LED mit 220 Ω an PA5). Machinula findet die `.ino.elf` selbst und lädt sie nach jedem neuen Export automatisch
   neu; gestartet wird mit **▶**. Liegen mehrere Sketche im
   Ordner, nimmt Machinula den zuletzt exportierten. Ohne Versuchsaufbau: Befehlspalette (`Strg+Umschalt+P`) →
   **Machinula: Simulator öffnen**.

Machinula selbst läuft in VS Code; die Arduino IDE dient nur zum Schreiben und Übersetzen. Auf die echte Platine lädt man wie
gewohnt mit **Hochladen**.

## Hinweis zur Bibliothek Keypad (Codeschloss)

Mit dem STM32-Core 3.x ersetzt `Keypad.h` (Version 3.1.1) die Funktion `pinMode()` durch eine Nachbildung. Folgen:
Ausgänge stehen nach `pinMode(…, OUTPUT)` zunächst auf HIGH (deshalb schalten die Sketche sie danach ausdrücklich aus),
und `INPUT_PULLUP` schaltet keinen Pull-up-Widerstand ein. Das gilt genauso für PlatformIO. Deshalb hat das Codeschloss
in Machinula externe Pull-up-Widerstände (10 kΩ nach 3,3 V) an den vier Zeilen – so muss es auch auf der echten Platine aufgebaut werden.

## Lizenz

Vorlage und Sketch: GNU GPL Version 3 oder später (siehe `LICENSE`), Copyright (c) 2026 Alexander Kramer.
