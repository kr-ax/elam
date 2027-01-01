#include <Arduino.h>

// =====================================================================================
// Blinkly (Szenario „Blinkly“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Blinkly.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Die grüne LED LD4 auf dem NUCLEO blinkt: 0,5 s an, 0,5 s aus (1 Hz).
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA5  (D13)  Ausgang  LED LD4      HIGH = an

const uint32_t PIN_LED = PA5;

void setup() {
  pinMode(PIN_LED, OUTPUT);
}

void loop() {
  digitalWrite(PIN_LED, HIGH);   // LED an
  delay(500);
  digitalWrite(PIN_LED, LOW);    // LED aus
  delay(500);
}
