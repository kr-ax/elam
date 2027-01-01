#include <Arduino.h>
#include <Keypad.h>   // platformio.ini: lib_deps = chris--a/Keypad@^3.1.1

// =====================================================================================
// Codeschloss mit Matrixtastatur (Szenario „Codeschloss mit Matrixtastatur (GPIO)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Folientastatur: Parallax 4x4 Matrix Membrane Keypad #27899 (Datenblatt S. 2 „How it Works“).
// 16 Tasten in 4 Zeilen und 4 Spalten: Jede Taste verbindet beim Drücken eine Zeile mit einer Spalte.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PC7  (D9)   Eingang mit Pull-up  Zeile R1  (1 2 3 A)
//   PA9  (D8)   Eingang mit Pull-up  Zeile R2  (4 5 6 B)
//   PA15 (D7)   Eingang mit Pull-up  Zeile R3  (7 8 9 C)
//   PB5  (D6)   Eingang mit Pull-up  Zeile R4  (* 0 # D)
//   PB4  (D5)   Spalte C1 (1 4 7 *)  ┐ zum Abfragen kurz Ausgang LOW,
//   PB10 (D4)   Spalte C2 (2 5 8 0)  │ sonst Eingang
//   PB3  (D3)   Spalte C3 (3 6 9 #)  │
//   PA10 (D2)   Spalte C4 (A B C D)  ┘
//   PB0  (D10)  Ausgang  LED grün    (HIGH = an)
//   PA7  (D11)  Ausgang  LED rot     (HIGH = an)
//   PA6  (D12)  Ausgang  Türöffner   (HIGH = Tür entriegelt)
//
// Abfragen: Spalte auf LOW legen, Zeilen lesen. Liest eine Zeile 0, ist die Taste an der Kreuzung gedrückt.
//
// MUSTERLÖSUNG Codeschloss – entspricht STUFE 3 aus main_codeschloss.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
//
//  STUFE 1: Nur Taste „1“: Spalte C1 auf LOW legen, Zeile R1 lesen. Gedrückt → grüne LED an, sonst aus.
//  STUFE 2: Alle Tasten mit der Bibliothek Keypad.h lesen (getKey) und auf der Konsole ausgeben.
//  STUFE 3: Codeschloss: Code „1234“, mit # bestätigen, * löscht die Eingabe.
//           Richtig → grüne LED + Türöffner 3 s. Falsch → rote LED 1 s.
//  STUFE 4: ★ Wie Stufe 2, aber ohne Bibliothek: eigene Abfrage mit zwei Schleifen (Spalten, Zeilen).
#define STUFE 3

const int P_GRUEN = D10;   // PB0
const int P_ROT   = D11;   // PA7
const int P_TUER  = D12;   // PA6

const byte ZEILEN = 4, SPALTEN = 4;
byte zeilenPins[ZEILEN]   = {D9, D8, D7, D6};   // PC7, PA9, PA15, PB5
byte spaltenPins[SPALTEN] = {D5, D4, D3, D2};   // PB4, PB10, PB3, PA10
char tasten[ZEILEN][SPALTEN] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
Keypad tastatur = Keypad(makeKeymap(tasten), zeilenPins, spaltenPins, ZEILEN, SPALTEN);

#if STUFE == 3
const char CODE[] = "1234";
char eingabe[8];
int anzahl = 0;
#endif

#if STUFE == 4
// eigene Abfrage: liefert die gedrückte Taste oder 0
char abfrage() {
  char gefunden = 0;
  for (int s = 0; s < SPALTEN; s++) {
    pinMode(spaltenPins[s], OUTPUT);
    digitalWrite(spaltenPins[s], LOW);
    for (int z = 0; z < ZEILEN; z++) {
      if (digitalRead(zeilenPins[z]) == LOW) gefunden = tasten[z][s];
    }
    pinMode(spaltenPins[s], INPUT);
  }
  return gefunden;
}
char vorher = 0;
#endif

void setup() {
  Serial.begin(9600);
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  // Ausgänge ausdrücklich ausschalten: Keypad.h ersetzt mit dem STM32-Core 3.x pinMode() durch eine Nachbildung,
  // die vor jedem pinMode(…, OUTPUT) den Pin auf HIGH setzt – sonst leuchten Rot und Tür nach dem Start.
  digitalWrite(P_GRUEN, LOW);
  digitalWrite(P_ROT, LOW);
  digitalWrite(P_TUER, LOW);
#if STUFE == 1 || STUFE == 4
  for (int z = 0; z < ZEILEN; z++) pinMode(zeilenPins[z], INPUT_PULLUP);
  for (int s = 0; s < SPALTEN; s++) pinMode(spaltenPins[s], INPUT);
#endif
#if STUFE == 1
  pinMode(D5, OUTPUT);          // Spalte C1 dauerhaft LOW
  digitalWrite(D5, LOW);
#endif
}

void loop() {
#if STUFE == 1
  if (digitalRead(D9) == LOW) digitalWrite(P_GRUEN, HIGH);   // Zeile R1 liest 0 → Taste 1 gedrückt
  else digitalWrite(P_GRUEN, LOW);
#elif STUFE == 2
  char t = tastatur.getKey();
  if (t) {
    Serial.print("Taste: ");
    Serial.println(t);
  }
#elif STUFE == 3
  char t = tastatur.getKey();
  if (t == '*') {
    anzahl = 0;
    Serial.println("geloescht");
  } else if (t == '#') {
    eingabe[anzahl] = 0;
    if (strcmp(eingabe, CODE) == 0) {
      Serial.println("Code richtig - Tuer auf");
      digitalWrite(P_GRUEN, HIGH);
      digitalWrite(P_TUER, HIGH);
      delay(3000);
      digitalWrite(P_GRUEN, LOW);
      digitalWrite(P_TUER, LOW);
    } else {
      Serial.println("Code falsch");
      digitalWrite(P_ROT, HIGH);
      delay(1000);
      digitalWrite(P_ROT, LOW);
    }
    anzahl = 0;
  } else if (t) {
    if (anzahl < 6) eingabe[anzahl++] = t;
    Serial.print('*');            // Ziffern nicht anzeigen
  }
#elif STUFE == 4
  char t = abfrage();
  if (t && t != vorher) {          // nur beim Drücken ausgeben, nicht dauernd
    Serial.print("Taste: ");
    Serial.println(t);
  }
  vorher = t;
#endif
  delay(10);   // Abtastzeit: macht den Simulator schneller (und entprellt etwas)
}
