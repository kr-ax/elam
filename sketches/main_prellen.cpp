#include <Arduino.h>
#include <stm32c0xx_hal.h>

// Besucherzähler am Museumseingang (Szenario "Besucherzähler mit Taster (Prellen)")
//
//  Zähl-Taster   PA7  (Arduino D11)  gegen GND, gedrückt = LOW  -> INPUT_PULLUP
//  Reset-Taster  PA0  (Arduino A0)   gegen GND, gedrückt = LOW  -> INPUT_PULLUP
//  Lampe grün    PA6   "Platz frei"      Lampe rot  PA11  "Haus voll" (ab 9 Besuchern)
//  7-Segment     PB0..PB6 = Segmente a..g (gemeinsame Kathode, HIGH = Segment an)
//
// Hinweis zum Simulator (ELAM): Er rechnet jeden Befehl nach und schafft etwa 1/5 der echten Geschwindigkeit;
// Wartezeiten (delay) überspringt er. Fragt loop() ohne Pause nur Taster ab, läuft die Simulation langsamer als
// Echtzeit. In den Stufen 0–2 ist das gewollt (das Prellen soll sichtbar werden);
// in Stufe 3 zählt der Interrupt, dort hilft ein delay(10) am Ende von loop().
//
// AUFGABE: Stelle STUFE auf 0 und drücke den Taster im Emulator (Prellen an, 5 ms).
//          Ein Druck zählt mehrfach. Warum? Sieh dir im Timing-Diagramm (Fenster 10 ms, "Letzte Flanke")
//          den Pegel an PA7 an. Danach STUFE 1, 2 und 3 ausprobieren.
//
//  STUFE 0: Abfrage ohne Entprellen          (zeigt das Problem)
//  STUFE 1: Entprellen mit delay()           (einfach, blockiert aber das Programm)
//  STUFE 2: Entprellen mit millis()          (blockiert nicht: Pegel muss 20 ms stabil sein)
//  STUFE 3: externer Interrupt + Zeitstempel (jede Flanke löst aus; ein Druck zählt nur,
//           wenn der Taster davor mindestens SPERRZEIT lang losgelassen war)
#define STUFE 3

const uint32_t PIN_TASTER = PA7;
const uint32_t PIN_RESET  = PA0;
const uint32_t PIN_FREI   = PA6;
const uint32_t PIN_VOLL   = PA11;
const int MAX_BESUCHER = 9;
const uint32_t ENTPRELLZEIT = 20;   // ms; muss länger sein als das Prellen (im Emulator einstellbar: 1 bis 20 ms)
const uint32_t SPERRZEIT = 30;      // ms (Stufe 3); muss ebenfalls länger sein als das Prellen

// Segmentmuster der Ziffern 0..9 (Bit 0 = a ... Bit 6 = g)
const uint8_t ziffern[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};

volatile int besucher = 0;
int angezeigt = -1;

void anzeigen() {
  if (angezeigt == besucher) return;
  angezeigt = besucher;
  GPIOB->ODR = ziffern[besucher];
  digitalWrite(PIN_FREI, besucher < MAX_BESUCHER ? HIGH : LOW);
  digitalWrite(PIN_VOLL, besucher >= MAX_BESUCHER ? HIGH : LOW);
}

void besucherZaehlen() {
  if (besucher < MAX_BESUCHER) besucher++;
}

#if STUFE == 3
// Der Taster prellt beim Drücken UND beim Loslassen. Beim Loslassen entstehen dadurch auch
// fallende Flanken. Deshalb reagiert der Interrupt auf beide Flanken (CHANGE):
//   - Pin HIGH (losgelassen oder Prellen): Zeitpunkt merken.
//   - Pin LOW: zählt nur, wenn der Pin davor mindestens SPERRZEIT lang HIGH war.
// Gleiche Idee wie Stufe 2 ("Pegel muss eine Zeit lang stabil sein"), nur im Interrupt.
volatile uint32_t letzteSteigende = 0;
void tasterIsr() {                       // läuft bei jeder Flanke an PA7
  uint32_t jetzt = millis();
  if (digitalRead(PIN_TASTER) == HIGH) {
    letzteSteigende = jetzt;             // losgelassen (oder Prellen): Zeit merken
  } else if (jetzt - letzteSteigende >= SPERRZEIT) {
    besucherZaehlen();                   // war lange genug oben -> echter Druck
  }
}
#endif

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();
  GPIOB->MODER = 0x1555;                 // PB0..PB6 als Ausgang
  pinMode(PIN_TASTER, INPUT_PULLUP);
  pinMode(PIN_RESET, INPUT_PULLUP);
  pinMode(PIN_FREI, OUTPUT);
  pinMode(PIN_VOLL, OUTPUT);
  anzeigen();
#if STUFE == 3
  attachInterrupt(digitalPinToInterrupt(PIN_TASTER), tasterIsr, CHANGE);
#endif
}

void loop() {
  // Reset-Taster: Prellen schadet hier nicht, denn "auf 0 setzen" darf beliebig oft hintereinander passieren.
  if (digitalRead(PIN_RESET) == LOW) besucher = 0;

#if STUFE == 0
  // Abfrage ohne Entprellen: jede fallende Flanke zählt, auch die vom Prellen.
  static int letzter = HIGH;
  int jetzt = digitalRead(PIN_TASTER);
  if (letzter == HIGH && jetzt == LOW) besucherZaehlen();
  letzter = jetzt;

#elif STUFE == 1
  // Nach jeder Änderung kurz warten, dann erneut lesen. Gilt nur, wenn die Änderung bleibt.
  static int letzter = HIGH;
  int jetzt = digitalRead(PIN_TASTER);
  if (jetzt != letzter) {
    delay(ENTPRELLZEIT);                 // Prellen abwarten (das Programm steht in dieser Zeit still!)
    jetzt = digitalRead(PIN_TASTER);
    if (jetzt != letzter) {
      letzter = jetzt;
      if (jetzt == LOW) besucherZaehlen();
    }
  }

#elif STUFE == 2
  // Ohne Blockieren: Der Pegel gilt erst, wenn er ENTPRELLZEIT lang unverändert war.
  static int roh = HIGH, stabil = HIGH;
  static uint32_t letzteAenderung = 0;
  int jetzt = digitalRead(PIN_TASTER);
  if (jetzt != roh) { roh = jetzt; letzteAenderung = millis(); }
  if (millis() - letzteAenderung >= ENTPRELLZEIT && roh != stabil) {
    stabil = roh;
    if (stabil == LOW) besucherZaehlen();
  }
#endif
  // STUFE 3: Gezählt wird im Interrupt (tasterIsr), loop() zeigt nur an.

  anzeigen();
}
