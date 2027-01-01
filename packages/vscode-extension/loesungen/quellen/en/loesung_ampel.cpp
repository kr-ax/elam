#include <Arduino.h>

// =====================================================================================
// Traffic light (scenario “Traffic light” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Traffic light.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: The traffic light repeats these phases again and again:
//                red (5 s) → red + yellow (2 s) → green (5 s) → yellow (1 s) → red again.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA11        output   red lamp      HIGH = on
//   PA1  (A1)   output   yellow lamp   HIGH = on   (PA2 is the line to the PC on the NUCLEO)
//   PA6  (D12)  output   green lamp    HIGH = on

const uint32_t PIN_ROT  = PA11;
const uint32_t PIN_GELB = PA1;
const uint32_t PIN_GRUEN = PA6;

// Set the lamps and hold the phase for some time
void phase(bool rot, bool gelb, bool gruen, uint32_t dauer_ms) {
  digitalWrite(PIN_ROT, rot ? HIGH : LOW);
  digitalWrite(PIN_GELB, gelb ? HIGH : LOW);
  digitalWrite(PIN_GRUEN, gruen ? HIGH : LOW);
  delay(dauer_ms);
}

void setup() {
  pinMode(PIN_ROT, OUTPUT);
  pinMode(PIN_GELB, OUTPUT);
  pinMode(PIN_GRUEN, OUTPUT);
}

void loop() {
  phase(true,  false, false, 5000);   // red
  phase(true,  true,  false, 2000);   // red + yellow
  phase(false, false, true,  5000);   // green
  phase(false, true,  false, 1000);   // yellow
}
