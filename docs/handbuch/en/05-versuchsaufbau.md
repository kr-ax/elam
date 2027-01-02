# 5 Circuits

In a **circuit** you connect parts yourself: parts from a library go onto the canvas, wires connect them to the pins of the NUCLEO-C031C6. Machinula calculates the circuit and, while running, shows the effect of your program.

Every circuit is stored in a file with the extension **.machinula**. Machinula finds every such file in the project folder and shows it in the selection at the top in the group **Circuits**. Older files with the extension `.elam` work the same way (Section 2.11).

The quickest way to open a circuit is a **double-click on the .machinula file** in the Explorer of VS Code. A small card appears in the tab of the file: “How would you like to open the circuit?” With **Open in Machinula window**, Machinula opens (or comes to the front) and selects the circuit; the tab then closes. **Edit as text** shows the file in the text editor. If the file is outside the project folder, Machinula asks whether to copy it to the project or only open it.

## 5.1 Trying out an example

The repository contains seven ready-made examples (their files and comments are in German):

| Folder | Content |
|---|---|
| `sketches/aufbau-beispiel` | Two LEDs with series resistors, a push button and a pot. LED1 blinks. LED2 is on as long as S1 is pressed; the pot sets its brightness. |
| `sketches/aufbau-lcd` | Temperature sensor TMP36 and LCD 1602 with I2C module. The LCD shows the temperature; B1 on the NUCLEO switches the backlight. |
| `sketches/aufbau-555` | The timer TLC555 generates a clock signal. The sketch measures it with pulseIn and prints frequency and duty cycle on the console. |
| `sketches/aufbau-aktoren` | The pot sets the speed and direction of a motor at the DRV8833. A stepper motor shows the value as a pointer, a BC547 switches an LED. |
| `sketches/aufbau-datenlogger` | Every 10 s, the controller stores time and temperature in the EEPROM. Clock, sensor, EEPROM and LCD share one I2C bus (Chapter 5.10). |
| `sketches/aufbau-matrix` | A pot at the A/D converter MCP3008 controls an LED matrix. DIP switches select view and brightness (Chapter 5.11). |
| `sketches/aufbau-wlan` | The Wi-Fi module ESP32-C3 sends the temperature via MQTT and switches an LED, in the real network if you like (Chapter 5.13). |

1. Open the example folder in VS Code and build it (✓).
2. Double-click aufbau.machinula and choose **Open in Machinula window** – or open Machinula and choose **Circuit: …** at the top.
3. **Press ► Start**. Hold the button pressed; point at the pot or sensor and set the value with the slider.

![The example with LEDs, push button and pot while running](../bilder/en/5.1-1.webp){w=98}

::: legende
1. **Toolbar** above the circuit (Chapter 5.3).
2. **B1** on the board can be operated (PC13 to GND, INPUT_PULLUP in the sketch). The button is pressed as long as you hold the mouse button. B2 next to it restarts the controller.
3. **A part** from the library, here LED2. It is as bright as the current makes it.
4. **Label at every pin:** outside and – since version 0.18.2 – also at the inner rows of the Morpho headers CN7/CN10 (here PB4).
5. **LD4 (USER)** on the board is on when PA5 (D13) is HIGH.
6. **The value display** at the pot. It appears when you point at the part (see below).
7. **Circuit check:** notes, warnings and errors, each with “How to fix it” (Chapter 5.6).
:::

### Reading and setting values

On the canvas, each part only shows its short name. When you point at a part, the value display appears. It shows the value, the type and, for I2C parts, the address. If a part has no value of its own, it shows the current.

![The value display at the temperature sensor LM75](../bilder/en/5.1-2.webp){w=56}

::: legende
1. The current value. A click on it keeps the display open: the border turns blue. A second click releases it again.
2. Name, type and I2C address.
3. Open the description of the part (Chapter 5.2).
4. Lower the value by one step. Holding the button repeats the step.
5. Slider for the whole range. When it is selected, the arrow keys work too.
6. Raise the value by one step.
:::

- With a slider: pot, light sensors, temperature sensors and ultrasonic sensor. The rotary encoder has two arrows; every click turns it by one detent.
- A click on one of these parts also keeps the display open. Several displays can stay open, for example at the clock and at the temperature sensor.
- You can also drag up or down on the part. Mouse wheel and touchpad work too, but you do not need them.

### Level colors

While running, each wire shows its level: orange = HIGH, blue = LOW, purple = voltage in between (analog), dashed gray = open (not connected anywhere). A PWM wire is dashed. So that you can recognize the level without colors, a tooltip shows the level, pin, voltage and current when you point at a wire; **Pins live** (below) shows the same as a table. In case of a short circuit, ⚡ appears at the pin. The canvas follows the color theme of VS Code (light or dark).

### Task and Pins live

The row below the circuit contains the circuit check (Chapter 5.6), the console, the **Description** (task, inputs and outputs) and **Pins live** (mode, value and current of every pin in use). A click expands them. Machinula remembers which sections are open. Chapters 5.3 and 5.4 explain the operation. When opening, Machinula fits the whole circuit into the window.

![Pins live (expanded)](../bilder/en/5.1-3.webp){w=98}

## 5.2 The parts library

The library contains 51 parts in seven groups. Appendix E describes every part.

![The parts library. In the window it is narrower, and you scroll there.](../bilder/en/5.2-1.webp){w=72}

Table: Parts for circuits

| Group | Part | Terminals | Settings |
|---|---|---|---|
| **Basics** | Resistor | 1, 2 | resistance |
| **Basics** | LED, RGB-LED | A, K (RGB: R, G, B, K) | Color |
| **Basics** | Push button | 1, 2 | bounces yes/no |
| **Basics** | Slide switch | 1, 2, 3 (middle 2) | Initial position |
| **Basics** | 8-way DIP switch | 1 … 16 (switch n: n and 17 − n) | initial position 0 … 255 |
| **Basics** | Potentiometer | 1, S, 2 | resistance, initial position |
| **Basics** | Rotary encoder KY-040 | CLK, DT, SW, +, GND | – |
| **Basics** | Matrix keypad 4×4 | R1 … R4, C1 … C4 | bounces yes/no |
| **Basics** | Capacitor | 1, 2 (from 1 µF: 1 = +) | Capacitance |
| **Basics** | Inductor | 1, 2 | inductance 100 µH … 100 mH |
| **Basics** | Diode 1N4148 | A, K (band = K) | – |
| **Basics** | Transistor BC547 | C, B, E | – |
| **Power** | Power rail | −, + | Length |
| **Power** | Breadboard | holes a1 … j30, rails | – |
| **Sensors** | Light sensor (LDR) | 1, 2 | initial brightness |
| **Sensors** | Light sensor BH1750 (I2C) | VCC, GND, SCL, SDA, ADDR | initial brightness |
| **Sensors** | Temperature sensor TMP36 | +, U, − | initial temperature |
| **Sensors** | Thermistor NTC 10 kΩ | 1, 2 | initial temperature |
| **Sensors** | Temperature sensor LM75 (I2C) | VCC, GND, SDA, SCL, OS | initial temperature, address 0x48 … 0x4F |
| **Sensors** | Reed switch | 1, 2 | Magnet at start |
| **Sensors** | Limit switch | COM, NO, NC | actuated at start |
| **Sensors** | Slot optocoupler | VCC, GND, DO | – |
| **Sensors** | Motion sensor HC-SR501 | VCC, OUT, GND | hold time |
| **Sensors** | Ultrasonic sensor HC-SR04P | VCC, Trig, Echo, GND | initial distance |
| **Sensors** | RFID reader ID-12LA (UART) | VCC, GND, RES, FORM, D0, D1, TIR, READ, CP, ANT1, ANT2 | – |
| **Actuators** | Buzzer | +, − | – |
| **Actuators** | Servo SG90 | GND, V+, PWM | – |
| **Actuators** | Relay module | S, +, − | – |
| **Actuators** | DC motor | 1, 2 (+ at 1 = clockwise) | – |
| **Actuators** | Motor driver DRV8833 | IN1 … IN4, OUT1 … OUT4, EEP, ULT, VCC, GND | – |
| **Actuators** | Stepper motor 28BYJ-48 with ULN2003 | IN1 … IN4, −, + | – |
| **Displays** | 7-segment display | a … g, dp, COM | color, common cathode/anode |
| **Displays** | LED bar | A1 … A10, K1 … K10 | – |
| **Displays** | LED matrix 8×8 (MAX7219) | DIN, CLK, CS, VCC, GND, DOUT | – |
| **Logic** | NAND 74HC00, AND 74HC08, OR 74HC32, XOR 74HC86 | 1A … 4A, 1B … 4B, 1Y … 4Y, VCC, GND | – |
| **Logic** | Schmitt trigger 74HC14 | 1A … 6A, 1Y … 6Y, VCC, GND | – |
| **Logic** | D flip-flop 74HC74 | 1D, 1CP, /1RD, /1SD, 1Q, /1Q, 2D …, VCC, GND | – |
| **ICs** | Timer TLC555 | GND, TRIG, OUT, RESET, CONT, THRES, DISCH, VDD | – |
| **ICs** | Shift register 74HC595 | Q0 … Q7, Q7S, DS, SHCP, STCP, OE, MR, VCC, GND | – |
| **ICs** | Port expander PCF8574 | P0 … P7, A0 … A2, SDA, SCL, INT, VCC, GND | – |
| **ICs** | Shift register 74HC165 | PL, CP, CE, D0 … D7, DS, Q7, /Q7, VCC, GND | – |
| **ICs** | A/D converter MCP3008 (SPI) | CH0 … CH7, CLK, DOUT, DIN, CS, VREF, VDD, AGND, DGND | – |
| **ICs** | Level shifter 74HCT125 | 1A … 4A, 1Y … 4Y, 1OE … 4OE, VCC, GND | – |
| **ICs** | LCD 1602 (I2C module) | GND, VCC, SDA, SCL | address 0x27 / 0x3F |
| **ICs** | Real-time clock DS3231 (I2C) | 32K, SQW, SCL, SDA, VCC, GND | start time, temperature |
| **ICs** | EEPROM 24C02 (I2C) | A0 … A2, GND, SDA, SCL, WP, VCC | – |
| **ICs** | Wi-Fi module ESP32-C3 (UART) | 5V, GND, 3V3, 0 … 10, 20, 21 | – |

Table: How Machinula calculates

| Part | Behavior in the simulator |
|---|---|
| **Port pin** | Output: 3.3 V or 0 V through 40 Ω. Input with pull-up/pull-down: 40 kΩ. Above 25 mA, Machinula reports “overloaded”. Input: reliably LOW up to 0.99 V, reliably HIGH from 2.31 V (Chapter 5.9). |
| **LED** | Forward voltage red 1.9 V, yellow 2.0 V, green 2.1 V, blue/white 2.9 V. Above 20 mA there is a warning. |
| **Light sensor** | 1 MΩ (dark) to 1 kΩ (bright). With 10 kΩ to GND it forms a voltage divider. |
| **TMP36** | U = 0.5 V + 10 mV/°C if + is at the supply and − at GND. |
| **Servo SG90** | Angle from the pulse width as with `Servo.write`: 0.544 ms = 0°, 2.4 ms = 180°. Needs 5 V. |
| **Relay module** | switches on when S is more than 1.5 V above −. Needs 5 V at +. |
| **Buzzer** | shows the tone frequency, e.g. with `tone(pin, 1000)`. |
| **Capacitor** | charges and discharges through the resistors in the circuit (τ = R · C). |
| **Inductor** | with winding resistance, core losses and self-capacitance, values of the Bourns RLB1014 series. |
| **TLC555** | Thresholds ⅓ and ⅔ VDD. The operating mode depends on the wiring. |
| **DIP switch, limit switch** | switch cleanly. Real switches bounce. |
| **Light barrier** | interrupted = HIGH, clear = LOW. Some real modules work the other way round. |
| **HC-SR501** | After a movement, OUT stays HIGH for the hold time. No warm-up time (real: about 1 min) and no blocking time. Needs 5 V. |
| **KY-040** | one detent = one full sequence at CLK and DT in 8 ms, without bouncing. |
| **HC-SR04P** | Echo pulse 58.3 µs per cm. Without variation and always with an echo. |
| **1N4148** | Forward voltage 0.7 V. Above 200 mA there is a warning. |
| **BC547** | Base-emitter voltage 0.7 V, current gain 200, about 0.1 V between C and E when switched on. Above 100 mA there is a warning. |
| **DC motor** | 7.5 Ω and back EMF, about 6900 rpm with propeller at 5 V. Machinula does not calculate voltage spikes when switching off. |
| **DRV8833** | IN1 HIGH: clockwise, IN2 HIGH: counterclockwise, both LOW: coast, both HIGH: brake. Needs at least 2.7 V. |
| **28BYJ-48** | 4096 half steps per revolution. From standstill up to about 600 steps per second, otherwise steps are lost. Needs 5 V. |
| **74HC595** | takes over the bit at DS on the rising edge at SHCP; on the rising edge at STCP, all bits go to Q0 … Q7. |
| **PCF8574** | Address 0x20 + A2A1A0. 0 pulls strongly to GND, 1 is a weak pull-up (quasi-bidirectional). |
| **LCD 1602** | I2C module with PCF8574 and pull-ups, as the `LiquidCrystal_I2C` library expects it. |
| **LM75** | measures every 100 ms in steps of 0.5 °C. Every access aborts the measurement in progress. |
| **BH1750** | Raw value = illuminance in lx · 1.2. One measurement takes 120 ms; above 54,612 lx the raw value stays at 65,535. |
| **DS3231** | runs with the simulation time; when paused, the clock stops. A reset does not change it. |
| **24C02** | 256 bytes, pages of 8 bytes. After writing, the IC does not respond for 5 ms. |
| **74HC165** | takes over D0 … D7 as long as PL is LOW. After that, every rising edge at CP shifts. Q7 is always active. |
| **MCP3008** | 10 bits against VREF. With a supply below 4.5 V, Machinula warns above a clock of 1.35 MHz; the values stay correct. |
| **74HCT125** | recognizes HIGH from 2 V and outputs 5 V. Needs 5 V. |
| **MAX7219** | recognizes HIGH only from 3.5 V. Connected directly to 3.3 V pins, the matrix stays dark. Needs 5 V and up to about 330 mA. |
| **Matrix keypad** | connects one row to one column per key. Bounces for about 5 ms if you like. |
| **NTC** | 10 kΩ at 25 °C, 32.6 kΩ at 0 °C, 0.68 kΩ at 100 °C, using the formula in the datasheet. |
| **RFID reader ID-12LA** | sends the card number once per card at 9600 baud. Needs RES at VCC and FORM at GND. |
| **74HC00, 08, 32, 86** | switch at half the supply voltage and without delay. |
| **74HC14** | Thresholds at 3.3 V: 1.80 V when rising, 0.98 V when falling. |
| **74HC74** | takes over D on the rising edge at CP. /SD and /RD act immediately. After switching on, Q is LOW. |
| **Wi-Fi module ESP32-C3** | understands the AT commands for Wi-Fi, web, TCP, UDP, MQTT and server at 115200 baud. The network is simulated or real (Chapter 5.13). |

::: achtung Note

Machinula deliberately calculates in a simple way: resistors, LEDs and sensors use simple models. This is enough for your own experiments; the limits of real parts are in their datasheets. How real parts behave differently from Machinula is described in Appendix E under “Good to know”.

:::

### The description of a part

There is a description for every part: a picture with the terminals, the most important specifications, how it works, how to connect it, what Machinula calculates and an example program for STM32duino. Open it with **Description** in the toolbar at the part (Chapter 5.4) or with a right-click → **Description …**. While operating the circuit, point at the part and click the i in the value display. The description appears as a **sheet on the right in the Machinula window**; the circuit and a split view can still be operated. <span class="kreuz">✕</span> or Esc closes the sheet, **↗ In a separate window** opens the description in a VS Code window of its own. **Open in editor** opens the example as a new file, **Copy** puts it on the clipboard. All descriptions are also in Appendix E.

![The description of the LED as a sheet in the Machinula window: (1) close, (2) in a separate window](../bilder/en/5.2-2.webp){w=98}

## 5.3 The toolbar

Above the circuit is a toolbar with icons. When you move the mouse over an icon, a short description appears. The editing tools (2 to 5) only appear while editing. What you need less often is in the menu ⋯ on the right. Disabled icons are pale. There is no button for selecting: selecting is the basic state, and you can drag parts with the mouse in every tool.

![The toolbar while editing (library hidden)](../bilder/en/5.3-1.webp){w=98}

Table: Icons of the toolbar

| No. | Icon | Meaning |
|---|---|---|
| **1** | Pencil / check mark | Start editing (pauses the simulation) or finish it |
| **2** | Wire | Wire (W): click the start pin, set bend points with clicks, click the target pin; Esc cancels. Clicking the icon again or pressing Esc returns to selecting. |
| **3** | T | Add text (T); Esc returns to selecting |
| **4** | Arrow back | Undo (Ctrl + Z); redo with Ctrl + Y |
| **5** | Sidebar panel | Show or hide the parts library (B) |
| **6** | Magnifiers, percent, frame | Zoom out, 100 % (original size), zoom in, fit the whole circuit |
| **7** | Lightning bolt | Show current flow (Chapter 5.6) |
| **8** | ● Save … | appears when a change has not been saved yet (also Ctrl + S, Chapter 5.5) |
| **9** | ⋯ | More: name and task, Open …, Save as …, Copy pins to the sketch (Chapter 5.7) and Delete circuit … |

In the browser, the commands in the menu ⋯ work slightly differently (Chapters 5.5 and 5.7).

Change the size with the magnifiers in the toolbar. With a mouse, Ctrl + wheel works too. When opening a circuit, Machinula fits it into the window completely, like the frame in the toolbar – even if VS Code only enlarges the window afterwards, until you zoom or scroll yourself. When you zoom out, the canvas grows – this gives you more space for further parts; board, parts and wires become smaller evenly. Move the view with the scroll bars, with the middle mouse button held down or – while the simulation is running – by dragging an empty spot. Delete a part, a wire or a text with the Del key, with Delete in the toolbar at the part or in the context menu (right-click).

## 5.4 Editing a circuit

The **pencil** in the toolbar starts editing. This only works while the simulation is paused; pressing ► Start finishes editing.

![Editing with the parts library, one wire is selected](../bilder/en/5.4-1.webp){w=92}

::: legende
1. **Library:** drag a part onto the canvas with the mouse. At the top you can search for a part; « collapses the library.
2. **Toolbar** with the tools (Chapter 5.3).
3. **Pins of the board:** all pins of the Morpho headers CN7/CN10 and all Arduino sockets can be connected. When you move the mouse over them, Machinula shows the port pin and header pin. Locked pins (🔒 console, programming interface) are gray.
4. **Selected wire** with handles and its toolbar: **Color …**, **Straighten** and **Delete**. Handles: squares = bend points, dots in the middle = segments, yellow circles = ends.
5. **Circuit check:** notes, warnings and errors for the circuit (Chapter 5.6).
:::

Table: How to edit

| Action | How it works |
|---|---|
| **Place a part** | drag it from the library onto the canvas; the name (e.g. LED3) is assigned automatically |
| **Move** | grab a part or text and drag it – in every tool, also while wiring |
| **Properties** | click the part and choose Properties … in its toolbar – or right-click the part: name, resistance, color, initial values, I2C address; also Rotate and Delete |
| **Rotate** | select the part, key **R** (90° each time) |
| **Delete** | select the part, wire or text, Del key – or Delete in the toolbar at the part or in the context menu |
| **Undo, redo** | Ctrl + Z, Ctrl + Y (or Ctrl + Shift + Z) |
| **Wire** | key **W**: click a pin, set bend points with clicks, click the target pin; **Esc** cancels |
| **Change a wire** | click the wire – this also works while the simulation is running: editing then starts with this wire. Drag bend points (squares), a double-click removes one. Drag a dot in the middle: the segment moves at right angles or a new bend is created. |
| **Wire color** | click the wire and choose Color … in its toolbar – or right-click the wire; there you also find “Remove bends” |
| **Probe** | right-click the wire → Place probe (Chapter 5.9) |
| **Text label** | key **T**, click the canvas; text, size and color in the context menu (right-click) |
| **Breadboard** | Parts whose legs are on holes snap in and are plugged in there |
| **Label** | Drag the label (e.g. R1 220 Ω) with the mouse or choose Label in the toolbar. Right-click → “Reset label” puts it back. |
| **Grid** | Parts snap to a grid of 2.54 mm – this way all legs fit the holes of breadboard and power rail. |

![Properties of the resistor R1 (with “Properties …” or right-click)](../bilder/en/5.4-2.webp){w=41}

### The toolbar at the part

When you click a part while editing, a small toolbar appears above it. It shows only the most important items; everything else is under **Properties …**.

![The toolbar at the selected resistor R1](../bilder/en/5.4-3.webp){w=75}

::: legende
1. **Toolbar:** **Properties …** (name, value, color, initial values), **Description** (Chapter 5.2), **Rotate (R)**, **Label** (move with the mouse) and **Delete**.
2. **The selected part** has a dashed blue frame.
:::

When you are not editing, the value display appears instead of the toolbar (Chapter 5.1). When you click a wire, it gets its own toolbar (figure “Editing”, number 4).

### The breadboard

In the breadboard, the holes **a to e** of a column are connected to each other, and also **f to j**. The center gap separates the two halves. The rails **+** and **−** at the top and bottom are each connected over the full length.

## 5.5 New, open, save, delete

- **New:** command **Machinula: Create new circuit** or “＋ Create new circuit …” in the selection. Machinula asks for the name and uses it for the file name, e.g. “Traffic light with button” → `circuit-traffic-light-with-button.machinula`.
- **Saving with a project:** if a PlatformIO project is open, Machinula writes every change to the .machinula file in the project folder immediately. You do not need a save button then.
- **Without a project:** the circuit stays in memory. After a change, the toolbar shows **● Save …**. A click on it or **Ctrl + S** asks for the location.
- **Save as …** (in the menu ⋯) always asks for the location – this way you can store, for example, a template of your own separately from the PlatformIO project.
- **Open …** (in the menu ⋯ or command **Machinula: Open circuit …**) loads an .machinula file. If it is outside the project, you can copy it to the project or only open it.
- **Name and task** can be changed in the menu ⋯ or by right-clicking an empty spot on the canvas.
- **Delete circuit …** (in the menu ⋯) asks first and moves the file to the trash. If the circuit is only in memory, the command is called **Close circuit …**.
- **In the browser** (Chapter 2.10), Machinula remembers your circuits until you close them (in the menu ⋯). **Save as …** downloads an .machinula file. Save everything important this way: if you clear the browser data, the circuits are gone too. To open a file, you can also drag it into the window.

## 5.6 Circuit check and current flow

Below the drawing is the circuit check. When collapsed, it only shows icons with their number: green check mark (OK), red <span class="kreuz">✕</span> (errors), warning triangle (warnings), blue i (notes). A click expands the messages; if there is an error, they open by themselves. Even before the start, the check reports what is wrong with the circuit and tells you how to fix it. For example:

- short circuit between supply and GND
- LED without series resistor
- push button to GND without pull-up → in the sketch `INPUT_PULLUP`
- module at 3.3 V that needs 5 V (servo, relay, LCD)
- open input at an IC, I2C at a pin without I2C
- two ICs with the same I2C address on the same bus
- 3.3 V signal at the LED matrix (HIGH only from 3.5 V) → level shifter 74HCT125
- two outputs on one wire

While running, further messages can appear, such as an overloaded pin or an input without a pull resistor that is floating. Machinula also reports an input voltage between the level limits (Chapter 5.9), an SPI clock that is too fast and more than 500 mA from the 5 V terminal.

![Circuit check: LED1 has no series resistor](../bilder/en/5.6-1.webp){w=84}

::: legende
1. **After “Show”**, the part briefly has a yellow frame.
2. Header: icon and number per level. A click expands and collapses the box.
3. **A message:** the level as a word (error, warning or note), what is wrong and below it “How to fix it”.
4. **Show** jumps to the part and frames it.
:::

If everything is OK, there is only a green check mark; when expanded, it says what was checked. In the drawing, a small warning triangle marks every part with a warning or an error.

With the **lightning bolt** in the toolbar, yellow dots move along the wires – in the conventional direction of current from + to −. The more current flows, the faster they run.

![Current flow in the example with LEDs, push button and pot: the current flows from the pins through the resistors and LEDs to the GND rail.](../bilder/en/5.6-2.webp){w=98}

## 5.7 Copying pins to the sketch

The command **Copy pins to the sketch** (in the menu ⋯ of the toolbar) writes the pin assignment of your circuit as constants at the top of `src/main.cpp` (with the Arduino IDE, into the file `FolderName.ino`). The names come from the parts. If you change the circuit, simply copy the pins once more; the block is replaced.

In the browser (Chapter 2.10), the command is called **Copy pins for the sketch** and puts the block on the clipboard. Paste it at the top of your sketch and delete the old block first.

```cpp
// ---------- Pins (by Machinula from the circuit file) ----------
// Circuit: aufbau.machinula, “Temperature on the LCD” – copy again after changes to the circuit
const uint32_t PIN_T1_U = PB12;     // CN10-14, input: T1 TMP36 (U) – U = 0.5 V + 10 mV/°C (analogRead)
const uint32_t PIN_LCD1_SCL = PB8;  // D15, I2C: LCD1 LCD 1602 (SCL) – I2C clock
const uint32_t PIN_LCD1_SDA = PB9;  // D14, I2C: LCD1 LCD 1602 (SDA) – I2C data
const uint32_t PIN_B1 = PC13;       // B1, input: push button B1 USER on the board – pressed = LOW (INPUT_PULLUP)
// ---------- End of pins ----------
```

## 5.8 The circuit file

The file is a text file in JSON format. Usually you edit it with the editor, but you can also write it by hand. Machinula redraws after every save. The keys are German and the same in both languages: **draehte** (wires), colors **gruen** (green), **weiss** (white), **tuerkis** (turquoise). The file only contains internationally common characters (ASCII). Machinula stores special characters in title, task and texts as \\u00e4 etc.; when read, they appear normally again.

```json
{
  "machinula": 2,
  "titel": "LEDs, push button and pot",
  "aufgabe": "appears under Description",
  "bauteile": [
    { "id": "R1", "typ": "widerstand", "x": 790, "y": 402.8, "eig": { "ohm": 220 } },
    { "id": "LED1", "typ": "led", "x": 879, "y": 290, "eig": { "farbe": "rot" } }
  ],
  "draehte": [
    ["Platine:CN10-18", "R1:1", "gruen"],
    ["R1:2", "LED1:A", "gruen", [[880, 413.6]]]
  ],
  "texte": [
    { "text": "Traffic light", "x": 700, "y": 80, "groesse": 20, "farbe": "#ffffff" }
  ]
}
```

- **bauteile** (parts): `id` (name), `typ`, `x`/`y` (top left corner), `drehung` (rotation: 0, 90, 180, 270) and `eig` (settings).
- **draehte** (wires): `[from, to, color, bend points]`. Terminals are called `part:pin`, on the board `Platine:CN10-23`, `Platine:D7`, `Platine:PB13` or `Platine:GND`, `Platine:3V3`, `Platine:5V`. The color `keine` (none) does not draw the wire (the part is plugged into the breadboard).
- **texte** (texts): labels with `text`, `x`, `y`, `groesse` (size) and `farbe` (color).
- Locked (🔒) are PA2/PA3 (console) and PA13/PA14 (programming interface).
- CN7-4, CN10-16 and CN10-34 are second pins of PD2, PB12 and PB0. At the factory, PA11/PA12 are connected to A4/A5 (analog inputs); I2C is available there only after changing the solder bridges SB7 … SB10, otherwise use D14/D15.

The complete description is in `sketches/aufbau-beispiel/LIESMICH.md` (in German).

## 5.9 Measuring in a circuit

### Probes

A probe shows the voltage of a wire against GND. This lets you see, for example, how a capacitor charges.

- Placing: while running, right-click the wire. While editing: right-click the wire → Place probe.
- Reading: the label shows the number of the probe and, while running, the voltage. “open” means that the wire has no defined voltage.
- Removing: while running, right-click the probe.
- At most eight probes per circuit. They are not stored in the .machinula file and are gone after restarting Machinula.

![Probe 1 at the capacitor in the example with the timer TLC555](../bilder/en/5.9-1.webp){w=62}

### Curves and inputs in “Signals”

Every probe gets its own row in “Signals”. It shows the voltage as a curve from 0 to 3.3 V. If the voltage is higher or negative, Machinula adjusts the range. The limits are shown at the left of the row; read the exact value from the label. Chapter 5.12 contains an example with an oscillation.

“Signals” also shows the inputs to which a part is connected. After the pin, it lists the parts on the same wire, for example PB14 · S1 for a push button.

![Input PB2 at the output of the TLC555 and below it the voltage at the capacitor](../bilder/en/5.9-2.webp){w=98}

::: legende
1. Input PB2 with the parts IC1 and R3 on the same wire.
2. Probe 1: the capacitor charges and discharges between ⅓ and ⅔ of the supply voltage.
:::

### Current at a part

If you point at a resistor, an LED or another part without a slider while running, the value display shows its current (Chapter 5.1), for example “5.91 mA”. The tooltip of a wire shows the current in that wire.

### When is an input HIGH, when LOW?

A digital input knows only two levels. According to the datasheet, these limits apply at a supply of 3.3 V:

| Voltage | Level at the input |
|---|---|
| **up to 0.99 V** | reliably LOW (30 % of the supply voltage) |
| **0.99 V to 2.31 V** | not reliable: the input can read HIGH or LOW. |
| **from 2.31 V** | reliably HIGH (70 % of the supply voltage) |

The input has a hysteresis of 0.2 V. Machinula switches to HIGH at 1.75 V when the voltage rises and to LOW at 1.55 V when it falls. In between, the input keeps its level. On the real controller, the switching points can be elsewhere between 0.99 V and 2.31 V.

If a digital input stays between 0.99 V and 2.31 V for longer than 1 ms, the circuit check reports it. Measure such a voltage with `analogRead` at an analog input.

## 5.10 Clock and memory: the data logger

The example `sketches/aufbau-datenlogger` stores time and temperature every 10 s. Four ICs share one I2C bus at D14 (SDA) and D15 (SCL). Each has its own address.

![The example “data logger” while running](../bilder/en/5.10-1.webp){w=98}

| IC | Task |
|---|---|
| **RTC1 · 0x68** | clock DS3231: supplies hours, minutes and seconds |
| **TS1 · 0x48** | temperature sensor LM75 |
| **IC1 · 0x50** | EEPROM 24C02: stores the readings |
| **LCD1 · 0x27** | shows time, temperature and number of readings |

### Try it out

- Build the example, open aufbau.machinula and press ► Start.
- Point at TS1 and change the temperature with the slider.
- Press B1 on the NUCLEO: all stored readings appear on the console.
- Press B2 (reset): the readings are kept, and counting continues.

After 62 readings, the memory is full. Right-click the EEPROM → Clear contents and then B2 to start from the beginning.

### Looking into the EEPROM

Point at the EEPROM and click the table icon in the value display. Or: right-click → View contents. The table shows all 256 bytes in hexadecimal and is updated while running. Drag it by its title bar; <span class="kreuz">✕</span> or Esc closes it.

![Contents of the EEPROM after two readings](../bilder/de/5.10-2.webp){w=62}

- On the left is the address of the first byte in the row. In row 00, the byte on the far right is therefore 0x0F.
- Orange is what the controller wrote last. Gray is empty (0xFF).
- In the example, address 0x00 contains the number of readings: 02. From 0x08, there are 4 bytes per reading: hours, minutes, seconds, temperature.
- 0A 00 00 2D means 10:00:00 and 22.5 °C, because 0x2D = 45 steps of 0.5 °C.

The content survives a reset and a new program until you close Machinula.

### Start time of the clock

While editing, you set the time at which the DS3231 clock begins: right-click the clock → Start time.

![Start time of the clock RTC1 as a fixed time](../bilder/en/5.10-3.webp){w=44}

| Setting | Effect |
|---|---|
| **PC time** | The clock begins with the time of your computer. |
| **fixed time** | The clock always begins with the time you entered. This keeps experiments comparable. |
| **not set** | The clock begins on 01.01.2000 at 00:00:00, like a new IC. The program must set it. |

After that, the clock runs with the simulation time: it stops when paused and runs more slowly when the simulation is slow.

## 5.11 SPI parts: the matrix display

The example `sketches/aufbau-matrix` shows the position of a pot on an LED matrix. A/D converter and matrix share the SPI bus at D11 and D13. Each has its own CS line.

![The example “matrix display” while running, pot at 60 %](../bilder/en/5.11-1.webp){w=81}

| IC | Task |
|---|---|
| **IC1 · MCP3008** | A/D converter: measures the voltage at the pot P1, value 0 … 1023 |
| **IC2 · 74HC165** | shift register: reads the DIP switches |
| **IC3 · 74HCT125** | level shifter: turns 3.3 V at the input into 5 V for the matrix |
| **MX1 · MAX7219** | LED matrix: shows the value |

### Try it out

- Build the example, open aufbau.machinula and press ► Start.
- Point at P1 and move the pot with the slider.
- Click DIP switches 1 and 2: they select the view.
- Click DIP switches 3 and 4: they set the brightness in four levels.

![The four views: bar, dot, number and history](../bilder/de/5.11-2.webp){w=94}

| Switches 1, 2 | View |
|---|---|
| **off, off** | bar |
| **off, ON** | dot |
| **ON, off** | number from 0 to 99 |
| **ON, ON** | history, a new value every 250 ms |

### How a picture gets onto the matrix

For each row, the controller sends two bytes: first the number of the row (1 to 8, from the top), then the pattern. Each bit stands for one LED; bit 7 is on the far left.

```cpp
matrix(0x03, 0b11111000);   // third row: the five LEDs on the left on
```

This is how the bar in the figure above is created. The registers for brightness and operation are in Appendix E.40.

### Why a level shifter?

The matrix recognizes HIGH only from 3.5 V. The pins of the controller only supply 3.3 V. The 74HCT125 recognizes HIGH from 2 V and outputs 5 V. Without it, the matrix stays dark in Machinula, and the circuit check reports the reason.

### Why does the 74HC165 have its own pins?

Its output Q7 is always active. At D12 (MISO) it would disturb the A/D converter. That is why the program reads it with `shiftIn` via D4, D5 and D6.

## 5.12 Resonant circuit with inductor and capacitor

Inductor and capacitor form a resonant circuit. After a voltage step, the energy swings back and forth between the two. With probes you can see the oscillation.

![Resonant circuit with two probes while running](../bilder/en/5.12-1.webp){w=94}

### Building it

| Part | Connection |
|---|---|
| **R1, 220 Ω** | from D7 to the node before the inductor |
| **R2, 220 Ω** | from the node to 3V3 |
| **R3, 220 Ω** | from the node to GND |
| **L1, 100 mH** | from the node to the capacitor |
| **C1, 100 nF** | from the inductor to GND |

With R2 and R3, the voltage at the node only jumps between about 1.2 V and 2.1 V. The oscillation therefore stays between 0 V and 3.3 V.

```cpp
const uint32_t SPRUNG = D7;

void setup() {
  pinMode(SPRUNG, OUTPUT);
}

void loop() {
  digitalWrite(SPRUNG, HIGH);
  delay(500);
  digitalWrite(SPRUNG, LOW);
  delay(500);
}
```

### Measuring

- Build and load the program and press **► Start**.
- Right-click the wire before the inductor: probe 1.
- Right-click the wire between inductor and capacitor: probe 2.
- **Open Signals** and select the time window 2 ms.
- Click the row PA15 (this is D7) and press **Last edge**.

![After the step at PA15, the voltage at the capacitor oscillates (probe 2)](../bilder/en/5.12-2.webp){w=98}

### Evaluating

The frequency depends almost only on the inductor and the capacitor:

```cpp
f₀ = 1 / (2π · √(L · C)) = 1 / (2π · √(0.1 H · 100 nF)) = 1592 Hz
T  = 1 / f₀ = 0.63 ms
```

- In the diagram, you read about 0.6 ms from one trough to the next. This matches the calculation.
- The oscillation dies down. The resistors and the winding of the inductor (300 Ω) convert the energy into heat.
- While editing, right-click the inductor and choose 10 mH. The circuit now oscillates about three times as fast, at 5 kHz.

The example in Appendix E.41 shows how to measure the oscillation with analogRead.

## 5.13 Onto the network with the Wi-Fi module

With the Wi-Fi module ESP32-C3 your program gets onto the network: it fetches web pages, sends messages via MQTT, talks to any TCP or UDP address and shows a web page of its own. You can see it without a network too: a click on the module opens it in Machinula. The example sketches/aufbau-wlan sends the temperature and switches an LED.

![The example running with the real network](../bilder/en/5.13-1.webp){w=94}

::: legende
1. **The Wi-Fi module:** 5V to 5V, GND to GND, 7 to PB7 (D0) and 6 to PB6 (D1). The blue LED is on as soon as the Wi-Fi is up.
2. **The value display** shows the state and, in the real network, the address of your own web page.
3. **The switch** in the context menu (right-click the module).
:::

### Without or with a network

Machinula always starts without a network: the network behind the module is simulated. In VS Code you can switch to the real network.

|  | Without a network (simulated) | With a network (“Real network”) |
|---|---|---|
| **Where** | HTML version and VS Code | VS Code only |
| **Your own web page** | in Machinula, click the module | in Machinula and in every browser in the same network |
| **MQTT** | built-in broker, any address with port 1883 | real broker |
| **Other web pages, TCP, UDP** | no answer | yes |
| **Several controllers** | one per browser tab or VS Code window, separate from each other | one per VS Code window, each with its own port |
| **Speed** | any | 1× |
| **Requirement** | none | network, for other devices permission in the firewall |
| **Who can access it?** | only you | everyone in the same network, without a password |

### Your own web page without a network

This works in the HTML version and in VS Code. The quickest way is one of the two templates below.

- Open the circuit and load the program: build it in VS Code, or drag firmware.elf into the window in the HTML version.
- Press ► Start and wait until the console shows “Web server: ok”.
- Click the Wi-Fi module. The web page appears next to the circuit, on narrow screens below it.
- Use links, buttons and sliders. Every request goes to the program via the UART, you can see it under “Signals” at PB6 and PB7.
- The line above shows the path, e.g. /on. You can change it and call it with Enter. The button on its left reloads, the one on its right closes the web page.

![The template “Room” with its web page in Machinula, without any network](../bilder/en/5.13-2.webp){w=100}

While paused, the page waits, and ► on the page lets the program continue. After a reset or a new program it reloads by itself as soon as the web server is running again. Machinula isolates the page: it cannot change Machinula and cannot send anything to the internet. That is why links to the internet do nothing. Images from the controller, cookies and windows such as alert() do not work, localStorage only lasts until the next load.

### Why a browser is not a server

A server waits at an address for someone to get in touch. A browser is the counterpart: it contacts servers itself, but for security reasons it may not accept connections. Otherwise every page you visit could open a service on your computer. Machinula as an HTML file runs in the browser and therefore has no address that another browser could call, not even on the same computer.

Instead, Machinula displays the web page itself. If it is to appear on a phone or on another PC, use the extension for VS Code with “Real network”: VS Code is a program and may accept connections.

### Your own web page with a network

- Open the circuit in VS Code and build the program.
- Right-click the module → Real network.
- Leave the speed at 1× and press ► Start.
- Open http://localhost:8081 on the same computer. The number is the port from server(8081).
- On a phone or another PC open the address shown at the module, e.g. http://192.168.1.23:8081. Both devices must be in the same network, and the firewall must let the port through.

### Two templates with their own web page

- template-webpage-buttons: two buttons switch an LED. The easiest start.
- template-webpage-room: temperature with history, dim the light, switch the socket, set the flap.

Both are available as ZIP files in the download folder, with instructions and a firmware.elf already built for the HTML version.

### MQTT without a network

In the simulated network every Wi-Fi works, and every broker address with port 1883 leads to a built-in broker. This is how you try the example:

- Build the example, open aufbau.machinula and press ► Start.
- Press B1: the program sends “an” (on) to the broker. The LED only turns on when the message comes back.
- Press B1 again: the message is “aus” (off).

### MQTT and web page with the real network

This only works in VS Code. The module then uses the network connection of the computer. Machinula forgets the setting when it is closed.

- Right-click the module → Real network. This restarts the module, so press ⟲ afterwards or start only then.
- Use speed 1×. While paused, the program does not answer, and the broker drops the connection after some time.
- Change the name and the topics in the program so that you do not get in anyone’s way. Two devices with the same name throw each other out.
- Enter the same broker in an MQTT app and send “an” or “aus” to the topic ending in /licht.
- Point at the module and open the address in the browser, e.g. http://192.168.1.23:8080. It shows the temperature and two links for the LED.

If the connection fails, a firewall may be blocking it. In Windows PowerShell this command shows whether the way to the broker is open (TcpTestSucceeded : True):

```sh
Test-NetConnection test.mosquitto.org -Port 1883
```

On a public broker anyone can read along and send messages too. Do not send anything personal there, and do not let motors or relays react to messages unchecked.

### The PinWlan library

It is in the template under lib/PinWlan. For the Arduino IDE it is available as machinula-wlan-arduino.zip in the download folder. Programs with the former library ElamWlan keep working (Section 2.11).

| Function | Meaning |
|---|---|
| **begin(network, password)** | start the module and connect to the Wi-Fi |
| **get(url, answer)** | fetch a web page, at most 1500 characters |
| **post(url, data, answer)** | send data to a web page |
| **mqtt(broker, name)** | connect to the broker |
| **publish(topic, text)** | send a message |
| **subscribe(topic)** | subscribe to a topic |
| **receive(topic, text)** | true if a message has arrived |
| **connect(host, port)** | TCP connection, for UDP connectUdp |
| **send(text), read(text), close()** | send, receive, close |
| **server(port)** | start your own web server |
| **request(path), answer(html)** | request of a browser and the answer to it, at most about 2500 characters |

All functions except close tell you with true or false whether it worked. If publish returns false, the broker is usually gone: call mqtt and subscribe again. Without this call the module reconnects by itself after about 10 s and subscribes again. If the module is not connected, begin returns false after 7 s, all other functions at once.

### Limits

| Area | Limit |
|---|---|
| **Web client** | The first 1500 characters of an answer arrive. The address may have 230 characters, 190 for post with JSON. With post you can send about 3000 characters. Headers of your own, e.g. for an API key, are not possible. The module does not follow redirects (status 301 and 302). With an error such as 404, get returns false, but the text of the answer still arrives. With https the certificate is not checked. |
| **Web server** | A page that grows with += may have about 2500 characters. With page.reserve(5000) before that it is about 5000. Images do not fit. Up to 4 browsers can be connected at the same time, they are served one after another. In Machinula further ones wait a moment, the real module turns them away. The program only receives the path, e.g. /led?wert=50, no form data sent with POST. The library answers requests such as PUT and DELETE with 405. There is only http, no https. |
| **MQTT** | When sending, topic and text together may have 230 characters, a topic at most 128. Messages of up to about 1000 characters can be received, longer ones arrive in several parts. 8 messages are kept, after that the oldest one is dropped. One broker, QoS 0. With port 8883 the connection is encrypted: mqtt(broker, name, 8883, user, password). The certificate of the broker is not checked. |
| **TCP and UDP** | One connection at a time. read returns up to 1500 characters, the rest waits in the module. |
| **Wi-Fi** | 2.4 GHz with name and password. Networks with a user name (WPA2 Enterprise) or a login page do not work. |
| **Memory** | A small web server takes up 79 % of the flash, with MQTT, sensor and push button it is 85 %. |
| **Waiting times** | Browsers and TCP data wait in the module. MQTT messages are sent at once, and the receive buffer only holds 256 characters: messages are lost during a long delay(), so use millis() instead. |

In addresses and MQTT, umlauts, commas, quotation marks and \\ count twice. The values were measured in the simulator; if your program needs a lot of RAM, less will fit.

### Preparing the real module

A new ESP32-C3 SuperMini board normally does not contain the AT firmware. You load it once via USB. The procedure follows the instructions by Espressif. It has not been tried with the SuperMini yet, so test it with one board first.

- On docs.espressif.com open the page “Released Firmware” in the “ESP-AT User Guide” for the ESP32-C3, download the package ESP32-C3-MINI-1-AT-V4.1.1.0.zip and unpack it. Newer versions are only available there via a form, they are not needed.
- Install Python and get the tool: pip install esptool
- Connect the module with the USB cable, still without the NUCLEO. If it is not found: hold BOOT, press RST briefly, release BOOT.
- Run the command below in the unpacked folder.
- Unplug the USB cable, and only then connect 5V, GND, 6 and 7 to the NUCLEO.

```sh
esptool --chip esp32c3 write-flash 0x0 factory/factory_MINI-1_unfilled.bin
```
