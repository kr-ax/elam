# Machinula – Template “Room with its own web page” (from version 0.36.0)

The NUCLEO-C031C6 offers a web page via the Wi-Fi module ESP32-C3: view the temperature with its history, dim the light, switch the socket
(relay), set the flap (servo). If you have not had a web page on the controller before, start with `template-webpage-buttons`.

![Circuit and web page](preview.png)

## Without a network: web page in Machinula

Works in the HTML version and in VS Code, without internet, without any permission and at any speed.

**HTML version, try it right away:**

1. Open Machinula in the browser and drag the file `aufbau.machinula` from this folder onto the window.
2. Do the same with the file `firmware.elf`. This is the program, already built.
3. Press **▶**. After about 3 s the console shows `Web server: ok`.
4. **Click** or tap **the Wi-Fi module**. The web page appears next to the circuit, and sliders and switch move light, relay and servo.

Without dragging, e.g. on a tablet: **Circuit → ⋯ → Open …** for the circuit, **▤ → Load another program …** for the program.

**VS Code, with your own changes:**

1. Open the folder and build the program (check mark ✓ at the bottom of the PlatformIO bar).
2. Double-click `aufbau.machinula`, then **Open in Machinula window**.
3. Press **▶** and click the Wi-Fi module.

Only the person in front of this Machinula window sees the page. Machinula displays it itself, because a browser cannot be a server for others.
Machinula starts in German, the button with the globe at the bottom left switches to English.

## With a network: web page for phones and other computers

Only works in VS Code.

1. Build and open the circuit as above.
2. **Right-click the Wi-Fi module → Real network.**
3. Leave the speed at **1×** and press **▶**.
4. Open **http://localhost:8081** in the browser of the same computer.
5. For a phone or another PC, the module shows the address: point at it, e.g. `http://192.168.1.23:8081`. Both devices must be in the same
   network, and the firewall must let the port through.

Clicking the module still shows the page in Machinula as well. There is no password: everyone in the same network can operate the page.

## Files

| File | Purpose |
|---|---|
| `src/main.cpp` | program: sensor, actuators, answers to the browser |
| `src/seite.h` | the web page in two texts: `SEITE` (content and appearance) and `SKRIPT` (behaviour) |
| `firmware.elf` | the program already built, for the HTML version |
| `room.html` | the same page as a file for designing, with made-up values |
| `aufbau.machinula` | Wi-Fi module at D0/D1, TMP36 at A0, LED at D3, relay at D8, servo at D9 |

## How it works

The browser loads the page once. After that the script asks for the values every second, the browser draws curve and sliders.

| Address | Effect |
|---|---|
| `/` and `/js` | page and script, separate because of the limit of about 2500 characters per answer |
| `/werte` | temperature;light;relay;flap, e.g. `21.5;80;1;90` |
| `/l?80` | light 0 … 100 % |
| `/r?1` | relay 0 or 1 |
| `/s?120` | flap 0 … 180° |

## Add another switch

Example “Heating” at D4 (in the circuit a second relay module or an LED with series resistor):

1. `SEITE`, below the line with “Socket”:
   `<section>Heating<button id="h" aria-label="Heating"></button></section>`
2. `SKRIPT`:
   - `zeige([t,l,r,s])` becomes `zeige([t,l,r,s,h])`
   - before `text()` in this function: `if(!('h' in neu))$('h').className=h==1?'on':''`
   - before the last line: `$('h').onclick=()=>{let an=!$('h').className;$('h').className=an?'on':'';neu.h=+an;hole()}`
3. `main.cpp`:
   - at the top `const int P_HEIZUNG = 4;` and `int heizung = 0;`, in `setup()` `pinMode(P_HEIZUNG, OUTPUT);`
   - in `loop()` below the line with `/s?`: `if (pfad.startsWith("/h?")) digitalWrite(P_HEIZUNG, heizung = wert);`
   - at the end of `werte()` after `servo`: `+ ";" + heizung`

The program takes up 86 % of the flash. `-flto` in `platformio.ini` must stay, otherwise it does not fit.

## Several controllers on one PC

Copy the folder, change `NAME` and `PORT` in `src/main.cpp` (8081, 8082, …), build and open each folder in a VS Code window of its own
(**File → New Window**).

## If something does not work

| Observation | Cause |
|---|---|
| Clicking the module opens nothing | The web server is not running yet. Wait until the console shows `Web server: ok`. |
| `Web server: error` in the console | only with a real network: the port is in use, e.g. by a second Machinula. Take another number, e.g. 8082. |
| Page does not load in the browser | “Real network” is not switched on or the program is not running. |
| Works on the same computer but not on the phone | different network or firewall |
| Clicks take effect late or not at all | long `delay()` in `loop()`, better use `millis()` |

## License

Template, sketch and library PinWlan: GNU GPL version 3 or later (see `LICENSE`), Copyright (c) 2026 Alexander Kramer. The board file is licensed under the
Apache License 2.0 (see `boards/README.md`).
