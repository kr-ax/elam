#include <Arduino.h>

// =====================================================================================
// Servomotor (Szenario „Servomotor (PWM)“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Ein Modellbau-Servo hängt an PC7 (Arduino D9). Er erwartet alle 20 ms einen Puls (50 Hz).
// Die Pulsbreite legt den Winkel des Hebels fest:
//   0,5 ms = 0°  ·  1,5 ms = 90°  ·  2,5 ms = 180°   (dazwischen gleichmäßig)
// Im Servo vergleicht eine Regelelektronik den Sollwinkel (aus dem Puls) mit dem Istwinkel
// (Potentiometer auf der Abtriebsachse) und lässt den Motor drehen, bis beide gleich sind.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PC7  (D9)   Ausgang  Steuersignal Servo (TIM3_CH2, PWM)
//
// Formelsammlung „PWM“:
//   analogWriteFrequency(f)       Frequenz in Hz           → Periodendauer T = 1 / f
//   analogWriteResolution(n)      Auflösung n Bit          → Werte 0 … 2^n − 1
//   Tastgrad = Pulsweite / Periodendauer
//   analogWrite(pin, wert)        wert = Tastgrad · (2^n − 1)
//   map(x, von_min, von_max, nach_min, nach_max)
//
// Stelle STUFE auf 1 … 4, baue und lade die firmware.elf in den Simulator.
//
//  STUFE 1: Drei feste Winkel 0° → 90° → 180° im Sekundentakt (Werte aus der Tabelle im Simulator).
//  STUFE 2: Winkel → Pulsbreite → analogWrite-Wert selbst rechnen (Funktion winkelZuWert).
//           Die Konsole zeigt Winkel, Pulsbreite und Wert. Prüfe mit der Messzeile im Simulator.
//  STUFE 3: Langsam schwenken: 0° → 180° und zurück, 1° alle 20 ms.
//           → Beobachte: Der Motor dreht langsam und gleichmäßig, die Abweichung bleibt klein.
//  STUFE 4: ★ Falsche Frequenz: analogWriteFrequency(1000) statt 50.
//           → Was zeigt der Simulator? Warum reagiert der Servo nicht?
#define STUFE 1

const int P_SERVO = D9;            // PC7
const int AUFLOESUNG = 16;         // Bit → Werte 0 … 65535

#if STUFE >= 2
// Winkel (0 … 180°) → analogWrite-Wert bei 50 Hz und 16 Bit
int winkelZuWert(int winkel) {
  float puls_ms = 0.5 + winkel / 180.0 * 2.0;      // 0,5 … 2,5 ms
  float tastgrad = puls_ms / 20.0;                 // Periodendauer 20 ms
  return (int)(tastgrad * 65535 + 0.5);            // gerundet
  // gleichwertig: map(winkel, 0, 180, 1638, 8192)
}

void stelleWinkel(int winkel) {
  int wert = winkelZuWert(winkel);
  analogWrite(P_SERVO, wert);
#if STUFE == 2
  Serial.print("Winkel ");      Serial.print(winkel);
  Serial.print(" Grad -> Puls "); Serial.print(0.5 + winkel / 180.0 * 2.0, 2);
  Serial.print(" ms -> Wert ");   Serial.println(wert);
#endif
}
#endif

void setup() {
  Serial.begin(9600);
#if STUFE == 4
  analogWriteFrequency(1000);      // ★ absichtlich falsch: 1 kHz
#else
  analogWriteFrequency(50);        // 50 Hz → Periodendauer 20 ms
#endif
  analogWriteResolution(AUFLOESUNG);
}

void loop() {
#if STUFE == 1
  analogWrite(P_SERVO, 1638);      // 0,5 ms → 0°
  delay(1000);
  analogWrite(P_SERVO, 4915);      // 1,5 ms → 90°
  delay(1000);
  analogWrite(P_SERVO, 8192);      // 2,5 ms → 180°
  delay(1000);
#elif STUFE == 2
  stelleWinkel(0);   delay(1000);
  stelleWinkel(45);  delay(1000);
  stelleWinkel(90);  delay(1000);
  stelleWinkel(135); delay(1000);
  stelleWinkel(180); delay(1000);
#elif STUFE == 3
  for (int w = 0; w <= 180; w++) { stelleWinkel(w); delay(20); }
  for (int w = 180; w >= 0; w--) { stelleWinkel(w); delay(20); }
#elif STUFE == 4
  stelleWinkel(0);   delay(1000);
  stelleWinkel(180); delay(1000);
#endif
}
