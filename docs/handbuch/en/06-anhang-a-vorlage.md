# Appendix A Template and starter sketches

## A.1 The template

This is what `src/main.cpp` looks like in the template. For your own programs, change the header and replace the rest.

For the Arduino IDE, the same template is available as the ZIP file **machinula-template-arduino.zip**. The program in it is called `Blinkly/Blinkly.ino` (without the line `#include <Arduino.h>`, which the Arduino IDE adds itself). Setting up and loading: Section 2.8.

```cpp
#include <Arduino.h>

// =====================================================================================
// Blinkly – template for Machinula
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// Name:    ____________________     Class: ________      Date: __________
//
// Task: The green LED LD4 on the NUCLEO blinks: 0.5 s on, 0.5 s off (1 Hz).
//       With every change, the console shows “LED on” or “LED off”.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA5  (D13)  output   LED LD4      HIGH = on
//
// How to test it in the Machinula simulator:
//   1. Build: click the check mark ✓ at the top right (PlatformIO: Build).
//   2. Open Machinula (Command Palette: “Machinula: Open simulator”) – the firmware.elf is found automatically.
//   3. Choose the scenario “Blinkly” and press ► Start.

// ---------- Pins ----------
const uint32_t PIN_LED = PA5;      // D13, LED LD4

// ---------- Settings ----------
const uint32_t HALBE_PERIODE_MS = 500;   // 0.5 s on, 0.5 s off

void setup() {
  Serial.begin(9600);              // console (in the simulator: area “Console (Serial)”)
  pinMode(PIN_LED, OUTPUT);
  Serial.println("Blinkly starting");
}

void loop() {
  digitalWrite(PIN_LED, HIGH);     // LED on
  Serial.println("LED on");
  delay(HALBE_PERIODE_MS);

  digitalWrite(PIN_LED, LOW);      // LED off
  Serial.println("LED off");
  delay(HALBE_PERIODE_MS);
}
```

And this is the content of `platformio.ini` (normally do not change it):

```ini
; Machinula – template (NUCLEO-C031C6, PlatformIO, Arduino/STM32duino)
; Do not delete the folder boards/: older ststm32 platforms do not know the board otherwise.

[env:nucleo_c031c6]
platform = ststm32
board = nucleo_c031c6
framework = arduino

; Pin assignment of the NUCLEO (D0…D15, A0…A5, LED_BUILTIN = PA5)
board_build.mcu = stm32c031c6tx
board_build.variant = STM32C0xx/C031C(4-6)(T-U)
board_build.arduino.variant_h = variant_NUCLEO_C031C6.h
; SERIAL_RX_BUFFER_SIZE: receive buffer of the UART, needed by the Wi-Fi module (lib/PinWlan)
build_flags =
    -DSTM32C031xx
    -DSERIAL_RX_BUFFER_SIZE=256

upload_protocol = stlink
debug_tool = stlink
; matches Serial.begin(9600) in the sketch
monitor_speed = 9600

; only needed for the code lock (Keypad.h), does no harm otherwise
lib_deps = chris--a/Keypad@^3.1.1
```

## A.2 Starter sketches for the scenarios

These sketches save you some typing. The gaps are marked with TODO. `#include <Arduino.h>` always goes at the very top. If a sketch lacks `setup()` or `loop()`, add the function yourself. The names in the programs are German; the comments explain them.

### For 4.1 Blinkly

```cpp
const int P_LED = PA5;      // D13, green LED LD4

void setup() {
  // TODO: set up P_LED as an output
}

void loop() {
  // TODO: switch LED on, wait, switch off, wait
}
```

### For 4.2 Traffic light

```cpp
const int P_ROT   = PA11;
const int P_GELB  = PA1;
const int P_GRUEN = PA6;

void setup() {
  // TODO: set up all three pins as outputs
}

void loop() {
  // TODO: the four phases one after the other
}
```

### For 4.3 Traffic light with induction loop

```cpp
const int P_ROT     = PA11;
const int P_GELB    = PA1;
const int P_GRUEN   = PA6;
const int P_SCHLEIFE = PA7;   // HIGH = car is on the loop

void setup() {
  pinMode(P_SCHLEIFE, INPUT_PULLDOWN);
  // TODO: lamps as outputs, idle state red
}

void loop() {
  // TODO 1. wait until a car comes
  // TODO 2. one traffic light cycle
  // TODO 3. wait until the car is gone
}
```

### For 4.4 Traffic light with induction loop and 7-segment display

```cpp
unsigned char ziffern[10] = {
  0x3F,   // 0
  0x06,   // 1
  // TODO: 2 … 9
};

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();   // switch on the clock for port B
  GPIOB->MODER = 0x1555;          // PB0 … PB6 as outputs
  // TODO: the rest as in “Traffic light with induction loop”
}

void loop() {
  GPIOB->ODR = ziffern[0];        // show digit 0
  // TODO: Countdown
}
```

### For 4.5 Visitor counter with push button

```cpp
const int P_TASTER = PA7;     // to GND: pressed = LOW
const int P_RESET  = PA0;     // to GND: pressed = LOW
const int P_FREI   = PA6;
const int P_VOLL   = PA11;
unsigned char ziffern[10] = { /* TODO: bit patterns from scenario 4.4 */ };

volatile int besucher = 0;

static HardwareTimer stoppuhr = HardwareTimer(TIM3);   // from stage 3 (stopwatch)

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();
  GPIOB->MODER = 0x1555;      // PB0 … PB6 as outputs
  pinMode(P_TASTER, INPUT_PULLUP);
  pinMode(P_RESET, INPUT_PULLUP);
  // TODO: lamps as outputs
}

void loop() {
  // TODO: evaluate the buttons, set display and lamps
}
```

### For 4.6 Stepper motor with H-bridge

```cpp
const int P_IN1 = D3;    // PB3  H-bridge A
const int P_IN2 = D5;    // PB4
const int P_IN3 = D6;    // PB5  H-bridge B
const int P_IN4 = D10;   // PB0

void setzeSpulen(int a1, int a2, int b1, int b2) {
  // TODO: set the four outputs
}

void setup() {
  Serial.begin(9600);
  // TODO: all four pins as outputs
}

void loop() {
  // TODO: step sequence
}
```

### For 4.7 Code lock with matrix keypad

```cpp
const int P_GRUEN = D10;   // PB0
const int P_ROT   = D11;   // PA7
const int P_TUER  = D12;   // PA6

int zeilen[4]  = {D9, D8, D7, D6};   // R1…R4: PC7, PA9, PA15, PB5
int spalten[4] = {D5, D4, D3, D2};   // C1…C4: PB4, PB10, PB3, PA10

// keys row by row: index = row · 4 + column
char tasten[16] = {'1', '2', '3', 'A',
                   '4', '5', '6', 'B',
                   '7', '8', '9', 'C',
                   '*', '0', '#', 'D'};
String eingabe = "";

char leseTaste() {
  // TODO: returns the pressed key or 0
  return 0;
}

void setup() {
  Serial.begin(9600);
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  for (int i = 0; i < 4; i++) {
    pinMode(zeilen[i], INPUT_PULLUP);
    pinMode(spalten[i], INPUT);
  }
}

void loop() {
  char taste = leseTaste();
  // TODO: evaluate the key
  delay(20);
}
```

### For 4.8 Level crossing with train

```cpp
const int P_LAMPE_LINKS  = PA1;
const int P_LAMPE_RECHTS = PA6;
const int P_SCHRANKE     = PA11;   // HIGH = lower
const int P_KONTAKT_EIN  = PA7;
const int P_KONTAKT_AUS  = PA0;
const int P_UNTEN        = PA4;
const int P_OBEN         = PB1;

static HardwareTimer blinkTimer = HardwareTimer(TIM3);
volatile bool halbeSekunde = false;

void isr_HalbeSekunde() {
  halbeSekunde = true;
}

void setup() {
  // TODO: set up inputs and outputs
  // TODO: set prescaler and overflow for 0.5 s
  blinkTimer.attachInterrupt(isr_HalbeSekunde);
  blinkTimer.resume();
}

void loop() {
  // TODO
}
```

### For 4.9 Speed measurement with capture/compare

```cpp
const int P_LICHTSCHRANKE = PB4;       // D5, TIM3 channel 1

static HardwareTimer messTimer = HardwareTimer(TIM3);
volatile int captureAlt = 0;
volatile int captureNeu = 0;

void isr_Drehzahl() {
  captureAlt = captureNeu;
  captureNeu = messTimer.getCaptureCompare(1);
}

void setup() {
  Serial.begin(9600);
  messTimer.setPrescaleFactor(4800);   // 10 kHz
  messTimer.setOverflow(65536);        // full 16 bits
  messTimer.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_LICHTSCHRANKE);
  messTimer.attachInterrupt(1, isr_Drehzahl);
  messTimer.resume();
}

void loop() {
  // TODO: calculate the difference and the speed, print them
  delay(500);
}
```

### For 4.10 Bottle conveyor with counter

```cpp
const int P_START         = PA10;  // D2, to GND
const int P_LICHTSCHRANKE = PA4;   // A2, LOW = bottle
const int P_DREHGEBER     = PA6;   // D12, TIM3 channel 1
const int P_MOTOR         = PA9;   // D8
const int P_WARN          = PA15;  // D7

volatile int  flaschenAnzahl = 0;
volatile int  sollmenge = 0;
volatile bool startAnforderung = false;
unsigned char ziffern[10] = { /* TODO: bit patterns from scenario 4.4 */ };

static HardwareTimer timerBlink   = HardwareTimer(TIM14);
static HardwareTimer timerCapture = HardwareTimer(TIM3);
static HardwareTimer stoppuhr     = HardwareTimer(TIM16);

void isr_Start()   { /* TODO */ }
void isr_Flasche() { /* TODO */ }
void isr_Blink()   { /* TODO */ }
void isr_Capture() { /* TODO */ }
```

### For 4.11 Awning with wind sensor

```cpp
const int P_TASTER    = PA10;  // D2, to GND
const int P_ENDLAGE   = PA4;   // A2, HIGH = fully retracted
const int P_WIND      = PC7;   // D9, TIM3 channel 2
const int P_AUSFAHREN = PA9;   // D8
const int P_EINFAHREN = PA1;   // A1
const int P_WARN      = PA15;  // D7

#define STOPP     0
#define AUSFAHREN 1
#define EINFAHREN 2

unsigned char ziffern[10] = { /* TODO: bit patterns from scenario 4.4 */ };

static HardwareTimer timerBlink = HardwareTimer(TIM14);
static HardwareTimer timerWind  = HardwareTimer(TIM3);
static HardwareTimer stoppuhr   = HardwareTimer(TIM16);   // for debouncing

void fahreMotor(int richtung) { /* TODO */ }
void isr_Taster()      { /* TODO */ }
void isr_Endschalter() { /* TODO */ }
void isr_Blink()       { /* TODO */ }
void isr_Wind()        { /* TODO */ }
```

### For 4.12 Servo motor

```cpp
const int P_SERVO = D9;            // PC7

int winkelZuWert(int winkel) {
  // TODO: angle → pulse width → duty cycle → value 0 … 65535
  return 0;
}

void setup() {
  analogWriteFrequency(50);        // 50 Hz → period 20 ms
  analogWriteResolution(16);       // values 0 … 65535
}

void loop() {
  // TODO: change the angle and output it
}
```

### For 4.13 Barrier with servo

```cpp
const int P_SERVO = D9;            // PC7
const int OBEN  = 0;               // up – TODO: value for 1.0 ms
const int UNTEN = 0;               // down – TODO: value for 2.0 ms

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);
  analogWriteResolution(16);
}

void loop() {
  // TODO
}
```

### For 4.14 Bottle conveyor

```cpp
const int P_MOTOR     = PB4;   // PWM
const int P_LAMPE     = PA6;
const int P_START     = PA7;   // all buttons to GND
const int P_STOP      = PA0;
const int P_SCHNELLER = PA1;
const int P_LANGSAMER = PA4;

int soll = 0;          // target duty cycle in %

void setup() {
  // TODO: set up the pins
  analogWriteFrequency(1000);   // 1 kHz
  analogWriteResolution(8);     // values 0 … 255
}

void loop() {
  // TODO: evaluate the buttons, switch motor and lamp
  delay(10);
}
```

### For 4.15 Water tank with level sensor

```cpp
const int P_SENSOR = A0;           // PA0
const int P_PUMPE  = D12;          // PA6

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);        // values 0 … 4095
  pinMode(P_PUMPE, OUTPUT);
}

void loop() {
  int x = analogRead(P_SENSOR);
  // TODO: convert, switch the pump, print
  delay(20);
}
```

### For 4.16 Twilight switch

```cpp
const int P_SENSOR = A0;           // PA0
const int P_LAMPE  = D12;          // PA6

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  pinMode(P_LAMPE, OUTPUT);
}

void loop() {
  int x = analogRead(P_SENSOR);
  // TODO: switch the lamp
  delay(20);
}
```

### For 4.17 Cinema with dimmable light

```cpp
const int P_FILM  = D2;         // PA10, button “Start film”
const int P_LICHT = D3;         // PB3, button “Lights on”
const int P_DAC   = D13;        // PA5, D/A converter

int x = 4095;                   // output value, 4095 = full brightness

void setup() {
  // TODO: set up both buttons as inputs with pull-up
  analogWriteResolution(12);    // values 0 … 4095
  analogWrite(P_DAC, x);        // lights on
}

void loop() {
  // TODO: check the buttons, dim the lights
  delay(20);
}
```

### For 4.18 Access with RFID card

```cpp
const int P_RX    = PB7;       // D0
const int P_TX    = PB6;       // D1
const int P_GRUEN = D10;       // PB0
const int P_ROT   = D11;       // PA7
const int P_TUER  = D12;       // PA6

Uart Serial1(P_RX, P_TX);
String telegramm = "";

void setup() {
  Serial.begin(9600);          // console
  Serial1.begin(9600);         // RFID reader
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
}

void loop() {
  if (Serial1.available()) {
    char zeichen = Serial1.read();
    // TODO: evaluate the character
  } else {
    delay(10);
  }
}
```

### For 4.19 Weather station with MQTT

The setup is a little longer here, but it is complete. You continue programming below it. The finished parts are identical in the sample solution (Appendix D.19); the starter sketch only lacks `pruefeMeldung()`, the part “connect to the broker” in `verbinde()` and the publishing in `messeUndSende()`.

```cpp
// is called for every line that arrives
void pruefeMeldung(String zeile) {
  // TODO (stage 4)
}

void verbinde() {
  sendeBefehl("AT");
  sendeBefehl("AT+CWMODE=1");                            // join a Wi-Fi network
  sendeBefehl("AT+CWJAP=\"Schule\",\"geheim\"");         // name, password
  // TODO: connect to the broker
}

// in messeUndSende() after measuring:
  // TODO: publish the values, zehntelText() turns them into text
```

The most important AT commands:

```cpp
// Important AT commands (LinkID always 0):
// AT+MQTTUSERCFG=0,1,"<client ID>","","",0,0,""
// AT+MQTTCONNCFG=0,<keepalive>,0,"<will topic>","<will message>",<QoS>,<retain>
// AT+MQTTCONN=0,"192.168.1.10",1883,1
// AT+MQTTPUB=0,"<topic>","<message>",<QoS>,<retain>
// AT+MQTTSUB=0,"<topic>",<QoS>
// incoming message: +MQTTSUBRECV:0,"<topic>",<length>,<message>
```

### For 4.20 Indicator lights with shift register

```cpp
#include <SPI.h>

const int P_RCLK       = D10;  // PB0, latch
const int P_STOERUNG   = D2;   // PA10, button to GND
const int P_QUITTIEREN = D3;   // PB3, button to GND

void sende(unsigned char bitmuster) {
  // TODO
}

void setup() {
  pinMode(P_RCLK, OUTPUT);
  pinMode(P_STOERUNG, INPUT_PULLUP);
  pinMode(P_QUITTIEREN, INPUT_PULLUP);
  SPI.setMOSI(D11);
  SPI.setMISO(D12);
  SPI.setSCLK(D13);
  SPI.begin();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
}

void loop() {
  // TODO
  delay(20);
}
```

### For 4.21 Traffic light via I2C port expander

```cpp
#include <Wire.h>

const int ADRESSE = 0x20;
// LED is on when bit = 0:
const int ROT     = 0b11111110;
const int ROTGELB = 0b11111100;
const int GRUEN   = 0b11111011;
const int GELB    = 0b11111101;

void schreibe(int bitmuster) {
  // TODO
}

void setup() {
  Serial.begin(9600);
  Wire.setSCL(PB8);      // D15
  Wire.setSDA(PB9);      // D14
  Wire.begin();
  Wire.setClock(100000);
}

void loop() {
  // TODO
  delay(20);
}
```
