#include <Arduino.h>
#include <Servo.h>

// =====================================================================================
// Test-ELF: Servo-Bibliothek (Servo.h) im Szenario „Servomotor (PWM)“ in Machinula
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Prüft, ob Machinula die Servo-Bibliothek von STM32duino richtig simuliert.
// Die Bibliothek erzeugt die Pulse NICHT mit analogWrite, sondern per Timer-Interrupt
// und digitalWrite (Software-Pulse). Der Servo hängt wie im Szenario an PC7 (D9).
//
// attach(pin, 500, 2500): 0° = 0,5 ms, 180° = 2,5 ms – passend zum Servo im Simulator.
// (Ohne diese Grenzen nimmt die Bibliothek 544 … 2400 µs → Winkel nur ca. 4° … 171°.)
//
// Ablauf (wiederholt sich): 0° → 90° → 180° im Sekundentakt, danach
// writeMicroseconds(1000) → 45°. Die Konsole zeigt jeden Schritt.

const int P_SERVO = D9;            // PC7
Servo servo;

void stelle(int winkel) {
  servo.write(winkel);
  Serial.print("write(");  Serial.print(winkel);
  Serial.print(") -> Puls "); Serial.print(servo.readMicroseconds());
  Serial.println(" us");
  delay(1000);
}

void setup() {
  Serial.begin(9600);
  servo.attach(P_SERVO, 500, 2500);
}

void loop() {
  stelle(0);
  stelle(90);
  stelle(180);
  servo.writeMicroseconds(1000);
  Serial.println("writeMicroseconds(1000) -> 45 Grad");
  delay(1000);
}
