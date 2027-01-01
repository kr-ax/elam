#include <Arduino.h>

// =====================================================================================
// Wassertank mit Füllstandssensor (Szenario „Wassertank mit Füllstandssensor (ADC)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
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
// Stelle STUFE auf 1 … 4, baue und lade die firmware.elf in den Simulator.
// Die Konsole (Serial) zeigt die Ausgaben; die ADC-Lupe zeigt die letzte Wandlung.
//
//  STUFE 1: Rohwandelwert x lesen und alle 500 ms auf der Konsole ausgeben.
//  STUFE 2: zusätzlich U_e in Volt und den Füllstand in Prozent (map) ausgeben.
//  STUFE 3: Zweipunktregelung OHNE Hysterese: Pumpe an unter 50 %, aus ab 50 %.
//           → Beobachte die Pumpe (Timing-Diagramm PA6): Sie schaltet am Sollwert sehr oft hin und her.
//  STUFE 4: ★ Zweipunktregelung MIT Hysterese: Pumpe an unter 40 %, aus über 60 %.
//           → Die Pumpe schaltet selten; der Füllstand pendelt zwischen 40 % und 60 %.
#define STUFE 4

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

#if STUFE == 3
  if (prozent < 50) digitalWrite(P_PUMPE, HIGH);  // zu wenig → Pumpe an
  else digitalWrite(P_PUMPE, LOW);                // genug → Pumpe aus
#elif STUFE >= 4
  if (prozent < 40) digitalWrite(P_PUMPE, HIGH);  // untere Schwelle: an
  if (prozent > 60) digitalWrite(P_PUMPE, LOW);   // obere Schwelle: aus
  // zwischen 40 % und 60 % bleibt die Pumpe, wie sie ist (Hysterese)
#endif

  if (millis() - letzteAusgabe >= 500) {
    letzteAusgabe = millis();
    Serial.print("x = ");
    Serial.print(sensorValue);
#if STUFE >= 2
    Serial.print("   U_e = ");
    Serial.print(ue, 2);
    Serial.print(" V   Füllstand ");
    Serial.print(prozent);
    Serial.print(" %");
#endif
#if STUFE >= 3
    Serial.print("   Pumpe ");
    Serial.print(digitalRead(P_PUMPE) ? "an" : "aus");
#endif
    Serial.println();
  }
  delay(20);   // Abtastzeit: alle 20 ms messen (im Simulator wichtig, siehe Hinweis oben)
}
