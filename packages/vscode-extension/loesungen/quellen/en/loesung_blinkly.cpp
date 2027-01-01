#include <Arduino.h>

// =====================================================================================
// Blinkly (scenario “Blinkly” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Blinkly.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: The green LED LD4 on the NUCLEO blinks: 0.5 s on, 0.5 s off (1 Hz).
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA5  (D13)  output   LED LD4      HIGH = on

const uint32_t PIN_LED = PA5;

void setup() {
  pinMode(PIN_LED, OUTPUT);
}

void loop() {
  digitalWrite(PIN_LED, HIGH);   // LED on
  delay(500);
  digitalWrite(PIN_LED, LOW);    // LED off
  delay(500);
}
