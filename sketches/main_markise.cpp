#include <Arduino.h>

// =====================================================================================
// Markise mit Windwächter (Szenario „Markise mit Windwächter (Interrupt + Capture)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Ein Café fährt die Markise seiner Terrasse mit einem Rohrmotor aus und ein.
//
//   PA10 (D2)   Eingang  TASTER       gegen GND, prellt (im Simulator abschaltbar)
//   PA4  (A2)   Eingang  ENDSCHALTER  Gegentakt, HIGH = Markise ganz eingefahren, prellfrei
//   PC7  (D9)   Eingang  ANEMOMETER   1 Impuls je Umdrehung, 1 Hz ≙ 2,4 km/h (TIM3 Kanal 2)
//   PD0…PD3     Eingang  GRENZSTUFE   4 DIP-Schalter gegen GND (ON = 0), Dualzahl (PD0 = niederwertigstes Bit)
//   PA9  (D8)   Ausgang  AUSFAHREN    HIGH = Motor fährt aus
//   PA1  (A1)   Ausgang  EINFAHREN    HIGH = Motor fährt ein (nie gleichzeitig mit AUSFAHREN!)
//   PA15 (D7)   Ausgang  WARNLEUCHTE  HIGH = an, blinkt mit 5 Hz (TIM14)
//   PB0…PB6     Ausgang  ANZEIGE      7-Segment a…g, gemeinsame Kathode (HIGH = Segment leuchtet)
//
// - Jeder Druck auf den TASTER schaltet weiter: ausfahren → stopp → einfahren → stopp → …
// - Der ENDSCHALTER stoppt den Motor, sobald die Markise ganz eingefahren ist (externer Interrupt).
// - TIM3 misst mit Capture (Kanal 2) die Periodendauer des Anemometers. Windstufe = km/h / 10 (höchstens 9).
// - Erreicht die Windstufe die GRENZSTUFE, fährt die Markise ein (Sturmbetrieb): WARNLEUCHTE blinkt, Anzeige „E“,
//   TASTER gesperrt.
//
// Ergänze die mit „TODO Aufgabe …“ markierten Operationen. Der Timertakt beträgt 48 MHz.
// Hilfsmittel: Formelsammlung (lokale Formelsammlung Arduino-Framework C031C6).
//
// Im Simulator: Unter der Zeichnung stellst du den Wind ein (Schieber 0 … 100 km/h oder „Gewitter“),
// die DIP-Schalter lassen sich anklicken, den TASTER hältst du mit der Maus gedrückt.

// ---------- Pins und Konstanten (gegeben) ----------
const int P_TASTER    = PA10;  // D2
const int P_ENDLAGE   = PA4;   // A2, ENDSCHALTER
const int P_WIND      = PC7;   // D9, ANEMOMETER (TIM3_CH2)
const int P_AUSFAHREN = PA9;   // D8
const int P_EINFAHREN = PA1;   // A1
const int P_WARN      = PA15;  // D7
#define STOPP     0
#define AUSFAHREN 1
#define EINFAHREN 2

// ---------- globale Variablen und Objekte (gegeben) ----------
volatile bool          tasterAnforderung = false;
volatile unsigned long letzterDruck = 0;     // Zeitpunkt in ms
volatile bool          motorLaeuft = false;
volatile uint8_t       letzteRichtung = EINFAHREN;
bool                   sturm = false;        // Sturmbetrieb aktiv
volatile uint16_t      captureAlt = 0;       // letzter Capture-Wert
volatile uint16_t      periodeTicks = 0;     // Periodendauer in Zähltakten

// Segmentmuster 0…9: PB0 = a, PB1 = b, … PB6 = g
unsigned int zahlen[] = {0x3F, 0x06, 0x5B, 0x4F, 0x66,
                         0x6D, 0x7D, 0x07, 0x7F, 0x6F};

static HardwareTimer timerBlink = HardwareTimer(TIM14);
static HardwareTimer timerWind  = HardwareTimer(TIM3);

void isr_Wind(void) {                 // Capture-ISR (gegeben)
  uint16_t neu = timerWind.getCaptureCompare(2);
  periodeTicks = neu - captureAlt;
  captureAlt = neu;
}


// ---------- TODO: Operationen der Aufgaben ----------
void initIO(void) {
  // TODO Aufgabe 1.1: TASTER, ENDSCHALTER, DIP-Schalter als Eingänge (passend zur Beschaltung),
  //                   AUSFAHREN, EINFAHREN, WARNLEUCHTE als Ausgänge (aus), Takt Port B + PB0…PB6 über MODER
}

void fahreMotor(uint8_t richtung) {
  // TODO Aufgabe 1.2: STOPP, AUSFAHREN, EINFAHREN – nie beide Ausgänge gleichzeitig HIGH
}

void zeigeStufe(uint8_t stufe) {
  // TODO Aufgabe 2.1: im Sturmbetrieb „E“, sonst Ziffer aus dem Array zahlen – portweise an PB0…PB6
}

uint8_t leseGrenze(void) {
  // TODO Aufgabe 2.2: Port D portweise einlesen, Grenzstufe zurückgeben (DIP-Schalter gegen GND!)
  return 9;
}

void isr_Taster(void) {
  // TODO Aufgabe 4.1: mit millis() entprellen (30 ms), tasterAnforderung setzen
}

void isr_Endschalter(void) {
  // TODO Aufgabe 3.2: Motor stoppen, motorLaeuft = false, Blinktimer anhalten, WARNLEUCHTE aus
}

void initInterrupts(void) {
  // TODO Aufgabe 3.1: externe Interrupts für TASTER und ENDSCHALTER
}

void isr_Blink(void) {
  // TODO Aufgabe 5.2: WARNLEUCHTE umschalten
}

void initBlinkTimer(void) {
  // TODO Aufgabe 5.1/5.2: TIM14 für 5 Hz Blinken einstellen, isr_Blink verknüpfen (noch nicht starten)
}

void initCapture(void) {
  // TODO Aufgabe 6.2: TIM3 Prescaler 768, größter Overflow, Kanal 2 steigend an P_WIND, isr_Wind, starten
}

uint8_t berechneStufe(uint16_t ticks) {
  // TODO Aufgabe 6.4: Windstufe 0…9 aus der Periodendauer in Zähltakten (16 µs)
  return 0;
}

void setup() {
  Serial.begin(9600);   // Konsolenfenster (für eigene Ausgaben)
  initIO();             // Aufgabe 1.1
  initInterrupts();     // Aufgabe 3.1
  initBlinkTimer();     // Aufgabe 5.2
  initCapture();        // Aufgabe 6.2
}

void loop() {
  uint8_t stufe = berechneStufe(periodeTicks);   // Aufgabe 6.4
  if (stufe >= leseGrenze()) {                   // Aufgabe 2.2
    if (sturm == false) {                        // Sturmbetrieb beginnt
      sturm = true;
      if (digitalRead(P_ENDLAGE) == LOW) {       // noch nicht eingefahren
        fahreMotor(EINFAHREN);                   // Aufgabe 1.2
        letzteRichtung = EINFAHREN;
        motorLaeuft = true;
        timerBlink.resume();
      }
    }
  } else {
    sturm = false;
  }
  if (tasterAnforderung == true) {               // gesetzt in isr_Taster()
    tasterAnforderung = false;
    if (sturm == false) {                        // im Sturmbetrieb gesperrt
      if (motorLaeuft == true) {
        fahreMotor(STOPP);
        motorLaeuft = false;
      } else if (letzteRichtung == EINFAHREN) {
        fahreMotor(AUSFAHREN);
        letzteRichtung = AUSFAHREN;
        motorLaeuft = true;
      } else if (digitalRead(P_ENDLAGE) == LOW) {
        fahreMotor(EINFAHREN);
        letzteRichtung = EINFAHREN;
        motorLaeuft = true;
      }
    }
  }
  zeigeStufe(stufe);                             // Aufgabe 2.1
  delay(10);
}
