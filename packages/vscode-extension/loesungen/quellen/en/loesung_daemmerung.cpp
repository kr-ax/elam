#include <Arduino.h>

// =====================================================================================
// Twilight switch (scenario “Twilight switch (ADC)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Twilight switch – corresponds to stage 2 (STUFE 2) in main_daemmerung.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: Lamp on if x < 1241 (U_e < 1.0 V), otherwise off. At dusk it flickers because the value is noisy (hysteresis: stage 3 ★).
//
// Note on the simulator (Machinula): it calculates every instruction and reaches about 1/5 of the real speed;
// it skips waiting times (delay). With STM32duino, analogRead takes about 0.3 ms (the ADC is set up again for each
// call). Without a pause in loop(), the simulation therefore runs slower than real time. That is why it only measures
// every 20 ms here (sampling time, delay(20) at the end of loop()) – fully sufficient for level and brightness.
//
// A light sensor (LDR in a voltage divider) outputs a voltage: 0 V = dark, 3.3 V = bright
// (simplified: linear). The voltage is slightly noisy (± 1 %, which is about ± 41 steps with 12 bits).
// The street lamp should switch on at dusk.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA0  (A0)   input    light sensor (analog)   0 V … 3.3 V
//   PA6  (D12)  output   street lamp             HIGH = on
//
// Formula sheet “Analog-to-digital conversion”:
//   analogReadResolution(12) → 0 … 4095,  x = U_e / U_VCC · (2^n − 1)
//   Example: threshold 1.0 V → x = 1.0 V / 3.3 V · 4095 ≈ 1241
//
// In the simulator: set the brightness with the slider or switch on “Automatic day cycle”
// (one day = 60 s). The signal diagram (PA6) shows how often the lamp switches.

const int P_A0    = A0;          // PA0, light sensor
const int P_LAMPE = D12;         // PA6, street lamp

int sensorValue = 0;
unsigned long letzteAusgabe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  pinMode(P_LAMPE, OUTPUT);
}

void loop() {
  sensorValue = analogRead(P_A0);

  if (sensorValue < 1241) digitalWrite(P_LAMPE, HIGH);   // dark → on
  else digitalWrite(P_LAMPE, LOW);                       // bright → off

  if (millis() - letzteAusgabe >= 500) {
    letzteAusgabe = millis();
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U_e = ");
    Serial.print(sensorValue * 3.3 / 4095, 2);
    Serial.print(" V");
    Serial.print("  Lamp ");
    Serial.print(digitalRead(P_LAMPE) ? "on" : "off");
    Serial.println();
  }
  delay(20);   // sampling time: measure every 20 ms (important in the simulator, see note above)
}
