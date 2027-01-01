#include <Arduino.h>

// =====================================================================================
// Water tank with level sensor (scenario “Water tank with level sensor (ADC)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Water tank – corresponds to stage 4 (STUFE 4, ★) in main_tank.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: Two-point control WITH hysteresis: pump on below 40 %, off above 60 %. The level visibly swings
//                between 40 % and 60 % (drain valve open), the pump rarely switches. Print x, U_e, % every 500 ms.
//
// Note on the simulator (Machinula): it calculates every instruction and reaches about 1/5 of the real speed;
// it skips waiting times (delay). With STM32duino, analogRead takes about 0.3 ms (the ADC is set up again for each
// call). Without a pause in loop(), the simulation therefore runs slower than real time. That is why it only measures
// every 20 ms here (sampling time, delay(20) at the end of loop()) – fully sufficient for level and brightness.
//
// A sensor measures the level of the tank and outputs a voltage:
//   0 V = empty, 3.3 V = full (linear in between, 50 % → 1.65 V).
// A pump refills (5 % per second), at the bottom water drains through a valve (0 … 3 % per second).
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA0  (A0)   input    level sensor (analog)   0 V … 3.3 V
//   PA6  (D12)  output   pump                    HIGH = pump on
//
// Formula sheet “Analog-to-digital conversion”:
//   analogReadResolution(12) → n = 12 bits → 2^n = 4096 steps: 0 … 4095
//   U_LSB = U_VCC / 2^n = 3.3 V / 4096 ≈ 0.8 mV
//   Raw value x = U_e / U_VCC · (2^n − 1)       → back: U_e = x · U_VCC / (2^n − 1)
//   Percent: map(x, 0, 4095, 0, 100)
//
// The console (Serial) shows the output; the ADC magnifier shows the last conversion.

const int P_A0    = A0;          // PA0, level sensor
const int P_PUMPE = D12;         // PA6, pump
const float U_VCC = 3.3;

int sensorValue = 0;             // raw value x
unsigned long letzteAusgabe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);      // n = 12 bits
  pinMode(P_PUMPE, OUTPUT);
  digitalWrite(P_PUMPE, LOW);
}

void loop() {
  sensorValue = analogRead(P_A0);
  float ue = sensorValue * U_VCC / 4095;          // U_e in volts
  long prozent = map(sensorValue, 0, 4095, 0, 100);

  if (prozent < 40) digitalWrite(P_PUMPE, HIGH);  // lower threshold: on
  if (prozent > 60) digitalWrite(P_PUMPE, LOW);   // upper threshold: off
  // between 40 % and 60 % the pump stays as it is (hysteresis)

  if (millis() - letzteAusgabe >= 500) {
    letzteAusgabe = millis();
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U_e = ");
    Serial.print(ue, 2);
    Serial.print(" V   level ");
    Serial.print(prozent);
    Serial.print(" %");
    Serial.print("  Pump ");
    Serial.print(digitalRead(P_PUMPE) ? "on" : "off");
    Serial.println();
  }
  delay(20);   // sampling time: measure every 20 ms (important in the simulator, see note above)
}
