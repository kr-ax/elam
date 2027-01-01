#include <Arduino.h>

// =====================================================================================
// Test A/D-Wandler (für die Prüfung des Simulators Machinula, Szenarien der Gruppe „ADC“)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Liest A0 (PA0) alle 200 ms und gibt auf der Konsole (Serial) aus:
//   Rohwandelwert x, Eingangsspannung U_e und Prozent.
//
// Formelsammlung „Analog – Digital – Wandlung“:
//   Stufen 0 … (2^n − 1), U_LSB = U_VCC / 2^n, Rohwandelwert x = U_e / U_VCC · (2^n − 1)
//   → zurückgerechnet: U_e = x · U_VCC / (2^n − 1), Prozent mit map(x, 0, 2^n − 1, 0, 100)
//
// Bitte dreimal bauen und die firmware.elf jeweils umbenennen:
//   AUFLOESUNG 0  → test-adc-standard.elf   (ohne analogReadResolution: Voreinstellung 10 Bit)
//   AUFLOESUNG 12 → test-adc-12bit.elf
//   AUFLOESUNG 8  → test-adc-8bit.elf
// Im Simulator z. B. das Szenario „Dämmerungsschalter (ADC)“ wählen und die Helligkeit verstellen.
#define AUFLOESUNG 12

const int P_A0 = A0;             // PA0 (ADC_IN0)
const float U_VCC = 3.3;         // Referenzspannung am NUCLEO

#if AUFLOESUNG == 0
const int n = 10;                // ohne analogReadResolution liefert analogRead 10 Bit
#else
const int n = AUFLOESUNG;
#endif
const long X_MAX = (1L << n) - 1;   // 2^n − 1

int sensorValue = 0;

void setup() {
  Serial.begin(9600);
#if AUFLOESUNG != 0
  analogReadResolution(AUFLOESUNG);   // mögliche Bitbreiten 8, 10, 12
#endif
  Serial.print("Test ADC, n = ");
  Serial.print(n);
  Serial.println(" Bit");
}

void loop() {
  sensorValue = analogRead(P_A0);
  float ue = sensorValue * U_VCC / X_MAX;
  long prozent = map(sensorValue, 0, X_MAX, 0, 100);
  Serial.print("x = ");
  Serial.print(sensorValue);
  Serial.print("   U_e = ");
  Serial.print(ue, 3);
  Serial.print(" V   ");
  Serial.print(prozent);
  Serial.println(" %");
  delay(200);
}
