// Beispiel für den Versuchsaufbau (Version 0.22.0): Frequenz und Tastgrad eines Timers TLC555 mit pulseIn messen.
#include <Arduino.h>

// pulseIn misst mit STM32duino nur an Pins mit Nummer 0 … 7 richtig (z. B. PB2, nicht PA8)
const uint32_t PIN_TAKT = PB2;        // CN10-18, Ausgang OUT des TLC555
const unsigned long WARTEN = 3000000; // höchstens 3 s auf eine Flanke warten (in µs)

void setup() {
  Serial.begin(9600);
  pinMode(PIN_TAKT, INPUT);           // OUT hat immer einen festen Pegel, kein Pull-Widerstand nötig
}

void loop() {
  unsigned long tHigh = pulseIn(PIN_TAKT, HIGH, WARTEN);
  unsigned long tLow = pulseIn(PIN_TAKT, LOW, WARTEN);
  if (tHigh == 0 || tLow == 0) {
    Serial.println("kein Takt");
    return;
  }
  float periode = tHigh + tLow;       // in µs
  Serial.print("f = ");
  Serial.print(1000000.0 / periode);
  Serial.print(" Hz, Tastgrad = ");
  Serial.print(100.0 * tHigh / periode);
  Serial.println(" %");
}
