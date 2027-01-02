# 3 The areas of Machinula

You switch between the areas in the sidebar on the left. Start is at the top, below it the scenario (or the circuit). Under “Observe” follow Signals, Pins and Timer – with the weather station also MQTT. Under “Advanced” you find the Processor. Each area is explained here with an example scenario.

Since version 0.20.0, the interface shows as little text as possible: the pin labels show the pin and below it a word for its function (since 0.21.0, e.g. PA9 / Motor); explanations and operating hints are no longer in the drawings. What something means and how you operate it is described in this manual and under Description of each scenario.

| Area | Question it answers | Example here |
|---|---|---|
| **Start** | How do I begin? | – |
| **Scenario** | What is my system doing? | Water tank |
| **Signals** | When does which pin switch? | Traffic light |
| **Pins** | How is each pin configured? | Blinkly |
| **Timer** | What is a hardware timer calculating? | Level crossing |
| **MQTT** | Who sends which message to whom? | Weather station |
| **Processor** | What is happening inside the microcontroller? | Blinkly |

## 3.1 Start

The start page welcomes you with Machinula, the mascot. From here you start your first program. Tips for the simulator are in Chapter 2.9.

![The start page of Machinula with the speech bubble open](../bilder/en/3.1-1.webp){w=68}

::: legende
1. What do you build your program with? Machinula remembers your choice.
2. Let’s go opens the speech bubble. A second click or Esc closes it.
3. The three steps to the first start, matching your choice.
4. This board opens the scenario Traffic light.
5. This board opens the circuit you used last, otherwise the first one in the project folder. If there is none yet, you create a new one here.
:::

## 3.2 Scenario – example Water tank

Here you see and operate your system. The drawing shows the effect of your program, and you play the environment: press buttons, move sliders, drive the car.

![The scenario “Water tank” with top bar and sidebar](../bilder/en/3.2-1.webp){w=98}

::: legende
1. **► Start** runs your program, and as **❚❚ Pause** the same button stops it again. Both also work with the space bar as long as no control is selected. **⟲ Reset** restarts the program. Next to it on the right are the speed (1× = real time) and ◫ ▾ for the split view (Chapter 3.6).
2. **Choose the scenario.** It must match your program. Your circuits are also listed here (Chapter 5).
3. **Status badge:** running or paused, with the simulated time. A click shows cycles, PC, speed and program file. If your program crashes, it says “Crashed” (see below). If Machinula cannot load a file, it says “Error”, and the message appears below it.
4. **My program ▾:** which program is loaded (file and origin appear in the tooltip). In the menu you choose between **My program** and **Sample solution** (check mark ✓); it also contains Load another program … and Find automatically (see below).
5. **⤢ Focus:** shows only the scenario, e.g. on a projector (see the tip below).
6. **The sidebar:** Start, your scenario and below it what you can observe.
7. **The drawing** with all parts. Each label shows the pin and its function, e.g. PA6 and “Pump”. You find the Arduino name under Description.
8. **Controls** of the scenario, here the slider for the drain.
9. **Description:** opens a sheet on the right with the inputs and outputs and the exact behavior. ✕ or Esc closes it.
10. **Console:** the output of your program. A click opens it, and the drawing makes room for it. While your program is running, you send it text with the field below: type and press Enter. Your program reads it with `Serial.read()`. On the right of the field, you choose what is sent at the end of the line, as in the Arduino IDE. With ↑, you bring back earlier inputs. In a circuit there is no such field, the console only shows output there.
:::

::: tipp Tip

With the **speed** (1× ▾ to the right of ⟲ Reset) you can run the simulation more slowly. This helps when something happens too fast. With **⤢** or the key **F** you show only the scenario (focus, good for the projector); ► Start or ❚❚ Pause and “✕ Exit focus” stay at the top right, and **Esc** also takes you back.

:::

### The button My program ▾

The button **My program ▾** shows which program is loaded; file and origin (PlatformIO, Arduino IDE or chosen manually) appear in the tooltip and in the menu. If the scenario has a sample solution, it is listed in the menu below My program; the check mark shows which of the two is loaded, and the button is then called **Sample solution ▾**. **Load another program …** selects a program file (.elf) manually if Machinula does not find it by itself. **Find automatically** then goes back to the firmware.elf or .ino.elf that Machinula found. After every build, Machinula loads the new program but does not start it: the badge then says “Reloaded · press ▶ Start”. As long as no program is loaded, the button is called **Choose program ▾**.

![The button My program ▾ with the menu open (My program or Sample solution)](../bilder/en/3.2-2.webp){w=56}

### When your program crashes

If the processor cannot execute an instruction, the program crashes (HardFault). You see little of this on the board: the outputs stay as they are and nothing responds any more. In Machinula, the status badge turns red, and a card names the function, the reason and a common cause.

![The program has crashed: eintragen() has written outside an array](../bilder/en/3.2-3.webp){w=69}

A click next to it closes the card, a click on the badge opens it again. **Show in processor view** jumps to the instruction where it happened (chapter 3.4). Fix the error, build again and press ► Start.

| The card says | This helps |
|---|---|
| **There is no memory there.** | Check the index before every access to an array: an array with 10 elements has the indices 0 to 9. A pointer needs a value before you use it. |
| **There is no program there.** | Check the arrays in this function: an index that is too large overwrites the stack, including the return address. A function pointer needs a function assigned to it first. |
| **The stack is full.** | If a function calls itself, it needs a condition to stop. Large arrays do not belong inside a function but at the top with the global variables. |
| **For 4 bytes, the address must be divisible by 4.** | Do not cast a pointer to single bytes to a pointer to `int`. Copy the bytes with `memcpy()`. |
| **executes an invalid instruction.** | Look in this function for a pointer that has no value yet (`nullptr`). |
| **Often, the program was built for another board.** | Select the board NUCLEO-C031C6 and build again: in PlatformIO with the template (chapter 2.3), in the Arduino IDE under **Tools** (chapter 2.8). |
| **Machinula does not simulate this part of the controller.** | This is not caused by your program. Test it on the board. |

::: tipp Tip

The place of the crash is not always the place of the error: an index that is too large often overwrites other variables first, and the program crashes later in another function.

Are the last outputs missing on the console? They were still in the transmit buffer when the program crashed. `Serial.flush();` after the output waits until everything has been sent.

:::

### When your program is stuck

Sometimes a program does not crash but cannot get any further either. The badge then says “Stuck”, and the card names the reason. Machinula does not report a loop such as `while (1);` in your own program, because it may be intended.

| The card says | This helps |
|---|---|
| **stops the program.** | A library function was given a wrong value, e.g. `analogWriteResolution(0)`. Check the values in the brackets. |
| **The interrupt … is enabled but has no function.** | Write the function with exactly the name on the card, e.g. `ADC1_IRQHandler`. In an Arduino program, put `extern "C"` in front of it. |
| **waits forever because interrupts are disabled.** | After `noInterrupts()`, time stands still for `delay()` and `millis()`. Call `interrupts()` first and only wait after that. There should be only a few short statements between the two. |
| **waits forever because the interrupt function is still running.** | In an interrupt function, time stands still for `delay()` and `millis()`, and other interrupts have to wait. Only set a variable there that you declare with `volatile`, and do the waiting in `loop()`. |
| **runs without a break.** | In the interrupt function, clear the flag that triggered the interrupt, e.g. `TIM3->SR = 0;`. |

## 3.3 Signals – example Traffic light

The Signals area works like an **oscilloscope**: it records when each pin is HIGH or LOW. Time runs from left to right; the right edge is “now”.

![The signals of the traffic light, stopped at the last edge of PA6](../bilder/en/3.3-1.webp){w=98}

::: legende
1. **Time window:** how much time is visible, from 10 µs to 60 s.
2. **Last edge** jumps to the last level change. With **◄** and **►** you move from edge to edge.
3. **Live** lets the display follow again.
4. **Pin name:** a click makes the row active (blue). “Last edge” then only searches there.
5. **The diagram:** top = HIGH, bottom = LOW. A click sets the **cursor** (see below).
:::

At the top you only see the buttons that are useful right now. **Freeze view** stops the display; the slider **Position** then lets you go back in time. If there is UART, SPI or I²C on the pins, **Show bytes** is added: it translates the transfers into readable values.

**◫ ▾** in the top bar shows the system and its signals side by side (Chapter 3.6).

When you move the mouse over the diagram, the time appears right at the mouse pointer. The tooltip of the pin name shows whether a pin is an input or output. Machinula hides pins without level changes. The console (Serial = USART2 at PA2/PA3) has no pin signal in the simulator; its characters appear in the console.

For a circuit, “Signals” also shows inputs with a connected part and the voltage at your probes as a curve (Chapter 5.9). In the cinema, it shows the voltage after the RC circuit (Chapter 4.17).

Machinula remembers fast pulses only for a few seconds. Further back, the line is missing in this row.

### The cursor

The cursor is an **orange time marker**. Use it to search for edges from a certain position, for example in the middle of a long recording.

![The cursor: “Last edge” has found the last edge of PA6 before it](../bilder/en/3.3-2.webp){w=98}

::: legende
1. **The cursor line.** A click into the diagram sets it, makes the row below it active and freezes the display.
2. **The time of the cursor** is shown below the time axis.
3. The edge that was found (blue arrow) with its exact time: “Last edge” jumps to the last edge of the active row before the cursor.
4. ◄ and ► move from the cursor to the previous or next edge.
:::

- A click **on** the cursor or on **Live** deletes it again.
- If you only move the mouse over the diagram, the time appears at the mouse pointer; you read the levels from the diagram.
- The cursor is not saved. After restarting Machinula, it is gone.

### How to measure a time

1. Click the row of the pin, e.g. **PA6 · green**.
2. **Click Last edge** and note the time at the blue arrow.
3. Move to the edge before it with **◄** and note its time.
4. Subtract the two times. For the traffic light, the result for green is 5 s.

If the position you are looking for is further back, first set the **cursor** shortly after it. “Last edge” then finds the edge right before it.

Table: Which time window is suitable?

| What you want to see | suitable time window |
|---|---|
| **Traffic light phases, blinking** | 5 s to 20 s |
| **Servo pulses (every 20 ms)** | 50 ms |
| **Bouncing of a push button** | 10 ms |
| **a UART telegram (9600 baud)** | 20 ms |
| **PWM at 1 kHz** | 5 ms |
| **an I²C telegram** | 200 µs |
| **an SPI byte** | 20 µs |

## 3.4 Pins, Timer and Processor – example Blinkly

Here you look inside the microcontroller. **Pins** and **Timer** are in the sidebar under “Observe”. The area **Processor** under “Advanced” has four sub-items: Assembly, Code memory, Stack and Pipeline.

### Pins

The area **Pins** shows the chip with all 48 pins. The color tells you the state: yellow, for example, means “output HIGH”. With Blinkly, PA5 changes its color in time with the LED. A yellow triangle on a panel of the scenario marks an I2C pin with a wrong setting: it needs open-drain instead of push-pull.

![Pins: PA5 is selected](../bilder/en/3.4-1.webp){w=98}

::: legende
1. **Pins** in the sidebar.
2. **PA5**, the pin of the LED. Click a pin to select it.
3. **Pin details:** mode, level, pull resistor and where the pin is connected.
:::

### Assembly and breakpoints

The processor does not understand C++. The compiler translates your program into **machine instructions**. Under **Assembly** you see them, and with **Single step** you go through them one by one.

![Assembly: the function loop() of Blinkly, stopped at the breakpoint](../bilder/en/3.4-2.webp){w=98}

::: legende
1. **Stop at breakpoints:** if the box is off, the simulation runs past breakpoints. Single step switches it on by itself.
2. **Single step** executes exactly one machine instruction.
3. **Step over** executes a called function completely, e.g. digitalWrite or delay.
4. **Breakpoint** (red dot): click to the left of an instruction. The program stops there.
5. **Marked line:** the instruction that comes next. Red: the instruction at which the program crashed (chapter 3.2).
6. **Registers:** the fast storage locations of the processor. Changed values are highlighted.
:::

1. Start Blinkly, open **Processor → Assembly** and select the function `loop`.
2. **Set a breakpoint at the beginning of loop. Stop at breakpoints must be on.**
3. Continue with **Single step** and watch how the registers change.
4. At `bl … <digitalWrite>`, click **Step over**. After that, the LED is on.

### Code memory

Your program is stored in the flash memory as a long sequence of bytes. Each instruction takes 2 or 4 bytes.

![Code memory of Blinkly](../bilder/en/3.4-3.webp){w=98}

::: legende
1. **→ PC** jumps to the place where the processor is currently working (PC = program counter).
2. **The bytes** in hexadecimal notation. The yellow frame marks the next instruction; the colors show what belongs to which function.
:::

### Stack

When a program calls a function, it must remember where to return afterwards. This is what the **stack** is for. It grows with every call and shrinks on return.

![Stack: stopped at the beginning of the function delay()](../bilder/en/3.4-4.webp){w=98}

::: legende
1. **The stack** with addresses, values and their meaning. The red row is the stack pointer SP.
2. **The call chain:** `delay` was called by `loop`, `loop` by `main`, `main` by the `Reset_Handler`.
:::

### Pipeline

The **pipeline** is the assembly line of the processor: while one instruction is being executed, the next one is already being prepared. Machinula shows the textbook model with five stages. The real Cortex-M0+ has only two.

![Pipeline: the multi-cycle diagram at the top, the datapath below it](../bilder/en/3.4-5.webp){w=98}

::: legende
1. **Cycle** moves every instruction one stage on.
2. **Simple / Detailed** switches between the simplified and the complete datapath.
:::

### Timer – example Level crossing

You find the Timer area in the sidebar under “Observe”.

The block diagram shows what a hardware timer is currently calculating. At the level crossing, TIM3 makes the lamps toggle exactly every 0.5 s.

![The timer TIM3 at the level crossing](../bilder/en/3.4-6.webp){w=98}

::: legende
1. **Prescaler:** it divides the 48 MHz clock by PSC + 1, here by 48,000. This leaves 1000 steps per second.
2. **Counter CNT:** it counts up by 1 with every step.
3. **Overflow value ARR:** after 499, the counter starts again at 0. That is 500 steps, i.e. 0.5 s. This triggers an **interrupt**.
:::

::: achtung Remember

Time until the overflow = prescaler · overflow / 48 MHz. Example: 48,000 · 500 / 48,000,000 Hz = 0.5 s.

In your program you write `setPrescaleFactor(48000)` and `setOverflow(500)`. The functions subtract the 1 themselves.

:::

The block diagram only shows names and values. The checkbox Details at the top shows the register names (e.g. TIMx_SR bit 0), the notes on the lines and the explanations “What the timer is calculating”, “How one pass works” and “Formulas and calculation”. Below the block diagram are two collapsed calculators; a click opens them. They calculate suitable values for a desired time or frequency.

## 3.5 MQTT – example Weather station

This area shows the message traffic of the scenario “Weather station with MQTT”. It is only in the sidebar for this scenario. Chapter 4 explains what broker, topic and QoS mean, in the section on the weather station.

### Sequence

![Sequence: the weather station connects to the broker](../bilder/en/3.5-1.webp){w=98}

::: legende
1. **CONNECT:** the weather station connects to the broker. The broker replies with CONNACK.
2. **PUBLISH:** it publishes “online” under `wetter/status`.
3. The broker **forwards** the message to the display.
4. **SUBSCRIBE:** the weather station itself subscribes to the topic `wetter/intervall`.
5. Each row is one packet; time runs from top to bottom. If you want the display to stand still, clear the checkbox “Follow the latest at the bottom”. **A click on a row opens the packet.**
:::

### Packets

![A PUBLISH packet, taken apart byte by byte](../bilder/en/3.5-2.webp){w=98}

::: legende
1. **Type:** show only certain packets.
2. **Packet type:** the upper 4 bits of the first byte. 3 means PUBLISH.
3. **Flags:** the lower 4 bits. Here QoS 1 with retain.
4. **Topic:** the subject line of the message.
5. **Message** (payload): the actual content, here 12.0.
6. **The bytes** of the packet. A click on a field highlights its bytes in yellow.
:::

### Broker

![Broker: what it currently knows](../bilder/en/3.5-3.webp){w=98}

::: legende
1. **Clients:** who is connected? With keepalive and last will.
2. **Subscriptions:** who wants to receive which topics? `wetter/#` means “everything under wetter/”.
3. **Retained messages:** the values stored last.
:::

### AT commands

![AT commands between NUCLEO and Wi-Fi module](../bilder/en/3.5-4.webp){w=98}

::: legende
1. `AT+CWJAP` connects to the **Wi-Fi network**.
2. `AT+MQTTCONN` connects to the **broker**.
3. `AT+MQTTPUB` publishes a reading.
4. `+MQTTSUBRECV` is an incoming message.
:::

## 3.6 Split view

Often you want to see the system and a diagram at the same time, for example the traffic light and its signals. This is what the split view is for (like “Split View” on Apple devices). You open it with **◫ ▾** in the top bar (to the right of the speed) and choose in the menu what goes into the second half: **Signals**, **Pins**, **Timer**, **Processor** or – with the weather station – **MQTT**. The scenario stays next to it and can still be operated.

![Split view: the traffic light on the left, its signals on the right](../bilder/en/3.6-1.webp){w=98}

::: legende
1. **◫ ▾** opens the menu: a check mark shows what is currently in the second half; a click on another area changes it.
2. **Divider:** dragging changes the width, a double-click splits the window half and half again.
3. **⇄** swaps the sides: the two halves change places, e.g. signals on the left and the traffic light on the right. The button only appears while the view is split. Machinula remembers the order.
4. **✕** in the narrow bar above the second half closes it. The scenario or circuit stays, even if the sides are swapped.
:::

Machinula remembers the split. If the window is narrow (below about 1000 pixels), the two areas are one below the other; ⇄ then swaps top and bottom. On a small screen, it helps to make the sidebar narrow with **«**. In windows below 700 pixels, e.g. next to the code, Machinula does this by itself. On a projector, **⤢** (key F) shows only the scenario.
