#include <Arduino.h>
#include <stm32c0xx_hal.h>
// Visitor counter at the museum entrance (scenario "Visitor counter with push button (bouncing)")
// SAMPLE SOLUTION Visitor counter – corresponds to stage 3 (STUFE 3) in main_prellen.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: Debounce the count button by interrupt (CHANGE) with a time stamp: a press only counts if the button
//                was released for at least SPERRZEIT before; display, lamps “Vacant”/“Full”, reset button.
//
// Note on the simulator (ELAM): it calculates every instruction and reaches about 1/5 of the real speed;
// it skips waiting times (delay). If loop() only polls buttons without a pause, the simulation runs slower than
// real time. Solution: a short pause (sampling time) at the end of loop(), e.g. delay(10).
//
//  Count button  PA7  (Arduino D11)  to GND, pressed = LOW  -> INPUT_PULLUP
//  Reset button  PA0  (Arduino A0)   to GND, pressed = LOW  -> INPUT_PULLUP
//  Green lamp    PA6   "Vacant"      Red lamp   PA11  "Full" (from 9 visitors)
//  7-segment     PB0..PB6 = segments a..g (common cathode, HIGH = segment on)

const uint32_t PIN_TASTER = PA7;
const uint32_t PIN_RESET  = PA0;
const uint32_t PIN_FREI   = PA6;
const uint32_t PIN_VOLL   = PA11;
const int MAX_BESUCHER = 9;
const uint32_t ENTPRELLZEIT = 20;   // ms; must be longer than the bouncing (adjustable in the emulator: 1 to 20 ms)
const uint32_t SPERRZEIT = 30;      // ms (stage 3); must also be longer than the bouncing

// Segment patterns of the digits 0..9 (bit 0 = a ... bit 6 = g)
const uint8_t ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};

volatile int besucher = 0;
int angezeigt = -1;

void anzeigen() {
  if (angezeigt == besucher) return;
  angezeigt = besucher;
  GPIOB->ODR = ziffern[besucher];
  digitalWrite(PIN_FREI, besucher < MAX_BESUCHER ? HIGH : LOW);
  digitalWrite(PIN_VOLL, besucher >= MAX_BESUCHER ? HIGH : LOW);
}

void besucherZaehlen() {
  if (besucher < MAX_BESUCHER) besucher++;
}

// The button bounces when pressed AND when released. Releasing it therefore also causes
// falling edges. That is why the interrupt reacts to both edges (CHANGE):
//   - Pin HIGH (released or bouncing): remember the time.
//   - Pin LOW: only counts if the pin was HIGH for at least SPERRZEIT before.
// Same idea as stage 2 ("the level must be stable for some time"), only in the interrupt.
volatile uint32_t letzteSteigende = 0;
void tasterIsr() {                       // runs on every edge at PA7
  uint32_t jetzt = millis();
  if (digitalRead(PIN_TASTER) == HIGH) {
    letzteSteigende = jetzt;             // released (or bouncing): remember the time
  } else if (jetzt - letzteSteigende >= SPERRZEIT) {
    besucherZaehlen();                   // was high long enough -> real press
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();
  GPIOB->MODER = 0x1555;                 // PB0..PB6 as outputs
  pinMode(PIN_TASTER, INPUT_PULLUP);
  pinMode(PIN_RESET, INPUT_PULLUP);
  pinMode(PIN_FREI, OUTPUT);
  pinMode(PIN_VOLL, OUTPUT);
  anzeigen();
  attachInterrupt(digitalPinToInterrupt(PIN_TASTER), tasterIsr, CHANGE);
}

void loop() {
  // Reset button: bouncing does no harm here, because "set to 0" may happen any number of times in a row.
  if (digitalRead(PIN_RESET) == LOW) besucher = 0;

  // STAGE 3: Counting is done in the interrupt (tasterIsr), loop() only displays.

  anzeigen();
  delay(10);   // sampling time 10 ms (important in the simulator, see note above); counting is done in the interrupt
}
