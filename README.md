# ELAM – Educational Lab for Automation and Microcontrollers

🌐 [English](README.en.md)

ELAM ist eine Erweiterung für Visual Studio Code, die Programme für das Board **NUCLEO-C031C6**
(STM32C031C6, Arm Cortex-M0+) simuliert, ganz ohne echte Platine. Den Sketch schreibt man mit dem Arduino-Framework
(STM32duino) in **PlatformIO** oder in der **Arduino IDE**, baut ihn und sieht in ELAM, was der Mikrocontroller und die
angeschlossene Hardware damit tun. Die Oberfläche gibt es auf Deutsch und Englisch.

> ⬇️ **Download:** [**elam-0.25.0.vsix**](https://github.com/kr-ax/elam/raw/main/download/elam-0.25.0.vsix) für VS Code ·
> [**elam-html-0.26.0.zip**](https://github.com/kr-ax/elam/raw/main/download/elam-html-0.26.0.zip) für den Browser ·
> Vorlagen: [PlatformIO](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-blinkly.zip) ·
> [Arduino IDE](https://github.com/kr-ax/elam/raw/main/download/elam-vorlage-arduino.zip) ·
> [Versuchsaufbau mit LCD](https://github.com/kr-ax/elam/raw/main/download/elam-aufbau-lcd.zip)
>
> 📖 **Handbuch:** [ELAM-Handbuch.pdf](docs/ELAM-Handbuch.pdf) – Installation, Bedienung, alle Lernsituationen mit
> Aufgaben und Musterlösungen, Versuchsaufbau und Bauteile · 📝 [Änderungen](CHANGELOG.md)

![Startseite mit dem Maskottchen Elam](docs/bilder/start.png)

## Was ELAM kann

- **Echter Prozessor:** ELAM führt die fertige `.elf` Befehl für Befehl auf einem nachgebildeten Cortex-M0+ aus.
  GPIO, Timer, PWM, ADC, Interrupts, USART, SPI und I2C sind nach dem Referenzhandbuch des STM32C031 modelliert.
- **Lernsituationen** mit anschaulicher Hardware, bedienbaren Eingängen und eingebauter Musterlösung.
- **Beobachten:** Signale (Timing-Diagramm mit entschlüsselten Bus-Bytes), Pins, Timer, MQTT-Pakete und für
  Fortgeschrittene der Prozessor (Assembler, Speicher, Stack, Pipeline).
- **Versuchsaufbau:** eigene Schaltungen mit 41 Bauteilen am NUCLEO zusammenstecken, mit Prüfung,
  Stromfluss und Messspitzen.

![Geteilte Ansicht: I2C-Ampel und ihre Signale](docs/bilder/geteilte-ansicht.png)

| Gruppe | Lernsituationen |
|---|---|
| GPIOs | Blinkly, Ampel, Ampel mit Kontaktschleife (auch mit 7-Segment-Anzeige), Besucherzähler mit Taster, Schrittmotor mit H-Brücke, Codeschloss mit Matrixtastatur |
| Timer | Bahnübergang mit Zug, Drehzahlmessung mit Capture-Compare, Flaschen-Förderband mit Zähler, Markise mit Windwächter |
| PWM | Servomotor, Schranke mit Servo, Flaschen-Förderband |
| ADC | Wassertank mit Füllstandssensor, Dämmerungsschalter |
| UART / MQTT | Zutritt mit RFID-Karte, Wetterstation mit WLAN-Modul |
| SPI / I2C | Meldeleuchten mit 74HC595, Ampel über PCF8574 |

![Versuchsaufbau mit LCD 1602](docs/bilder/versuchsaufbau.png)

## Installation

1. [elam-0.25.0.vsix](https://github.com/kr-ax/elam/raw/main/download/elam-0.25.0.vsix) herunterladen.
2. In VS Code **Erweiterungen → ⋯ → Aus VSIX installieren …** wählen.
3. Vorlage öffnen, Programm bauen, dann `aufbau.elam` doppelklicken (oder **ELAM: Simulator öffnen**) und **▶** drücken.
   ELAM findet die Firmware selbst und lädt sie nach jedem Bauen neu.

| | PlatformIO | Arduino IDE 2 |
|---|---|---|
| Vorlage | [`sketches/vorlage-blinkly`](sketches/vorlage-blinkly) | [`sketches/vorlage-arduino`](sketches/vorlage-arduino) (Board **Nucleo-64 → Nucleo C031C6**) |
| Bauen | Häkchen ✓ | **Sketch → Kompilierte Binärdatei exportieren** |

Einzelheiten stehen im Handbuch.

### Ohne VS Code: ELAM im Browser

1. [elam-html-0.26.0.zip](https://github.com/kr-ax/elam/raw/main/download/elam-html-0.26.0.zip) herunterladen und entpacken.
2. `elam-0.26.0.html` doppelklicken. Es braucht keine Installation und kein Internet.
3. Programm bauen, die `firmware.elf` (Arduino IDE: `.ino.elf`) ins Fenster ziehen und **▶** drücken.

Nach jedem Bauen die Datei neu hineinziehen. Versuchsaufbauten merkt sich der Browser, als `.elam`-Datei sichert man sie mit
„Speichern unter …“.

## Selbst bauen

Voraussetzung: Node.js ab 22.18.

```bash
npm ci
cd packages/vscode-extension
npm run build && npm run package     # erzeugt die .vsix
npm test                             # Tests (Kern: cd packages/core && npm test)
```

Kern: `packages/core` · Erweiterung: `packages/vscode-extension` · Browser: [`packages/web`](packages/web) · Sketche und Vorlagen: `sketches`.

## Unterlagen von ST

[UM2953 Board-Handbuch](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf) ·
[DS13867 Datenblatt](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf) ·
[RM0490 Referenzhandbuch](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf)

## Lizenz

[MIT](LICENSE), Copyright (c) 2026 Alexander Kramer. Die Musterlösungen enthalten Code aus STM32duino und weiteren
Bibliotheken (u. a. LGPL 2.1), siehe [THIRD-PARTY-NOTICES](packages/vscode-extension/THIRD-PARTY-NOTICES.md).
STM32, STM32duino und NUCLEO sind Marken von STMicroelectronics, Arm und Cortex Marken von Arm Limited;
ELAM ist ein unabhängiges Projekt ohne Verbindung zu ST oder Arm. Entwickelt mit Unterstützung durch KI (Claude, Anthropic).
