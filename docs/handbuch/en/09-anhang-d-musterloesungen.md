# Appendix D Sample solutions (source code)

All sample solutions were built with PlatformIO (STM32duino 3.x) and tested in Machinula. They only use the basic commands from Appendix B; `millis()` and ready-made libraries such as `Keypad.h` are not needed. Variable and function names are German; the comments are in English.

- `#include <Arduino.h>` is only needed for PlatformIO.
- Some of the programs behind **Sample solution** in Machinula (menu Choose program ▾) are older versions. They behave in the same way but sometimes use other commands (for example millis() or Keypad.h). Their console output is in German.

## D.1 Blinkly

```cpp
// SAMPLE SOLUTION: Blinkly
// Task: The green LED LD4 blinks: 0.5 s on, 0.5 s off.
#include <Arduino.h>

const int P_LED = PA5;       // D13, LED LD4 (HIGH = on)

void setup() {
  pinMode(P_LED, OUTPUT);
}

void loop() {
  digitalWrite(P_LED, HIGH);   // LED on
  delay(500);
  digitalWrite(P_LED, LOW);    // LED off
  delay(500);
}
```

## D.2 Traffic light

```cpp
// SAMPLE SOLUTION: Traffic light
// Task: red (5 s) → red + yellow (2 s) → green (5 s) → yellow (1 s) → red again.
#include <Arduino.h>

const int P_ROT   = PA11;
const int P_GELB  = PA1;     // A1
const int P_GRUEN = PA6;     // D12

// Set the lamps and hold the phase for some time
void zeigePhase(int rot, int gelb, int gruen, int dauer) {
  digitalWrite(P_ROT, rot);
  digitalWrite(P_GELB, gelb);
  digitalWrite(P_GRUEN, gruen);
  delay(dauer);
}

void setup() {
  pinMode(P_ROT, OUTPUT);
  pinMode(P_GELB, OUTPUT);
  pinMode(P_GRUEN, OUTPUT);
}

void loop() {
  zeigePhase(HIGH, LOW,  LOW,  5000);   // red
  zeigePhase(HIGH, HIGH, LOW,  2000);   // red + yellow
  zeigePhase(LOW,  LOW,  HIGH, 5000);   // green
  zeigePhase(LOW,  HIGH, LOW,  1000);   // yellow
}
```

## D.3 Traffic light with induction loop

```cpp
// SAMPLE SOLUTION: Traffic light with induction loop
// Task: A car on the loop starts exactly one traffic light cycle.
#include <Arduino.h>

const int P_ROT      = PA11;
const int P_GELB     = PA1;    // A1
const int P_GRUEN    = PA6;    // D12
const int P_SCHLEIFE = PA7;    // D11, HIGH = car is on the loop

void zeigePhase(int rot, int gelb, int gruen, int dauer) {
  digitalWrite(P_ROT, rot);
  digitalWrite(P_GELB, gelb);
  digitalWrite(P_GRUEN, gruen);
  delay(dauer);
}

void setup() {
  pinMode(P_SCHLEIFE, INPUT_PULLDOWN);   // reliably LOW without a car
  pinMode(P_ROT, OUTPUT);
  pinMode(P_GELB, OUTPUT);
  pinMode(P_GRUEN, OUTPUT);
  zeigePhase(HIGH, LOW, LOW, 0);         // idle state: red
}

void loop() {
  // 1. Wait until a car drives onto the loop
  while (digitalRead(P_SCHLEIFE) == LOW) {
    delay(10);
  }
  // 2. One cycle
  zeigePhase(HIGH, LOW,  LOW,  5000);    // red
  zeigePhase(HIGH, HIGH, LOW,  2000);    // red + yellow
  zeigePhase(LOW,  LOW,  HIGH, 5000);    // green
  zeigePhase(LOW,  HIGH, LOW,  1000);    // yellow
  zeigePhase(HIGH, LOW,  LOW,  0);       // red again
  // 3. Continue only when the car has left the loop
  while (digitalRead(P_SCHLEIFE) == HIGH) {
    delay(10);
  }
}
```

## D.4 Traffic light with induction loop and 7-segment display

```cpp
// SAMPLE SOLUTION: Traffic light with induction loop and 7-segment display
// Task: As in “Traffic light with induction loop”; the display also shows the remaining time of the phase. Without a car: minus sign.
#include <Arduino.h>

const int P_ROT      = PA11;
const int P_GELB     = PA1;    // A1
const int P_GRUEN    = PA6;    // D12
const int P_SCHLEIFE = PA7;    // D11, HIGH = car is on the loop

// Segment patterns 0…9: PB0 = a, PB1 = b, … PB6 = g (HIGH = segment on)
unsigned char ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                             0x6D, 0x7D, 0x07, 0x7F, 0x6F};
const int MINUS = 0x40;        // segment g only

void setzeAmpel(int rot, int gelb, int gruen) {
  digitalWrite(P_ROT, rot);
  digitalWrite(P_GELB, gelb);
  digitalWrite(P_GRUEN, gruen);
}

// Set the lamps, then count down the seconds (e.g. 5, 4, 3, 2, 1)
void zeigePhase(int rot, int gelb, int gruen, int sekunden) {
  setzeAmpel(rot, gelb, gruen);
  for (int s = sekunden; s >= 1; s--) {
    GPIOB->ODR = ziffern[s];
    delay(1000);
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();          // switch on the clock for port B
  GPIOB->MODER = 0x1555;                 // PB0…PB6 as outputs
  pinMode(P_SCHLEIFE, INPUT_PULLDOWN);   // reliably LOW without a car
  pinMode(P_ROT, OUTPUT);
  pinMode(P_GELB, OUTPUT);
  pinMode(P_GRUEN, OUTPUT);
  setzeAmpel(HIGH, LOW, LOW);            // idle state: red
  GPIOB->ODR = MINUS;
}

void loop() {
  // 1. Wait until a car drives onto the loop
  while (digitalRead(P_SCHLEIFE) == LOW) {
    delay(10);
  }
  // 2. One cycle with countdown display
  zeigePhase(HIGH, LOW,  LOW,  5);       // red
  zeigePhase(HIGH, HIGH, LOW,  2);       // red + yellow
  zeigePhase(LOW,  LOW,  HIGH, 5);       // green
  zeigePhase(LOW,  HIGH, LOW,  1);       // yellow
  setzeAmpel(HIGH, LOW, LOW);            // red again
  GPIOB->ODR = MINUS;
  // 3. Continue only when the car has left the loop
  while (digitalRead(P_SCHLEIFE) == HIGH) {
    delay(10);
  }
}
```

## D.5 Visitor counter with push button

```cpp
// SAMPLE SOLUTION: Visitor counter with push button (bouncing)
// Task: Every press counts exactly one visitor. Debouncing uses an external interrupt and a timer as a stopwatch.
#include <Arduino.h>

const int P_TASTER = PA7;      // D11, to GND: pressed = LOW
const int P_RESET  = PA0;      // A0,  to GND: pressed = LOW
const int P_FREI   = PA6;      // D12, green lamp
const int P_VOLL   = PA11;     // red lamp
const int MAX_BESUCHER = 9;
const int SPERRZEIT = 30;      // ms, must be longer than the bouncing

// Segment patterns 0…9: PB0 = a, … PB6 = g
unsigned char ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                             0x6D, 0x7D, 0x07, 0x7F, 0x6F};

volatile int besucher = 0;     // volatile: is changed in the ISR

static HardwareTimer stoppuhr = HardwareTimer(TIM3);   // counts milliseconds

// Runs on EVERY edge at PA7, because the button bounces when pressed and when released.
// Only counts if the button is pressed AND there were at least 30 ms of rest before.
void isr_Taster() {
  if (digitalRead(P_TASTER) == LOW && stoppuhr.getCount() >= SPERRZEIT) {
    if (besucher < MAX_BESUCHER) {
      besucher++;
    }
  }
  stoppuhr.setCount(0);        // restart the stopwatch on every edge
}

void zeigeAnzahl() {
  GPIOB->ODR = ziffern[besucher];
  if (besucher < MAX_BESUCHER) {
    digitalWrite(P_FREI, HIGH);
    digitalWrite(P_VOLL, LOW);
  } else {
    digitalWrite(P_FREI, LOW);
    digitalWrite(P_VOLL, HIGH);
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();      // switch on the clock for port B
  GPIOB->MODER = 0x1555;             // PB0…PB6 as outputs
  pinMode(P_TASTER, INPUT_PULLUP);
  pinMode(P_RESET, INPUT_PULLUP);
  pinMode(P_FREI, OUTPUT);
  pinMode(P_VOLL, OUTPUT);
  stoppuhr.setPrescaleFactor(48000); // 48 MHz / 48000 = 1 kHz → 1 step = 1 ms
  stoppuhr.setOverflow(65536);       // full 16 bits
  stoppuhr.resume();
  attachInterrupt(digitalPinToInterrupt(P_TASTER), isr_Taster, CHANGE);
}

void loop() {
  if (digitalRead(P_RESET) == LOW) { // bouncing does no harm here
    besucher = 0;
  }
  zeigeAnzahl();
  delay(10);
}
```

## D.6 Stepper motor with H-bridge

```cpp
// SAMPLE SOLUTION: Stepper motor with H-bridge
// Task: 6 full steps forward, 6 backward (300 ms each), step counter on the console.
#include <Arduino.h>

const int P_IN1 = D3;    // PB3  H-bridge A → coil A
const int P_IN2 = D5;    // PB4
const int P_IN3 = D6;    // PB5  H-bridge B → coil B
const int P_IN4 = D10;   // PB0

int nummer = 0;          // current position in the sequence (0…3)
int zaehler = 0;         // forward +1, backward −1

void setzeSpulen(int a1, int a2, int b1, int b2) {
  digitalWrite(P_IN1, a1);
  digitalWrite(P_IN2, a2);
  digitalWrite(P_IN3, b1);
  digitalWrite(P_IN4, b2);
}

void macheSchritt(int n) {
  switch (n) {
    case 0: setzeSpulen(HIGH, LOW, LOW, LOW); break;   // A+
    case 1: setzeSpulen(LOW, LOW, HIGH, LOW); break;   // B+
    case 2: setzeSpulen(LOW, HIGH, LOW, LOW); break;   // A−
    case 3: setzeSpulen(LOW, LOW, LOW, HIGH); break;   // B−
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(P_IN1, OUTPUT);
  pinMode(P_IN2, OUTPUT);
  pinMode(P_IN3, OUTPUT);
  pinMode(P_IN4, OUTPUT);
}

void loop() {
  for (int i = 0; i < 6; i++) {        // forward
    nummer = (nummer + 1) % 4;
    macheSchritt(nummer);
    zaehler++;
    Serial.print("forward: ");
    Serial.println(zaehler);
    delay(300);
  }
  for (int i = 0; i < 6; i++) {        // backward: +3 equals −1
    nummer = (nummer + 3) % 4;
    macheSchritt(nummer);
    zaehler--;
    Serial.print("backward: ");
    Serial.println(zaehler);
    delay(300);
  }
  delay(1000);
}
```

## D.7 Code lock with matrix keypad

```cpp
// SAMPLE SOLUTION: Code lock with matrix keypad
// Task: Code “1234”, confirm with #, * deletes. Correct: green LED + door 3 s. Wrong: red LED 1 s.
#include <Arduino.h>

const int P_GRUEN = D10;       // PB0
const int P_ROT   = D11;       // PA7
const int P_TUER  = D12;       // PA6

int zeilen[4]  = {D9, D8, D7, D6};   // R1…R4: PC7, PA9, PA15, PB5
int spalten[4] = {D5, D4, D3, D2};   // C1…C4: PB4, PB10, PB3, PA10

// keys row by row: index = row · 4 + column
char tasten[16] = {'1', '2', '3', 'A',
                   '4', '5', '6', 'B',
                   '7', '8', '9', 'C',
                   '*', '0', '#', 'D'};

String eingabe = "";
char letzteTaste = 0;

// Returns the key that is currently pressed, or 0
char leseTaste() {
  char gefunden = 0;
  for (int s = 0; s < 4; s++) {
    pinMode(spalten[s], OUTPUT);           // set this column LOW
    digitalWrite(spalten[s], LOW);
    for (int z = 0; z < 4; z++) {
      if (digitalRead(zeilen[z]) == LOW) { // row reads LOW → key pressed
        gefunden = tasten[z * 4 + s];
      }
    }
    pinMode(spalten[s], INPUT);            // release the column again
  }
  return gefunden;
}

void pruefeCode() {
  if (eingabe.equals("1234")) {
    Serial.println("Code correct - door open");
    digitalWrite(P_GRUEN, HIGH);
    digitalWrite(P_TUER, HIGH);
    delay(3000);
    digitalWrite(P_GRUEN, LOW);
    digitalWrite(P_TUER, LOW);
  } else {
    Serial.println("Wrong code");
    digitalWrite(P_ROT, HIGH);
    delay(1000);
    digitalWrite(P_ROT, LOW);
  }
  eingabe = "";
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
  if (taste != 0 && taste != letzteTaste) {   // only when pressed, not all the time
    if (taste == '*') {
      eingabe = "";
      Serial.println("deleted");
    } else if (taste == '#') {
      pruefeCode();
    } else if (eingabe.length() < 6) {
      eingabe.concat(taste);
      Serial.print("*");                      // do not show the digits
    }
  }
  letzteTaste = taste;
  delay(20);                                  // sampling time, also debounces
}
```

## D.8 Level crossing with train

```cpp
// SAMPLE SOLUTION: Level crossing with train
// Task: Alternate flashing with a timer, 3 s advance warning, then lower the barrier; lamps off only when the barrier is all the way up again.
#include <Arduino.h>

const int P_LAMPE_LINKS  = PA1;    // A1
const int P_LAMPE_RECHTS = PA6;    // D12
const int P_SCHRANKE     = PA11;   // HIGH = lower, LOW = raise
const int P_KONTAKT_EIN  = PA7;    // D11, HIGH = train above contact E
const int P_KONTAKT_AUS  = PA0;    // A0,  HIGH = train above contact A
const int P_UNTEN        = PA4;    // A2,  HIGH = barrier all the way down
const int P_OBEN         = PB1;    // A3,  HIGH = barrier all the way up

static HardwareTimer blinkTimer = HardwareTimer(TIM3);

volatile bool halbeSekunde = false;   // set by the ISR, evaluated by loop()
bool blinken = false;                 // is the light flashing right now?
bool linksAn = false;                 // which lamp is on?
bool warteAufOben = false;            // lamps off only when the barrier is up
int ueberlaeufe = 0;                  // counts the half seconds (6 = 3 s)
int altEin = LOW;                     // previous levels for edge detection
int altAus = LOW;

void isr_HalbeSekunde() {
  halbeSekunde = true;
}

void schreibeLampen() {
  if (linksAn == true) {
    digitalWrite(P_LAMPE_LINKS, HIGH);
    digitalWrite(P_LAMPE_RECHTS, LOW);
  } else {
    digitalWrite(P_LAMPE_LINKS, LOW);
    digitalWrite(P_LAMPE_RECHTS, HIGH);
  }
}

void starteBlinken() {
  blinkTimer.setCount(0);             // first on phase lasts the full 0.5 s
  halbeSekunde = false;
  ueberlaeufe = 0;
  linksAn = true;
  blinken = true;
  schreibeLampen();
}

void beendeBlinken() {
  blinken = false;
  digitalWrite(P_LAMPE_LINKS, LOW);
  digitalWrite(P_LAMPE_RECHTS, LOW);
}

void setup() {
  pinMode(P_LAMPE_LINKS, OUTPUT);
  pinMode(P_LAMPE_RECHTS, OUTPUT);
  pinMode(P_SCHRANKE, OUTPUT);
  pinMode(P_KONTAKT_EIN, INPUT);      // the system itself drives HIGH and LOW
  pinMode(P_KONTAKT_AUS, INPUT);
  pinMode(P_UNTEN, INPUT);
  pinMode(P_OBEN, INPUT);
  digitalWrite(P_SCHRANKE, LOW);
  beendeBlinken();

  blinkTimer.setPrescaleFactor(48000);   // 48 MHz / 48000 = 1 kHz → 1 ms
  blinkTimer.setOverflow(500);           // 500 ms
  blinkTimer.attachInterrupt(isr_HalbeSekunde);
  blinkTimer.resume();
}

void loop() {
  int ein = digitalRead(P_KONTAKT_EIN);
  int aus = digitalRead(P_KONTAKT_AUS);

  if (altEin == LOW && ein == HIGH) {    // rising edge: train is coming
    starteBlinken();
  }
  if (altAus == HIGH && aus == LOW) {    // FALLING edge: end of the train has passed
    digitalWrite(P_SCHRANKE, LOW);       // raise, lamps keep flashing
    warteAufOben = true;
  }
  altEin = ein;
  altAus = aus;

  if (warteAufOben == true && digitalRead(P_OBEN) == HIGH) {
    warteAufOben = false;
    beendeBlinken();
  }

  if (halbeSekunde == true) {            // every 0.5 s
    halbeSekunde = false;
    if (blinken == true) {
      linksAn = !linksAn;
      schreibeLampen();
      ueberlaeufe++;
      if (ueberlaeufe == 6) {            // 6 · 0.5 s = 3 s advance warning
        digitalWrite(P_SCHRANKE, HIGH);  // lower
      }
    }
  }
}
```

## D.9 Speed measurement with capture/compare

```cpp
// SAMPLE SOLUTION: Speed measurement with capture/compare
// Task: Measure the speed of the disc (1 pulse per revolution) and print it in rpm.
#include <Arduino.h>

const int P_LICHTSCHRANKE = PB4;       // D5, TIM3 channel 1

static HardwareTimer messTimer = HardwareTimer(TIM3);

volatile uint16_t captureAlt = 0;      // volatile: is changed in the ISR
volatile uint16_t delta = 0;           // counter steps for one revolution

void isr_Drehzahl() {                  // rising edge: hole arrives
  uint16_t captureNeu = messTimer.getCaptureCompare(1);
  delta = captureNeu - captureAlt;     // uint16_t: also correct after one overflow
  captureAlt = captureNeu;
}

void setup() {
  Serial.begin(9600);
  messTimer.setPrescaleFactor(4800);   // 48 MHz / 4800 = 10 kHz → 0.1 ms
  messTimer.setOverflow(65536);        // full 16 bits
  messTimer.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_LICHTSCHRANKE);
  messTimer.attachInterrupt(1, isr_Drehzahl);
  messTimer.resume();
}

void loop() {
  long schritte = delta;               // read the value once, then calculate with it
  Serial.print("Delta = ");
  Serial.print(schritte);
  if (schritte > 0) {
    Serial.print("  n = ");
    Serial.print(600000 / schritte);   // 60 s / (delta · 0.1 ms) = 600000 / delta
    Serial.println(" rpm");
  } else {
    Serial.println("  (no measurement yet)");
  }
  delay(500);
}
```

## D.10 Bottle conveyor with counter

```cpp
// SAMPLE SOLUTION: Bottle conveyor with counter
// Task: START starts the belt, the light barrier counts, at the target quantity the belt stops and the warning light blinks (2 Hz). TIM3 measures the speed of the roller.
#include <Arduino.h>

const int P_START         = PA10;  // D2,  button to GND, bounces
const int P_LICHTSCHRANKE = PA4;   // A2,  active low, bounce-free
const int P_DREHGEBER     = PA6;   // D12, 20 pulses per revolution, TIM3 channel 1
const int P_MOTOR         = PA9;   // D8,  HIGH = belt running
const int P_WARN          = PA15;  // D7,  warning light

volatile int  flaschenAnzahl = 0;
volatile int  sollmenge = 0;
volatile bool startAnforderung = false;
volatile uint16_t captureAlt = 0;
volatile uint16_t periodeUs = 0;       // period of the rotary encoder in µs

// Segment patterns 0…9: PB0 = a, … PB6 = g
unsigned char ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                             0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink   = HardwareTimer(TIM14);
static HardwareTimer timerCapture = HardwareTimer(TIM3);
static HardwareTimer stoppuhr     = HardwareTimer(TIM16);  // ms, for debouncing

void initIO() {
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_LICHTSCHRANKE, INPUT_PULLUP);
  pinMode(PD0, INPUT_PULLDOWN);        // DIP switches to 3.3 V
  pinMode(PD1, INPUT_PULLDOWN);
  pinMode(PD2, INPUT_PULLDOWN);
  pinMode(PD3, INPUT_PULLDOWN);
  pinMode(P_MOTOR, OUTPUT);
  pinMode(P_WARN, OUTPUT);
  digitalWrite(P_MOTOR, LOW);
  digitalWrite(P_WARN, LOW);
  __HAL_RCC_GPIOB_CLK_ENABLE();        // clock for port B
  GPIOB->MODER = 0x1555;               // PB0…PB6 as outputs
}

// Every edge restarts the stopwatch. Only valid: pressed after 30 ms of rest.
void isr_Start() {
  if (digitalRead(P_START) == LOW && stoppuhr.getCount() >= 30) {
    startAnforderung = true;
  }
  stoppuhr.setCount(0);
}

void isr_Flasche() {
  flaschenAnzahl++;
  if (flaschenAnzahl >= sollmenge) {
    digitalWrite(P_MOTOR, LOW);        // stop immediately
    timerBlink.resume();               // crate full: warning light blinks
  }
}

void isr_Blink() {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

void isr_Capture() {
  uint16_t captureNeu = timerCapture.getCaptureCompare(1);
  periodeUs = captureNeu - captureAlt;
  captureAlt = captureNeu;
}

void initTimer() {
  timerBlink.setPrescaleFactor(48000);   // 1 ms
  timerBlink.setOverflow(250);           // toggle every 250 ms → 2 Hz
  timerBlink.attachInterrupt(isr_Blink);

  timerCapture.setPrescaleFactor(48);    // 48 MHz / 48 = 1 MHz → 1 µs
  timerCapture.setOverflow(65536);       // full 16 bits
  timerCapture.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_DREHGEBER);
  timerCapture.attachInterrupt(1, isr_Capture);
  timerCapture.resume();

  stoppuhr.setPrescaleFactor(48000);     // 1 ms
  stoppuhr.setOverflow(65536);
  stoppuhr.resume();
}

void setup() {
  Serial.begin(9600);
  initIO();
  initTimer();
  attachInterrupt(digitalPinToInterrupt(P_START), isr_Start, CHANGE);
  attachInterrupt(digitalPinToInterrupt(P_LICHTSCHRANKE), isr_Flasche, FALLING);
}

int durchlaeufe = 0;

void loop() {
  if (startAnforderung == true) {
    startAnforderung = false;
    timerBlink.pause();
    digitalWrite(P_WARN, LOW);
    flaschenAnzahl = 0;
    sollmenge = GPIOD->IDR;              // DIP switches at PD0…PD3
    digitalWrite(P_MOTOR, HIGH);
  }
  if (flaschenAnzahl <= 9) {
    GPIOB->ODR = ziffern[flaschenAnzahl];
  }

  durchlaeufe++;                         // output about every second (100 · 10 ms)
  if (durchlaeufe >= 100) {
    durchlaeufe = 0;
    long periode = periodeUs;
    Serial.print("Bottles ");
    Serial.print(flaschenAnzahl);
    Serial.print(" of ");
    Serial.print(sollmenge);
    if (periode > 0) {
      Serial.print(", n = ");
      Serial.print(60000000 / (periode * 20));   // n = 60 s / (20 · T)
      Serial.print(" rpm");
    }
    Serial.println("");
  }
  delay(10);
}
```

## D.11 Awning with wind sensor

```cpp
// SAMPLE SOLUTION: Awning with wind sensor
// Debouncing: CHANGE, every edge restarts 30 ms; a press only counts when LOW after 30 ms of rest
// (otherwise the bouncing on release stops the motor again).

// ---------- Pins and constants (given) ----------
const int P_TASTER    = PA10;  // D2
const int P_ENDLAGE   = PA4;   // A2, LIMIT SWITCH
const int P_WIND      = PC7;   // D9, ANEMOMETER (TIM3_CH2)
const int P_AUSFAHREN = PA9;   // D8
const int P_EINFAHREN = PA1;   // A1
const int P_WARN      = PA15;  // D7
#define STOPP     0
#define AUSFAHREN 1
#define EINFAHREN 2

// ---------- global variables and objects (given) ----------
volatile bool          tasterAnforderung = false;
volatile unsigned long letzterDruck = 0;     // time in ms
volatile bool          motorLaeuft = false;
volatile uint8_t       letzteRichtung = EINFAHREN;
bool                   sturm = false;        // storm mode active
volatile uint16_t      captureAlt = 0;       // last capture value
volatile uint16_t      periodeTicks = 0;     // period in counter steps

// segment patterns 0…9: PB0 = a, PB1 = b, … PB6 = g
unsigned int zahlen[] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                         0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink = HardwareTimer(TIM14);
static HardwareTimer timerWind  = HardwareTimer(TIM3);

void isr_Wind(void) {                 // capture ISR (given)
  uint16_t neu = timerWind.getCaptureCompare(2);
  periodeTicks = neu - captureAlt;
  captureAlt = neu;
}


// ---------- Operations of the tasks ----------
// ---------- 1.1 ----------
void initIO(void) {
  pinMode(P_TASTER,  INPUT_PULLUP);   // push button to GND
  pinMode(P_ENDLAGE, INPUT);          // push-pull output, no pull resistor needed
  pinMode(PD0, INPUT_PULLUP);         // DIP switches to GND (ON = 0)
  pinMode(PD1, INPUT_PULLUP);
  pinMode(PD2, INPUT_PULLUP);
  pinMode(PD3, INPUT_PULLUP);
  pinMode(P_AUSFAHREN, OUTPUT);
  pinMode(P_EINFAHREN, OUTPUT);
  pinMode(P_WARN,      OUTPUT);
  digitalWrite(P_AUSFAHREN, LOW);
  digitalWrite(P_EINFAHREN, LOW);
  digitalWrite(P_WARN,      LOW);

  __HAL_RCC_GPIOB_CLK_ENABLE();       // clock for port B
  GPIOB->MODER = (GPIOB->MODER & ~0x00003FFF) | 0x00001555;   // PB0…PB6 = 01 (output)
}

// ---------- 1.2 ----------
void fahreMotor(uint8_t richtung) {
  digitalWrite(P_AUSFAHREN, LOW);     // first both off – so both are never HIGH at the same time
  digitalWrite(P_EINFAHREN, LOW);
  if (richtung == AUSFAHREN) digitalWrite(P_AUSFAHREN, HIGH);
  else if (richtung == EINFAHREN) digitalWrite(P_EINFAHREN, HIGH);
}

// ---------- 2.1 ----------
void zeigeStufe(uint8_t stufe) {
  unsigned int muster;
  if (sturm == true) muster = 0x79;   // “E”: a, d, e, f, g
  else muster = zahlen[stufe];
  GPIOB->ODR = (GPIOB->ODR & ~0x7F) | muster;   // change PB0…PB6 only
}

// ---------- 2.2 ----------
uint8_t leseGrenze(void) {
  unsigned int schalter = GPIOD->IDR;  // read port D
  return (~schalter) & 0x0F;           // to GND: ON = 0 → invert, PD0…PD3 only
}

// ---------- 4.1 (improved debouncing, see above) ----------
void isr_Taster(void) {
  unsigned long jetzt = millis();
  if (digitalRead(P_TASTER) == LOW && jetzt - letzterDruck >= 30) {
    tasterAnforderung = true;          // pressed after at least 30 ms of rest
  }
  letzterDruck = jetzt;                // every edge restarts the 30 ms
}

// ---------- 3.2 ----------
void isr_Endschalter(void) {
  fahreMotor(STOPP);
  motorLaeuft = false;
  timerBlink.pause();
  digitalWrite(P_WARN, LOW);
}

// ---------- 3.1 ----------
void initInterrupts(void) {
  attachInterrupt(digitalPinToInterrupt(P_TASTER),  isr_Taster,      CHANGE);   // every edge (debouncing)
  attachInterrupt(digitalPinToInterrupt(P_ENDLAGE), isr_Endschalter, RISING);   // HIGH = fully retracted
}

// ---------- 5.2 ----------
void isr_Blink(void) {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

// ---------- 5.1 / 5.2 ----------
void initBlinkTimer(void) {
  timerBlink.setPrescaleFactor(48000);  // 48 MHz / 48000 = 1 kHz → 1 ms
  timerBlink.setOverflow(100);          // toggle every 100 ms → period 200 ms = 5 Hz
  timerBlink.attachInterrupt(isr_Blink);
}

// ---------- 6.2 ----------
void initCapture(void) {
  timerWind.setPrescaleFactor(768);     // 48 MHz / 768 = 62.5 kHz → 16 µs per counter step
  timerWind.setOverflow(65536);         // largest value: 16 bits
  timerWind.setMode(2, TIMER_INPUT_CAPTURE_RISING, P_WIND);
  timerWind.attachInterrupt(2, isr_Wind);
  timerWind.resume();
}

// ---------- 6.4 ----------
// T = ticks · 16 µs,  f = 1 / T,  v = f · 2.4 km/h = 2.4 / (ticks · 0.000016 s) = 150000 / ticks km/h
// Wind level = v / 10 = 15000 / ticks (at most 9)
uint8_t berechneStufe(uint16_t ticks) {
  if (ticks == 0) return 0;             // no measurement yet
  unsigned long stufe = 15000UL / ticks;
  if (stufe > 9) stufe = 9;
  return stufe;
}

void setup() {
  Serial.begin(9600);   // console window (for your own output)
  initIO();             // task 1.1
  initInterrupts();     // task 3.1
  initBlinkTimer();     // task 5.2
  initCapture();        // task 6.2
}

void loop() {
  uint8_t stufe = berechneStufe(periodeTicks);   // task 6.4
  if (stufe >= leseGrenze()) {                   // task 2.2
    if (sturm == false) {                        // storm mode starts
      sturm = true;
      if (digitalRead(P_ENDLAGE) == LOW) {       // not yet retracted
        fahreMotor(EINFAHREN);                   // task 1.2
        letzteRichtung = EINFAHREN;
        motorLaeuft = true;
        timerBlink.resume();
      }
    }
  } else {
    sturm = false;
  }
  if (tasterAnforderung == true) {               // set in isr_Taster()
    tasterAnforderung = false;
    if (sturm == false) {                        // locked in storm mode
      if (motorLaeuft == true) {
        fahreMotor(STOPP);
        motorLaeuft = false;
      } else if (letzteRichtung == EINFAHREN) {
        fahreMotor(AUSFAHREN);
        letzteRichtung = AUSFAHREN;
        motorLaeuft = true;
      } else if (digitalRead(P_ENDLAGE) == LOW) {
        fahreMotor(EINFAHREN);
        letzteRichtung = EINFAHREN;
        motorLaeuft = true;
      }
    }
  }
  zeigeStufe(stufe);                             // task 2.1
  delay(10);
}
```

## D.12 Servo motor

```cpp
// SAMPLE SOLUTION: Servo motor
// Task: Slow sweep: 0° → 180° → 0°, 1° every 20 ms.
#include <Arduino.h>

const int P_SERVO = D9;        // PC7

// Period 20 ms, 16 bits → 100 % = 65535
//   0° → 0.5 ms / 20 ms =  2.5 % → 65535 · 0.025 = 1638
// 180° → 2.5 ms / 20 ms = 12.5 % → 65535 · 0.125 = 8192
void stelleWinkel(int winkel) {
  int wert = map(winkel, 0, 180, 1638, 8192);
  analogWrite(P_SERVO, wert);
}

void setup() {
  analogWriteFrequency(50);    // 50 Hz → period 20 ms
  analogWriteResolution(16);   // values 0 … 65535
}

void loop() {
  for (int winkel = 0; winkel <= 180; winkel++) {
    stelleWinkel(winkel);
    delay(20);
  }
  for (int winkel = 180; winkel >= 0; winkel--) {
    stelleWinkel(winkel);
    delay(20);
  }
}
```

## D.13 Barrier with servo

```cpp
// SAMPLE SOLUTION: Barrier with servo
// Task: The barrier is up for 3 s and down for 3 s, always alternating.
#include <Arduino.h>

const int P_SERVO = D9;        // PC7
// Period 20 ms, 16 bits → 100 % = 65535
const int OBEN  = 3277;        // up: 1.0 ms / 20 ms =  5 % → 65535 · 0.05
const int UNTEN = 6554;        // down: 2.0 ms / 20 ms = 10 % → 65535 · 0.10

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);    // 50 Hz → period 20 ms
  analogWriteResolution(16);   // values 0 … 65535
}

void loop() {
  Serial.println("Barrier up");
  analogWrite(P_SERVO, OBEN);
  delay(3000);
  Serial.println("Barrier down");
  analogWrite(P_SERVO, UNTEN);
  delay(3000);
}
```

## D.14 Bottle conveyor

```cpp
// SAMPLE SOLUTION: Bottle conveyor (PWM)
// Task: Start → 30 %, Stop → 0 %, “faster” and “slower” in steps of 10 %.
#include <Arduino.h>

const int P_MOTOR     = PB4;   // D5, PWM
const int P_LAMPE     = PA6;   // D12
const int P_START     = PA7;   // D11, all buttons to GND: pressed = LOW
const int P_STOP      = PA0;   // A0
const int P_SCHNELLER = PA1;   // A1
const int P_LANGSAMER = PA4;   // A2

int soll = 0;                  // target duty cycle in %
int altStart = HIGH;           // previous levels: one press only works once
int altSchneller = HIGH;
int altLangsamer = HIGH;

void setup() {
  pinMode(P_LAMPE, OUTPUT);
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_STOP, INPUT_PULLUP);
  pinMode(P_SCHNELLER, INPUT_PULLUP);
  pinMode(P_LANGSAMER, INPUT_PULLUP);
  analogWriteFrequency(1000);  // 1 kHz
  analogWriteResolution(8);    // values 0 … 255
  analogWrite(P_MOTOR, 0);
}

void loop() {
  int start     = digitalRead(P_START);
  int schneller = digitalRead(P_SCHNELLER);
  int langsamer = digitalRead(P_LANGSAMER);

  if (altStart == HIGH && start == LOW && soll == 0) {
    soll = 30;
  }
  if (altSchneller == HIGH && schneller == LOW && soll > 0 && soll < 100) {
    soll += 10;
  }
  if (altLangsamer == HIGH && langsamer == LOW && soll > 10) {
    soll -= 10;
  }
  if (digitalRead(P_STOP) == LOW) {
    soll = 0;
  }
  altStart = start;
  altSchneller = schneller;
  altLangsamer = langsamer;

  analogWrite(P_MOTOR, map(soll, 0, 100, 0, 255));
  if (soll > 0) {
    digitalWrite(P_LAMPE, HIGH);
  } else {
    digitalWrite(P_LAMPE, LOW);
  }
  delay(10);
}
```

## D.15 Water tank with level sensor

```cpp
// SAMPLE SOLUTION: Water tank with level sensor
// Task: Pump on below 40 %, off above 60 % (hysteresis). Output every 500 ms.
#include <Arduino.h>

const int P_SENSOR = A0;       // PA0, 0 V = empty, 3.3 V = full
const int P_PUMPE  = D12;      // PA6, HIGH = pump on

int durchlaeufe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);    // 12 bits → 0 … 4095
  pinMode(P_PUMPE, OUTPUT);
  digitalWrite(P_PUMPE, LOW);
}

void loop() {
  int sensorValue = analogRead(P_SENSOR);
  float spannung = sensorValue * 3.3 / 4095;      // U_e = x · U_VCC / (2^n − 1)
  int prozent = map(sensorValue, 0, 4095, 0, 100);

  if (prozent < 40) {
    digitalWrite(P_PUMPE, HIGH);                  // lower threshold: on
  }
  if (prozent > 60) {
    digitalWrite(P_PUMPE, LOW);                   // upper threshold: off
  }                                               // in between: stays as it is

  durchlaeufe++;
  if (durchlaeufe >= 25) {                        // 25 · 20 ms = 500 ms
    durchlaeufe = 0;
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U = ");
    Serial.print(spannung);
    Serial.print(" V   Level ");
    Serial.print(prozent);
    Serial.println(" %");
  }
  delay(20);                                      // measure every 20 ms
}
```

## D.16 Twilight switch

```cpp
// SAMPLE SOLUTION: Twilight switch
// Task: Lamp on if the voltage is below 1.0 V, otherwise off (stage 2, flickers at dusk).
#include <Arduino.h>

const int P_SENSOR = A0;       // PA0, 0 V = dark, 3.3 V = bright
const int P_LAMPE  = D12;      // PA6, HIGH = on
const int SCHWELLE = 1241;     // x = 1.0 V / 3.3 V · 4095

int durchlaeufe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);    // 12 bits → 0 … 4095
  pinMode(P_LAMPE, OUTPUT);
}

void loop() {
  int sensorValue = analogRead(P_SENSOR);

  if (sensorValue < SCHWELLE) {
    digitalWrite(P_LAMPE, HIGH);   // dark → on
  } else {
    digitalWrite(P_LAMPE, LOW);    // bright → off
  }

  durchlaeufe++;
  if (durchlaeufe >= 25) {         // 25 · 20 ms = 500 ms
    durchlaeufe = 0;
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U = ");
    Serial.print(sensorValue * 3.3 / 4095);
    Serial.println(" V");
  }
  delay(20);                       // measure every 20 ms
}
```

## D.17 Cinema with dimmable light

```cpp
// SAMPLE SOLUTION: Cinema with dimmable light
// Task: “Start film” dims the house lights smoothly, “Lights on” turns them up smoothly.
#include <Arduino.h>

const int P_FILM  = D2;          // PA10, button “Start film”
const int P_LICHT = D3;          // PB3, button “Lights on”
const int P_DAC   = D13;         // PA5, D/A converter

int x = 4095;                    // output value, 4095 = full brightness

// Smoothly to the new value: 4095 / 15 = 273 steps of 20 ms each
void dimmen(int ziel) {
  while (x != ziel) {
    if (x < ziel) x += 15;
    else          x -= 15;
    analogWrite(P_DAC, x);
    delay(20);
  }
}

void setup() {
  pinMode(P_FILM, INPUT_PULLUP);
  pinMode(P_LICHT, INPUT_PULLUP);
  analogWriteResolution(12);     // n = 12 bits
  analogWrite(P_DAC, x);         // lights on
}

void loop() {
  if (digitalRead(P_FILM) == LOW)  dimmen(0);
  if (digitalRead(P_LICHT) == LOW) dimmen(4095);
  delay(20);                     // sampling time
}
```

## D.18 Access with RFID card

```cpp
// SAMPLE SOLUTION: Access with RFID card
// Task: Foreman Huber’s card: green LED + door 3 s. Other card: red LED 1 s.
#include <Arduino.h>

const int P_RX    = PB7;       // D0
const int P_TX    = PB6;       // D1
const int P_GRUEN = D10;       // PB0
const int P_ROT   = D11;       // PA7
const int P_TUER  = D12;       // PA6

Uart Serial1(P_RX, P_TX);

// Telegram: STX (0x02), 10 characters number, 2 characters checksum, CR, LF, ETX (0x03)
const int STX = 0x02;
const int ETX = 0x03;
String telegramm = "";

void pruefeKarte() {
  telegramm.remove(10);        // keep only the first 10 characters
  Serial.print("Card: ");
  Serial.println(telegramm);
  if (telegramm.equals("0A003F9C21")) {      // Foreman Huber
    Serial.println("Access granted");
    digitalWrite(P_GRUEN, HIGH);
    digitalWrite(P_TUER, HIGH);
    delay(3000);
    digitalWrite(P_GRUEN, LOW);
    digitalWrite(P_TUER, LOW);
  } else {
    Serial.println("Access denied");
    digitalWrite(P_ROT, HIGH);
    delay(1000);
    digitalWrite(P_ROT, LOW);
  }
}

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
    if (zeichen == STX) {          // start: begin again
      telegramm = "";
    } else if (zeichen == ETX) {   // end: evaluate
      pruefeKarte();
    } else {
      telegramm.concat(zeichen);   // append the character
    }
  } else {
    delay(10);
  }
}
```

## D.19 Weather station with MQTT

```cpp
// SAMPLE SOLUTION: Weather station with MQTT
// Task: Send four readings by MQTT (QoS 1, retain), receive the measuring interval, last will and storm warning (stage 5).
#include <Arduino.h>

const int P_RX    = PB7;       // D0 ← TX of the Wi-Fi module
const int P_TX    = PB6;       // D1 → RX of the Wi-Fi module
const int P_TEMP  = A0;        // PA0,  TMP36: 0.5 V + 10 mV per °C
const int P_LICHT = A1;        // PA1,  0 … 3.3 V corresponds to 0 … 100 %
const int P_WIND  = D9;        // PC7,  1 pulse per second corresponds to 2.4 km/h
const int P_REGEN = D2;        // PA10, 1 pulse corresponds to 0.2794 mm

Uart Serial1(P_RX, P_TX);
static HardwareTimer uhr = HardwareTimer(TIM3);

volatile int zehntel = 0;      // clock in 1/10 s; volatile: changed in the ISRs
volatile int windImpulse = 0;
volatile int regenImpulse = 0;

int intervall = 10;            // measuring interval in s
bool sturmGemeldet = false;
String puffer = "";            // characters of the line that is arriving

void isr_Uhr()     { zehntel++; }
void isr_Wind()    { windImpulse++; }
void isr_Regen()   { regenImpulse++; }

// ---------- Text ----------
// Tenths as text: 124 → "12.4", -35 → "-3.5"
String zehntelText(int wert) {
  String text = "";
  if (wert < 0) {
    text = "-";
    wert = -wert;
  }
  return text + String(wert / 10) + "." + String(wert % 10);
}

// ---------- Wi-Fi module ----------
// Reads the characters that have arrived. Returns: finished line or "" (nothing there yet)
String leseZeile() {
  while (Serial1.available()) {
    char zeichen = Serial1.read();
    if (zeichen == '\n') {               // end of line: line is finished
      String zeile = puffer;
      puffer = "";
      return zeile;
    }
    if (zeichen != '\r') {
      puffer.concat(zeichen);
    }
  }
  return "";
}

// Message from the broker: +MQTTSUBRECV:0,"wetter/intervall",<length>,<message>
// Only wetter/intervall is subscribed → the number after the last comma counts.
void pruefeMeldung(String zeile) {
  if (zeile.startsWith("+MQTTSUBRECV")) {
    String zahl = "";
    for (int i = zeile.lastIndexOf(',') + 1; i < zeile.length(); i++) {
      zahl.concat(zeile.charAt(i));
    }
    int neu = zahl.toInt();
    if (neu >= 2 && neu <= 3600) {
      intervall = neu;
      Serial.print("New measuring interval: ");
      Serial.println(intervall);
    }
  }
}

// Send an AT command and wait for OK (at most 15 s). Returns true = OK
bool sendeBefehl(String befehl) {
  Serial.println(befehl);                // console first: it waits when its buffer is full
  Serial1.println(befehl);               // println sends CR LF at the end
  for (int ms = 0; ms < 15000; ms++) {
    String zeile = leseZeile();
    if (zeile.equals("OK")) {
      return true;
    }
    if (zeile.equals("ERROR")) {
      Serial.println("  -> ERROR");
      return false;
    }
    pruefeMeldung(zeile);
    delay(1);
  }
  Serial.println("  -> no reply");
  return false;
}

// AT+MQTTPUB=0,"<topic>","<message>",<QoS>,<retain>
void veroeffentliche(String topic, String wert, int qos, int retain) {
  sendeBefehl("AT+MQTTPUB=0,\"" + topic + "\",\"" + wert + "\"," + String(qos) + "," + String(retain));
}

void verbinde() {
  sendeBefehl("AT");
  sendeBefehl("AT+CWMODE=1");                            // join a Wi-Fi network
  sendeBefehl("AT+CWJAP=\"Schule\",\"geheim\"");         // name, password
  sendeBefehl("AT+MQTTUSERCFG=0,1,\"wetterstation\",\"\",\"\",0,0,\"\"");
  sendeBefehl("AT+MQTTCONNCFG=0,20,0,\"wetter/status\",\"offline\",1,1");  // keepalive 20 s, last will
  sendeBefehl("AT+MQTTCONN=0,\"192.168.1.10\",1883,1");
  veroeffentliche("wetter/status", "online", 1, 1);
  sendeBefehl("AT+MQTTSUB=0,\"wetter/intervall\",1");
}

// ---------- Measure and send ----------
void messeUndSende() {
  int dauer = zehntel;                   // 1/10 s since the last measurement
  int impulse = windImpulse;
  uhr.setCount(0);                       // restart clock and counters
  zehntel = 0;
  windImpulse = 0;

  int millivolt  = map(analogRead(P_TEMP), 0, 4095, 0, 3300);
  int temperatur = millivolt - 500;      // in 1/10 °C (10 mV per °C, 500 mV at 0 °C)
  int helligkeit = map(analogRead(P_LICHT), 0, 4095, 0, 100);
  int wind  = impulse * 240 / dauer;     // in 1/10 km/h (2.4 km/h per pulse/s)
  int regen = regenImpulse * 2794 / 1000;   // in 1/10 mm

  veroeffentliche("wetter/temperatur", zehntelText(temperatur), 1, 1);
  veroeffentliche("wetter/wind", zehntelText(wind), 1, 1);
  veroeffentliche("wetter/regen", zehntelText(regen), 1, 1);
  veroeffentliche("wetter/helligkeit", String(helligkeit), 1, 1);

  if (wind >= 600 && sturmGemeldet == false) {   // report once from 60 km/h
    veroeffentliche("wetter/warnung", "Sturm", 2, 0);
    sturmGemeldet = true;
  }
  if (wind < 500) {                      // re-armed only below 50 km/h
    sturmGemeldet = false;
  }
}

void setup() {
  Serial.begin(9600);                    // console
  Serial1.begin(115200);                 // Wi-Fi module
  analogReadResolution(12);
  pinMode(P_WIND, INPUT_PULLUP);
  pinMode(P_REGEN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(P_WIND), isr_Wind, FALLING);
  attachInterrupt(digitalPinToInterrupt(P_REGEN), isr_Regen, FALLING);

  uhr.setPrescaleFactor(48000);          // 1 ms
  uhr.setOverflow(100);                  // 100 ms = 1/10 s
  uhr.attachInterrupt(isr_Uhr);
  uhr.resume();

  delay(1000);                           // module is ready, already measure the wind
  verbinde();
  messeUndSende();                       // send the first measurement right away
}

void loop() {
  pruefeMeldung(leseZeile());            // e.g. new measuring interval
  if (zehntel >= intervall * 10) {
    messeUndSende();
  }
  delay(1);
}
```

## D.20 Indicator lights with shift register

```cpp
// SAMPLE SOLUTION: Indicator lights with shift register
// Task: H1 is always on. “Motor fault” switches H2 on, “Acknowledge” switches it off again.
#include <Arduino.h>
#include <SPI.h>

const int P_RCLK       = D10;  // PB0, latch in the 74HC595 (like a CS pin)
const int P_STOERUNG   = D2;   // PA10, to GND: pressed = LOW
const int P_QUITTIEREN = D3;   // PB3,  to GND: pressed = LOW

unsigned char leuchten = 0b00000001;     // bit 0 = H1 … bit 7 = H8

void sende(unsigned char bitmuster) {
  digitalWrite(P_RCLK, LOW);
  SPI.transfer(bitmuster);               // shift out 8 bits
  digitalWrite(P_RCLK, HIGH);            // rising edge: latch the outputs
}

void setup() {
  pinMode(P_RCLK, OUTPUT);
  pinMode(P_STOERUNG, INPUT_PULLUP);
  pinMode(P_QUITTIEREN, INPUT_PULLUP);
  SPI.setMOSI(D11);                      // PA7 → SER
  SPI.setMISO(D12);
  SPI.setSCLK(D13);                      // PA5 → SRCLK
  SPI.begin();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
}

void loop() {
  if (digitalRead(P_STOERUNG) == LOW) {
    leuchten = 0b00000011;               // H1 Operation + H2 Motor fault
  }
  if (digitalRead(P_QUITTIEREN) == LOW) {
    leuchten = 0b00000001;               // H1 Operation only
  }
  sende(leuchten);
  delay(20);
}
```

## D.21 Traffic light via I2C port expander

```cpp
// SAMPLE SOLUTION: Traffic light via I2C port expander
// Task: The traffic light stays red until the button is pressed. Then once red + yellow → green (3 s) → yellow → red.
#include <Arduino.h>
#include <Wire.h>

const int ADRESSE = 0x20;      // PCF8574 with A2 = A1 = A0 = GND

// P0 = red, P1 = yellow, P2 = green (LED is on when 0). P7 = button → must stay 1
const int ROT     = 0b11111110;
const int ROTGELB = 0b11111100;
const int GRUEN   = 0b11111011;
const int GELB    = 0b11111101;

void schreibe(int bitmuster) {
  Wire.beginTransmission(ADRESSE);
  Wire.write(bitmuster);
  Wire.endTransmission();
}

// Reads P0…P7. Button pressed: P7 = 0 → the value is less than 128
bool istGedrueckt() {
  Wire.requestFrom(ADRESSE, 1);
  int wert = Wire.read();
  if (wert < 128) {
    return true;
  }
  return false;
}

void setup() {
  Serial.begin(9600);
  Wire.setSCL(PB8);            // D15
  Wire.setSDA(PB9);            // D14
  Wire.begin();
  Wire.setClock(100000);
}

void loop() {
  schreibe(ROT);
  if (istGedrueckt()) {
    Serial.println("Entry requested");
    schreibe(ROTGELB);
    delay(1000);
    schreibe(GRUEN);
    delay(3000);
    schreibe(GELB);
    delay(1000);
  }
  delay(20);
}
```
