#include <Arduino.h>

// =====================================================================================
// Barrier with servo (scenario “Barrier with servo (PWM)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Barrier with servo.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: The barrier is up for 3 s and down for 3 s, always alternating.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PC7  (D9)   output   barrier servo (PWM, TIM3 channel 2)
//
// The servo needs a pulse every 20 ms (50 Hz):
//   1.0 ms = barrier up (0°)  ·  1.5 ms = 45°  ·  2.0 ms = barrier down (90°)
//
// Formula sheet “PWM” (duty cycle = pulse width / period, 16 bits → 0 … 65535):
//   1.0 ms / 20 ms = 5 %  → 65535 · 0.05 = 3277
//   2.0 ms / 20 ms = 10 % → 65535 · 0.10 = 6554

const int P_SERVO = D9;            // PC7
const int OBEN  = 3277;            // 1.0 ms
const int UNTEN = 6554;            // 2.0 ms

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);        // 50 Hz → period 20 ms
  analogWriteResolution(16);       // values 0 … 65535
}

void loop() {
  Serial.println("Barrier up");
  analogWrite(P_SERVO, OBEN);
  delay(3000);
  Serial.println("Barrier down");
  analogWrite(P_SERVO, UNTEN);
  delay(3000);
}
