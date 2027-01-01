// analogWrite an D10 (PB0, TIM1_CH2N) und D11 (PA7, TIM1_CH1N): Gegentaktausgänge (Test zu Version 0.22.0)
#include <Arduino.h>

void setup() {
  analogWrite(D10, 64);    // 25 %
  analogWrite(D11, 191);   // 75 %
}

void loop() {
}
