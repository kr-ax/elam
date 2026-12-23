# ELAM – Educational Lab for Automation and Microcontrollers

🌐 [Deutsch](README.md)

ELAM is an extension for Visual Studio Code that simulates programs for the **NUCLEO-C031C6** board
(STM32C031C6, Arm Cortex-M0+) without any real hardware. You write the sketch with the Arduino framework
(STM32duino) in **PlatformIO** or the **Arduino IDE**, build it, and see in ELAM what the microcontroller and the
connected hardware do with it. The interface is available in English and German.

> ⬇️ **Download:** [**elam-0.25.0.vsix**](https://github.com/kr-ax/elam/raw/main/download/elam-0.25.0.vsix) for VS Code ·
> [**elam-html-0.26.0.zip**](https://github.com/kr-ax/elam/raw/main/download/elam-html-0.26.0.zip) for the browser ·
> Templates: [PlatformIO](https://github.com/kr-ax/elam/raw/main/download/elam-template-blinkly.zip) ·
> [Arduino IDE](https://github.com/kr-ax/elam/raw/main/download/elam-template-arduino.zip)
>
> 📖 **Manual:** [ELAM-Manual.pdf](docs/ELAM-Manual.pdf) – installation, operation, all scenarios with
> tasks and sample solutions, circuits and parts · 📝 [Changes](CHANGELOG.md) (in German)

ELAM starts in German. **The button with the globe at the bottom left switches to English**; ELAM remembers your choice.

![Start page with the mascot Elam](docs/bilder/en/start.png)

## What ELAM can do

- **Real processor:** ELAM runs the finished `.elf` instruction by instruction on a simulated Cortex-M0+.
  GPIO, timers, PWM, ADC, interrupts, USART, SPI and I2C are modeled after the reference manual of the STM32C031.
- **Scenarios** with illustrated hardware, inputs you can operate and a built-in sample solution.
- **Observe:** signals (timing diagram with decoded bus bytes), pins, timers, MQTT packets and, for advanced users,
  the processor (assembler, memory, stack, pipeline).
- **Circuits:** build your own circuits with 41 parts on the NUCLEO, with a circuit check, current flow and probes.

![Split view: I2C traffic light and its signals](docs/bilder/en/geteilte-ansicht.png)

| Group | Scenarios |
|---|---|
| GPIOs | Blinkly, traffic light, traffic light with induction loop (also with 7-segment display), visitor counter with push button, stepper motor with H-bridge, code lock with matrix keypad |
| Timer | Level crossing with train, speed measurement with capture/compare, bottle conveyor with counter, awning with wind sensor |
| PWM | Servo motor, barrier with servo, bottle conveyor |
| ADC | Water tank with level sensor, twilight switch |
| UART / MQTT | Access with RFID card, weather station with Wi-Fi module |
| SPI / I2C | Indicator lights with 74HC595, traffic light via PCF8574 |

![Circuit with LCD 1602](docs/bilder/en/versuchsaufbau.png)

## Installation

1. Download [elam-0.25.0.vsix](https://github.com/kr-ax/elam/raw/main/download/elam-0.25.0.vsix).
2. In VS Code choose **Extensions → ⋯ → Install from VSIX…**.
3. Open the template, build the program, then double-click `aufbau.elam` and choose **Im ELAM-Fenster öffnen** (open in ELAM window).
   Switch to English with the globe button at the bottom left and press **▶**.
   ELAM finds the firmware by itself and reloads it after every build.

| | PlatformIO | Arduino IDE 2 |
|---|---|---|
| Template | [`sketches/template-blinkly`](sketches/template-blinkly) | [`sketches/template-arduino`](sketches/template-arduino) (board **Nucleo-64 → Nucleo C031C6**) |
| Build | Check mark ✓ | **Sketch → Export Compiled Binary** |

The source code of the sample solutions with English comments is in
[`packages/vscode-extension/loesungen/quellen/en`](packages/vscode-extension/loesungen/quellen/en).

### Without VS Code: ELAM in the browser

1. Download and unpack [elam-html-0.26.0.zip](https://github.com/kr-ax/elam/raw/main/download/elam-html-0.26.0.zip).
2. Double-click `elam-0.26.0.html`. No installation and no internet connection needed.
3. Build your program, drag `firmware.elf` (Arduino IDE: `.ino.elf`) into the window and press **▶**.

Drag the file in again after each build. The browser remembers your circuits; save them as an `.elam` file with “Save as …”.

## Building ELAM yourself

Requirement: Node.js 22.18 or later.

```bash
npm ci
cd packages/vscode-extension
npm run build && npm run package     # creates the .vsix
npm test                             # tests (core: cd packages/core && npm test)
```

Core: `packages/core` · Extension: `packages/vscode-extension` · Browser: [`packages/web`](packages/web) · Sketches and templates: `sketches`.

## Documents by ST

[UM2953 board manual](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf) ·
[DS13867 datasheet](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf) ·
[RM0490 reference manual](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf)

## License

[MIT](LICENSE), Copyright (c) 2026 Alexander Kramer. The sample solutions contain code from STM32duino and other
libraries (including LGPL 2.1), see [THIRD-PARTY-NOTICES](packages/vscode-extension/THIRD-PARTY-NOTICES.md).
STM32, STM32duino and NUCLEO are trademarks of STMicroelectronics, Arm and Cortex are trademarks of Arm Limited;
ELAM is an independent project with no connection to ST or Arm. Developed with the support of AI (Claude, Anthropic).
