#include <Arduino.h>

// =====================================================================================
// Bottle conveyor with counter (scenario “Bottle conveyor with counter (interrupt + timer)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// SAMPLE SOLUTION for the scenario “Bottle conveyor with counter”.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
//
//   PA10 (D2)   input    START            button to GND, bounces             → INPUT_PULLUP, external interrupt falling
//   PA4  (A2)   input    LIGHT BARRIER    active low, bounce-free            → INPUT_PULLUP, external interrupt falling
//   PA6  (D12)  input    ROTARY ENCODER   20 pulses per revolution           → TIM3 channel 1, capture rising
//   PD0…PD3     input    TARGET QUANTITY  4 DIP switches to 3.3 V            → INPUT_PULLDOWN, port D as a whole
//   PA9  (D8)   output   MOTOR            HIGH = belt running
//   PA15 (D7)   output   WARNING LIGHT    HIGH = on, blinks at 2 Hz (TIM14)
//   PB0…PB6     output   DISPLAY          7-segment a…g, common cathode, port B as a whole
//
// EXTRA for Machinula (not part of the task, marked in the code):
//   - Serial output every second: target quantity, bottles, periodeUs and speed n → check task 6.3
//       (at 240 rpm: periodeUs = 12500, n = 240 rpm).
//   - delay(10) at the end of loop(): sampling time so that Machinula runs in real time.
//   - Switch ENTPRELLEN_LOSLASSEN (below, default 0 = as in the task):
//       The button also bounces when RELEASED. If START was pressed longer than 20 ms, isr_Start() takes a
//       bounce edge on release as a new start → counter back to 0, too many bottles in the crate
//       (measured 08.12.2026: pressed for 1.5 s → 8 instead of 5). With 1: start only after 20 ms of rest and only if
//       START is still pressed then → always 5.
#define ENTPRELLEN_LOSLASSEN 0

// ---------- 1.1 Pins ----------
const int P_START     = PA10;  // D2
const int P_LS        = PA4;   // A2
const int P_DREHGEBER = PA6;   // D12
const int P_MOTOR     = PA9;   // D8
const int P_WARN      = PA15;  // D7

// ---------- global variables and objects (given) ----------
volatile uint8_t  flaschenAnzahl = 0;     // bottles counted
volatile uint8_t  sollmenge = 0;          // bottles per crate
volatile bool     kisteVoll = false;
volatile bool     startAnforderung = false;
volatile unsigned long letzterDruck = 0;  // time in µs
volatile uint16_t captureAlt = 0;         // last capture value
volatile uint16_t periodeUs = 0;          // period in µs

// segment patterns 0…9: PB0 = A, PB1 = B, … PB6 = G
unsigned int zahlen[] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                         0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink   = HardwareTimer(TIM14);
static HardwareTimer timerCapture = HardwareTimer(TIM3);

// ---------- 1.2 ----------
void initIO(void) {
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_LS,    INPUT_PULLUP);
  pinMode(PD0, INPUT_PULLDOWN);   // DIP switches
  pinMode(PD1, INPUT_PULLDOWN);
  pinMode(PD2, INPUT_PULLDOWN);
  pinMode(PD3, INPUT_PULLDOWN);
  pinMode(P_MOTOR, OUTPUT);
  pinMode(P_WARN,  OUTPUT);
  digitalWrite(P_MOTOR, LOW);
  digitalWrite(P_WARN,  LOW);

  __HAL_RCC_GPIOB_CLK_ENABLE();   // clock for port B
  GPIOB->MODER = 0x00001555;      // PB0…PB6 = 01 (output)
}

// ---------- 2.1 ----------
void zeigeZiffer(uint8_t ziffer) {
  GPIOB->ODR = zahlen[ziffer];    // output the segment pattern
}

// ---------- 2.2 ----------
uint8_t leseSollmenge(void) {
  unsigned int schalter = GPIOD->IDR;  // read port D
  return schalter;
}

// ---------- 4.2 ----------
void isr_Start(void) {
#if ENTPRELLEN_LOSLASSEN
  letzterDruck = micros();               // EXTRA: remember every falling edge
  startAnforderung = true;               // checked in loop()
  return;
#endif
  unsigned long jetzt = micros();
  if (jetzt - letzterDruck >= 20000) {  // 20 ms = 20000 µs
    startAnforderung = true;
    letzterDruck = jetzt;
  }
}

// ---------- 3.3 ----------
void isr_Flasche(void) {
  flaschenAnzahl++;
  if (flaschenAnzahl >= sollmenge) {
    digitalWrite(P_MOTOR, LOW);
    kisteVoll = true;
    timerBlink.resume();
  }
}

// ---------- 3.2 ----------
void initInterrupts(void) {
  attachInterrupt(digitalPinToInterrupt(P_START), isr_Start, FALLING);
  attachInterrupt(digitalPinToInterrupt(P_LS),    isr_Flasche, FALLING);
}

// ---------- 5.2 ----------
void isr_Blink(void) {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

void initBlinkTimer(void) {
  timerBlink.setPrescaleFactor(48000);  // 48 MHz / 48000 = 1 kHz → 1 ms (5.1)
  timerBlink.setOverflow(250);          // 250 ms → blinking at 2 Hz
  timerBlink.attachInterrupt(isr_Blink);
}

// ---------- 6.2 ----------
void isr_Capture(void) {
  uint16_t neu = timerCapture.getCaptureCompare(1);
  periodeUs  = neu - captureAlt;
  captureAlt = neu;
}

// ---------- 6.1 ----------
void initCapture(void) {
  timerCapture.setPrescaleFactor(48);  // 1 MHz → 1 µs
  timerCapture.setOverflow(65536);     // max. 16 bits
  timerCapture.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_DREHGEBER);
  timerCapture.attachInterrupt(1, isr_Capture);
  timerCapture.resume();
}

void setup() {
  Serial.begin(9600);      // EXTRA for Machinula
  initIO();                // task 1.2
  initInterrupts();        // task 3.2
  initBlinkTimer();        // task 5.2
  initCapture();           // task 6.1
}

void loop() {
#if ENTPRELLEN_LOSLASSEN
  // EXTRA: decide only after 20 ms of rest; if START is not pressed then, it was bouncing on release
  if (startAnforderung == true && micros() - letzterDruck >= 20000 && digitalRead(P_START) == HIGH) {
    startAnforderung = false;
  }
  if (startAnforderung == true && micros() - letzterDruck >= 20000) {
#else
  if (startAnforderung == true) {  // set in isr_Start()
#endif
    startAnforderung = false;
    timerBlink.pause();
    digitalWrite(P_WARN, LOW);
    flaschenAnzahl = 0;
    kisteVoll = false;
    sollmenge = leseSollmenge();   // task 2.2
    digitalWrite(P_MOTOR, HIGH);
  }
  zeigeZiffer(flaschenAnzahl);     // task 2.1

  // ---------- EXTRA for Machinula (not part of the task): print values every second ----------
  static unsigned long letzteAusgabe = 0;
  if (millis() - letzteAusgabe >= 1000) {
    letzteAusgabe = millis();
    Serial.print("Target ");
    Serial.print(sollmenge);
    Serial.print(" | bottles ");
    Serial.print(flaschenAnzahl);
    Serial.print(" | periodeUs ");
    Serial.print(periodeUs);
    if (periodeUs > 0) {
      Serial.print(" | n = ");
      Serial.print(60000000UL / ((unsigned long)periodeUs * 20));   // n = 60 s / (20 · T)
      Serial.print(" rpm");
    }
    if (digitalRead(P_MOTOR) == LOW) Serial.print(" (belt stopped)");
    Serial.println();
  }
  delay(10);   // EXTRA: sampling time so that Machinula runs in real time
}
