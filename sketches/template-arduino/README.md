# Template “Blinkly” for the Arduino IDE

Arduino sketch for the NUCLEO-C031C6 – starting point for your own programs in the Machinula simulator if you prefer the
**Arduino IDE** to PlatformIO. Contents and task are the same as in [`template-blinkly`](../template-blinkly).

## Set up once (Arduino IDE 2)

1. In the Arduino IDE, open **File → Preferences…**. The Arduino IDE starts in English. You can choose another language under
   **Language**.
2. In the same window, enter under **Additional Boards Manager URLs**:
   `https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json`
3. Confirm with **OK**. If you chose another language, the Arduino IDE restarts.
4. Open the **Boards Manager** on the left, search for `STM32` and install **STM32 MCU based boards** by STMicroelectronics
   (tested with version 3.1.0). This takes a few minutes.
5. Choose **Tools → Board → STM32 MCU based boards → Nucleo-64**. Under **Tools → Board part number**, **Nucleo C031C6** is
   already set. If not, choose it there.

## Working with it

1. Copy and rename the folder `Blinkly` – **the folder and the `.ino` file must have the same name** (e.g. `TrafficLight/TrafficLight.ino`).
2. Open the sketch in the Arduino IDE and write your program.
3. **Sketch → Export Compiled Binary** (`Ctrl+Alt+S`). This creates
   `build/STMicroelectronics.stm32.Nucleo_64/<Sketch>.ino.elf`.
4. In **VS Code**, choose **File → Open Folder…** and open the sketch folder (or the sketchbook folder that contains the sketch
   folders). A bar appears at the top: click **Manage** there, then **Trust**. Then close the window with **✕**.
5. In the Explorer, **double-click `aufbau.machinula`**, then **Open in Machinula window**: Machinula opens with the circuit “Blinkly with LED at D13”
   (LED with 220 Ω at PA5). Machinula finds the `.ino.elf` by itself and reloads it after every new export; press **▶** to start.
   If there are several sketches in the folder, Machinula uses the one exported last. Without a circuit: Command Palette
   (`Ctrl+Shift+P`) → **Machinula: Open simulator**.

Machinula starts in German: the first time, the two entries are called **Im Machinula-Fenster öffnen** and **Machinula: Simulator öffnen**.
The button with the globe at the bottom left of Machinula switches to English.

Machinula itself runs in VS Code; the Arduino IDE is only used for writing and compiling. Load the program onto the real board
as usual with **Upload**.

## Note on the Keypad library (code lock)

With the STM32 core 3.x, `Keypad.h` (version 3.1.1) replaces the function `pinMode()` with an emulation. As a result,
outputs are HIGH at first after `pinMode(…, OUTPUT)` (which is why the sketches then switch them off explicitly),
and `INPUT_PULLUP` does not switch on a pull-up resistor. The same applies to PlatformIO. The code lock in Machinula therefore
has external pull-up resistors (10 kΩ to 3.3 V) on the four rows – it must be built this way on the real board as well.

## License

Template and sketch: GNU GPL version 3 or later (see `LICENSE`), Copyright (c) 2026 Alexander Kramer.
