<p align="center"><img src="docs/bilder/en/kopf.svg" alt="Machinula – The microcontroller workshop. Write programs for the microcontroller and try them out without a board" width="100%"></p>

<p align="center"><b>🌐 <a href="README.md">Diese Seite auf Deutsch lesen</a></b></p>

<p align="center">Write a sketch in <b>PlatformIO</b> or the <b>Arduino IDE</b>, build it and try it out in Machinula.<br>Machinula simulates the <b>NUCLEO-C031C6</b> board and the connected hardware, in English and German.</p>

<p align="center">
  <a href="https://github.com/kr-ax/machinula/raw/main/download/machinula-0.37.2.vsix"><img src="docs/bilder/en/knopf-vscode.svg" alt="Download for VS Code" width="250"></a>
  <a href="https://github.com/kr-ax/machinula/raw/main/download/machinula-html-0.37.2.zip"><img src="docs/bilder/en/knopf-browser.svg" alt="Download for the browser" width="250"></a>
  <a href="https://github.com/kr-ax/machinula/raw/main/download/machinula-handbuch-html-0.37.2.zip"><img src="docs/bilder/en/knopf-handbuch.svg" alt="Download the manual" width="250"></a>
</p>

<p align="center"><img src="docs/bilder/en/machinula-in-aktion.webp" alt="Machinula in action: the barrier closes and a train passes the level crossing, then the lights go down in the cinema and the film starts" width="100%"></p>

<p align="center">
  📦 <b><a href="download/README.en.md">Templates</a></b> &nbsp;·&nbsp;
  📄 <b><a href="docs/Machinula-Manual.pdf">Manual as PDF</a></b>
</p>

<p align="center">Up to version 0.36.1 Machinula was called <b>ELAM</b>. Your <code>.elam</code> files and programs keep working.</p>

## What Machinula can do

<table>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/en/kachel-prozessor.webp" alt="Real processor" width="100%"><br><b>Real processor</b><br>Your program runs instruction by instruction on a simulated Cortex-M0+.</td>
<td width="50%" valign="top"><img src="docs/bilder/en/kachel-signale.webp" alt="Make signals visible" width="100%"><br><b>Make signals visible</b><br>The timing diagram shows every edge and decodes I2C, SPI and UART.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/bilder/en/kachel-versuchsaufbau.webp" alt="Build your own circuits" width="100%"><br><b>Build your own circuits</b><br>51 parts on the NUCLEO, with circuit check, current flow and probes.</td>
<td width="50%" valign="top"><img src="docs/bilder/en/kachel-wlan.webp" alt="Web page from the microcontroller" width="100%"><br><b>Web page from the microcontroller</b><br>With the Wi-Fi module you operate your circuit from a web page. VS Code can also use the real network.</td>
</tr>
</table>

## Videos (in German)

Click a picture to download the video.

<table>
<tr>
<td width="50%" valign="top"><a href="https://github.com/kr-ax/machinula/raw/main/docs/videos/Machinula-Trailer.mp4"><img src="docs/videos/Machinula-Trailer.webp" alt="Trailer: Machinula in 4 minutes" width="100%"></a><br><b>Trailer: Machinula in 4 minutes</b><br>4:16 min, 31 MB</td>
<td width="50%" valign="top"><a href="https://github.com/kr-ax/machinula/raw/main/docs/videos/Machinula-Tutorial-1-Browser.mp4"><img src="docs/videos/Machinula-Tutorial-1-Browser.webp" alt="Tutorial: Machinula in the browser" width="100%"></a><br><b>Tutorial: Machinula in the browser</b><br>1:28 min, 4 MB</td>
</tr>
<tr>
<td width="50%" valign="top"><a href="https://github.com/kr-ax/machinula/raw/main/docs/videos/Machinula-Tutorial-2-PlatformIO.mp4"><img src="docs/videos/Machinula-Tutorial-2-PlatformIO.webp" alt="Tutorial: project with PlatformIO" width="100%"></a><br><b>Tutorial: project with PlatformIO</b><br>3:22 min, 12 MB</td>
<td width="50%" valign="top"><a href="https://github.com/kr-ax/machinula/raw/main/docs/videos/Machinula-Tutorial-3-Arduino-IDE.mp4"><img src="docs/videos/Machinula-Tutorial-3-Arduino-IDE.webp" alt="Tutorial: Machinula with the Arduino IDE" width="100%"></a><br><b>Tutorial: Machinula with the Arduino IDE</b><br>3:42 min, 13 MB</td>
</tr>
</table>

## Scenarios

Each scenario has illustrated hardware, inputs you can operate and a built-in sample solution.

<table>
<tr>
<td width="33%" valign="top"><img src="docs/bilder/en/ls-ampel.webp" alt="Traffic light" width="100%"><br><b>Traffic light</b></td>
<td width="33%" valign="top"><img src="docs/bilder/en/ls-foerderband.webp" alt="Conveyor" width="100%"><br><b>Conveyor</b></td>
<td width="33%" valign="top"><img src="docs/bilder/en/ls-markise.webp" alt="Awning" width="100%"><br><b>Awning</b></td>
</tr>
<tr>
<td width="33%" valign="top"><img src="docs/bilder/en/ls-wassertank.webp" alt="Water tank" width="100%"><br><b>Water tank</b></td>
<td width="33%" valign="top"><img src="docs/bilder/en/ls-schrittmotor.webp" alt="Stepper motor" width="100%"><br><b>Stepper motor</b></td>
<td width="33%" valign="top"><img src="docs/bilder/en/ls-wetterstation.webp" alt="Weather station" width="100%"><br><b>Weather station</b></td>
</tr>
</table>

<details>
<summary><b>Show all scenarios</b></summary>

| Group | Scenarios |
|---|---|
| GPIOs | Blinkly, traffic light, traffic light with induction loop (also with 7-segment display), visitor counter with push button, stepper motor with H-bridge, code lock with matrix keypad |
| Timer | Level crossing with train, speed measurement with capture/compare, bottle conveyor with counter, awning with wind sensor |
| PWM | Servo motor, barrier with servo, bottle conveyor |
| ADC | Water tank with level sensor, twilight switch |
| DAC | Cinema with dimmable light |
| UART / MQTT | Access with RFID card, weather station with Wi-Fi module |
| SPI / I2C | Indicator lights with 74HC595, traffic light via PCF8574 |

</details>

## Installation

<details>
<summary><b>In VS Code</b></summary>

1. Download the version for **VS Code** above.
2. In VS Code choose **Extensions → ⋯ → Install from VSIX…**.
3. Open the template, build the program, then double-click `aufbau.machinula` and choose **Im Machinula-Fenster öffnen** (open in Machinula window).
   Switch to English with the globe button at the bottom left and press **▶**.
   Machinula finds the firmware by itself and reloads it after every build.

| | PlatformIO | Arduino IDE 2 |
|---|---|---|
| Template | [machinula-template-blinkly.zip](https://github.com/kr-ax/machinula/raw/main/download/machinula-template-blinkly.zip) | [machinula-template-arduino.zip](https://github.com/kr-ax/machinula/raw/main/download/machinula-template-arduino.zip) (board **Nucleo-64 → Nucleo C031C6**) |
| Build | Check mark ✓ | **Sketch → Export Compiled Binary** |

The source code of the sample solutions with English comments is in
[`packages/vscode-extension/loesungen/quellen/en`](packages/vscode-extension/loesungen/quellen/en).

</details>

<details>
<summary><b>In the browser, without VS Code</b></summary>

1. Download the version for the **browser** above and unpack it.
2. Double-click `machinula-0.37.2.html`. No installation and no internet connection needed.
3. Build your program, drag `firmware.elf` (Arduino IDE: `.ino.elf`) into the window and press **▶**.
   Every scenario also has a built-in sample solution.

Drag the file in again after each build. The browser remembers your circuits; save them as a `.machinula` file with “Save as …”.

</details>

## Reference

<details>
<summary><b>Documents by ST about the board and the microcontroller</b></summary>

- [UM2953 board manual](https://www.st.com/resource/en/user_manual/um2953-stm32-nucleo64-board-mb1717-stmicroelectronics.pdf)
- [DS13867 datasheet](https://www.st.com/resource/en/datasheet/stm32c031c6.pdf)
- [RM0490 reference manual](https://www.st.com/resource/en/reference_manual/rm0490-stm32c0-series-advanced-armbased-32bit-mcus-stmicroelectronics.pdf)

</details>

<details>
<summary><b>Building Machinula yourself</b></summary>

Requirement: Node.js 22.18 or later.

```bash
npm ci
cd packages/vscode-extension
npm run build && npm run package     # creates the .vsix
npm test                             # tests (core: cd packages/core && npm test)
```

| Folder | Contents |
|---|---|
| [`packages/core`](packages/core) | simulator core |
| [`packages/vscode-extension`](packages/vscode-extension) | extension for VS Code |
| [`packages/web`](packages/web) | HTML file for the browser |
| [`docs/handbuch`](docs/handbuch) | text and pictures of the manual; `bauen.py` turns them into web page and PDF |
| [`sketches`](sketches) | sketches and templates |

</details>

## Questions, bugs, ideas?

Open an [issue](https://github.com/kr-ax/machinula/issues). You need a free GitHub account for this.
Please do not include personal data, issues are public.

## License

Copyright (c) 2026 Alexander Kramer. Machinula, its manual, templates, examples and sample solutions are licensed under the
[GNU GPL version 3 or later](LICENSE). Up to version 0.36.0 the MIT License applied. The sample solutions contain code from STM32duino and other
libraries (including LGPL 2.1), see [THIRD-PARTY-NOTICES](packages/vscode-extension/THIRD-PARTY-NOTICES.md).
STM32, STM32duino and NUCLEO are trademarks of STMicroelectronics, Arm and Cortex are trademarks of Arm Limited;
Machinula is an independent project with no connection to ST or Arm. Developed with the support of AI (Claude, Anthropic).
