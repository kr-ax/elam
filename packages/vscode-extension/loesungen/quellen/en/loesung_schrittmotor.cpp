#include <Arduino.h>

// =====================================================================================
// Stepper motor with H-bridge (scenario “Stepper motor with H-bridge (GPIO)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Stepper motor – corresponds to stage 3 (STUFE 3) in main_schrittmotor.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: 6 full steps forward, 6 backward (300 ms each), step counter on the console.
//
// A simple stepper motor has two coils (A and B) and a permanent magnet as the rotor.
// A driver with two H-bridges (like the L298N module) switches the current through the coils.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PB3  (D3)   output   IN1  ┐ H-bridge A → coil A
//   PB4  (D5)   output   IN2  ┘
//   PB5  (D6)   output   IN3  ┐ H-bridge B → coil B
//   PB0  (D10)  output   IN4  ┘
//
// H-bridge: IN1 = 1, IN2 = 0 → current through coil A in the plus direction (A+)
//                     IN1 = 0, IN2 = 1 → minus direction (A−);  both equal → no current
//
// Full-step sequence (one coil each):  step     IN1 IN2 IN3 IN4   rotor (north pole)
//                                        1       1   0   0   0    0°   (A+)
//                                        2       0   0   1   0    90°  (B+)
//                                        3       0   1   0   0    180° (A−)
//                                        4       0   0   0   1    270° (B−)
// The motor in the simulator has 4 steps per revolution (real motors usually 200).

const int IN1 = D3;   // PB3
const int IN2 = D5;   // PB4
const int IN3 = D6;   // PB5
const int IN4 = D10;  // PB0

void setzen(int a1, int a2, int b1, int b2) {
  digitalWrite(IN1, a1);
  digitalWrite(IN2, a2);
  digitalWrite(IN3, b1);
  digitalWrite(IN4, b2);
}

// full step number n (0 … 3)
void schritt(int n) {
  switch (n) {
    case 0: setzen(1, 0, 0, 0); break;   // A+
    case 1: setzen(0, 0, 1, 0); break;   // B+
    case 2: setzen(0, 1, 0, 0); break;   // A−
    case 3: setzen(0, 0, 0, 1); break;   // B−
  }
}

int nummer = 0;      // current position in the sequence
long zaehler = 0;    // total steps (forward +1, backward −1)

void setup() {
  Serial.begin(9600);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
}

void loop() {
  for (int i = 0; i < 6; i++) {
    nummer = (nummer + 1) % 4; schritt(nummer); zaehler++;
    Serial.print("forward: ");  Serial.println(zaehler);
    delay(300);
  }
  for (int i = 0; i < 6; i++) {
    nummer = (nummer + 3) % 4; schritt(nummer); zaehler--;   // +3 equals −1 (modulo 4)
    Serial.print("backward: "); Serial.println(zaehler);
    delay(300);
  }
  delay(1000);
}
