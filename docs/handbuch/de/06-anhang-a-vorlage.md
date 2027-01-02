# Anhang A Vorlage und Startgerüste

## A.1 Die Arbeitsvorlage

So sieht `src/main.cpp` in der Arbeitsvorlage aus. Für eigene Programme änderst du den Kopf und ersetzt den Rest.

Für die Arduino IDE gibt es dieselbe Vorlage als ZIP-Datei **machinula-vorlage-arduino.zip**. Das Programm darin heißt `Blinkly/Blinkly.ino` (ohne die Zeile `#include <Arduino.h>`, die fügt die Arduino IDE selbst ein). Einrichten und Laden: Abschnitt 2.8.

```cpp
#include <Arduino.h>

// =====================================================================================
// Blinkly – Arbeitsvorlage für Machinula
// Board: NUCLEO-C031C6, PlatformIO, Arduino-Framework (STM32duino)
// =====================================================================================
//
// Name:    ____________________     Klasse: ________     Datum: __________
//
// Aufgabe: Die grüne LED LD4 auf dem NUCLEO blinkt: 0,5 s an, 0,5 s aus (1 Hz).
//          Die Konsole zeigt bei jedem Wechsel „LED an“ bzw. „LED aus“.
//
// Pinbelegung (aus Sicht des Mikrocontrollers):
//
//   PA5  (D13)  Ausgang  LED LD4      HIGH = an
//
// So testest du im Simulator Machinula:
//   1. Bauen: oben rechts auf das Häkchen ✓ klicken (PlatformIO: Build).
//   2. Machinula öffnen (Befehlspalette: „Machinula: Simulator öffnen“) – die firmware.elf wird automatisch gefunden.
//   3. Lernsituation „Blinkly“ wählen und ► Start drücken.

// ---------- Pins ----------
const uint32_t PIN_LED = PA5;      // D13, LED LD4

// ---------- Einstellungen ----------
const uint32_t HALBE_PERIODE_MS = 500;   // 0,5 s an, 0,5 s aus

void setup() {
  Serial.begin(9600);              // Konsole (im Simulator: Bereich „Konsole (Serial)“)
  pinMode(PIN_LED, OUTPUT);
  Serial.println("Blinkly startet");
}

void loop() {
  digitalWrite(PIN_LED, HIGH);     // LED an
  Serial.println("LED an");
  delay(HALBE_PERIODE_MS);

  digitalWrite(PIN_LED, LOW);      // LED aus
  Serial.println("LED aus");
  delay(HALBE_PERIODE_MS);
}
```

Und das steht in der `platformio.ini` (normalerweise nicht ändern):

```ini
; Machinula – Arbeitsvorlage (NUCLEO-C031C6, PlatformIO, Arduino/STM32duino)
; Den Ordner boards/ nicht löschen: ältere ststm32-Plattformen kennen das Board sonst nicht.

[env:nucleo_c031c6]
platform = ststm32
board = nucleo_c031c6
framework = arduino

; Pinbelegung des NUCLEO (D0…D15, A0…A5, LED_BUILTIN = PA5)
board_build.mcu = stm32c031c6tx
board_build.variant = STM32C0xx/C031C(4-6)(T-U)
board_build.arduino.variant_h = variant_NUCLEO_C031C6.h
; SERIAL_RX_BUFFER_SIZE: Empfangspuffer der UART, braucht das WLAN-Modul (lib/PinWlan)
build_flags =
    -DSTM32C031xx
    -DSERIAL_RX_BUFFER_SIZE=256

upload_protocol = stlink
debug_tool = stlink
; passt zu Serial.begin(9600) im Sketch
monitor_speed = 9600

; nur für das Codeschloss nötig (Keypad.h), schadet sonst nicht
lib_deps = chris--a/Keypad@^3.1.1
```

## A.2 Startgerüste für die Lernsituationen

Diese Gerüste nehmen dir die Schreibarbeit ab. Die Lücken sind mit TODO markiert. Ganz oben gehört immer `#include <Arduino.h>` hin. Fehlt in einem Gerüst `setup()` oder `loop()`, ergänzt du die Funktion selbst.

### Zu 4.1 Blinkly

```cpp
const int P_LED = PA5;      // D13, grüne LED LD4

void setup() {
  // TODO: P_LED als Ausgang einrichten
}

void loop() {
  // TODO: LED einschalten, warten, ausschalten, warten
}
```

### Zu 4.2 Ampel

```cpp
const int P_ROT   = PA11;
const int P_GELB  = PA1;
const int P_GRUEN = PA6;

void setup() {
  // TODO: alle drei Pins als Ausgänge einrichten
}

void loop() {
  // TODO: die vier Phasen nacheinander
}
```

### Zu 4.3 Ampel mit Kontaktschleife

```cpp
const int P_ROT     = PA11;
const int P_GELB    = PA1;
const int P_GRUEN   = PA6;
const int P_SCHLEIFE = PA7;   // HIGH = Auto steht auf der Schleife

void setup() {
  pinMode(P_SCHLEIFE, INPUT_PULLDOWN);
  // TODO: Lampen als Ausgänge, Ruhezustand Rot
}

void loop() {
  // TODO 1. warten, bis ein Auto kommt
  // TODO 2. ein Ampelzyklus
  // TODO 3. warten, bis das Auto weg ist
}
```

### Zu 4.4 Ampel mit Kontaktschleife und 7-Segment-Anzeige

```cpp
unsigned char ziffern[10] = {
  0x3F,   // 0
  0x06,   // 1
  // TODO: 2 … 9
};

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();   // Takt für Port B einschalten
  GPIOB->MODER = 0x1555;          // PB0 … PB6 als Ausgänge
  // TODO: Rest wie bei „Ampel mit Kontaktschleife“
}

void loop() {
  GPIOB->ODR = ziffern[0];        // Ziffer 0 anzeigen
  // TODO: Countdown
}
```

### Zu 4.5 Besucherzähler mit Taster

```cpp
const int P_TASTER = PA7;     // gegen GND: gedrückt = LOW
const int P_RESET  = PA0;     // gegen GND: gedrückt = LOW
const int P_FREI   = PA6;
const int P_VOLL   = PA11;
unsigned char ziffern[10] = { /* TODO: Bitmuster aus Lernsituation 4.4 */ };

volatile int besucher = 0;

static HardwareTimer stoppuhr = HardwareTimer(TIM3);   // ab Stufe 3

void setup() {
  __HAL_RCC_GPIOB_CLK_ENABLE();
  GPIOB->MODER = 0x1555;      // PB0 … PB6 als Ausgänge
  pinMode(P_TASTER, INPUT_PULLUP);
  pinMode(P_RESET, INPUT_PULLUP);
  // TODO: Lampen als Ausgänge
}

void loop() {
  // TODO: Taster auswerten, Anzeige und Lampen setzen
}
```

### Zu 4.6 Schrittmotor mit H-Brücke

```cpp
const int P_IN1 = D3;    // PB3  H-Brücke A
const int P_IN2 = D5;    // PB4
const int P_IN3 = D6;    // PB5  H-Brücke B
const int P_IN4 = D10;   // PB0

void setzeSpulen(int a1, int a2, int b1, int b2) {
  // TODO: die vier Ausgänge setzen
}

void setup() {
  Serial.begin(9600);
  // TODO: alle vier Pins als Ausgänge
}

void loop() {
  // TODO: Schrittfolge
}
```

### Zu 4.7 Codeschloss mit Matrixtastatur

```cpp
const int P_GRUEN = D10;   // PB0
const int P_ROT   = D11;   // PA7
const int P_TUER  = D12;   // PA6

int zeilen[4]  = {D9, D8, D7, D6};   // R1…R4: PC7, PA9, PA15, PB5
int spalten[4] = {D5, D4, D3, D2};   // C1…C4: PB4, PB10, PB3, PA10

// Tasten zeilenweise: Index = Zeile · 4 + Spalte
char tasten[16] = {'1', '2', '3', 'A',
                   '4', '5', '6', 'B',
                   '7', '8', '9', 'C',
                   '*', '0', '#', 'D'};
String eingabe = "";

char leseTaste() {
  // TODO: liefert die gedrückte Taste oder 0
  return 0;
}

void setup() {
  Serial.begin(9600);
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
  for (int i = 0; i < 4; i++) {
    pinMode(zeilen[i], INPUT_PULLUP);
    pinMode(spalten[i], INPUT);
  }
}

void loop() {
  char taste = leseTaste();
  // TODO: Taste auswerten
  delay(20);
}
```

### Zu 4.8 Bahnübergang mit Zug

```cpp
const int P_LAMPE_LINKS  = PA1;
const int P_LAMPE_RECHTS = PA6;
const int P_SCHRANKE     = PA11;   // HIGH = senken
const int P_KONTAKT_EIN  = PA7;
const int P_KONTAKT_AUS  = PA0;
const int P_UNTEN        = PA4;
const int P_OBEN         = PB1;

static HardwareTimer blinkTimer = HardwareTimer(TIM3);
volatile bool halbeSekunde = false;

void isr_HalbeSekunde() {
  halbeSekunde = true;
}

void setup() {
  // TODO: Ein- und Ausgänge einrichten
  // TODO: Vorteiler und Überlauf für 0,5 s einstellen
  blinkTimer.attachInterrupt(isr_HalbeSekunde);
  blinkTimer.resume();
}

void loop() {
  // TODO
}
```

### Zu 4.9 Drehzahlmessung mit Capture-Compare

```cpp
const int P_LICHTSCHRANKE = PB4;       // D5, TIM3 Kanal 1

static HardwareTimer messTimer = HardwareTimer(TIM3);
volatile int captureAlt = 0;
volatile int captureNeu = 0;

void isr_Drehzahl() {
  captureAlt = captureNeu;
  captureNeu = messTimer.getCaptureCompare(1);
}

void setup() {
  Serial.begin(9600);
  messTimer.setPrescaleFactor(4800);   // 10 kHz
  messTimer.setOverflow(65536);        // volle 16 Bit
  messTimer.setMode(1, TIMER_INPUT_CAPTURE_RISING, P_LICHTSCHRANKE);
  messTimer.attachInterrupt(1, isr_Drehzahl);
  messTimer.resume();
}

void loop() {
  // TODO: Differenz bilden, Drehzahl berechnen, ausgeben
  delay(500);
}
```

### Zu 4.10 Flaschen-Förderband mit Zähler

```cpp
const int P_START         = PA10;  // D2, gegen GND
const int P_LICHTSCHRANKE = PA4;   // A2, LOW = Flasche
const int P_DREHGEBER     = PA6;   // D12, TIM3 Kanal 1
const int P_MOTOR         = PA9;   // D8
const int P_WARN          = PA15;  // D7

volatile int  flaschenAnzahl = 0;
volatile int  sollmenge = 0;
volatile bool startAnforderung = false;
unsigned char ziffern[10] = { /* TODO: Bitmuster aus Lernsituation 4.4 */ };

static HardwareTimer timerBlink   = HardwareTimer(TIM14);
static HardwareTimer timerCapture = HardwareTimer(TIM3);
static HardwareTimer stoppuhr     = HardwareTimer(TIM16);

void isr_Start()   { /* TODO */ }
void isr_Flasche() { /* TODO */ }
void isr_Blink()   { /* TODO */ }
void isr_Capture() { /* TODO */ }
```

### Zu 4.11 Markise mit Windwächter

```cpp
const int P_TASTER    = PA10;  // D2, gegen GND
const int P_ENDLAGE   = PA4;   // A2, HIGH = ganz eingefahren
const int P_WIND      = PC7;   // D9, TIM3 Kanal 2
const int P_AUSFAHREN = PA9;   // D8
const int P_EINFAHREN = PA1;   // A1
const int P_WARN      = PA15;  // D7

#define STOPP     0
#define AUSFAHREN 1
#define EINFAHREN 2

unsigned char ziffern[10] = { /* TODO: Bitmuster aus Lernsituation 4.4 */ };

static HardwareTimer timerBlink = HardwareTimer(TIM14);
static HardwareTimer timerWind  = HardwareTimer(TIM3);
static HardwareTimer stoppuhr   = HardwareTimer(TIM16);   // zum Entprellen

void fahreMotor(int richtung) { /* TODO */ }
void isr_Taster()      { /* TODO */ }
void isr_Endschalter() { /* TODO */ }
void isr_Blink()       { /* TODO */ }
void isr_Wind()        { /* TODO */ }
```

### Zu 4.12 Servomotor

```cpp
const int P_SERVO = D9;            // PC7

int winkelZuWert(int winkel) {
  // TODO: Winkel → Pulsbreite → Tastgrad → Wert 0 … 65535
  return 0;
}

void setup() {
  analogWriteFrequency(50);        // 50 Hz → Periodendauer 20 ms
  analogWriteResolution(16);       // Werte 0 … 65535
}

void loop() {
  // TODO: Winkel verändern und ausgeben
}
```

### Zu 4.13 Schranke mit Servo

```cpp
const int P_SERVO = D9;            // PC7
const int OBEN  = 0;               // TODO: Wert für 1,0 ms
const int UNTEN = 0;               // TODO: Wert für 2,0 ms

void setup() {
  Serial.begin(9600);
  analogWriteFrequency(50);
  analogWriteResolution(16);
}

void loop() {
  // TODO
}
```

### Zu 4.14 Flaschen-Förderband

```cpp
const int P_MOTOR     = PB4;   // PWM
const int P_LAMPE     = PA6;
const int P_START     = PA7;   // alle Taster gegen GND
const int P_STOP      = PA0;
const int P_SCHNELLER = PA1;
const int P_LANGSAMER = PA4;

int soll = 0;          // Tastgrad in %

void setup() {
  // TODO: Pins einrichten
  analogWriteFrequency(1000);   // 1 kHz
  analogWriteResolution(8);     // Werte 0 … 255
}

void loop() {
  // TODO: Taster auswerten, Motor und Lampe schalten
  delay(10);
}
```

### Zu 4.15 Wassertank mit Füllstandssensor

```cpp
const int P_SENSOR = A0;           // PA0
const int P_PUMPE  = D12;          // PA6

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);        // Werte 0 … 4095
  pinMode(P_PUMPE, OUTPUT);
}

void loop() {
  int x = analogRead(P_SENSOR);
  // TODO: umrechnen, Pumpe schalten, ausgeben
  delay(20);
}
```

### Zu 4.16 Dämmerungsschalter

```cpp
const int P_SENSOR = A0;           // PA0
const int P_LAMPE  = D12;          // PA6

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);
  pinMode(P_LAMPE, OUTPUT);
}

void loop() {
  int x = analogRead(P_SENSOR);
  // TODO: Lampe schalten
  delay(20);
}
```

### Zu 4.17 Kinosaal mit dimmbarem Licht

```cpp
const int P_FILM  = D2;         // PA10, Taster „Film ab“
const int P_LICHT = D3;         // PB3, Taster „Licht an“
const int P_DAC   = D13;        // PA5, D/A-Wandler

int x = 4095;                   // Ausgabewert, 4095 = volle Helligkeit

void setup() {
  // TODO: beide Taster als Eingänge mit Pull-up einrichten
  analogWriteResolution(12);    // Werte 0 … 4095
  analogWrite(P_DAC, x);        // Licht an
}

void loop() {
  // TODO: Taster abfragen, Licht dimmen
  delay(20);
}
```

### Zu 4.18 Zutritt mit RFID-Karte

```cpp
const int P_RX    = PB7;       // D0
const int P_TX    = PB6;       // D1
const int P_GRUEN = D10;       // PB0
const int P_ROT   = D11;       // PA7
const int P_TUER  = D12;       // PA6

Uart Serial1(P_RX, P_TX);
String telegramm = "";

void setup() {
  Serial.begin(9600);          // Konsole
  Serial1.begin(9600);         // RFID-Leser
  pinMode(P_GRUEN, OUTPUT);
  pinMode(P_ROT, OUTPUT);
  pinMode(P_TUER, OUTPUT);
}

void loop() {
  if (Serial1.available()) {
    char zeichen = Serial1.read();
    // TODO: Zeichen auswerten
  } else {
    delay(10);
  }
}
```

### Zu 4.19 Wetterstation mit MQTT

Die Einrichtung ist hier etwas länger, aber komplett fertig. Du programmierst darunter weiter. Die Teile, die schon fertig sind, stehen genauso in der Musterlösung (Anhang D.19); im Startgerüst fehlen nur `pruefeMeldung()`, der Teil „mit dem Broker verbinden“ in `verbinde()` und das Veröffentlichen in `messeUndSende()`.

```cpp
// wird für jede angekommene Zeile aufgerufen
void pruefeMeldung(String zeile) {
  // TODO (Stufe 4)
}

void verbinde() {
  sendeBefehl("AT");
  sendeBefehl("AT+CWMODE=1");                            // in ein WLAN einbuchen
  sendeBefehl("AT+CWJAP=\"Schule\",\"geheim\"");         // Name, Passwort
  // TODO: mit dem Broker verbinden
}

// in messeUndSende() nach dem Messen:
  // TODO: Werte veröffentlichen, zehntelText() macht daraus Text
```

Die wichtigsten AT-Befehle:

```cpp
// Wichtige AT-Befehle (LinkID immer 0):
// AT+MQTTUSERCFG=0,1,"<Client-ID>","","",0,0,""
// AT+MQTTCONNCFG=0,<Keepalive>,0,"<Will-Topic>","<Will-Nachricht>",<QoS>,<Retain>
// AT+MQTTCONN=0,"192.168.1.10",1883,1
// AT+MQTTPUB=0,"<Topic>","<Nachricht>",<QoS>,<Retain>
// AT+MQTTSUB=0,"<Topic>",<QoS>
// ankommende Nachricht: +MQTTSUBRECV:0,"<Topic>",<Länge>,<Nachricht>
```

### Zu 4.20 Meldeleuchten mit Schieberegister

```cpp
#include <SPI.h>

const int P_RCLK       = D10;  // PB0, Übernahme
const int P_STOERUNG   = D2;   // PA10, Taster gegen GND
const int P_QUITTIEREN = D3;   // PB3, Taster gegen GND

void sende(unsigned char bitmuster) {
  // TODO
}

void setup() {
  pinMode(P_RCLK, OUTPUT);
  pinMode(P_STOERUNG, INPUT_PULLUP);
  pinMode(P_QUITTIEREN, INPUT_PULLUP);
  SPI.setMOSI(D11);
  SPI.setMISO(D12);
  SPI.setSCLK(D13);
  SPI.begin();
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
}

void loop() {
  // TODO
  delay(20);
}
```

### Zu 4.21 Ampel über I2C-Portexpander

```cpp
#include <Wire.h>

const int ADRESSE = 0x20;
// LED leuchtet bei Bit = 0:
const int ROT     = 0b11111110;
const int ROTGELB = 0b11111100;
const int GRUEN   = 0b11111011;
const int GELB    = 0b11111101;

void schreibe(int bitmuster) {
  // TODO
}

void setup() {
  Serial.begin(9600);
  Wire.setSCL(PB8);      // D15
  Wire.setSDA(PB9);      // D14
  Wire.begin();
  Wire.setClock(100000);
}

void loop() {
  // TODO
  delay(20);
}
```
