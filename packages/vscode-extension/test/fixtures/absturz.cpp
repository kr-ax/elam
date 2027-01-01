// Testprogramm für den Hinweis „Abgestürzt“ (seit 0.28.0): Ein Zeichen an USART2 wählt den Fehler; ohne Eingabe kommt nach 2 s der erste.
// fixtures/absturz.elf ist damit gebaut: PlatformIO, NUCLEO-C031C6, Arduino-Framework (STM32duino 4.30100.0).
#include <Arduino.h>
#define EXTRA __attribute__((noinline))   // nicht in loop() einbauen, sonst fehlt der Name der Funktion

int tabelle[4][3];
uint8_t puffer[8] = {1, 2, 3, 4, 5, 6, 7, 8};
void (*aktion)();
volatile int tiefe = 0, eins = 1;

EXTRA void eintragen(int zeile, int spalte, int wert) { tabelle[zeile][spalte] = wert; }
EXTRA int fakultaet(int n) { tiefe++; return n * fakultaet(n - 1) + tiefe; }                       // Abbruch vergessen
EXTRA int ungerade(int n);
EXTRA int gerade(int n) { tiefe++; return ungerade(n - 1) + 1; }                                   // rufen sich gegenseitig auf
EXTRA int ungerade(int n) { tiefe++; return gerade(n - 1) + 2; }
EXTRA int grossesFeld(int n) { volatile int feld[4000]; feld[n] = n; return feld[n]; }              // 16 KB, RAM hat 12 KB
EXTRA uint32_t lies(uint8_t *p) { return *(uint32_t *)p; }
EXTRA uint16_t liesKurz(uint8_t *p) { return *(uint16_t *)p; }
EXTRA void messreihe(int n) { volatile int werte[4]; for (int i = 0; i < n; i++) werte[i] = 0x200; } // überschreibt die Rücksprungadresse
EXTRA void kopieren(char *ziel) { memcpy(ziel, puffer, 7 + eins); }                                // Absturz in einer C-Funktion
EXTRA void anhaengen(String *s) { *s += "x"; }                                                     // Absturz in einer Klasse
EXTRA void ohneZiel() { digitalWrite(LED_BUILTIN, LOW); int *p = nullptr; *p = 5; }                 // der Compiler setzt UDF
EXTRA void uebertragung() { DMA1_Channel1->CCR = 1; }                                                              // gibt es in Machinula nicht
EXTRA void imRam() { ((void (*)())(((uint32_t)puffer) | 1))(); }                                   // Daten als Programm ausführen
void isrTaste() { eintragen(2000, 1, 7); }

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  attachInterrupt(digitalPinToInterrupt(PA10), isrTaste, RISING);
}
void loop() {
  int c = millis() >= 2000 ? '1' : Serial.read();
  if (c < 0) return;
  digitalWrite(LED_BUILTIN, HIGH);
  if (c == '1') eintragen(2000, 1, 7);
  if (c == '2') Serial.println(fakultaet(5));
  if (c == '3') Serial.println(gerade(8));
  if (c == '4') Serial.println(grossesFeld(1));
  if (c == '5') Serial.println(lies(puffer + eins));
  if (c == '6') Serial.println(liesKurz(puffer + eins));
  if (c == '7') messreihe(12);
  if (c == '8') aktion();
  if (c == '9') kopieren((char *)0x60000000);
  if (c == 'a') anhaengen((String *)0x60000000);
  if (c == 'b') ohneZiel();
  if (c == 'c') uebertragung();
  if (c == 'd') imRam();
  if (c == 'e') EXTI->SWIER1 = 1 << 10;                                                            // Interrupt wie vom Taster
  if (c == 'f') { Serial.println("vor dem Absturz"); eintragen(2000, 1, 7); }                      // Text steht noch im Sendepuffer
  if (c == 'g') { Serial.println("vor dem Absturz"); Serial.flush(); eintragen(2000, 1, 7); }
}
