# Appendix B Reference

## B.1 Pin overview of the NUCLEO-C031C6

In the program you can use both names, for example PA5 or D13.

Table: Arduino names and pins

| Arduino | Pin | Arduino | Pin | Arduino | Pin | Arduino | Pin |
|---|---|---|---|---|---|---|---|
| **D0** | PB7 | D5 | PB4 | D10 | PB0 | A0 | PA0 |
| **D1** | PB6 | D6 | PB5 | D11 | PA7 | A1 | PA1 |
| **D2** | PA10 | D7 | PA15 | D12 | PA6 | A2 | PA4 |
| **D3** | PB3 | D8 | PA9 | D13 | PA5 | A3 | PB1 |
| **D4** | PB10 | D9 | PC7 | D14 | PB9 | A4 | PA11 |
|  |  |  |  | D15 | PB8 |  |  |

::: achtung Do not use these pins

**PA2 and PA3** are the connection to the PC (console). **PA13 and PA14** belong to the programming interface.

:::

PWM with `analogWrite` works best at **D3, D5, D6, D9, D10 and D11**. D3 and D10, D7 and D11, and D6 and D9 each share one timer channel. Use only one pin of each pair for PWM.

## B.2 Important commands

Table: Command overview

| Command | Effect |
|---|---|
| `pinMode(pin, OUTPUT)` | pin becomes an output |
| `pinMode(pin, INPUT_PULLUP)` | pin becomes an input with pull-up (for buttons to GND) |
| `pinMode(pin, INPUT_PULLDOWN)` | pin becomes an input with pull-down |
| `digitalWrite(pin, HIGH)` | switch output on (LOW = switch off) |
| `digitalRead(pin)` | read input, returns HIGH or LOW |
| `delay(ms)` | wait, in milliseconds |
| `Serial.begin(9600)` | switch on the console |
| `Serial.println(x)` | print a value on the console, with a new line |
| `Serial.read()` | read one character from the console, −1 = there is none |
| `analogReadResolution(12)` | resolution of the A/D converter: 12 bits (0 … 4095) |
| `analogRead(pin)` | read a voltage as a number |
| `analogWriteFrequency(f)` | PWM frequency in Hz (default 1000) |
| `analogWriteResolution(n)` | resolution for analogWrite in bits (default 8, i.e. 0 … 255) |
| `analogWrite(pin, wert)` | output PWM; an RC circuit turns it into a voltage (Chapter 4.17) |
| `map(x, a, b, c, d)` | converts x from the range a … b to the range c … d |
| `pulseIn(pin, HIGH)` | measure the pulse length in µs. With STM32duino only correct on pins with number 0 … 7, e.g. D6 (PB5) or D10 (PB0), not on D7 (PA15) or D8 (PA9). |
| `attachInterrupt(digitalPinToInterrupt(pin), isr, FALLING)` | call the function isr on a falling edge (also RISING, CHANGE) |
| `setPrescaleFactor(v)`**,** `setOverflow(n)` | set the timer: prescaler and overflow |
| `setCount(0)`**,** `getCount()` | set and read the counter value of the timer (stopwatch) |
| `GPIOB->ODR = x` | output the whole port B at once |
| `GPIOD->IDR` | read the whole port D at once |

## B.3 How to make your program run fast in Machinula

1. Add a short pause at the end of `loop()`, e.g. `delay(10)`. The simulator skips waiting times, but not constant measuring and calculating.
2. Wait with `delay()` or a timer, never with counting loops (Chapter 2.9 explains why).
3. `analogRead()` takes about 0.3 ms. Measuring every 20 ms is enough.
4. Do not print something on the console in every pass: at 9600 baud, one character takes about 1 ms.
5. Only use the pins of the scenario.

## B.4 EEPROM, watchdog and restart

### Storing values permanently

The controller has no EEPROM of its own. The library `EEPROM.h` uses the last 2 KB of the flash memory instead. The example counts how often the program was started. Press ⟲ Reset and ► Start several times: the counter goes on.

```cpp
#include <EEPROM.h>
void setup() {
  Serial.begin(9600);
  uint8_t starts = EEPROM.read(0) + 1;  // empty memory: 255 + 1 = 0
  EEPROM.write(0, starts);
  Serial.println(starts);
}
void loop() {}
```

::: tipp Tip

`EEPROM.write()` always erases and writes the whole 2 KB. This takes about 44 ms, and your program stands still for that time. Besides, a flash page only withstands about 10,000 erase cycles. So only store a value when it has changed, and never in every pass of `loop()`.

In Machinula, the values survive ⟲ Reset. When you load a program again, the memory is empty.

:::

### Watchdog and restart

The watchdog restarts the controller if the program does not report for too long. `IWatchdog.begin(2000000);` in `setup()` sets 2 s (given in µs), `IWatchdog.reload();` in `loop()` is the report. It needs `#include <IWatchdog.h>`. With `NVIC_SystemReset();`, a program restarts itself. In Machinula, time goes on meanwhile and the output on the console stays. If you point at the status badge, you see when the last restart happened.

## B.5 Clock and deep sleep

### Saving power in deep sleep

Battery-powered devices sleep most of the time. The libraries `STM32duino Low Power` and `STM32duino RTC` do this; you need both. In PlatformIO, you add them to `platformio.ini` under `lib_deps`, in the Arduino IDE you install them in the library manager. In the example, the LED flashes briefly, then the controller sleeps for 2 s. The built-in clock (RTC) wakes it up.

```cpp
#include <STM32LowPower.h>
void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  LowPower.begin();
}
void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(200);
  digitalWrite(LED_BUILTIN, LOW);
  LowPower.deepSleep(2000);  // time in ms
}
```

While the controller is asleep, the badge says “☾ Sleeping”. Time goes on, but `millis()`, timers, PWM and the serial interface stand still. A button wakes it with `LowPower.attachInterruptWakeup(D11, taster, FALLING, DEEP_SLEEP_MODE);`.

::: tipp Tip

Call `Serial.flush();` before sleeping so that the last characters are still sent.

In Standby mode, the controller sleeps even deeper. It loses its variables, and the pins are released. After waking up, the program starts again with `setup()`.

:::

### Time and date

The built-in clock counts the time and date, even in deep sleep. You get it with `STM32RTC &uhr = STM32RTC::getInstance();`, set it with `uhr.begin();` and `uhr.setTime(8, 30, 0);`, and read it with `uhr.getHours()`. If the program restarts itself, the time is kept; ⟲ Reset in Machinula sets it back.
