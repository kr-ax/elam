#include <Arduino.h>

// =====================================================================================
// Flaschen-Förderband mit Zähler (Szenario „Flaschen-Förderband mit Zähler (Interrupt + Timer)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// MUSTERLÖSUNG zur Lernsituation „Flaschen-Förderband mit Zähler“.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
//
//   PA10 (D2)   Eingang  START          Taster gegen GND, prellt          → INPUT_PULLUP, Ext-IR fallend
//   PA4  (A2)   Eingang  LICHTSCHRANKE  low-aktiv, prellfrei              → INPUT_PULLUP, Ext-IR fallend
//   PA6  (D12)  Eingang  DREHGEBER      20 Impulse je Umdrehung           → TIM3 Kanal 1, Capture steigend
//   PD0…PD3     Eingang  SOLLMENGE      4 DIP-Schalter gegen 3,3 V        → INPUT_PULLDOWN, Port D portweise
//   PA9  (D8)   Ausgang  MOTOR          HIGH = Band läuft
//   PA15 (D7)   Ausgang  WARNLEUCHTE    HIGH = an, blinkt mit 2 Hz (TIM14)
//   PB0…PB6     Ausgang  ANZEIGE        7-Segment a…g, gemeinsame Kathode, Port B portweise
//
// ZUSATZ für Machinula (nicht Teil der Aufgabe, im Code markiert):
//   - Serial-Ausgabe jede Sekunde: Sollmenge, Flaschen, periodeUs und Drehzahl n → Aufgabe 6.3 nachprüfen
//     (bei 240 1/min: periodeUs = 12500, n = 240 1/min).
//   - delay(10) am Ende von loop(): Abtastzeit, damit Machinula in Echtzeit läuft.
//   - Schalter ENTPRELLEN_LOSLASSEN (unten, Voreinstellung 0 = wie in der Aufgabe):
//     Der Taster prellt auch beim LOSLASSEN. War START länger als 20 ms gedrückt, nimmt isr_Start() eine
//     Prellflanke beim Loslassen als neuen Start an → Zähler wieder 0, zu viele Flaschen in der Kiste
//     (gemessen 08.12.2026: 1,5 s gedrückt → 8 statt 5). Mit 1: Start erst nach 20 ms Ruhe und nur, wenn
//     START dann noch gedrückt ist → immer 5.
#define ENTPRELLEN_LOSLASSEN 0

// ---------- 1.1 Pins ----------
const int P_START     = PA10;  // D2
const int P_LS        = PA4;   // A2
const int P_DREHGEBER = PA6;   // D12
const int P_MOTOR     = PA9;   // D8
const int P_WARN      = PA15;  // D7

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

// ---------- 1.2 ----------
void initIO(void) {
  pinMode(P_START, INPUT_PULLUP);
  pinMode(P_LS,    INPUT_PULLUP);
  pinMode(PD0, INPUT_PULLDOWN);   // DIP-Schalter
  pinMode(PD1, INPUT_PULLDOWN);
  pinMode(PD2, INPUT_PULLDOWN);
  pinMode(PD3, INPUT_PULLDOWN);
  pinMode(P_MOTOR, OUTPUT);
  pinMode(P_WARN,  OUTPUT);
  digitalWrite(P_MOTOR, LOW);
  digitalWrite(P_WARN,  LOW);

  __HAL_RCC_GPIOB_CLK_ENABLE();   // Takt Port B
  GPIOB->MODER = 0x00001555;      // PB0…PB6 = 01 (Ausgang)
}

// ---------- 2.1 ----------
void zeigeZiffer(uint8_t ziffer) {
  GPIOB->ODR = zahlen[ziffer];    // Segmentmuster ausgeben
}

// ---------- 2.2 ----------
uint8_t leseSollmenge(void) {
  unsigned int schalter = GPIOD->IDR;  // Port D einlesen
  return schalter;
}

// ---------- 4.2 ----------
void isr_Start(void) {
#if ENTPRELLEN_LOSLASSEN
  letzterDruck = micros();               // ZUSATZ: jede fallende Flanke merken
  startAnforderung = true;               // geprüft wird in loop()
  return;
#endif
  unsigned long jetzt = micros();
  if (jetzt - letzterDruck >= 20000) {  // 20 ms = 20000 µs
    startAnforderung = true;
    letzterDruck = jetzt;
  }
}

// ---------- 3.3 ----------
void isr_Flasche(void) {
  flaschenAnzahl++;
  if (flaschenAnzahl >= sollmenge) {
    digitalWrite(P_MOTOR, LOW);
    kisteVoll = true;
    timerBlink.resume();
  }
}

// ---------- 3.2 ----------
void initInterrupts(void) {
  attachInterrupt(digitalPinToInterrupt(P_START), isr_Start, FALLING);
  attachInterrupt(digitalPinToInterrupt(P_LS),    isr_Flasche, FALLING);
}

// ---------- 5.2 ----------
void isr_Blink(void) {
  digitalWrite(P_WARN, !digitalRead(P_WARN));
}

void initBlinkTimer(void) {
  timerBlink.setPrescaleFactor(48000);  // 48 MHz / 48000 = 1 kHz → 1 ms (5.1)
  timerBlink.setOverflow(250);          // 250 ms → 2 Hz Blinken
  timerBlink.attachInterrupt(isr_Blink);
}

// ---------- 6.2 ----------
void isr_Capture(void) {
  uint16_t neu = timerCapture.getCaptureCompare(1);
  periodeUs  = neu - captureAlt;
  captureAlt = neu;
}

// ---------- 6.1 ----------
void initCapture(void) {
  timerCapture.setPrescaleFactor(48);  // 1 MHz → 1 µs
  timerCapture.setOverflow(65536);     // max. 16 Bit
  timerCapture.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_DREHGEBER);
  timerCapture.attachInterrupt(1, isr_Capture);
  timerCapture.resume();
}

void setup() {
  Serial.begin(9600);      // ZUSATZ für Machinula
  initIO();                // Aufgabe 1.2
  initInterrupts();        // Aufgabe 3.2
  initBlinkTimer();        // Aufgabe 5.2
  initCapture();           // Aufgabe 6.1
}

void loop() {
#if ENTPRELLEN_LOSLASSEN
  // ZUSATZ: erst nach 20 ms Ruhe entscheiden; ist START dann nicht gedrückt, war es Prellen beim Loslassen
  if (startAnforderung == true && micros() - letzterDruck >= 20000 && digitalRead(P_START) == HIGH) {
    startAnforderung = false;
  }
  if (startAnforderung == true && micros() - letzterDruck >= 20000) {
#else
  if (startAnforderung == true) {  // gesetzt in isr_Start()
#endif
    startAnforderung = false;
    timerBlink.pause();
    digitalWrite(P_WARN, LOW);
    flaschenAnzahl = 0;
    kisteVoll = false;
    sollmenge = leseSollmenge();   // Aufgabe 2.2
    digitalWrite(P_MOTOR, HIGH);
  }
  zeigeZiffer(flaschenAnzahl);     // Aufgabe 2.1

  // ---------- ZUSATZ für Machinula (nicht Teil der Aufgabe): jede Sekunde Werte ausgeben ----------
  static unsigned long letzteAusgabe = 0;
  if (millis() - letzteAusgabe >= 1000) {
    letzteAusgabe = millis();
    Serial.print("Sollmenge ");
    Serial.print(sollmenge);
    Serial.print(" | Flaschen ");
    Serial.print(flaschenAnzahl);
    Serial.print(" | periodeUs ");
    Serial.print(periodeUs);
    if (periodeUs > 0) {
      Serial.print(" | n = ");
      Serial.print(60000000UL / ((unsigned long)periodeUs * 20));   // n = 60 s / (20 · T)
      Serial.print(" 1/min");
    }
    if (digitalRead(P_MOTOR) == LOW) Serial.print(" (Band steht)");
    Serial.println();
  }
  delay(10);   // ZUSATZ: Abtastzeit, damit Machinula in Echtzeit läuft
}
