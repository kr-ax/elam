#include <Arduino.h>
#include <stm32c0xx_hal.h>

// Traffic light with induction loop (scenario "Traffic light with induction loop")
// SAMPLE SOLUTION Traffic light with induction loop (= main.cpp).
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
const uint32_t PIN_LED_RED    = PA11;
const uint32_t PIN_LED_YELLOW = PA1;   // Arduino A1 (PA2 is the UART line to the PC on the Nucleo)
const uint32_t PIN_LED_GREEN  = PA6;
const uint32_t PIN_LOOP       = PA7;   // induction loop: HIGH = a car is on the loop

void setup() {
  pinMode(PIN_LOOP, INPUT_PULLDOWN);   // reliably LOW without a car
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  digitalWrite(PIN_LED_RED, HIGH);     // idle state: red
  digitalWrite(PIN_LED_YELLOW, LOW);
  digitalWrite(PIN_LED_GREEN, LOW);
}

void loop() {
  // 1. Wait until a car drives onto the loop
  while (digitalRead(PIN_LOOP) == LOW) delay(10);

  // 2. One cycle
  digitalWrite(PIN_LED_RED, HIGH);    digitalWrite(PIN_LED_YELLOW, LOW);  digitalWrite(PIN_LED_GREEN, LOW);  delay(5000);  // red
  digitalWrite(PIN_LED_RED, HIGH);    digitalWrite(PIN_LED_YELLOW, HIGH); digitalWrite(PIN_LED_GREEN, LOW);  delay(2000);  // red+yellow
  digitalWrite(PIN_LED_RED, LOW);     digitalWrite(PIN_LED_YELLOW, LOW);  digitalWrite(PIN_LED_GREEN, HIGH); delay(5000);  // green
  digitalWrite(PIN_LED_RED, LOW);     digitalWrite(PIN_LED_YELLOW, HIGH); digitalWrite(PIN_LED_GREEN, LOW);  delay(1000);  // yellow
  digitalWrite(PIN_LED_RED, HIGH);    digitalWrite(PIN_LED_YELLOW, LOW);  digitalWrite(PIN_LED_GREEN, LOW);                 // red again

  // 3. Continue only when the car has left the loop (otherwise the cycle restarts endlessly)
  while (digitalRead(PIN_LOOP) == HIGH) delay(10);
}
