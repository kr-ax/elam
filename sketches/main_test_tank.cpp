#include <Arduino.h>

// =====================================================================================
// Test Wassertank (Szenario „Wassertank mit Füllstandssensor (ADC)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Prüft Sensor und Pumpe ohne Regelung:
//   5 s Pumpe AN  → der Füllstand muss steigen
//   5 s Pumpe AUS → der Füllstand muss fallen (wenn der Abfluss offen ist)
//   … und wieder von vorn.
// Alle 500 ms steht auf der Konsole: Rohwandelwert x, U_e, Füllstand in % und der Zustand der Pumpe.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//   PA0  (A0)   Eingang  Füllstandssensor (analog)   0 V = leer … 3,3 V = voll
//   PA6  (D12)  Ausgang  Pumpe                       HIGH = Pumpe an (5 % je Sekunde)
//
// Formelsammlung „Analog – Digital – Wandlung“:
//   analogReadResolution(12) → n = 12 Bit → Stufen 0 … 4095
//   x = U_e / U_VCC · (2^n − 1)   →   U_e = x · U_VCC / 4095
//   Füllstand in Prozent: map(x, 0, 4095, 0, 100)
//
// Erwartung im Simulator (Start 20 %, Abfluss-Schieber 50 % = 1,5 %/s):
//   Pumpe an:  + 5 − 1,5 = + 3,5 % je Sekunde  → nach 5 s etwa 37 %
//   Pumpe aus: − 1,5 % je Sekunde              → nach 5 s etwa 30 %
//   Schieber auf 0 % → mit Pumpe + 5 %/s, ohne Pumpe bleibt der Füllstand stehen.
//   Bei 100 % mit laufender Pumpe zeigt der Simulator „Überlauf“.

const int P_A0    = A0;          // PA0, Füllstandssensor
const int P_PUMPE = D12;         // PA6, Pumpe
const float U_VCC = 3.3;

const unsigned long PHASE_MS = 5000;   // Dauer einer Phase (Pumpe an bzw. aus)

int sensorValue = 0;             // Rohwandelwert x
bool pumpeAn = true;
unsigned long phaseStart = 0;
unsigned long letzteAusgabe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  pinMode(P_PUMPE, OUTPUT);
  digitalWrite(P_PUMPE, HIGH);   // Test beginnt mit Pumpe an
  Serial.println("Test Wassertank: 5 s Pumpe an, 5 s Pumpe aus");
}

void loop() {
  // Phase wechseln
  if (millis() - phaseStart >= PHASE_MS) {
    phaseStart = millis();
    pumpeAn = !pumpeAn;
    digitalWrite(P_PUMPE, pumpeAn ? HIGH : LOW);
    Serial.println(pumpeAn ? "--- Pumpe AN ---" : "--- Pumpe AUS ---");
  }

  // Sensor lesen und ausgeben
  if (millis() - letzteAusgabe >= 500) {
    letzteAusgabe = millis();
    sensorValue = analogRead(P_A0);
    float ue = sensorValue * U_VCC / 4095;
    long prozent = map(sensorValue, 0, 4095, 0, 100);
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U_e = ");
    Serial.print(ue, 3);
    Serial.print(" V   Füllstand ");
    Serial.print(prozent);
    Serial.print(" %   Pumpe ");
    Serial.println(pumpeAn ? "an" : "aus");
  }
}
