# ELAM – Template “Blinkly”

Ready-made PlatformIO project for the NUCLEO-C031C6 – starting point for your own programs in the ELAM simulator
(the same template for the Arduino IDE: [`template-arduino`](../template-arduino))
and on the real board.

## Contents

| File | Purpose |
|---|---|
| `platformio.ini` | Board, framework, pin assignment of the NUCLEO, baud rate 9600 |
| `boards/nucleo_c031c6.json` | Board description – **do not delete** (otherwise “Unknown board ID”); based on PlatformIO (Apache 2.0), see `boards/README.md` |
| `lib/ElamWlan` | library for the Wi-Fi module ESP32-C3, only used with `#include <ElamWlan.h>`, see `lib/ElamWlan/README.md` |
| `src/main.cpp` | Blinkly: LED LD4 (PA5) blinks at 1 Hz, output on the console |
| `aufbau.elam` | Circuit “Blinkly with LED at D13” (LED with 220 Ω at PA5) – **double-click, then “Open in ELAM window”** shows this circuit in ELAM |
| `.vscode/extensions.json` | suggests PlatformIO and ELAM for installation |

## New project from the template

1. Copy and rename the folder (e.g. `traffic-light-miller`).
2. Open the folder in VS Code (*File → Open Folder*).
3. Edit `src/main.cpp` – fill in name, class and date.
4. Build: click the check mark ✓ at the top right. The file is created at `.pio/build/nucleo_c031c6/firmware.elf`.
5. Simulator: **double-click `aufbau.elam`** in the Explorer, then **Open in ELAM window**. ELAM opens with the
   circuit, finds the `firmware.elf` automatically and reloads it after every new build (without starting it).
   Press **▶** (Start) – LED1 blinks together with LD4.
   For a scenario: choose it at the top of ELAM (or Command Palette `Ctrl+Shift+P` → **ELAM: Open simulator**).
6. Real board: connect the board via USB and click the arrow → (Upload) in the status bar at the bottom.
   Console: plug icon (Serial Monitor), baud rate 9600.

ELAM starts in German: the first time, the two entries are called **Im ELAM-Fenster öffnen** and **ELAM: Simulator öffnen**.
The button with the globe at the bottom left of ELAM switches to English.

Note: The normal PowerShell terminal does not know the command `pio` – use the check mark ✓ or open a PlatformIO
terminal with *PlatformIO: New Terminal*.

## License

Template and sketch: GNU GPL version 3 or later (see `LICENSE`), Copyright (c) 2026 Alexander Kramer. The board file is licensed under the Apache License 2.0
(see `boards/README.md`). PlatformIO downloads the Keypad library when building; it is not part of the template.
