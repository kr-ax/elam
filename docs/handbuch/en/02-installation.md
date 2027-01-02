# 2 Installation and setup

Here are the most important things in brief. All files are available free of charge in the repository **github.com/kr-ax/machinula**.

## 2.1 What you need

Machinula is available as an **extension for VS Code** and as an **HTML file for the browser**. Use whichever suits you better. Section 2.10 compares the two.

**In the browser**, you only need the file **machinula-html-{{version}}.zip** (on GitHub in the folder **download**), no installation and no internet connection. Continue with Section 2.10.

**In VS Code**, you need:

- a PC with **Visual Studio Code** (VS Code for short) – Windows, macOS or Linux
- an internet connection – PlatformIO downloads some files the first time
- the extension **machinula-{{version}}.vsix** (on GitHub in the folder **download**)

You build **your own programs** with PlatformIO (Sections 2.2 to 2.4) or with the **Arduino IDE** (Section 2.8), the same way for both versions. For this, you need:

- the template as a ZIP file, on GitHub under **Templates**: **machinula-template-blinkly.zip** for PlatformIO or **machinula-template-arduino.zip** for the Arduino IDE
- free disk space: about 2.5 GB for PlatformIO or about 3 GB for the STM32 package of the Arduino IDE

## 2.2 Installing PlatformIO

1. Open VS Code and click **Extensions** on the left.
2. Type `platformio` at the top and select **PlatformIO IDE** (the icon is an orange ant).
3. Click **Install**, then **Trust Publisher & Install**.
4. Wait until the ant appears on the left.

The actual setup only runs when you open your first project (Section 2.3).

## 2.3 Opening the template

1. Unzip the file **machinula-template-blinkly.zip**, for example into the folder **Documents**. It contains the folder **template-blinkly**.
2. In VS Code: choose **File → Open Folder…** and select the folder **template-blinkly**.
3. A bar appears at the top. Click **Manage** there, then **Trust**. Otherwise PlatformIO cannot build. Then close the window with **✕**.
4. Only with your first project: PlatformIO now sets itself up. This takes a few minutes. Do not close VS Code in the meantime. At the end, click **Reload Now**.
5. With every further project: wait briefly until PlatformIO has set it up.

For every new program, copy the template folder and give it a name of its own.

Table: Contents of the template

| File | Meaning |
|---|---|
| `src/main.cpp` | Your program goes here. |
| `lib/` | Libraries of the template, here PinWlan for the Wi-Fi module (Chapter 5.13). |
| `aufbau.machinula` | Circuit “Blinkly with LED at D13”. Double-click it to open Machinula. |
| `platformio.ini` | Settings: board, framework, libraries. Normally do not change them. |
| `boards/` | Description of the board. **Do not delete**, otherwise nothing can be built. |
| `.pio/` | Created when building. It contains the finished `firmware.elf`. |

## 2.4 Building the program

1. Save the program with **Ctrl + S**. A dot in the tab means: not saved yet.
2. Click the **check mark ✓** at the top right (Build).
3. At the end, the terminal shows **[SUCCESS]**. The very first time takes longer.

The result is the file `.pio/build/nucleo_c031c6/firmware.elf`. It contains your program in the language of the microcontroller.

## 2.5 Installing and starting Machinula

This section is about VS Code. Section 2.10 covers Machinula in the browser.

1. Click **Extensions** on the left again, then the three dots **⋯** at the top, and choose **Install from VSIX…**.
2. Select the file **machinula-{{version}}.vsix**.
3. In the Explorer on the left, **double-click aufbau.machinula**, then choose **Open in Machinula window** (in German: Im Machinula-Fenster öffnen). Machinula opens with the circuit from the template. Without a circuit, use the Command Palette: **Ctrl + Shift + P**, type machinula and choose **Machinula: Open simulator**.
4. **Press ► Start**: the LED at D13 blinks together with LD4. Choose a scenario at the top.

Machinula finds your firmware.elf by itself and reloads it automatically after every build. It only starts with **► Start** – this way you also see the beginning of your program. So all you have to do is change, save, build and press Start. Machinula starts in German: the globe at the bottom of the sidebar switches to English.

## 2.6 Layout of the interface

| Part | What for? |
|---|---|
| **Top bar** | In three groups: on the left, the selection of the scenario or circuit; in the middle, ► Start (❚❚ Pause while running), ⟲ Reset and the speed, next to it ◫ ▾ for the split view; on the right, the status badge (running, paused or crashed, with the simulated time), the button Choose program ▾ (which also contains the sample solution; with your program it is called My program ▾) and ⤢ for the focus. A click on the status badge shows cycles, PC, speed and the program file. |
| **Sidebar** | Start and your scenario; under “Observe” Signals, Pins and Timer (with the weather station also MQTT); under “Advanced” the Processor; at the bottom the globe for switching between English and German |
| **Middle** | shows the selected area; for the scenario, this is the drawing. It fills the window, and its controls are below it. From Signals, Pins and Timer, “Scenario” in the sidebar takes you back. |
| **Console** | shows everything your program prints with Serial.print. It is collapsed below the drawing; a click opens it. |

## 2.7 If something does not work

| Problem | Solution |
|---|---|
| **Red message when building** | Read the **first** error message. It names the file and line. Often a semicolon is missing in the line before. |
| **“Unknown board ID”** | The folder `boards` is missing. Copy the template again. |
| **No check mark ✓ to be seen** | No PlatformIO folder is open. Open the folder **template-blinkly** itself, not the folder above it. |
| **Machinula shows the old program** | Saved? Built? Did you see [SUCCESS]? If the badge says “Reloaded”, press ► Start. Otherwise use **My program ▾ → Load another program …**. |
| **Machinula runs very slowly** | Add a `delay(10)` at the end of `loop()`. Chapter 2.9 tells you more. |
| **The console stays empty** | Is `Serial.begin(9600);` in `setup()`? |
| **“Crashed” in the status badge** | Your program has an error it cannot get past. The card below names the function and the reason. More about this in chapter 3.2. |
| **Nothing moves** | Is the right scenario selected? Does the button say “Sample solution ▾”? Then choose **My program** in the menu. |
| **Machinula does not find the .ino.elf** | Open the sketch folder in VS Code (or the folder that contains the sketch folders) and use “Export Compiled Binary” in the Arduino IDE once more. Otherwise **Choose program ▾ → Load another program …**. |

## 2.8 Using the Arduino IDE instead of PlatformIO

Machinula runs in VS Code or in the browser (Section 2.10). You can also write and compile your program in the **Arduino IDE**. Both ways use the same STM32 core and produce the same program.

### Set up once

1. In the Arduino IDE, open **File → Preferences…**. The Arduino IDE starts in English. You can choose another language under **Language**.
2. In the same window, enter under **Additional Boards Manager URLs**: `https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json`
3. Confirm with **OK**. If you chose another language, the Arduino IDE restarts.
4. Open the **Boards Manager** on the left, search for `STM32` and install **STM32 MCU based boards** (STMicroelectronics). This takes a few minutes.
5. Choose **Tools → Board → STM32 MCU based boards → Nucleo-64**. Under **Tools → Board part number**, **Nucleo C031C6** is already set. If not, choose it there.

### Building a program and loading it into Machinula

1. Unzip the file **machinula-template-arduino.zip** and open `Blinkly/Blinkly.ino`, or create your own sketch. The folder and the `.ino` file have the same name, e.g. `TrafficLight/TrafficLight.ino`.
2. **Sketch → Export Compiled Binary** (**Ctrl + Alt + S**). The sketch folder then contains `build/STMicroelectronics.stm32.Nucleo_64/TrafficLight.ino.elf`.
3. In VS Code, choose **File → Open Folder…**, open the sketch folder and trust it (Section 2.3, step 3), then **double-click aufbau.machinula** in the Explorer and choose **Open in Machinula window** (or Command Palette → **Machinula: Open simulator**).
4. The start page also shows you the steps: choose **Arduino IDE** and press **Let’s go**.

Machinula finds the .ino.elf by itself and reloads it automatically after every new export; start it with **► Start**.

To load the program onto the real board, use **Upload** in the Arduino IDE as usual.

## 2.9 Tips for the simulator

With these tips, your program runs smoothly in Machinula.

### A short pause at the end of loop()

The simulator skips pauses. If a program measures or calculates without a pause, it runs slower than real time. If it only polls push buttons, it needs no pause.

```cpp
void loop() {
  // poll buttons, measure, switch ...
  delay(10);   // sampling time 10 ms
}
```

Exception: if you want to observe the bouncing of a push button, poll it without a pause.

### Wait with delay() or millis(), not with counting loops

The simulator has to calculate a counting loop instruction by instruction. This takes over 100 times longer than `delay`. Without `volatile`, the compiler even deletes the loop completely, and then it does not wait at all.

```cpp
delay(500);                             // good
for (long i = 0; i < 100000; i++) { }   // bad
```

### analogRead() takes time

Each call takes about 0.3 ms because the A/D converter is set up again every time. Add a sampling time here too.

```cpp
int x = analogRead(A0);
delay(20);
```

### Console with 9600 baud

Write `Serial.begin(9600);` in `setup()`. Sending one character takes about 1 ms, in Machinula just as on the board. So do not print something in every pass: if the transmit buffer is full (64 characters), `Serial.print()` waits, and `loop()` stands still for that time.

### Only use the pins of the scenario

PA2 and PA3 (console) as well as PA13 and PA14 (programming interface) are reserved. `analogWrite` generates PWM only on timer pins, preferably D3, D5, D6, D9, D10 and D11.

### Control servos with 50 Hz

At the usual 1 kHz, the servo does not recognize any pulses. Use the `Servo.h` library or set the frequency:

```cpp
analogWriteFrequency(50);
```

### Build again, then press Start

Machinula finds the program file by itself and reloads it after every build: `firmware.elf` with PlatformIO, `build/…/Sketch.ino.elf` with the Arduino IDE. Otherwise **Choose program ▾ → Load another program …** helps.

## 2.10 Machinula in the browser (without VS Code)

The **HTML file** runs in the browser, with no installation and no internet connection. Scenarios, sample solutions and circuits are the same as in VS Code.

### Opening Machinula

1. Download the file **machinula-html-{{version}}.zip** (on GitHub in the folder **download**) and **unzip** it.
2. **Double-click machinula-{{version}}.html**. Machinula opens in the browser. It starts in German; the globe at the bottom of the sidebar switches to English.

### Starting a sample solution

1. Choose a scenario at the top. The board on the start page (Fig. 1) also takes you to the traffic light.
2. Click **Choose program ▾**, then **Sample solution**.
3. **► Start**: press this button.

![Machinula in the browser: (1) board for the traffic light, (2) step for loading your program, (3) button “Choose program”](../bilder/en/2.10-1.webp){w=76}

![The sample solution of the traffic light is running: (1) scenario, (2) program menu, (3) start](../bilder/en/2.10-2.webp){w=76}

### Loading your own program

1. Build your program with PlatformIO (Section 2.4) or the Arduino IDE (Section 2.8). Machinula itself cannot build programs.
2. Drag the program file into the Machinula window: **firmware.elf** from `.pio/build/nucleo_c031c6` or, with the Arduino IDE, the **.ino.elf** from `build/…`. Or use **Choose program ▾ → Load another program …**.
3. Choose the matching scenario and press **► Start**.

**After every build**, load the file again. The browser cannot do this automatically. Your program is also gone when you reload or close the page. The browser remembers the language and your circuits.

### Differences from VS Code

|  | In VS Code | In the browser |
|---|---|---|
| **Loading a program** | Machinula finds it by itself | drag it in or load it with ▤ |
| **After building** | reloads automatically | load the file again |
| **Saving a circuit** | as a file in the project | in the browser or as a file (Chapter 5.5) |
| **Copying pins to the sketch** | writes to the sketch | copies to the clipboard (Chapter 5.7) |
| **Wi-Fi module in the real network** | yes | no, only in the simulated network (Chapter 5.13) |
| **Web page of the controller** | in Machinula and in every browser in the same network | in Machinula (Chapter 5.13) |
| **Light or dark** | like VS Code | like your device |

### Using your finger

On a touchscreen, you operate Machinula with your finger. In a circuit, tapping a part in the library puts it on the canvas; drag it into place with your finger.

::: tipp Machinula on a tablet

Tablets often cannot open local HTML files. Machinula has not been tested on real tablets yet.

:::

## 2.11 Used ELAM before?

Up to version 0.36.1, Machinula was called **ELAM**. Your files and programs from that time keep working:

- **Circuits:** Open and edit files with the extension `.elam` as before. They keep their extension. New files are called `.machinula`.
- **Programs with ElamWlan:** They keep running without changes. The library is now called PinWlan, and `#include <ElamWlan.h>` works with it too.
- **VS Code:** The new extension replaces the old one. Your settings are kept.
- **Browser:** The new HTML file takes over saved circuits and the language. Firefox is the exception: save the circuits in the old HTML file with **Save as …** and open them in the new one.
