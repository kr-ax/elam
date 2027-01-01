#include <Arduino.h>

// =====================================================================================
// Schrittmotor mit H-Brücke (Szenario „Schrittmotor mit H-Brücke (GPIO)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Ein einfacher Schrittmotor hat zwei Spulen (A und B) und einen Dauermagneten als Rotor.
// Ein Treiber mit zwei H-Brücken (wie das L298N-Modul) schaltet den Strom durch die Spulen.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PB3  (D3)   Ausgang  IN1  ┐ H-Brücke A → Spule A
//   PB4  (D5)   Ausgang  IN2  ┘
//   PB5  (D6)   Ausgang  IN3  ┐ H-Brücke B → Spule B
//   PB0  (D10)  Ausgang  IN4  ┘
//
// H-Brücke: IN1 = 1, IN2 = 0 → Strom durch Spule A in Plus-Richtung (A+)
//           IN1 = 0, IN2 = 1 → Minus-Richtung (A−);  beide gleich → kein Strom
//
// Vollschritt-Folge (je eine Spule):   Schritt  IN1 IN2 IN3 IN4   Rotor (Nordpol)
//                                        1       1   0   0   0    0°   (A+)
//                                        2       0   0   1   0    90°  (B+)
//                                        3       0   1   0   0    180° (A−)
//                                        4       0   0   0   1    270° (B−)
// Der Motor im Simulator hat 4 Schritte je Umdrehung (echte Motoren meist 200).
//
// Stelle STUFE auf 1 … 5, baue und lade die firmware.elf in den Simulator.
//
//  STUFE 1: Nur Spule A: 1 s Strom in Plus-Richtung, 1 s aus, 1 s Minus-Richtung, 1 s aus.
//           → Beobachte die Transistoren, den Stromweg und wie sich der Rotor ausrichtet.
//  STUFE 2: Vollschritt-Folge vorwärts, ein Schritt alle 500 ms (Funktion schritt).
//  STUFE 3: 6 Schritte vorwärts, 6 Schritte rückwärts; Schrittzähler auf der Konsole.
//  STUFE 4: ★ Halbschritt: 8 Stellungen je Umdrehung (zwischen zwei Vollschritten beide Spulen an).
//  STUFE 5: ★ Zu schnell: Schrittzeit 2 ms. → Was passiert mit dem Rotor? Ab welcher Schrittzeit klappt es?
#define STUFE 1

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

// Vollschritt Nummer n (0 … 3)
void schritt(int n) {
  switch (n) {
    case 0: setzen(1, 0, 0, 0); break;   // A+
    case 1: setzen(0, 0, 1, 0); break;   // B+
    case 2: setzen(0, 1, 0, 0); break;   // A−
    case 3: setzen(0, 0, 0, 1); break;   // B−
  }
}

#if STUFE == 4
// Halbschritt Nummer n (0 … 7)
void halbschritt(int n) {
  switch (n) {
    case 0: setzen(1, 0, 0, 0); break;   // A+        0°
    case 1: setzen(1, 0, 1, 0); break;   // A+ B+    45°
    case 2: setzen(0, 0, 1, 0); break;   // B+       90°
    case 3: setzen(0, 1, 1, 0); break;   // A− B+   135°
    case 4: setzen(0, 1, 0, 0); break;   // A−      180°
    case 5: setzen(0, 1, 0, 1); break;   // A− B−   225°
    case 6: setzen(0, 0, 0, 1); break;   // B−      270°
    case 7: setzen(1, 0, 0, 1); break;   // A+ B−   315°
  }
}
#endif

int nummer = 0;      // aktuelle Stellung in der Folge
long zaehler = 0;    // Schritte insgesamt (vorwärts +1, rückwärts −1)

void setup() {
  Serial.begin(9600);
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
}

void loop() {
#if STUFE == 1
  setzen(1, 0, 0, 0); delay(1000);     // A+
  setzen(0, 0, 0, 0); delay(1000);     // aus
  setzen(0, 1, 0, 0); delay(1000);     // A−
  setzen(0, 0, 0, 0); delay(1000);     // aus
#elif STUFE == 2
  schritt(nummer);
  nummer = (nummer + 1) % 4;
  delay(500);
#elif STUFE == 3
  for (int i = 0; i < 6; i++) {
    nummer = (nummer + 1) % 4; schritt(nummer); zaehler++;
    Serial.print("vor: ");  Serial.println(zaehler);
    delay(300);
  }
  for (int i = 0; i < 6; i++) {
    nummer = (nummer + 3) % 4; schritt(nummer); zaehler--;   // +3 entspricht −1 (modulo 4)
    Serial.print("zurueck: "); Serial.println(zaehler);
    delay(300);
  }
  delay(1000);
#elif STUFE == 4
  halbschritt(nummer);
  nummer = (nummer + 1) % 8;
  delay(250);
#elif STUFE == 5
  schritt(nummer);
  nummer = (nummer + 1) % 4;
  delay(2);                            // ★ zu schnell – größer machen, bis der Rotor folgt
#endif
}
