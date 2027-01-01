#include <Arduino.h>

// =====================================================================================
// Testprogramm Input Capture (Szenario „Drehzahlmessung“ in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
// Gabellichtschranke (Omron EE-SX672) an D5 = PB4 = TIM3_CH1, 1 Impuls je Umdrehung.
// TIM3 zählt mit 10 kHz (Vorteiler 4800 bei 48 MHz) → 1 Zählschritt = 0,1 ms.
// Bei jeder steigenden Flanke hält TIM3 den Zählerstand in CCR1 fest → ISR.
// Ausgabe alle 500 ms: CCR1, Delta, Drehzahl.
// Zusatz für das echte Board ohne Lichtschranke: D3 (PB3, TIM1_CH2) gibt ein 25-Hz-Testsignal aus.
// Drahtbrücke D3 → D5: 25 Hz = 1500 1/min. (Im Simulator kommt das Signal von der Lichtschranke.)

HardwareTimer *zeitgeber = new HardwareTimer(TIM3);

volatile uint32_t captureAlt = 0;
volatile uint32_t captureNeu = 0;
volatile uint32_t anzahl = 0;

void isr_Drehzahl() {
  captureAlt = captureNeu;
  captureNeu = zeitgeber->getCaptureCompare(1);
  anzahl++;
}

void setup() {
  Serial.begin(9600);
  zeitgeber->setPrescaleFactor(4800);          // 48 MHz / 4800 = 10 kHz
  zeitgeber->setOverflow(65536, TICK_FORMAT);   // volle 16 Bit
  zeitgeber->setMode(1, TIMER_INPUT_CAPTURE_RISING, PB4);
  zeitgeber->attachInterrupt(1, isr_Drehzahl);
  zeitgeber->resume();

  analogWriteFrequency(25);                    // Testsignal 25 Hz auf D3 (PB3, TIM1_CH2)
  analogWrite(D3, 128);
  Serial.println("Test Capture bereit");
}

void loop() {
  noInterrupts();
  uint32_t alt = captureAlt, neu = captureNeu, n = anzahl;
  interrupts();
  uint32_t delta = (neu - alt) & 0xFFFF;       // 16-Bit-Zähler, Überlauf einmal ok
  Serial.print("n=");
  Serial.print(n);
  Serial.print("  CCR1=");
  Serial.print(neu);
  Serial.print("  Delta=");
  Serial.print(delta);
  if (delta > 0) {
    Serial.print("  Drehzahl=");
    Serial.print(600000UL / delta);            // 60 s / (Delta · 0,1 ms)
    Serial.print(" 1/min");
  }
  Serial.println();
  delay(500);
}
