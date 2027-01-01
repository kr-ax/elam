#include <Arduino.h>

// =====================================================================================
// Access with RFID card (scenario “Access with RFID card (UART)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// RFID reader ID Innovations ID-12LA (datasheet section “Data Formats”):
// When you hold a card in front of it, it sends 16 bytes over UART (9600 baud, 8N1):
//
//   STX (02h) · 10 characters card number · 2 characters checksum · CR (0Dh) · LF (0Ah) · ETX (03h)
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PB7  (D0)   input    RX of USART1  ← TX of the reader
//   PB0  (D10)  output   green LED    (HIGH = on)
//   PA7  (D11)  output   red LED      (HIGH = on)
//   PA6  (D12)  output   door opener  (HIGH = door unlocked)
//
// Cards in the simulator: Foreman Huber 0A003F9C21, Trainee Kaya 0A003F7B5E, unknown card 1F00A3C407
//
// SAMPLE SOLUTION RFID access – corresponds to stage 3 (STUFE 3) in main_rfid.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
//
//  STAGE 1: Read every received byte with Serial1.read() and print it on the console as a hex number.
//  STAGE 2: Read a line with Serial1.readStringUntil('\n') (ends with LF) and print it.
//                    Hint: the line still contains STX at the start and CR at the end → substring(1, 11) = card number.
//  STAGE 3: Compare the card number with that of Foreman Huber: equal → green LED + door opener for 3 s,
//                    otherwise red LED for 1 s.
//  STAGE 4: ★ Several permitted cards in an array (Foreman Huber and Trainee Kaya).
#define STUFE 3

// ---------------- Setup (complete) ----------------
// New STM32duino core (3.x, framework 4.30100.0): Uart; older cores (up to 2.12): HardwareSerial Serial1(PB7, PB6);
Uart Serial1(PB7, PB6);   // RX = PB7, TX = PB6 (TX is not needed)
const int P_GRUEN = D10;            // PB0
const int P_ROT   = D11;            // PA7
const int P_TUER  = D12;            // PA6

void setup() {
  Serial.begin(9600);               // console
  Serial1.begin(9600);              // RFID reader: 9600 baud, 8N1
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  Serial1.setTimeout(100);          // readStringUntil waits at most 100 ms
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
    String nummer = zeile.substring(1, 11);   // characters 1 … 10 (without STX)
    Serial.print("Card: ");
    Serial.println(nummer);
  }
#elif STUFE == 3
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\n');
    String nummer = zeile.substring(1, 11);
    Serial.print("Card: ");
    Serial.println(nummer);
    if (nummer == "0A003F9C21") {
      Serial.println("Access granted");
      oeffnen();
    } else {
      Serial.println("Access denied");
      abweisen();
    }
    while (Serial1.available() > 0) Serial1.read();   // discard the rest (ETX)
  }
#elif STUFE == 4
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\n');
    String nummer = zeile.substring(1, 11);
    bool ok = false;
    for (int i = 0; i < ANZAHL; i++) if (nummer == ERLAUBT[i]) ok = true;
    Serial.print("Card: ");
    Serial.print(nummer);
    Serial.println(ok ? " - granted" : " - denied");
    if (ok) oeffnen(); else abweisen();
    while (Serial1.available() > 0) Serial1.read();
  }
#endif
  delay(10);   // sampling time: makes the simulator faster
}
