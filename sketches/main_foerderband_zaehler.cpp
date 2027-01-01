#include <Arduino.h>

// =====================================================================================
// Flaschen-Förderband mit Zähler (Szenario „Flaschen-Förderband mit Zähler (Interrupt + Timer)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// In einer Getränkeabfüllung transportiert ein Förderband Flaschen zu einer Kiste.
//
//   PA10 (D2)   Eingang  START          Taster gegen GND, prellt (im Simulator abschaltbar)
//   PA4  (A2)   Eingang  LICHTSCHRANKE  low-aktiv (Flasche im Strahl = LOW), prellfrei
//   PA6  (D12)  Eingang  DREHGEBER      20 Impulse je Umdrehung der Antriebswalze (TIM3 Kanal 1)
//   PD0…PD3     Eingang  SOLLMENGE      4 DIP-Schalter gegen 3,3 V, Dualzahl (PD0 = niederwertigstes Bit)
//   PA9  (D8)   Ausgang  MOTOR          HIGH = Band läuft
//   PA15 (D7)   Ausgang  WARNLEUCHTE    HIGH = an
//   PB0…PB6     Ausgang  ANZEIGE        7-Segment a…g, gemeinsame Kathode (HIGH = Segment leuchtet)
//
// - Ein Druck auf START löst einen externen Interrupt aus. Die ISR merkt sich nur die Anforderung
//   (startAnforderung). Das Hauptprogramm setzt den Zähler auf 0, liest die Sollmenge und schaltet das Band ein.
// - Jede Flasche unterbricht die LICHTSCHRANKE; die fallende Flanke löst einen Interrupt aus, der zählt.
//   Die Anzahl steht auf der 7-Segment-ANZEIGE.
// - Ist die Sollmenge erreicht, stoppt das Band und die WARNLEUCHTE blinkt mit 2 Hz (TIM14), bis START
//   erneut gedrückt wird.
// - TIM3 misst mit Capture die Periodendauer der Drehgeber-Impulse (Zähltakt 1 µs).
//
// Ergänze die mit „TODO Aufgabe …“ markierten Stellen. Zuerst 1.1 – vorher lässt sich das Programm nicht bauen.
// Der Timertakt beträgt 48 MHz. Hilfsmittel: Formelsammlung (lokale Formelsammlung Arduino-Framework C031C6).
//
// Im Simulator: „Kiste wechseln“ stellt eine leere Kiste hin, die DIP-Schalter lassen sich anklicken,
// unter der Zeichnung wählst du die Walzen-Drehzahl (120 / 240 / 360 1/min).

// ---------- TODO Aufgabe 1.1: Pins P_START, P_LS, P_DREHGEBER, P_MOTOR, P_WARN deklarieren ----------


// ---------- globale Variablen und Objekte (gegeben) ----------
volatile uint8_t  flaschenAnzahl = 0;     // gezählte Flaschen
volatile uint8_t  sollmenge = 0;          // Flaschen pro Kiste
volatile bool     kisteVoll = false;
volatile bool     startAnforderung = false;
volatile unsigned long letzterDruck = 0;  // Zeitpunkt in µs
volatile uint16_t captureAlt = 0;         // letzter Capture-Wert
volatile uint16_t periodeUs = 0;          // Periodendauer in µs

// Segmentmuster 0…9: PB0 = A, PB1 = B, … PB6 = G
unsigned int zahlen[] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                         0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink   = HardwareTimer(TIM14);
static HardwareTimer timerCapture = HardwareTimer(TIM3);

void initIO(void) {
  // TODO Aufgabe 1.2: START und LICHTSCHRANKE mit Pull-up, DIP-Schalter mit Pull-down,
  //                   MOTOR und WARNLEUCHTE als Ausgang (aus), Takt Port B + PB0…PB6 über MODER als Ausgänge
}

void zeigeZiffer(uint8_t ziffer) {
  // TODO Aufgabe 2.1: Ziffer mit dem Array zahlen portweise an PB0…PB6 ausgeben
}

uint8_t leseSollmenge(void) {
  // TODO Aufgabe 2.2: Port D portweise einlesen und den Wert 0…15 zurückgeben
  return 0;
}

void isr_Start(void) {
  // TODO Aufgabe 4.2: mit micros() entprellen (20 ms), dann startAnforderung setzen und Zeitpunkt merken
}

void isr_Flasche(void) {
  // TODO Aufgabe 3.3: zählen; bei erreichter Sollmenge Motor aus, kisteVoll = true, Blinktimer starten
}

void initInterrupts(void) {
  // TODO Aufgabe 3.2: isr_Start an START und isr_Flasche an LICHTSCHRANKE, jeweils fallende Flanke
}

void isr_Blink(void) {
  // TODO Aufgabe 5.2: WARNLEUCHTE umschalten
}

void initBlinkTimer(void) {
  // TODO Aufgabe 5.2: TIM14 mit den Werten aus 5.1 einstellen, isr_Blink verknüpfen (noch NICHT starten)
}

void isr_Capture(void) {
  // TODO Aufgabe 6.2: Capture-Wert lesen, periodeUs = Differenz zu captureAlt, dann captureAlt merken
}

void initCapture(void) {
  // TODO Aufgabe 6.1: TIM3 mit 1 µs Zähltakt und größtmöglichem Overflow, Kanal 1 Capture steigend an
  //                   P_DREHGEBER, isr_Capture an Kanal 1 verknüpfen, Timer starten
}

void setup() {
  Serial.begin(9600);
  initIO();              // Aufgabe 1.2
  initInterrupts();      // Aufgabe 3.2
  initBlinkTimer();      // Aufgabe 5.2
  initCapture();         // Aufgabe 6.1
}

void loop() {
  if (startAnforderung == true) {  // gesetzt in isr_Start()
    startAnforderung = false;
    timerBlink.pause();
    digitalWrite(P_WARN, LOW);
    flaschenAnzahl = 0;
    kisteVoll = false;
    sollmenge = leseSollmenge();   // Aufgabe 2.2
    digitalWrite(P_MOTOR, HIGH);
  }
  zeigeZiffer(flaschenAnzahl);     // Aufgabe 2.1
  delay(10);   // nur für den Simulator: Abtastzeit, damit Machinula in Echtzeit läuft
}
