#include <Arduino.h>

// =====================================================================================
// Speed measurement with capture/compare (scenario “Speed measurement with capture/compare (timer)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// A motor turns a disc with ONE hole. A slot optocoupler (Omron EE-SX672, NPN output
// with pull-up) outputs one HIGH pulse per revolution at:
//
//   PB4  (D5)   input    slot optocoupler  (TIM3 channel 1, rising edge = hole arrives)
//
// TIM3 counts at 48 MHz / 4800 = 10 kHz → 1 counter step = 0.1 ms.
// On every rising edge, TIM3 captures its counter value in the register CCR1
// and calls the ISR isr_Drehzahl. There, getCaptureCompare(1) reads the value.
//
//   Δ = CCR1 new − CCR1 old   (counter steps for one revolution)
//   T = Δ · 0.1 ms            n = 60 s / T  (rpm)
//
// SAMPLE SOLUTION Speed measurement – corresponds to stage 3 (STUFE 3) in main_drehzahl.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
//
//  STAGE 1: Read CCR1 in the ISR; print the last value on the console every 500 ms in loop.
//  STAGE 2: Also calculate Δ = new − old and print the time T for one revolution in ms.
//  STAGE 3: Print the speed n in rpm.
//  STAGE 4: ★ The 16-bit counter overflows every 65536 steps = 6.55 s. If the overflow falls between two
//                    edges, CCR1 new is smaller than CCR1 old and Δ becomes wrong (stage 3 then shows nonsense – watch
//                    the console!). Calculate Δ correctly anyway (hint: & 0xFFFF).
//                    Why does this no longer work below 9.2 rpm? (time for one revolution > 6.55 s)
#define STUFE 3

// ---------------- Setup (complete) ----------------
HardwareTimer *zeitgeber = new HardwareTimer(TIM3);
volatile uint32_t captureAlt = 0;   // volatile: is changed in the ISR
volatile uint32_t captureNeu = 0;

void isr_Drehzahl() {
  captureAlt = captureNeu;
  captureNeu = zeitgeber->getCaptureCompare(1);
}

void setup() {
  Serial.begin(9600);
  zeitgeber->setPrescaleFactor(4800);                          // 48 MHz / 4800 = 10 kHz
  zeitgeber->setOverflow(65536, TICK_FORMAT);                  // full 16 bits
  zeitgeber->setMode(1, TIMER_INPUT_CAPTURE_RISING, PB4);      // channel 1, rising edge, pin PB4
  zeitgeber->attachInterrupt(1, isr_Drehzahl);                 // ISR for channel 1
  zeitgeber->resume();                                         // start the timer
}
// -------------------------------------------------------

void loop() {
  noInterrupts();                   // read both values together (the ISR could interfere)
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
    Serial.print(600000UL / delta);          // 60 s / (Delta · 0.1 ms) = 600000 / Delta
    Serial.println(" rpm");
  } else {
    Serial.println("  (no measurement yet)");
  }
#elif STUFE == 4
  uint32_t delta = (neu - alt) & 0xFFFF;     // one overflow in between: calculate modulo 65536
  Serial.print("Delta = ");
  Serial.print(delta);
  if (delta > 0) {
    Serial.print("  n = ");
    Serial.print(600000UL / delta);
    Serial.println(" rpm");
  } else {
    Serial.println("  (no measurement yet)");
  }
#endif
  delay(500);
}
