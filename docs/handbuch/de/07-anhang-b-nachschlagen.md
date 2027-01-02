# Anhang B Nachschlagen

## B.1 Pinübersicht des NUCLEO-C031C6

Im Programm kannst du beide Namen benutzen, zum Beispiel PA5 oder D13.

Tabelle: Arduino-Namen und Pins

| Arduino | Pin | Arduino | Pin | Arduino | Pin | Arduino | Pin |
|---|---|---|---|---|---|---|---|
| **D0** | PB7 | D5 | PB4 | D10 | PB0 | A0 | PA0 |
| **D1** | PB6 | D6 | PB5 | D11 | PA7 | A1 | PA1 |
| **D2** | PA10 | D7 | PA15 | D12 | PA6 | A2 | PA4 |
| **D3** | PB3 | D8 | PA9 | D13 | PA5 | A3 | PB1 |
| **D4** | PB10 | D9 | PC7 | D14 | PB9 | A4 | PA11 |
|  |  |  |  | D15 | PB8 |  |  |

::: achtung Diese Pins nicht benutzen

**PA2 und PA3** sind die Verbindung zum PC (Konsole). **PA13 und PA14** gehören zum Programmieranschluss.

:::

PWM mit `analogWrite` funktioniert am besten an **D3, D5, D6, D9, D10 und D11**. D3 und D10, D7 und D11 sowie D6 und D9 teilen sich je einen Timer-Kanal. Benutze von jedem Paar nur einen Pin für PWM.

## B.2 Wichtige Befehle

Tabelle: Befehlsübersicht

| Befehl | Wirkung |
|---|---|
| `pinMode(pin, OUTPUT)` | Pin wird Ausgang |
| `pinMode(pin, INPUT_PULLUP)` | Pin wird Eingang mit Pull-up (für Taster gegen GND) |
| `pinMode(pin, INPUT_PULLDOWN)` | Pin wird Eingang mit Pull-down |
| `digitalWrite(pin, HIGH)` | Ausgang einschalten (LOW = ausschalten) |
| `digitalRead(pin)` | Eingang lesen, liefert HIGH oder LOW |
| `delay(ms)` | warten, in Millisekunden |
| `Serial.begin(9600)` | Konsole einschalten |
| `Serial.println(x)` | Wert auf der Konsole ausgeben, mit neuer Zeile |
| `Serial.read()` | ein Zeichen aus der Konsole lesen, −1 = es ist keins da |
| `analogReadResolution(12)` | Auflösung des A/D-Wandlers: 12 Bit (0 … 4095) |
| `analogRead(pin)` | Spannung als Zahl einlesen |
| `analogWriteFrequency(f)` | PWM-Frequenz in Hz (voreingestellt 1000) |
| `analogWriteResolution(n)` | Auflösung für analogWrite in Bit (voreingestellt 8, also 0 … 255) |
| `analogWrite(pin, wert)` | PWM ausgeben; ein RC-Glied macht daraus eine Spannung (Kapitel 4.17) |
| `map(x, a, b, c, d)` | rechnet x vom Bereich a … b in den Bereich c … d um |
| `pulseIn(pin, HIGH)` | Pulslänge in µs messen. Mit STM32duino nur an Pins mit Nummer 0 … 7 richtig, z. B. D6 (PB5) oder D10 (PB0), nicht an D7 (PA15) oder D8 (PA9). |
| `attachInterrupt(digitalPinToInterrupt(pin), isr, FALLING)` | Funktion isr bei fallender Flanke aufrufen (auch RISING, CHANGE) |
| `setPrescaleFactor(v)`**,** `setOverflow(n)` | Timer einstellen: Vorteiler und Überlauf |
| `setCount(0)`**,** `getCount()` | Zählerstand des Timers setzen und lesen (Stoppuhr) |
| `GPIOB->ODR = x` | ganzen Port B auf einmal ausgeben |
| `GPIOD->IDR` | ganzen Port D auf einmal einlesen |

## B.3 Damit dein Programm in Machinula flott läuft

1. Am Ende von `loop()` eine kurze Pause einbauen, z. B. `delay(10)`. Wartezeiten überspringt der Simulator, dauerndes Messen und Rechnen nicht.
2. Mit `delay()` oder einem Timer warten, nie mit Zählschleifen (warum, steht in Kapitel 2.9).
3. `analogRead()` braucht etwa 0,3 ms. Alle 20 ms zu messen reicht.
4. Nicht in jedem Durchlauf etwas auf der Konsole ausgeben: Ein Zeichen dauert bei 9600 Baud etwa 1 ms.
5. Nur die Pins der jeweiligen Lernsituation benutzen.

## B.4 EEPROM, Watchdog und Neustart

### Werte dauerhaft speichern

Der Controller hat kein eigenes EEPROM. Die Bibliothek `EEPROM.h` benutzt dafür die letzten 2 KB des Flash-Speichers. Das Beispiel zählt, wie oft das Programm gestartet wurde. Drücke mehrmals ⟲ Reset und ► Start: Der Zähler läuft weiter.

```cpp
#include <EEPROM.h>
void setup() {
  Serial.begin(9600);
  uint8_t starts = EEPROM.read(0) + 1;  // leerer Speicher: 255 + 1 = 0
  EEPROM.write(0, starts);
  Serial.println(starts);
}
void loop() {}
```

::: tipp Tipp

`EEPROM.write()` löscht und schreibt immer die ganzen 2 KB. Das dauert rund 44 ms, so lange steht dein Programm still. Eine Flash-Seite hält außerdem nur etwa 10 000 Löschvorgänge aus. Speichere deshalb nur, wenn sich ein Wert geändert hat, und nie in jedem Durchlauf von `loop()`.

In Machinula bleiben die Werte bei ⟲ Reset erhalten. Lädst du ein Programm neu, ist der Speicher wieder leer.

:::

### Watchdog und Neustart

Der Watchdog startet den Controller neu, wenn sich das Programm zu lange nicht meldet. `IWatchdog.begin(2000000);` in `setup()` stellt 2 s ein (Angabe in µs), `IWatchdog.reload();` in `loop()` ist die Meldung. Dazu gehört `#include <IWatchdog.h>`. Mit `NVIC_SystemReset();` startet sich ein Programm selbst neu. In Machinula läuft die Zeit dabei weiter, und die Ausgaben auf der Konsole bleiben stehen. Zeigst du auf die Statusplakette, siehst du den Zeitpunkt des letzten Neustarts.

## B.5 Uhr und Tiefschlaf

### Strom sparen im Tiefschlaf

Geräte mit Batterie schlafen die meiste Zeit. Dafür gibt es die Bibliotheken `STM32duino Low Power` und `STM32duino RTC`; du brauchst beide. In PlatformIO trägst du sie in der `platformio.ini` unter `lib_deps` ein, in der Arduino IDE installierst du sie im Bibliotheksverwalter. Im Beispiel blinkt die LED kurz, dann schläft der Controller 2 s. Die eingebaute Uhr (RTC) weckt ihn.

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
  LowPower.deepSleep(2000);  // Zeit in ms
}
```

Solange der Controller schläft, steht in der Plakette „☾ Schläft“. Die Zeit läuft weiter, aber `millis()`, Timer, PWM und die serielle Schnittstelle stehen still. Ein Taster weckt mit `LowPower.attachInterruptWakeup(D11, taster, FALLING, DEEP_SLEEP_MODE);`.

::: tipp Tipp

Rufe vor dem Schlafen `Serial.flush();` auf, damit die letzten Zeichen noch gesendet werden.

Im Modus Standby schläft der Controller noch tiefer. Dabei verliert er seine Variablen, und die Pins sind frei. Nach dem Wecken beginnt das Programm wieder bei `setup()`.

:::

### Uhrzeit und Datum

Die eingebaute Uhr zählt Uhrzeit und Datum, auch im Tiefschlaf. Mit `STM32RTC &uhr = STM32RTC::getInstance();` holst du sie dir, mit `uhr.begin();` und `uhr.setTime(8, 30, 0);` stellst du sie, mit `uhr.getHours()` liest du sie ab. Startet sich das Programm selbst neu, bleibt die Uhrzeit erhalten; ⟲ Reset in Machinula stellt sie zurück.
