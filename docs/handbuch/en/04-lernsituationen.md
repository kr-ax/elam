# 4 The scenarios

All scenarios have the same structure: first you learn what it is about and what the system looks like. Then follow all inputs and outputs, how it works and your task. At the end you find hints and a checklist for testing your program yourself. After that comes the sample solution with explanations and typical mistakes.

::: tipp The best way to proceed

1. Read the scenario and look at the picture.
2. Choose the **sample solution** in Machinula and watch what the result should look like.
3. Use the **starter sketch** from Appendix A as your starting point.
4. Work through the stages in order. Build and test after **every** stage.
5. Finally, check everything with the checklist. Only then read the sample solution.

:::

For **push buttons**: a push button to GND gives **LOW** when pressed and needs a pull-up (`INPUT_PULLUP`). This occurs in many scenarios.

The picture **“What it looks like under Signals”** shows the signals of a correct program. Compare your own with it.

## 4.1 Blinkly

::: steckbrief
- **Selection in Machinula** GPIOs → Blinkly
- **Difficulty** ●○○○○
- **What you learn**
  - configuring a pin as an output (`pinMode`)
  - switching an output on and off (`digitalWrite`)
  - waiting with `delay`
  - explaining the difference between `setup()` and `loop()`
- **What you should know first** no previous knowledge needed – this is where you start
:::

### What is it about?

Blinkly is the “Hello World” of microcontrollers: an LED blinks. If this works, you know that PlatformIO, building and Machinula are set up correctly.

### Setup

The LED is connected between the pin PA5 and GND. That is all you need: there is **one output** and **no input**.

![Setup of the scenario “Blinkly”](../bilder/en/4.1-1.webp){w=98}

::: legende
1. **LED LD4.** This is the green LED that is already built into the real NUCLEO board.
2. **Pin PA5** (also D13 on the board). It is connected to the positive terminal of the LED.
3. **GND** (ground, negative terminal). The circuit is closed through GND.
4. **Status display.** It shows whether the LED is on or off and which level PA5 has.
:::

### Inputs and outputs

This scenario has **no inputs**.

Table: Outputs (Blinkly)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA5** | D13 | green LED LD4 | HIGH = on, LOW = off |

### How it works

- If your program sets PA5 to **HIGH** (3.3 V), current flows through the LED and it lights up.
- If it sets PA5 to **LOW** (0 V), no current flows and it is dark.
- To make the blinking visible, the program must **wait** between the changes.

### Your task

The LED blinks at 1 Hz: 0.5 s on, 0.5 s off.

**In stages:**

1. Make the LED blink (0.5 s on, 0.5 s off).
2. Make it blink faster: 0.1 s on, 0.1 s off.
3. Print “LED on” or “LED off” on the console at every change.
4. ★ Program a short double flash like on an emergency vehicle.

::: tipp Hints

- `setup()` runs once, `loop()` runs again and again. Think about what belongs where.
- `delay(500)` waits for 500 milliseconds, i.e. half a second.
- Do not forget the second pause: without it, the LED comes on again immediately after it is switched off.

:::

### What it looks like under Signals

![PA5 in the time window 5 s: the level changes every 0.5 s.](../bilder/en/4.1-2.webp){w=98}

::: pruefen Finished? Check your program

- The LED is on and off for the same time.
- Under Signals (time window 5 s), each step is 0.5 s long.

:::

::: loesung Sample solution

**How the solution works**

`setup()` makes PA5 an output with `pinMode(P_LED, OUTPUT)`. `loop()` switches on, waits 500 ms, switches off and waits another 500 ms. This gives a period of 1 s, i.e. 1 Hz.

**Typical mistakes and notes**

- The second `delay` is missing: the LED seems to be on all the time.
- `pinMode` is in `loop()`: it still works, but it is unnecessary.

**Topics:** port pin: input and output · **Source code:** Appendix D.1

:::

## 4.2 Traffic light

::: steckbrief
- **Selection in Machinula** GPIOs → Traffic light
- **Difficulty** ●○○○○
- **What you learn**
  - controlling several outputs at the same time
  - dividing a sequence into phases
  - moving repeated code into a function of its own
- **What you should know first** Blinkly
:::

### What is it about?

There is a traffic light on a road. Your program should switch the lamps exactly as you know it from real traffic lights.

### Setup

Each lamp is connected to its own output. The negative terminals are all connected to GND.

Yellow is deliberately connected to PA1 and not to PA2: on the NUCLEO, PA2 is the line to the PC and must not be used.

![Setup of the scenario “Traffic light”](../bilder/en/4.2-1.webp){w=98}

::: legende
1. **The traffic light** with the three lamps red, yellow and green.
2. **The pins of the lamps:** PA11 (red), PA1 (yellow) and PA6 (green).
3. **GND**, the common negative terminal of all lamps.
:::

### Inputs and outputs

This scenario has **no inputs**.

Table: Outputs (Traffic light)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA11** | A4 | traffic light, red lamp | HIGH = on |
| **PA1** | A1 | traffic light, yellow lamp | HIGH = on |
| **PA6** | D12 | traffic light, green lamp | HIGH = on |

### How it works

- A lamp is on as long as its pin is HIGH. Several lamps may be on at the same time (red + yellow).
- The traffic light knows nothing about traffic rules. If you switch on red and green at the same time, both are on.

### Your task

The traffic light repeats these phases again and again:

Table: Traffic light phases

| Phase | Red | Yellow | Green | Duration |
|---|---|---|---|---|
| **1 Red** | on | off | off | 5 s |
| **2 Red + yellow** | on | on | off | 2 s |
| **3 Green** | off | off | on | 5 s |
| **4 Yellow** | off | on | off | 1 s |

**In stages:**

1. Switch on only the red lamp.
2. Program all four phases one after the other.
3. Write a function `zeigePhase(rot, gelb, gruen, dauer)` (“show phase”: red, yellow, green, duration) and use it four times.
4. ★ Night mode: after three cycles, only yellow blinks.

::: tipp Hints

- In every phase you must set all three lamps – including those that should be off.
- First write down the phases as a table (see above).

:::

### What it looks like under Signals

![The three lamps in the time window 20 s. Red and yellow overlap for 2 s.](../bilder/en/4.2-2.webp){w=98}

::: pruefen Finished? Check your program

- Red and green are never on at the same time.
- Under Signals (time window 20 s), order and duration are correct.

:::

::: loesung Sample solution

**How the solution works**

The function `zeigePhase()` sets all three lamps and then waits. This way no lamp can be forgotten. `loop()` now consists of only four calls – the phase table is practically in the code.

**Typical mistakes and notes**

- A lamp is not switched off and stays on in the next phase.
- PA2 chosen instead of PA1 (line to the PC).

**Topics:** port pin, functions with parameters · **Source code:** Appendix D.2

:::

## 4.3 Traffic light with induction loop

::: steckbrief
- **Selection in Machinula** GPIOs → Traffic light with induction loop
- **Difficulty** ●●○○○
- **What you learn**
  - reading an input (`digitalRead`)
  - waiting for an event (`while`)
  - giving an open input a defined level with a pull-down
- **What you should know first** Traffic light
:::

### What is it about?

Hardly anyone drives at night. The traffic light should therefore show red until a car really comes. An induction loop in the road detects the car.

### Setup

In addition to the three outputs of the traffic light, there is an **input**: the induction loop at PA7.

![Setup of the scenario “Traffic light with induction loop”](../bilder/en/4.3-1.webp){w=98}

::: legende
1. **The car.** You drag it along the road with the mouse.
2. **The induction loop** in the road, connected to PA7.
3. **The traffic light** for the cars.
4. **The pins of the lamps:** PA11, PA1 and PA6.
:::

### Inputs and outputs

Table: Inputs (Traffic light with induction loop)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA7** | D11 | induction loop in the road | HIGH = car is on the loop, LOW = clear |

Table: Outputs (Traffic light with induction loop)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA11** | A4 | traffic light, red lamp | HIGH = on |
| **PA1** | A1 | traffic light, yellow lamp | HIGH = on |
| **PA6** | D12 | traffic light, green lamp | HIGH = on |

### How it works

- If the car is on the loop, PA7 is **HIGH**, otherwise **LOW**. The drawing shows the current level.
- The car does not drive by itself. Only you move it.
- When the car leaves the loop, PA7 goes LOW again immediately.

### How to operate the system

- Grab the car with the mouse and drag it onto the loop.
- Or click the car and move it with the arrow keys.

### Your task

The traffic light is red. When a car drives onto the loop, **one** cycle runs: red 5 s → red + yellow 2 s → green 5 s → yellow 1 s → red. The next cycle only starts when the car has left the loop and another one arrives.

**In stages:**

1. Show red and print the state of the loop on the console.
2. Start a cycle as soon as a car is on the loop.
3. Prevent the cycle from starting again immediately if the car stays there.
4. ★ The car is still on the loop after the green phase: extend green by 3 s.

::: tipp Hints

- Waiting for a car means: as long as PA7 is LOW, do nothing. This is a `while` loop.
- `INPUT_PULLDOWN` makes sure that LOW is read reliably without a car.

:::

### What it looks like under Signals

![The car is on the loop until 12 s (PA7). After that the cycle runs to its end and the light stays red.](../bilder/en/4.3-2.webp){w=98}

::: pruefen Finished? Check your program

- Without a car, the traffic light stays red.
- If the car stays there, exactly one cycle runs.
- If it drives away and comes back, a new cycle runs.

:::

::: loesung Sample solution

**How the solution works**

The sequence consists of three steps: wait for PA7 = HIGH, one cycle, wait for PA7 = LOW. The second waiting loop is crucial. Without it, the cycle restarts endlessly while the car is standing there. `INPUT_PULLDOWN` reliably keeps the input LOW without a car.

**Typical mistakes and notes**

- `if` instead of `while`: the cycle only runs if the car is there at exactly the right moment.
- The third step is missing.

**Topics:** port pin, WHILE loop, functions with parameters · **Source code:** Appendix D.3

:::

## 4.4 Traffic light with induction loop and 7-segment display

::: steckbrief
- **Selection in Machinula** GPIOs → Traffic light with induction loop and 7-segment display
- **Difficulty** ●●○○○
- **What you learn**
  - controlling a 7-segment display
  - storing digits as bit patterns in an array
  - writing a whole port at once (`GPIOB->ODR`)
- **What you should know first** Traffic light with induction loop
:::

### What is it about?

If you are waiting at the traffic light, you want to know how long it will still take. The traffic light therefore gets a countdown display.

### Setup

As in “Traffic light with induction loop”, plus the display at **port B**.

The display has a **common cathode**: a segment is on when its pin is HIGH.

The segments are called a (top), b (top right), c (bottom right), d (bottom), e (bottom left), f (top left) and g (middle).

![Setup of the scenario “Traffic light with induction loop and 7-segment display”](../bilder/en/4.4-1.webp){w=98}

::: legende
1. **The 7-segment display** shows the remaining time in seconds.
2. **The seven segment pins** PB0 (segment a) to PB6 (segment g).
3. **The car**, which you drag with the mouse.
4. **The induction loop** at PA7.
5. **The traffic light.**
6. **The pins of the lamps:** PA11, PA1 and PA6.
:::

### Inputs and outputs

Table: Inputs (Traffic light with induction loop and 7-segment display)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA7** | D11 | induction loop in the road | HIGH = car is on the loop, LOW = clear |

Table: Outputs (Traffic light with induction loop and 7-segment display)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA11** | A4 | traffic light, red lamp | HIGH = on |
| **PA1** | A1 | traffic light, yellow lamp | HIGH = on |
| **PA6** | D12 | traffic light, green lamp | HIGH = on |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-segment display, segments a … g (common cathode) | HIGH = segment lit |

### How it works

- Because the segments are connected to PB0 to PB6 in order, you can write a digit to the port as **one number**: bit 0 is segment a, bit 6 is segment g.
- Example digit 1: b and c are on, i.e. bit 1 and bit 2 → 0000 0110₂ = 0x06.
- Everything else behaves as in “Traffic light with induction loop”.

### How to operate the system

- Drag the car onto the loop with the mouse, as in the previous scenario.

### Your task

In addition to the traffic light cycle, the display counts down the remaining time in every phase (e.g. 5, 4, 3, 2, 1). If there is no car, it shows a minus sign.

Table: To fill in: bit patterns of the digits

| Digit | g | f | e | d | c | b | a | hex |
|---|---|---|---|---|---|---|---|---|
| **0** | 0 | 1 | 1 | 1 | 1 | 1 | 1 | 0x3F |
| **1** | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0x06 |
| **2** |  |  |  |  |  |  |  |  |
| **3** |  |  |  |  |  |  |  |  |
| **4** |  |  |  |  |  |  |  |  |
| **5** |  |  |  |  |  |  |  |  |
| **6** |  |  |  |  |  |  |  |  |
| **7** |  |  |  |  |  |  |  |  |
| **8** |  |  |  |  |  |  |  |  |
| **9** |  |  |  |  |  |  |  |  |

**In stages:**

1. Show the fixed digit 8.
2. Fill the array with all bit patterns from 0 to 9 and count through them once per second.
3. Add the countdown to the traffic light cycle.
4. Show a minus sign in the idle state (segment g only).

::: tipp Hints

- Port B must be switched on first: `__HAL_RCC_GPIOB_CLK_ENABLE();`
- `GPIOB->MODER = 0x1555;` makes PB0 to PB6 outputs.
- A countdown is a `for` loop that counts backward and waits 1 s in every step.

:::

### What it looks like under Signals

![Lamps, induction loop and all seven segments in the time window 20 s.](../bilder/en/4.4-2.webp){w=98}

::: pruefen Finished? Check your program

- The display matches the phase: 5 … 1 for red, 2 … 1 for red + yellow, 5 … 1 for green, 1 for yellow.
- Without a car, the display shows a minus sign.

:::

::: loesung Sample solution

**How the solution works**

The bit patterns are 0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F; the minus sign is 0x40. `zeigePhase()` counts down from the duration to 1 with a `for` loop and waits 1 s each time. `GPIOB->ODR` writes all segments at the same time.

**Typical mistakes and notes**

- Clock of port B not switched on: the display stays dark.
- Order a … g mixed up (bit 0 is a).
- The countdown ends at 0 instead of 1 and therefore takes 1 s too long.

**Topics:** port output (MODER, ODR), port pin, FOR and WHILE loops · **Source code:** Appendix D.4

:::

## 4.5 Visitor counter with push button

::: steckbrief
- **Selection in Machinula** GPIOs → Visitor counter with push button (bouncing)
- **Difficulty** ●●○○○
- **What you learn**
  - explaining why push buttons bounce
  - debouncing a push button in several ways
  - using an external interrupt (`attachInterrupt`)
- **What you should know first** Traffic light with induction loop and 7-segment display
:::

### What is it about?

At the entrance of a museum, an attendant presses a button for every visitor. At most 9 visitors are allowed inside. But the counter goes crazy: one press counts several times.

### Setup

When pressed, the buttons connect the pin to **GND**. When released, the pin is floating and needs a **pull-up** (`INPUT_PULLUP`).

This means: **pressed = LOW, released = HIGH.** This is exactly the opposite of what you think at first.

![Setup of the scenario “Visitor counter with push button”](../bilder/en/4.5-1.webp){w=98}

::: legende
1. **Push button “Count visitor”** at PA7.
2. **Push button “Counter to 0”** at PA0.
3. **Lamps** “Vacant” (green, PA6) and “Full” (red, PA11).
4. **7-segment display** at PB0 to PB6.
5. **Circuit diagram of the buttons.** Both switch to GND.
6. **Mini oscilloscope.** It shows the last edge at PA7 – here you see the bouncing.
:::

### Inputs and outputs

Table: Inputs (Visitor counter with push button)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA7** | D11 | push button “Count visitor” to GND | pressed = LOW, needs a pull-up |
| **PA0** | A0 | push button “Counter to 0” to GND | pressed = LOW, needs a pull-up |

Table: Outputs (Visitor counter with push button)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA6** | D12 | lamp “Vacant” (green) | HIGH = on |
| **PA11** | A4 | lamp “Full” (red) | HIGH = on |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-segment display, segments a … g (common cathode) | HIGH = segment lit |

### How it works

- When pressed, the contact springs back: it opens and closes several times within a few milliseconds. This is called **bouncing**.
- The microcontroller is so fast that it sees each of these changes separately.
- The button also bounces when **released**.
- Above the oscilloscope you set the bounce time (1 to 20 ms) or switch the bouncing off.

### How to operate the system

- Press the button with the mouse and hold it; the count button also reacts to the space bar.
- Switch the bouncing on and off with the switch “Bouncing on”.

### Your task

Every press counts exactly **one** visitor. The display shows the number; from 9 visitors, “Full” is on instead of “Vacant”. The second button sets the counter to 0.

**In stages:**

1. Count without debouncing and see what happens. Look at the bouncing under Signals.
2. Debounce with `delay()`.
3. Set up a timer as a **stopwatch** (1 step = 1 ms) and use it for debouncing without stopping the program.
4. Count with an external interrupt and the stopwatch.

::: tipp Hints

- Only the **change** from released to pressed is counted, not the pressed state.
- The debounce time must be longer than the bouncing, e.g. 30 ms.
- Stopwatch: a prescaler of 48,000 gives 1 ms per step. With `setCount(0)` you restart it, with `getCount()` you read it.
- Variables that an interrupt changes need `volatile`.
- An interrupt function should be short: no `delay`, no `Serial.print`.

:::

### What it looks like under Signals

![This is what bouncing looks like (time window 10 ms): a single press causes several edges at PA7.](../bilder/en/4.5-2.webp){w=98}

::: pruefen Finished? Check your program

- Press ten times: the display stays at 9 and “Full” is on.
- It also works with a bounce time of 20 ms.
- A long press counts only once, and not again on release.

:::

::: loesung Sample solution

**How the solution works**

TIM3 runs as a **stopwatch**: prescaler 48,000 → 1 step = 1 ms. Every edge at PA7 restarts it with `setCount(0)`. The interrupt reacts to **both** edges (`CHANGE`). A press only counts if the button is pressed **and** the stopwatch shows at least 30 ms – so the contact was at rest for 30 ms before. This way, the bounce edges are ignored both when pressing and when releasing.

`loop()` only displays and reads the reset button. Bouncing does no harm there, because “set to 0” may happen any number of times.

**Typical mistakes and notes**

- Only falling edges evaluated: after a long press, the bouncing on release is counted too.
- `setCount(0)` only for a valid press instead of every edge: same mistake.
- `resume()` forgotten: the stopwatch stands still, nothing is ever counted.
- `volatile` is missing.
- `besucher` becomes larger than 9; the program then reads beyond the end of the array.

**Topics:** external interrupt, timer (getCount, setCount), port output · **Source code:** Appendix D.5

:::

## 4.6 Stepper motor with H-bridge

::: steckbrief
- **Selection in Machinula** GPIOs → Stepper motor with H-bridge (GPIO)
- **Difficulty** ●●○○○
- **What you learn**
  - explaining how a stepper motor works
  - controlling an H-bridge
  - programming a step sequence and reversing the direction
- **What you should know first** Traffic light (several outputs)
:::

### What is it about?

Printers, plotters and 3D printers move with stepper motors because they can be positioned very precisely. Here you look inside a cutaway motor.

### Setup

A pin supplies far too little current for a motor. That is why there is a **driver with two H-bridges** in between (like the L298N module).

Each H-bridge has two inputs and can send the current through its coil in both directions.

![Setup of the scenario “Stepper motor with H-bridge”](../bilder/en/4.6-1.webp){w=98}

::: legende
1. **The pins IN1 to IN4** (PB3, PB4, PB5, PB0).
2. **H-bridge A** controls the current through coil A.
3. **H-bridge B** controls the current through coil B.
4. **The motor:** the two coils on the outside, the rotating magnet (rotor) inside.
5. **The step sequence** as a table. The active row is highlighted.
:::

### Inputs and outputs

This scenario has **no inputs**.

Table: Outputs (Stepper motor with H-bridge)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PB3** | D3 | IN1 of the driver (H-bridge A, left side) | HIGH = upper transistor conducts, LOW = lower one |
| **PB4** | D5 | IN2 of the driver (H-bridge A, right side) | HIGH = upper transistor conducts, LOW = lower one |
| **PB5** | D6 | IN3 of the driver (H-bridge B, left side) | HIGH = upper transistor conducts, LOW = lower one |
| **PB0** | D10 | IN4 of the driver (H-bridge B, right side) | HIGH = upper transistor conducts, LOW = lower one |

### How it works

- If the two inputs of a bridge are **different**, current flows. Which one is HIGH determines the direction.
- If they are **equal**, no current flows.
- The coil carrying current pulls the magnet toward itself. If you energize the coils one after the other, the rotor turns **step by step** by 90°.
- Running through the same sequence backward turns the motor backward.

Table: The behavior in detail (Stepper motor with H-bridge)

| Part | Exact behavior |
|---|---|
| **Driver** | Two H-bridges as on the L298N module (ENA and ENB permanently on). Each input switches one side of a bridge: HIGH → the upper transistor conducts, LOW → the lower one. Current flows only when the two inputs of a bridge differ: IN1 = HIGH, IN2 = LOW → current through coil A in the plus direction, IN1 = LOW, IN2 = HIGH → in the minus direction. If both are equal (LOW/LOW or HIGH/HIGH), the coil is short-circuited and gets no current. Bridge B with IN3/IN4 works the same way for coil B. The transistors are drawn as MOSFETs for simplicity (the L298N contains bipolar transistors, the principle is the same); the circle at the gate of the lower transistor means “inverted input”. |
| **Motor** | Simplified stepper motor with two coils and a permanent magnet as the rotor: 4 full steps per revolution (90° per step). Coil A in the plus direction pulls the north pole of the rotor up (0°), coil B in the plus direction to the right (90°), A minus down (180°), B minus to the left (270°). If both coils are energized, the rotor settles in between (half step, 45°). |
| **Rotor** | The rotor turns 90° in 10 ms along the shortest path to the new position and stays there. Without current it stays where it is. If the steps come faster than the rotor can follow, it loses steps (it swings back and forth or gets stuck). If the field points exactly the opposite way, it does not move. |
| **Note** | Typical stepper motors have 200 steps per revolution (1.8°); the principle is the same. |

Table: Full-step sequence (one coil energized at a time)

| Step | IN1 | IN2 | IN3 | IN4 | Current | Rotor (north pole) |
|---|---|---|---|---|---|---|
| **1** | 1 | 0 | 0 | 0 | A+ | 0° (up) |
| **2** | 0 | 0 | 1 | 0 | B+ | 90° (right) |
| **3** | 0 | 1 | 0 | 0 | A− | 180° (down) |
| **4** | 0 | 0 | 0 | 1 | B− | 270° (left) |

### Half step

In half-step mode, both coils are energized at the same time between two full steps. The rotor then stands exactly in between. This gives 8 positions per revolution instead of 4, and the motor runs more finely and smoothly. Machinula shows the intermediate positions in the same way.

Table: Half-step sequence (one and two coils energized in turn)

| Step | IN1 | IN2 | IN3 | IN4 | Current | Rotor (north pole) |
|---|---|---|---|---|---|---|
| **1** | 1 | 0 | 0 | 0 | A+ | 0° |
| **2** | 1 | 0 | 1 | 0 | A+ B+ | 45° |
| **3** | 0 | 0 | 1 | 0 | B+ | 90° |
| **4** | 0 | 1 | 1 | 0 | A− B+ | 135° |
| **5** | 0 | 1 | 0 | 0 | A− | 180° |
| **6** | 0 | 1 | 0 | 1 | A− B− | 225° |
| **7** | 0 | 0 | 0 | 1 | B− | 270° |
| **8** | 1 | 0 | 0 | 1 | A+ B− | 315° |

Table: Comparison of full step and half step

|  | Full step | Half step |
|---|---|---|
| **States per sequence** | 4 | 8 |
| **Step angle (this motor)** | 90° | 45° |
| **Step angle (typical motor, 200 steps)** | 1.8° | 0.9° |
| **Energized coils** | always one | alternately one and two |
| **Motion** | coarser | finer and smoother |
| **For one revolution** | 4 steps | 8 steps |

Programming half steps: the 8 states are in a table, a counter runs 0 … 7. For the reverse direction use `nummer = (nummer + 7) % 8`.

```cpp
const uint32_t IN1 = D3;    // PB3
const uint32_t IN2 = D5;    // PB4
const uint32_t IN3 = D6;    // PB5
const uint32_t IN4 = D10;   // PB0

// Half-step sequence: IN1, IN2, IN3, IN4 in each row
const int HALB[8][4] = {
  {1, 0, 0, 0},   // A+       0°
  {1, 0, 1, 0},   // A+ B+   45°
  {0, 0, 1, 0},   // B+      90°
  {0, 1, 1, 0},   // A- B+  135°
  {0, 1, 0, 0},   // A-     180°
  {0, 1, 0, 1},   // A- B-  225°
  {0, 0, 0, 1},   // B-     270°
  {1, 0, 0, 1},   // A+ B-  315°
};
int nummer = 0;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
}

void loop() {
  digitalWrite(IN1, HALB[nummer][0]);
  digitalWrite(IN2, HALB[nummer][1]);
  digitalWrite(IN3, HALB[nummer][2]);
  digitalWrite(IN4, HALB[nummer][3]);
  nummer = (nummer + 1) % 8;    // forwards; backwards: (nummer + 7) % 8
  delay(500);
}
```

### How to operate the system

- “Next step” runs the simulation until the next step and then pauses. This way you can look at each step in peace.

### Your task

The motor makes 6 steps forward and 6 steps backward, 300 ms per step. A step counter appears on the console.

**In stages:**

1. Coil A only: 1 s current in the plus direction, 1 s off, 1 s minus direction, 1 s off.
2. Full-step sequence forward, one step every 500 ms.
3. 6 steps forward, 6 backward, with a step counter on the console.
4. ★ Half step: 8 positions per revolution.
5. ★ Step time 2 ms: what does the rotor do? From which step time does it work again?

::: tipp Hints

- Write a function `setzeSpulen(a1, a2, b1, b2)` (“set coils”) that sets all four outputs at once.
- Number the steps 0 to 3. With `% 4` (remainder of the division) you get from step 3 back to step 0.

:::

### What it looks like under Signals

![The four control signals in the time window 5 s. Only one input is HIGH at a time.](../bilder/en/4.6-2.webp){w=98}

::: pruefen Finished? Check your program

- The rotor turns in 90° steps in one direction and then back.
- After a complete run, the counter is back at 0.

:::

::: loesung Sample solution

**How the solution works**

`macheSchritt(n)` (“make step”) translates the step number 0 … 3 into the pattern of the four outputs (A+, B+, A−, B−). Forward: `(nummer + 1) % 4`. Backward: `(nummer + 3) % 4` – this equals −1 without becoming negative.

**Typical mistakes and notes**

- `(nummer - 1) % 4` becomes negative in C++. Then no `case` matches.
- Old coil not switched off: the rotor stands at 45° (half step).
- Pause too short: the rotor loses steps (it needs 10 ms for 90°).

**Topics:** port pin, switch, FOR loop, operators (%) · **Source code:** Appendix D.6

:::

## 4.7 Code lock with matrix keypad

::: steckbrief
- **Selection in Machinula** GPIOs → Code lock with matrix keypad (GPIO)
- **Difficulty** ●●●○○
- **What you learn**
  - explaining how a matrix keypad works
  - scanning a matrix keypad with two loops
  - collecting and comparing an input character by character (`String`)
- **What you should know first** Visitor counter
:::

### What is it about?

A control cabinet is secured with a code lock. Only those who know the code may open it.

### Setup

16 keys would actually need 16 pins. The **matrix** manages with 8: 4 rows and 4 columns. Each key connects exactly one row to one column.

![Setup of the scenario “Code lock with matrix keypad”](../bilder/en/4.7-1.webp){w=98}

::: legende
1. **The four row pins** R1 to R4 (PC7, PA9, PA15, PB5).
2. **The four column pins** C1 to C4 (PB4, PB10, PB3, PA10).
3. **The key matrix:** there is a push button at every crossing.
4. **The keypad** on the door. This is where you click.
5. **Outputs:** green LED (PB0), red LED (PA7) and door opener (PA6).
6. **Pull-up resistors:** 10 kΩ each from 3.3 V to every row.
:::

**Why external pull-ups?** Each row R1–R4 has a 10 kΩ resistor to 3.3 V. It keeps the row at 1 as long as no key connects it to a column that is LOW. Without it, an input without a connection would be open: it “floats”, picks up interference and reads 0 or 1 at random – the scan would find keys that nobody is pressing.

The STM32 does have built-in pull-ups (`pinMode(…, INPUT_PULLUP)`), but the `Keypad.h` library does not switch them on with the current STM32 core (3.x): it replaces `pinMode()` with its own emulation, which only sets “input” for `INPUT_PULLUP`. That is why the setup needs its own resistors. 10 kΩ is a common value: small enough that interference does not flip the row, large enough that only 0.33 mA flow while a key is pressed.

The same emulation first sets every output HIGH with `pinMode(…, OUTPUT)` – switch outputs off afterwards with `digitalWrite(…, LOW)`. If you scan the keypad yourself (as in the sample solution, without `Keypad.h`), `INPUT_PULLUP` gives you the built-in pull-up; the external resistors then do no harm.

### Inputs and outputs

Table: Inputs (Code lock with matrix keypad)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PC7** | D9 | row R1 of the keypad (keys 1 2 3 A) | input with external pull-up (10 kΩ to 3.3 V): 1 = no connection, 0 = connected to a column that is LOW |
| **PA9** | D8 | row R2 of the keypad (keys 4 5 6 B) | input with external pull-up (10 kΩ to 3.3 V): 1 = no connection, 0 = connected to a column that is LOW |
| **PA15** | D7 | row R3 of the keypad (keys 7 8 9 C) | input with external pull-up (10 kΩ to 3.3 V): 1 = no connection, 0 = connected to a column that is LOW |
| **PB5** | D6 | row R4 of the keypad (keys \* 0 # D) | input with external pull-up (10 kΩ to 3.3 V): 1 = no connection, 0 = connected to a column that is LOW |

Table: Outputs (Code lock with matrix keypad)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PB4** | D5 | column C1 of the keypad (keys 1 4 7 \*) | briefly output LOW for scanning, otherwise input |
| **PB10** | D4 | column C2 of the keypad (keys 2 5 8 0) | briefly output LOW for scanning, otherwise input |
| **PB3** | D3 | column C3 of the keypad (keys 3 6 9 #) | briefly output LOW for scanning, otherwise input |
| **PA10** | D2 | column C4 of the keypad (keys A B C D) | briefly output LOW for scanning, otherwise input |
| **PB0** | D10 | green LED at the door | HIGH = lit |
| **PA7** | D11 | red LED at the door | HIGH = lit |
| **PA6** | D12 | door opener (magnet in the lock) | HIGH = door unlocked |

### How it works

- The program sets **one** column LOW and reads the four rows. Because of the pull-up, they are normally HIGH.
- If a key in this column is pressed, its row reads LOW. Column and row together identify the key.
- Then it is the next column’s turn. This happens so fast that you do not notice it.
- The door is unlocked as long as PA6 is HIGH.

Table: The behavior in detail (Code lock with matrix keypad)

| Part | Exact behavior |
|---|---|
| **Keypad** | Membrane keypad with 16 keys (Parallax 4x4 Matrix Membrane Keypad #27899). The keys are wired in 4 rows and 4 columns: when pressed, each key connects exactly one row line to one column line. So 8 lines are enough for 16 keys. There are no diodes. |
| **Scanning** | The controller sets one column after the other LOW (the other columns are inputs) and reads the 4 rows. The rows have a pull-up and therefore read 1. If a key is pressed in the column that is LOW, it pulls its row to 0. Column and row together give the key. The `Keypad.h` library works in exactly the same way. |
| **Door** | While the door opener is driven, the door is unlocked and stands slightly open. The green and the red LED are above the keypad. |
| **Datasheet** | Parallax: “4x4 Matrix Membrane Keypad (#27899)”, page 2 “How it Works” (principle and connector pinout). Download from the product page parallax.com/product/27899. |

Table: Keypad layout (row × column)

|  | C1 D5 | C2 D4 | C3 D3 | C4 D2 |
|---|---|---|---|---|
| **R1 D9** | 1 | 2 | 3 | A |
| **R2 D8** | 4 | 5 | 6 | B |
| **R3 D7** | 7 | 8 | 9 | C |
| **R4 D6** | \* | 0 | # | D |

::: achtung Note

If three keys forming a rectangle are pressed (e.g. 1, 2 and 4), the scan also detects the fourth corner (5) – a “ghost key”, because the membrane has no diodes.

:::

### How to operate the system

- Click the keys with the mouse.
- With “Keys bounce”, the contacts bounce for 5 ms like those of a real keypad.

### Your task

The code is **1234**. Confirm it with **#**; \* deletes the input. Correct: green LED and door opener for 3 s. Wrong: red LED for 1 s.

**In stages:**

1. Key “1” only: set column C1 LOW and read row R1. Pressed → green LED on.
2. Read all keys with two loops (columns, rows) and print them on the console.
3. Program the code lock.
4. ★ Like stage 2, but with the ready-made `Keypad.h` library. Compare the effort.

::: tipp Hints

- Outer loop: set one column to `OUTPUT` and LOW. Inner loop: read all four rows. Then set the column back to `INPUT`.
- The key in row z and column s is in the array at position `z * 4 + s`.
- Remember the last key. Only react when something has **changed** – otherwise one press counts several times.
- Collect the characters in a `String` with `concat()` and compare it with `equals("1234")`.
- For the ★ stage, the library is already entered in the template (`lib_deps` in `platformio.ini`).

:::

::: pruefen Finished? Check your program

- 1 2 3 4 # opens the door for 3 s.
- A wrong code switches on the red LED.
- After \*, the input starts again from the beginning.
- Even ten digits in a row do not confuse the program.

:::

::: loesung Sample solution

**How the solution works**

`leseTaste()` (“read key”) sets the columns LOW one after the other and reads the four rows. If a row reads LOW, the key is in the array at position `z * 4 + s`. `letzteTaste` makes sure that a press counts only once. The sampling time of 20 ms also debounces. Digits are appended to `eingabe` with `concat()` (6 at most). On #, `equals("1234")` compares the input. The solution does not need the `Keypad.h` library.

**Typical mistakes and notes**

- Column not set back to `INPUT` after reading: several columns are then LOW at the same time, and the key is no longer unique.
- Change not checked: a long press gives 1111…
- `eingabe` not cleared after the check.
- During `delay(3000)` no keys are read. This is intended here.
- Ghost keys: pressing 1, 2 and 4 at the same time also reports 5.

**Topics:** port pin, FOR loop, String class (concat, equals) · **Source code:** Appendix D.7

:::

## 4.8 Level crossing with train

::: steckbrief
- **Selection in Machinula** Timer → Level crossing with train (timer + GPIO)
- **Difficulty** ●●●○○
- **What you learn**
  - setting up a hardware timer
  - calculating prescaler and overflow
  - detecting edges
  - running several processes at the same time
- **What you should know first** Traffic light with induction loop, Visitor counter (interrupt)
:::

### What is it about?

A train crosses a road at regular intervals. Your program must warn in time and close the barrier. The train does not wait for you!

### Setup

Three outputs (two lamps, barrier drive) and four inputs (two track contacts, two end positions).

The system actively drives all inputs HIGH or LOW. You need neither pull-up resistors nor debouncing.

![Setup of the scenario “Level crossing with train”](../bilder/en/4.8-1.webp){w=98}

::: legende
1. **Switch-on contact E** (PA7) on the track before the crossing.
2. **Switch-off contact A** (PA0) after the crossing.
3. **Crossbuck** with two red lamps (PA1 left, PA6 right).
4. **The barrier.**
5. **End position signals:** barrier down (PA4) and up (PB1).
6. **Barrier drive** PA11: HIGH = lower, LOW = raise.
7. **The train.** It always runs from left to right.
:::

### Inputs and outputs

Table: Inputs (Level crossing with train)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA7** | D11 | switch-on contact E (before the crossing) | HIGH while the train is above the contact |
| **PA0** | A0 | switch-off contact A (after the crossing) | HIGH while the train is above the contact |
| **PA4** | A2 | end position “barrier down” | HIGH = fully closed |
| **PB1** | A3 | end position “barrier up” | HIGH = fully open |

Table: Outputs (Level crossing with train)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA1** | A1 | red lamp on the left of the crossbuck | HIGH = on |
| **PA6** | D12 | red lamp on the right of the crossbuck | HIGH = on |
| **PA11** | A4 | Barrier drive | HIGH = lower, LOW = raise |

### How it works

- The train closes contact E and then contact A. A contact is HIGH **as long as** the train is above it.
- The barrier takes **4 s** from the top to the bottom.
- The cars stop as soon as a lamp is on or the barrier is not all the way up.
- **Watch out:** contact A already goes HIGH while the train is still on the crossing. The train has only passed when A goes LOW again.

Table: The behavior in detail (Level crossing with train)

| Part | Exact behavior |
|---|---|
| **Inputs** | From reset on, the system actively drives all four inputs HIGH or LOW. Pull-up or pull-down are not needed, `pinMode(x, INPUT)` is enough. The contacts do not bounce. After the reset, the barrier is up (PB1 = HIGH, PA4 = LOW), PA7 and PA0 are LOW. |
| **Train** | always runs from left to right at a constant 20 m/s (72 km/h). Length 60 m (engine and two cars). It never waits for the barrier and never stops. The times in the table count from when the front of the train appears at the left edge. |
| **Train sequence** | The first train appears 5.0 s after reset or start, then one every 35 s (start to start, adjustable 30 / 35 / 45 / 60 s). “Next train now” works only when no train is in view; the next automatic train then comes one full interval later. |
| **Track contacts** | PA7 is HIGH from 4.0 to 7.0 s, PA0 from 17.5 to 20.5 s after the train appears, otherwise LOW. |
| **Barrier** | follows PA11: HIGH moves it down, LOW moves it up, evenly at 90° in 4.0 s. A change of direction takes effect immediately, even halfway. PA4 is HIGH only when the barrier is fully down (90°), PB1 only when it is fully up (0°). Both barrier arms move together. |
| **Lamps** | show PA1 (left) and PA6 (right) without delay. Both crossbucks show the same two lamps. |
| **Cars** | Every 6 s a car arrives, alternately from the top and from the bottom; crossing takes 2.0 s. A car stops before the crossing while a lamp is lit (or was lit less than 0.75 s ago) or while the barrier is not fully up (more than 2°). A car on the crossing always drives on to the other side. At most 4 cars wait in each direction. The waiting time is added up. |

Table: Times of the train (from its appearance at the left edge)

| Place | Position | Front of train arrives | End of train leaves |
|---|---|---|---|
| **Switch-on contact E (PA7)** | 80 m | 4.0 s | 7.0 s |
| **Crossing (road 10 m wide)** | 320 … 330 m | 16.0 s | 19.5 s |
| **Switch-off contact A (PA0)** | 350 m | 17.5 s | 20.5 s |
| **Right edge** | 470 m | 23.5 s | 26.5 s (train completely gone) |

### How to operate the system

- “Next train now” makes a train come immediately.
- The interval between trains can be set (30 to 60 s).

### Your task

When the train passes over E, the lamps flash alternately every 0.5 s. After 3 s of advance warning, the barrier is lowered. When the train has passed, it is raised. The lamps only go off when the barrier is all the way up.

**In stages:**

1. One lamp (PA1) flashes continuously at 1 Hz, controlled by timer TIM3.
2. Both lamps flash alternately.
3. Flashing starts with the rising edge at PA7 and ends with the falling edge at PA0.
4. Barrier only: lower at PA7, raise at the falling edge at PA0.
5. Flashing, 3 s advance warning and barrier together.
6. Lamps off only when the barrier is all the way up (PB1 = HIGH).

::: tipp Hints

- Calculate first: the clock is 48 MHz. Which prescaler gives 1000 steps per second? How many steps are 0.5 s then?
- The interrupt function only sets a flag (`volatile bool`). `loop()` does the work.
- You detect an edge by comparing the old level with the new one.
- You can measure the advance warning time by counting the timer overflows.
- Look at the timer in the Timer area.

:::

### What it looks like under Signals

![One train in the time window 60 s: the lamps flash alternately; 3 s later PA11 lowers the barrier.](../bilder/en/4.8-2.webp){w=88}

::: pruefen Finished? Check your program

- The lamps are never on at the same time.
- The barrier is all the way down before the train reaches the crossing.
- It only rises when the train has passed completely.
- At the end, both lamps are off.

:::

::: loesung Sample solution

**How the solution works**

Timer: 48 MHz / 48,000 = 1 kHz, 500 steps = 0.5 s. `setPrescaleFactor` and `setOverflow` subtract the 1 themselves (PSC = 47,999, ARR = 499). The ISR only sets `halbeSekunde`. `loop()` toggles the lamps and counts the overflows: 6 × 0.5 s = 3 s of advance warning. At the start, the counter is set to 0 with `setCount(0)` so that the first on phase lasts the full 0.5 s. The barrier is raised on the **falling** edge at PA0. The lamps only end with PB1 = HIGH (`warteAufOben`).

**Typical mistakes and notes**

- Rising instead of falling edge at PA0: the barrier rises 2 s too early while the train is still on the crossing.
- `delay(3000)` for the advance warning: the lamps stop flashing.
- Prescaler 47,999 passed instead of 48,000 (−1 twice).

**Topics:** timer (overflow interrupt, setCount), port pin · **Source code:** Appendix D.8

:::

## 4.9 Speed measurement with capture/compare

::: steckbrief
- **Selection in Machinula** Timer → Speed measurement with capture/compare (timer)
- **Difficulty** ●●●○○
- **What you learn**
  - explaining and setting up input capture
  - calculating a period from two time stamps
  - determining the speed from it
- **What you should know first** Level crossing (timer)
:::

### What is it about?

How fast does a motor turn? A slot optocoupler sees the hole in a disc once per revolution. Your program measures the time in between.

### Setup

There is only **one input**. The slot optocoupler has an open collector with a pull-up.

PB4 is a special pin: it can be connected directly to the timer TIM3.

![Setup of the scenario “Speed measurement with capture/compare”](../bilder/en/4.9-1.webp){w=98}

::: legende
1. **The disc with the hole** on the motor shaft. It has exactly one hole.
2. **The slot optocoupler.**
3. **Pin PB4**, the input for the signal (TIM3, channel 1).
4. **The signal:** one short pulse per revolution.
5. **The counter CNT** of the timer.
6. **The calculation** of the simulator for comparison.
:::

### Inputs and outputs

Table: Inputs (Speed measurement with capture/compare)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PB4** | D5 | slot optocoupler at the perforated disc (the pin can use TIM3_CH1 as an input) | HIGH while the hole is in the light beam, otherwise LOW |

This scenario has **no outputs** – the results appear on the console.

### How it works

- The timer counts up all the time like a stopwatch. On every rising edge, the hardware captures the counter value in the register **CCR1**. This is called **input capture**.
- The difference between two values is the time for one revolution.
- Advantage: the hardware measures exactly to the clock cycle, no matter what the program is doing.

Table: The behavior in detail (Speed measurement with capture/compare)

| Part | Exact behavior |
|---|---|
| **Motor** | A motor turns a disc with exactly one hole (20° wide). The slider sets the speed (0 … 3000 rpm). The hole passes through the optocoupler once per revolution. |
| **Light barrier** | Slot optocoupler Omron EE-SX672: emitter and receiver face each other in a fork, the disc runs between them. The output is an NPN transistor with an open collector; a pull-up resistor to 3.3 V turns it into a logic signal. “Dark-ON” mode: if the beam is interrupted, the transistor conducts → LOW. If the hole is in the beam, it is off → HIGH. So there is one short HIGH pulse per revolution; the rising edge comes when the hole enters the beam. |
| **Capture/compare** | Timer TIM3 counts up with its clock. On every rising edge at channel 1 it stores the current counter value in register CCR1 and triggers an interrupt. The difference Δ between two consecutive CCR1 values is the time for one revolution in counter steps. With prescaler 4800, TIM3 counts at 48 MHz / 4800 = 10 kHz, i.e. 0.1 ms per step: T = Δ · 0.1 ms, n = 60 s / T. |
| **Datasheet** | Omron “EE-SX47/67 Slot-type Photomicrosensor”: sections “Output circuit” and “Timing chart” (Light-/Dark-ON). Download from omron.com (search for “EE-SX672”). |

Table: Examples (1 counter step = 0.1 ms)

| Speed | Time per revolution T | Δ (counter steps) |
|---|---|---|
| **300 rpm** | 200 ms | 2000 |
| **600 rpm** | 100 ms | 1000 |
| **1500 rpm** | 40 ms | 400 |
| **3000 rpm** | 20 ms | 200 |

::: achtung Note

At very low speed the 16-bit counter can overflow between two edges (after 65536 steps = 6.55 s). CCR1 new is then smaller than CCR1 old.

:::

### How to operate the system

- Set the speed with the slider below the drawing (0 to 3000 rpm).

### Your task

The program prints the speed in rpm on the console every 500 ms.

**In stages:**

1. Print the last capture value (CCR1).
2. Calculate the difference Δ and the time T for one revolution in ms.
3. Print the speed n in rpm.
4. ★ What happens at very low speed? Handle the overflow of the 16-bit counter.

::: tipp Hints

- The timer runs at 10 kHz (prescaler 4800): 1 counter step = 0.1 ms.
- A minute has 60 s. How many times does T fit into it?
- You must not divide by zero: handle the case “no measurement yet”.
- For the ★ stage: what is the largest value that fits into a `uint16_t`?

:::

### What it looks like under Signals

![The signal at PB4 at 1500 rpm in the time window 100 ms: one pulse every 40 ms.](../bilder/en/4.9-2.webp){w=88}

::: pruefen Finished? Check your program

- At 1500 rpm Δ = 400, at 3000 rpm Δ = 200.
- The console shows the same speed as the slider.

:::

::: loesung Sample solution

**How the solution works**

Δ = CCR1 new − CCR1 old; n = 60 s / (Δ · 0.1 ms) = 600,000 / Δ. The ISR already calculates the difference. `loop()` then reads only **one** value and cannot be interrupted between two reads.

This also solves the ★ stage: with the data type `uint16_t`, the difference is correct even if the counter overflows once in between. Below 9.2 rpm, one revolution takes longer than 6.55 s – then the measurement is always ambiguous.

**Typical mistakes and notes**

- Division by 0 before the first measurement.
- ms and 0.1 ms mixed up (factor 10).
- Values without `volatile`.

**Topics:** timer capture/compare, data types (uint16_t) · **Source code:** Appendix D.9

:::

## 4.10 Bottle conveyor with counter

::: steckbrief
- **Selection in Machinula** Timer → Bottle conveyor with counter (interrupt + timer)
- **Difficulty** ●●●●○
- **What you learn**
  - combining external interrupts, timers and capture in one program
  - reading a DIP switch as a binary number
  - dividing tasks between ISR and main program
- **What you should know first** Visitor counter, Level crossing, Speed measurement
:::

### What is it about?

In a bottling plant, a conveyor belt carries bottles to a crate. When the set quantity is reached, the belt stops and a warning light blinks.

### Setup

The push button and the light barrier switch to **GND** (LOW = active) and need a **pull-up**.

The DIP switches switch to **3.3 V** (HIGH = on) and need a **pull-down**.

The rotary encoder gives 20 pulses per revolution of the roller.

![Setup of the scenario “Bottle conveyor with counter”](../bilder/en/4.10-1.webp){w=98}

::: legende
1. **Button START** (PA10).
2. **DIP switch TARGET QUANTITY** (PD0 to PD3).
3. **Warning light** (PA15).
4. **7-segment display** for the number (PB0 to PB6).
5. **Light barrier** (PA4) shortly before the end of the belt.
6. **Drive roller** with motor (PA9) and rotary encoder (PA6).
7. **The crate.** The simulator counts how many bottles are really in it.
:::

### Inputs and outputs

Table: Inputs (Bottle conveyor with counter)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA10** | D2 | START button to GND (bounces, can be turned off) | pressed = LOW; released open – needs a pull-up |
| **PA4** | A2 | LIGHT BARRIER before the end of the belt (open collector, bounce-free) | bottle in the beam = LOW; otherwise open – needs a pull-up |
| **PA6** | D12 | ROTARY ENCODER on the drive roller, 20 pulses per revolution (the pin can use TIM3_CH1 as an input) | square wave: HIGH for one third of each division |
| **PD0** | CN7 (morpho) | DIP switch TARGET QUANTITY, weight 1 | on = HIGH (to 3.3 V); off open – needs a pull-down |
| **PD1** | CN7 (morpho) | DIP switch TARGET QUANTITY, weight 2 | on = HIGH (to 3.3 V); off open – needs a pull-down |
| **PD2** | CN7 (morpho) | DIP switch TARGET QUANTITY, weight 4 | on = HIGH (to 3.3 V); off open – needs a pull-down |
| **PD3** | CN7 (morpho) | DIP switch TARGET QUANTITY, weight 8 | on = HIGH (to 3.3 V); off open – needs a pull-down |

Table: Outputs (Bottle conveyor with counter)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA9** | D8 | conveyor MOTOR | HIGH = belt running |
| **PA15** | D7 | WARNING LIGHT | HIGH = on |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-segment DISPLAY, segments a … g (common cathode) | HIGH = segment lit |

### How it works

- The belt runs as long as PA9 is HIGH. After switching off, it coasts for about 9 cm.
- Every bottle interrupts the light beam: the **falling edge** at PA4 means “one more bottle”.
- If you stop the belt exactly at the last bottle, this bottle still falls into the crate while the belt coasts, and the next one stops before it.

Table: The behavior in detail (Bottle conveyor with counter)

| Part | Exact behavior |
|---|---|
| **Belt** | While PA9 is HIGH, the drive roller (Ø 50 mm) turns at the selected speed (120 / 240 / 360 rpm, preset 240 rpm). The belt then runs at 0.63 m/s (at 240 rpm). After switching on it takes 0.3 s to reach full speed. When PA9 goes LOW, the belt coasts and stops after 9 cm of travel. |
| **Bottles** | The feeder puts a bottle (Ø 60 mm) on the belt every 0.2 m of belt travel. At the end of the belt (1.5 m, center of the drive roller) it falls into the crate. “Change crate” puts down an empty crate. |
| **Light barrier** | It is mounted just before the end of the belt, 1.45 m from the start of the belt. While a bottle is in the beam (about 95 ms at 240 rpm), the output transistor switches to GND → LOW. Otherwise the output is open. If the belt is stopped as soon as a bottle reaches the beam, that bottle still falls into the crate while the belt coasts; the next one does not reach the light barrier. |
| **Rotary encoder** | A slotted disc on the roller with 20 divisions: 20 pulses per revolution. At 240 rpm this gives 80 Hz, the period is 12.5 ms. The pulses are slower while the belt speeds up and coasts. |
| **START button** | A contact to GND. If “START bounces” is on, it opens and closes a few times within 5 ms on press and on release. A press lasts at least 100 ms. |
| **DIP switch** | Four switches to 3.3 V, read as a binary number (PD0 = 1, PD1 = 2, PD2 = 4, PD3 = 8). Click a switch to toggle it. On the STM32C031C6 in the LQFP48 package, port D has only these four pins. |

Table: Roller speed, belt speed and rotary encoder

| Roller | Belt | Pulses | Period T |
|---|---|---|---|
| **120 rpm** | 0.31 m/s | 40 Hz | 25.00 ms |
| **240 rpm** | 0.63 m/s | 80 Hz | 12.50 ms |
| **360 rpm** | 0.94 m/s | 120 Hz | 8.33 ms |

::: achtung Note

The simulator reads open inputs without a pull resistor as 0; on real hardware the level is undefined in that case.

:::

### How to operate the system

- Press START with the mouse. “START bounces” can be turned off.
- Click the DIP switches. The initial setting is 0101₂ = 5.
- Choose the roller speed (120 / 240 / 360 rpm).
- “Change crate” puts down an empty crate.

### Your task

START sets the counter to 0, reads the target quantity and switches on the belt. Every bottle is counted and displayed. When the target quantity is reached, the belt stops and the warning light blinks at 2 Hz until the next START. In addition, TIM3 measures the period of the rotary encoder.

**In stages:**

1. Set up the pins: switch on the belt with START.
2. Display a digit and read the DIP switches through port D.
3. External interrupts for START and the light barrier; count bottles and stop at the target quantity.
4. Debounce START.
5. Make the warning light blink with timer TIM14 (2 Hz).
6. Measure the rotary encoder with TIM3 and calculate the speed.

::: tipp Hints

- Interrupt functions only remember something (e.g. `startAnforderung = true`). `loop()` does the rest.
- Stopping must happen immediately. As an exception, the ISR may do this.
- Blinking at 2 Hz means: on twice **and** off twice per second. How often must the light be toggled?
- Port D only has PD0 to PD3. The register `GPIOD->IDR` directly gives the number that is set.
- For debouncing you need a stopwatch again, as in the visitor counter. Use TIM16 for this.

:::

### What it looks like under Signals

![One run with target quantity 5: PA9 (motor) goes off, PA15 (warning light) starts blinking.](../bilder/en/4.10-2.webp){w=98}

::: pruefen Finished? Check your program

- There are exactly as many bottles in the crate as set.
- The warning light blinks and goes off at the next START.
- At 240 rpm the period is 12.5 ms.
- It also works with target quantities 1 and 9.

:::

::: loesung Sample solution

**How the solution works**

The ISR of the light barrier counts and stops the motor immediately. START only sets `startAnforderung`; `loop()` does the resetting, reading and switching on.

Blinking at 2 Hz means toggling every 250 ms: prescaler 48,000 (1 ms), overflow 250. Capture: prescaler 48 → 1 µs per step. At 240 rpm the result is `periodeUs` = 12,500 and n = 60 s / (20 · T).

As in the visitor counter, START is debounced with a timer as a stopwatch (TIM16, `CHANGE`, 30 ms of rest). Even a long press starts the belt only once.

**Typical mistakes and notes**

- Only falling edges with a lockout time: the bouncing on release triggers a new start, and there are too many bottles in the crate.
- Pull-up and pull-down mixed up (button to GND, DIP to 3.3 V).
- A target quantity above 9 cannot be displayed. The display then stays at 9.

**Topics:** external interrupt, timer (overflow, capture, getCount/setCount), port input and output · **Source code:** Appendix D.10

:::

## 4.11 Awning with wind sensor

::: steckbrief
- **Selection in Machinula** Timer → Awning with wind sensor (interrupt + capture)
- **Difficulty** ●●●●○
- **What you learn**
  - programming a sequence with states
  - measuring a wind speed with capture
  - adding safety functions that take priority
- **What you should know first** Visitor counter, Level crossing, Speed measurement
:::

### What is it about?

A café extends and retracts the awning of its terrace electrically. If the wind gets too strong, the awning must retract by itself, otherwise it breaks.

### Setup

The BUTTON switches to GND and needs a **pull-up**. It bounces.

The DIP switches also switch to **GND**: a switch set to ON gives **0**. This is different from the conveyor!

The motor has two inputs: EXTEND (PA9) and RETRACT (PA1).

![Setup of the scenario “Awning with wind sensor”](../bilder/en/4.11-1.webp){w=98}

::: legende
1. **BUTTON** on the control panel (PA10).
2. **DIP switch LIMIT LEVEL** (PD0 to PD3).
3. **7-segment display** for the wind level (PB0 to PB6).
4. **Warning light** (PA15).
5. **Cassette** with tubular motor (PA9, PA1) and limit switch (PA4).
6. **The awning.**
7. **The anemometer** (wind speed sensor, PC7).
8. **The signal** of the anemometer in the last second.
:::

### Inputs and outputs

Table: Inputs (Awning with wind sensor)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA10** | D2 | BUTTON to GND (bounces, can be turned off) | pressed = LOW; released open – needs a pull-up |
| **PA4** | A2 | LIMIT SWITCH at the cassette (push-pull output, bounce-free) | awning fully retracted = HIGH, otherwise LOW |
| **PC7** | D9 | ANEMOMETER (wind speed sensor), 1 pulse per revolution (the pin can use TIM3_CH2 as an input) | square wave, HIGH for half a revolution |
| **PD0** | CN7 (morpho) | DIP switch LIMIT LEVEL, weight 1 | ON = LOW (to GND); off open – needs a pull-up |
| **PD1** | CN7 (morpho) | DIP switch LIMIT LEVEL, weight 2 | ON = LOW (to GND); off open – needs a pull-up |
| **PD2** | CN7 (morpho) | DIP switch LIMIT LEVEL, weight 4 | ON = LOW (to GND); off open – needs a pull-up |
| **PD3** | CN7 (morpho) | DIP switch LIMIT LEVEL, weight 8 | ON = LOW (to GND); off open – needs a pull-up |

Table: Outputs (Awning with wind sensor)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA9** | D8 | tubular motor EXTEND | HIGH = extends |
| **PA1** | A1 | tubular motor RETRACT | HIGH = retracts |
| **PA15** | D7 | WARNING LIGHT | HIGH = on |
| **PB0 … PB6** | D10, A3, –, D3, D5, D6, D1 | 7-segment DISPLAY, segments a … g (common cathode) | HIGH = segment lit |

### How it works

- The awning takes 6 s for the whole distance. When fully extended, the motor switches off by itself.
- When retracting, the limit switch at PA4 reports **HIGH** as soon as the awning is fully in. Your program must then switch off the motor.
- **PA9 and PA1 must never be HIGH at the same time** – otherwise the motor is blocked.
- The anemometer gives one pulse per revolution: 1 Hz corresponds to 2.4 km/h. Wind level = km/h divided by 10, at most 9.

Table: The behavior in detail (Awning with wind sensor)

| Part | Exact behavior |
|---|---|
| **Awning** | A tubular motor in the cassette fully extends or fully retracts the awning in 6 s. When fully extended, the motor switches itself off (built-in limit switch, not connected to the controller). The motor inputs EXTEND and RETRACT must never be HIGH at the same time – otherwise both windings are energized and the motor is blocked. |
| **Limit switch** | It is mounted at the cassette and reports HIGH while the awning is fully retracted. As soon as the awning extends, it goes LOW. |
| **Anemometer** | A cup rotor turns in the wind. There is one pulse per revolution; the pulse frequency is f = v / 2.4 km/h (1 Hz ≙ 2.4 km/h). Without wind there are no pulses. |
| **Wind** | Can be set manually (0 … 100 km/h, starts at 10 km/h) or as “Thunderstorm”: within 60 s the wind rises from 10 km/h to over 70 km/h and dies down again; then the cycle starts over. |
| **BUTTON** | A contact to GND. If “BUTTON bounces” is on, it opens and closes a few times within 5 ms on press and on release. A press lasts at least 100 ms. |
| **DIP switch** | Four switches to GND: a switch set to ON connects the pin to GND and gives 0. On the STM32C031C6 in the LQFP48 package, port D has only PD0 … PD3. Click a switch to toggle it. |

Table: Wind and anemometer

| Wind | Pulses | Period T |
|---|---|---|
| **10 km/h** | 4.2 Hz | 240.0 ms |
| **30 km/h** | 12.5 Hz | 80.0 ms |
| **60 km/h** | 25.0 Hz | 40.0 ms |
| **90 km/h** | 37.5 Hz | 26.7 ms |

::: achtung Note

The simulator reads open inputs without a pull resistor as 0; on real hardware the level is undefined in that case.

:::

### How to operate the system

- Press the BUTTON with the mouse. “BUTTON bounces” can be turned off.
- Set the wind with the slider (0 to 100 km/h) or choose “Thunderstorm”. The wind then rises by itself to over 70 km/h.
- Click the DIP switches. The initial setting is limit level 5.

### Your task

Every press of the BUTTON moves on: extend → stop → retract → stop. The limit switch stops the motor. The display shows the wind level. When it reaches the limit level, the awning retracts, the warning light blinks at 5 Hz, the display shows “E” and the BUTTON is locked.

**In stages:**

1. Set up the pins; function `fahreMotor()` (“drive motor”) for STOPP, AUSFAHREN (extend) and EINFAHREN (retract).
2. Display the wind level and read the limit level.
3. External interrupts for BUTTON and limit switch.
4. Debounce the BUTTON.
5. Make the warning light blink with a timer (5 Hz).
6. Measure the wind speed with TIM3 and calculate the wind level.

::: tipp Hints

- In `fahreMotor()`, always switch off **both** outputs first.
- The DIP switches are “the wrong way round”: how do you get from 1010₂ back to 0101₂?
- Think about which states there are and draw them with arrows.
- When debouncing, also consider the **release** of the button.

:::

### What it looks like under Signals

![At 4 s the BUTTON is pressed (PA9 extends). At 14 s a storm comes: PA9 off, PA1 retracts, PA15 blinks.](../bilder/en/4.11-2.webp){w=98}

::: pruefen Finished? Check your program

- Button: extend, stop, retract, stop.
- When fully retracted, the motor stays off.
- At 60 km/h the awning retracts by itself and the warning light blinks.
- During the storm, the button has no effect. When the wind drops, the awning can be extended again.

:::

::: loesung Sample solution

**How the solution works**

`fahreMotor()` always switches off both outputs first and then switches on one at most. The ISR of the limit switch stops the motor, stops the blink timer and switches off the warning light. The BUTTON only sets `tasterAnforderung`; `loop()` moves on to the next state.

The DIP switches are connected to GND (`INPUT_PULLUP`, ON = 0): limit level = `(~GPIOD->IDR) & 0x0F`. In storm mode, the display gets “E” (0x79), otherwise the digit; only PB0…PB6 are changed.

Blinking at 5 Hz means toggling every 100 ms: prescaler 48,000 (1 ms), overflow 100. Capture: prescaler 768 → 16 µs per step. v = 2.4 km/h / (ticks · 16 µs) = 150,000 / ticks km/h, wind level = 15,000 / ticks (at most 9).

Debouncing: the interrupt reports every edge (`CHANGE`), and every edge restarts the 30 ms. A press only counts if the pin is LOW and there were 30 ms of rest before. This way, the bouncing on release does not stop the motor again.

**Typical mistakes and notes**

Only falling edges with a lockout time: if the BUTTON was pressed for longer, the bouncing on release arrives as a new press – the motor stops again immediately.

DIP switches not inverted: limit level 5 is read as 10, and storm mode never comes.

EXTEND and RETRACT HIGH at the same time: the motor is blocked.

**Topics:** external interrupt, timer (overflow, capture), port input and output · **Source code:** Appendix D.11

:::

## 4.12 Servo motor

::: steckbrief
- **Selection in Machinula** PWM → Servo motor (PWM)
- **Difficulty** ●●○○○
- **What you learn**
  - explaining pulse width modulation (PWM)
  - calculating duty cycle and pulse width
  - controlling a servo with `analogWrite`
- **What you should know first** Blinkly; calculating percentages
:::

### What is it about?

A servo is a small motor that sets an arm to an exact angle – in model making, in robots and in ventilation flaps.

### Setup

A servo has three wires: +5 V (red), GND (brown) and the signal (orange). Only the **signal** comes from the microcontroller.

![Setup of the scenario “Servo motor”](../bilder/en/4.12-1.webp){w=98}

::: legende
1. **The servo from outside** with arm and angle scale.
2. **Control signal at PC7.**
3. **Motor and gearbox** inside.
4. **The potentiometer** measures the real angle (actual value).
5. **The control electronics** compare target and actual value.
6. **The signal** and its pulse width.
7. **Table:** pulse width, duty cycle, angle and matching `analogWrite` value.
:::

### Inputs and outputs

This scenario has **no inputs**.

Table: Outputs (Servo motor)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PC7** | D9 | control signal of the servo motor (the pin can output TIM3_CH2) | pulses, 0.5 ms = 0°, 2.5 ms = 180° |

### How it works

- The servo expects a pulse every **20 ms** (50 Hz).
- The **length** of the pulse determines the angle: 0.5 ms = 0°, 1.5 ms = 90°, 2.5 ms = 180°.
- The servo contains a **control loop**: the electronics compare the target and actual angle and turn until both are equal.
- When there are no more pulses, the arm stays where it is.

Table: The behavior in detail (Servo motor)

| Part | Exact behavior |
|---|---|
| **Control signal** | A typical hobby servo expects one pulse every 20 ms (50 Hz). The pulse width sets the target angle: 0.5 ms = 0°, 1.5 ms = 90°, 2.5 ms = 180°, linear in between. It limits shorter or longer pulses to 0° or 180°; it does not recognize pulses below 0.3 ms or above 2.7 ms. A new target angle takes effect at the end of the pulse. |
| **Closed-loop control** | Inside the servo, a potentiometer on the output shaft measures the actual angle. The electronics compare target and actual and turn the motor in the right direction: at full speed for a large error (60° in 0.1 s), slower and slower close to the target. If the error is less than 0.4°, the motor stops. |
| **Without pulses** | If there is no recognized pulse for 60 ms, the control switches off: the motor stops and the lever stays where it is. After power-on the lever is at 0°. |
| **Gearbox** | The fast motor drives the output through a gear train: the motor turns a lot, the lever only a little (drawing simplified 1 : 12). |

Table: Pulse width and angle (period 20 ms)

| Pulse width | Duty cycle | Angle |
|---|---|---|
| **0.5 ms** | 2.5 % | 0° |
| **1.0 ms** | 5.0 % | 45° |
| **1.5 ms** | 7.5 % | 90° |
| **2.0 ms** | 10.0 % | 135° |
| **2.5 ms** | 12.5 % | 180° |

### Your task

The servo sweeps slowly from 0° to 180° and back, 1° every 20 ms.

**In stages:**

1. Three fixed angles 0° → 90° → 180°, one per second. The values are in the table in the simulator.
2. Calculate the value yourself: angle → pulse width → duty cycle → `analogWrite` value.
3. Slow sweep.
4. ★ Set the frequency to 1000 Hz. Why does the servo no longer react?

::: tipp Hints

- Duty cycle = pulse width divided by period. Example: 1.5 ms / 20 ms = 7.5 %.
- With 16-bit resolution, 100 % corresponds to the value 65,535.
- Do not forget `analogWriteFrequency(50)`. The default is 1000 Hz.

:::

### What it looks like under Signals

![The servo signal in the time window 50 ms: one short pulse every 20 ms.](../bilder/en/4.12-2.webp){w=98}

::: pruefen Finished? Check your program

- The arm moves evenly over the whole range.
- Under Signals (time window 50 ms), the pulses are 20 ms apart.

:::

::: loesung Sample solution

**How the solution works**

0° → 0.5 ms / 20 ms = 2.5 % → 65,535 · 0.025 = 1638; 180° → 2.5 ms / 20 ms = 12.5 % → 8192. In between, `map(winkel, 0, 180, 1638, 8192)` converts. During the sweep, the servo follows with a small control error. You can see this well in the inside view.

**Typical mistakes and notes**

- If you calculate it yourself: the integer division `winkel / 180` almost always gives 0. You must write `180.0`.
- Frequency not set to 50 Hz.
- Resolution and maximum value do not match (255 instead of 65,535).

**Topics:** PWM, map function, FOR loop · **Source code:** Appendix D.12

:::

## 4.13 Barrier with servo

::: steckbrief
- **Selection in Machinula** PWM → Barrier with servo (PWM)
- **Difficulty** ●○○○○
- **What you learn**
  - calculating PWM values for two positions
  - using a servo in an application
- **What you should know first** Servo motor
:::

### What is it about?

A servo moves the barrier of a parking garage. The barrier has only two important positions: up and down.

### Setup

The barrier arm sits directly on the servo. There is only **one output**.

![Setup of the scenario “Barrier with servo”](../bilder/en/4.13-1.webp){w=98}

::: legende
1. **The servo.**
2. **The barrier arm.**
3. **Control signal at PC7.**
4. **The end positions:** 0° = up, 90° = down.
:::

### Inputs and outputs

This scenario has **no inputs**.

Table: Outputs (Barrier with servo)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PC7** | D9 | control signal of the barrier servo (the pin can output TIM3_CH2) | pulses, 1.0 ms = up, 2.0 ms = down |

### How it works

- A pulse of **1.0 ms** moves the barrier up, **2.0 ms** moves it down. 1.5 ms would be the middle (45°).
- It needs 1 s for the whole distance. Without pulses it stays where it is.

Table: The behavior in detail (Barrier with servo)

| Part | Exact behavior |
|---|---|
| **Servo** | A typical hobby servo expects one pulse every 20 ms (50 Hz). The pulse width sets the angle: 1.0 ms = up (0°), 2.0 ms = down (90°), linear in between (1.5 ms = 45°). It limits shorter or longer pulses to 0° or 90°; it does not recognize pulses below 0.5 ms or above 2.5 ms. |
| **Barrier** | A new angle takes effect at the end of the pulse. The barrier moves there evenly at 90° in 1.0 s. If the pulses stop, it stays where it is. |

Table: Pulse width and angle (period 20 ms)

| Pulse width | Duty cycle | Angle | Position |
|---|---|---|---|
| **1.0 ms** | 5.0 % | 0° | up |
| **1.5 ms** | 7.5 % | 45° | halfway |
| **2.0 ms** | 10.0 % | 90° | down |

### Your task

The barrier is always up for 3 s and down for 3 s, alternating.

**In stages:**

1. Calculate the two `analogWrite` values (50 Hz, 16 bits).
2. Move the barrier every 3 seconds.
3. Print “Barrier up” and “Barrier down” on the console.
4. ★ Move the barrier gently in small steps.

::: tipp Hints

- First calculate the duty cycle: how many percent of 20 ms are 1.0 ms?
- Watch out: this servo works with 1 to 2 ms, the one in “Servo motor” with 0.5 to 2.5 ms.

:::

### What it looks like under Signals

![The control signal in the time window 50 ms.](../bilder/en/4.13-2.webp){w=98}

::: pruefen Finished? Check your program

- The barrier reaches both end positions exactly.
- The measured pulse width is shown at the top of the drawing. Is it correct?

:::

::: loesung Sample solution

**How the solution works**

1.0 ms / 20 ms = 5 % → 65,535 · 0.05 = 3277. 2.0 ms / 20 ms = 10 % → 6554. During `delay(3000)` the PWM keeps running because the timer generates it.

**Typical mistakes and notes**

- Values taken from the scenario “Servo motor” (different pulse range).

**Topics:** PWM · **Source code:** Appendix D.13

:::

## 4.14 Bottle conveyor

::: steckbrief
- **Selection in Machinula** PWM → Bottle conveyor (PWM)
- **Difficulty** ●●○○○
- **What you learn**
  - controlling the speed of a motor with PWM
  - evaluating several push buttons
  - reacting to edges instead of levels
- **What you should know first** Servo motor or Barrier with servo, push buttons
:::

### What is it about?

A conveyor belt transports bottles. If it starts too abruptly, they tip over. With PWM you can finely adjust the speed.

### Setup

Four push buttons to GND (pressed = LOW, pull-up needed). They do **not** bounce in this scenario.

Two outputs: the motor and a lamp.

![Setup of the scenario “Bottle conveyor”](../bilder/en/4.14-1.webp){w=98}

::: legende
1. **Control panel** with start, stop, slower and faster.
2. **The belt** with the bottles.
3. **The motor** at PB4 (PWM).
4. **Lamp “Belt running”** (PA6).
5. **Displays** for belt speed and acceleration. The red line is the tipping limit.
6. **The PWM signal** with duty cycle.
7. **Counters:** transported and tipped bottles.
:::

### Inputs and outputs

Table: Inputs (Bottle conveyor)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA7** | D11 | push button “Start” (switches to GND) | pressed = LOW, otherwise open |
| **PA0** | A0 | push button “Stop” (switches to GND) | pressed = LOW, otherwise open |
| **PA1** | A1 | push button “faster” (switches to GND) | pressed = LOW, otherwise open |
| **PA4** | A2 | push button “slower” (switches to GND) | pressed = LOW, otherwise open |

Table: Outputs (Bottle conveyor)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PB4** | D5 | conveyor motor (the pin can output TIM3_CH1) | HIGH = motor gets voltage |
| **PA6** | D12 | lamp “Belt running” | HIGH = on |

### How it works

- The motor gets either full voltage or none. If you switch back and forth very quickly, this acts like an **average** voltage. The share of the on time is called the **duty cycle**.
- 100 % gives 0.5 m/s, 50 % half of that.
- The belt reacts slowly. If it accelerates or brakes too hard, **all bottles tip over**. A jump from standstill to 30 % works well, more than about 35 % does not.

Table: The behavior in detail (Bottle conveyor)

| Part | Exact behavior |
|---|---|
| **Push button** | All four push buttons switch to GND and do not bounce. When released, the input is open (nothing connected) – a pull-up is needed, e.g. `pinMode(x, INPUT_PULLUP)`. |
| **Motor** | The motor responds only to the level at PB4. Its current follows the level with a delay (time constant 10 ms): it averages fast pulses (from about 100 Hz) into a steady driving force that corresponds to the duty cycle. Slow pulses are felt as jerks. |
| **Belt** | The belt speed follows the driving force slowly (time constant 0.5 s): about 63 % of the final value after 0.5 s, about 95 % after 1.5 s. Top speed 0.5 m/s at 100 % duty cycle, so 0.25 m/s at 50 %. Without drive the belt coasts to a stop just as slowly. |
| **Bottles** | A feeder puts a bottle at the start every 0.25 m of belt travel; the belt is 2.0 m long. Every bottle is counted at the end. If the belt accelerates or brakes too hard, all standing bottles tip over. The limit is 35 % of the greatest possible acceleration: a jump from standstill to more than about 35 % duty cycle tips the bottles over, a jump to 30 % does not. The same applies to braking. |
| **Lamp** | The lamp shows PA6 without delay. |

Table: Belt speed after a jump of the duty cycle from standstill (approximately)

| Duty cycle | after 0.5 s | after 1.5 s | Final value | Bottles |
|---|---|---|---|---|
| **25 %** | 0.08 m/s | 0.12 m/s | 0.13 m/s | stay upright |
| **30 %** | 0.09 m/s | 0.14 m/s | 0.15 m/s | stay upright |
| **50 %** | 0.16 m/s | 0.24 m/s | 0.25 m/s | tip over |
| **100 %** | 0.32 m/s | 0.47 m/s | 0.50 m/s | tip over |

### How to operate the system

- Press the buttons with the mouse (or click them and use the space bar).
- “Reset counters” sets the bottle counters to 0.

### Your task

Start switches the motor to 30 %, Stop switches it off. “faster” and “slower” change the duty cycle in steps of 10 %. The lamp shows whether the belt is running.

**In stages:**

1. Start → motor fully on, Stop → off (`digitalWrite`). What happens to the bottles?
2. With PWM: Start → 30 %, Stop → 0 %.
3. In addition “faster” and “slower”.
4. ★ Soft start and soft stop: the duty cycle approaches the target value by 1 % every 20 ms.

::: tipp Hints

- `analogWrite(pin, wert)` expects 0 to 255. How do you convert percent?
- A press should only work **once**. So react to the change from HIGH to LOW.
- If `analogWrite()` runs in every pass of `loop()`, a `delay(10)` keeps Machinula in real time.

:::

### What it looks like under Signals

![The PWM at PB4 with a 30 % duty cycle in the time window 5 ms (1 kHz).](../bilder/en/4.14-2.webp){w=98}

::: pruefen Finished? Check your program

- The bottles stay upright when starting with 30 %.
- One press changes the duty cycle by exactly 10 %.
- The duty cycle stays between 0 and 100 %.

:::

::: loesung Sample solution

**How the solution works**

The previous level is remembered for each button. Only the change from HIGH to LOW counts. Conversion: `map(soll, 0, 100, 0, 255)`. Stop needs no edge, because “set to 0” may happen any number of times.

Stage 4 (soft start): a second variable `ist` (actual) approaches `soll` (target) by 1 in every pass with `delay(20)`. The output is `ist`.

**Typical mistakes and notes**

- Level checked instead of edge: one press immediately increases to 100 %.
- The calculation `prozent / 100 * 255` gives 0 because of integer division.
- Stop at high speed makes the bottles tip over even with a correct program. Only the soft stop helps.

**Topics:** PWM, port pin, map function · **Source code:** Appendix D.14

:::

## 4.15 Water tank with level sensor

::: steckbrief
- **Selection in Machinula** ADC → Water tank with level sensor (ADC)
- **Difficulty** ●●○○○
- **What you learn**
  - reading an analog voltage (`analogRead`)
  - converting raw values to volts and percent
  - programming a two-point control with hysteresis
- **What you should know first** Traffic light with induction loop; proportions
:::

### What is it about?

A water tank should never run empty and never overflow. A sensor measures the level, a pump refills the tank.

### Setup

The sensor gives a **voltage** between 0 V (empty) and 3.3 V (full). This is an **analog** signal: it can take any value in between.

The pump is a normal digital output.

![Setup of the scenario “Water tank with level sensor”](../bilder/en/4.15-1.webp){w=98}

::: legende
1. **The pump** in the inflow (PA6).
2. **The tank** with a scale.
3. **The level sensor** at PA0 (A0). The voltage is shown below it.
4. **The drain** with an adjustable valve.
5. **The ADC magnifier:** here you see how the voltage becomes a number.
:::

### Inputs and outputs

Table: Inputs (Water tank with level sensor)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA0** | A0 | level sensor (analog, ADC_IN0) | 0 V = empty … 3.3 V = full, linear |

Table: Outputs (Water tank with level sensor)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA6** | D12 | pump (inflow) | HIGH = pump on |

### How it works

- The **A/D converter** divides the range 0 to 3.3 V into steps. With 12 bits there are 4096 (values 0 to 4095).
- Half full means 1.65 V and gives about 2048.
- The pump refills 5 % per second, the drain takes away up to 3 % per second.
- At the beginning, the tank is 20 % full. If the pump runs too long, the tank overflows.

Table: The behavior in detail (Water tank with level sensor)

| Part | Exact behavior |
|---|---|
| **Sensor** | The voltage rises linearly with the level: U_e = level · 3.3 V (0 % → 0 V, 50 % → 1.65 V, 100 % → 3.3 V). No noise. |
| **Pump** | When PA6 is HIGH, the pump adds 5 % per second (empty → full in 20.0 s); when LOW, it is off. It starts and stops immediately. |
| **Drain** | The slider below the drawing sets the drain: 0 % open = closed, 100 % open = 3 % per second (regardless of the level). Water drains only while there is water in the tank. |
| **Tank** | After reset the tank is 20 % full. More than 100 % is not possible: if the pump keeps running when the tank is full, it overflows (shown as “Overflow”). At 0 % it is empty. |
| **A/D converter** | PA0 (A0) is connected to the A/D converter (ADC_IN0). U_VCC = 3.3 V (NUCLEO: VREF+ = VDDA = 3.3 V). The converter takes the voltage U_e at the end of the sampling time and gives the raw value x = U_e / U_VCC · (2^n − 1), rounded; n = resolution in bits (`analogReadResolution` 8, 10 or 12; 10 bits if not specified). The ADC magnifier shows the last conversion. |

Table: Level, sensor voltage and raw value (examples)

| Level | U_e | x at 10 bits | x at 12 bits |
|---|---|---|---|
| **0 %** | 0.000 V | 0 | 0 |
| **25 %** | 0.825 V | 256 | 1024 |
| **40 %** | 1.320 V | 409 | 1638 |
| **50 %** | 1.650 V | 512 | 2048 |
| **60 %** | 1.980 V | 614 | 2457 |
| **100 %** | 3.300 V | 1023 | 4095 |

### How to operate the system

- Set the drain with the slider below the drawing (0 to 100 %).

### Your task

The pump keeps the level between 40 % and 60 %. Raw value, voltage and level appear on the console every 500 ms.

**In stages:**

1. Read the raw value and print it every 500 ms.
2. Also print the voltage in volts and the level in percent.
3. Pump on below 50 %, off from 50 %. Watch PA6 under Signals: what bothers you?
4. ★ With hysteresis: on below 40 %, off above 60 %.

::: tipp Hints

- `analogReadResolution(12)` belongs in `setup()`.
- Convert with `map(x, 0, 4095, 0, 100)`.
- Hysteresis means: between the two thresholds everything stays as it is. So you need **two** `if` and no `else`.
- Measure only every 20 ms (`delay(20)`), that is quite enough.

:::

### What it looks like under Signals

![The pump (PA6) in the time window 60 s: thanks to hysteresis, it switches only a few times.](../bilder/en/4.15-2.webp){w=88}

::: pruefen Finished? Check your program

- The level swings between about 40 % and 60 %.
- The pump switches only rarely.
- The value on the console matches the ADC magnifier.

:::

::: loesung Sample solution

**How the solution works**

Two separate `if` statements without `else`: on below 40 %, off above 60 %. In between, the pump stays as it is. U_e = x · 3.3 V / 4095; level with `map()`. The passes are counted for the output (25 · 20 ms = 500 ms). This way the output does not block the control.

**Typical mistakes and notes**

- `if … else` instead of two thresholds: no hysteresis.
- Resolution not set: the default is 10 bits (0 … 1023).
- Integer calculation for the voltage.

**Topics:** analog-to-digital conversion, map function, port pin · **Source code:** Appendix D.15

:::

## 4.16 Twilight switch

::: steckbrief
- **Selection in Machinula** ADC → Twilight switch (ADC)
- **Difficulty** ●●○○○
- **What you learn**
  - defining and calculating a threshold
  - recognizing the influence of noise
  - preventing flicker with hysteresis
- **What you should know first** Water tank
:::

### What is it about?

Street lamps switch on by themselves when it gets dark. To do this, a light sensor measures the brightness.

### Setup

An LDR is a resistor that changes with the light. In a **voltage divider** this becomes a voltage: 0 V = dark, 3.3 V = bright.

![Setup of the scenario “Twilight switch”](../bilder/en/4.16-1.webp){w=98}

::: legende
1. **The light sensor** (LDR).
2. **PA0 (A0)**, the analog input.
3. **The street lamp.**
4. **PA6**, the output for the lamp.
5. **The ADC magnifier** shows the last conversion.
:::

### Inputs and outputs

Table: Inputs (Twilight switch)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA0** | A0 | light sensor (LDR in a voltage divider, analog, ADC_IN0) | 0 V = dark … 3.3 V = bright |

Table: Outputs (Twilight switch)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA6** | D12 | Street lamp | HIGH = on |

### How it works

- The voltage rises evenly with the brightness, but it is slightly **noisy**: up to ± 1 %, about ± 41 steps with 12 bits.
- If the measured value is exactly at the threshold, it constantly jumps above and below it. The lamp **flickers**.
- The light of the lamp does not fall on the sensor.

Table: The behavior in detail (Twilight switch)

| Part | Exact behavior |
|---|---|
| **Light sensor** | Simplified as linear: U_e = brightness · 3.3 V (0 % → 0 V, 100 % → 3.3 V). In addition there is slight noise of at most ± 1 % (± 33 mV), with a new value every millisecond. At 12 bits this is up to ± 41 steps. |
| **Brightness** | By hand with the slider below the drawing (0 … 100 %, 80 % after reset) or automatically in a day cycle: one day lasts 60 s of simulated time. 0 s midnight (0 %), 15 s morning (50 %), 30 s noon (100 %), 45 s evening (50 %); in between the brightness changes smoothly (cosine). |
| **Lamp** | The street lamp shows PA6 without delay. The light of the lamp does not reach the sensor. |
| **A/D converter** | PA0 (A0) is connected to the A/D converter (ADC_IN0). U_VCC = 3.3 V (NUCLEO: VREF+ = VDDA = 3.3 V). The converter takes the voltage U_e at the end of the sampling time and gives the raw value x = U_e / U_VCC · (2^n − 1), rounded; n = resolution in bits (`analogReadResolution` 8, 10 or 12; 10 bits if not specified). The ADC magnifier shows the last conversion. |

Table: Brightness, sensor voltage and raw value without noise (examples)

| Brightness | U_e | x at 10 bits | x at 12 bits |
|---|---|---|---|
| **0 %** | 0.000 V | 0 | 0 |
| **10 %** | 0.330 V | 102 | 410 |
| **25 %** | 0.825 V | 256 | 1024 |
| **30 %** | 0.990 V | 307 | 1229 |
| **50 %** | 1.650 V | 512 | 2048 |
| **100 %** | 3.300 V | 1023 | 4095 |

### How to operate the system

- Set the brightness with the slider or switch on “Automatic day cycle”. One day then takes 60 s.

### Your task

The street lamp switches on when the sensor voltage falls below 1.0 V. It should not flicker at dusk.

**In stages:**

1. Print the raw value on the console every 500 ms.
2. Lamp on if the voltage is below 1.0 V, otherwise off. Watch PA6 at dusk.
3. ★ Add a hysteresis so that nothing flickers any more.

::: tipp Hints

- Which raw value belongs to 1.0 V? Use proportions: 3.3 V corresponds to 4095.
- The distance between the two thresholds must be larger than the noise.
- Set a small time window under Signals and jump to the switching point with “Last edge”. Then you see the flicker.

:::

### What it looks like under Signals

![One day with the simple threshold (stage 2) in the time window 60 s: the thick lines at the switching points are the flicker.](../bilder/en/4.16-2.webp){w=98}

::: pruefen Finished? Check your program

- In the day cycle, the lamp switches on in the evening and off in the morning.
- Stage 3: there are exactly two changes at PA6 per day.

:::

::: loesung Sample solution

**How the solution works**

1.0 V / 3.3 V · 4095 ≈ 1241. The built-in sample solution corresponds to stage 2 and therefore flickers on purpose. Stage 3: on below 1100 (≈ 0.89 V), off above 1400 (≈ 1.13 V) – two `if` without `else`.

**Typical mistakes and notes**

- Thresholds too close together (less than 82 steps): it still flickers.
- “Less than” and “greater than” mixed up: the lamp is on during the day.

**Topics:** analog-to-digital conversion, port pin · **Source code:** Appendix D.16

:::

## 4.17 Cinema with dimmable light

::: steckbrief
- **Selection in Machinula** DAC → Cinema with dimmable light (DAC)
- **Difficulty** ●●○○○
- **What you learn**
  - outputting a voltage with analogWrite
  - calculating the output value for a voltage
  - changing a value in small steps
- **What you should know first** Traffic light with induction loop; proportions
:::

### What is it about?

Before the film, the house lights should go out slowly, and come back on slowly afterwards. The lights are connected to a dimmer, which is controlled by a voltage.

### Setup

The **dimmer** turns the voltage into brightness: 0 V = dark, 3.3 V = full brightness. The voltage comes from the **D/A converter** (DAC). Your program only gives it a number.

![Setup of the scenario “Cinema with dimmable light”](../bilder/en/4.17-1.webp){w=98}

::: legende
1. **The button “Start film”** at PA10 (D2).
2. **The button “Lights on”** at PB3 (D3).
3. **The hall with the screen.**
4. **The D/A converter** with output value, voltage and bit pattern.
5. **PA5 (D13)**, the analog output, followed by the RC circuit.
6. **The dimmer** with the brightness.
:::

### Inputs and outputs

Table: Inputs (Cinema with dimmable light)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA10** | D2 | button “Start film” (switched to GND) | pressed = LOW, otherwise open |
| **PB3** | D3 | button “Lights on” (switched to GND) | pressed = LOW, otherwise open |

Table: Outputs (Cinema with dimmable light)

| Pin | Arduino | Output | Voltage |
|---|---|---|---|
| **PA5** | D13 | D/A converter, controls the dimmer | 0 V = dark … 3.3 V = full brightness |

### How it works

- `analogWriteResolution(12)` sets 12 bits, i.e. output values from 0 to 4095. `analogWrite(P_DAC, x)` outputs the value x: U_a = x / 4095 · 3.3 V.
- The STM32C031 has no built-in D/A converter. `analogWrite` outputs fast pulses (PWM), and an **RC circuit** smooths them into a voltage. For your program, this makes no difference.
- The film starts by itself as soon as the hall has been dark for one second.

Table: The behavior in detail (Cinema with dimmable light)

| Part | Exact behavior |
|---|---|
| **Both buttons** | They switch to GND and do not bounce. When released, the input is open – a pull-up is needed, e.g. `pinMode(x, INPUT_PULLUP)`. |
| **Dimmer** | The brightness follows the voltage linearly: 0 V = dark, 1.65 V = 50 %, 3.3 V = 100 %. Real systems usually use 0 to 10 V. |
| **Film** | The film runs as soon as the hall has been dark for 1 s (below 5 %). |
| **RC circuit** | R = 10 kΩ, C = 10 µF, so τ = R · C = 100 ms. After a jump, U_a reaches the new value in about 0.5 s. The pulses at PA5 have 1 kHz. |

Table: Brightness, voltage, output value and bit pattern at 12 bits (examples)

| Brightness | U_a | Output value x | Bit pattern |
|---|---|---|---|
| **0 %** | 0.000 V | 0 | 000000000000 |
| **25 %** | 0.825 V | 1024 | 010000000000 |
| **50 %** | 1.650 V | 2048 | 100000000000 |
| **75 %** | 2.475 V | 3071 | 101111111111 |
| **100 %** | 3.300 V | 4095 | 111111111111 |

### How to operate the system

- Click or tap “Start film” or “Lights on”. A short click is enough.

### Your task

“Start film” dims the house lights smoothly to dark, “Lights on” dims them smoothly to full brightness.

**In stages:**

1. Output a fixed voltage: the hall should be at half brightness (50 %).
2. “Start film” switches the lights off, “Lights on” switches them on, both immediately.
3. ★ Dim smoothly: in small steps to the new value, from bright to dark in about 5.5 s.
4. ★ The other button should also work in the middle of dimming: the light then reverses immediately.

::: tipp Hints

- Which output value belongs to 1.65 V? Use proportions: 3.3 V corresponds to 4095.
- Keep the current output value in a variable. That is where dimming starts.
- Choose a step size that divides 4095 without remainder, e.g. 15. Then you hit 0 and 4095 exactly.

:::

### What it looks like under Signals

![Sample solution in the time window 20 s: U_a falls evenly after “Start film” and rises evenly after “Lights on”. The pulses at PA5 are so close together that they form a solid area.](../bilder/en/4.17-2.webp){w=98}

![The same in the middle of dimming in the time window 5 ms: PA5 shows the pulses, U_a their average.](../bilder/en/4.17-3.webp){w=98}

::: pruefen Finished? Check your program

- After the start, the hall is bright: output value 4095, voltage 3.30 V.
- After “Start film”, it gets dark evenly, and the film starts.
- After “Lights on”, it gets bright again evenly.

:::

::: loesung Sample solution

**How the solution works**

`x` is the current output value. `dimmen()` changes it by 15 every 20 ms until the target is reached: 4095 / 15 = 273 steps · 20 ms ≈ 5.5 s.

**Typical mistakes and notes**

- `analogWriteResolution(12)` forgotten: then 8 bits apply, and with values above 255 the light gets brighter and darker several times.
- `delay` forgotten while dimming: the light goes out immediately.
- While `dimmen()` is running, the program does not check the buttons. For stage 4, change `x` by only one step in each pass of `loop()`.

**Topics:** digital-to-analog conversion, port pin · **Source code:** Appendix D.17

:::

## 4.18 Access with RFID card

::: steckbrief
- **Selection in Machinula** UART → Access with RFID card (UART)
- **Difficulty** ●●●○○
- **What you learn**
  - explaining the serial interface UART
  - receiving data from a module (`Serial1`)
  - cutting the important characters out of a data frame
- **What you should know first** Code lock
:::

### What is it about?

Instead of a code, a card now opens the door. An RFID reader contacts the card by radio and sends its number to the microcontroller.

### Setup

The reader is connected to PB7 with **one** data line. It only sends, it does not receive anything.

In the program, the interface is called `Serial1`. `Serial` (without 1) is still the console.

![Setup of the scenario “Access with RFID card”](../bilder/en/4.18-1.webp){w=98}

::: legende
1. **The RFID reader** ID-12LA.
2. **Three cards:** Foreman Huber, Trainee Kaya and an unknown card.
3. **Outputs:** green LED (PB0), red LED (PA7) and door opener (PA6).
4. **PB7**, the receive pin (RX).
5. **Bus monitor:** all 16 characters of the frame.
6. **Magnifier:** the individual bits of a character.
:::

### Inputs and outputs

Table: Inputs (Access with RFID card)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PB7** | D0 | RX: data from the RFID reader (USART1, Serial1 in the program) | UART, 9600 baud, idle level HIGH |

Table: Outputs (Access with RFID card)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PB0** | D10 | green LED at the door | HIGH = lit |
| **PA7** | D11 | red LED at the door | HIGH = lit |
| **PA6** | D12 | door opener (magnet in the lock) | HIGH = door unlocked |

### How it works

- UART transmits each character separately: a **start bit** (LOW), eight **data bits** and a **stop bit** (HIGH).
- Sender and receiver must use the same speed, here **9600 baud**.
- When a card is held in front of the reader, a **frame** of 16 characters arrives: STX, 10 characters card number, 2 characters checksum, CR, LF, ETX.

Table: The behavior in detail (Access with RFID card)

| Part | Exact behavior |
|---|---|
| **RFID reader** | ID Innovations ID-12LA (125 kHz). When a card is held in front of it, the reader sends the card number once over its serial line (UART) to the controller: 9600 baud, 8 data bits, no parity, 1 stop bit. The reader only sends, it receives nothing. |
| **UART** | Each byte begins with a start bit (LOW), followed by 8 data bits (least significant bit first) and a stop bit (HIGH). When idle, the line is HIGH. One bit takes 1 / 9600 s ≈ 104 µs. The receiver in the controller (USART1) samples each bit in the middle. If the baud rate in the program is wrong (e.g. `Serial1.begin(4800)`), wrong characters arrive. |
| **Frame** | According to the datasheet (section “Data Formats”, ASCII): STX (02h), 10 characters card number, 2 characters checksum, CR (0Dh), LF (0Ah), ETX (03h) – 16 bytes in total. The card number and the checksum are text (digits 0–9 and letters A–F). |
| **Datasheet** | ID Innovations “ID-3LA, ID-12LA, ID-20LA”: sections “Data Formats” (frame and checksum) and “Pin Description”. Download e.g. from sparkfun.com (product “RFID Reader ID-12LA”). |

Table: Cards in the scenario

| Card | Card number | Checksum | Frame (hex) |
|---|---|---|---|
| **Foreman Huber** | 0A003F9C21 | 88 | 02h 30h 41h 30h 30h 33h 46h 39h 43h 32h 31h 38h 38h 0Dh 0Ah 03h |
| **Trainee Kaya** | 0A003F7B5E | 10 | 02h 30h 41h 30h 30h 33h 46h 37h 42h 35h 45h 31h 30h 0Dh 0Ah 03h |
| **unknown card** | 1F00A3C407 | 7F | 02h 31h 46h 30h 30h 41h 33h 43h 34h 30h 37h 37h 46h 0Dh 0Ah 03h |

### How to operate the system

- Clicking a card means: holding it in front of the reader.
- With “Pause after each message”, the simulation then stops. This way you can look at the bus monitor in peace.
- Click a character in the bus monitor to see its bits.

### Your task

Foreman Huber’s card opens the door: green LED and door opener for 3 s. All other cards switch on the red LED for 1 s.

**In stages:**

1. Print every received character on the console.
2. Collect the characters of a card and print only the card number.
3. Compare the number and control the door and the LEDs.
4. ★ Allow several cards (for example Trainee Kaya as well).

::: tipp Hints

- `Serial1.available()` tells you whether characters have arrived. `Serial1.read()` fetches **one** character.
- The first character is the invisible STX (0x02): then you start with an empty `String`. The last one is ETX (0x03): then the card is complete. Append all other characters with `concat()`.
- `remove(10)` deletes everything from position 10. The ten characters of the card number remain. Compare with `equals()`.
- The card numbers are in the table above.

:::

### What it looks like under Signals

![The frame of Foreman Huber’s card at PB7, with “Show bytes”. After the last character, PA6 opens the door.](../bilder/en/4.18-2.webp){w=98}

::: pruefen Finished? Check your program

- Foreman Huber gets in.
- Trainee Kaya and the unknown card are rejected.
- It also works the second and third time.

:::

::: loesung Sample solution

**How the solution works**

STX empties the string, every further character is appended with `concat()`, ETX starts the evaluation. `remove(10)` leaves only the card number (checksum, CR and LF are dropped), `equals()` compares. Because every card starts again with STX, no leftover characters can slip into the next card.

Stage 4: extend the condition with `|| telegramm.equals("0A003F7B5E")`.

**Typical mistakes and notes**

- `HardwareSerial` instead of `Uart`: with the STM32duino core 3.x, the program does not build.
- Wrong baud rate: meaningless characters arrive.
- String not cleared: the second card is not recognized.

**Topics:** UART, String class (concat, remove, equals) · **Source code:** Appendix D.18

:::

## 4.19 Weather station with MQTT

::: steckbrief
- **Selection in Machinula** MQTT → Weather station with MQTT (UART + Wi-Fi module)
- **Difficulty** ●●●●●
- **What you learn**
  - explaining the principle of MQTT (broker, topic, publish, subscribe)
  - controlling a Wi-Fi module with AT commands
  - using QoS, retain and last will
  - analyzing network packets
- **What you should know first** Access with RFID card (UART), Water tank (ADC), Visitor counter (interrupt)
:::

### What is it about?

There is a weather station in the garden. Its readings should appear on a display in the house and in a phone app. To do this, it sends messages over the network – with MQTT, the protocol of the “Internet of Things”.

### Setup

Temperature and light are **analog** inputs. Wind and rain are **contacts to GND** that give pulses (pull-up needed).

The controller itself has no Wi-Fi. It sends **text commands** (AT commands) to the Wi-Fi module, which talks MQTT with the broker.

Everything runs in the simulator; no real network is needed.

![Setup of the scenario “Weather station with MQTT”](../bilder/en/4.19-1.webp){w=98}

::: legende
1. **The four sensors:** light (PA1), wind (PC7), rain (PA10) and temperature (PA0).
2. **The Wi-Fi module** ESP32-C3, connected via UART (PB6 and PB7).
3. **The broker** distributes all messages.
4. **Client 1:** the display in the house.
5. **Client 2:** the app on the phone.
:::

### Inputs and outputs

Table: Inputs (Weather station with MQTT)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA0** | A0 | temperature sensor TMP36 (analog) | U = 0.5 V + 10 mV/°C · T (−20 °C ≙ 0.3 V, +40 °C ≙ 0.9 V) |
| **PA1** | A1 | light sensor in a voltage divider (analog) | 0 … 3.3 V ≙ 0 … 100 % brightness |
| **PC7** | D9 | anemometer, reed switch to GND (1 pulse per revolution) | closed = LOW; open – needs a pull-up |
| **PA10** | D2 | rain gauge (tipping bucket), reed switch to GND (1 pulse per tip) | closed = LOW; open – needs a pull-up |
| **PB7** | D0 | RX from TX of the Wi-Fi module (USART1_RX) | UART, 115200 baud, idle level HIGH |

Table: Outputs (Weather station with MQTT)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PB6** | D1 | TX to RX of the Wi-Fi module (USART1_TX); in the sketch `Uart Serial1(PB7, PB6)` | UART, 115200 baud, idle level HIGH |

### How it works

- **Broker:** the distribution center for messages, like a post office. The devices never talk to each other directly.
- **Topic:** the subject line of a message, e.g. `wetter/temperatur`.
- **publish:** to send a message to the broker. **subscribe:** to order a topic.
- **QoS** (quality of service): 0 = just send, 1 = with acknowledgement, 2 = exactly once.
- **Retain:** the broker remembers the last message for devices that join later.
- **Last will:** a message that the broker sends when a device fails.
- **Keepalive:** how often a device must report at least. After 1.5 times this period it is considered to have failed.

Table: The behavior in detail (Weather station with MQTT)

| Part | Exact behavior |
|---|---|
| **Wi-Fi module** | ESP32-C3 with ESP-AT firmware from Espressif. The controller sends lines of text (AT commands) ending with CR LF, the module answers with OK or ERROR. For MQTT: AT+MQTTUSERCFG (client ID), AT+MQTTCONNCFG (keepalive, last will), AT+MQTTCONN (broker), AT+MQTTPUB (topic, message, QoS, retain), AT+MQTTSUB (subscribe to a topic). It reports incoming messages with +MQTTSUBRECV. |
| **Broker** | Mosquitto on 192.168.1.10, port 1883 (MQTT 3.1.1, without user name/password). It forwards every message to all clients that have subscribed to the topic, and stores messages with retain. |
| **Display in the house** | A client with the ID “anzeige”. Subscribes to `wetter/#` with QoS 1 and shows the latest values. If it receives “offline” under `wetter/status`, it shows “Weather station offline”. |
| **App** | A client with the ID “app”. Subscribes to `wetter/#` and sends the measuring interval under `wetter/intervall` at the press of a button (QoS 2, retain). Shows a warning when something arrives under `wetter/warnung`. |
| **Anemometer** | The reed switch closes once per revolution. 1 pulse per second ≙ 2.4 km/h (datasheet SparkFun Weather Meter Kit SEN-15901). |
| **Rain gauge** | The bucket tips after 0.2794 mm of rain and briefly closes the reed switch (SEN-15901). |
| **Wi-Fi module without power** | The button cuts the power to the module. It sends nothing any more – not even PINGREQ. The broker waits 1.5 × keepalive and then sends the last will of the weather station. |

Table: Suggested topics

| Topic | Content | from | QoS / retain |
|---|---|---|---|
| `wetter/temperatur` | temperature in °C, e.g. 12.4 | Weather station | 0 / yes |
| `wetter/wind` | wind in km/h, e.g. 14.4 | Weather station | 0 / yes |
| `wetter/regen` | rain in mm since start, e.g. 0.8 | Weather station | 0 / yes |
| `wetter/helligkeit` | brightness in %, e.g. 63 | Weather station | 0 / yes |
| `wetter/status` | online or offline (last will) | Weather station | 1 / yes |
| `wetter/warnung` | storm (from 60 km/h) | Weather station | 2 / no |
| `wetter/intervall` | measuring interval in s, e.g. 10 | App | 2 / yes |

::: achtung Note

The simulator replaces Wi-Fi, broker and clients. On real hardware, the same sketch runs with an ESP32-C3 (AT firmware) and a broker in your own network.

:::

### How to operate the system

- Set temperature, brightness, wind and rain with the sliders.
- “send to wetter/intervall”: the app sends a new measuring interval.
- “Cut power to the Wi-Fi module” simulates a failure.
- In the **MQTT** area you see every packet (see Chapter 3).

### Your task

The weather station measures every 10 s and publishes the four values. It reports “online” when it connects and takes the measuring interval from the app. If it fails, “offline” appears.

**In stages:**

1. Connect to the broker and publish the temperature under `wetter/temperatur` every 10 s (QoS 0, without retain).
2. Publish all four readings with topics of their own, with retain.
3. QoS 1: after connecting, send “online” under `wetter/status` and all readings with QoS 1. Find the acknowledgement PUBACK in the sequence.
4. `Subscribe to wetter/intervall` and take over the measuring interval.
5. ★ Set up the last will “offline” with a keepalive of 20 s. From 60 km/h wind, send “Sturm” (storm) once under `wetter/warnung` with QoS 2.

::: tipp Hints

- Build the stages one after the other and check each one in the MQTT area.
- Every AT command ends with **CR LF**. `Serial1.println()` sends both automatically.
- Inside a text, write quotation marks as `\"`.
- Mind the order: set the client ID → (last will) → connect → subscribe → publish.

:::

::: pruefen Finished? Check your program

- The display and the app show the readings.
- The app can change the measuring interval.
- In strong wind, the storm warning appears in the app.
- Module without power: after 30 s without a message at the latest, both report “offline”.

:::

::: loesung Sample solution

**How the solution works**

`sendeBefehl()` (“send command”) sends a line with CR LF and waits for OK. Messages that arrive in the meantime are evaluated right away. `verbinde()` joins the Wi-Fi network, sets the client ID and the last will, connects, reports “online” and subscribes to the interval.

TIM3 runs as a clock (0.1 s per overflow). Wind: count pulses, v = n / t · 2.4 km/h. Rain: 0.2794 mm per pulse. Calculations use tenths without `float`, which saves memory.

Receiving: only one topic is subscribed, so the number after the last comma is enough (`lastIndexOf`, `charAt`, `toInt`). The storm warning is sent only once and re-armed below 50 km/h (hysteresis). The last will comes after 1.5 · 20 s = 30 s without a packet.

The sample solution is stage 5. For stages 1 to 4, simply leave out the later parts.

**Typical mistakes and notes**

- Last will set after connecting: it no longer has any effect.
- Only LF instead of CR LF: the module keeps waiting.
- Waited longer than 1 ms at a time while waiting for the reply: at 115,200 baud, the receive buffer overflows.
- Sent the command first, then printed to the console: if the console buffer is full, `Serial.println()` waits, and the reply of the module is lost. So print to the console first, then send to the module.
- Wi-Fi name and password in the source code (“Schule”/“geheim”) are placeholders; the simulator accepts any name.

**Topics:** UART, String class, external interrupt, timer, analog-to-digital conversion, map function · **Source code:** Appendix D.19

:::

## 4.20 Indicator lights with shift register

::: steckbrief
- **Selection in Machinula** SPI → Indicator lights with shift register (SPI)
- **Difficulty** ●●●○○
- **What you learn**
  - explaining the SPI bus
  - controlling a shift register (74HC595)
  - switching eight lights with a bit pattern
- **What you should know first** Traffic light with 7-segment display (bit patterns)
:::

### What is it about?

A control cabinet has eight indicator lights. Eight pins would be a waste: with a shift register, three are enough.

### Setup

The **74HC595** has eight outputs but needs only three lines: **SCK** (clock), **MOSI** (data) and **RCLK** (latch).

The push buttons switch to GND: pressed = LOW, pull-up needed.

![Setup of the scenario “Indicator lights with shift register”](../bilder/en/4.20-1.webp){w=98}

::: legende
1. **The eight indicator lights** H1 to H8.
2. **The push buttons** “Motor fault” (PA10) and “Acknowledge” (PB3).
3. **The shift register:** the bits move through here.
4. **The output register:** here the finished bits are applied to the lights.
5. **Bus monitor:** the last transfer with clock, data and latch.
:::

### Inputs and outputs

Table: Inputs (Indicator lights with shift register)

| Pin | Arduino | Input | Level |
|---|---|---|---|
| **PA10** | D2 | push button “Motor fault” to GND | input with pull-up: pressed = LOW |
| **PB3** | D3 | push button “Acknowledge” to GND | input with pull-up: pressed = LOW |

Table: Outputs (Indicator lights with shift register)

| Pin | Arduino | Output | Level |
|---|---|---|---|
| **PA5** | D13 | SRCLK of the 74HC595 (shift clock) – SPI1_SCK | rising edge: shift in one bit |
| **PA7** | D11 | SER of the 74HC595 (data) – SPI1_MOSI | data bit, MSB first |
| **PB0** | D10 | RCLK of the 74HC595 (latch) – ordinary output | rising edge: shift register → outputs |

### How it works

- With every clock pulse at SCK, one bit moves from MOSI into the shift register, and all others move on by one position. After 8 clock pulses, a whole byte is in it.
- Only a short pulse at **RCLK** transfers all eight bits to the lights at the same time. That is why nothing flickers during shifting.
- Each light is one bit: H1 = bit 0, H8 = bit 7.

Table: The behavior in detail (Indicator lights with shift register)

| Part | Exact behavior |
|---|---|
| **74HC595** | Shift register with output register (e.g. Texas Instruments SN74HC595), runs directly from 3.3 V. On every rising edge at SRCLK it shifts the bit at SER into its shift register (all bits move one place on). Only a rising edge at RCLK transfers all 8 bits at once into the output register – so the lights do not flicker while shifting. OE is tied to GND (outputs on), SRCLR to +3.3 V. |
| **SPI** | `SPI.transfer(wert)` sends the 8 bits with the clock at SCK (SRCLK) and the data at MOSI (SER), most significant bit first. After 8 clock pulses, bit 7 is at QH and bit 0 at QA. Then the program sets RCLK briefly to HIGH. |
| **Lights** | H1 = QA (bit 0): Operation · H2 = QB (bit 1): Motor fault · H3 = QC (bit 2): Emergency stop · H4 = QD (bit 3): Door open · H5 = QE (bit 4): Pressure too low · H6 = QF (bit 5): Temperature high · H7 = QG (bit 6): Level min · H8 = QH (bit 7): Maintenance. |
| **Note** | The green LED LD4 on the NUCLEO is also connected to PA5 (D13) and therefore flickers with the SPI clock. |
| **Datasheet** | Texas Instruments “SNx4HC595 8-Bit Shift Registers With 3-State Output Registers”: function table and logic diagram. Download from ti.com (search for “SN74HC595”). |

Table: Examples

| Byte | binary (bit 7 … 0) | lit |
|---|---|---|
| **0x01** | 00000001 | H1 Operation |
| **0x03** | 00000011 | H1, H2 |
| **0x80** | 10000000 | H8 Maintenance |
| **0xA5** | 10100101 | H1, H3, H6, H8 |

### How to operate the system

- Press the buttons with the mouse.
- “Pause after each message” stops after every latch.

### Your task

H1 “Operation” is always on. The button “Motor fault” switches H2 on, “Acknowledge” switches H2 off again.

**In stages:**

1. Write the function `sende(bitmuster)` (“send”) and switch on H1.
2. Running light: H1 to H8 one after the other for 300 ms each.
3. Report and acknowledge a fault.
4. ★ H2 blinks (500 ms) as long as the fault is not acknowledged.

::: tipp Hints

- `SPI.transfer(bitmuster)` does the eight clock pulses for you.
- Treat RCLK like a CS pin: LOW before, HIGH after. The rising edge latches the byte.
- `1 << i` gives a number in which only bit i is set.
- There are only two patterns: H1 only (`0b00000001`) or H1 and H2 (`0b00000011`).

:::

### What it looks like under Signals

![One transfer in the time window 20 µs: 8 clock pulses at PA5, the data at PA7, then the latch pulse at PB0.](../bilder/en/4.20-2.webp){w=98}

::: pruefen Finished? Check your program

- H1 is on after the start.
- A short press on “Motor fault” is enough; H2 stays on.
- “Acknowledge” only switches off H2, H1 stays on.

:::

::: loesung Sample solution

**How the solution works**

`sende()` transfers the byte and then generates the rising edge at RCLK. The variable `leuchten` (lights) stores the bit pattern. Because H1 is always on, there are only two patterns – no mask is needed. Debouncing is not needed because setting a bit several times changes nothing.

Running light (stage 2): `sende(1 << i)` in a `for` loop from 0 to 7.

**Typical mistakes and notes**

- RCLK edge forgotten: the bits are in the shift register, but nothing happens at the lights.
- H1 forgotten in the pattern (`0b00000010`): H1 goes off when there is a fault.
- LD4 on the NUCLEO flickers too (it is also connected to PA5). This is not an error.

**Topics:** SPI, port pin · **Source code:** Appendix D.20

:::

## 4.21 Traffic light via I2C port expander

::: steckbrief
- **Selection in Machinula** I2C → Traffic light via I2C port expander (I2C)
- **Difficulty** ●●●○○
- **What you learn**
  - explaining the I²C bus (address, ACK, start, stop)
  - writing and reading with `Wire`
  - dealing with inverted logic
- **What you should know first** Traffic light, Indicator lights (bit patterns)
:::

### What is it about?

There is a traffic light at the entrance of a warehouse. It is far away from the controller and should be controlled over only two lines.

### Setup

The lamps are not connected to the controller but to a **port expander PCF8574**: P0 = red, P1 = yellow, P2 = green, P7 = push button.

The IC has the **address 0x20**.

The LEDs are connected to **+3.3 V**. An LED is therefore on when its bit is **0** – exactly the opposite of what you are used to!

![Setup of the scenario “Traffic light via I2C port expander”](../bilder/en/4.21-1.webp){w=98}

::: legende
1. **The traffic light** at the entrance.
2. **Push button “Request entry”**, connected to P7 of the IC.
3. **The two bus lines** SDA (PB9) and SCL (PB8).
4. **The port expander PCF8574** with its eight terminals.
5. **Bus monitor:** the last transfer.
:::

### Inputs and outputs

Table: Bus lines (Traffic light via I2C port expander)

| Pin | Arduino | Line | Level |
|---|---|---|---|
| **PB9** | D14 | SDA (data) – I2C1_SDA, open drain, pull-up on the module | both directions: controller and device only pull to LOW |
| **PB8** | D15 | SCL (clock) – I2C1_SCL, open drain, pull-up on the module | clock from the controller (100 kHz with `Wire.begin()`) |

There is no separate input pin: the push button is connected to the IC (P7) and is read over the bus. SDA therefore works in **both** directions.

### How it works

- Every transfer begins with **START**, followed by the address of the IC and whether to write or read.
- The addressed IC replies with **ACK** (“understood”). Then follows the data byte and finally **STOP**.
- If nobody replies, this is called **NACK**. Then the address is usually wrong.
- After the start, it takes about 3 s in the simulator until `Wire.begin()` is finished. This is normal.

Table: The behavior in detail (Traffic light via I2C port expander)

| Part | Exact behavior |
|---|---|
| **PCF8574** | Port expander with 8 pins P0 … P7 (Texas Instruments or NXP), address 0x20 (A2 = A1 = A0 to GND). Writing: address, then 1 byte → the 8 pins switch (bit 0 = P0). Reading: address with the read bit, then 1 byte → levels at P0 … P7. That is all – no registers, no setup. |
| **Terminal** | P0 = LED red, P1 = LED yellow, P2 = LED green, each with a series resistor to +3.3 V. The PCF8574 can sink a lot of current to GND but source only very little from + (datasheet: “quasi-bidirectional”). That is why an LED lights up when its bit is 0. P7 = push button “Request entry” to GND. To read it, P7 must first be written 1. |
| **I2C** | Every transfer begins with START (SDA falls while SCL is HIGH). Then comes the address (7 bits) and one bit for writing (0) or reading (1). The addressed IC replies with ACK (pulls SDA LOW in the 9th clock pulse). After that, data bytes follow, each with an ACK. STOP (SDA rises while SCL is HIGH) ends the transfer. If nobody replies (NACK), the controller aborts; `Wire.endTransmission()` then returns a value ≠ 0 (3 with STM32duino). |
| **Note** | `At the start, Wire.begin()` calculates the matching clock setting once (STM32duino tries many possibilities). On the real board this takes about 0.2 s, in the simulator about 3 s – only then does the program begin. |
| **Datasheet** | Texas Instruments “PCF8574 Remote 8-Bit I/O Expander for I2C Bus”: “Address Reference”, “Write/Read Mode” and “Quasi-Bidirectional I/Os”. Download from ti.com (search for “PCF8574”). |

Table: Traffic light states (an LED is on when 0)

| State | Byte (P7 … P0) | Hex |
|---|---|---|
| **red** | 1111 1110 | 0xFE |
| **red + yellow** | 1111 1100 | 0xFC |
| **green** | 1111 1011 | 0xFB |
| **yellow** | 1111 1101 | 0xFD |
| **all off** | 1111 1111 | 0xFF |

### How to operate the system

- Press the button “Request entry” with the mouse.
- “Pause after each message” stops after every STOP.

### Your task

The traffic light shows red. When “Request entry” is pressed, this sequence runs once: red + yellow 1 s → green 3 s → yellow 1 s → red.

**In stages:**

1. Send one byte so that red is on.
2. Traffic light cycle: red 3 s → red + yellow 1 s → green 3 s → yellow 1 s.
3. Only when the button is pressed (read P7).
4. ★ Try the wrong address 0x21. What does `Wire.endTransmission()` return? Find the NACK in the bus monitor.

::: tipp Hints

- Writing: `Wire.beginTransmission(adresse)`, `Wire.write(wert)`, `Wire.endTransmission()`.
- Reading: `Wire.requestFrom(adresse, 1)`, then `Wire.read()`.
- P7 must always be written as 1, otherwise the push button cannot be read.
- P7 is the highest bit and counts 128. Pressed (P7 = 0) therefore means: the value read is **less than 128**.

:::

### What it looks like under Signals

![One transfer in the time window 200 µs, with “Show bytes”: START, address 0x20, ACK, data byte 0xFB (green), ACK, STOP.](../bilder/en/4.21-2.webp){w=98}

::: pruefen Finished? Check your program

- After the start, only red is on.
- One press of the button triggers exactly one cycle.
- In the bus monitor, all transfers are acknowledged with ACK.

:::

::: loesung Sample solution

**How the solution works**

`schreibe()` (“write”) wraps the three `Wire` calls. All color values have bit 7 = 1 so that P7 can still be read as an input. `istGedrueckt()` (“is pressed”) reads one byte. If P7 = 0, the value is less than 128 – without any mask.

Stage 4: print `int fehler = Wire.endTransmission();` (0 = OK).

**Typical mistakes and notes**

- Logic not inverted: exactly the wrong lamps are on.
- Bit 7 written as 0: the button is always read as pressed.
- Address 0x40 instead of 0x20 (this is the address including the write bit).

**Topics:** I²C, PCF8574 · **Source code:** Appendix D.21

:::
