#include <Arduino.h>

// =====================================================================================
// Awning with wind sensor (scenario “Awning with wind sensor (interrupt + capture)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// A café extends and retracts the awning of its terrace with a tubular motor.
//
//   PA10 (D2)   input    BUTTON         to GND, bounces (can be turned off in the simulator)
//   PA4  (A2)   input    LIMIT SWITCH   push-pull, HIGH = awning fully retracted, bounce-free
//   PC7  (D9)   input    ANEMOMETER     1 pulse per revolution, 1 Hz ≙ 2.4 km/h (TIM3 channel 2)
//   PD0…PD3     input    LIMIT LEVEL    4 DIP switches to GND (ON = 0), binary number (PD0 = least significant bit)
//   PA9  (D8)   output   EXTEND         HIGH = motor extends
//   PA1  (A1)   output   RETRACT        HIGH = motor retracts (never at the same time as EXTEND!)
//   PA15 (D7)   output   WARNING LIGHT  HIGH = on, blinks at 5 Hz (TIM14)
//   PB0…PB6     output   DISPLAY        7-segment a…g, common cathode (HIGH = segment on)
//
// - Every press of the BUTTON moves on: extend → stop → retract → stop → …
// - The LIMIT SWITCH stops the motor as soon as the awning is fully retracted (external interrupt).
// - TIM3 measures the period of the anemometer with capture (channel 2). Wind level = km/h / 10 (at most 9).
// - When the wind level reaches the LIMIT LEVEL, the awning retracts (storm mode): WARNING LIGHT blinks, display “E”,
//     BUTTON locked.
//
// SAMPLE SOLUTION for the scenario “Awning with wind sensor” (student template: main_markise.cpp).
// In the simulator: program menu → “Sample solution” (without your own firmware.elf).
//
// Debouncing (task 4.1): The BUTTON bounces when pressed AND when released. A simple lockout time after the
// falling edge is not enough: if the BUTTON was pressed longer than the lockout time, a bounce edge on
// release would arrive as a new press and stop the motor again. That is why the interrupt reports every edge
// (CHANGE), every edge restarts the 30 ms, and a press only counts if the pin is LOW and there were 30 ms
// of rest before.
//
// EXTRA for Machinula (not part of the task): delay(10) at the end of loop() as sampling time (already in the template).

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
