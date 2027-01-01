#include <Arduino.h>

// =====================================================================================
// Testprogramm Servo-Schranke (Szenario „Bahnübergang mit Servo-Schranke (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Der Servo der Schranke hängt an PC7 (Arduino D9).
// Er braucht alle 20 ms einen Puls (50 Hz):
//   1,0 ms = Schranke oben (0°)  ·  1,5 ms = 45°  ·  2,0 ms = Schranke unten (90°)
//
// Rechnung (Formelsammlung: Tastgrad = Pulsweite / Periodendauer):
//   Periodendauer T = 1 / 50 Hz = 20 ms
//   Auflösung 16 Bit → größter Wert 65535 (= 100 %)
//   1,0 ms / 20 ms =  5 %   → 65535 · 0,050 = 3277
//   1,5 ms / 20 ms =  7,5 % → 65535 · 0,075 = 4915
//   2,0 ms / 20 ms = 10 %   → 65535 · 0,100 = 6554
//
// Ablauf: oben → 45° → unten → 45° → … , je 2 s. Der Zug fährt dabei einfach durch
// (das Programm wertet die Gleiskontakte nicht aus). Im Simulator unter der Zeichnung prüfen:
//   „Servo: Puls 1,00 ms · Periode 20,0 ms → Soll 0°“ usw.
// Im Timing-Diagramm (Ansicht „Timing“) ist PC7 als Pulsfolge zu sehen.

const int P_SERVO = D9;            // PC7

const int OBEN   = 3277;           // 1,0 ms
const int MITTE  = 4915;           // 1,5 ms
const int UNTEN  = 6554;           // 2,0 ms

void setup() {
  analogWriteFrequency(50);        // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(16);       // Pulsweite 0 … 65535
  analogWrite(P_SERVO, OBEN);      // Schranke oben
  delay(2000);
}

void loop() {
  analogWrite(P_SERVO, MITTE);     // 45°
  delay(2000);
  analogWrite(P_SERVO, UNTEN);     // unten (90°)
  delay(2000);
  analogWrite(P_SERVO, MITTE);     // 45°
  delay(2000);
  analogWrite(P_SERVO, OBEN);      // oben (0°)
  delay(2000);
}
