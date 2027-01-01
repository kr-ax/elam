#include <Arduino.h>

// =====================================================================================
// Servomotor (Szenario „Servomotor (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Servomotor – entspricht STUFE 3 aus main_servomotor.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: langsam schwenken 0° → 180° → 0°, 1° alle 20 ms (Winkel → Pulsbreite → analogWrite-Wert).
//
// Ein Modellbau-Servo hängt an PC7 (Arduino D9). Er erwartet alle 20 ms einen Puls (50 Hz).
// Die Pulsbreite legt den Winkel des Hebels fest:
//   0,5 ms = 0°  ·  1,5 ms = 90°  ·  2,5 ms = 180°   (dazwischen gleichmäßig)
// Im Servo vergleicht eine Regelelektronik den Sollwinkel (aus dem Puls) mit dem Istwinkel
// (Potentiometer auf der Abtriebsachse) und lässt den Motor drehen, bis beide gleich sind.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PC7  (D9)   Ausgang  Steuersignal Servo (TIM3_CH2, PWM)
//
// Formelsammlung „PWM“:
//   analogWriteFrequency(f)       Frequenz in Hz           → Periodendauer T = 1 / f
//   analogWriteResolution(n)      Auflösung n Bit          → Werte 0 … 2^n − 1
//   Tastgrad = Pulsweite / Periodendauer
//   analogWrite(pin, wert)        wert = Tastgrad · (2^n − 1)
//   map(x, von_min, von_max, nach_min, nach_max)

const int P_SERVO = D9;            // PC7
const int AUFLOESUNG = 16;         // Bit → Werte 0 … 65535

// Winkel (0 … 180°) → analogWrite-Wert bei 50 Hz und 16 Bit
int winkelZuWert(int winkel) {
  float puls_ms = 0.5 + winkel / 180.0 * 2.0;      // 0,5 … 2,5 ms
  float tastgrad = puls_ms / 20.0;                 // Periodendauer 20 ms
  return (int)(tastgrad * 65535 + 0.5);            // gerundet
  // gleichwertig: map(winkel, 0, 180, 1638, 8192)
}

void stelleWinkel(int winkel) {
  int wert = winkelZuWert(winkel);
  analogWrite(P_SERVO, wert);
}

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);        // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(AUFLOESUNG);
}

void loop() {
  for (int w = 0; w <= 180; w++) { stelleWinkel(w); delay(20); }
  for (int w = 180; w >= 0; w--) { stelleWinkel(w); delay(20); }
}
