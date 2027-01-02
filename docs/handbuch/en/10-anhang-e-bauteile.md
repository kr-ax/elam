# Appendix E Parts for circuits

Here are all parts of the library with the same descriptions as in Machinula (Description at the part, Chapter 5.2). Every example program was built with PlatformIO and the STM32 core 3.1.0 and tested with the part in Machinula. The pins are constants at the beginning – adapt them to your circuit.

## E.1 Resistor

A resistor limits the current. It has no polarity.

![](../bilder/de/E.1-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | terminal 1 |
| **2** | terminal 2 – both sides are the same |

### Specifications

- Value in ohms (Ω), shown as color bands on the body: 220 Ω = red-red-brown, 10 kΩ = brown-black-orange
- Power rating of the usual size: 0.25 W
- Ohm’s law: U = R · I

### How it works

The voltage U = R · I drops across the resistor. In series with an LED it limits the current (series resistor). Two resistors in series divide a voltage (voltage divider).

As a pull-up (e.g. 10 kΩ to 3.3 V) or pull-down (to GND), a resistor gives an open input a defined level.

### Connecting it

Series resistor: output → resistor → LED → GND.

Pull-up: input → resistor → 3V3, push button from the input to GND.

### Using it in Machinula

Set the value while editing in the context menu (right-click) or with “Properties …”; the color bands change with it.

Machinula uses the value to calculate currents and voltages; in the current flow view, yellow dots show the direction.

### Example (STM32duino)

```cpp
const uint32_t LED1 = D7;      // output → 220 Ω → LED → GND

void setup() {
  pinMode(LED1, OUTPUT);
  digitalWrite(LED1, HIGH);       // LED on: I = (3.3 V - 1.9 V) / 220 Ω ≈ 6 mA
}

void loop() {
}
```

## E.2 LED

A light-emitting diode (LED) lights up when current flows in the forward direction from the anode to the cathode.

![](../bilder/de/E.2-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **A** | anode (+), long leg – to the controller output or the series resistor |
| **K** | cathode (−), short leg, flat side of the body – to GND |

### Specifications

- Forward voltage U_F: red about 1.9 V, yellow 2.0 V, green 2.1 V, blue/white 2.9 V
- Operating current about 5 … 20 mA, at most 20 mA
- A port pin of the STM32C031 supplies at most about 25 mA

### How it works

The LED is a diode: no current flows in the reverse direction. In the forward direction, current only flows above the forward voltage and then rises very quickly. Every LED therefore needs a series resistor that limits the current.

Series resistor: R = (3.3 V − U_F) / I. Example for red with 7 mA: R = (3.3 V − 1.9 V) / 0.007 A ≈ 200 Ω → 220 Ω.

### Connecting it

Controller output → series resistor (e.g. 220 Ω) → anode, cathode → GND. The LED is then on when HIGH.

The other way round (3V3 → resistor → anode, cathode → pin) it is on when LOW (“active LOW”).

### Using it in Machinula

The LED is as bright as the calculated current makes it; with PWM according to the duty cycle.

If the series resistor is missing, the circuit check shows a warning. Too much current appears as a warning with the value in mA.

Color in the context menu (right-click) while editing.

### Example (STM32duino)

```cpp
const uint32_t LED1 = PB2;      // same pin as in the circuit

void setup() {
  pinMode(LED1, OUTPUT);
}

void loop() {
  digitalWrite(LED1, HIGH);       // LED on
  delay(500);
  digitalWrite(LED1, LOW);        // LED off
  delay(500);
}
```

## E.3 RGB LED

An RGB LED contains three LEDs (red, green, blue) with a common cathode. Mixed together they give many colors.

![](../bilder/de/E.3-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **R** | red anode – to a PWM output through a series resistor |
| **G** | green anode – through a series resistor |
| **B** | blue anode – through a series resistor |
| **K** | common cathode (longest leg) – to GND |

### Specifications

- Forward voltage: red about 1.9 V, green and blue about 2.9 V
- at most 20 mA per color; series resistors e.g. 220 Ω (red) and 100 Ω (green, blue)

### How it works

Each color is a separate LED. PWM (analogWrite) sets the brightness of each color; the eye mixes them: red + green = yellow, all three = white.

### Connecting it

R, G, B each through a series resistor to a PWM-capable pin (D3, D5, D6, D9, D10, D11), K to GND.

### Using it in Machinula

The LED lights up in the mixed color; the brightness follows the duty cycle of the PWM.

The circuit check reports missing series resistors.

### Good to know

- Each color needs its own timer channel. Do not use these together for PWM: D3 and D10, D7 and D11, D6 and D9. Each pair shares one channel, so their brightness cannot be set separately.

### Example (STM32duino)

```cpp
const uint32_t ROT = D3;        // each through a series resistor to PWM pins
const uint32_t GRUEN = D5;
const uint32_t BLAU = D6;

void setup() {
  pinMode(ROT, OUTPUT);
  pinMode(GRUEN, OUTPUT);
  pinMode(BLAU, OUTPUT);
}

void loop() {
  analogWrite(ROT, 255); analogWrite(GRUEN, 0);   analogWrite(BLAU, 0);   // red
  delay(1000);
  analogWrite(ROT, 255); analogWrite(GRUEN, 128); analogWrite(BLAU, 0);   // orange
  delay(1000);
  analogWrite(ROT, 0);   analogWrite(GRUEN, 0);   analogWrite(BLAU, 255); // blue
  delay(1000);
}
```

## E.4 Push button

A push button connects its two terminals as long as it is pressed (normally open).

![](../bilder/de/E.4-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | contact 1 – e.g. to the controller input |
| **2** | contact 2 – e.g. to GND |

### Specifications

- Tactile switch 6 × 6 mm, normally open
- Bouncing: several changes for a few milliseconds when closing and opening

### How it works

The contact is closed when pressed and open when released. An open input is “floating” – the input therefore needs a pull-up or pull-down resistor to have a defined level.

Mechanical contacts bounce: when pressed, the level briefly changes several times. A program that counts edges then sees several presses.

### Connecting it

Usual: input ↔ push button ↔ GND and INPUT_PULLUP in the sketch. The input is then HIGH when released and LOW when pressed.

Switched to 3.3 V, the input needs INPUT_PULLDOWN (pressed = HIGH).

### Using it in Machinula

While running, press the push button with the mouse and hold it; releasing the mouse opens it again.

Property “bounces” (context menu while editing): the push button then bounces for a few milliseconds like a real one.

The blue push button B1 on the board connects PC13 to GND (INPUT_PULLUP).

### Example (STM32duino)

```cpp
const uint32_t S1 = PB14;       // push button to GND
const uint32_t LED1 = PB2;

void setup() {
  pinMode(S1, INPUT_PULLUP);      // internal pull-up: HIGH when released
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(S1) == LOW) {   // pressed = LOW
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);                      // sampling time 10 ms
}
```

## E.5 Slide switch

A slide switch (changeover switch) connects the middle terminal either to the left or to the right one.

![](../bilder/de/E.5-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | left contact |
| **2** | middle – common contact, e.g. to the input |
| **3** | right contact |

### Specifications

- Changeover switch (SPDT), stays in its position
- Switches small currents up to about 0.3 A

### How it works

Unlike a push button, the switch stays in the position you slide it to: in one position the middle (2) is connected to 1, in the other to 3.

### Connecting it

Middle to an input, one outer contact to GND, leave the other one open; INPUT_PULLUP in the sketch. The input then reads LOW in one position and HIGH in the other.

### Using it in Machinula

While running, click the switch: it slides over.

Set the initial position in the context menu while editing.

### Example (STM32duino)

```cpp
const uint32_t SW1 = D2;        // middle of the switch, contact 1 to GND
const uint32_t LED1 = D7;

void setup() {
  pinMode(SW1, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(SW1) == LOW) {  // middle connected to GND
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
```

## E.6 Potentiometer

A potentiometer (pot) is an adjustable voltage divider: the wiper picks up a voltage between the two ends.

![](../bilder/de/E.6-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | end 1 – to GND |
| **S** | wiper – to an analog input (A0 … A5) |
| **2** | end 2 – to 3V3 |

### Specifications

- Total resistance e.g. 10 kΩ (between 1 and 2)
- Rotation angle about 270°, linear characteristic

### How it works

Depending on the position, the wiper carries a voltage between 0 V and 3.3 V. The ADC converts it into a number 0 … 1023 (10 bits).

### Connecting it

1 to GND, 2 to 3V3, S to an analog input. Swapping 1 and 2 only reverses the direction.

### Using it in Machinula

While running, point at the pot and turn it with the slider or with − and +. Dragging up/down and the mouse wheel work too.

Set the initial position and the resistance in the context menu while editing.

### Example (STM32duino)

```cpp
const uint32_t POTI = A0;       // wiper S

void setup() {
  Serial.begin(9600);
}

void loop() {
  int wert = analogRead(POTI);    // 0 ... 1023
  float u = wert * 3.3 / 1023;    // voltage in V
  Serial.print("Pot: ");
  Serial.print(wert);
  Serial.print("  U = ");
  Serial.println(u);
  delay(500);
}
```

## E.7 Power rail

The power rail is a strip with two continuous rails: − (blue) for GND and + (red) for the supply.

![](../bilder/de/E.7-1.webp){w=56}

### Terminals

| Terminal | Meaning |
|---|---|
| **-** | − rail (blue): all holes connected to each other – to GND of the board |
| **+** | \+ rail (red): all holes connected – to 3V3 (or 5V) |

### Specifications

- Hole spacing 2.54 mm
- Length adjustable while editing

### How it works

All holes of a rail are electrically connected. This gives you GND and 3.3 V in many places without running every wire to the board.

### Connecting it

Connect the − rail to GND and the + rail to 3V3 of the board, one wire each; then connect the parts to the rails.

### Using it in Machinula

Wires snap to the nearest hole of the rail. If a rail in use is not connected to GND or 3V3, the circuit check shows a note.

### Example (STM32duino)

```cpp
const uint32_t LED1 = D7;       // cathodes of both LEDs to the − rail
const uint32_t LED2 = D8;

void setup() {
  pinMode(LED1, OUTPUT);
  pinMode(LED2, OUTPUT);
}

void loop() {
  digitalWrite(LED1, HIGH); digitalWrite(LED2, LOW);
  delay(500);
  digitalWrite(LED1, LOW);  digitalWrite(LED2, HIGH);
  delay(500);
}
```

## E.8 Breadboard

On a breadboard you plug parts together without soldering.

![](../bilder/de/E.8-1.webp){w=69}

### Terminals

| Terminal | Meaning |
|---|---|
| **a … e** | 5 holes per column, connected to each other (upper half) |
| **f … j** | 5 holes per column, connected (lower half); the center gap separates the two halves |
| **o+ o− u+ u−** | supply rails at the top and bottom, each connected over the full length |

### Specifications

- 30 columns, hole spacing 2.54 mm
- Place parts with many legs (ICs) across the center gap

### How it works

Inside, spring contacts connect the holes: within a column a–e (or f–j) and along each rail. Everything plugged into the same column is connected.

### Connecting it

Connect the rails to GND and 3V3 of the board. Never plug two legs of a part into the same column – that would short them.

### Using it in Machinula

If the legs of a part are on holes when you drop it, it is plugged in there (invisible connections). All holes are on the grid.

### Example (STM32duino)

```cpp
const uint32_t LED1 = D7;       // LED and resistor on the breadboard

void setup() {
  pinMode(LED1, OUTPUT);
}

void loop() {
  digitalWrite(LED1, HIGH);
  delay(1000);
  digitalWrite(LED1, LOW);
  delay(1000);
}
```

## E.9 Light sensor (LDR)

A photoresistor (LDR) changes its resistance with the brightness: bright = small, dark = large.

![](../bilder/de/E.9-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | terminal 1 – e.g. to 3V3 |
| **2** | terminal 2 – to the analog input and through 10 kΩ to GND |

### Specifications

- about 1 kΩ in bright light, over 100 kΩ in the dark (typical GL5528)
- reacts slowly (some tens of milliseconds)

### How it works

Together with a fixed resistor, the LDR forms a voltage divider. The brighter it is, the smaller its resistance and the larger the voltage at the analog input.

### Connecting it

3V3 → LDR → analog input → 10 kΩ → GND.

### Using it in Machinula

While running, point at the LDR and set the brightness (0 … 100 %) with the slider or with − and +. Dragging up/down and the mouse wheel work too.

Set the initial value in the context menu while editing.

### Example (STM32duino)

```cpp
const uint32_t LDR = A1;        // middle of the voltage divider

void setup() {
  Serial.begin(9600);
}

void loop() {
  int hell = analogRead(LDR);     // large = bright
  Serial.print("Brightness: ");
  Serial.println(hell);
  delay(500);
}
```

## E.10 Temperature sensor TMP36

The TMP36 is a temperature sensor that outputs the temperature as a voltage.

![](../bilder/de/E.10-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **+** | supply +V_S (2.7 … 5.5 V) – to 3V3 |
| **U** | output V_OUT – to an analog input (e.g. A0) |
| **-** | GND |

### Specifications

- Range −40 … +125 °C, accuracy about ±2 °C
- Characteristic: 10 mV per °C, 500 mV at 0 °C (750 mV at 25 °C)
- Supply 2.7 … 5.5 V, current below 50 µA

### How it works

The sensor contains a semiconductor circuit whose voltage rises linearly with the temperature: U = 0.5 V + 0.01 V/°C · ϑ.

The other way round: ϑ = (U − 0.5 V) · 100 °C/V. The ADC of the STM32C031 measures with 10 bits (0 … 1023) in the range 0 … 3.3 V.

### Connecting it

\+ to 3V3, − to GND, U to an analog input (A0 … A5). No resistor needed.

Mind the polarity: a reversed supply makes the real sensor hot and destroys it.

### Using it in Machinula

While running, point at the sensor and set the temperature with the slider or with − and +. Dragging up/down and the mouse wheel work too.

Initial value (e.g. 20 °C) in the context menu while editing.

Without a supply (+ or − open), the circuit check shows a note.

### Example (STM32duino)

```cpp
const uint32_t TMP = A0;        // output U of the TMP36

void setup() {
  Serial.begin(9600);
}

void loop() {
  int roh = analogRead(TMP);      // 0 ... 1023 (10 bits)
  float u = roh * 3.3 / 1023;     // voltage in V
  float t = (u - 0.5) * 100;      // 10 mV/°C, 0.5 V at 0 °C
  Serial.print("Temperature: ");
  Serial.println(t);
  delay(500);
}
```

## E.11 Reed switch

A reed switch closes when a magnet is nearby – e.g. on windows and doors.

![](../bilder/de/E.11-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | contact 1 – e.g. to the input |
| **2** | contact 2 – e.g. to GND |

### Specifications

- Normally open contact in a glass tube, switches from about 10 … 20 mT
- small currents up to about 0.5 A

### How it works

The magnetic field attracts two iron contact reeds until they touch. Without a magnet they are apart. For the controller, the reed switch behaves like a push button.

### Connecting it

Input ↔ reed switch ↔ GND, INPUT_PULLUP in the sketch: magnet present = LOW.

### Using it in Machinula

While running, click the reed switch: the magnet comes or goes.

Set the initial state “Magnet” in the context menu while editing.

### Example (STM32duino)

```cpp
const uint32_t REED = D2;       // reed switch to GND
const uint32_t LED1 = D7;

void setup() {
  pinMode(REED, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(REED) == LOW) { // magnet present
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
```

## E.12 Buzzer

A passive buzzer (piezo) makes a sound when it is driven with a square wave.

![](../bilder/de/E.12-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **+** | plus – to an output |
| **-** | minus – to GND |

### Specifications

- passive piezo buzzer, loudest around 2 … 4 kHz
- current of a few milliamperes

### How it works

The pitch is the frequency of the square wave. tone(pin, f) generates it with a timer; noTone(pin) switches it off.

### Connecting it

\+ to an output, − to GND.

### Using it in Machinula

The buzzer shows sound waves; point at it to see the frequency in Hz as well. The sound cannot be heard.

### Example (STM32duino)

```cpp
const uint32_t SUMMER = D8;

void setup() {
}

void loop() {
  tone(SUMMER, 1000);             // 1 kHz
  delay(500);
  noTone(SUMMER);
  delay(500);
}
```

## E.13 Servo SG90

A model servo turns its arm to an angle between 0° and 180°, set by a pulse signal.

![](../bilder/de/E.13-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **GND** | ground (brown) |
| **V+** | supply 5 V (red) |
| **PWM** | control signal (orange) – to an output |

### Specifications

- SG90: 4.8 … 6 V, about 0.1 s per 60°
- Signal 50 Hz (one pulse every 20 ms): 1 ms ≈ 0°, 1.5 ms ≈ 90°, 2 ms ≈ 180°

### How it works

Inside the servo, a small circuit controls the motor until the arm matches the pulse width. The Servo.h library generates the pulses; write(w) sets the angle.

### Connecting it

GND to GND, V+ to 5V, PWM to an output. With 1 kHz PWM (analogWrite without analogWriteFrequency(50)) the servo does not recognize any pulses.

### Using it in Machinula

The arm turns to the angle; without a valid signal it stays where it is. If 5 V is missing at V+, the circuit check shows a warning.

### Example (STM32duino)

```cpp
#include <Servo.h>

const uint32_t SERVO = D9;
Servo arm;

void setup() {
  arm.attach(SERVO);
}

void loop() {
  arm.write(0);
  delay(1000);
  arm.write(90);
  delay(1000);
  arm.write(180);
  delay(1000);
}
```

## E.14 Relay module

A relay module uses a small control signal to switch a separate circuit, e.g. a lamp.

![](../bilder/en/E.14-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **S** | control input – to an output |
| **+** | supply 5 V |
| **-** | GND |

### Specifications

- Relay SRD-05VDC-SL-C, coil 5 V, contacts up to 10 A
- Module with transistor and flyback diode; input S HIGH = relay switches on

### How it works

Current through the coil creates a magnetic field that attracts an armature and switches the contact. The controller only supplies the small current for the transistor on the module.

### Connecting it

\+ to 5V, − to GND, S to an output. At 3.3 V the relay does not switch reliably.

### Using it in Machinula

The relay shows “on” and the lamp lights up. If + is not at 5 V, the circuit check shows a warning.

### Example (STM32duino)

```cpp
const uint32_t RELAIS = D4;     // input S of the module

void setup() {
  pinMode(RELAIS, OUTPUT);
}

void loop() {
  digitalWrite(RELAIS, HIGH);     // lamp on
  delay(1000);
  digitalWrite(RELAIS, LOW);      // lamp off
  delay(1000);
}
```

## E.15 7-segment display

A 7-segment display consists of 7 LED bars (a … g) and a dot (dp) that together show digits.

![](../bilder/de/E.15-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **a … g** | segments – each through a series resistor to an output |
| **dp** | decimal point |
| **COM** | common terminal (bottom): to GND for a common cathode |
| **COM2** | second common terminal (top), connected to COM inside |

### Specifications

- 5161AS: common cathode, red, U_F about 1.9 V per segment
- about 5 … 10 mA per segment, series resistor e.g. 330 Ω

### How it works

Each segment is an LED. To show a digit, switch on the matching segments, e.g. “1” = b and c, “0” = a b c d e f.

With a common anode, COM goes to 3V3 and a segment lights up when LOW.

### Connecting it

a … g each through a series resistor to an output, COM to GND.

### Using it in Machinula

The segments are as bright as the current makes them. Set the color and “common anode/cathode” in the context menu while editing.

### Example (STM32duino)

```cpp
// segments a ... g (common cathode, COM to GND)
const uint32_t SEG[7] = {D2, D3, D4, D5, D6, D7, D8};
// digits 0 ... 9: a b c d e f g in each row
const int ZIFFER[10][7] = {
  {1,1,1,1,1,1,0}, {0,1,1,0,0,0,0}, {1,1,0,1,1,0,1}, {1,1,1,1,0,0,1}, {0,1,1,0,0,1,1},
  {1,0,1,1,0,1,1}, {1,0,1,1,1,1,1}, {1,1,1,0,0,0,0}, {1,1,1,1,1,1,1}, {1,1,1,1,0,1,1},
};
int z = 0;

void setup() {
  for (int i = 0; i < 7; i++) pinMode(SEG[i], OUTPUT);
}

void loop() {
  for (int i = 0; i < 7; i++) digitalWrite(SEG[i], ZIFFER[z][i]);
  z = (z + 1) % 10;
  delay(1000);
}
```

## E.16 LED bar

The LED bar contains 10 separate LEDs side by side, e.g. for a signal or fill level display.

![](../bilder/de/E.16-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **A1 … A10** | anodes (top) – each through a series resistor to an output |
| **K1 … K10** | cathodes (bottom) – to GND |

### Specifications

- 10 LEDs, each about 2 V and at most 20 mA
- Series resistor per LED e.g. 220 Ω

### How it works

Each LED is switched like a single LED. If you switch on as many LEDs from the left as the measured value is large, you get a bar display.

### Connecting it

Ai through a series resistor to an output, Ki to GND (e.g. the − rail of the power rail).

### Using it in Machinula

Each LED lights up according to its calculated current. The circuit check reports missing series resistors.

### Example (STM32duino)

```cpp
const uint32_t BALKEN[5] = {D2, D3, D4, D5, D6};   // A1 ... A5
int n = 0;

void setup() {
  for (int i = 0; i < 5; i++) pinMode(BALKEN[i], OUTPUT);
}

void loop() {
  for (int i = 0; i < 5; i++) digitalWrite(BALKEN[i], i < n ? HIGH : LOW);
  n = (n + 1) % 6;                // 0 ... 5 LEDs on
  delay(300);
}
```

## E.17 Shift register 74HC595

The 74HC595 shift register turns 3 lines into 8 outputs: the bits are shifted in one after the other and then output all at once.

![](../bilder/de/E.17-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **DS** | data input (serial) |
| **SHCP** | shift clock – DS is taken over on the rising edge |
| **STCP** | latch clock – the rising edge outputs the 8 bits to Q0 … Q7 |
| **Q0 … Q7** | parallel outputs |
| **OE** | output enable (LOW = on) – to GND |
| **MR** | reset (LOW = clear) – to 3V3 |
| **Q7S** | serial output to the next 595 |
| **VCC, GND** | supply 2 … 6 V, GND |

### Specifications

- 8 bits, clock up to more than 20 MHz
- at most about 6 mA per output (at 3.3 V), at most 70 mA in total

### How it works

With every rising edge at SHCP, the bits move on by one position and DS enters at the end. Only the edge at STCP transfers all 8 bits to the outputs at once – nothing flickers during shifting.

### Connecting it

DS, SHCP, STCP to three outputs; OE to GND, MR to 3V3, VCC to 3V3, GND to GND; at Q0 … Q7 e.g. LEDs with series resistors.

### Using it in Machinula

Point at the IC to see what is in Q7 … Q0. The circuit check reports open inputs (e.g. OE, MR).

### Example (STM32duino)

```cpp
const uint32_t DS = D11;        // data
const uint32_t SHCP = D13;      // shift clock
const uint32_t STCP = D10;      // latch clock
byte zahl = 0;

void setup() {
  pinMode(DS, OUTPUT);
  pinMode(SHCP, OUTPUT);
  pinMode(STCP, OUTPUT);
}

void loop() {
  digitalWrite(STCP, LOW);
  shiftOut(DS, SHCP, MSBFIRST, zahl);   // shift in 8 bits
  digitalWrite(STCP, HIGH);             // output to Q0 ... Q7
  zahl++;
  delay(500);
}
```

## E.18 Port expander PCF8574

The PCF8574 port expander has 8 inputs/outputs P0 … P7, controlled over the I2C bus with only two lines.

![](../bilder/de/E.18-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **SDA, SCL** | I2C data and clock – to D14 (PB9) and D15 (PB8), each with a 4.7 kΩ pull-up to 3V3 |
| **A0 … A2** | address selection: to GND = address 0x20 |
| **P0 … P7** | inputs/outputs (quasi-bidirectional) |
| **INT** | reports changes at the inputs (LOW) |
| **VCC, GND** | supply 2.5 … 6 V, GND |

### Specifications

- Address 0x20 … 0x27 (A2 A1 A0)
- Outputs: LOW strong (up to 25 mA), HIGH only weak (100 µA) – therefore connect LEDs “active LOW”

### How it works

A written byte sets P0 … P7 (1 = HIGH, 0 = LOW). A pin that is set to 1 can also be read as an input: a push button to GND pulls it to 0.

### Connecting it

SDA to D14, SCL to D15 with pull-ups, A0 … A2 to GND, VCC to 3V3; LED: 3V3 → series resistor → LED → P0.

### Using it in Machinula

Point at the IC to see the address and the state of P7 … P0. The circuit check reports wrong I2C pins or missing pull-ups.

### Example (STM32duino)

```cpp
#include <Wire.h>

const uint8_t PCF = 0x20;       // A0 ... A2 to GND

void setup() {
  Wire.begin();                 // SDA = D14, SCL = D15
}

void loop() {
  Wire.beginTransmission(PCF);
  Wire.write(0xFE);             // P0 = LOW: LED at P0 is on
  Wire.endTransmission();
  delay(500);
  Wire.beginTransmission(PCF);
  Wire.write(0xFF);             // all HIGH: LED off
  Wire.endTransmission();
  delay(500);
}
```

## E.19 LCD 1602 (I2C)

The LCD 1602 shows 2 lines of 16 characters each. With the I2C module on the back it needs only 4 wires.

![](../bilder/en/E.19-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **GND** | ground |
| **VCC** | supply 5 V |
| **SDA** | I2C data – to D14 (PB9) |
| **SCL** | I2C clock – to D15 (PB8) |

### Specifications

- HD44780-compatible display with I2C module (PCF8574), address usually 0x27 (otherwise 0x3F)
- Backlight can be switched off

### How it works

The controller sends commands and characters over I2C to the PCF8574 on the module, which passes them on to the display controller in 4-bit mode. The LiquidCrystal_I2C library takes care of this.

### Connecting it

VCC to 5V, GND to GND, SDA to D14, SCL to D15. The module has its own pull-up resistors.

### Using it in Machinula

The display shows the text from the firmware. Point at the part to see the I2C address. Set the address in the context menu while editing.

Library in platformio.ini: lib_deps = marcoschwartz/LiquidCrystal_I2C

### Example (STM32duino)

```cpp
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);   // address, 16 characters, 2 lines
int zaehler = 0;

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Hello Machinula");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Counter: ");
  lcd.print(zaehler);
  zaehler++;
  delay(1000);
}
```

## E.20 Capacitor

A capacitor stores charge. Its voltage does not change abruptly but charges and discharges through a resistor.

![](../bilder/de/E.20-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | terminal 1, + for an electrolytic capacitor (long leg) – to the higher voltage |
| **2** | terminal 2, − for an electrolytic capacitor (light stripe) |

### Specifications

- Capacitance in farads: 1 µF = 1000 nF = 1,000,000 pF
- Electrolytic capacitor (from 1 µF): polarized; ceramic capacitor: can be inserted either way
- Time constant τ = R · C: after τ the capacitor is charged to about 63 %, after 5 τ almost fully

### How it works

Connected to a voltage through a resistor, the capacitor voltage rises along an exponential curve: u(t) = U · (1 − e^(−t/τ)) (RC circuit).

When discharging through the resistor: u(t) = U · e^(−t/τ).

### Connecting it

RC circuit: output → resistor → capacitor → GND; measure the voltage at the capacitor with analogRead.

Never connect it to an output without a resistor: the charging current overloads the pin.

### Using it in Machinula

Choose the capacitance in the context menu (right-click) while editing, 1 nF to 1000 µF.

While running, right-click the wire to place a probe: the charging curve appears under “Signals”.

The circuit check reports an electrolytic capacitor with reversed polarity.

### Example (STM32duino)

```cpp
const uint32_t AUS = D7;        // D7 → 10 kΩ → + capacitor (10 µF) → GND
const uint32_t MESS = A0;       // A0 to + of the capacitor

void setup() {
  Serial.begin(9600);
  pinMode(AUS, OUTPUT);
}

void loop() {
  digitalWrite(AUS, HIGH);      // charge, tau = 10 kΩ · 10 µF = 0.1 s
  delay(100);                   // after tau: about 63 % of 1023
  Serial.print("after tau: ");
  Serial.println(analogRead(MESS));
  delay(900);
  digitalWrite(AUS, LOW);       // discharge
  delay(1000);
}
```

## E.21 Timer TLC555

The TLC555 is a timer IC. With resistors and a capacitor it generates clock signals or single pulses.

![](../bilder/de/E.21-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **GND** | pin 1: ground |
| **TRIG** | pin 2: trigger – OUT goes HIGH below ⅓ VDD |
| **OUT** | pin 3: output |
| **RESET** | pin 4: LOW sets OUT to LOW; to VDD if unused |
| **CONT** | pin 5: control voltage (⅔ VDD); if unused, open or to GND through 10 nF |
| **THRES** | pin 6: threshold – OUT goes LOW above ⅔ VDD |
| **DISCH** | pin 7: discharge switch, connected to GND when OUT = LOW |
| **VDD** | pin 8: supply 2 … 15 V – to 3V3 here |

### Specifications

- Supply 2 … 15 V; at 3V3 the output matches the controller directly
- Thresholds ⅓ VDD and ⅔ VDD (1.1 V and 2.2 V at 3.3 V)
- Output at 3 V: LOW about 0.07 V at 1 mA, HIGH about 0.15 V below VDD at 0.3 mA
- RESET switches at about 1.1 V
- Datasheet: Texas Instruments SLFS043

### How it works

Two comparators compare TRIG with ⅓ VDD and THRES with ⅔ VDD. They set and reset a flip-flop. The flip-flop controls OUT and the discharge switch at DISCH.

Astable (clock): the capacitor swings between ⅓ and ⅔ VDD. f ≈ 1.44 / ((R1 + 2 · R2) · C), duty cycle = (R1 + R2) / (R1 + 2 · R2).

Monostable (one pulse per trigger): t ≈ 1.1 · R · C.

### Connecting it

Always: VDD to 3V3, GND to GND, RESET to VDD.

Astable: VDD → R1 → DISCH → R2 → THRES and TRIG → capacitor → GND. R1 at least 1 kΩ.

Monostable: VDD → R → THRES and DISCH → capacitor → GND; push button from TRIG to GND and 10 kΩ from TRIG to VDD.

### Using it in Machinula

The operating mode depends only on the wiring.

While running, place a probe at the capacitor: “Signals” shows the curve between 1.1 V and 2.2 V.

### Good to know

- With STM32duino, pulseIn only measures correctly on pins with number 0 … 7, e.g. D6 (PB5) or PB2. On the other pins, e.g. D7 (PA15), it measures incorrectly.
- At frequencies above about 2 kHz, the simulation can run slower than real time.

### Example (STM32duino)

```cpp
const uint32_t TAKT = D6;       // output OUT of the TLC555

void setup() {
  Serial.begin(9600);
  pinMode(TAKT, INPUT);
}

void loop() {
  unsigned long tHigh = pulseIn(TAKT, HIGH, 3000000);   // in µs, waits at most 3 s
  unsigned long tLow = pulseIn(TAKT, LOW, 3000000);
  if (tHigh > 0 && tLow > 0) {
    Serial.print("f = ");
    Serial.print(1000000.0 / (tHigh + tLow));
    Serial.println(" Hz");
  }
}
```

## E.22 8-way DIP switch

A DIP switch contains eight small switches, e.g. for setting an address or an initial value.

![](../bilder/de/E.22-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1 … 8** | bottom: one side of switches 1 … 8 |
| **16 … 9** | top: opposite side, switch n is between pin n and pin 17 − n |

### Specifications

- 8 separate normally open contacts in a DIP-16 package
- only for small currents, for settings and not for frequent switching

### How it works

In the ON position, each slider connects its two terminals. The eight switches are independent of each other.

Read as a binary number, eight switches give the values 0 … 255.

### Connecting it

One row together to GND, the other one to inputs, INPUT_PULLUP in the sketch: ON = LOW.

### Using it in Machinula

While running, click a slider.

Initial position in the context menu while editing: number 0 … 255, switch 1 has the value 1.

### Good to know

- Real switches bounce when switching, in Machinula they switch cleanly.

### Example (STM32duino)

```cpp
const uint32_t DIP[8] = {D2, D3, D4, D5, D6, D7, D8, D9};   // switches 1 … 8 to GND
int alt = -1;

void setup() {
  Serial.begin(9600);
  for (int i = 0; i < 8; i++) {
    pinMode(DIP[i], INPUT_PULLUP);
  }
}

void loop() {
  int wert = 0;
  for (int i = 0; i < 8; i++) {
    if (digitalRead(DIP[i]) == LOW) {   // ON = LOW
      wert = wert + (1 << i);           // switch 1 counts 1, switch 2 counts 2, then 4 …
    }
  }
  if (wert != alt) {
    Serial.print("Value: ");
    Serial.println(wert);
    alt = wert;
  }
  delay(20);
}
```

## E.23 Limit switch

A limit switch reports that a moving part has reached its end position.

![](../bilder/de/E.23-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **COM** | common terminal |
| **NO** | normally open contact: connected to COM when actuated |
| **NC** | normally closed contact: connected to COM when not actuated |

### Specifications

- Microswitch with roller lever, 1 changeover contact

### How it works

When a part presses the lever, the contact changes over: COM–NC opens and COM–NO closes.

Safety circuits use the normally closed contact (NC). If a wire breaks, the input reports the same as “actuated”, and the machine stops.

### Connecting it

COM to GND, NC to the input, INPUT_PULLUP in the sketch: LOW when not actuated, HIGH when actuated or if a wire is broken.

With NO instead of NC it is the other way round: actuated = LOW.

### Using it in Machinula

While running, click to actuate, click again to release.

Set the initial state in the context menu while editing.

### Good to know

- A real limit switch bounces for a few milliseconds when switching, in Machinula it switches cleanly. For real machines, debounce it in the sketch.

### Example (STM32duino)

```cpp
const uint32_t ENDE = D2;       // normally closed (NC) to GND
const uint32_t LED1 = D7;

void setup() {
  pinMode(ENDE, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(ENDE) == HIGH) {   // actuated (or wire broken)
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
```

## E.24 Slot optocoupler

A slot optocoupler detects without contact whether something is in its slot – e.g. for counting or measuring speed.

![](../bilder/de/E.24-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **VCC** | supply 3.3 V |
| **GND** | ground |
| **DO** | digital output: interrupted = HIGH, clear = LOW |

### Specifications

- Module with infrared LED, phototransistor and LM393 comparator
- Supply 3.3 … 5 V; the output follows the supply, therefore 3V3 here

### How it works

An infrared LED sits on one side of the slot, a phototransistor on the other. A blade in the slot interrupts the light.

The comparator turns this into a clean digital signal. It has an open-collector output; a 10 kΩ pull-up is on the module.

### Connecting it

VCC to 3V3, GND to GND, DO directly to an input (INPUT).

### Using it in Machinula

While running, click: the blade moves into the slot; click again: it moves out.

The green LED on the module is on while the light path is clear.

### Good to know

- In Machinula: interrupted = HIGH. Some modules work the other way round. Measure the real module first.
- The output has the level of the supply: at 5 V also 5 V.

### Example (STM32duino)

```cpp
const uint32_t SCHRANKE = D2;   // DO of the module
int anzahl = 0;
int alt = LOW;

void setup() {
  Serial.begin(9600);
  pinMode(SCHRANKE, INPUT);
}

void loop() {
  int neu = digitalRead(SCHRANKE);
  if (neu == HIGH && alt == LOW) {   // rising edge: light just interrupted
    anzahl = anzahl + 1;
    Serial.print("Count: ");
    Serial.println(anzahl);
  }
  alt = neu;
}
```

## E.25 Motion sensor HC-SR501

The HC-SR501 detects movements of people and animals by their thermal radiation.

![](../bilder/de/E.25-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **VCC** | supply 5 V |
| **OUT** | output 3.3 V: movement = HIGH |
| **GND** | ground |

### Specifications

- Supply 4.5 … 20 V, output HIGH = 3.3 V
- Range up to about 7 m, angle about 110°
- Hold time set by trimmer: about 5 s to 5 min

### How it works

A pyroelectric sensor (PIR) reacts to changes in infrared radiation. The white lens dome divides the field of view into zones. When a person walks from zone to zone, the signal changes.

After a movement, OUT stays HIGH for the hold time. Every further movement restarts the hold time.

### Connecting it

VCC to 5V, GND to GND, OUT directly to an input (INPUT).

### Using it in Machinula

While running, click: one movement.

Hold time in the context menu while editing (default 3 s).

### Good to know

- After power-on, the real sensor needs about one minute. During this time it can trigger up to three times without movement. In Machinula it is ready immediately.
- After the hold time, the real sensor is blocked briefly, usually for 2.5 s. Machinula does not have this blocking time.
- Machinula assumes the jumper is set to H: every movement restarts the hold time. Set to L, only the first movement counts.
- The default of 3 s is shorter than on many real modules, so that nobody has to wait long.

### Example (STM32duino)

```cpp
const uint32_t MELDER = D2;     // OUT of the HC-SR501
const uint32_t LED1 = D7;

void setup() {
  pinMode(MELDER, INPUT);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(MELDER) == HIGH) {   // movement
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
```

## E.26 Rotary encoder KY-040

The KY-040 is a rotary knob without an end stop. It reports every detent and the direction of rotation; you can also press it.

![](../bilder/de/E.26-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **CLK** | track A |
| **DT** | track B |
| **SW** | push button to GND |
| **+** | supply 3.3 V for the pull-ups |
| **GND** | ground |

### Specifications

- 20 detents per turn
- 10 kΩ pull-ups for CLK and DT on the module, none for SW

### How it works

When turning, two contacts switch to GND with an offset. At the detent both are open, i.e. HIGH.

Clockwise, CLK falls first; counterclockwise, DT falls first. So if CLK falls while DT is still HIGH, the knob was turned clockwise.

This turns two offset signals (quadrature) into a position with a direction.

### Connecting it

\+ to 3V3, GND to GND, CLK and DT to inputs (INPUT is enough), SW with INPUT_PULLUP.

CLK is best connected to an interrupt: one detent takes only a few milliseconds.

### Using it in Machinula

While running, point at the encoder: the arrows (or the mouse wheel) turn it by one detent per step. Press the knob by holding the mouse button.

### Good to know

- Real contacts bounce, in Machinula they switch cleanly. With the real encoder, the example therefore sometimes counts too much; if so, debounce in the interrupt.
- In Machinula a detent always takes 8 ms, with the edges 2 ms apart.
- SW has no pull-up on the module: without INPUT_PULLUP the input is floating.

### Example (STM32duino)

```cpp
const uint32_t CLK = D2;
const uint32_t DT = D3;
const uint32_t SW = D4;
volatile int stand = 0;
int alt = 0;

void drehen() {                   // on every falling edge at CLK
  if (digitalRead(DT) == HIGH) {
    stand = stand + 1;            // clockwise
  } else {
    stand = stand - 1;            // counterclockwise
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(CLK, INPUT);
  pinMode(DT, INPUT);
  pinMode(SW, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(CLK), drehen, FALLING);
}

void loop() {
  if (digitalRead(SW) == LOW) {   // knob pressed: set to 0
    stand = 0;
  }
  if (stand != alt) {
    alt = stand;
    Serial.print("Position: ");
    Serial.println(alt);
  }
  delay(10);
}
```

## E.27 Ultrasonic sensor HC-SR04P

The HC-SR04P measures distances with ultrasound. It is the version for 3.3 V.

![](../bilder/de/E.27-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **VCC** | supply 3.3 V |
| **Trig** | input: a HIGH pulse of at least 10 µs starts a measurement |
| **Echo** | output: HIGH pulse as long as the travel time of the sound |
| **GND** | ground |

### Specifications

- Range 2 … 400 cm, accuracy about 3 mm, measuring angle about 15°
- Ultrasound at 40 kHz
- Supply 3.3 … 5 V; Echo has the level of the supply, therefore 3V3 here

### How it works

After the pulse at Trig, the sensor sends a short ultrasonic burst. Echo is HIGH for as long as the sound needs to reach the obstacle and return.

Speed of sound 343 m/s at 20 °C: 1 cm distance is a 2 cm path, i.e. about 58.3 µs. Distance in cm = pulse duration in µs / 58.3.

### Connecting it

VCC to 3V3, GND to GND, Trig to an output, Echo to an input.

### Using it in Machinula

While running, point at the sensor and set the distance with the slider or with − and +. Dragging up/down and the mouse wheel work too.

Set the initial distance in the context menu while editing.

### Good to know

- With STM32duino, pulseIn only measures correctly on pins with number 0 … 7, e.g. D6 (PB5) or PB2. On the other pins, e.g. D7 (PA15), it measures incorrectly.
- Wait at least 60 ms between two measurements so that no old echo interferes.
- Only use the version for 3.3 V (HC-SR04P). The older HC-SR04 needs 5 V and outputs 5 V at Echo.
- Machinula measures exactly and always gets an echo. Real readings vary slightly. Slanted or soft surfaces reflect the sound poorly; then the echo is missing and pulseIn returns 0.
- In Machinula, Echo starts 0.45 ms after the Trig pulse. This is an assumed value.

### Example (STM32duino)

```cpp
const uint32_t TRIG = D5;
const uint32_t ECHO = D6;       // PB5: pulseIn needs a pin with number 0 … 7

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  digitalWrite(TRIG, LOW);
}

void loop() {
  digitalWrite(TRIG, HIGH);     // start the measurement
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long dauer = pulseIn(ECHO, HIGH, 30000);   // in µs, waits at most 30 ms
  Serial.print("Distance: ");
  Serial.println(dauer / 58.3);                       // in cm
  delay(200);
}
```

## E.28 Diode 1N4148

The 1N4148 is a small fast diode. It only lets current flow from the anode to the cathode.

![](../bilder/de/E.28-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **A** | anode |
| **K** | cathode, marked by the black band |

### Specifications

- Forward voltage about 0.7 V, at most 1 V at 10 mA
- Continuous current at most 200 mA
- Reverse voltage 75 V, briefly 100 V
- switches within 4 ns

### How it works

In the forward direction, about 0.7 V drops across it. In the reverse direction, practically no current flows.

As a flyback diode it is connected across a coil and is reverse-biased in normal operation. When switching off, the coil current wants to keep flowing. It then circulates through the diode, and the voltage at the transistor stays small.

### Connecting it

Flyback diode: cathode (band) to the supply, anode to the collector of the transistor.

Otherwise always in series with a resistor that limits the current.

### Using it in Machinula

The yellow arrow shows that current is flowing.

### Good to know

- Machinula shows the effect of a flyback diode only for the inductor part. For the motor, Machinula does not calculate any inductance. If the diode is missing at a motor or inductor with a BC547, the circuit check shows a note.
- Installed the wrong way round, a flyback diode shorts the supply through the transistor. Machinula then warns of too much current.
- The 1N4148 is too weak for larger motors. Use e.g. a 1N4001 or 1N5819 there.
- The forward voltage drops when the diode gets warm (about 2 mV per °C). Machinula does not take temperature into account.

### Example (STM32duino)

```cpp
const uint32_t AUSGANG = D7;     // -> 220 Ω -> anode, cathode to GND
const uint32_t MESSUNG = A0;     // at the anode

void setup() {
  Serial.begin(9600);
  pinMode(AUSGANG, OUTPUT);
  digitalWrite(AUSGANG, HIGH);
}

void loop() {
  float u = analogRead(MESSUNG) * 3.3 / 1023;
  Serial.print("U_F = ");         // forward voltage in V
  Serial.println(u);
  delay(500);
}
```

## E.29 Transistor BC547

The BC547 is an NPN transistor. A small current into the base switches a larger current from the collector to the emitter.

![](../bilder/de/E.29-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **C** | collector: to the load |
| **B** | base: through a resistor (e.g. 1 kΩ) to an output |
| **E** | emitter: to GND |

### Specifications

- Collector current at most 100 mA, voltage U_CE at most 45 V
- Current gain B of group B (BC547B): 200 … 450
- Base-emitter voltage about 0.7 V
- Remaining voltage U_CE when switched on: about 0.1 V at 10 mA, 0.2 V at 100 mA

### How it works

If the output is HIGH, a base current I_B = (3.3 V − 0.7 V) / R_B flows, i.e. about 2.6 mA with 1 kΩ. The transistor conducts and connects the load to GND.

When LOW, no base current flows and the transistor is off.

As a switch it must be saturated: the base current should be much larger than I_C / B. Otherwise a lot of voltage remains across the transistor and it gets hot.

### Connecting it

Load between supply and C, E to GND, B through 1 kΩ to an output.

This also allows you to switch loads at 5 V. The pin only sees the 0.7 V at the base.

### Using it in Machinula

The yellow arrow shows that collector current is flowing.

The value display on the part shows the current; a probe shows the voltage at the collector.

### Good to know

- The transistor inverts: output HIGH pulls the collector LOW. The load is on in this case.
- Never connect it without a base resistor, otherwise too much current flows from the pin.
- Inductive loads (including motors and relays) need a flyback diode. Otherwise the voltage spike when switching off destroys the transistor. Machinula only calculates it for the inductor part.
- Above 100 mA, Machinula only shows a warning. A real BC547 would be destroyed. The DC motor draws several 100 mA when starting and is too large for the BC547.
- Machinula always uses B = 200. Real transistors vary widely, so choose a generous base current.
- The order of the legs (C, B, E) applies to the BC547. Other types have a different pinout, e.g. the 2N2222.

### Example (STM32duino)

```cpp
const uint32_t TRANSISTOR = D7;  // -> 1 kΩ -> base; LED with 150 Ω between 5V and collector

void setup() {
  pinMode(TRANSISTOR, OUTPUT);
}

void loop() {
  digitalWrite(TRANSISTOR, HIGH);  // transistor conducts, LED on
  delay(500);
  digitalWrite(TRANSISTOR, LOW);   // transistor is off, LED off
  delay(500);
}
```

## E.30 DC motor

Small DC motor (type 130) with a propeller. The speed depends on the voltage, the direction of rotation on the polarity.

![](../bilder/de/E.30-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | terminal 1: + at 1 turns clockwise |
| **2** | terminal 2: + at 2 turns counterclockwise |

### Specifications

- Example motor: 3 … 6 V, at 6 V without load 11,500 rpm and 70 mA
- Current when starting or blocked: 800 mA at 6 V
- Winding resistance about 7.5 Ω

### How it works

When switching on, only the resistance of the winding limits the current, so the starting current is large. Once the motor turns, it generates a back EMF and the current drops.

PWM sets the average voltage and thus the speed.

### Connecting it

Never directly to a pin: it supplies at most about 25 mA.

Connect it to OUT1 and OUT2 of the DRV8833 motor driver.

### Using it in Machinula

Point at the motor to see speed and current. The arrow shows the direction of rotation.

The propeller is drawn 60 times slower than it turns.

### Good to know

- Small duty cycle: the motor does not start because the static friction is too large. Output a larger value briefly to get it going.
- After switching off, the motor coasts for a moment. Stop it before reversing, otherwise a very large current flows.
- Power a real motor from its own supply and connect the GND terminals. On the USB port, the voltage easily drops when the motor starts, and the controller restarts. In Machinula the supply always stays stable.
- Real motors cause interference with their brushes. A 100 nF capacitor directly at the motor helps.
- Resistance, no-load current and speed come from the data of a type 130 motor. The load of the propeller, the breakaway current (0.15 A) and the start-up time (time constant 0.1 s) are assumed. Machinula calculates without inductance.

### Example (STM32duino)

```cpp
const uint32_t IN1 = D5;         // DRV8833, motor at OUT1 and OUT2
const uint32_t IN2 = D9;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  digitalWrite(IN2, LOW);         // direction clockwise
}

void loop() {
  analogWrite(IN1, 255);          // full speed
  delay(1500);
  analogWrite(IN1, 100);          // slower
  delay(1500);
  analogWrite(IN1, 0);            // motor coasts
  delay(1500);
}
```

## E.31 Motor driver DRV8833

The DRV8833 contains two H-bridges. With it, a controller drives two DC motors in both directions or one bipolar stepper motor.

![](../bilder/de/E.31-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **IN1** | input for OUT1 |
| **IN2** | input for OUT2 |
| **VCC** | supply for motor and IC, 2.7 … 10.8 V |
| **GND** | ground |
| **IN3** | input for OUT3 |
| **IN4** | input for OUT4 |
| **EEP** | LOW = sleep mode (nSLEEP), open = awake |
| **OUT1** | motor 1 |
| **OUT2** | motor 1 |
| **OUT3** | motor 2 |
| **OUT4** | motor 2 |
| **ULT** | fault (nFAULT): LOW on overcurrent or overheating, needs a pull-up |

### Specifications

- Supply 2.7 … 10.8 V, inputs HIGH from 2 V (EEP from 2.5 V)
- 1.5 A continuous and 2 A briefly per bridge (less depending on the package)
- Total resistance of the closed switches 0.36 Ω
- Inputs with 150 kΩ pull-down

### How it works

An H-bridge consists of four switches. It connects the motor to the supply either with + at OUT1 or with + at OUT2.

IN1 HIGH and IN2 LOW: clockwise. IN1 LOW and IN2 HIGH: counterclockwise. Both LOW: the motor coasts. Both HIGH: the motor is shorted and brakes.

To set the speed, output PWM on one input.

### Connecting it

VCC to 5V, GND to GND, IN1 and IN2 to PWM-capable pins, the motor to OUT1 and OUT2.

### Using it in Machinula

For each bridge, the yellow arrow shows the direction of the current in the motor.

Point at the driver: “sleep mode” appears when EEP is LOW. The circuit check reports a missing supply.

### Good to know

- PWM at IN1 with IN2 = LOW: the motor coasts during the off times. Even small values give a high speed. PWM at IN2 with IN1 = HIGH: the motor brakes during the off times. The speed follows the duty cycle almost evenly, but the value counts in reverse (0 = full speed).
- For both directions with PWM, the motor needs two pins with separate timer channels, e.g. D5 and D9. D6 and D9, D3 and D10, and D7 and D11 do not work together because each pair shares one channel.
- After waking it up with EEP, wait 1 ms. Machinula switches immediately.
- Inside the IC, EEP is pulled to GND. On many modules a solder jumper keeps EEP HIGH, on some it is missing. In that case connect EEP to 3V3. Machinula assumes a 47 kΩ pull-up.
- The modules are labeled EEP and ULT. The datasheet calls them nSLEEP and nFAULT. On other modules the terminals are arranged differently.
- Machinula never reports a fault at ULT and does not limit the current.

### Example (STM32duino)

```cpp
const uint32_t IN1 = D5;         // motor at OUT1 and OUT2
const uint32_t IN2 = D9;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
}

// v = -255 ... 255, negative = counterclockwise
void fahre(int v) {
  if (v >= 0) {
    analogWrite(IN1, 255);        // clockwise, brake in between
    analogWrite(IN2, 255 - v);
  } else {
    analogWrite(IN1, 255 + v);
    analogWrite(IN2, 255);        // counterclockwise, brake in between
  }
}

void loop() {
  fahre(200);
  delay(1500);
  fahre(0);                       // stop
  delay(500);
  fahre(-200);
  delay(1500);
  fahre(0);
  delay(500);
}
```

## E.32 Stepper motor 28BYJ-48

The 28BYJ-48 is a small stepper motor with a gearbox. The driver board with the ULN2003A switches its four coils.

![](../bilder/de/E.32-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **IN1** | HIGH = coil A on |
| **IN2** | HIGH = coil B on |
| **IN3** | HIGH = coil C on |
| **IN4** | HIGH = coil D on |
| **-** | GND |
| **+** | supply 5 V |

### Specifications

- Supply 5 V, coil resistance 50 Ω, about 80 mA per coil
- Step angle in half-step mode 5.625° / 64, i.e. 4096 half steps per turn
- Step rate according to the datasheet at least 600 per second from standstill, 1000 per second with acceleration
- ULN2003A: remaining voltage about 0.9 V, switches reliably with 3.3 V at the input

### How it works

Energized coils pull the rotor into a position. If you switch the coils on one after the other, it turns step by step.

Half step: one and two coils in turn, A, AB, B, BC, C, CD, D, DA. Full step: only AB, BC, CD, DA, which is 2048 steps per turn.

In reverse order, the motor turns back.

### Connecting it

\+ to 5V, − to GND, IN1 to IN4 to four outputs. The motor is already plugged into the board.

### Using it in Machinula

The pointer sits on the output shaft; the display on the part shows the angle. The LEDs A to D show the energized coils.

Machinula reports steps that are too fast: the motor loses steps.

### Good to know

- The motor does not report its position. The program must count the steps. Finding a zero position requires a limit switch.
- Wait 2 ms between two steps. If the waiting time is too short, the motor hums and stands still.
- The Stepper library expects the pins in the order IN1, IN3, IN2, IN4.
- At standstill, set all four outputs LOW, otherwise current keeps flowing and the motor gets warm. The gearbox holds the position.
- The real gearbox has a ratio of 63.68 : 1, so one turn is about 4076 half steps. Machinula uses 4096 like the datasheet. A real gearbox also has some play.
- Assumptions: clockwise for the order A, B, C, D, and a coil pattern must be applied for 0.2 ms for the rotor to follow. Real motors often manage more than the rates in the datasheet.

### Example (STM32duino)

```cpp
const uint32_t SPULE[4] = {D2, D3, D4, D5};   // IN1 ... IN4
const byte HALBSCHRITT[8] = {0b0001, 0b0011, 0b0010, 0b0110,
                             0b0100, 0b1100, 0b1000, 0b1001};   // Bit 0 = IN1
int stellung = 0;

void schritt(int richtung) {      // 1 = clockwise, -1 = counterclockwise
  stellung = (stellung + richtung + 8) % 8;
  for (int i = 0; i < 4; i++) {
    digitalWrite(SPULE[i], bitRead(HALBSCHRITT[stellung], i));
  }
  delay(2);
}

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(SPULE[i], OUTPUT);
  }
}

void loop() {
  for (int i = 0; i < 1024; i++) {
    schritt(1);                   // 90 degrees clockwise
  }
  delay(500);
  for (int i = 0; i < 1024; i++) {
    schritt(-1);                  // 90 degrees back
  }
  delay(500);
}
```

## E.33 Temperature sensor LM75 (I2C)

The LM75 measures the temperature and outputs it as a number over the I2C bus. It switches an alarm output by itself when the temperature is too high.

![](../bilder/de/E.33-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **VCC** | supply 3.0 … 5.5 V – to 3V3 |
| **GND** | ground |
| **SDA** | I2C data – to D14 (PB9) |
| **SCL** | I2C clock – to D15 (PB8) |
| **OS** | alarm output (open drain): LOW at overtemperature; can be left open |

### Specifications

- Range −55 … +125 °C, resolution 0.5 °C (9 bits), accuracy ±2 °C (−25 … +100 °C)
- Address 0x48 … 0x4F = 0x48 + A2 A1 A0, set with solder jumpers on the CJMCU-75 module
- Conversion time typically 100 ms (at most 300 ms), the sensor measures continuously
- Registers: 0 temperature, 1 configuration, 2 THYST (75 °C), 3 TOS (80 °C)
- On the module: 10 kΩ pull-ups at SDA and SCL, LED at OS

### How it works

The first byte written selects the register. The temperature comes in two bytes; the upper 9 bits count in steps of 0.5 °C (two’s complement): 0x1900 = 25.0 °C, 0xFF80 = −0.5 °C.

Alarm as a comparator (default): OS becomes active above TOS and inactive again below THYST. In interrupt mode (configuration bit 1 = 1), OS becomes active above TOS and then again below THYST; every read resets OS.

Other configuration bits: bit 0 = 1 shutdown, bit 2 = 1 OS active HIGH, bits 4 and 3 number of measurements before the alarm (1, 2, 4, 6).

### Connecting it

VCC to 3V3, GND to GND, SDA to D14, SCL to D15. The module has its own pull-up resistors.

OS to an input (e.g. D2) if the program is to evaluate the alarm.

### Using it in Machinula

While running, point at the sensor and set the temperature with the slider or with − and +. The display also shows the I2C address. Dragging up/down and the mouse wheel work too.

Set the initial temperature and the address in the context menu while editing.

The LED on the module is on while OS is LOW.

The circuit check reports identical I2C addresses on the same bus.

### Good to know

- Every access aborts the measurement in progress. If you read more often than every 100 ms (real: up to 300 ms), you always get the old value.
- Until the first measurement after power-on is finished, the sensor returns 0 °C in Machinula (assumed, the datasheet gives no value).
- The example code calculates with integers: Wire, Serial and float together do not fit into the 32 KB flash of the STM32C031C6.
- Modules with the LM75A by NXP have a finer resolution (0.125 °C, 11 bits). Machinula simulates the LM75 with 0.5 °C; the lower 7 bits are always 0.
- On the real module, all three solder jumpers must be set; open address inputs are not allowed.
- In Machinula, B2 (reset) also resets the sensor. In reality it keeps TOS, THYST and the configuration as long as it is powered.

### Example (STM32duino)

```cpp
#include <Wire.h>

const uint8_t LM75 = 0x48;      // address: A2 = A1 = A0 = 0

// temperature in tenths of a degree: 225 = 22.5 °C
int leseTemperatur() {
  Wire.beginTransmission(LM75);
  Wire.write(0x00);             // register 0: temperature
  Wire.endTransmission();
  Wire.requestFrom(LM75, (uint8_t)2);
  int16_t roh = Wire.read() << 8;   // upper byte first
  roh = roh | Wire.read();
  return (roh >> 7) * 5;        // upper 9 bits, 0.5 °C per step
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
}

void loop() {
  delay(500);                   // at least 300 ms between two measurements
  Serial.print("Temperature in 0.1 deg: ");
  Serial.println(leseTemperatur());
}
```

## E.34 Light sensor BH1750 (I2C)

The BH1750 measures the illuminance and outputs it over the I2C bus. The raw value converts directly to lux.

![](../bilder/de/E.34-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **VCC** | supply 3 … 5 V – to 3V3 |
| **GND** | ground |
| **SCL** | I2C clock – to D15 (PB8) |
| **SDA** | I2C data – to D14 (PB9) |
| **ADDR** | address selection: open or GND = 0x23, 3V3 = 0x5C |

### Specifications

- Range 1 … 65,535 steps, which is up to 54,612 lx
- Conversion: illuminance in lx = raw value / 1.2
- Measurement time at 1 lx resolution typically 120 ms (at most 180 ms), at 4 lx typically 16 ms (at most 24 ms)
- On the GY-302 module: 3.3 V regulator, 4.7 kΩ pull-ups at SDA and SCL, pull-down at ADDR
- For comparison: living room about 100 lx, workplace 500 lx, overcast sky 10,000 lx, sun 100,000 lx

### How it works

The sensor has no registers but one-byte commands. After power-on it is idle. 0x10 starts continuous measurements with 1 lx resolution, 0x20 a single measurement. Then you read two bytes, the upper one first.

Other commands: 0x11/0x21 resolution 0.5 lx (raw value twice as large), 0x13/0x23 resolution 4 lx, 0x00 power down, 0x01 power on, 0x07 clear the measured value.

The register MTreg (31 … 254, default 69) lengthens or shortens the measurement time. The raw value changes in the same ratio: lx = raw value / 1.2 · 69 / MTreg.

### Connecting it

VCC to 3V3, GND to GND, SCL to D15, SDA to D14. The module has its own pull-up resistors.

Two sensors on the same bus: ADDR of the second one to 3V3.

### Using it in Machinula

While running, point at the sensor and set the brightness (0 … 100,000 lx) with the slider or with − and +; the steps grow with the value. The display also shows the I2C address. Dragging up/down and the mouse wheel work too.

Set the initial value in the context menu while editing.

The circuit check reports identical I2C addresses on the same bus.

### Good to know

- Above 54,612 lx, the sensor always returns 65,535 and no error message. For sunlight, shorten the measurement time: with MTreg = 31 (commands 0x40, then 0x7F) the range extends to about 121,000 lx.
- The measurement command 0x10 belongs in setup(). If it is in loop() right before reading, the measurement starts again every time and the value stays old.
- Only one command is allowed per transmission, followed by endTransmission().
- Machinula uses the typical measurement times and no measurement error (real: up to ±20 %). At 4 lx resolution, the raw value is a multiple of 4 (assumed).
- In Machinula, B2 (reset) also resets the sensor. In reality it keeps measuring as long as it is powered.

### Example (STM32duino)

```cpp
#include <Wire.h>

const uint8_t BH1750 = 0x23;    // ADDR open or to GND

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
  Wire.beginTransmission(BH1750);
  Wire.write(0x10);             // measure continuously, 1 lx resolution
  Wire.endTransmission();
}

void loop() {
  delay(500);                   // one measurement takes up to 180 ms
  Wire.requestFrom(BH1750, (uint8_t)2);
  uint16_t roh = Wire.read() << 8;   // upper byte first
  roh = roh | Wire.read();
  Serial.print("Brightness in lx: ");
  Serial.println(roh * 10UL / 12);   // raw value / 1.2
}
```

## E.35 Real-time clock DS3231 (I2C)

The DS3231 is an accurate clock with a calendar. The controller reads and sets it over the I2C bus; a battery keeps it running without a supply.

![](../bilder/de/E.35-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **32K** | clock output 32.768 kHz – no function in Machinula |
| **SQW** | alarm output or square wave (open drain): LOW on alarm; can be left open |
| **SCL** | I2C clock – to D15 (PB8) |
| **SDA** | I2C data – to D14 (PB9) |
| **VCC** | supply 3.3 V or 5 V – to 3V3 |
| **GND** | ground |

### Specifications

- Address 0x68, cannot be changed
- Deviation at most ±2 ppm (0 … 40 °C), which is about 1 minute per year
- Registers: 0x00 second, 0x01 minute, 0x02 hour, 0x03 day of the week (1 … 7), 0x04 day, 0x05 month, 0x06 year (00 … 99)
- Other registers: 0x07 … 0x0A alarm 1, 0x0B … 0x0D alarm 2, 0x0E control, 0x0F status, 0x11 and 0x12 temperature (0.25 °C, accuracy ±3 °C)
- On the ZS-042 module: EEPROM AT24C32 (4096 bytes, address 0x57), 4.7 kΩ pull-ups at SCL, SDA, SQW and 32K, battery holder on the back

### How it works

The first byte written selects the register; after that, the address counts up with every byte. This way you read seconds, minutes and hours in one go.

The time is stored in BCD code: each decimal digit takes 4 bits. 0x59 means 59. Conversion: (x >> 4) · 10 + (x & 0x0F).

Alarm: alarm 1 compares seconds, minutes, hours and day, alarm 2 starts at the minutes. Bit 7 = 1 in an alarm register skips that digit pair. With A1IE or A2IE (control bits 0 and 1), SQW goes LOW on alarm until the program clears A1F or A2F in the status register.

Square wave: with INTCN = 0 (control bit 2), SQW outputs a clock. RS2 and RS1 (bits 4 and 3) select 1 Hz, 1.024 kHz, 4.096 kHz or 8.192 kHz.

### Connecting it

VCC to 3V3, GND to GND, SCL to D15, SDA to D14. The module has its own pull-up resistors.

SQW to an input (e.g. D2) if the program is to evaluate the alarm or the one-second clock.

### Using it in Machinula

Point at the module to see the time and the I2C address. A click on the value keeps the display open.

Start time in the context menu while editing: PC time, fixed time or “not set” (01.01.2000, 00:00:00).

The temperature of the IC is also in the context menu.

The LED on the module shows the supply.

### Good to know

- The clock runs with the simulation time: it stops when paused and runs more slowly when the simulation is slow.
- B2 (reset) and a new program do not change the clock. If the start time is PC time and the program has not set the clock, the current PC time applies again afterwards. After the circuit is edited, the clock begins with the start time.
- The OSF bit (status bit 7) is 1 if the clock had stopped. This tells the program that the clock still has to be set; the program then clears the bit itself.
- When setting the clock, write all time registers in one transmission. Writing the seconds starts a new second.
- The day of the week is only counted up, not calculated from the date. Machinula starts with Monday = 1.
- The AT24C32 EEPROM on the module responds to 0x57 and needs two address bytes, the upper one first. A page has 32 bytes; writing takes 10 ms in Machinula (older version, newer ones at most 5 ms). The content is kept until Machinula is closed. The solder jumpers A0 … A2 are open.
- The 32K output and the aging offset (register 0x10) have no effect in Machinula.
- On the real ZS-042 module, a circuit charges the LIR2032 rechargeable battery. With a non-rechargeable CR2032 battery, this charging circuit must not be in operation.

### Example (STM32duino)

```cpp
#include <Wire.h>

const uint8_t UHR = 0x68;

uint8_t vonBcd(uint8_t x) { return (x >> 4) * 10 + (x & 0x0F); }

void zweistellig(uint8_t x) {
  if (x < 10) Serial.print('0');
  Serial.print(x);
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
}

void loop() {
  Wire.beginTransmission(UHR);
  Wire.write(0x00);             // from register 0: second, minute, hour
  Wire.endTransmission();
  Wire.requestFrom(UHR, (uint8_t)3);
  uint8_t sekunde = vonBcd(Wire.read());
  uint8_t minute = vonBcd(Wire.read());
  uint8_t stunde = vonBcd(Wire.read());
  zweistellig(stunde);
  Serial.print(':');
  zweistellig(minute);
  Serial.print(':');
  zweistellig(sekunde);
  Serial.println();
  delay(1000);
}
```

## E.36 EEPROM 24C02 (I2C)

The 24C02 EEPROM stores 256 bytes and keeps them even without a supply. It is read and written over the I2C bus.

![](../bilder/de/E.36-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **A0** | address bit 0 – to GND or 3V3 |
| **A1** | address bit 1 – to GND or 3V3 |
| **A2** | address bit 2 – to GND or 3V3 |
| **GND** | ground |
| **SDA** | I2C data – to D14 (PB9) |
| **SCL** | I2C clock – to D15 (PB8) |
| **WP** | write protection: GND = writing allowed, 3V3 = protected |
| **VCC** | supply – to 3V3 |

### Specifications

- Memory: 256 bytes (2 Kbit), addresses 0x00 … 0xFF, 32 pages of 8 bytes
- I2C address 0x50 + A2 A1 A0, i.e. 0x50 … 0x57
- Write time at most 5 ms per byte or page
- Endurance: 1 million write cycles, data retention 100 years
- DIP-8 package, pin 1 (A0) at the bottom left next to the notch

### How it works

Writing: first send the memory address, then up to 8 data bytes. The IC starts storing only at the end of the transmission (STOP).

Reading: write the memory address, then request as many bytes as you like. The address counts up by itself; 0xFF is followed by 0x00.

While storing, the IC does not respond (no ACK). The program waits or keeps asking until endTransmission() returns 0.

### Connecting it

VCC to 3V3, GND to GND, SDA to D14, SCL to D15, WP to GND.

Connect A0, A1 and A2 permanently to GND or 3V3.

SDA and SCL each need a pull-up resistor (e.g. 4.7 kΩ to 3V3) unless a module on the bus already has them.

### Using it in Machinula

Point at the IC to see the I2C address. The table icon next to it (or right-click, “View contents”) shows all 256 bytes. The bytes written last are orange, empty ones (0xFF) gray. “Clear contents” sets all bytes to 0xFF.

The content survives a reset, a new program and editing the circuit until Machinula is closed.

The circuit check reports identical I2C addresses on the same bus. The clock module with the DS3231 also uses 0x57.

### Good to know

- A new EEPROM contains 0xFF everywhere.
- If you write past the end of a page, the bytes land at the beginning of the same page and overwrite the data there. Pages start at 0x00, 0x08, 0x10 and so on.
- delay(5) can take slightly less than 5 ms because the millisecond in progress already counts. Better use delay(6), or keep asking as in the example code.
- Do not write constantly in loop(): with one write cycle per second, 1 million is reached after 12 days.
- Machinula always uses a write time of 5 ms. With WP = HIGH, the IC acknowledges the bytes but does not store them.
- In Machinula, open inputs A0 … A2 and WP count as LOW; the circuit check reports them.

### Example (STM32duino)

```cpp
#include <Wire.h>

const uint8_t EEPROM = 0x50;    // A2 = A1 = A0 = GND

uint8_t lesen(uint8_t adresse) {
  Wire.beginTransmission(EEPROM);
  Wire.write(adresse);
  Wire.endTransmission();
  Wire.requestFrom(EEPROM, (uint8_t)1);
  return Wire.read();
}

void schreiben(uint8_t adresse, uint8_t wert) {
  Wire.beginTransmission(EEPROM);
  Wire.write(adresse);
  Wire.write(wert);
  Wire.endTransmission();
  do {                          // wait until the IC responds again
    Wire.beginTransmission(EEPROM);
  } while (Wire.endTransmission() != 0);
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
  uint8_t starts = lesen(0x00) + 1;   // new EEPROM: 0xFF + 1 = 0
  schreiben(0x00, starts);
  Serial.print("Resets since the first start: ");
  Serial.println(starts);
}

void loop() {
}
```

## E.37 Shift register 74HC165 (inputs)

The 74HC165 shift register turns 3 lines into 8 inputs: it reads 8 levels at once and outputs them one after the other.

![](../bilder/de/E.37-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **PL** | load: LOW takes over D0 … D7 |
| **CP** | shift clock, rising edge |
| **CE** | clock enable (LOW) – to GND |
| **D0 … D7** | Inputs |
| **DS** | serial input for another 74HC165, otherwise to GND |
| **Q7** | output, D7 first |
| **/Q7** | inverted output |
| **VCC, GND** | supply 2 … 6 V, GND |

### Specifications

- 8 bits, clock up to 5 MHz (at 2 V) or 25 MHz (at 4.5 V)
- PL pulse at least 100 ns (at 2 V) or 20 ns (at 4.5 V)

### How it works

PL = LOW loads all 8 inputs at once. After that, D7 is already at Q7. Every rising edge at CP shifts out the next bit: D6, D5 … D0.

Several ICs: Q7 of one to DS of the next, PL and CP shared. Then read correspondingly more bits.

### Connecting it

PL, CP and Q7 to three pins; CE and DS to GND, VCC to 3V3, GND to GND.

Push buttons or DIP switches: 10 kΩ to 3V3 at each input, the contact to GND. Unused inputs to GND.

With SPI: Q7 to D12, CP to D13, SPI_MODE0, wert = SPI.transfer(0).

### Using it in Machinula

The value display shows the levels at D7 … D0.

### Good to know

- shiftIn sets the clock HIGH before each read. CP must therefore already be HIGH before loading, otherwise D7 is lost.
- Q7 is always active, there is no high-impedance state. If the IC shares MISO with others, the circuit check shows an error. Solution: read with shiftIn on separate pins.
- CE also acts as a clock: change CE only while CP is HIGH.
- After power-on, the register contains 0; in reality the content is random.
- Machinula does not calculate propagation delays inside the IC.

### Example (STM32duino)

```cpp
const uint32_t PL = D6;         // load (LOW)
const uint32_t CP = D5;         // shift clock
const uint32_t Q7 = D4;         // data

byte lesen() {
  digitalWrite(CP, HIGH);       // HIGH before loading, otherwise D7 is lost
  digitalWrite(PL, LOW);        // take over D0 ... D7
  digitalWrite(PL, HIGH);
  return shiftIn(Q7, CP, MSBFIRST);
}

void setup() {
  Serial.begin(9600);
  pinMode(PL, OUTPUT);
  pinMode(CP, OUTPUT);
  pinMode(Q7, INPUT);
  digitalWrite(PL, HIGH);
}

void loop() {
  byte wert = lesen();
  for (int i = 7; i >= 0; i--) Serial.print(bitRead(wert, i));   // D7 ... D0
  Serial.println();
  delay(500);
}
```

## E.38 A/D converter MCP3008 (SPI)

The MCP3008 A/D converter measures up to 8 voltages with 10 bits and sends the values over SPI.

![](../bilder/de/E.38-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **CH0 … CH7** | analog inputs, 0 V to VREF |
| **VDD** | supply 2.7 … 5.5 V |
| **VREF** | reference voltage, at most VDD – to 3V3 |
| **AGND, DGND** | ground, analog and digital – both to GND |
| **CLK** | clock – to D13 (SCK) |
| **DOUT** | data to the controller – to D12 (MISO) |
| **DIN** | data from the controller – to D11 (MOSI) |
| **CS** | select (LOW) – e.g. to D10 |

### Specifications

- 10 bits: value = 1024 · U / VREF, 0 … 1023
- SPI clock at most 1.35 MHz (at 2.7 V) or 3.6 MHz (at 5 V)
- SPI mode 0 or 3, most significant bit first

### How it works

One measurement is 3 bytes while CS is LOW: start bit 1, then mode and channel, then the result.

Second byte: 0x80 + channel · 16 measures CHx against GND. The value is in the lower 2 bits of the second response and in the third response.

Without the bit 0x80, the IC measures the difference between two neighboring channels, e.g. CH0 − CH1.

### Connecting it

VDD and VREF to 3V3, AGND and DGND to GND, CLK to D13, DOUT to D12, DIN to D11, CS to D10.

Pot: ends to 3V3 and GND, wiper to CH0.

### Using it in Machinula

The value display shows the channels read last and their values.

### Good to know

- The datasheet gives no maximum clock for 3.3 V. Machinula therefore warns above 1.35 MHz, or above 3.6 MHz with a supply of at least 4.5 V. The values stay correct in Machinula.
- With a clock below 10 kHz, the measurement becomes inaccurate in reality.
- An open input gives 0 in Machinula, in reality a random value.
- Machinula does not take the internal resistance of the source into account when sampling. In reality, the sampling capacitor (20 pF through 1 kΩ) needs a low-impedance source.
- In a differential measurement, the datasheet allows the negative input to differ from AGND by only ±100 mV. Machinula does not check this; negative differences give 0.
- If more than 24 clock pulses are sent, the bits follow again starting with the lowest bit, then zeros.

### Example (STM32duino)

```cpp
#include <SPI.h>

const uint32_t CS_AD = D10;     // CS of the MCP3008

int lesen(byte kanal) {         // 0 ... 7, result 0 ... 1023
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(CS_AD, LOW);
  SPI.transfer(0x01);                              // start bit
  byte hoch = SPI.transfer(0x80 | (kanal << 4));   // CHx against GND
  byte tief = SPI.transfer(0x00);
  digitalWrite(CS_AD, HIGH);
  SPI.endTransaction();
  return ((hoch & 0x03) << 8) | tief;
}

void setup() {
  Serial.begin(9600);
  pinMode(CS_AD, OUTPUT);
  digitalWrite(CS_AD, HIGH);
  SPI.begin();
}

void loop() {
  int wert = lesen(0);
  Serial.print("CH0 = ");
  Serial.print(wert);
  Serial.print("  U = ");
  Serial.print(wert * 3300L / 1024);
  Serial.println(" mV");
  delay(500);
}
```

## E.39 Level shifter 74HCT125

The 74HCT125 turns 3.3 V signals into 5 V signals. It has four identical channels.

![](../bilder/de/E.39-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1A … 4A** | inputs, HIGH from 2 V |
| **1Y … 4Y** | outputs with 5 V |
| **1OE … 4OE** | output enable (LOW) – to GND |
| **VCC** | supply 4.5 … 5.5 V – to 5V |
| **GND** | GND |

### Specifications

- Input HIGH from 2.0 V, LOW up to 0.8 V
- Supply 4.5 … 5.5 V
- Output current up to 6 mA

### How it works

If OE is LOW, output Y follows input A: 3.3 V at the input becomes 5 V at the output.

If OE is HIGH, the output is high-impedance, as if it were not connected.

### Connecting it

VCC to 5V, GND to GND. One channel per signal: controller pin to A, Y to the 5 V IC, OE to GND.

Unused channels: A to GND, OE to 5V. Y stays open.

### Using it in Machinula

With one probe at A and one at Y, “Signals” shows 3.3 V and 5 V.

### Good to know

- It only converts from 3.3 V to 5 V. Do not connect output Y to a controller pin.
- The 74HC125 (without T) does not help: at 5 V it needs about 3.5 V for HIGH.
- The datasheet does not define levels between 0.8 V and 2 V. Machinula reads them as LOW, and open inputs too.
- Below a supply of 4.5 V, the IC does not work in Machinula.
- Machinula does not calculate propagation delays inside the IC (about 10 ns).

### Example (STM32duino)

```cpp
const uint32_t SIGNAL = D7;     // to 1A

void setup() {
  pinMode(SIGNAL, OUTPUT);
}

void loop() {
  digitalWrite(SIGNAL, HIGH);   // 1A = 3.3 V, 1Y = 5 V
  delay(500);
  digitalWrite(SIGNAL, LOW);    // 1A = 0 V, 1Y = 0 V
  delay(500);
}
```

## E.40 LED matrix 8×8 (MAX7219)

The module has 64 LEDs in 8 rows and 8 columns. The MAX7219 drives them; the controller only sends register values over SPI.

![](../bilder/de/E.40-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **DIN** | data – through the 74HCT125 to D11 (MOSI) |
| **CLK** | clock – through the 74HCT125 to D13 (SCK) |
| **CS** | latch (LOAD), rising edge – through the 74HCT125 e.g. to D9 |
| **VCC** | supply 4.0 … 5.5 V – to 5V |
| **GND** | GND |
| **DOUT** | data for chaining, to DIN of the next matrix |
| **left side** | CLK, CS, GND and VCC are passed through |

### Specifications

- DIN, CLK and CS: HIGH from 3.5 V, LOW up to 0.8 V
- SPI clock at most 10 MHz, mode 0, most significant bit first
- 16 brightness levels: 1/32 to 31/32
- Current up to about 330 mA when all LEDs are on at full brightness

### How it works

A telegram has 16 bits: first the register number, then the value. The rising edge at CS latches it.

Registers 0x01 … 0x08 are the rows from top to bottom. Bit 7 is the left LED, bit 0 the right one.

0x09 decoding (0 = off, for the matrix), 0x0A brightness (0 … 15), 0x0B number of rows (7 = all eight), 0x0C operation (1 = on), 0x0F test (1 = all LEDs on).

The IC switches the rows on one after the other by itself, about 800 times per second. The controller does not have to repeat anything.

### Connecting it

VCC to 5V, GND to GND. Connect DIN, CLK and CS through a 74HCT125, because 3.3 V is not enough for HIGH.

Several modules: DOUT to DIN of the next one, pass CLK, CS, VCC and GND through. Then send 16 bits per module, the last module first, and set CS HIGH only at the end.

### Using it in Machinula

The value display shows the set brightness and the current.

### Good to know

- Connected directly to 3.3 V pins, the matrix stays dark in Machinula because the datasheet guarantees HIGH only from 3.5 V. In reality it may happen to work.
- After power-on, the IC is shut down: nothing lights up until register 0x0C is set to 0x01.
- The datasheet says nothing about the content of the row registers after power-on. Machinula starts with 0.
- CLK shifts even when CS is HIGH. Other ICs on the same SPI still do no harm: only the last 16 bits before the rising edge at CS are latched.
- Machinula calculates the current with 40 mA per LED (datasheet, R_SET = 9.53 kΩ), scaled by brightness and number of rows. The modules usually have 10 kΩ.
- Machinula shows the average brightness, no flicker. Fewer rows (register 0x0B) are brighter.
- Some modules have a differently wired matrix that rotates or mirrors the image. Machinula shows the FC-16 module with DIN on the right.

### Example (STM32duino)

```cpp
#include <SPI.h>

const uint32_t CS_MX = D9;      // CS (LOAD) of the matrix

const byte bild[8] = {          // rows from top to bottom
  0b00111100,
  0b01000010,
  0b10100101,
  0b10000001,
  0b10100101,
  0b10011001,
  0b01000010,
  0b00111100
};

void senden(byte reg, byte wert) {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(CS_MX, LOW);
  SPI.transfer(reg);
  SPI.transfer(wert);
  digitalWrite(CS_MX, HIGH);    // latch
  SPI.endTransaction();
}

void setup() {
  pinMode(CS_MX, OUTPUT);
  digitalWrite(CS_MX, HIGH);
  SPI.begin();
  senden(0x0F, 0);              // test off
  senden(0x09, 0);              // no decoding
  senden(0x0B, 7);              // all 8 rows
  for (int i = 0; i < 8; i++) senden(0x01 + i, bild[i]);
  senden(0x0C, 1);              // switch on
}

void loop() {
  for (int h = 0; h < 16; h++) {
    senden(0x0A, h);            // Brightness
    delay(100);
  }
}
```

## E.41 Inductor

An inductor stores energy in its magnetic field. Its current does not change abruptly. Together with a capacitor it forms a resonant circuit.

![](../bilder/de/E.41-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | terminal 1 |
| **2** | terminal 2 |

### Specifications

- Inductance in henries: 1 mH = 1000 µH
- Bourns RLB1014 series, e.g. 10 mH: 32 Ω, 45 mA, Q 50 at 79.6 kHz, self-resonance 0.3 MHz
- 100 µH: 0.85 Ω, 350 mA; 1 mH: 4.1 Ω, 160 mA; 100 mH: 300 Ω, 14 mA

### How it works

Connected to a voltage through a resistor, the current rises along an exponential curve: τ = L / R.

Resonant circuit: the energy swings back and forth between inductor and capacitor, f₀ = 1 / (2π · √(L · C)). The resistances damp the oscillation.

If the current is interrupted suddenly, a high voltage occurs. A flyback diode across the inductor prevents this.

### Connecting it

Series resonant circuit: D7 → 220 Ω → inductor → capacitor → GND, measured at the capacitor.

In addition, 220 Ω each from the node before the inductor to 3V3 and to GND: the voltage then only jumps between 1.1 V and 2.2 V, and the oscillation stays between 0 V and 3.3 V.

### Using it in Machinula

Choose the inductance in the context menu (right-click) while editing, 100 µH to 100 mH.

While running, right-click the wire to place a probe: the oscillation appears under “Signals”.

### Good to know

- Resistance, current, Q and self-resonance come from the datasheet (limits). Real inductors usually have slightly less resistance.
- The self-capacitance is calculated from the self-resonance and the core losses from Q. They limit the switch-off spike.
- In Machinula the core does not saturate; a warning reports too much current.
- Machinula does not calculate the protection diodes in the pins. A warning reports voltages below −0.3 V or above 5.5 V at a pin.
- In the example, analogRead itself takes about 0.2 ms. The measured curve therefore starts that much later after the step.
- Fast oscillations need many calculation steps. If the circuit oscillates all the time, the simulation runs more slowly.

### Example (STM32duino)

```cpp
// 100 mH and 100 nF: f0 = 1 / (2 * pi * sqrt(L * C)) = 1592 Hz
const uint32_t SPRUNG = D7;     // D7 -> 220 ohms -> node -> inductor -> capacitor -> GND
const uint32_t MESS = A0;       // A0 at the capacitor

void setup() {
  Serial.begin(115200);
  pinMode(SPRUNG, OUTPUT);
}

void loop() {
  // each pass measures one point, 20 us later every time
  for (int t = 0; t <= 2000; t += 20) {
    digitalWrite(SPRUNG, LOW);
    delay(10);                    // let the oscillation die down
    digitalWrite(SPRUNG, HIGH);   // voltage step
    delayMicroseconds(t);
    int wert = analogRead(MESS);
    Serial.print(t);
    Serial.print(" us: ");
    Serial.println(wert);
  }
}
```

## E.42 Matrix keypad 4×4

The matrix keypad has 16 keys but needs only 8 wires: 4 rows and 4 columns.

![](../bilder/de/E.42-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **R1 … R4** | rows from top to bottom – to four inputs |
| **C1 … C4** | columns from left to right – to four more pins |

### Specifications

- Keys 1 2 3 A, 4 5 6 B, 7 8 9 C, \* 0 # D
- 16 normally open contacts, no supply needed

### How it works

Each key connects one row to one column. Key 5, for example, connects R2 to C2.

The controller pulls only one column LOW at a time and then reads the four rows. If a row is LOW, the key at that crossing is pressed. Then it is the next column’s turn.

### Connecting it

Rows to four pins with INPUT_PULLUP, columns to four more pins. No resistors are needed then.

### Using it in Machinula

While running, press and hold a key; releasing it opens the contact again.

Property “bounces” in the context menu while editing: all keys then bounce for about 5 ms.

### Good to know

- Do not drive idle columns HIGH: two pressed keys in one row would then connect HIGH and LOW, a short circuit between two pins. INPUT_PULLUP as in the example is better.
- With three or more keys pressed, another key can appear to be pressed although nobody presses it.
- The order of the terminals is not the same on every keypad. Check a real one with a continuity tester.

### Example (STM32duino)

```cpp
const uint32_t ZEILE[4] = {D2, D3, D4, D5};     // R1 ... R4
const uint32_t SPALTE[4] = {D6, D7, D8, D9};    // C1 ... C4
const char TASTE[4][5] = {"123A", "456B", "789C", "*0#D"};
char alt = 0;

char lesen() {                                  // pressed key, 0 = none
  char taste = 0;
  for (int s = 0; s < 4; s++) {
    pinMode(SPALTE[s], OUTPUT);
    digitalWrite(SPALTE[s], LOW);               // only this column is LOW
    for (int z = 0; z < 4; z++) {
      if (digitalRead(ZEILE[z]) == LOW) taste = TASTE[z][s];
    }
    pinMode(SPALTE[s], INPUT_PULLUP);
  }
  return taste;
}

void setup() {
  Serial.begin(9600);
  for (int i = 0; i < 4; i++) {
    pinMode(ZEILE[i], INPUT_PULLUP);
    pinMode(SPALTE[i], INPUT_PULLUP);
  }
}

void loop() {
  char taste = lesen();
  if (taste != 0 && taste != alt) Serial.println(taste);
  alt = taste;
  delay(20);                                    // wait for the bouncing
}
```

## E.43 RFID reader ID-12LA (UART)

The RFID reader ID-12LA reads the number of a 125 kHz card and sends it as text over a UART line.

![](../bilder/de/E.43-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **VCC** | supply 2.8 … 5 V – to 3V3 |
| **GND** | ground – to GND |
| **RES** | reset – connect permanently to VCC |
| **FORM** | data format – to GND for text (ASCII) |
| **D0** | data for the UART – to PB7 (D0) |
| **D1** | data inverted – leave open |
| **TIR** | HIGH as long as a card is in front of the reader |
| **READ, CP, ANT1, ANT2** | for buzzer, other formats and antenna – leave open |

### Specifications

- 9600 baud, 8 data bits, no parity, 1 stop bit
- Cards according to EM4001 with 125 kHz
- Current consumption about 35 mA

### How it works

When a card enters the field of the reader, it draws its energy from it and sends its number. The reader outputs it once as a telegram of 16 bytes.

Telegram: STX (0x02), 10 characters card number, 2 characters checksum, CR, LF, ETX (0x03). The checksum is the XOR of the five data bytes.

### Connecting it

VCC and RES to 3V3, GND and FORM to GND, D0 of the reader to PB7 (D0 on the NUCLEO).

PA2 and PA3 belong to the console. The reader therefore needs a second UART: Serial1 at PB7 (RX) and PB6 (TX).

### Using it in Machinula

While running, three cards are shown next to the reader. A click holds a card in front of it, a second click takes it away.

They are the same cards as in the scenario “Access with RFID card”.

### Good to know

- The reader has a pin spacing of 2 mm and does not fit into the breadboard. It is drawn on an adapter board with 2.54 mm.
- READ, CP and ANT have no function in Machinula. Only the text format is available (FORM to GND).
- Machinula does not simulate reading range or reading errors.

### Example (STM32duino)

```cpp
Uart Serial1(PB7, PB6);         // RX = PB7 to D0 of the reader

void setup() {
  Serial.begin(9600);
  Serial1.begin(9600);
}

void loop() {
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\n');   // up to the end of line LF
    int start = zeile.indexOf((char)0x02);           // STX = start
    if (start >= 0) {
      Serial.print("Card: ");
      Serial.println(zeile.substring(start + 1, start + 11));
    }
  }
}
```

## E.44 Thermistor NTC 10 kΩ

The resistance of an NTC falls when it gets warmer. NTC stands for negative temperature coefficient.

![](../bilder/de/E.44-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1** | terminal 1 – e.g. to 3V3 |
| **2** | terminal 2 – to the analog input and through 10 kΩ to GND |

### Specifications

- 10 kΩ at 25 °C, B value 3977 K (Vishay NTCLE100E3103)
- 32.6 kΩ at 0 °C, 3.6 kΩ at 50 °C, 0.68 kΩ at 100 °C
- Range −40 … +125 °C

### How it works

Together with a fixed resistor, the NTC forms a voltage divider. The voltage in the middle depends on the temperature.

The characteristic is curved. Approximation with T in kelvin: R = 10 kΩ · e^(B · (1/T − 1/298.15 K)). Rearranged: 1/T = ln(R / 10 kΩ) / B + 1/298.15 K.

### Connecting it

3V3 → NTC → analog input → 10 kΩ → GND. Then warmer = higher voltage.

### Using it in Machinula

While running, point at the NTC and set the temperature with the slider or with − and +.

Set the initial value in the context menu while editing.

### Good to know

- Machinula uses the exact formula from the datasheet. The approximation with the B value deviates from it by less than 1 °C between 0 °C and 100 °C.
- In Machinula the NTC takes on the temperature immediately, in reality it needs several seconds. Machinula does not simulate heating by the measuring current.

### Example (STM32duino)

```cpp
const uint32_t NTC = A1;        // middle of the voltage divider

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);     // 0 ... 4095
}

void loop() {
  int x = analogRead(NTC);
  if (x > 0) {
    float r = 10000.0f * (4095 - x) / x;                            // resistance in ohms
    float t = 1 / (logf(r / 10000.0f) / 3977 + 1 / 298.15f) - 273.15f;
    Serial.print("Temperature: ");
    Serial.println(t, 1);
  }
  delay(500);
}
```

## E.45 4 NAND gates 74HC00

The 74HC00 contains four NAND gates. The output is LOW only if both inputs are HIGH.

![](../bilder/de/E.45-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1A, 1B … 4A, 4B** | inputs of gates 1 … 4 |
| **1Y … 4Y** | outputs of gates 1 … 4 |
| **VCC, GND** | supply 2 … 6 V, GND |

### Internal circuit

![](../bilder/de/E.45-2.webp){w=56}

### Specifications

- Four identical gates with two inputs each
- Supply 2 … 6 V, output at most 25 mA

### How it works

Y = not (A and B). For A B = 00, 01, 10, Y = 1; for 11, Y = 0.

Any other logic function can be built from NAND gates. Both inputs connected make an inverter.

Memory (RS flip-flop): 1Y to 2A and 2Y to 1B. A LOW at 1A sets 1Y to HIGH, a LOW at 2B resets it.

### Connecting it

VCC to 3V3, GND to GND. Inputs to pins of the controller or to push buttons with a pull resistor.

Connect all unused inputs to GND or VCC.

### Using it in Machinula

The chip works by itself. You can see the levels on the wires and with the probe.

### Good to know

- An open input counts as LOW in Machinula. In reality its level is random, so the circuit check warns.
- Machinula does not simulate delays in the chip (about 10 ns). A circuit that oscillates only because of the delay does not oscillate in Machinula.

### Example (STM32duino)

```cpp
const uint32_t EIN_A = D5;      // to 1A
const uint32_t EIN_B = D6;      // to 1B
const uint32_t AUS_Y = D4;      // to 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // truth table
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
```

## E.46 4 AND gates 74HC08

The 74HC08 contains four AND gates. The output is HIGH only if both inputs are HIGH.

![](../bilder/de/E.46-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1A, 1B … 4A, 4B** | inputs of gates 1 … 4 |
| **1Y … 4Y** | outputs of gates 1 … 4 |
| **VCC, GND** | supply 2 … 6 V, GND |

### Internal circuit

![](../bilder/de/E.46-2.webp){w=56}

### Specifications

- Four identical gates with two inputs each
- Supply 2 … 6 V, output at most 25 mA

### How it works

Y = A and B. For A B = 00, 01, 10, Y = 0; for 11, Y = 1.

An AND gate blocks or passes a signal: if B is LOW, the clock at A does not get through.

### Connecting it

VCC to 3V3, GND to GND. Inputs to pins of the controller or to push buttons with a pull resistor.

Connect all unused inputs to GND or VCC.

### Using it in Machinula

The chip works by itself. You can see the levels on the wires and with the probe.

### Good to know

- An open input counts as LOW in Machinula. In reality its level is random, so the circuit check warns.
- Machinula does not simulate delays in the chip (about 10 ns). A circuit that oscillates only because of the delay does not oscillate in Machinula.

### Example (STM32duino)

```cpp
const uint32_t EIN_A = D5;      // to 1A
const uint32_t EIN_B = D6;      // to 1B
const uint32_t AUS_Y = D4;      // to 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // truth table
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
```

## E.47 4 OR gates 74HC32

The 74HC32 contains four OR gates. The output is HIGH as soon as at least one input is HIGH.

![](../bilder/de/E.47-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1A, 1B … 4A, 4B** | inputs of gates 1 … 4 |
| **1Y … 4Y** | outputs of gates 1 … 4 |
| **VCC, GND** | supply 2 … 6 V, GND |

### Internal circuit

![](../bilder/de/E.47-2.webp){w=56}

### Specifications

- Four identical gates with two inputs each
- Supply 2 … 6 V, output at most 25 mA

### How it works

Y = A or B. For A B = 00, Y = 0; for 01, 10 and 11, Y = 1.

### Connecting it

VCC to 3V3, GND to GND. Inputs to pins of the controller or to push buttons with a pull resistor.

Connect all unused inputs to GND or VCC.

### Using it in Machinula

The chip works by itself. You can see the levels on the wires and with the probe.

### Good to know

- An open input counts as LOW in Machinula. In reality its level is random, so the circuit check warns.
- Machinula does not simulate delays in the chip (about 10 ns). A circuit that oscillates only because of the delay does not oscillate in Machinula.

### Example (STM32duino)

```cpp
const uint32_t EIN_A = D5;      // to 1A
const uint32_t EIN_B = D6;      // to 1B
const uint32_t AUS_Y = D4;      // to 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // truth table
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
```

## E.48 4 XOR gates 74HC86

The 74HC86 contains four XOR gates. The output is HIGH if the two inputs differ.

![](../bilder/de/E.48-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1A, 1B … 4A, 4B** | inputs of gates 1 … 4 |
| **1Y … 4Y** | outputs of gates 1 … 4 |
| **VCC, GND** | supply 2 … 6 V, GND |

### Internal circuit

![](../bilder/de/E.48-2.webp){w=56}

### Specifications

- Four identical gates with two inputs each
- Supply 2 … 6 V, output at most 25 mA

### How it works

Y = A exclusive-or B. For A B = 00 and 11, Y = 0; for 01 and 10, Y = 1.

Together with an AND gate it forms a half adder: XOR provides the sum, AND the carry.

### Connecting it

VCC to 3V3, GND to GND. Inputs to pins of the controller or to push buttons with a pull resistor.

Connect all unused inputs to GND or VCC.

### Using it in Machinula

The chip works by itself. You can see the levels on the wires and with the probe.

### Good to know

- An open input counts as LOW in Machinula. In reality its level is random, so the circuit check warns.
- Machinula does not simulate delays in the chip (about 10 ns). A circuit that oscillates only because of the delay does not oscillate in Machinula.

### Example (STM32duino)

```cpp
const uint32_t EIN_A = D5;      // to 1A
const uint32_t EIN_B = D6;      // to 1B
const uint32_t AUS_Y = D4;      // to 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // truth table
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
```

## E.49 6 inverters with Schmitt trigger 74HC14

The 74HC14 contains six inverters with Schmitt trigger. They turn slow or noisy signals into clean edges.

![](../bilder/de/E.49-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1A … 6A** | inputs of inverters 1 … 6 |
| **1Y … 6Y** | outputs of inverters 1 … 6 |
| **VCC, GND** | supply 2 … 6 V, GND |

### Internal circuit

![](../bilder/de/E.49-2.webp){w=56}

### Specifications

- Thresholds at 4.5 V typically 2.38 V (rising) and 1.40 V (falling)
- Supply 2 … 6 V, output at most 25 mA

### How it works

Y = not A. With a rising input the output switches at the upper threshold, with a falling input at the lower one. This gap is called hysteresis.

Debouncing: an RC element smooths the bouncing, the Schmitt trigger turns it into exactly one edge.

Clock generator: resistor from output to input, capacitor from input to GND. The capacitor swings between the two thresholds.

### Connecting it

Debouncing a push button: 10 kΩ from 1A to 3V3, 1 µF and the push button from 1A to GND, 1Y to the controller. 1Y is HIGH when pressed.

Connect all unused inputs to GND or VCC.

### Using it in Machinula

The chip works by itself. You can see the levels on the wires and with the probe.

### Good to know

- The datasheet gives no thresholds for 3.3 V. Machinula uses values in between: about 1.80 V and 0.98 V. Real chips deviate from this considerably.
- An open input counts as LOW in Machinula. In reality its level is random, so the circuit check warns.

### Example (STM32duino)

```cpp
const uint32_t EIN = D2;        // to 1Y of the 74HC14
volatile int anzahl = 0;
int alt = 0;

void zaehlen() {                // one edge per key press
  anzahl++;
}

void setup() {
  Serial.begin(9600);
  pinMode(EIN, INPUT);
  attachInterrupt(digitalPinToInterrupt(EIN), zaehlen, RISING);
}

void loop() {
  if (anzahl != alt) {
    alt = anzahl;
    Serial.print("Count: ");
    Serial.println(alt);
  }
}
```

## E.50 2 D flip-flops 74HC74

The 74HC74 contains two D flip-flops. Each stores one bit and takes it over with the rising clock edge.

![](../bilder/de/E.50-1.webp){w=37}

### Terminals

| Terminal | Meaning |
|---|---|
| **1D, 2D** | data |
| **1CP, 2CP** | clock, rising edge |
| **/1SD, /2SD** | set: LOW makes Q HIGH – otherwise to VCC |
| **/1RD, /2RD** | reset: LOW makes Q LOW – otherwise to VCC |
| **1Q, 2Q** | outputs |
| **/1Q, /2Q** | outputs inverted |
| **VCC, GND** | supply 2 … 6 V, GND |

### Internal circuit

![](../bilder/de/E.50-2.webp){w=56}

### Specifications

- Two independent flip-flops
- Supply 2 … 6 V, output at most 25 mA

### How it works

With every rising edge at CP, the level of D moves to the output Q. In between, Q stays unchanged, whatever D does.

Halving a clock: connect /1Q to 1D. Q then toggles with every clock edge, the frequency at Q is halved. Two stages divide by 4.

Shift register: 1Q to 2D, both clocks together.

### Connecting it

VCC, /1RD and /1SD to 3V3, GND to GND. In the example, /1Q is connected to 1D.

The second flip-flop needs defined levels too: /2RD and /2SD to 3V3, 2D and 2CP to GND.

### Using it in Machinula

The chip works by itself. You can see the levels on the wires and with the probe.

### Good to know

- After switching on, Q is LOW in Machinula, in reality it is random. If you need a defined start, reset with /1RD.
- A bouncing push button at the clock delivers several edges, the flip-flop then toggles several times. Debounce it first with a 74HC14 and an RC element.
- An open input counts as LOW in Machinula. In reality its level is random, so the circuit check warns.

### Example (STM32duino)

```cpp
const uint32_t TAKT = D5;       // to 1CP
const uint32_t AUS_Q = D4;      // to 1Q; /1Q is connected to 1D
int nummer = 0;

void setup() {
  Serial.begin(9600);
  pinMode(TAKT, OUTPUT);
  pinMode(AUS_Q, INPUT);
}

void loop() {
  digitalWrite(TAKT, HIGH);     // rising edge: Q takes over D
  nummer++;
  Serial.print("Edge ");
  Serial.print(nummer);
  Serial.print(": Q = ");
  Serial.println(digitalRead(AUS_Q));
  delay(250);
  digitalWrite(TAKT, LOW);      // nothing happens here
  delay(250);
}
```

## E.51 Wi-Fi module ESP32-C3 (UART)

The Wi-Fi module ESP32-C3 connects the controller to the network: fetching web pages, MQTT, TCP, UDP and a small web server of its own.

![](../bilder/de/E.51-1.webp){w=26}

### Terminals

| Terminal | Meaning |
|---|---|
| **5V** | supply – to 5V |
| **GND** | ground – to GND |
| **7** | module transmits (TX) – to PB7 (D0) |
| **6** | module receives (RX) – to PB6 (D1) |
| **3V3** | 3.3 V output of the module – leave open |
| **0 … 5, 8 … 10, 20, 21** | without function with the AT firmware – leave open |

### Specifications

- ESP32-C3 SuperMini board with 4 MB flash and USB-C
- AT firmware by Espressif (ESP-AT for ESP32-C3-MINI-1)
- UART with 115200 baud, 8 data bits, no parity, 1 stop bit
- 2.4 GHz Wi-Fi, briefly more than 300 mA while transmitting

### How it works

The controller sends lines of text (AT commands) to the module; the module handles Wi-Fi and networking and answers with text.

The PinWlan library takes care of the AT commands for you. It is in the project template under lib/PinWlan.

Web: get, post. MQTT: mqtt, publish, subscribe, receive. Free connection: connect, connectUdp, send, read, close. Your own web server: server, request, answer.

### Connecting it

5V to 5V, GND to GND, 7 to PB7 (D0) and 6 to PB6 (D1).

The RFID reader needs the same UART. The two do not work together.

### Using it in Machinula

Simulated network (default): every Wi-Fi works, and every broker address with port 1883 leads to a built-in broker. Other web pages, TCP and UDP do not answer.

Your own web page: once the web server is running, a click on the module opens it next to the circuit. This works without a network and in the HTML version too.

Real network (VS Code only): right-click the module → Real network. The module then uses the network connection of the computer. Machinula forgets the setting when it is closed.

Pointer on the module: the display shows the state and, in the real network, the address for other browsers.

Use the real network only at speed 1×. While paused, the program does not answer.

### Good to know

- You have to load the AT firmware onto the real module once via USB. The manual explains how (chapter 5.13).
- Unplug the USB cable from the module before applying 5V from the NUCLEO.
- Limits: about 2500 characters for a web page of your own, 1500 for an answer from the web, 230 for an MQTT message with its topic. The manual lists all limits (Chapter 5.13).
- Web server with port 80: if the port is blocked or in use on the computer, Machinula takes 8080 or the next free one. The real module always has port 80.
- Up to 4 browsers can be connected at the same time. In Machinula further ones wait a moment, the real module turns them away.
- If the broker goes down, the module reconnects by itself after about 10 s and subscribes again.
- The module does not check certificates, neither with https nor with MQTT on port 8883 (encrypted). On public brokers anyone can read along, so do not send anything personal.
- A command may be at most 256 characters long. Longer messages with publish fail.

### Example (STM32duino)

```cpp
#include <PinWlan.h>
Uart Serial1(PB7, PB6);         // RX = PB7 to 7, TX = PB6 to 6
PinWlan wlan(Serial1);
String topic, text;

void setup() {
  Serial.begin(9600);
  wlan.begin("Schulnetz", "passwort");
  if (wlan.mqtt("test.mosquitto.org", "klasse-4711-gruppe1")) Serial.println("Broker ok");
  wlan.subscribe("klasse-4711/gruppe1/#");
  wlan.publish("klasse-4711/gruppe1/temp", "21.5");
}

void loop() {
  if (wlan.receive(topic, text)) {
    Serial.println(topic + " = " + text);
  }
}
```
