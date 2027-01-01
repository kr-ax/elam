#include <Arduino.h>
#include <Keypad.h>   // platformio.ini: lib_deps = chris--a/Keypad@^3.1.1

// =====================================================================================
// Code lock with matrix keypad (scenario “Code lock with matrix keypad (GPIO)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// Membrane keypad: Parallax 4x4 Matrix Membrane Keypad #27899 (datasheet p. 2 “How it Works”).
// 16 keys in 4 rows and 4 columns: when pressed, each key connects one row to one column.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PC7  (D9)   input with pull-up  row R1  (1 2 3 A)
//   PA9  (D8)   input with pull-up  row R2  (4 5 6 B)
//   PA15 (D7)   input with pull-up  row R3  (7 8 9 C)
//   PB5  (D6)   input with pull-up  row R4  (* 0 # D)
//   PB4  (D5)   column C1 (1 4 7 *)  ┐ briefly output LOW for scanning,
//   PB10 (D4)   column C2 (2 5 8 0)  │ otherwise input
//   PB3  (D3)   column C3 (3 6 9 #)  │
//   PA10 (D2)   column C4 (A B C D)  ┘
//   PB0  (D10)  output   green LED    (HIGH = on)
//   PA7  (D11)  output   red LED      (HIGH = on)
//   PA6  (D12)  output   door opener  (HIGH = door unlocked)
//
// Scanning: set a column LOW, read the rows. If a row reads 0, the key at the crossing is pressed.
//
// SAMPLE SOLUTION Code lock – corresponds to stage 3 (STUFE 3) in main_codeschloss.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
//
//  STAGE 1: Key “1” only: set column C1 LOW, read row R1. Pressed → green LED on, otherwise off.
//  STAGE 2: Read all keys with the Keypad.h library (getKey) and print them on the console.
//  STAGE 3: Code lock: code “1234”, confirm with #, * deletes the input.
//                    Correct → green LED + door opener for 3 s. Wrong → red LED for 1 s.
//  STAGE 4: ★ Like stage 2, but without a library: your own scan with two loops (columns, rows).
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
// own scan: returns the pressed key or 0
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
  // Switch the outputs off explicitly: with the STM32 core 3.x, Keypad.h replaces pinMode() with an emulation
  // that sets the pin HIGH before every pinMode(…, OUTPUT) – otherwise red and door are on after the start.
  digitalWrite(P_GRUEN, LOW);
  digitalWrite(P_ROT, LOW);
  digitalWrite(P_TUER, LOW);
#if STUFE == 1 || STUFE == 4
  for (int z = 0; z < ZEILEN; z++) pinMode(zeilenPins[z], INPUT_PULLUP);
  for (int s = 0; s < SPALTEN; s++) pinMode(spaltenPins[s], INPUT);
#endif
#if STUFE == 1
  pinMode(D5, OUTPUT);          // column C1 permanently LOW
  digitalWrite(D5, LOW);
#endif
}

void loop() {
#if STUFE == 1
  if (digitalRead(D9) == LOW) digitalWrite(P_GRUEN, HIGH);   // row R1 reads 0 → key 1 pressed
  else digitalWrite(P_GRUEN, LOW);
#elif STUFE == 2
  char t = tastatur.getKey();
  if (t) {
    Serial.print("Key: ");
    Serial.println(t);
  }
#elif STUFE == 3
  char t = tastatur.getKey();
  if (t == '*') {
    anzahl = 0;
    Serial.println("deleted");
  } else if (t == '#') {
    eingabe[anzahl] = 0;
    if (strcmp(eingabe, CODE) == 0) {
      Serial.println("Code correct - door open");
      digitalWrite(P_GRUEN, HIGH);
      digitalWrite(P_TUER, HIGH);
      delay(3000);
      digitalWrite(P_GRUEN, LOW);
      digitalWrite(P_TUER, LOW);
    } else {
      Serial.println("Wrong code");
      digitalWrite(P_ROT, HIGH);
      delay(1000);
      digitalWrite(P_ROT, LOW);
    }
    anzahl = 0;
  } else if (t) {
    if (anzahl < 6) eingabe[anzahl++] = t;
    Serial.print('*');            // do not show the digits
  }
#elif STUFE == 4
  char t = abfrage();
  if (t && t != vorher) {          // print only when pressed, not all the time
    Serial.print("Key: ");
    Serial.println(t);
  }
  vorher = t;
#endif
  delay(10);   // sampling time: makes the simulator faster (and debounces a little)
}
