#include <Arduino.h>

// =====================================================================================
// Ampel (Szenario „Ampel“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Ampel.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Die Ampel durchläuft immer wieder die Phasen
//          Rot (5 s) → Rot + Gelb (2 s) → Grün (5 s) → Gelb (1 s) → wieder Rot.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA11        Ausgang  Lampe rot     HIGH = an
//   PA1  (A1)   Ausgang  Lampe gelb    HIGH = an   (PA2 ist auf dem NUCLEO die Leitung zum PC)
//   PA6  (D12)  Ausgang  Lampe grün    HIGH = an

const uint32_t PIN_ROT  = PA11;
const uint32_t PIN_GELB = PA1;
const uint32_t PIN_GRUEN = PA6;

// Lampen setzen und die Phase eine Zeit lang halten
void phase(bool rot, bool gelb, bool gruen, uint32_t dauer_ms) {
  digitalWrite(PIN_ROT, rot ? HIGH : LOW);
  digitalWrite(PIN_GELB, gelb ? HIGH : LOW);
  digitalWrite(PIN_GRUEN, gruen ? HIGH : LOW);
  delay(dauer_ms);
}

void setup() {
  pinMode(PIN_ROT, OUTPUT);
  pinMode(PIN_GELB, OUTPUT);
  pinMode(PIN_GRUEN, OUTPUT);
}

void loop() {
  phase(true,  false, false, 5000);   // Rot
  phase(true,  true,  false, 2000);   // Rot + Gelb
  phase(false, false, true,  5000);   // Grün
  phase(false, true,  false, 1000);   // Gelb
}
