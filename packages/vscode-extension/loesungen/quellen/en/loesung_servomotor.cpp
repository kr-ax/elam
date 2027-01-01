#include <Arduino.h>

// =====================================================================================
// Servo motor (scenario “Servo motor (PWM)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Servo motor – corresponds to stage 3 (STUFE 3) in main_servomotor.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: slow sweep 0° → 180° → 0°, 1° every 20 ms (angle → pulse width → analogWrite value).
//
// A model servo is connected to PC7 (Arduino D9). It expects a pulse every 20 ms (50 Hz).
// The pulse width sets the angle of the arm:
//   0.5 ms = 0°  ·  1.5 ms = 90°  ·  2.5 ms = 180°   (linear in between)
// In the servo, control electronics compare the target angle (from the pulse) with the actual angle
// (potentiometer on the output shaft) and run the motor until both are equal.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PC7  (D9)   output   servo control signal (TIM3_CH2, PWM)
//
// Formula sheet “PWM”:
//   analogWriteFrequency(f)       frequency in Hz          → period T = 1 / f
//   analogWriteResolution(n)      resolution n bits        → values 0 … 2^n − 1
//   Duty cycle = pulse width / period
//   analogWrite(pin, value)       value = duty cycle · (2^n − 1)
//   map(x, from_min, from_max, to_min, to_max)

const int P_SERVO = D9;            // PC7
const int AUFLOESUNG = 16;         // bits → values 0 … 65535

// Angle (0 … 180°) → analogWrite value at 50 Hz and 16 bits
int winkelZuWert(int winkel) {
  float puls_ms = 0.5 + winkel / 180.0 * 2.0;      // 0.5 … 2.5 ms
  float tastgrad = puls_ms / 20.0;                 // period 20 ms
  return (int)(tastgrad * 65535 + 0.5);            // rounded
  // equivalent: map(winkel, 0, 180, 1638, 8192)
}

void stelleWinkel(int winkel) {
  int wert = winkelZuWert(winkel);
  analogWrite(P_SERVO, wert);
}

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);        // 50 Hz → period 20 ms
  analogWriteResolution(AUFLOESUNG);
}

void loop() {
  for (int w = 0; w <= 180; w++) { stelleWinkel(w); delay(20); }
  for (int w = 180; w >= 0; w--) { stelleWinkel(w); delay(20); }
}
