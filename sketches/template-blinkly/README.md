# Machinula – Template “Blinkly”

Ready-made PlatformIO project for the NUCLEO-C031C6 – starting point for your own programs in the Machinula simulator
(the same template for the Arduino IDE: [`template-arduino`](../template-arduino))
and on the real board.

## Contents

| File | Purpose |
|---|---|
| `platformio.ini` | Board, framework, pin assignment of the NUCLEO, baud rate 9600 |
| `boards/nucleo_c031c6.json` | Board description – **do not delete** (otherwise “Unknown board ID”); based on PlatformIO (Apache 2.0), see `boards/README.md` |
| `lib/PinWlan` | library for the Wi-Fi module ESP32-C3, only used with `#include <PinWlan.h>`, see `lib/PinWlan/README.md` |
| `src/main.cpp` | Blinkly: LED LD4 (PA5) blinks at 1 Hz, output on the console |
| `aufbau.machinula` | Circuit “Blinkly with LED at D13” (LED with 220 Ω at PA5) – **double-click, then “Open in Machinula window”** shows this circuit in Machinula |
| `.vscode/extensions.json` | suggests PlatformIO and Machinula for installation |

## New project from the template

1. Copy and rename the folder (e.g. `traffic-light-miller`).
2. Open the folder in VS Code: **File → Open Folder…**.
3. A bar appears at the top. Click **Manage** there, then **Trust**. Otherwise PlatformIO cannot build. Then close the window
   with **✕**.
4. Only with your first project: PlatformIO now sets itself up. This takes a few minutes. Do not close VS Code in the meantime.
   At the end, click **Reload Now**. With every further project, just wait briefly until PlatformIO has set it up.
5. Edit `src/main.cpp` – fill in name, class and date.
6. Build: click the check mark ✓ at the top right. The file is created at `.pio/build/nucleo_c031c6/firmware.elf`.
7. Simulator: **double-click `aufbau.machinula`** in the Explorer, then **Open in Machinula window**. Machinula opens with the
   circuit, finds the `firmware.elf` automatically and reloads it after every new build (without starting it).
   Press **▶** (Start) – LED1 blinks together with LD4.
   For a scenario: choose it at the top of Machinula (or Command Palette `Ctrl+Shift+P` → **Machinula: Open simulator**).
8. Real board: connect the board via USB and click the arrow → (Upload) in the status bar at the bottom.
   Console: plug icon (Serial Monitor), baud rate 9600.

Machinula starts in German: the first time, the two entries are called **Im Machinula-Fenster öffnen** and **Machinula: Simulator öffnen**.
The button with the globe at the bottom left of Machinula switches to English.

Note: The normal PowerShell terminal does not know the command `pio` – use the check mark ✓ or open a PlatformIO
terminal with *PlatformIO: New Terminal*.

## License

Template and sketch: GNU GPL version 3 or later (see `LICENSE`), Copyright (c) 2026 Alexander Kramer. The board file is licensed under the Apache License 2.0
(see `boards/README.md`). PlatformIO downloads the Keypad library when building; it is not part of the template.
