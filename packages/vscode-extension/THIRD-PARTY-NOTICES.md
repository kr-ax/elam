# Lizenzhinweise / Drittanbieter-Komponenten

**Machinula – Die Mikrocontroller-Werkstatt** (Simulator-Kern und VS-Code-Erweiterung, früher „m0plus“, bis 0.36.1 „ELAM“): Copyright (c) 2026 Alexander Kramer. Erstellt mit Unterstützung durch KI (Claude, Anthropic).

Machinula ist freie Software: Du darfst es unter den Bedingungen der GNU General Public License, wie von der Free Software Foundation
veröffentlicht, weitergeben und verändern, entweder nach Version 3 der Lizenz oder (nach deiner Wahl) nach jeder späteren Version.
Machinula wird ohne jede Gewähr weitergegeben. Lizenztext: `LICENSE.txt`, Quelltext: https://github.com/kr-ax/machinula

Machinula is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License, version 3 or
(at your option) any later version. It comes without any warranty. License text: `LICENSE.txt`, source code: https://github.com/kr-ax/machinula

Der Simulator selbst enthält keine fremden Laufzeit-Bibliotheken (nur eigener Code, gebündelt mit esbuild).

## Musterlösungen (`loesungen/*.elf`)

Die ELF-Dateien sind mit PlatformIO für das NUCLEO-C031C6 übersetzte Programme. Sie enthalten außer dem eigenen
Sketch-Code (GNU GPL 3 oder später, Quellen in `loesungen/quellen/`) statisch eingebundenen Code dieser Projekte:

| Komponente | Lizenz | Quelle |
|---|---|---|
| STM32duino Arduino-Core (Arduino-API-Teile, z. B. `Print`, `WString`) | GNU LGPL 2.1 | https://github.com/stm32duino/Arduino_Core_STM32 |
| STM32Cube HAL/LL-Treiber und CMSIS (STMicroelectronics, Arm) | BSD-3-Clause bzw. Apache-2.0 | https://github.com/stm32duino/Arduino_Core_STM32 |
| Keypad-Bibliothek (Mark Stanley, Alexander Brevig) – nur `codeschloss.elf` | GNU LGPL 2.1 laut Quelltext-Kopf (im Arduino-Bibliotheksverzeichnis als GPL 3.0 geführt) | https://github.com/Chris--A/Keypad |
| Wire, SPI, HardwareSerial (Teil des STM32duino-Cores) | GNU LGPL 2.1 | wie oben |

Hinweis zu LGPL/GPL: Die vollständigen Quelltexte der Sketche liegen in `loesungen/quellen/`; die Bibliotheken sind
frei unter den oben genannten Adressen erhältlich. Damit lassen sich alle ELFs mit PlatformIO jederzeit neu
übersetzen bzw. mit geänderten Bibliotheken neu binden. Einstellungen (Vorlage im Quelltext-Paket unter
`sketches/vorlage-blinkly/`): `platform = ststm32`, `board = nucleo_c031c6` mit Board-Datei `boards/nucleo_c031c6.json`,
`framework = arduino`, `board_build.mcu = stm32c031c6tx`, `board_build.variant = STM32C0xx/C031C(4-6)(T-U)`,
`board_build.arduino.variant_h = variant_NUCLEO_C031C6.h`, `build_flags = -DSTM32C031xx`, für das Codeschloss
zusätzlich `lib_deps = chris--a/Keypad@^3.1.1`.
Die vollständigen Lizenztexte liegen bei: `lizenzen/lgpl-2.1.txt` und `LICENSE.txt` (GPL 3)
(auch unter https://www.gnu.org/licenses/).

## Datenblätter und Marken

Datenblätter (STMicroelectronics, Parallax, Omron, Texas Instruments/NXP u. a.) werden nicht mitgeliefert; in den
Szenarien wird nur auf die Bauteile verwiesen. Produkt- und Firmennamen sind Marken ihrer jeweiligen Inhaber.

## Haftung

Die Software dient dem Unterricht und wird ohne jede Gewähr bereitgestellt (siehe `LICENSE.txt`). Der Simulator
bildet den STM32C031C6 nur teilweise nach; Ergebnisse können vom echten Board abweichen.
