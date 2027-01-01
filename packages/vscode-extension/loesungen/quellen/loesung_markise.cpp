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
// MUSTERLÖSUNG zur Lernsituation „Markise mit Windwächter“ (Schülervorlage: main_markise.cpp).
// Im Simulator: Programm-Menü → „Musterlösung“ (ohne eigene firmware.elf).
//
// Entprellen (Aufgabe 4.1): Der TASTER prellt beim Drücken UND beim Loslassen. Eine reine Sperrzeit nach der
// fallenden Flanke reicht nicht: War der TASTER länger als die Sperrzeit gedrückt, käme eine Prellflanke beim
// Loslassen als neuer Druck an und würde den Motor wieder stoppen. Deshalb meldet der Interrupt jede Flanke
// (CHANGE), jede Flanke startet die 30 ms neu, und ein Druck zählt nur, wenn der Pin LOW ist und davor 30 ms
// Ruhe war.
//
// ZUSATZ für Machinula (nicht Teil der Aufgabe): delay(10) am Ende von loop() als Abtastzeit (steht schon in der Vorlage).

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


// ---------- Operationen der Aufgaben ----------
// ---------- 1.1 ----------
void initIO(void) {
  pinMode(P_TASTER,  INPUT_PULLUP);   // Taster gegen GND
  pinMode(P_ENDLAGE, INPUT);          // Gegentakt-Ausgang, kein Pull-Widerstand nötig
  pinMode(PD0, INPUT_PULLUP);         // DIP-Schalter gegen GND (ON = 0)
  pinMode(PD1, INPUT_PULLUP);
  pinMode(PD2, INPUT_PULLUP);
  pinMode(PD3, INPUT_PULLUP);
  pinMode(P_AUSFAHREN, OUTPUT);
  pinMode(P_EINFAHREN, OUTPUT);
  pinMode(P_WARN,      OUTPUT);
  digitalWrite(P_AUSFAHREN, LOW);
  digitalWrite(P_EINFAHREN, LOW);
  digitalWrite(P_WARN,      LOW);

  __HAL_RCC_GPIOB_CLK_ENABLE();       // Takt Port B
  GPIOB->MODER = (GPIOB->MODER & ~0x00003FFF) | 0x00001555;   // PB0…PB6 = 01 (Ausgang)
}

// ---------- 1.2 ----------
void fahreMotor(uint8_t richtung) {
  digitalWrite(P_AUSFAHREN, LOW);     // erst beide aus – so sind nie beide gleichzeitig HIGH
  digitalWrite(P_EINFAHREN, LOW);
  if (richtung == AUSFAHREN) digitalWrite(P_AUSFAHREN, HIGH);
  else if (richtung == EINFAHREN) digitalWrite(P_EINFAHREN, HIGH);
}

// ---------- 2.1 ----------
void zeigeStufe(uint8_t stufe) {
  unsigned int muster;
  if (sturm == true) muster = 0x79;   // „E“: a, d, e, f, g
  else muster = zahlen[stufe];
  GPIOB->ODR = (GPIOB->ODR & ~0x7F) | muster;   // nur PB0…PB6 ändern
}

// ---------- 2.2 ----------
uint8_t leseGrenze(void) {
  unsigned int schalter = GPIOD->IDR;  // Port D einlesen
  return (~schalter) & 0x0F;           // gegen GND: ON = 0 → invertieren, nur PD0…PD3
}

// ---------- 4.1 (verbesserte Entprellung, siehe oben) ----------
void isr_Taster(void) {
  unsigned long jetzt = millis();
  if (digitalRead(P_TASTER) == LOW && jetzt - letzterDruck >= 30) {
    tasterAnforderung = true;          // gedrückt nach mindestens 30 ms Ruhe
  }
  letzterDruck = jetzt;                // jede Flanke startet die 30 ms neu
}

// ---------- 3.2 ----------
void isr_Endschalter(void) {
  fahreMotor(STOPP);
  motorLaeuft = false;
  timerBlink.pause();
  digitalWrite(P_WARN, LOW);
}

// ---------- 3.1 ----------
void initInterrupts(void) {
  attachInterrupt(digitalPinToInterrupt(P_TASTER),  isr_Taster,      CHANGE);   // jede Flanke (Entprellen)
  attachInterrupt(digitalPinToInterrupt(P_ENDLAGE), isr_Endschalter, RISING);   // HIGH = ganz eingefahren
}

// ---------- 5.2 ----------
void isr_Blink(void) {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

// ---------- 5.1 / 5.2 ----------
void initBlinkTimer(void) {
  timerBlink.setPrescaleFactor(48000);  // 48 MHz / 48000 = 1 kHz → 1 ms
  timerBlink.setOverflow(100);          // alle 100 ms umschalten → Periode 200 ms = 5 Hz
  timerBlink.attachInterrupt(isr_Blink);
}

// ---------- 6.2 ----------
void initCapture(void) {
  timerWind.setPrescaleFactor(768);     // 48 MHz / 768 = 62,5 kHz → 16 µs je Zähltakt
  timerWind.setOverflow(65536);         // größter Wert: 16 Bit
  timerWind.setMode(2, TIMER_INPUT_CAPTURE_RISING, P_WIND);
  timerWind.attachInterrupt(2, isr_Wind);
  timerWind.resume();
}

// ---------- 6.4 ----------
// T = ticks · 16 µs,  f = 1 / T,  v = f · 2,4 km/h = 2,4 / (ticks · 0,000016 s) = 150000 / ticks km/h
// Windstufe = v / 10 = 15000 / ticks (höchstens 9)
uint8_t berechneStufe(uint16_t ticks) {
  if (ticks == 0) return 0;             // noch keine Messung
  unsigned long stufe = 15000UL / ticks;
  if (stufe > 9) stufe = 9;
  return stufe;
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
