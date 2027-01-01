// Beispiel Matrixanzeige (Version 0.24): Das Poti am MCP3008 liefert einen Wert, die LED-Matrix zeigt ihn an.
// DIP-Schalter 1 und 2 wählen die Ansicht: Balken, Punkt, Zahl (0 bis 99) oder Verlauf.
// DIP-Schalter 3 und 4 wählen eine von vier Helligkeiten.
#include <Arduino.h>
#include <SPI.h>

const uint32_t CS_AD = D10;         // CS des MCP3008
const uint32_t CS_MX = D9;          // CS (LOAD) der Matrix, über den 74HCT125
const uint32_t PL = D6;             // 74HC165: Laden (LOW)
const uint32_t CP = D5;             // 74HC165: Schiebetakt
const uint32_t Q7 = D4;             // 74HC165: Daten

const SPISettings TAKT(1000000, MSBFIRST, SPI_MODE0);
const uint8_t HELLIGKEIT[4] = {0, 3, 7, 15};

// Ziffern 0 bis 9: je 5 Zeilen zu 3 Bit
const uint8_t ZIFFER[10][5] = {
  {0b111, 0b101, 0b101, 0b101, 0b111},
  {0b010, 0b110, 0b010, 0b010, 0b111},
  {0b111, 0b001, 0b111, 0b100, 0b111},
  {0b111, 0b001, 0b111, 0b001, 0b111},
  {0b101, 0b101, 0b111, 0b001, 0b001},
  {0b111, 0b100, 0b111, 0b001, 0b111},
  {0b111, 0b100, 0b111, 0b101, 0b111},
  {0b111, 0b001, 0b010, 0b010, 0b010},
  {0b111, 0b101, 0b111, 0b101, 0b111},
  {0b111, 0b101, 0b111, 0b001, 0b111}
};

uint8_t bild[8];                    // Zeilen von oben nach unten, Bit 7 = links
uint8_t gesendet[8];                // Zeilen, die schon auf der Matrix stehen
uint8_t verlauf[8];                 // die letzten 8 Werte (0 bis 7), der neueste rechts
uint32_t letzterWert = 0;

// ein Register des MAX7219 schreiben
void matrix(uint8_t reg, uint8_t wert) {
  SPI.beginTransaction(TAKT);
  digitalWrite(CS_MX, LOW);
  SPI.transfer(reg);
  SPI.transfer(wert);
  digitalWrite(CS_MX, HIGH);        // übernehmen
  SPI.endTransaction();
}

// Kanal 0 bis 7 des MCP3008 messen, Ergebnis 0 bis 1023
int messen(uint8_t kanal) {
  SPI.beginTransaction(TAKT);
  digitalWrite(CS_AD, LOW);
  SPI.transfer(0x01);               // Startbit
  uint8_t hoch = SPI.transfer(0x80 | (kanal << 4));
  uint8_t tief = SPI.transfer(0x00);
  digitalWrite(CS_AD, HIGH);
  SPI.endTransaction();
  return ((hoch & 0x03) << 8) | tief;
}

// DIP-Schalter 1 bis 4 lesen: Schalter 1 = Bit 3 ... Schalter 4 = Bit 0, ON = 1
uint8_t schalter() {
  digitalWrite(CP, HIGH);           // vor dem Laden HIGH, sonst fehlt D7
  digitalWrite(PL, LOW);
  digitalWrite(PL, HIGH);
  return ~shiftIn(Q7, CP, MSBFIRST) & 0x0F;   // ON verbindet mit GND, also umkehren
}

void balken(int wert) {
  int n = (wert * 9L) / 1024;       // 0 bis 8 Spalten
  for (int z = 2; z < 6; z++) bild[z] = 0xFF00 >> n;
}

void punkt(int wert) {
  int x = (wert * 7L) / 1024;       // linke Spalte 0 bis 6
  bild[3] = bild[4] = 0b11000000 >> x;
}

void zahl(int wert) {
  int n = (wert * 100L) / 1024;     // 0 bis 99
  for (int z = 0; z < 5; z++) bild[z + 1] = (ZIFFER[n / 10][z] << 5) | ZIFFER[n % 10][z];
}

void verlaufZeigen() {
  for (int s = 0; s < 8; s++) bitSet(bild[7 - verlauf[s]], 7 - s);
}

// nur die geänderten Zeilen senden
void bildSenden() {
  for (int z = 0; z < 8; z++) {
    if (bild[z] != gesendet[z]) {
      matrix(0x01 + z, bild[z]);
      gesendet[z] = bild[z];
    }
  }
}

void setup() {
  pinMode(CS_AD, OUTPUT);
  pinMode(CS_MX, OUTPUT);
  pinMode(PL, OUTPUT);
  pinMode(CP, OUTPUT);
  pinMode(Q7, INPUT);
  digitalWrite(CS_AD, HIGH);
  digitalWrite(CS_MX, HIGH);
  digitalWrite(PL, HIGH);
  SPI.begin();                      // SCK = D13, MISO = D12, MOSI = D11
  matrix(0x0F, 0);                  // Test aus
  matrix(0x09, 0);                  // keine Dekodierung
  matrix(0x0B, 7);                  // alle 8 Zeilen
  for (int z = 0; z < 8; z++) matrix(0x01 + z, 0);
  matrix(0x0C, 1);                  // einschalten
}

void loop() {
  int wert = messen(0);
  uint8_t dip = schalter();

  if (millis() - letzterWert >= 250) {        // Verlauf alle 250 ms weiterschieben
    letzterWert = millis();
    for (int s = 0; s < 7; s++) verlauf[s] = verlauf[s + 1];
    verlauf[7] = wert / 128;
  }

  for (int z = 0; z < 8; z++) bild[z] = 0;
  switch (dip >> 2) {
    case 0: balken(wert); break;
    case 1: punkt(wert); break;
    case 2: zahl(wert); break;
    case 3: verlaufZeigen(); break;
  }
  matrix(0x0A, HELLIGKEIT[dip & 0x03]);
  bildSenden();
  delay(50);
}
