#include <Arduino.h>

// =====================================================================================
// Cinema with dimmable light (scenario “Cinema with dimmable light (DAC)” in Machinula)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Cinema – corresponds to stage 3 (STUFE 3, ★) in main_kinosaal.cpp.
// Task: “Start film” dims the house lights smoothly to dark, “Lights on” smoothly to full brightness.
//
// Before the film, the house lights should go out slowly, and come back on slowly afterwards. The lights are connected
// to a dimmer controlled by a voltage: 0 V = dark, 3.3 V = full brightness. The D/A converter provides the voltage.
// The film starts by itself as soon as the hall has been dark for one second.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PA10 (D2)   input    button “Start film”   ┐ switched to GND: pressed = LOW
//   PB3  (D3)   input    button “Lights on”    ┘ released = open → INPUT_PULLUP needed!
//   PA5  (D13)  output   D/A converter         0 V … 3.3 V to the dimmer
//
// Formula sheet “Digital-to-analog conversion”:
//   analogWriteResolution(12) → n = 12 bits → values 0 … 4095
//   Voltage U_a = x / (2^n − 1) · U_VCC             → rearranged: x = U_a / U_VCC · (2^n − 1)
//
// Note: The STM32C031 has no built-in D/A converter. analogWrite outputs fast pulses (PWM, 1 kHz), and an
// RC circuit (10 kΩ, 10 µF) smooths them into the voltage. For the program, this makes no difference.

const int P_FILM  = D2;          // PA10, button “Start film”
const int P_LICHT = D3;          // PB3, button “Lights on”
const int P_DAC   = D13;         // PA5, D/A converter

int x = 4095;                    // output value, 4095 = full brightness

// Smoothly to the new value: 4095 / 15 = 273 steps of 20 ms each
void dimmen(int ziel) {
  while (x != ziel) {
    if (x < ziel) x += 15;
    else          x -= 15;
    analogWrite(P_DAC, x);
    delay(20);
  }
}

void setup() {
  pinMode(P_FILM, INPUT_PULLUP);
  pinMode(P_LICHT, INPUT_PULLUP);
  analogWriteResolution(12);     // n = 12 bits
  analogWrite(P_DAC, x);         // lights on
}

void loop() {
  if (digitalRead(P_FILM) == LOW)  dimmen(0);
  if (digitalRead(P_LICHT) == LOW) dimmen(4095);
  delay(20);                     // sampling time
}
