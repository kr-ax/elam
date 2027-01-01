#include <Arduino.h>

// =====================================================================================
// Schranke mit Servo (Szenario „Schranke mit Servo (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Schranke mit Servo.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Die Schranke ist 3 s oben und 3 s unten, immer im Wechsel.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PC7  (D9)   Ausgang  Servo der Schranke (PWM, TIM3 Kanal 2)
//
// Der Servo braucht alle 20 ms einen Puls (50 Hz):
//   1,0 ms = Schranke oben (0°)  ·  1,5 ms = 45°  ·  2,0 ms = Schranke unten (90°)
//
// Formelsammlung „PWM“ (Tastgrad = Pulsweite / Periodendauer, 16 Bit → 0 … 65535):
//   1,0 ms / 20 ms = 5 %  → 65535 · 0,05 = 3277
//   2,0 ms / 20 ms = 10 % → 65535 · 0,10 = 6554

const int P_SERVO = D9;            // PC7
const int OBEN  = 3277;            // 1,0 ms
const int UNTEN = 6554;            // 2,0 ms

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);        // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(16);       // Werte 0 … 65535
}

void loop() {
  Serial.println("Schranke hoch");
  analogWrite(P_SERVO, OBEN);
  delay(3000);
  Serial.println("Schranke runter");
  analogWrite(P_SERVO, UNTEN);
  delay(3000);
}
