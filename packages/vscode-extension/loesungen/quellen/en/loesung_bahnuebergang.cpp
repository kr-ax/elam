#include <Arduino.h>
#include <HardwareTimer.h>

// =====================================================================================
// Level crossing with train (scenario “Level crossing with train (timer + GPIO)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Level crossing – corresponds to stage 6 (STUFE 6) in main_bahnuebergang.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: Flashing light with a timer, 3 s advance warning, then lower the barrier; lamps off only when the barrier
//                is all the way up again (end position PB1).
//
// A train ALWAYS passes at fixed intervals. It does not wait for the barrier!
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA1  (A1)   output   red lamp on the left of the crossbuck      HIGH = on
//   PA6  (D12)  output   red lamp on the right of the crossbuck     HIGH = on
//   PA11 (A4)   output   barrier drive                              HIGH = lower, LOW = raise
//   PA7  (D11)  input    switch-on contact E (before the crossing)  HIGH while the train is above it
//   PA0  (A0)   input    switch-off contact A (after the crossing)  HIGH while the train is above it
//   PA4  (A2)   input    end position “barrier down”                HIGH = fully closed
//   PB1  (A3)   input    end position “barrier up”                  HIGH = fully open
//
//   Do not use: PA2/PA3 (Serial to the ST-LINK), PA13/PA14 (SWD debugger).
//
// Timing of the train (from its appearance at the left edge):
//   PA7 HIGH from 4.0 s to 7.0 s   ·  crossing occupied from 16.0 s to 19.5 s
//   PA0 HIGH from 17.5 s to 20.5 s ·  The barrier takes 4 s from top to bottom.

const uint32_t PIN_LAMPE_LINKS  = PA1;
const uint32_t PIN_LAMPE_RECHTS = PA6;
const uint32_t PIN_SCHRANKE     = PA11;
const uint32_t PIN_KONTAKT_EIN  = PA7;
const uint32_t PIN_KONTAKT_AUS  = PA0;
const uint32_t PIN_UNTEN        = PA4;
const uint32_t PIN_OBEN         = PB1;

// Advance warning in half seconds: 6 overflows of 0.5 s each = 3 s
const int VORWARN_UEBERLAEUFE = 6;

// ------------------------------------------------------------
// Timer TIM3: overflow every 0.5 s
// ------------------------------------------------------------
static HardwareTimer timer3 = HardwareTimer(TIM3);

// The ISR only sets this flag. loop() evaluates and resets it.
// volatile because the ISR changes the value “from outside”.
volatile bool halbeSekunde = false;

void isrHalbeSekunde() {
  halbeSekunde = true;
}

void timerStarten() {
  // 48 MHz / 48,000 = 1,000 timer steps per second.
  // 500 steps = 0.5 s until the overflow.
  // The Arduino functions subtract the 1 THEMSELVES:
  // setPrescaleFactor(48000) -> PSC = 47999, setOverflow(500) -> ARR = 499.
  timer3.setPrescaleFactor(48000);
  timer3.setOverflow(500);
  timer3.attachInterrupt(isrHalbeSekunde);
  timer3.resume();
}

// ------------------------------------------------------------
// State of the flashing light
// ------------------------------------------------------------
bool blinkAktiv = false;     // is the light flashing right now?
bool phase = false;          // true: left lamp on, false: right lamp on
int ueberlaeufe = 0;         // number of overflows since flashing started (for the advance warning)
bool warteAufOben = false;   // stage 6: lamps off only when the barrier is up

// previous levels of the inputs (for edge detection)
int altEin = LOW;
int altAus = LOW;

void lampenSchreiben() {
  digitalWrite(PIN_LAMPE_LINKS, phase ? HIGH : LOW);
  digitalWrite(PIN_LAMPE_RECHTS, phase ? LOW : HIGH);
}

void lampenAus() {
  digitalWrite(PIN_LAMPE_LINKS, LOW);
  digitalWrite(PIN_LAMPE_RECHTS, LOW);
}

void blinkenStarten() {
  // Timer counter to 0: the first change comes exactly 0.5 s after switching on.
  // This makes the first on phase as long as all others (duty cycle 50 %).
  timer3.setCount(0);
  halbeSekunde = false;
  ueberlaeufe = 0;
  phase = true;
  blinkAktiv = true;
  lampenSchreiben();
}

void blinkenBeenden() {
  blinkAktiv = false;
  lampenAus();
}

void setup() {
  pinMode(PIN_LAMPE_LINKS, OUTPUT);
  pinMode(PIN_LAMPE_RECHTS, OUTPUT);
  pinMode(PIN_SCHRANKE, OUTPUT);
  digitalWrite(PIN_SCHRANKE, LOW);       // leave the barrier up
  lampenAus();

  // The system actively drives the inputs HIGH or LOW: no pull-up needed.
  pinMode(PIN_KONTAKT_EIN, INPUT);
  pinMode(PIN_KONTAKT_AUS, INPUT);
  pinMode(PIN_UNTEN, INPUT);
  pinMode(PIN_OBEN, INPUT);

  timerStarten();

}

void loop() {
  int ein = digitalRead(PIN_KONTAKT_EIN);
  int aus = digitalRead(PIN_KONTAKT_AUS);
  bool einSteigt = (altEin == LOW && ein == HIGH);   // front of the train reaches the switch-on contact
  bool ausFaellt = (altAus == HIGH && aus == LOW);   // end of the train has left the switch-off contact
  altEin = ein;
  altAus = aus;
  // Watch out: the RISING edge at PA0 already comes at 17.5 s – the train is still
  // on the crossing then (until 19.5 s)! Only the FALLING edge (20.5 s) means “train has passed”.

  if (einSteigt) blinkenStarten();

  if (ausFaellt) {
    digitalWrite(PIN_SCHRANKE, LOW);                 // raise, lamps keep flashing
    warteAufOben = true;
  }
  if (warteAufOben && digitalRead(PIN_OBEN) == HIGH) {
    warteAufOben = false;                            // barrier all the way up: lamps off now
    blinkenBeenden();
  }

  // Clock: toggle the lamps every 0.5 s
  if (halbeSekunde) {
    halbeSekunde = false;
    if (blinkAktiv) {
      phase = !phase;
      lampenSchreiben();
      ueberlaeufe++;
      if (ueberlaeufe == VORWARN_UEBERLAEUFE) {
        digitalWrite(PIN_SCHRANKE, HIGH);            // after 3 s of advance warning: lower
      }
    }
  }
}
