#include <Arduino.h>

// =====================================================================================
// Blinkly – template for Machinula
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
//
// Name:    ____________________     Class: ________      Date: __________
//
// Task: The green LED LD4 on the NUCLEO blinks: 0.5 s on, 0.5 s off (1 Hz).
//       With every change, the console shows “LED on” or “LED off”.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA5  (D13)  output   LED LD4      HIGH = on
//
// How to test it in the Machinula simulator:
//   1. Build: click the check mark ✓ at the top right (PlatformIO: Build).
//   2. Open Machinula (Command Palette: “Machinula: Open simulator”) – the firmware.elf is found automatically.
//   3. Choose the scenario “Blinkly” and press ▶ Start.

// ---------- Pins ----------
const uint32_t PIN_LED = PA5;      // D13, LED LD4

// ---------- Settings ----------
const uint32_t HALBE_PERIODE_MS = 500;   // 0.5 s on, 0.5 s off

void setup() {
  Serial.begin(9600);              // console (in the simulator: area “Console (Serial)”)
  pinMode(PIN_LED, OUTPUT);
  Serial.println("Blinkly starting");
}

void loop() {
  digitalWrite(PIN_LED, HIGH);     // LED on
  Serial.println("LED on");
  delay(HALBE_PERIODE_MS);

  digitalWrite(PIN_LED, LOW);      // LED off
  Serial.println("LED off");
  delay(HALBE_PERIODE_MS);
}
