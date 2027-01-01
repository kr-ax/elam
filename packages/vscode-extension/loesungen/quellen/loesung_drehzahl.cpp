#include <Arduino.h>

// =====================================================================================
// Drehzahlmessung mit Capture-Compare (Szenario „Drehzahlmessung mit Capture-Compare (Timer)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Ein Motor dreht eine Scheibe mit EINEM Loch. Eine Gabellichtschranke (Omron EE-SX672, NPN-Ausgang
// mit Pull-up) gibt pro Umdrehung einen HIGH-Puls an:
//
//   PB4  (D5)   Eingang  Lichtschranke  (TIM3 Kanal 1, steigende Flanke = Loch kommt)
//
// TIM3 zählt mit 48 MHz / 4800 = 10 kHz → 1 Zählschritt = 0,1 ms.
// Bei jeder steigenden Flanke hält TIM3 seinen Zählerstand im Register CCR1 fest (Capture)
// und ruft die ISR isr_Drehzahl auf. Dort holt getCaptureCompare(1) den Wert.
//
//   Δ = CCR1 neu − CCR1 alt   (Zählschritte für eine Umdrehung)
//   T = Δ · 0,1 ms            n = 60 s / T  (1/min)
//
// MUSTERLÖSUNG Drehzahl – entspricht STUFE 3 aus main_drehzahl.cpp.
// Im Simulator: Checkbox „Musterlösung“ im Szenario (ohne eigene firmware.elf).
//
//  STUFE 1: In der ISR CCR1 lesen; im loop alle 500 ms den letzten Wert auf der Konsole ausgeben.
//  STUFE 2: Zusätzlich Δ = neu − alt bilden und die Zeit T für eine Umdrehung in ms ausgeben.
//  STUFE 3: Die Drehzahl n in 1/min ausgeben.
//  STUFE 4: ★ Der 16-Bit-Zähler läuft alle 65536 Schritte = 6,55 s über. Liegt der Überlauf zwischen zwei
//           Flanken, ist CCR1 neu kleiner als CCR1 alt und Δ wird falsch (Stufe 3 zeigt dann Unsinn – beobachte
//           die Konsole!). Δ trotzdem richtig rechnen (Tipp: & 0xFFFF).
//           Warum geht das unter 9,2 1/min nicht mehr? (Zeit für eine Umdrehung > 6,55 s)
#define STUFE 3

// ---------------- Einrichtung (fertig) ----------------
HardwareTimer *zeitgeber = new HardwareTimer(TIM3);
volatile uint32_t captureAlt = 0;   // volatile: wird in der ISR geändert
volatile uint32_t captureNeu = 0;

void isr_Drehzahl() {
  captureAlt = captureNeu;
  captureNeu = zeitgeber->getCaptureCompare(1);
}

void setup() {
  Serial.begin(9600);
  zeitgeber->setPrescaleFactor(4800);                          // 48 MHz / 4800 = 10 kHz
  zeitgeber->setOverflow(65536, TICK_FORMAT);                  // volle 16 Bit
  zeitgeber->setMode(1, TIMER_INPUT_CAPTURE_RISING, PB4);      // Kanal 1, steigende Flanke, Pin PB4
  zeitgeber->attachInterrupt(1, isr_Drehzahl);                 // ISR für Kanal 1
  zeitgeber->resume();                                         // Timer starten
}
// -------------------------------------------------------

void loop() {
  noInterrupts();                   // beide Werte zusammen lesen (die ISR könnte dazwischenfunken)
  uint32_t alt = captureAlt, neu = captureNeu;
  interrupts();
#if STUFE == 1
  Serial.print("CCR1 = ");
  Serial.println(neu);
#elif STUFE == 2
  uint32_t delta = neu - alt;
  Serial.print("Delta = ");
  Serial.print(delta);
  Serial.print("  T = ");
  Serial.print(delta * 0.1);
  Serial.println(" ms");
#elif STUFE == 3
  uint32_t delta = neu - alt;
  Serial.print("Delta = ");
  Serial.print(delta);
  if (delta > 0) {
    Serial.print("  n = ");
    Serial.print(600000UL / delta);          // 60 s / (Delta · 0,1 ms) = 600000 / Delta
    Serial.println(" 1/min");
  } else {
    Serial.println("  (noch keine Messung)");
  }
#elif STUFE == 4
  uint32_t delta = (neu - alt) & 0xFFFF;     // ein Überlauf dazwischen: Rechnung modulo 65536
  Serial.print("Delta = ");
  Serial.print(delta);
  if (delta > 0) {
    Serial.print("  n = ");
    Serial.print(600000UL / delta);
    Serial.println(" 1/min");
  } else {
    Serial.println("  (noch keine Messung)");
  }
#endif
  delay(500);
}
