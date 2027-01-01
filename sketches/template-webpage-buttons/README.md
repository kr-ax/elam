# Machinula – Template “Web page with two buttons” (from version 0.36.0)

The NUCLEO-C031C6 offers its own web page via the Wi-Fi module ESP32-C3. Two buttons switch the LED at D7.

![Circuit and web page](preview.png)

## Without a network: web page in Machinula

Works in the HTML version and in VS Code, without internet, without any permission and at any speed.

**HTML version, try it right away:**

1. Open Machinula in the browser and drag the file `aufbau.machinula` from this folder onto the window.
2. Do the same with the file `firmware.elf`. This is the program, already built.
3. Press **▶**. After about 3 s the console shows `Web server: ok`.
4. **Click** or tap **the Wi-Fi module**. The web page appears next to the circuit, and the two buttons switch the LED.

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

## How it works

The web page is the text `KOPF` in `src/main.cpp` and is therefore stored in the flash. Each button calls an address, the program switches
the pin and sends the page once more.

| Button | calls | Program |
|---|---|---|
| LED on | `/on` | `digitalWrite(P_LED, HIGH)` |
| LED off | `/off` | `digitalWrite(P_LED, LOW)` |

## Add your own button

Example “Toggle”:

1. In `KOPF` below the two links: `<a href="/toggle">Toggle</a>`
2. In `loop()` below the line with `/off`: `if (pfad == "/toggle") digitalWrite(P_LED, !digitalRead(P_LED));`
3. Build and press **▶**. The page in Machinula reloads as soon as the web server is running again, another browser with F5.

**To go on:** connect a second LED to D8 and switch it with two more buttons.

A page may have at most about 2500 characters. All functions and limits: `lib/PinWlan/README.md`. The template
`template-webpage-room` continues with sliders, relay, servo and temperature curve.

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
