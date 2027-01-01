#include <Arduino.h>

// =====================================================================================
// Blinkly – Arbeitsvorlage für Machinula
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Name:    ____________________     Klasse: ________     Datum: __________
//
// Aufgabe: Die grüne LED LD4 auf dem NUCLEO blinkt: 0,5 s an, 0,5 s aus (1 Hz).
//          Die Konsole zeigt bei jedem Wechsel „LED an“ bzw. „LED aus“.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA5  (D13)  Ausgang  LED LD4      HIGH = an
//
// So testest du im Simulator Machinula:
//   1. Bauen: oben rechts auf das Häkchen ✓ klicken (PlatformIO: Build).
//   2. Machinula öffnen (Befehlspalette: „Machinula: Simulator öffnen“) – die firmware.elf wird automatisch gefunden.
//   3. Lernsituation „Blinkly“ wählen und ▶ Start drücken.

// ---------- Pins ----------
const uint32_t PIN_LED = PA5;      // D13, LED LD4

// ---------- Einstellungen ----------
const uint32_t HALBE_PERIODE_MS = 500;   // 0,5 s an, 0,5 s aus

void setup() {
  Serial.begin(9600);              // Konsole (im Simulator: Bereich „Konsole (Serial)“)
  pinMode(PIN_LED, OUTPUT);
  Serial.println("Blinkly startet");
}

void loop() {
  digitalWrite(PIN_LED, HIGH);     // LED an
  Serial.println("LED an");
  delay(HALBE_PERIODE_MS);

  digitalWrite(PIN_LED, LOW);      // LED aus
  Serial.println("LED aus");
  delay(HALBE_PERIODE_MS);
}
