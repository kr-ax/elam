#include <Arduino.h>

// =====================================================================================
// Testprogramm Schrittmotor (Szenario „Schrittmotor mit H-Brücke (GPIO)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Treiber wie L298N-Modul (ENA/ENB fest an), Schrittmotor mit Spule A und B:
//   PB3 (D3)  IN1 ┐ H-Brücke A          PB5 (D6)  IN3 ┐ H-Brücke B
//   PB4 (D5)  IN2 ┘ (Spule A)           PB0 (D10) IN4 ┘ (Spule B)
//
// Ablauf (Ausgabe auf der Konsole):
//   A+ halten (0,5 s) → 8 Vollschritte vorwärts (je 250 ms, 2 Umdrehungen)
//   → 4 Vollschritte rückwärts (je 250 ms) → 8 Halbschritte vorwärts (je 250 ms, 1 Umdrehung)
//   → Spulen aus (0,5 s) → 40 Vollschritte zu schnell (je 2 ms, Schrittverlust) → Spulen aus (1 s) → von vorn
// Erwartung im Simulator: Rotor 0° → 720° → 360° → 720°, dann „Schritte verloren“.

const int IN1 = D3;   // PB3
const int IN2 = D5;   // PB4
const int IN3 = D6;   // PB5
const int IN4 = D10;  // PB0

const byte VOLL[4][4] = { {1,0,0,0}, {0,0,1,0}, {0,1,0,0}, {0,0,0,1} };            // A+ B+ A− B−
const byte HALB[8][4] = { {1,0,0,0}, {1,0,1,0}, {0,0,1,0}, {0,1,1,0},
                          {0,1,0,0}, {0,1,0,1}, {0,0,0,1}, {1,0,0,1} };

void muster(const byte m[4]) {
  digitalWrite(IN1, m[0]);
  digitalWrite(IN2, m[1]);
  digitalWrite(IN3, m[2]);
  digitalWrite(IN4, m[3]);
}

void aus() { const byte m[4] = {0,0,0,0}; muster(m); }

void setup() {
  Serial.begin(9600);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
}

void loop() {
  Serial.println("A+ halten");
  muster(VOLL[0]); delay(500);
  Serial.println("8 Vollschritte vorwaerts");
  for (int i = 1; i <= 8; i++) { muster(VOLL[i % 4]); delay(250); }
  Serial.println("4 Vollschritte rueckwaerts");
  for (int i = 3; i >= 0; i--) { muster(VOLL[i]); delay(250); }
  Serial.println("8 Halbschritte vorwaerts");
  for (int i = 1; i <= 8; i++) { muster(HALB[i % 8]); delay(250); }
  Serial.println("Spulen aus");
  aus(); delay(500);
  Serial.println("40 Schritte zu schnell (2 ms)");
  for (int i = 1; i <= 40; i++) { muster(VOLL[i % 4]); delay(2); }
  aus(); delay(1000);
}
