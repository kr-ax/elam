#include <Arduino.h>

// =====================================================================================
// Testprogramm Servomotor (Szenario „Servomotor (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Der Servomotor hängt an PC7 (Arduino D9). Er braucht alle 20 ms einen Puls (50 Hz):
//   0,5 ms = 0°  ·  1,0 ms = 45°  ·  1,5 ms = 90°  ·  2,0 ms = 135°  ·  2,5 ms = 180°
//
// Rechnung (Formelsammlung: Tastgrad = Pulsweite / Periodendauer):
//   Periodendauer T = 1 / 50 Hz = 20 ms, Auflösung 16 Bit → größter Wert 65535 (= 100 %)
//   0,5 ms / 20 ms =  2,5 % → 65535 · 0,025 = 1638
//   1,5 ms / 20 ms =  7,5 % → 65535 · 0,075 = 4915
//   2,5 ms / 20 ms = 12,5 % → 65535 · 0,125 = 8192
//
// Ablauf (je 1 s, Ausgabe auf der Konsole):
//   0° → 90° → 180° → 45° → 135° → Pulse aus (Servo kraftlos, bleibt stehen)
//   → 90° mit 1 kHz statt 50 Hz (Puls nur 0,075 ms → Servo erkennt ihn nicht, bleibt stehen)
//   → wieder 50 Hz, 90° → von vorn.
// Erwartung im Simulator: Ist = Soll nach jeweils höchstens 0,3 s; bei „Pulse aus“ und 1 kHz
// „Regelung aus – Motor stromlos“, der Hebel bleibt bei 135°.

const int P_SERVO = D9;            // PC7

void stelle(int wert, const char *text) {
  analogWrite(P_SERVO, wert);
  Serial.print(millis());
  Serial.print(" ms: ");
  Serial.println(text);
  delay(1000);
}

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);        // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(16);       // Pulsweite 0 … 65535
}

void loop() {
  analogWriteFrequency(50);
  stelle(1638, "0 Grad (0,5 ms)");
  stelle(4915, "90 Grad (1,5 ms)");
  stelle(8192, "180 Grad (2,5 ms)");
  stelle(3277, "45 Grad (1,0 ms)");
  stelle(6554, "135 Grad (2,0 ms)");
  stelle(0,    "Pulse aus");
  analogWriteFrequency(1000);      // falsche Frequenz
  stelle(4915, "1 kHz, 7,5 % (falsch)");
  analogWriteFrequency(50);
  stelle(4915, "wieder 50 Hz, 90 Grad");
}
