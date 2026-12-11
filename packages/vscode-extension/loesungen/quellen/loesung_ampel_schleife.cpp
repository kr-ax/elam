#include <Arduino.h>
#include <stm32c0xx_hal.h>

// Ampel mit Kontaktschleife (Szenario "Ampel mit Kontaktschleife")
// MUSTERLÖSUNG Ampel mit Kontaktschleife (= main.cpp).
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
const uint32_t PIN_LED_RED    = PA11;
const uint32_t PIN_LED_YELLOW = PA1;   // Arduino A1 (PA2 ist auf dem Nucleo die UART-Leitung zum PC)
const uint32_t PIN_LED_GREEN  = PA6;
const uint32_t PIN_LOOP       = PA7;   // Kontaktschleife: HIGH = Auto steht auf der Schleife

void setup() {
  pinMode(PIN_LOOP, INPUT_PULLDOWN);   // ohne Auto sicher LOW
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  digitalWrite(PIN_LED_RED, HIGH);     // Ruhezustand: Rot
  digitalWrite(PIN_LED_YELLOW, LOW);
  digitalWrite(PIN_LED_GREEN, LOW);
}

void loop() {
  // 1. Warten, bis ein Auto auf die Schleife fährt
  while (digitalRead(PIN_LOOP) == LOW) delay(10);

  // 2. Ein Zyklus
  digitalWrite(PIN_LED_RED, HIGH);    digitalWrite(PIN_LED_YELLOW, LOW);  digitalWrite(PIN_LED_GREEN, LOW);  delay(5000);  // Rot
  digitalWrite(PIN_LED_RED, HIGH);    digitalWrite(PIN_LED_YELLOW, HIGH); digitalWrite(PIN_LED_GREEN, LOW);  delay(2000);  // Rot+Gelb
  digitalWrite(PIN_LED_RED, LOW);     digitalWrite(PIN_LED_YELLOW, LOW);  digitalWrite(PIN_LED_GREEN, HIGH); delay(5000);  // Grün
  digitalWrite(PIN_LED_RED, LOW);     digitalWrite(PIN_LED_YELLOW, HIGH); digitalWrite(PIN_LED_GREEN, LOW);  delay(1000);  // Gelb
  digitalWrite(PIN_LED_RED, HIGH);    digitalWrite(PIN_LED_YELLOW, LOW);  digitalWrite(PIN_LED_GREEN, LOW);                 // wieder Rot

  // 3. Erst weiter, wenn das Auto die Schleife verlassen hat (sonst läuft der Zyklus endlos neu)
  while (digitalRead(PIN_LOOP) == HIGH) delay(10);
}
