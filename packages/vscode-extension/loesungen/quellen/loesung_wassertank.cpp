#include <Arduino.h>

// =====================================================================================
// Wassertank mit Füllstandssensor (Szenario „Wassertank mit Füllstandssensor (ADC)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Wassertank – entspricht STUFE 4 (★) aus main_tank.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Zweipunktregelung MIT Hysterese: Pumpe an unter 40 %, aus über 60 %. Der Füllstand pendelt sichtbar
//          zwischen 40 % und 60 % (Abfluss-Schieber offen), die Pumpe schaltet selten. Ausgabe x, U_e, % alle 500 ms.
//
// Hinweis zum Simulator (Machinula): Er rechnet jeden Befehl nach und schafft etwa 1/5 der echten Geschwindigkeit;
// Wartezeiten (delay) überspringt er. analogRead dauert mit STM32duino ca. 0,3 ms (der ADC wird bei jedem Aufruf neu
// eingerichtet). Ohne Pause in loop() läuft die Simulation deshalb langsamer als Echtzeit. Darum wird hier nur alle
// 20 ms gemessen (Abtastzeit, delay(20) am Ende von loop()) – für Füllstand und Helligkeit völlig ausreichend.
//
// Ein Sensor misst den Füllstand des Tanks und gibt eine Spannung aus:
//   0 V = leer, 3,3 V = voll (gleichmäßig dazwischen, 50 % → 1,65 V).
// Eine Pumpe füllt nach (5 % je Sekunde), unten läuft über einen Schieber Wasser ab (0 … 3 % je Sekunde).
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA0  (A0)   Eingang  Füllstandssensor (analog)   0 V … 3,3 V
//   PA6  (D12)  Ausgang  Pumpe                       HIGH = Pumpe an
//
// Formelsammlung „Analog – Digital – Wandlung“:
//   analogReadResolution(12) → n = 12 Bit → 2^n = 4096 Stufen: 0 … 4095
//   U_LSB = U_VCC / 2^n = 3,3 V / 4096 ≈ 0,8 mV
//   Rohwandelwert x = U_e / U_VCC · (2^n − 1)       → zurück: U_e = x · U_VCC / (2^n − 1)
//   Prozent: map(x, 0, 4095, 0, 100)
//
// Die Konsole (Serial) zeigt die Ausgaben; die ADC-Lupe zeigt die letzte Wandlung.

const int P_A0    = A0;          // PA0, Füllstandssensor
const int P_PUMPE = D12;         // PA6, Pumpe
const float U_VCC = 3.3;

int sensorValue = 0;             // Rohwandelwert x
unsigned long letzteAusgabe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);      // n = 12 Bit
  pinMode(P_PUMPE, OUTPUT);
  digitalWrite(P_PUMPE, LOW);
}

void loop() {
  sensorValue = analogRead(P_A0);
  float ue = sensorValue * U_VCC / 4095;          // U_e in Volt
  long prozent = map(sensorValue, 0, 4095, 0, 100);

  if (prozent < 40) digitalWrite(P_PUMPE, HIGH);  // untere Schwelle: an
  if (prozent > 60) digitalWrite(P_PUMPE, LOW);   // obere Schwelle: aus
  // zwischen 40 % und 60 % bleibt die Pumpe, wie sie ist (Hysterese)

  if (millis() - letzteAusgabe >= 500) {
    letzteAusgabe = millis();
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U_e = ");
    Serial.print(ue, 2);
    Serial.print(" V   Füllstand ");
    Serial.print(prozent);
    Serial.print(" %");
    Serial.print("   Pumpe ");
    Serial.print(digitalRead(P_PUMPE) ? "an" : "aus");
    Serial.println();
  }
  delay(20);   // Abtastzeit: alle 20 ms messen (im Simulator wichtig, siehe Hinweis oben)
}
