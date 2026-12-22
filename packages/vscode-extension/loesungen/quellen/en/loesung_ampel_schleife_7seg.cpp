#include <Arduino.h>
#include <stm32c0xx_hal.h>

// Traffic light with induction loop and 7-segment display (scenario "...and 7-segment display")
// SAMPLE SOLUTION Traffic light with induction loop and 7-segment display (= main_7seg.cpp).
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// The display shows how many seconds the current phase still lasts.
// No car on the loop: minus sign.

const uint32_t PIN_LED_RED    = PA11;
const uint32_t PIN_LED_YELLOW = PA1;   // Arduino A1 (PA2 is the UART to the PC)
const uint32_t PIN_LED_GREEN  = PA6;
const uint32_t PIN_LOOP       = PA7;   // induction loop: HIGH = a car is on the loop

// Segments a..g are at PB0..PB6 (a = bit 0 ... g = bit 6), common cathode: HIGH = segment on
const uint8_t ziffern[10] = {
  0x3F,  // 0
  0x06,  // 1
  0x5B,  // 2
  0x4F,  // 3
  0x66,  // 4
  0x6D,  // 5
  0x7D,  // 6
  0x07,  // 7
  0x7F,  // 8
  0x6F   // 9
};
const uint8_t MINUS = 0x40;            // segment g only

void anzeige(uint8_t muster) {
  GPIOB->ODR = muster;
}

void ampel(bool rot, bool gelb, bool gruen) {
  digitalWrite(PIN_LED_RED, rot);
  digitalWrite(PIN_LED_YELLOW, gelb);
  digitalWrite(PIN_LED_GREEN, gruen);
}

// One phase: set the lamps, then count down the seconds (e.g. 5, 4, 3, 2, 1)
void phase(bool rot, bool gelb, bool gruen, int sekunden) {
  ampel(rot, gelb, gruen);
  for (int s = sekunden; s >= 1; s--) {
    anzeige(ziffern[s]);
    delay(1000);
  }
}

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();        // switch on the clock for port B
  GPIOB->MODER = 0x1555;               // PB0 to PB6 as outputs

  pinMode(PIN_LOOP, INPUT_PULLDOWN);   // reliably LOW without a car
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);

  ampel(true, false, false);           // idle state: red
  anzeige(MINUS);                      // and minus sign
}

void loop() {
  // 1. Wait until a car drives onto the loop (display: minus)
  while (digitalRead(PIN_LOOP) == LOW) delay(10);

  // 2. One cycle with countdown display
  phase(true,  false, false, 5);       // red          5 s
  phase(true,  true,  false, 2);       // red+yellow   2 s
  phase(false, false, true,  5);       // green        5 s
  phase(false, true,  false, 1);       // yellow       1 s

  ampel(true, false, false);           // red again
  anzeige(MINUS);                      // and minus sign

  // 3. Continue only when the car has left the loop (otherwise the cycle restarts endlessly)
  while (digitalRead(PIN_LOOP) == HIGH) delay(10);
}
