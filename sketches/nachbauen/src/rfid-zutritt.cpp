// Kopie von loesungen/loesung_rfid_zutritt.cpp – Musterlösung RFID – Uart statt HardwareSerial (0.16.0, STM32duino-Kern 3.x).
#include <Arduino.h>

// =====================================================================================
// Zutritt mit RFID-Karte (Szenario „Zutritt mit RFID-Karte (UART)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// RFID-Leser ID Innovations ID-12LA (Datenblatt Abschnitt „Data Formats“):
// Hält man eine Karte davor, sendet er über UART (9600 Baud, 8N1) 16 Bytes:
//
//   STX (02h) · 10 Zeichen Kartennummer · 2 Zeichen Prüfsumme · CR (0Dh) · LF (0Ah) · ETX (03h)
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PB7  (D0)   Eingang  RX von USART1  ← TX des Lesers
//   PB0  (D10)  Ausgang  LED grün   (HIGH = an)
//   PA7  (D11)  Ausgang  LED rot    (HIGH = an)
//   PA6  (D12)  Ausgang  Türöffner  (HIGH = Tür entriegelt)
//
// Karten im Simulator: Meister Huber 0A003F9C21, Azubi Kaya 0A003F7B5E, fremde Karte 1F00A3C407
//
// MUSTERLÖSUNG RFID-Zutritt – entspricht STUFE 3 aus main_rfid.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
//
//  STUFE 1: Jedes empfangene Byte mit Serial1.read() lesen und auf der Konsole als Hex-Zahl ausgeben.
//  STUFE 2: Eine Zeile mit Serial1.readStringUntil('\n') lesen (endet mit LF) und ausgeben.
//           Tipp: Die Zeile enthält noch STX am Anfang und CR am Ende → substring(1, 11) = Kartennummer.
//  STUFE 3: Kartennummer mit der von Meister Huber vergleichen: gleich → grüne LED + Türöffner 3 s,
//           sonst rote LED 1 s.
//  STUFE 4: ★ Mehrere erlaubte Karten in einem Feld (Meister Huber und Azubi Kaya).
#define STUFE 3

// ---------------- Einrichtung (fertig) ----------------
// Neuer STM32duino-Kern (3.x, Framework 4.30100.0): Uart; ältere Kerne (bis 2.12): HardwareSerial Serial1(PB7, PB6);
Uart Serial1(PB7, PB6);   // RX = PB7, TX = PB6 (TX wird nicht gebraucht)
const int P_GRUEN = D10;            // PB0
const int P_ROT   = D11;            // PA7
const int P_TUER  = D12;            // PA6

void setup() {
  Serial.begin(9600);               // Konsole
  Serial1.begin(9600);              // RFID-Leser: 9600 Baud, 8N1
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  Serial1.setTimeout(100);          // readStringUntil wartet höchstens 100 ms
}

void oeffnen() {
  digitalWrite(P_GRUEN, HIGH);
  digitalWrite(P_TUER, HIGH);
  delay(3000);
  digitalWrite(P_GRUEN, LOW);
  digitalWrite(P_TUER, LOW);
}

void abweisen() {
  digitalWrite(P_ROT, HIGH);
  delay(1000);
  digitalWrite(P_ROT, LOW);
}
// -------------------------------------------------------

#if STUFE == 4
const char *ERLAUBT[] = {"0A003F9C21", "0A003F7B5E"};
const int ANZAHL = 2;
#endif

void loop() {
#if STUFE == 1
  while (Serial1.available() > 0) {
    int b = Serial1.read();
    Serial.print("0x");
    if (b < 16) Serial.print('0');
    Serial.println(b, HEX);
  }
#elif STUFE == 2
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\n');
    String nummer = zeile.substring(1, 11);   // Zeichen 1 … 10 (ohne STX)
    Serial.print("Karte: ");
    Serial.println(nummer);
  }
#elif STUFE == 3
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\n');
    String nummer = zeile.substring(1, 11);
    Serial.print("Karte: ");
    Serial.println(nummer);
    if (nummer == "0A003F9C21") {
      Serial.println("Zutritt erlaubt");
      oeffnen();
    } else {
      Serial.println("Zutritt verweigert");
      abweisen();
    }
    while (Serial1.available() > 0) Serial1.read();   // Rest (ETX) verwerfen
  }
#elif STUFE == 4
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\n');
    String nummer = zeile.substring(1, 11);
    bool ok = false;
    for (int i = 0; i < ANZAHL; i++) if (nummer == ERLAUBT[i]) ok = true;
    Serial.print("Karte: ");
    Serial.print(nummer);
    Serial.println(ok ? " - erlaubt" : " - verweigert");
    if (ok) oeffnen(); else abweisen();
    while (Serial1.available() > 0) Serial1.read();
  }
#endif
  delay(10);   // Abtastzeit: macht den Simulator schneller
}
