#include <Arduino.h>

// =====================================================================================
// Dämmerungsschalter (Szenario „Dämmerungsschalter (ADC)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// MUSTERLÖSUNG Dämmerungsschalter – entspricht STUFE 2 aus main_daemmerung.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
// Aufgabe: Lampe an, wenn x < 1241 (U_e < 1,0 V), sonst aus. In der Dämmerung flackert sie, weil der Wert rauscht (Hysterese: Stufe 3 ★).
//
// Hinweis zum Simulator (Machinula): Er rechnet jeden Befehl nach und schafft etwa 1/5 der echten Geschwindigkeit;
// Wartezeiten (delay) überspringt er. analogRead dauert mit STM32duino ca. 0,3 ms (der ADC wird bei jedem Aufruf neu
// eingerichtet). Ohne Pause in loop() läuft die Simulation deshalb langsamer als Echtzeit. Darum wird hier nur alle
// 20 ms gemessen (Abtastzeit, delay(20) am Ende von loop()) – für Füllstand und Helligkeit völlig ausreichend.
//
// Ein Lichtsensor (LDR im Spannungsteiler) gibt eine Spannung aus: 0 V = dunkel, 3,3 V = hell
// (vereinfacht gleichmäßig). Die Spannung rauscht leicht (± 1 %, das sind bei 12 Bit etwa ± 41 Stufen).
// Die Straßenlampe soll in der Dämmerung angehen.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA0  (A0)   Eingang  Lichtsensor (analog)   0 V … 3,3 V
//   PA6  (D12)  Ausgang  Straßenlampe           HIGH = an
//
// Formelsammlung „Analog – Digital – Wandlung“:
//   analogReadResolution(12) → 0 … 4095,  x = U_e / U_VCC · (2^n − 1)
//   Beispiel: Schwelle 1,0 V → x = 1,0 V / 3,3 V · 4095 ≈ 1241
//
// Im Simulator: Helligkeit mit dem Schieber verstellen oder „Tageslauf automatisch“ einschalten
// (ein Tag = 60 s). Das Timing-Diagramm (PA6) zeigt, wie oft die Lampe schaltet.

const int P_A0    = A0;          // PA0, Lichtsensor
const int P_LAMPE = D12;         // PA6, Straßenlampe

int sensorValue = 0;
unsigned long letzteAusgabe = 0;

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  pinMode(P_LAMPE, OUTPUT);
}

void loop() {
  sensorValue = analogRead(P_A0);

  if (sensorValue < 1241) digitalWrite(P_LAMPE, HIGH);   // dunkel → an
  else digitalWrite(P_LAMPE, LOW);                       // hell → aus

  if (millis() - letzteAusgabe >= 500) {
    letzteAusgabe = millis();
    Serial.print("x = ");
    Serial.print(sensorValue);
    Serial.print("   U_e = ");
    Serial.print(sensorValue * 3.3 / 4095, 2);
    Serial.print(" V");
    Serial.print("   Lampe ");
    Serial.print(digitalRead(P_LAMPE) ? "an" : "aus");
    Serial.println();
  }
  delay(20);   // Abtastzeit: alle 20 ms messen (im Simulator wichtig, siehe Hinweis oben)
}
