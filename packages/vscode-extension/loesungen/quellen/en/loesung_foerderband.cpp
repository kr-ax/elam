#include <Arduino.h>

// =====================================================================================
// Bottle conveyor (scenario “Bottle conveyor (PWM)” in ELAM)
// Board: NUCLEO-C031C6, PlatformIO, Arduino framework (STM32duino)
// =====================================================================================
// SAMPLE SOLUTION Bottle conveyor – corresponds to stage 3 (STUFE 3) in main_foerderband.cpp.
// In the simulator: checkbox “Sample solution” in the scenario (without your own firmware.elf).
// Task: Start → 30 %, Stop → 0 %, “faster”/“slower” in steps of 10 % (analogWrite).
//
// Note on the simulator (ELAM): it calculates every instruction and reaches about 1/5 of the real speed;
// it skips waiting times (delay). If loop() only polls buttons without a pause, the simulation runs slower than
// real time. Solution: a short pause (sampling time) at the end of loop(), e.g. delay(10).
//
// A DC motor drives a conveyor belt with bottles. If the belt accelerates or brakes too hard,
// the bottles tip over. With PWM the motor only gets part of the voltage: it runs more slowly.
//
// Pin assignment (from the microcontroller’s point of view):
//
//   PB4  (D5)   output   motor (PWM, TIM3 channel 1)   HIGH = motor gets voltage
//   PA6  (D12)  output   lamp “Belt running”           HIGH = on
//   PA7  (D11)  input    button Start      ┐
//   PA0  (A0)   input    button Stop       │ switched to GND: pressed = LOW
//   PA1  (A1)   input    button faster     │ released = open → INPUT_PULLUP needed!
//   PA4  (A2)   input    button slower     ┘ (the buttons do not bounce in the simulator)
//
// analogWrite(pin, value): value 0 … 255 (8 bits), PWM frequency 1 kHz (STM32duino default).
//   Duty cycle = value / 255, e.g. 77 → 30 %.

const uint32_t PIN_MOTOR     = PB4;
const uint32_t PIN_LAMPE     = PA6;
const uint32_t PIN_START     = PA7;
const uint32_t PIN_STOP      = PA0;
const uint32_t PIN_SCHNELLER = PA1;
const uint32_t PIN_LANGSAMER = PA4;

int soll = 0;          // desired duty cycle in % (0 … 100)
int ist = 0;           // output duty cycle in % (stage 4/5: slowly approaches soll)
uint32_t letzterSchritt = 0;

void pwmStarten() {
  pinMode(PIN_MOTOR, OUTPUT);
  digitalWrite(PIN_MOTOR, LOW);
}
void motorSchreiben(int prozent) {
  analogWrite(PIN_MOTOR, prozent * 255 / 100);  // 0 … 255
}

// Button: true exactly when pressed (falling edge, pressed = LOW)
int alt[4] = {HIGH, HIGH, HIGH, HIGH};
bool gedrueckt(int nr, uint32_t pin) {
  int jetzt = digitalRead(pin);
  bool flanke = (alt[nr] == HIGH && jetzt == LOW);
  alt[nr] = jetzt;
  return flanke;
}

void setup() {
  pinMode(PIN_LAMPE, OUTPUT);
  digitalWrite(PIN_LAMPE, LOW);
  pinMode(PIN_START, INPUT_PULLUP);
  pinMode(PIN_STOP, INPUT_PULLUP);
  pinMode(PIN_SCHNELLER, INPUT_PULLUP);
  pinMode(PIN_LANGSAMER, INPUT_PULLUP);
  pwmStarten();
}

void loop() {
  if (gedrueckt(0, PIN_START) && soll == 0) soll = 30;
  if (gedrueckt(1, PIN_STOP)) soll = 0;
  if (gedrueckt(2, PIN_SCHNELLER) && soll > 0 && soll < 100) soll += 10;
  if (gedrueckt(3, PIN_LANGSAMER) && soll > 10) soll -= 10;

  if (ist != soll) {
    ist = soll;
    motorSchreiben(ist);
  }

  digitalWrite(PIN_LAMPE, ist > 0 ? HIGH : LOW);   // lamp: motor gets voltage
  delay(10);   // sampling time 10 ms for the buttons (important in the simulator, see note above)
}
