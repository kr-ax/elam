#include <Arduino.h>
#include <Keypad.h>   // platformio.ini: lib_deps = chris--a/Keypad@^3.1.1

// =====================================================================================
// Testprogramm Matrixtastatur (Szenario „Codeschloss mit Matrixtastatur“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// Tastatur: Parallax 4x4 Matrix Membrane Keypad #27899
//   Zeilen R1–R4: D9 (PC7), D8 (PA9), D7 (PA15), D6 (PB5)   – Keypad.h: Eingang mit Pull-up
//   Spalten C1–C4: D5 (PB4), D4 (PB10), D3 (PB3), D2 (PA10) – Keypad.h: nacheinander LOW
//   LED grün D10 (PB0), LED rot D11 (PA7), Türöffner D12 (PA6)
// Ablauf: Jede Taste erscheint in der Konsole. „#“ → Türöffner + grün 3 s, „*“ → rot 1 s.
// Zweck: Prüfen, wie Keypad.h die Pins umschaltet (pinMode/digitalWrite je Spalte).

const byte ZEILEN = 4, SPALTEN = 4;
char tasten[ZEILEN][SPALTEN] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte zeilenPins[ZEILEN] = {D9, D8, D7, D6};
byte spaltenPins[SPALTEN] = {D5, D4, D3, D2};
Keypad tastatur = Keypad(makeKeymap(tasten), zeilenPins, spaltenPins, ZEILEN, SPALTEN);

const int P_GRUEN = D10, P_ROT = D11, P_TUER = D12;

void setup() {
  Serial.begin(9600);
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  Serial.println("Test Tastatur bereit");
}

void loop() {
  char t = tastatur.getKey();
  if (t) {
    Serial.print(millis());
    Serial.print(" ms: Taste ");
    Serial.println(t);
    if (t == '#') {
      digitalWrite(P_GRUEN, HIGH);
      digitalWrite(P_TUER, HIGH);
      delay(3000);
      digitalWrite(P_GRUEN, LOW);
      digitalWrite(P_TUER, LOW);
    } else if (t == '*') {
      digitalWrite(P_ROT, HIGH);
      delay(1000);
      digitalWrite(P_ROT, LOW);
    }
  }
  delay(10);   // Abtastzeit (Simulator schneller)
}
