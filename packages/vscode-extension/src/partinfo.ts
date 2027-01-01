/**
 * Bauteilbeschreibungen im Versuchsaufbau (seit 0.18.0): eigenes Fenster (Webview-Panel neben dem Aufbau, wird für
 * jedes Bauteil wiederverwendet; lässt sich in VS Code in ein neues Fenster ziehen). Je Bauteil: Bild mit beschrifteten
 * Anschlüssen, Daten, Funktionsweise, Anschließen, Bedienung in Machinula und ein kurzes STM32duino-Beispiel.
 * Dieselben Texte gehen ins Handbuch (gemeinsame Quelle PART_DOCS).
 * Jeder Beispielcode ist mit PlatformIO + STM32duino-Core 3.1.0 gebaut und in Machinula mit dem Bauteil geprüft
 * (test/partinfo-code.test.ts, ELF-Dateien unter test/fixtures/partinfo/).
 */
import { partThumb } from './aufbau-parts.ts';
import { innen } from './aufbau-parts-logik.ts';
import { LOGIK_TYPES } from './scenes/logik.ts';
import { SCROLL_KEEP_JS, T, codeT, getLang } from './i18n.ts';
import { PART_NAMES, PART_PINS, type PartType } from './scenes/aufbau-model.ts';

export interface PartDoc {
  /** ein Satz: was ist das? */
  kurz: string;
  /** Anschlüsse: Name wie in PART_PINS, Erklärung */
  pins: Array<[string, string]>;
  /** Daten und Datenblatt-Eckwerte */
  daten: string[];
  /** Funktionsweise (Absätze) */
  funktion: string[];
  /** Anschließen: Eingang/Ausgang, Pegel, Polung */
  anschluss: string[];
  /** Bedienung in Machinula und was die Simulation vereinfacht */
  machinula: string[];
  /** Worauf man achten muss: Unterschiede zwischen echtem Bauteil und Machinula, Fallen beim Programmieren (seit 0.22.0) */
  besonderheiten?: string[];
  /** Beispielcode (STM32duino), Pins als Konstanten */
  code: string;
}

export const PART_DOCS: Record<PartType, PartDoc> = {
  widerstand: {
    kurz: 'Ein Widerstand begrenzt den Strom. Er hat keine Polung.',
    pins: [['1', 'Anschluss 1'], ['2', 'Anschluss 2 – beide Seiten sind gleich']],
    daten: ['Wert in Ohm (Ω), am Gehäuse als Farbringe: 220 Ω = rot-rot-braun, 10 kΩ = braun-schwarz-orange', 'Belastbarkeit üblicher Bauform: 0,25 W', 'Ohmsches Gesetz: U = R · I'],
    funktion: ['Am Widerstand fällt die Spannung U = R · I ab. In Reihe mit einer LED begrenzt er den Strom (Vorwiderstand). Zwei Widerstände in Reihe teilen eine Spannung (Spannungsteiler).',
      'Als Pull-up (z. B. 10 kΩ nach 3,3 V) oder Pull-down (nach GND) gibt ein Widerstand einem offenen Eingang einen festen Pegel.'],
    anschluss: ['Vorwiderstand: Ausgang → Widerstand → LED → GND.', 'Pull-up: Eingang → Widerstand → 3V3, Taster vom Eingang nach GND.'],
    machinula: ['Wert beim Bearbeiten im Kontextmenü (Rechtsklick) oder über „Eigenschaften …“ einstellen; die Farbringe passen sich an.', 'Machinula rechnet Ströme und Spannungen mit dem Wert; beim Stromfluss zeigen gelbe Punkte die Richtung.'],
    code: `const uint32_t LED1 = D7;      // Ausgang → 220 Ω → LED → GND

void setup() {
  pinMode(LED1, OUTPUT);
  digitalWrite(LED1, HIGH);       // LED an: I = (3,3 V - 1,9 V) / 220 Ω ≈ 6 mA
}

void loop() {
}
`,
  },
  'rgb-led': {
    kurz: 'In der RGB-LED stecken drei LEDs (rot, grün, blau) mit gemeinsamer Kathode. Gemischt ergeben sie viele Farben.',
    pins: [['R', 'Anode rot – über einen Vorwiderstand an einen PWM-Ausgang'], ['G', 'Anode grün – über einen Vorwiderstand'], ['B', 'Anode blau – über einen Vorwiderstand'], ['K', 'gemeinsame Kathode (längstes Bein) – an GND']],
    daten: ['Durchlassspannung rot etwa 1,9 V, grün und blau etwa 2,9 V', 'je Farbe höchstens 20 mA; Vorwiderstände z. B. 220 Ω (rot) und 100 Ω (grün, blau)'],
    funktion: ['Jede Farbe ist eine eigene LED. Mit PWM (analogWrite) stellt man die Helligkeit jeder Farbe ein; das Auge mischt die Farben: rot + grün = gelb, alle drei = weiß.'],
    anschluss: ['R, G, B je über einen Vorwiderstand an einen PWM-fähigen Pin (D3, D5, D6, D9, D10, D11), K an GND.'],
    machinula: ['Die LED leuchtet in der gemischten Farbe; die Helligkeit folgt dem Tastgrad der PWM.', 'Fehlende Vorwiderstände meldet die Prüfung des Aufbaus.'],
    besonderheiten: ['Jede Farbe braucht einen eigenen Timer-Kanal. Nicht zusammen für PWM verwenden: D3 und D10, D7 und D11, D6 und D9. Sie teilen sich je einen Kanal, ihre Helligkeit lässt sich nicht getrennt einstellen.'],
    code: `const uint32_t ROT = D3;        // je über einen Vorwiderstand an PWM-Pins
const uint32_t GRUEN = D5;
const uint32_t BLAU = D6;

void setup() {
  pinMode(ROT, OUTPUT);
  pinMode(GRUEN, OUTPUT);
  pinMode(BLAU, OUTPUT);
}

void loop() {
  analogWrite(ROT, 255); analogWrite(GRUEN, 0);   analogWrite(BLAU, 0);   // rot
  delay(1000);
  analogWrite(ROT, 255); analogWrite(GRUEN, 128); analogWrite(BLAU, 0);   // orange
  delay(1000);
  analogWrite(ROT, 0);   analogWrite(GRUEN, 0);   analogWrite(BLAU, 255); // blau
  delay(1000);
}
`,
  },
  schalter: {
    kurz: 'Ein Schiebeschalter (Umschalter) verbindet den mittleren Anschluss entweder mit dem linken oder mit dem rechten.',
    pins: [['1', 'Kontakt links'], ['2', 'Mitte – gemeinsamer Kontakt, z. B. zum Eingang'], ['3', 'Kontakt rechts']],
    daten: ['Umschalter (1 × UM), bleibt in seiner Stellung stehen', 'Schaltet kleine Ströme bis etwa 0,3 A'],
    funktion: ['Anders als ein Taster bleibt der Schalter in der Stellung, in die man ihn schiebt: In der einen Stellung ist die Mitte (2) mit 1 verbunden, in der anderen mit 3.'],
    anschluss: ['Mitte an einen Eingang, ein Außenkontakt an GND, den anderen frei lassen; im Sketch INPUT_PULLUP. Dann liest der Eingang LOW in der einen und HIGH in der anderen Stellung.'],
    machinula: ['Im Lauf auf den Schalter klicken: Er schiebt um.', 'Startstellung beim Bearbeiten im Kontextmenü.'],
    code: `const uint32_t SW1 = D2;        // Mitte des Schalters, Kontakt 1 an GND
const uint32_t LED1 = D7;

void setup() {
  pinMode(SW1, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(SW1) == LOW) {  // Mitte mit GND verbunden
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
`,
  },
  poti: {
    kurz: 'Ein Potentiometer (Poti) ist ein einstellbarer Spannungsteiler: Der Schleifer greift eine Spannung zwischen den beiden Enden ab.',
    pins: [['1', 'Ende 1 – an GND'], ['S', 'Schleifer – an einen Analogeingang (A0 … A5)'], ['2', 'Ende 2 – an 3V3']],
    daten: ['Gesamtwiderstand z. B. 10 kΩ (zwischen 1 und 2)', 'Drehwinkel etwa 270°, lineare Kennlinie'],
    funktion: ['Am Schleifer liegt eine Spannung zwischen 0 V und 3,3 V, je nach Stellung. Der ADC wandelt sie in eine Zahl 0 … 1023 (10 Bit).'],
    anschluss: ['1 an GND, 2 an 3V3, S an einen Analogeingang. Vertauscht man 1 und 2, dreht sich nur die Richtung um.'],
    machinula: ['Im Lauf den Zeiger auf das Poti setzen und am Regler oder mit − und + drehen. Ziehen nach oben/unten und das Mausrad gehen auch.', 'Startstellung und Widerstand beim Bearbeiten im Kontextmenü.'],
    code: `const uint32_t POTI = A0;       // Schleifer S

void setup() {
  Serial.begin(9600);
}

void loop() {
  int wert = analogRead(POTI);    // 0 ... 1023
  float u = wert * 3.3 / 1023;    // Spannung in V
  Serial.print("Poti: ");
  Serial.print(wert);
  Serial.print("  U = ");
  Serial.println(u);
  delay(500);
}
`,
  },
  verteiler: {
    kurz: 'Der Verteiler ist eine Leiste mit zwei durchgehenden Schienen: − (blau) für GND und + (rot) für die Versorgung.',
    pins: [['-', 'Schiene − (blau): alle Löcher miteinander verbunden – an GND der Platine'], ['+', 'Schiene + (rot): alle Löcher verbunden – an 3V3 (oder 5V)']],
    daten: ['Lochabstand 2,54 mm', 'Länge beim Bearbeiten einstellbar'],
    funktion: ['Alle Löcher einer Schiene sind leitend verbunden. So hat man GND und 3,3 V an vielen Stellen, ohne jeden Draht zur Platine zu ziehen.'],
    anschluss: ['Schiene − einmal mit GND, Schiene + einmal mit 3V3 der Platine verbinden; dann Bauteile an die Schienen.'],
    machinula: ['Drähte rasten im nächsten Loch der Schiene ein. Ist eine benutzte Schiene nicht mit GND bzw. 3V3 verbunden, meldet die Prüfung des Aufbaus einen Hinweis.'],
    code: `const uint32_t LED1 = D7;       // Kathoden beider LEDs an der Schiene −
const uint32_t LED2 = D8;

void setup() {
  pinMode(LED1, OUTPUT);
  pinMode(LED2, OUTPUT);
}

void loop() {
  digitalWrite(LED1, HIGH); digitalWrite(LED2, LOW);
  delay(500);
  digitalWrite(LED1, LOW);  digitalWrite(LED2, HIGH);
  delay(500);
}
`,
  },
  steckbrett: {
    kurz: 'Auf dem Steckbrett (Breadboard) steckt man Bauteile ohne Löten zusammen.',
    pins: [['a … e', 'je Spalte 5 Löcher, untereinander verbunden (obere Hälfte)'], ['f … j', 'je Spalte 5 Löcher, verbunden (untere Hälfte); die Mitte trennt beide Hälften'], ['o+ o− u+ u−', 'Versorgungsschienen oben und unten, je über die ganze Länge verbunden']],
    daten: ['30 Spalten, Lochabstand 2,54 mm', 'Bauteile mit mehreren Beinen (ICs) über die Mittelrinne stecken'],
    funktion: ['Die Löcher sind innen durch Federkontakte verbunden: in einer Spalte a–e (bzw. f–j) und entlang jeder Schiene. Was in dieselbe Spalte gesteckt wird, ist verbunden.'],
    anschluss: ['Schienen mit GND und 3V3 der Platine verbinden. Zwei Beine eines Bauteils nie in dieselbe Spalte stecken – sonst sind sie kurzgeschlossen.'],
    machinula: ['Liegen die Beine eines Bauteils beim Absetzen auf Löchern, steckt es dort (unsichtbare Verbindungen). Alle Löcher liegen auf dem Raster.'],
    code: `const uint32_t LED1 = D7;       // LED und Widerstand auf dem Steckbrett

void setup() {
  pinMode(LED1, OUTPUT);
}

void loop() {
  digitalWrite(LED1, HIGH);
  delay(1000);
  digitalWrite(LED1, LOW);
  delay(1000);
}
`,
  },
  ldr: {
    kurz: 'Ein Fotowiderstand (LDR) ändert seinen Widerstand mit der Helligkeit: hell = klein, dunkel = groß.',
    pins: [['1', 'Anschluss 1 – z. B. an 3V3'], ['2', 'Anschluss 2 – an den Analogeingang und über 10 kΩ an GND']],
    daten: ['hell etwa 1 kΩ, dunkel über 100 kΩ (typischer GL5528)', 'reagiert träge (einige zehn Millisekunden)'],
    funktion: ['Zusammen mit einem festen Widerstand bildet der LDR einen Spannungsteiler. Je heller es ist, desto kleiner sein Widerstand und desto größer die Spannung am Analogeingang.'],
    anschluss: ['3V3 → LDR → Analogeingang → 10 kΩ → GND.'],
    machinula: ['Im Lauf den Zeiger auf den LDR setzen und die Helligkeit (0 … 100 %) am Regler oder mit − und + einstellen. Ziehen nach oben/unten und das Mausrad gehen auch.', 'Startwert beim Bearbeiten im Kontextmenü.'],
    code: `const uint32_t LDR = A1;        // Mitte des Spannungsteilers

void setup() {
  Serial.begin(9600);
}

void loop() {
  int hell = analogRead(LDR);     // groß = hell
  Serial.print("Helligkeit: ");
  Serial.println(hell);
  delay(500);
}
`,
  },
  reed: {
    kurz: 'Ein Reedkontakt schließt, wenn ein Magnet in der Nähe ist – z. B. an Fenstern und Türen.',
    pins: [['1', 'Kontakt 1 – z. B. zum Eingang'], ['2', 'Kontakt 2 – z. B. nach GND']],
    daten: ['Schließer im Glasröhrchen, schaltet ab etwa 10 … 20 mT', 'kleine Ströme bis etwa 0,5 A'],
    funktion: ['Zwei Kontaktzungen aus Eisen werden vom Magnetfeld angezogen und berühren sich. Ohne Magnet sind sie getrennt. Für den Controller verhält sich der Reedkontakt wie ein Taster.'],
    anschluss: ['Eingang ↔ Reedkontakt ↔ GND, im Sketch INPUT_PULLUP: Magnet da = LOW.'],
    machinula: ['Im Lauf auf den Reedkontakt klicken: Der Magnet kommt bzw. geht.', 'Startzustand „Magnet“ beim Bearbeiten im Kontextmenü.'],
    code: `const uint32_t REED = D2;       // Reedkontakt gegen GND
const uint32_t LED1 = D7;

void setup() {
  pinMode(REED, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(REED) == LOW) { // Magnet da
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
`,
  },
  summer: {
    kurz: 'Ein passiver Summer (Piezo) gibt einen Ton aus, wenn er mit einer Rechteckspannung angesteuert wird.',
    pins: [['+', 'Plus – an einen Ausgang'], ['-', 'Minus – an GND']],
    daten: ['passiver Piezo-Summer, am lautesten um 2 … 4 kHz', 'Strom wenige Milliampere'],
    funktion: ['Die Tonhöhe ist die Frequenz der Rechteckspannung. tone(pin, f) erzeugt sie mit einem Timer; noTone(pin) schaltet aus.'],
    anschluss: ['+ an einen Ausgang, − an GND.'],
    machinula: ['Der Summer zeigt Schallwellen, mit dem Zeiger darauf auch die Frequenz in Hz; der Ton ist nicht hörbar.'],
    code: `const uint32_t SUMMER = D8;

void setup() {
}

void loop() {
  tone(SUMMER, 1000);             // 1 kHz
  delay(500);
  noTone(SUMMER);
  delay(500);
}
`,
  },
  servo: {
    kurz: 'Ein Modellbau-Servo dreht seinen Arm auf einen Winkel zwischen 0° und 180°, den ein Pulssignal vorgibt.',
    pins: [['GND', 'Masse (braun)'], ['V+', 'Versorgung 5 V (rot)'], ['PWM', 'Steuersignal (orange) – an einen Ausgang']],
    daten: ['SG90: 4,8 … 6 V, Stellzeit etwa 0,1 s je 60°', 'Signal 50 Hz (alle 20 ms ein Puls): 1 ms ≈ 0°, 1,5 ms ≈ 90°, 2 ms ≈ 180°'],
    funktion: ['Im Servo regelt eine kleine Schaltung den Motor, bis der Arm zur Pulsbreite passt. Die Bibliothek Servo.h erzeugt die Pulse; write(w) stellt den Winkel ein.'],
    anschluss: ['GND an GND, V+ an 5V, PWM an einen Ausgang. Mit 1 kHz-PWM (analogWrite ohne analogWriteFrequency(50)) erkennt der Servo keine Pulse.'],
    machinula: ['Der Arm dreht auf den Winkel; ohne gültiges Signal bleibt er stehen. Fehlt 5 V an V+, meldet die Prüfung des Aufbaus eine Warnung.'],
    code: `#include <Servo.h>

const uint32_t SERVO = D9;
Servo arm;

void setup() {
  arm.attach(SERVO);
}

void loop() {
  arm.write(0);
  delay(1000);
  arm.write(90);
  delay(1000);
  arm.write(180);
  delay(1000);
}
`,
  },
  relais: {
    kurz: 'Ein Relais-Modul schaltet mit einem kleinen Steuersignal einen getrennten Stromkreis, z. B. eine Lampe.',
    pins: [['S', 'Steuereingang – an einen Ausgang'], ['+', 'Versorgung 5 V'], ['-', 'GND']],
    daten: ['Relais SRD-05VDC-SL-C, Spule 5 V, Kontakte bis 10 A', 'Modul mit Transistor und Freilaufdiode; Eingang S HIGH = Relais zieht an'],
    funktion: ['Strom durch die Spule erzeugt ein Magnetfeld, das einen Anker anzieht und den Kontakt umschaltet. Der Controller treibt nur den kleinen Strom für den Transistor des Moduls.'],
    anschluss: ['+ an 5V, − an GND, S an einen Ausgang. An 3,3 V zieht das Relais nicht sicher an.'],
    machinula: ['Das Relais zeigt „an“ und die Lampe leuchtet. Liegt + nicht an 5 V, meldet die Prüfung eine Warnung.'],
    code: `const uint32_t RELAIS = D4;     // Eingang S des Moduls

void setup() {
  pinMode(RELAIS, OUTPUT);
}

void loop() {
  digitalWrite(RELAIS, HIGH);     // Lampe an
  delay(1000);
  digitalWrite(RELAIS, LOW);      // Lampe aus
  delay(1000);
}
`,
  },
  siebenseg: {
    kurz: 'Eine 7-Segment-Anzeige besteht aus 7 LED-Balken (a … g) und einem Punkt (dp), mit denen man Ziffern darstellt.',
    pins: [['a … g', 'Segmente – je über einen Vorwiderstand an einen Ausgang'], ['dp', 'Dezimalpunkt'], ['COM', 'gemeinsamer Anschluss (unten): bei gemeinsamer Kathode an GND'], ['COM2', 'zweiter gemeinsamer Anschluss (oben), innen mit COM verbunden']],
    daten: ['5161AS: gemeinsame Kathode, rot, U_F etwa 1,9 V je Segment', 'je Segment etwa 5 … 10 mA, Vorwiderstand z. B. 330 Ω'],
    funktion: ['Jedes Segment ist eine LED. Für eine Ziffer schaltet man die passenden Segmente ein, z. B. „1“ = b und c, „0“ = a b c d e f.', 'Bei gemeinsamer Anode liegt COM an 3V3 und ein Segment leuchtet bei LOW.'],
    anschluss: ['a … g je über einen Vorwiderstand an einen Ausgang, COM an GND.'],
    machinula: ['Die Segmente leuchten so hell, wie der Strom es ergibt. Farbe und „gemeinsame Anode/Kathode“ beim Bearbeiten im Kontextmenü.'],
    code: `// Segmente a ... g (gemeinsame Kathode, COM an GND)
const uint32_t SEG[7] = {D2, D3, D4, D5, D6, D7, D8};
// Ziffern 0 ... 9: je Zeile a b c d e f g
const int ZIFFER[10][7] = {
  {1,1,1,1,1,1,0}, {0,1,1,0,0,0,0}, {1,1,0,1,1,0,1}, {1,1,1,1,0,0,1}, {0,1,1,0,0,1,1},
  {1,0,1,1,0,1,1}, {1,0,1,1,1,1,1}, {1,1,1,0,0,0,0}, {1,1,1,1,1,1,1}, {1,1,1,1,0,1,1},
};
int z = 0;

void setup() {
  for (int i = 0; i < 7; i++) pinMode(SEG[i], OUTPUT);
}

void loop() {
  for (int i = 0; i < 7; i++) digitalWrite(SEG[i], ZIFFER[z][i]);
  z = (z + 1) % 10;
  delay(1000);
}
`,
  },
  ledbalken: {
    kurz: 'Der LED-Balken enthält 10 einzelne LEDs nebeneinander, z. B. für eine Pegel- oder Füllstandsanzeige.',
    pins: [['A1 … A10', 'Anoden (oben) – je über einen Vorwiderstand an einen Ausgang'], ['K1 … K10', 'Kathoden (unten) – an GND']],
    daten: ['10 LEDs, je etwa 2 V und höchstens 20 mA', 'Vorwiderstand je LED z. B. 220 Ω'],
    funktion: ['Jede LED wird wie eine einzelne LED geschaltet. Schaltet man von links so viele ein, wie ein Messwert groß ist, entsteht eine Balkenanzeige.'],
    anschluss: ['Ai über Vorwiderstand an einen Ausgang, Ki an GND (z. B. Schiene − des Verteilers).'],
    machinula: ['Jede LED leuchtet mit ihrem berechneten Strom. Fehlende Vorwiderstände meldet die Prüfung des Aufbaus.'],
    code: `const uint32_t BALKEN[5] = {D2, D3, D4, D5, D6};   // A1 ... A5
int n = 0;

void setup() {
  for (int i = 0; i < 5; i++) pinMode(BALKEN[i], OUTPUT);
}

void loop() {
  for (int i = 0; i < 5; i++) digitalWrite(BALKEN[i], i < n ? HIGH : LOW);
  n = (n + 1) % 6;                // 0 ... 5 LEDs an
  delay(300);
}
`,
  },
  hc595: {
    kurz: 'Das Schieberegister 74HC595 macht aus 3 Leitungen 8 Ausgänge: Die Bits werden nacheinander hineingeschoben und dann gleichzeitig ausgegeben.',
    pins: [['DS', 'Dateneingang (seriell)'], ['SHCP', 'Schiebetakt – bei steigender Flanke wird DS übernommen'], ['STCP', 'Speichertakt – steigende Flanke gibt die 8 Bits auf Q0 … Q7 aus'], ['Q0 … Q7', 'parallele Ausgänge'], ['OE', 'Ausgänge freigeben (LOW = an) – an GND'], ['MR', 'Löschen (LOW = löschen) – an 3V3'], ['Q7S', 'serieller Ausgang zum nächsten 595'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['8 Bit, Takt bis über 20 MHz', 'je Ausgang höchstens etwa 6 mA (bei 3,3 V), zusammen höchstens 70 mA'],
    funktion: ['Mit jeder steigenden Flanke an SHCP rutschen die Bits eine Stelle weiter, DS kommt hinten herein. Erst die Flanke an STCP überträgt alle 8 Bits gleichzeitig an die Ausgänge – während des Schiebens flackert nichts.'],
    anschluss: ['DS, SHCP, STCP an drei Ausgänge; OE an GND, MR an 3V3, VCC an 3V3, GND an GND; an Q0 … Q7 z. B. LEDs mit Vorwiderstand.'],
    machinula: ['Mit dem Zeiger auf dem Baustein erscheint, was in Q7 … Q0 steht. Offene Eingänge (z. B. OE, MR) meldet die Prüfung des Aufbaus.'],
    code: `const uint32_t DS = D11;        // Daten
const uint32_t SHCP = D13;      // Schiebetakt
const uint32_t STCP = D10;      // Speichertakt
byte zahl = 0;

void setup() {
  pinMode(DS, OUTPUT);
  pinMode(SHCP, OUTPUT);
  pinMode(STCP, OUTPUT);
}

void loop() {
  digitalWrite(STCP, LOW);
  shiftOut(DS, SHCP, MSBFIRST, zahl);   // 8 Bits hineinschieben
  digitalWrite(STCP, HIGH);             // auf Q0 ... Q7 ausgeben
  zahl++;
  delay(500);
}
`,
  },
  hc165: {
    kurz: 'Das Schieberegister 74HC165 macht aus 3 Leitungen 8 Eingänge: Es liest 8 Pegel gleichzeitig ein und gibt sie nacheinander aus.',
    pins: [['PL', 'Laden: LOW übernimmt D0 … D7'], ['CP', 'Schiebetakt, steigende Flanke'], ['CE', 'Takt freigeben (LOW) – an GND'], ['D0 … D7', 'Eingänge'], ['DS', 'serieller Eingang für einen weiteren 74HC165, sonst an GND'], ['Q7', 'Ausgang, D7 zuerst'], ['/Q7', 'Ausgang invertiert'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['8 Bit, Takt bis 5 MHz (bei 2 V) bzw. 25 MHz (bei 4,5 V)', 'PL-Puls mindestens 100 ns (bei 2 V) bzw. 20 ns (bei 4,5 V)'],
    funktion: ['PL = LOW lädt alle 8 Eingänge auf einmal. Danach liegt D7 schon an Q7. Jede steigende Flanke an CP schiebt das nächste Bit heraus: D6, D5 … D0.', 'Mehrere Bausteine: Q7 des einen an DS des nächsten, PL und CP gemeinsam. Dann entsprechend mehr Bits lesen.'],
    anschluss: ['PL, CP und Q7 an drei Pins; CE und DS an GND, VCC an 3V3, GND an GND.', 'Taster oder DIP-Schalter: je Eingang 10 kΩ nach 3V3, den Kontakt nach GND. Unbenutzte Eingänge an GND.', 'Mit SPI: Q7 an D12, CP an D13, SPI_MODE0, wert = SPI.transfer(0).'],
    machinula: ['Die Wertanzeige zeigt die Pegel an D7 … D0.'],
    besonderheiten: ['shiftIn setzt den Takt vor jedem Lesen auf HIGH. Deshalb muss CP schon vor dem Laden HIGH sein, sonst fehlt D7.', 'Q7 ist immer aktiv, es gibt keinen hochohmigen Zustand. Teilt sich der Baustein MISO mit anderen, meldet die Prüfung einen Fehler. Abhilfe: mit shiftIn an eigenen Pins lesen.', 'Auch CE wirkt als Takt: CE nur umschalten, solange CP HIGH ist.', 'Nach dem Einschalten steht 0 im Register; in Wirklichkeit ist der Inhalt zufällig.', 'Laufzeiten im Baustein rechnet Machinula nicht.'],
    code: `const uint32_t PL = D6;         // Laden (LOW)
const uint32_t CP = D5;         // Schiebetakt
const uint32_t Q7 = D4;         // Daten

byte lesen() {
  digitalWrite(CP, HIGH);       // vor dem Laden HIGH, sonst fehlt D7
  digitalWrite(PL, LOW);        // D0 ... D7 uebernehmen
  digitalWrite(PL, HIGH);
  return shiftIn(Q7, CP, MSBFIRST);
}

void setup() {
  Serial.begin(9600);
  pinMode(PL, OUTPUT);
  pinMode(CP, OUTPUT);
  pinMode(Q7, INPUT);
  digitalWrite(PL, HIGH);
}

void loop() {
  byte wert = lesen();
  for (int i = 7; i >= 0; i--) Serial.print(bitRead(wert, i));   // D7 ... D0
  Serial.println();
  delay(500);
}
`,
  },
  mcp3008: {
    kurz: 'Der A/D-Wandler MCP3008 misst bis zu 8 Spannungen mit 10 Bit und schickt die Werte über SPI.',
    pins: [['CH0 … CH7', 'analoge Eingänge, 0 V bis VREF'], ['VDD', 'Versorgung 2,7 … 5,5 V'], ['VREF', 'Referenzspannung, höchstens VDD – an 3V3'], ['AGND, DGND', 'Masse, analog und digital – beide an GND'], ['CLK', 'Takt – an D13 (SCK)'], ['DOUT', 'Daten zum Controller – an D12 (MISO)'], ['DIN', 'Daten vom Controller – an D11 (MOSI)'], ['CS', 'Auswahl (LOW) – z. B. an D10']],
    daten: ['10 Bit: Wert = 1024 · U / VREF, 0 … 1023', 'SPI-Takt höchstens 1,35 MHz (bei 2,7 V) bzw. 3,6 MHz (bei 5 V)', 'SPI-Modus 0 oder 3, höchstes Bit zuerst'],
    funktion: ['Eine Messung sind 3 Bytes, solange CS LOW ist: Startbit 1, dann Betriebsart und Kanal, dann das Ergebnis.', 'Zweites Byte: 0x80 + Kanal · 16 misst CHx gegen GND. Der Wert steht in den unteren 2 Bits der zweiten und in der dritten Antwort.', 'Ohne das Bit 0x80 misst der Baustein die Differenz zweier Nachbarkanäle, z. B. CH0 − CH1.'],
    anschluss: ['VDD und VREF an 3V3, AGND und DGND an GND, CLK an D13, DOUT an D12, DIN an D11, CS an D10.', 'Poti: Enden an 3V3 und GND, Schleifer an CH0.'],
    machinula: ['Die Wertanzeige zeigt die zuletzt gelesenen Kanäle mit ihren Werten.'],
    besonderheiten: ['Für 3,3 V nennt das Datenblatt keinen höchsten Takt. Machinula warnt deshalb ab 1,35 MHz, ab 4,5 V Versorgung ab 3,6 MHz. Die Werte bleiben in Machinula richtig.', 'Unter 10 kHz Takt wird die Messung in Wirklichkeit ungenau.', 'Ein offener Eingang ergibt in Machinula 0, in Wirklichkeit einen zufälligen Wert.', 'Den Innenwiderstand der Quelle berücksichtigt Machinula beim Abtasten nicht. In Wirklichkeit braucht der Abtastkondensator (20 pF über 1 kΩ) eine niederohmige Quelle.', 'Bei der Differenzmessung darf der negative Eingang laut Datenblatt nur ±100 mV von AGND abweichen. Machinula prüft das nicht; negative Differenzen ergeben 0.', 'Werden mehr als 24 Takte gesendet, folgen die Bits noch einmal ab dem niedrigsten Bit, danach Nullen.'],
    code: `#include <SPI.h>

const uint32_t CS_AD = D10;     // CS des MCP3008

int lesen(byte kanal) {         // 0 ... 7, Ergebnis 0 ... 1023
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(CS_AD, LOW);
  SPI.transfer(0x01);                              // Startbit
  byte hoch = SPI.transfer(0x80 | (kanal << 4));   // CHx gegen GND
  byte tief = SPI.transfer(0x00);
  digitalWrite(CS_AD, HIGH);
  SPI.endTransaction();
  return ((hoch & 0x03) << 8) | tief;
}

void setup() {
  Serial.begin(9600);
  pinMode(CS_AD, OUTPUT);
  digitalWrite(CS_AD, HIGH);
  SPI.begin();
}

void loop() {
  int wert = lesen(0);
  Serial.print("CH0 = ");
  Serial.print(wert);
  Serial.print("  U = ");
  Serial.print(wert * 3300L / 1024);
  Serial.println(" mV");
  delay(500);
}
`,
  },
  hct125: {
    kurz: 'Der 74HCT125 macht aus 3,3-V-Signalen 5-V-Signale. Er hat vier gleiche Kanäle.',
    pins: [['1A … 4A', 'Eingänge, HIGH schon ab 2 V'], ['1Y … 4Y', 'Ausgänge mit 5 V'], ['1OE … 4OE', 'Ausgang freigeben (LOW) – an GND'], ['VCC', 'Versorgung 4,5 … 5,5 V – an 5V'], ['GND', 'GND']],
    daten: ['HIGH am Eingang ab 2,0 V, LOW bis 0,8 V', 'Versorgung 4,5 … 5,5 V', 'Ausgangsstrom bis 6 mA'],
    funktion: ['Ist OE LOW, folgt der Ausgang Y dem Eingang A: aus 3,3 V am Eingang werden 5 V am Ausgang.', 'Ist OE HIGH, ist der Ausgang hochohmig, also wie nicht angeschlossen.'],
    anschluss: ['VCC an 5V, GND an GND. Je Signal ein Kanal: Pin des Controllers an A, Y an den 5-V-Baustein, OE an GND.', 'Unbenutzte Kanäle: A an GND, OE an 5V. Y bleibt offen.'],
    machinula: ['Eine Messspitze an A und eine an Y zeigen unter „Signale“ 3,3 V und 5 V.'],
    besonderheiten: ['Er wandelt nur von 3,3 V nach 5 V. Den Ausgang Y nicht mit einem Pin des Controllers verbinden.', 'Der 74HC125 (ohne T) hilft nicht: An 5 V gilt bei ihm HIGH erst ab etwa 3,5 V.', 'Pegel zwischen 0,8 V und 2 V legt das Datenblatt nicht fest. Machinula liest sie als LOW, ebenso offene Eingänge.', 'Unter 4,5 V Versorgung arbeitet der Baustein in Machinula nicht.', 'Laufzeiten im Baustein (etwa 10 ns) rechnet Machinula nicht.'],
    code: `const uint32_t SIGNAL = D7;     // an 1A

void setup() {
  pinMode(SIGNAL, OUTPUT);
}

void loop() {
  digitalWrite(SIGNAL, HIGH);   // 1A = 3,3 V, 1Y = 5 V
  delay(500);
  digitalWrite(SIGNAL, LOW);    // 1A = 0 V, 1Y = 0 V
  delay(500);
}
`,
  },
  max7219: {
    kurz: 'Das Modul hat 64 LEDs in 8 Zeilen und 8 Spalten. Der Baustein MAX7219 steuert sie an, der Controller schickt nur Registerwerte über SPI.',
    pins: [['DIN', 'Daten – über den 74HCT125 an D11 (MOSI)'], ['CLK', 'Takt – über den 74HCT125 an D13 (SCK)'], ['CS', 'Übernahme (LOAD), steigende Flanke – über den 74HCT125 z. B. an D9'], ['VCC', 'Versorgung 4,0 … 5,5 V – an 5V'], ['GND', 'GND'], ['DOUT', 'Daten zum Verketten, an DIN der nächsten Matrix'], ['linke Seite', 'CLK, CS, GND und VCC sind durchverbunden']],
    daten: ['HIGH an DIN, CLK und CS ab 3,5 V, LOW bis 0,8 V', 'SPI-Takt höchstens 10 MHz, Modus 0, höchstes Bit zuerst', '16 Helligkeiten: 1/32 bis 31/32', 'Strom bis etwa 330 mA, wenn alle LEDs mit voller Helligkeit leuchten'],
    funktion: ['Ein Telegramm hat 16 Bit: erst die Nummer des Registers, dann der Wert. Die steigende Flanke an CS übernimmt es.', 'Register 0x01 … 0x08 sind die Zeilen von oben nach unten. Bit 7 ist die linke LED, Bit 0 die rechte.', '0x09 Dekodierung (0 = aus, für die Matrix), 0x0A Helligkeit (0 … 15), 0x0B Zahl der Zeilen (7 = alle acht), 0x0C Betrieb (1 = an), 0x0F Test (1 = alle LEDs an).', 'Der Baustein schaltet die Zeilen selbst nacheinander ein, etwa 800-mal je Sekunde. Der Controller muss nichts wiederholen.'],
    anschluss: ['VCC an 5V, GND an GND. DIN, CLK und CS über einen 74HCT125 anschließen, denn 3,3 V reichen nicht für HIGH.', 'Mehrere Module: DOUT an DIN des nächsten, CLK, CS, VCC und GND durchverbinden. Dann je Modul 16 Bit senden, das hinterste zuerst, und CS erst am Ende auf HIGH setzen.'],
    machinula: ['Die Wertanzeige zeigt die eingestellte Helligkeit und den Strom.'],
    besonderheiten: ['Direkt an 3,3-V-Pins bleibt die Matrix in Machinula dunkel, weil das Datenblatt HIGH erst ab 3,5 V garantiert. In Wirklichkeit kann es zufällig funktionieren.', 'Nach dem Einschalten ist der Baustein abgeschaltet: Erst mit 0x01 im Register 0x0C leuchtet etwas.', 'Über den Inhalt der Zeilenregister nach dem Einschalten sagt das Datenblatt nichts. Machinula beginnt mit 0.', 'CLK schiebt auch dann, wenn CS HIGH ist. Andere Bausteine am selben SPI stören trotzdem nicht: Übernommen werden nur die letzten 16 Bit vor der steigenden Flanke an CS.', 'Den Strom rechnet Machinula mit 40 mA je LED (Datenblatt, R_SET = 9,53 kΩ), geteilt nach Helligkeit und Zahl der Zeilen. Auf den Modulen sitzen meist 10 kΩ.', 'Machinula zeigt die mittlere Helligkeit, kein Flimmern. Weniger Zeilen (Register 0x0B) leuchten heller.', 'Es gibt Module mit anders verdrahteter Matrix, bei denen das Bild gedreht oder gespiegelt ist. Machinula zeigt das Modul FC-16 mit DIN rechts.'],
    code: `#include <SPI.h>

const uint32_t CS_MX = D9;      // CS (LOAD) der Matrix

const byte bild[8] = {          // Zeilen von oben nach unten
  0b00111100,
  0b01000010,
  0b10100101,
  0b10000001,
  0b10100101,
  0b10011001,
  0b01000010,
  0b00111100
};

void senden(byte reg, byte wert) {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(CS_MX, LOW);
  SPI.transfer(reg);
  SPI.transfer(wert);
  digitalWrite(CS_MX, HIGH);    // uebernehmen
  SPI.endTransaction();
}

void setup() {
  pinMode(CS_MX, OUTPUT);
  digitalWrite(CS_MX, HIGH);
  SPI.begin();
  senden(0x0F, 0);              // Test aus
  senden(0x09, 0);              // keine Dekodierung
  senden(0x0B, 7);              // alle 8 Zeilen
  for (int i = 0; i < 8; i++) senden(0x01 + i, bild[i]);
  senden(0x0C, 1);              // einschalten
}

void loop() {
  for (int h = 0; h < 16; h++) {
    senden(0x0A, h);            // Helligkeit
    delay(100);
  }
}
`,
  },
  spule: {
    kurz: 'Eine Spule speichert Energie im Magnetfeld. Ihr Strom ändert sich nicht sprunghaft. Mit einem Kondensator bildet sie einen Schwingkreis.',
    pins: [['1', 'Anschluss 1'], ['2', 'Anschluss 2']],
    daten: ['Induktivität in Henry: 1 mH = 1000 µH', 'Reihe Bourns RLB1014, z. B. 10 mH: 32 Ω, 45 mA, Güte 50 bei 79,6 kHz, Eigenresonanz 0,3 MHz', '100 µH: 0,85 Ω, 350 mA; 1 mH: 4,1 Ω, 160 mA; 100 mH: 300 Ω, 14 mA'],
    funktion: ['Über einen Widerstand an eine Spannung gelegt, steigt der Strom nach einer e-Funktion an: τ = L / R.', 'Schwingkreis: Die Energie pendelt zwischen Spule und Kondensator, f₀ = 1 / (2π · √(L · C)). Die Widerstände dämpfen die Schwingung.', 'Wird der Strom plötzlich unterbrochen, entsteht eine hohe Spannung. Eine Freilaufdiode parallel zur Spule verhindert das.'],
    anschluss: ['Reihenschwingkreis: D7 → 220 Ω → Spule → Kondensator → GND, gemessen wird am Kondensator.', 'Dazu vom Knoten vor der Spule je 220 Ω nach 3V3 und nach GND: So springt die Spannung nur zwischen 1,1 V und 2,2 V, und die Schwingung bleibt zwischen 0 V und 3,3 V.'],
    machinula: ['Induktivität beim Bearbeiten im Kontextmenü (Rechtsklick) wählen, 100 µH bis 100 mH.', 'Im Lauf mit Rechtsklick auf die Leitung eine Messspitze setzen: Die Schwingung steht unter „Signale“.'],
    besonderheiten: ['Widerstand, Strom, Güte und Eigenresonanz stammen aus dem Datenblatt (Grenzwerte). Echte Spulen haben meist etwas weniger Widerstand.', 'Eigenkapazität aus der Eigenresonanz und Kernverluste aus der Güte sind berechnet. Sie begrenzen die Abschaltspitze.', 'Der Kern geht in Machinula nicht in Sättigung; zu viel Strom meldet eine Warnung.', 'Schutzdioden in den Pins rechnet Machinula nicht. Spannungen unter −0,3 V oder über 5,5 V an einem Pin meldet eine Warnung.', 'Im Beispiel braucht analogRead selbst etwa 0,2 ms. Die gemessene Kurve beginnt deshalb erst so lange nach dem Sprung.', 'Schnelle Schwingungen brauchen viele Rechenschritte. Schwingt der Kreis dauernd, läuft die Simulation langsamer.'],
    code: `// 100 mH und 100 nF: f0 = 1 / (2 * pi * sqrt(L * C)) = 1592 Hz
const uint32_t SPRUNG = D7;     // D7 -> 220 Ohm -> Knoten -> Spule -> Kondensator -> GND
const uint32_t MESS = A0;       // A0 am Kondensator

void setup() {
  Serial.begin(115200);
  pinMode(SPRUNG, OUTPUT);
}

void loop() {
  // Jeder Durchlauf misst einen Punkt, jedes Mal 20 us spaeter
  for (int t = 0; t <= 2000; t += 20) {
    digitalWrite(SPRUNG, LOW);
    delay(10);                    // ausschwingen lassen
    digitalWrite(SPRUNG, HIGH);   // Spannungssprung
    delayMicroseconds(t);
    int wert = analogRead(MESS);
    Serial.print(t);
    Serial.print(" us: ");
    Serial.println(wert);
  }
}
`,
  },
  pcf8574: {
    kurz: 'Der Portexpander PCF8574 hat 8 Ein-/Ausgänge P0 … P7, die man über den I2C-Bus mit nur zwei Leitungen anspricht.',
    pins: [['SDA, SCL', 'I2C-Daten und -Takt – an D14 (PB9) und D15 (PB8), je mit Pull-up 4,7 kΩ nach 3V3'], ['A0 … A2', 'Adresswahl: an GND = Adresse 0x20'], ['P0 … P7', 'Ein-/Ausgänge (quasi-bidirektional)'], ['INT', 'meldet Änderungen an Eingängen (LOW)'], ['VCC, GND', 'Versorgung 2,5 … 6 V, GND']],
    daten: ['Adresse 0x20 … 0x27 (A2 A1 A0)', 'Ausgänge: LOW kräftig (bis 25 mA), HIGH nur schwach (100 µA) – LEDs deshalb „aktiv LOW“ anschließen'],
    funktion: ['Ein geschriebenes Byte stellt P0 … P7 ein (1 = HIGH, 0 = LOW). Ein Pin, der auf 1 steht, kann auch als Eingang gelesen werden: Ein Taster nach GND zieht ihn auf 0.'],
    anschluss: ['SDA an D14, SCL an D15 mit Pull-ups, A0 … A2 an GND, VCC an 3V3; LED: 3V3 → Vorwiderstand → LED → P0.'],
    machinula: ['Mit dem Zeiger auf dem Baustein erscheinen Adresse und Zustand von P7 … P0. Falsche I2C-Pins oder fehlende Pull-ups meldet die Prüfung des Aufbaus.'],
    code: `#include <Wire.h>

const uint8_t PCF = 0x20;       // A0 ... A2 an GND

void setup() {
  Wire.begin();                 // SDA = D14, SCL = D15
}

void loop() {
  Wire.beginTransmission(PCF);
  Wire.write(0xFE);             // P0 = LOW: LED an P0 leuchtet
  Wire.endTransmission();
  delay(500);
  Wire.beginTransmission(PCF);
  Wire.write(0xFF);             // alle HIGH: LED aus
  Wire.endTransmission();
  delay(500);
}
`,
  },
  lm75: {
    kurz: 'Der LM75 misst die Temperatur und gibt sie als Zahl über den I2C-Bus aus. Bei Übertemperatur schaltet er selbst einen Alarmausgang.',
    pins: [['VCC', 'Versorgung 3,0 … 5,5 V – an 3V3'], ['GND', 'Masse'], ['SDA', 'I2C-Daten – an D14 (PB9)'], ['SCL', 'I2C-Takt – an D15 (PB8)'], ['OS', 'Alarmausgang (Open-Drain): LOW bei Übertemperatur; kann offen bleiben']],
    daten: ['Messbereich −55 … +125 °C, Auflösung 0,5 °C (9 Bit), Genauigkeit ±2 °C (−25 … +100 °C)', 'Adresse 0x48 … 0x4F = 0x48 + A2 A1 A0, auf dem Modul CJMCU-75 mit Lötbrücken eingestellt', 'Messzeit typisch 100 ms (höchstens 300 ms), der Sensor misst fortlaufend',
      'Register: 0 Temperatur, 1 Konfiguration, 2 THYST (75 °C), 3 TOS (80 °C)', 'Auf dem Modul: Pull-ups 10 kΩ an SDA und SCL, LED an OS'],
    funktion: ['Das erste geschriebene Byte wählt das Register. Die Temperatur kommt in zwei Bytes, die oberen 9 Bit zählen in Schritten von 0,5 °C (Zweierkomplement): 0x1900 = 25,0 °C, 0xFF80 = −0,5 °C.',
      'Alarm als Vergleicher (Grundeinstellung): OS wird über TOS aktiv und unter THYST wieder inaktiv. Im Interrupt-Betrieb (Konfiguration Bit 1 = 1) wird OS über TOS und danach unter THYST aktiv, jedes Lesen setzt OS zurück.',
      'Weitere Bits der Konfiguration: Bit 0 = 1 Ruhezustand, Bit 2 = 1 OS aktiv HIGH, Bit 4 und 3 Zahl der Messungen bis zum Alarm (1, 2, 4, 6).'],
    anschluss: ['VCC an 3V3, GND an GND, SDA an D14, SCL an D15. Das Modul hat eigene Pull-up-Widerstände.', 'OS an einen Eingang (z. B. D2), wenn das Programm den Alarm auswerten soll.'],
    machinula: ['Im Lauf den Zeiger auf den Sensor setzen und die Temperatur am Regler oder mit − und + einstellen. Die Anzeige nennt auch die I2C-Adresse. Ziehen nach oben/unten und das Mausrad gehen auch.', 'Starttemperatur und Adresse beim Bearbeiten im Kontextmenü.', 'Die LED auf dem Modul leuchtet, solange OS LOW ist.', 'Gleiche I2C-Adressen am selben Bus meldet die Prüfung des Aufbaus.'],
    besonderheiten: ['Jeder Zugriff bricht die laufende Messung ab. Wer öfter als alle 100 ms (echt: bis 300 ms) liest, bekommt immer den alten Wert.',
      'Bis zum Ende der ersten Messung nach dem Einschalten liefert der Sensor in Machinula 0 °C (angenommen, das Datenblatt nennt keinen Wert).',
      'Der Beispielcode rechnet mit ganzen Zahlen: Wire, Serial und float zusammen passen nicht in die 32 KB Flash des STM32C031C6.',
      'Module mit dem LM75A von NXP lösen feiner auf (0,125 °C, 11 Bit). Machinula bildet den LM75 mit 0,5 °C nach; die unteren 7 Bit sind immer 0.',
      'Am echten Modul müssen alle drei Lötbrücken gesetzt sein, offene Adresseingänge sind nicht erlaubt.',
      'B2 (Reset) setzt in Machinula auch den Sensor zurück. In Wirklichkeit behält er TOS, THYST und Konfiguration, solange er versorgt ist.'],
    code: `#include <Wire.h>

const uint8_t LM75 = 0x48;      // Adresse: A2 = A1 = A0 = 0

// Temperatur in Zehntelgrad: 225 = 22,5 °C
int leseTemperatur() {
  Wire.beginTransmission(LM75);
  Wire.write(0x00);             // Register 0: Temperatur
  Wire.endTransmission();
  Wire.requestFrom(LM75, (uint8_t)2);
  int16_t roh = Wire.read() << 8;   // zuerst das obere Byte
  roh = roh | Wire.read();
  return (roh >> 7) * 5;        // obere 9 Bit, 0,5 °C je Schritt
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
}

void loop() {
  delay(500);                   // mindestens 300 ms zwischen zwei Messungen
  Serial.print("Temperatur in 0,1 Grad: ");
  Serial.println(leseTemperatur());
}
`,
  },
  bh1750: {
    kurz: 'Der BH1750 misst die Beleuchtungsstärke und gibt sie über den I2C-Bus aus. Der Rohwert lässt sich direkt in Lux umrechnen.',
    pins: [['VCC', 'Versorgung 3 … 5 V – an 3V3'], ['GND', 'Masse'], ['SCL', 'I2C-Takt – an D15 (PB8)'], ['SDA', 'I2C-Daten – an D14 (PB9)'], ['ADDR', 'Adresswahl: offen oder GND = 0x23, 3V3 = 0x5C']],
    daten: ['Messbereich 1 … 65 535 Schritte, das sind bis 54 612 lx', 'Umrechnung: Beleuchtungsstärke in lx = Rohwert / 1,2', 'Messzeit bei 1 lx Auflösung typisch 120 ms (höchstens 180 ms), bei 4 lx typisch 16 ms (höchstens 24 ms)',
      'Auf dem Modul GY-302: Regler für 3,3 V, Pull-ups 4,7 kΩ an SDA und SCL, Pull-down an ADDR', 'Zum Vergleich: Wohnraum etwa 100 lx, Arbeitsplatz 500 lx, bedeckter Himmel 10 000 lx, Sonne 100 000 lx'],
    funktion: ['Der Sensor hat keine Register, sondern Befehle aus einem Byte. Nach dem Einschalten ruht er. 0x10 startet fortlaufende Messungen mit 1 lx Auflösung, 0x20 eine einzelne Messung. Danach liest man zwei Bytes, zuerst das obere.',
      'Weitere Befehle: 0x11/0x21 Auflösung 0,5 lx (Rohwert doppelt so groß), 0x13/0x23 Auflösung 4 lx, 0x00 Ruhezustand, 0x01 Einschalten, 0x07 Messwert löschen.',
      'Das Register MTreg (31 … 254, Grundwert 69) verlängert oder verkürzt die Messzeit. Der Rohwert ändert sich im gleichen Verhältnis: lx = Rohwert / 1,2 · 69 / MTreg.'],
    anschluss: ['VCC an 3V3, GND an GND, SCL an D15, SDA an D14. Das Modul hat eigene Pull-up-Widerstände.', 'Zwei Sensoren am selben Bus: ADDR des zweiten an 3V3.'],
    machinula: ['Im Lauf den Zeiger auf den Sensor setzen und die Helligkeit (0 … 100 000 lx) am Regler oder mit − und + einstellen; die Schritte wachsen mit dem Wert. Die Anzeige nennt auch die I2C-Adresse. Ziehen nach oben/unten und das Mausrad gehen auch.', 'Startwert beim Bearbeiten im Kontextmenü.', 'Gleiche I2C-Adressen am selben Bus meldet die Prüfung des Aufbaus.'],
    besonderheiten: ['Über 54 612 lx liefert der Sensor immer 65 535 und keine Fehlermeldung. Für Sonnenlicht die Messzeit verkürzen: Mit MTreg = 31 (Befehle 0x40, dann 0x7F) reicht der Messbereich bis etwa 121 000 lx.',
      'Der Messbefehl 0x10 gehört in setup(). Steht er in loop() direkt vor dem Lesen, beginnt die Messung jedes Mal neu und der Wert bleibt alt.',
      'Je Übertragung ist nur ein Befehl erlaubt, danach endTransmission().',
      'Machinula rechnet mit den typischen Messzeiten und ohne Messfehler (echt: bis ±20 %). Bei 4 lx Auflösung ist der Rohwert ein Vielfaches von 4 (angenommen).',
      'B2 (Reset) setzt in Machinula auch den Sensor zurück. In Wirklichkeit misst er weiter, solange er versorgt ist.'],
    code: `#include <Wire.h>

const uint8_t BH1750 = 0x23;    // ADDR offen oder an GND

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
  Wire.beginTransmission(BH1750);
  Wire.write(0x10);             // fortlaufend messen, 1 lx Auflösung
  Wire.endTransmission();
}

void loop() {
  delay(500);                   // eine Messung dauert bis zu 180 ms
  Wire.requestFrom(BH1750, (uint8_t)2);
  uint16_t roh = Wire.read() << 8;   // zuerst das obere Byte
  roh = roh | Wire.read();
  Serial.print("Helligkeit in lx: ");
  Serial.println(roh * 10UL / 12);   // Rohwert / 1,2
}
`,
  },
  ds3231: {
    kurz: 'Der DS3231 ist eine genaue Uhr mit Kalender. Der Controller liest und stellt sie über den I2C-Bus, eine Batterie hält sie ohne Versorgung am Laufen.',
    pins: [['32K', 'Taktausgang 32,768 kHz – in Machinula ohne Funktion'], ['SQW', 'Alarmausgang oder Rechteck (Open-Drain): LOW bei Alarm; kann offen bleiben'], ['SCL', 'I2C-Takt – an D15 (PB8)'], ['SDA', 'I2C-Daten – an D14 (PB9)'], ['VCC', 'Versorgung 3,3 V oder 5 V – an 3V3'], ['GND', 'Masse']],
    daten: ['Adresse 0x68, nicht änderbar', 'Abweichung höchstens ±2 ppm (0 … 40 °C), das ist rund 1 Minute im Jahr', 'Register: 0x00 Sekunde, 0x01 Minute, 0x02 Stunde, 0x03 Wochentag (1 … 7), 0x04 Tag, 0x05 Monat, 0x06 Jahr (00 … 99)',
      'Weitere Register: 0x07 … 0x0A Alarm 1, 0x0B … 0x0D Alarm 2, 0x0E Steuerung, 0x0F Status, 0x11 und 0x12 Temperatur (0,25 °C, Genauigkeit ±3 °C)', 'Auf dem Modul ZS-042: EEPROM AT24C32 (4096 Bytes, Adresse 0x57), Pull-ups 4,7 kΩ an SCL, SDA, SQW und 32K, Batteriehalter auf der Rückseite'],
    funktion: ['Das erste geschriebene Byte wählt das Register, danach zählt die Adresse bei jedem Byte weiter. So liest man Sekunde, Minute und Stunde in einem Zug.',
      'Die Zeit steht im BCD-Code: Jede Dezimalziffer belegt 4 Bit. 0x59 bedeutet 59. Umrechnen: (x >> 4) · 10 + (x & 0x0F).',
      'Alarm: Alarm 1 vergleicht Sekunde, Minute, Stunde und Tag, Alarm 2 ab der Minute. Bit 7 = 1 in einem Alarmregister lässt die Stelle weg. Mit A1IE bzw. A2IE (Steuerung Bit 0 und 1) geht SQW beim Alarm auf LOW, bis das Programm A1F bzw. A2F im Status löscht.',
      'Rechteck: Mit INTCN = 0 (Steuerung Bit 2) gibt SQW einen Takt aus. RS2 und RS1 (Bit 4 und 3) wählen 1 Hz, 1,024 kHz, 4,096 kHz oder 8,192 kHz.'],
    anschluss: ['VCC an 3V3, GND an GND, SCL an D15, SDA an D14. Das Modul hat eigene Pull-up-Widerstände.', 'SQW an einen Eingang (z. B. D2), wenn das Programm den Alarm oder den Sekundentakt auswerten soll.'],
    machinula: ['Mit dem Zeiger auf dem Modul erscheinen Uhrzeit und I2C-Adresse. Ein Klick auf den Wert hält die Anzeige fest.', 'Startzeit im Kontextmenü beim Bearbeiten: PC-Zeit, feste Zeit oder „nicht gestellt“ (01.01.2000, 00:00:00).', 'Die Temperatur des Bausteins steht ebenfalls im Kontextmenü.', 'Die LED auf dem Modul zeigt die Versorgung.'],
    besonderheiten: ['Die Uhr läuft mit der Simulationszeit: In der Pause steht sie, bei langsamer Simulation geht sie langsamer.',
      'B2 (Reset) und ein neues Programm verstellen die Uhr nicht. Steht die Startzeit auf PC-Zeit und hat das Programm die Uhr nicht gestellt, gilt danach wieder die aktuelle PC-Zeit. Nach dem Bearbeiten des Aufbaus beginnt die Uhr mit der Startzeit.',
      'Das Bit OSF (Status Bit 7) ist 1, wenn die Uhr stehen geblieben war. Das Programm erkennt daran eine Uhr, die noch gestellt werden muss, und löscht das Bit danach selbst.',
      'Beim Stellen alle Zeitregister in einer Übertragung schreiben. Das Schreiben der Sekunden beginnt eine neue Sekunde.',
      'Der Wochentag wird nur weitergezählt und nicht aus dem Datum berechnet. Machinula beginnt mit Montag = 1.',
      'Das EEPROM AT24C32 auf dem Modul antwortet auf 0x57 und braucht zwei Adressbytes, zuerst das obere. Eine Seite hat 32 Bytes, das Schreiben dauert in Machinula 10 ms (ältere Ausführung, neuere höchstens 5 ms). Der Inhalt bleibt, bis Machinula geschlossen wird. Lötbrücken A0 … A2 sind offen.',
      'Der Ausgang 32K und die Alterungskorrektur (Register 0x10) haben in Machinula keine Wirkung.',
      'Am echten Modul ZS-042 lädt eine Schaltung den Akku LIR2032. Mit einer nicht ladbaren Batterie CR2032 darf diese Ladeschaltung nicht in Betrieb sein.'],
    code: `#include <Wire.h>

const uint8_t UHR = 0x68;

uint8_t vonBcd(uint8_t x) { return (x >> 4) * 10 + (x & 0x0F); }

void zweistellig(uint8_t x) {
  if (x < 10) Serial.print('0');
  Serial.print(x);
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
}

void loop() {
  Wire.beginTransmission(UHR);
  Wire.write(0x00);             // ab Register 0: Sekunde, Minute, Stunde
  Wire.endTransmission();
  Wire.requestFrom(UHR, (uint8_t)3);
  uint8_t sekunde = vonBcd(Wire.read());
  uint8_t minute = vonBcd(Wire.read());
  uint8_t stunde = vonBcd(Wire.read());
  zweistellig(stunde);
  Serial.print(':');
  zweistellig(minute);
  Serial.print(':');
  zweistellig(sekunde);
  Serial.println();
  delay(1000);
}
`,
  },
  at24c02: {
    kurz: 'Das EEPROM 24C02 speichert 256 Bytes und behält sie auch ohne Versorgung. Gelesen und geschrieben wird über den I2C-Bus.',
    pins: [['A0', 'Adresse Bit 0 – an GND oder 3V3'], ['A1', 'Adresse Bit 1 – an GND oder 3V3'], ['A2', 'Adresse Bit 2 – an GND oder 3V3'], ['GND', 'Masse'], ['SDA', 'I2C-Daten – an D14 (PB9)'], ['SCL', 'I2C-Takt – an D15 (PB8)'], ['WP', 'Schreibschutz: GND = Schreiben erlaubt, 3V3 = geschützt'], ['VCC', 'Versorgung – an 3V3']],
    daten: ['Speicher: 256 Bytes (2 Kbit), Adressen 0x00 … 0xFF, 32 Seiten zu 8 Bytes', 'I2C-Adresse 0x50 + A2 A1 A0, also 0x50 … 0x57', 'Schreibzeit höchstens 5 ms je Byte oder Seite', 'Haltbarkeit: 1 Million Schreibvorgänge, Daten bleiben 100 Jahre erhalten', 'Gehäuse DIP-8, Pin 1 (A0) unten links neben der Kerbe'],
    funktion: ['Schreiben: Zuerst die Speicheradresse, danach bis zu 8 Datenbytes senden. Erst mit dem Ende der Übertragung (STOP) beginnt der Baustein zu speichern.',
      'Lesen: Die Speicheradresse schreiben, dann beliebig viele Bytes anfordern. Die Adresse zählt von selbst weiter, nach 0xFF kommt 0x00.',
      'Während des Speicherns antwortet der Baustein nicht (kein ACK). Das Programm wartet oder fragt so lange an, bis endTransmission() den Wert 0 liefert.'],
    anschluss: ['VCC an 3V3, GND an GND, SDA an D14, SCL an D15, WP an GND.', 'A0, A1 und A2 fest mit GND oder 3V3 verbinden.', 'SDA und SCL brauchen je einen Pull-up-Widerstand (z. B. 4,7 kΩ nach 3V3), wenn kein Modul am Bus sie mitbringt.'],
    machinula: ['Mit dem Zeiger auf dem Baustein erscheint die I2C-Adresse. Das Tabellensymbol daneben (oder Rechtsklick, „Inhalt ansehen“) zeigt alle 256 Bytes. Orange sind die zuletzt geschriebenen Bytes, grau die leeren (0xFF). „Inhalt löschen“ setzt alle Bytes auf 0xFF.', 'Der Inhalt bleibt bei Reset, neuem Programm und beim Bearbeiten des Aufbaus erhalten, bis Machinula geschlossen wird.', 'Gleiche I2C-Adressen am selben Bus meldet die Prüfung des Aufbaus. Das Uhrmodul mit dem DS3231 belegt auch 0x57.'],
    besonderheiten: ['Ein neues EEPROM enthält überall 0xFF.',
      'Schreibt man über das Ende einer Seite hinaus, landen die Bytes wieder am Anfang derselben Seite und überschreiben dort die Daten. Seiten beginnen bei 0x00, 0x08, 0x10 und so weiter.',
      'delay(5) kann etwas weniger als 5 ms dauern, weil die laufende Millisekunde schon mitzählt. Besser delay(6) oder wie im Beispielcode anfragen.',
      'In loop() nicht ständig schreiben: Bei einem Schreibvorgang je Sekunde ist 1 Million nach 12 Tagen erreicht.',
      'Machinula rechnet immer mit 5 ms Schreibzeit. Bei WP = HIGH bestätigt der Baustein die Bytes, speichert sie aber nicht.',
      'Offene Eingänge A0 … A2 und WP zählen in Machinula als LOW, die Prüfung des Aufbaus meldet sie.'],
    code: `#include <Wire.h>

const uint8_t EEPROM = 0x50;    // A2 = A1 = A0 = GND

uint8_t lesen(uint8_t adresse) {
  Wire.beginTransmission(EEPROM);
  Wire.write(adresse);
  Wire.endTransmission();
  Wire.requestFrom(EEPROM, (uint8_t)1);
  return Wire.read();
}

void schreiben(uint8_t adresse, uint8_t wert) {
  Wire.beginTransmission(EEPROM);
  Wire.write(adresse);
  Wire.write(wert);
  Wire.endTransmission();
  do {                          // warten, bis der Baustein wieder antwortet
    Wire.beginTransmission(EEPROM);
  } while (Wire.endTransmission() != 0);
}

void setup() {
  Serial.begin(9600);
  Wire.begin();                 // SDA = D14, SCL = D15
  uint8_t starts = lesen(0x00) + 1;   // neues EEPROM: 0xFF + 1 = 0
  schreiben(0x00, starts);
  Serial.print("Resets seit dem ersten Start: ");
  Serial.println(starts);
}

void loop() {
}
`,
  },
  lcd1602: {
    kurz: 'Das LCD 1602 zeigt 2 Zeilen mit je 16 Zeichen. Mit dem I2C-Modul auf der Rückseite braucht es nur 4 Leitungen.',
    pins: [['GND', 'Masse'], ['VCC', 'Versorgung 5 V'], ['SDA', 'I2C-Daten – an D14 (PB9)'], ['SCL', 'I2C-Takt – an D15 (PB8)']],
    daten: ['HD44780-kompatibles Display mit I2C-Modul (PCF8574), Adresse meist 0x27 (sonst 0x3F)', 'Hintergrundlicht abschaltbar'],
    funktion: ['Der Controller schickt Befehle und Zeichen über I2C an den PCF8574 auf dem Modul; der gibt sie im 4-Bit-Modus an den Display-Controller weiter. Die Bibliothek LiquidCrystal_I2C erledigt das.'],
    anschluss: ['VCC an 5V, GND an GND, SDA an D14, SCL an D15. Das Modul hat eigene Pull-up-Widerstände.'],
    machinula: ['Die Anzeige zeigt den Text der Firmware. Mit dem Zeiger auf dem Bauteil erscheint die I2C-Adresse. Adresse beim Bearbeiten im Kontextmenü.', 'Bibliothek in platformio.ini: lib_deps = marcoschwartz/LiquidCrystal_I2C'],
    code: `#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);   // Adresse, 16 Zeichen, 2 Zeilen
int zaehler = 0;

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Hallo Machinula");
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("Zaehler: ");
  lcd.print(zaehler);
  zaehler++;
  delay(1000);
}
`,
  },

  led: {
    kurz: 'Eine Leuchtdiode (LED) leuchtet, wenn Strom in Durchlassrichtung von der Anode zur Kathode fließt.',
    pins: [['A', 'Anode (+), langes Bein – zum Ausgang des Controllers bzw. zum Vorwiderstand'], ['K', 'Kathode (−), kurzes Bein, flache Seite am Gehäuse – nach GND']],
    daten: ['Durchlassspannung U_F: rot etwa 1,9 V, gelb 2,0 V, grün 2,1 V, blau/weiß 2,9 V', 'Betriebsstrom etwa 5 … 20 mA, höchstens 20 mA', 'Ein Port-Pin des STM32C031 liefert höchstens etwa 25 mA'],
    funktion: ['Die LED ist eine Diode: In Sperrrichtung fließt kein Strom. In Durchlassrichtung fließt erst ab der Durchlassspannung Strom, dann steigt er sehr schnell. Deshalb braucht jede LED einen Vorwiderstand, der den Strom begrenzt.',
      'Vorwiderstand: R = (3,3 V − U_F) / I. Beispiel rot mit 7 mA: R = (3,3 V − 1,9 V) / 0,007 A ≈ 200 Ω → 220 Ω.'],
    anschluss: ['Ausgang des Controllers → Vorwiderstand (z. B. 220 Ω) → Anode, Kathode → GND. Dann leuchtet die LED bei HIGH.', 'Umgekehrt (3V3 → Widerstand → Anode, Kathode → Pin) leuchtet sie bei LOW („aktiv LOW“).'],
    machinula: ['Die LED leuchtet so hell, wie der berechnete Strom es ergibt; bei PWM entsprechend dem Tastgrad.', 'Fehlt der Vorwiderstand, meldet die Prüfung des Aufbaus eine Warnung. Ein zu großer Strom erscheint als Warnung mit dem Wert in mA.', 'Farbe im Kontextmenü (Rechtsklick) beim Bearbeiten.'],
    code: `const uint32_t LED1 = PB2;      // Pin wie im Versuchsaufbau

void setup() {
  pinMode(LED1, OUTPUT);
}

void loop() {
  digitalWrite(LED1, HIGH);       // LED an
  delay(500);
  digitalWrite(LED1, LOW);        // LED aus
  delay(500);
}
`,
  },
  taster: {
    kurz: 'Ein Taster verbindet seine beiden Anschlüsse, solange er gedrückt ist (Schließer).',
    pins: [['1', 'Kontakt 1 – z. B. zum Eingang des Controllers'], ['2', 'Kontakt 2 – z. B. nach GND']],
    daten: ['Kurzhubtaster 6 × 6 mm, Schließer', 'Prellen: beim Schließen und Öffnen einige Millisekunden lang mehrere Wechsel'],
    funktion: ['Gedrückt ist der Kontakt geschlossen, losgelassen offen. Ein offener Eingang „hängt in der Luft“ – deshalb braucht der Eingang einen Pull-up- oder Pull-down-Widerstand, damit er einen festen Pegel hat.',
      'Mechanische Kontakte prellen: Beim Drücken wechselt der Pegel kurz mehrmals. Ein Programm, das Flanken zählt, sieht dann mehrere Drücke.'],
    anschluss: ['Üblich: Eingang ↔ Taster ↔ GND und im Sketch INPUT_PULLUP. Dann ist der Eingang losgelassen HIGH und gedrückt LOW.', 'Gegen 3,3 V geschaltet braucht der Eingang INPUT_PULLDOWN (gedrückt = HIGH).'],
    machinula: ['Im Lauf mit der Maus auf den Taster drücken und halten; Loslassen öffnet ihn wieder.', 'Eigenschaft „prellt“ (Kontextmenü beim Bearbeiten): dann prellt der Taster wie ein echter einige Millisekunden lang.', 'Der blaue Taster B1 auf der Platine liegt an PC13 gegen GND (INPUT_PULLUP).'],
    code: `const uint32_t S1 = PB14;       // Taster gegen GND
const uint32_t LED1 = PB2;

void setup() {
  pinMode(S1, INPUT_PULLUP);      // interner Pull-up: losgelassen HIGH
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(S1) == LOW) {   // gedrückt = LOW
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);                      // Abtastzeit 10 ms
}
`,
  },
  tmp36: {
    kurz: 'Der TMP36 ist ein Temperatursensor, der die Temperatur als Spannung ausgibt.',
    pins: [['+', 'Versorgung +V_S (2,7 … 5,5 V) – an 3V3'], ['U', 'Ausgang V_OUT – an einen Analogeingang (z. B. A0)'], ['-', 'GND']],
    daten: ['Messbereich −40 … +125 °C, Genauigkeit etwa ±2 °C', 'Kennlinie: 10 mV pro °C, 500 mV bei 0 °C (750 mV bei 25 °C)', 'Versorgung 2,7 … 5,5 V, Strom unter 50 µA'],
    funktion: ['Im Sensor steckt eine Halbleiterschaltung, deren Spannung linear mit der Temperatur steigt: U = 0,5 V + 0,01 V/°C · ϑ.',
      'Umgekehrt: ϑ = (U − 0,5 V) · 100 °C/V. Der ADC des STM32C031 misst mit 10 Bit (0 … 1023) im Bereich 0 … 3,3 V.'],
    anschluss: ['+ an 3V3, − an GND, U an einen Analogeingang (A0 … A5). Kein Widerstand nötig.', 'Achtung Polung: Vertauschte Versorgung macht den echten Sensor heiß und zerstört ihn.'],
    machinula: ['Im Lauf den Zeiger auf den Sensor setzen und die Temperatur am Regler oder mit − und + einstellen. Ziehen nach oben/unten und das Mausrad gehen auch.', 'Startwert (z. B. 20 °C) im Kontextmenü beim Bearbeiten.', 'Ohne Versorgung (+ oder − offen) meldet die Prüfung des Aufbaus einen Hinweis.'],
    code: `const uint32_t TMP = A0;        // Ausgang U des TMP36

void setup() {
  Serial.begin(9600);
}

void loop() {
  int roh = analogRead(TMP);      // 0 ... 1023 (10 Bit)
  float u = roh * 3.3 / 1023;     // Spannung in V
  float t = (u - 0.5) * 100;      // 10 mV/°C, 0,5 V bei 0 °C
  Serial.print("Temperatur: ");
  Serial.println(t);
  delay(500);
}
`,
  },
  kondensator: {
    kurz: 'Ein Kondensator speichert Ladung. Seine Spannung ändert sich nicht sprunghaft, sondern lädt und entlädt sich über einen Widerstand.',
    pins: [['1', 'Anschluss 1, beim Elko + (langes Bein) – an die höhere Spannung'], ['2', 'Anschluss 2, beim Elko − (heller Streifen)']],
    daten: ['Kapazität in Farad: 1 µF = 1000 nF = 1 000 000 pF', 'Elektrolytkondensator (Elko, ab 1 µF): gepolt; Keramikkondensator: beliebig einbauen', 'Zeitkonstante τ = R · C: nach τ ist der Kondensator auf etwa 63 % geladen, nach 5 τ fast voll'],
    funktion: ['Über einen Widerstand an eine Spannung gelegt, steigt die Kondensatorspannung nach einer e-Funktion an: u(t) = U · (1 − e^(−t/τ)) (RC-Glied).', 'Beim Entladen über den Widerstand gilt u(t) = U · e^(−t/τ).'],
    anschluss: ['RC-Glied: Ausgang → Widerstand → Kondensator → GND; die Spannung am Kondensator mit analogRead messen.', 'Nie ohne Widerstand an einen Ausgang legen: Der Ladestrom überlastet den Pin.'],
    machinula: ['Kapazität beim Bearbeiten im Kontextmenü (Rechtsklick) wählen, 1 nF bis 1000 µF.', 'Im Lauf mit Rechtsklick auf die Leitung eine Messspitze setzen: Die Ladekurve steht unter „Signale“.', 'Ein verpolter Elko wird in der Prüfung gemeldet.'],
    code: `const uint32_t AUS = D7;        // D7 → 10 kΩ → + Kondensator (10 µF) → GND
const uint32_t MESS = A0;       // A0 an + des Kondensators

void setup() {
  Serial.begin(9600);
  pinMode(AUS, OUTPUT);
}

void loop() {
  digitalWrite(AUS, HIGH);      // laden, tau = 10 kΩ · 10 µF = 0,1 s
  delay(100);                   // nach tau: etwa 63 % von 1023
  Serial.print("nach tau: ");
  Serial.println(analogRead(MESS));
  delay(900);
  digitalWrite(AUS, LOW);       // entladen
  delay(1000);
}
`,
  },
  tlc555: {
    kurz: 'Der TLC555 ist ein Timer-Baustein. Mit Widerständen und einem Kondensator erzeugt er Takte oder einzelne Pulse.',
    pins: [['GND', 'Pin 1: Masse'], ['TRIG', 'Pin 2: Trigger – unter ⅓ VDD wird OUT HIGH'], ['OUT', 'Pin 3: Ausgang'], ['RESET', 'Pin 4: LOW setzt OUT auf LOW; unbenutzt an VDD'],
      ['CONT', 'Pin 5: Steuerspannung (⅔ VDD); unbenutzt offen oder mit 10 nF an GND'], ['THRES', 'Pin 6: Schwelle – über ⅔ VDD wird OUT LOW'], ['DISCH', 'Pin 7: Entladeschalter, bei OUT = LOW nach GND durchgeschaltet'], ['VDD', 'Pin 8: Versorgung 2 … 15 V – hier an 3V3']],
    daten: ['Versorgung 2 … 15 V; an 3V3 passt der Ausgang direkt zum Controller', 'Schaltschwellen ⅓ VDD und ⅔ VDD (1,1 V und 2,2 V an 3,3 V)', 'Ausgang bei 3 V: LOW etwa 0,07 V bei 1 mA, HIGH etwa 0,15 V unter VDD bei 0,3 mA', 'RESET schaltet bei etwa 1,1 V', 'Datenblatt: Texas Instruments SLFS043'],
    funktion: ['Zwei Komparatoren vergleichen TRIG mit ⅓ VDD und THRES mit ⅔ VDD. Sie setzen ein Flipflop und setzen es zurück. Das Flipflop steuert OUT und den Entladeschalter an DISCH.',
      'Astabil (Takt): Der Kondensator pendelt zwischen ⅓ und ⅔ VDD. f ≈ 1,44 / ((R1 + 2 · R2) · C), Tastgrad = (R1 + R2) / (R1 + 2 · R2).',
      'Monostabil (ein Puls je Trigger): t ≈ 1,1 · R · C.'],
    anschluss: ['Immer: VDD an 3V3, GND an GND, RESET an VDD.', 'Astabil: VDD → R1 → DISCH → R2 → THRES und TRIG → Kondensator → GND. R1 mindestens 1 kΩ.', 'Monostabil: VDD → R → THRES und DISCH → Kondensator → GND; Taster von TRIG nach GND und 10 kΩ von TRIG nach VDD.'],
    machinula: ['Die Betriebsart ergibt sich nur aus der Verdrahtung.', 'Im Lauf eine Messspitze an den Kondensator setzen: Unter „Signale“ sieht man die Kurve zwischen 1,1 V und 2,2 V.'],
    besonderheiten: ['pulseIn misst mit STM32duino nur an Pins mit Nummer 0 … 7 richtig, z. B. an D6 (PB5) oder PB2. An den anderen Pins, z. B. D7 (PA15), misst es falsch.', 'Bei Frequenzen über etwa 2 kHz kann die Simulation langsamer als in Echtzeit laufen.'],
    code: `const uint32_t TAKT = D6;       // Ausgang OUT des TLC555

void setup() {
  Serial.begin(9600);
  pinMode(TAKT, INPUT);
}

void loop() {
  unsigned long tHigh = pulseIn(TAKT, HIGH, 3000000);   // in µs, wartet höchstens 3 s
  unsigned long tLow = pulseIn(TAKT, LOW, 3000000);
  if (tHigh > 0 && tLow > 0) {
    Serial.print("f = ");
    Serial.print(1000000.0 / (tHigh + tLow));
    Serial.println(" Hz");
  }
}
`,
  },
  dip8: {
    kurz: 'Ein DIP-Schalter enthält acht kleine Schalter, z. B. zum Einstellen einer Adresse oder eines Startwerts.',
    pins: [['1 … 8', 'unten: eine Seite der Schalter 1 … 8'], ['16 … 9', 'oben: Gegenseite, Schalter n liegt zwischen Pin n und Pin 17 − n']],
    daten: ['8 einzelne Schließer im Gehäuse DIP-16', 'nur für kleine Ströme, zum Einstellen und nicht zum häufigen Schalten'],
    funktion: ['Jeder Schieber verbindet in Stellung ON seine beiden Anschlüsse. Die acht Schalter sind voneinander unabhängig.', 'Liest man sie als Binärzahl, ergeben acht Schalter die Werte 0 … 255.'],
    anschluss: ['Eine Reihe gemeinsam an GND, die andere an Eingänge, im Sketch INPUT_PULLUP: ON = LOW.'],
    machinula: ['Im Lauf auf einen Schieber klicken.', 'Start-Stellung beim Bearbeiten im Kontextmenü: Zahl 0 … 255, Schalter 1 hat den Wert 1.'],
    besonderheiten: ['Echte Schalter prellen beim Umschalten, in Machinula schalten sie sauber.'],
    code: `const uint32_t DIP[8] = {D2, D3, D4, D5, D6, D7, D8, D9};   // Schalter 1 … 8 gegen GND
int alt = -1;

void setup() {
  Serial.begin(9600);
  for (int i = 0; i < 8; i++) {
    pinMode(DIP[i], INPUT_PULLUP);
  }
}

void loop() {
  int wert = 0;
  for (int i = 0; i < 8; i++) {
    if (digitalRead(DIP[i]) == LOW) {   // ON = LOW
      wert = wert + (1 << i);           // Schalter 1 zählt 1, Schalter 2 zählt 2, dann 4 …
    }
  }
  if (wert != alt) {
    Serial.print("Wert: ");
    Serial.println(wert);
    alt = wert;
  }
  delay(20);
}
`,
  },
  endschalter: {
    kurz: 'Ein Endschalter meldet, dass ein bewegtes Teil seine Endlage erreicht hat.',
    pins: [['COM', 'gemeinsamer Anschluss'], ['NO', 'Schließer (normally open): betätigt mit COM verbunden'], ['NC', 'Öffner (normally closed): in Ruhe mit COM verbunden']],
    daten: ['Mikroschalter mit Rollenhebel, 1 Umschalter'],
    funktion: ['Drückt ein Teil auf den Hebel, springt der Kontakt um: COM–NC öffnet und COM–NO schließt.', 'Sicherheitsschaltungen benutzen den Öffner (NC). Bricht ein Draht, meldet der Eingang dasselbe wie „betätigt“, und die Maschine hält an.'],
    anschluss: ['COM an GND, NC an den Eingang, im Sketch INPUT_PULLUP: in Ruhe LOW, betätigt oder Drahtbruch HIGH.', 'Mit NO statt NC ist es umgekehrt: betätigt = LOW.'],
    machinula: ['Im Lauf klicken: betätigen, noch einmal klicken: loslassen.', 'Startzustand beim Bearbeiten im Kontextmenü.'],
    besonderheiten: ['Ein echter Endschalter prellt beim Umschalten einige Millisekunden, in Machinula schaltet er sauber. Für echte Anlagen im Sketch entprellen.'],
    code: `const uint32_t ENDE = D2;       // Öffner (NC) gegen GND
const uint32_t LED1 = D7;

void setup() {
  pinMode(ENDE, INPUT_PULLUP);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(ENDE) == HIGH) {   // betätigt (oder Draht gebrochen)
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
`,
  },
  gabel: {
    kurz: 'Eine Gabellichtschranke erkennt ohne Berührung, ob etwas in ihrem Spalt ist – z. B. zum Zählen oder für die Drehzahl.',
    pins: [['VCC', 'Versorgung 3,3 V'], ['GND', 'Masse'], ['DO', 'Digitalausgang: unterbrochen = HIGH, frei = LOW']],
    daten: ['Modul mit Infrarot-LED, Fototransistor und Komparator LM393', 'Versorgung 3,3 … 5 V; der Ausgang folgt der Versorgung, deshalb hier 3V3'],
    funktion: ['Auf einer Seite der Gabel sitzt eine Infrarot-LED, auf der anderen ein Fototransistor. Eine Blende im Spalt unterbricht das Licht.', 'Der Komparator macht daraus ein sauberes digitales Signal. Sein Ausgang hat einen offenen Kollektor, ein Pull-up von 10 kΩ sitzt auf dem Modul.'],
    anschluss: ['VCC an 3V3, GND an GND, DO direkt an einen Eingang (INPUT).'],
    machinula: ['Im Lauf klicken: Die Blende kommt in den Spalt, noch einmal klicken: Sie geht heraus.', 'Die grüne LED auf dem Modul leuchtet, solange das Licht frei ist.'],
    besonderheiten: ['In Machinula gilt: unterbrochen = HIGH. Bei manchen Modulen ist es umgekehrt. Am echten Modul zuerst nachmessen.', 'Der Ausgang führt den Pegel der Versorgung: an 5 V auch 5 V.'],
    code: `const uint32_t SCHRANKE = D2;   // DO des Moduls
int anzahl = 0;
int alt = LOW;

void setup() {
  Serial.begin(9600);
  pinMode(SCHRANKE, INPUT);
}

void loop() {
  int neu = digitalRead(SCHRANKE);
  if (neu == HIGH && alt == LOW) {   // steigende Flanke: Licht gerade unterbrochen
    anzahl = anzahl + 1;
    Serial.print("Anzahl: ");
    Serial.println(anzahl);
  }
  alt = neu;
}
`,
  },
  pir: {
    kurz: 'Der HC-SR501 meldet Bewegungen von Menschen und Tieren über deren Wärmestrahlung.',
    pins: [['VCC', 'Versorgung 5 V'], ['OUT', 'Ausgang 3,3 V: Bewegung = HIGH'], ['GND', 'Masse']],
    daten: ['Versorgung 4,5 … 20 V, Ausgang HIGH = 3,3 V', 'Reichweite bis etwa 7 m, Winkel etwa 110°', 'Haltezeit am Einsteller: etwa 5 s bis 5 min'],
    funktion: ['Ein pyroelektrischer Sensor (PIR) reagiert auf Änderungen der Infrarotstrahlung. Die weiße Linsenkuppel teilt das Sichtfeld in Zonen. Geht ein Mensch von Zone zu Zone, ändert sich das Signal.', 'Nach einer Bewegung bleibt OUT für die Haltezeit HIGH. Jede weitere Bewegung startet die Haltezeit neu.'],
    anschluss: ['VCC an 5V, GND an GND, OUT direkt an einen Eingang (INPUT).'],
    machinula: ['Im Lauf klicken: eine Bewegung.', 'Haltezeit beim Bearbeiten im Kontextmenü (Vorgabe 3 s).'],
    besonderheiten: ['Nach dem Einschalten braucht der echte Sensor etwa eine Minute. In dieser Zeit kann er bis zu dreimal ohne Bewegung melden. In Machinula ist er sofort bereit.', 'Nach der Haltezeit ist der echte Sensor kurz gesperrt, üblich sind 2,5 s. In Machinula gibt es diese Sperrzeit nicht.', 'Machinula rechnet mit der Steckbrücke auf H: Jede Bewegung startet die Haltezeit neu. Auf L zählt nur die erste Bewegung.', 'Die Vorgabe 3 s ist kürzer als bei vielen echten Modulen, damit man im Unterricht nicht lange wartet.'],
    code: `const uint32_t MELDER = D2;     // OUT des HC-SR501
const uint32_t LED1 = D7;

void setup() {
  pinMode(MELDER, INPUT);
  pinMode(LED1, OUTPUT);
}

void loop() {
  if (digitalRead(MELDER) == HIGH) {   // Bewegung
    digitalWrite(LED1, HIGH);
  } else {
    digitalWrite(LED1, LOW);
  }
  delay(10);
}
`,
  },
  drehgeber: {
    kurz: 'Der KY-040 ist ein Drehknopf ohne Anschlag. Er meldet jede Raste und die Drehrichtung; drücken kann man ihn auch.',
    pins: [['CLK', 'Spur A'], ['DT', 'Spur B'], ['SW', 'Taster gegen GND'], ['+', 'Versorgung 3,3 V für die Pull-ups'], ['GND', 'Masse']],
    daten: ['20 Rasten je Umdrehung', 'Pull-ups 10 kΩ für CLK und DT auf dem Modul, für SW keiner'],
    funktion: ['Zwei Kontakte schalten beim Drehen versetzt nach GND. In der Raste sind beide offen, also HIGH.', 'Rechts herum fällt zuerst CLK, links herum zuerst DT. Fällt CLK und ist DT noch HIGH, wurde also rechts gedreht.', 'So wird aus zwei Signalen mit Versatz (Quadratur) eine Position mit Richtung.'],
    anschluss: ['+ an 3V3, GND an GND, CLK und DT an Eingänge (INPUT genügt), SW mit INPUT_PULLUP.', 'CLK am besten an einen Interrupt: Eine Raste dauert nur wenige Millisekunden.'],
    machinula: ['Im Lauf den Zeiger auf den Drehgeber setzen: Die Pfeile (oder das Mausrad) drehen je Schritt um eine Raste. Knopf mit gehaltener Maustaste drücken.'],
    besonderheiten: ['Echte Kontakte prellen, in Machinula schalten sie sauber. Mit dem echten Drehgeber zählt das Beispiel deshalb manchmal zu viel; dann im Interrupt entprellen.', 'In Machinula dauert eine Raste immer 8 ms, die Flanken liegen je 2 ms auseinander.', 'SW hat auf dem Modul keinen Pull-up: Ohne INPUT_PULLUP hängt der Eingang in der Luft.'],
    code: `const uint32_t CLK = D2;
const uint32_t DT = D3;
const uint32_t SW = D4;
volatile int stand = 0;
int alt = 0;

void drehen() {                   // bei jeder fallenden Flanke an CLK
  if (digitalRead(DT) == HIGH) {
    stand = stand + 1;            // rechts
  } else {
    stand = stand - 1;            // links
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(CLK, INPUT);
  pinMode(DT, INPUT);
  pinMode(SW, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(CLK), drehen, FALLING);
}

void loop() {
  if (digitalRead(SW) == LOW) {   // Knopf gedrückt: auf 0 stellen
    stand = 0;
  }
  if (stand != alt) {
    alt = stand;
    Serial.print("Stand: ");
    Serial.println(alt);
  }
  delay(10);
}
`,
  },
  ultraschall: {
    kurz: 'Der HC-SR04P misst Abstände mit Ultraschall. Er ist die Ausführung für 3,3 V.',
    pins: [['VCC', 'Versorgung 3,3 V'], ['Trig', 'Eingang: HIGH-Puls von mindestens 10 µs startet eine Messung'], ['Echo', 'Ausgang: HIGH-Puls, so lang wie die Laufzeit des Schalls'], ['GND', 'Masse']],
    daten: ['Messbereich 2 … 400 cm, Genauigkeit etwa 3 mm, Messwinkel etwa 15°', 'Ultraschall mit 40 kHz', 'Versorgung 3,3 … 5 V; Echo hat den Pegel der Versorgung, deshalb hier 3V3'],
    funktion: ['Nach dem Puls an Trig sendet der Sensor einen kurzen Ultraschall-Ton. Echo ist so lange HIGH, wie der Schall zum Hindernis und zurück braucht.', 'Schallgeschwindigkeit 343 m/s bei 20 °C: 1 cm Abstand sind 2 cm Weg, also etwa 58,3 µs. Abstand in cm = Pulsdauer in µs / 58,3.'],
    anschluss: ['VCC an 3V3, GND an GND, Trig an einen Ausgang, Echo an einen Eingang.'],
    machinula: ['Im Lauf den Zeiger auf den Sensor setzen und den Abstand am Regler oder mit − und + einstellen. Ziehen nach oben/unten und das Mausrad gehen auch.', 'Abstand am Start beim Bearbeiten im Kontextmenü.'],
    besonderheiten: ['pulseIn misst mit STM32duino nur an Pins mit Nummer 0 … 7 richtig, z. B. an D6 (PB5) oder PB2. An den anderen Pins, z. B. D7 (PA15), misst es falsch.', 'Zwischen zwei Messungen mindestens 60 ms warten, damit kein altes Echo stört.', 'Nur die Ausführung für 3,3 V (HC-SR04P) verwenden. Der ältere HC-SR04 braucht 5 V und gibt an Echo 5 V aus.', 'Machinula misst genau und immer mit Echo. Echte Messwerte schwanken etwas. Schräge oder weiche Flächen werfen den Schall schlecht zurück, dann fehlt das Echo und pulseIn liefert 0.', 'Echo beginnt in Machinula 0,45 ms nach dem Trig-Puls. Das ist ein angenommener Wert.'],
    code: `const uint32_t TRIG = D5;
const uint32_t ECHO = D6;       // PB5: pulseIn braucht einen Pin mit Nummer 0 … 7

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  digitalWrite(TRIG, LOW);
}

void loop() {
  digitalWrite(TRIG, HIGH);     // Messung starten
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long dauer = pulseIn(ECHO, HIGH, 30000);   // in µs, wartet höchstens 30 ms
  Serial.print("Abstand: ");
  Serial.println(dauer / 58.3);                       // in cm
  delay(200);
}
`,
  },

  bc547: {
    kurz: 'Der BC547 ist ein NPN-Transistor. Ein kleiner Strom in die Basis schaltet einen größeren Strom vom Kollektor zum Emitter.',
    pins: [['C', 'Kollektor: an den Verbraucher'], ['B', 'Basis: über einen Widerstand (z. B. 1 kΩ) an einen Ausgang'], ['E', 'Emitter: an GND']],
    daten: ['Kollektorstrom höchstens 100 mA, Spannung U_CE höchstens 45 V', 'Stromverstärkung B der Gruppe B (BC547B): 200 … 450', 'Basis-Emitter-Spannung etwa 0,7 V', 'Restspannung U_CE im eingeschalteten Zustand: etwa 0,1 V bei 10 mA, 0,2 V bei 100 mA'],
    funktion: ['Liegt der Ausgang auf HIGH, fließt ein Basisstrom I_B = (3,3 V − 0,7 V) / R_B, bei 1 kΩ also etwa 2,6 mA. Der Transistor leitet, der Verbraucher liegt an GND.', 'Bei LOW fließt kein Basisstrom, der Transistor sperrt.', 'Als Schalter muss er übersteuert sein: Der Basisstrom soll deutlich größer sein als I_C / B. Sonst bleibt am Transistor viel Spannung stehen und er wird heiß.'],
    anschluss: ['Verbraucher zwischen Versorgung und C, E an GND, B über 1 kΩ an einen Ausgang.', 'So lassen sich auch Verbraucher an 5 V schalten. Der Pin sieht nur die 0,7 V an der Basis.'],
    machinula: ['Der gelbe Pfeil zeigt, dass Kollektorstrom fließt.', 'Den Strom zeigt die Wertanzeige am Bauteil, die Spannung am Kollektor eine Messspitze.'],
    besonderheiten: ['Der Transistor kehrt um: Ausgang HIGH zieht den Kollektor auf LOW. Der Verbraucher ist dabei an.', 'Nie ohne Basiswiderstand anschließen, sonst fließt zu viel Strom aus dem Pin.', 'Spulen (auch Motor und Relais) brauchen eine Freilaufdiode. Die Spannungsspitze beim Abschalten zerstört sonst den Transistor. Machinula rechnet sie nur beim Bauteil Spule.', 'Über 100 mA warnt Machinula nur. Ein echter BC547 geht dabei kaputt. Der Kleinmotor zieht beim Anlaufen mehrere 100 mA und ist für den BC547 zu groß.', 'Machinula rechnet fest mit B = 200. Echte Transistoren streuen stark, deshalb den Basisstrom großzügig wählen.', 'Die Reihenfolge der Beine (C, B, E) gilt für den BC547. Andere Typen sind anders belegt, z. B. der 2N2222.'],
    code: `const uint32_t TRANSISTOR = D7;  // -> 1 kΩ -> Basis; LED mit 150 Ω zwischen 5V und Kollektor

void setup() {
  pinMode(TRANSISTOR, OUTPUT);
}

void loop() {
  digitalWrite(TRANSISTOR, HIGH);  // Transistor leitet, LED an
  delay(500);
  digitalWrite(TRANSISTOR, LOW);   // Transistor sperrt, LED aus
  delay(500);
}
`,
  },
  diode: {
    kurz: 'Die 1N4148 ist eine schnelle kleine Diode. Sie lässt Strom nur von der Anode zur Kathode durch.',
    pins: [['A', 'Anode'], ['K', 'Kathode, am schwarzen Ring zu erkennen']],
    daten: ['Durchlassspannung etwa 0,7 V, höchstens 1 V bei 10 mA', 'Dauerstrom höchstens 200 mA', 'Sperrspannung 75 V, kurzzeitig 100 V', 'schaltet in 4 ns um'],
    funktion: ['In Durchlassrichtung fallen etwa 0,7 V ab. In Sperrrichtung fließt praktisch kein Strom.', 'Als Freilaufdiode liegt sie parallel zu einer Spule und ist im Betrieb gesperrt. Beim Abschalten will der Spulenstrom weiterfließen. Er fließt dann im Kreis durch die Diode, die Spannung am Transistor bleibt klein.'],
    anschluss: ['Freilaufdiode: Kathode (Ring) an die Versorgung, Anode an den Kollektor des Transistors.', 'Sonst immer mit einem Widerstand in Reihe, der den Strom begrenzt.'],
    machinula: ['Der gelbe Pfeil zeigt, dass Strom fließt.'],
    besonderheiten: ['Die Wirkung einer Freilaufdiode zeigt Machinula nur beim Bauteil Spule. Beim Motor rechnet Machinula keine Induktivität. Fehlt die Diode an Motor oder Spule mit BC547, steht ein Hinweis in der Prüfung.', 'Falsch herum eingebaut schließt eine Freilaufdiode die Versorgung über den Transistor kurz. Machinula warnt dann vor zu hohem Strom.', 'Für größere Motoren ist die 1N4148 zu schwach. Dort nimmt man z. B. eine 1N4001 oder 1N5819.', 'Die Durchlassspannung sinkt, wenn die Diode warm wird (etwa 2 mV je °C). Machinula rechnet ohne Temperatur.'],
    code: `const uint32_t AUSGANG = D7;     // -> 220 Ω -> Anode, Kathode an GND
const uint32_t MESSUNG = A0;     // an der Anode

void setup() {
  Serial.begin(9600);
  pinMode(AUSGANG, OUTPUT);
  digitalWrite(AUSGANG, HIGH);
}

void loop() {
  float u = analogRead(MESSUNG) * 3.3 / 1023;
  Serial.print("U_F = ");         // Durchlassspannung in V
  Serial.println(u);
  delay(500);
}
`,
  },
  motor: {
    kurz: 'Kleiner Gleichstrommotor (Bauform 130) mit Flügel. Die Drehzahl hängt von der Spannung ab, die Drehrichtung von der Polung.',
    pins: [['1', 'Anschluss 1: + an 1 dreht rechts herum'], ['2', 'Anschluss 2: + an 2 dreht links herum']],
    daten: ['Beispielmotor: 3 … 6 V, bei 6 V ohne Last 11500 1/min und 70 mA', 'Strom beim Anlaufen oder blockiert: 800 mA bei 6 V', 'Widerstand der Wicklung etwa 7,5 Ω'],
    funktion: ['Beim Einschalten begrenzt nur der Widerstand der Wicklung den Strom, deshalb ist der Anlaufstrom groß. Dreht der Motor, erzeugt er eine Gegenspannung, und der Strom sinkt.', 'Mit PWM stellt man die mittlere Spannung und damit die Drehzahl ein.'],
    anschluss: ['Nie direkt an einen Pin: Der liefert höchstens etwa 25 mA.', 'An OUT1 und OUT2 des Motortreibers DRV8833 anschließen.'],
    machinula: ['Mit dem Zeiger auf dem Motor erscheinen Drehzahl und Strom. Der Pfeil zeigt die Drehrichtung.', 'Der Flügel ist 60-mal langsamer gezeichnet, als er sich dreht.'],
    besonderheiten: ['Kleiner Tastgrad: Der Motor läuft nicht an, weil die Haftreibung zu groß ist. Zum Anfahren kurz einen größeren Wert ausgeben.', 'Der Motor läuft nach dem Abschalten kurz nach. Vor dem Umpolen anhalten, sonst fließt ein sehr großer Strom.', 'Einen echten Motor aus einer eigenen Versorgung speisen und die GND-Anschlüsse verbinden. Am USB-Anschluss bricht beim Anlaufen leicht die Spannung ein, dann startet der Controller neu. In Machinula bleibt die Versorgung immer stabil.', 'Echte Motoren stören mit ihren Bürsten. Ein Kondensator mit 100 nF direkt am Motor hilft.', 'Widerstand, Leerlaufstrom und Drehzahl stammen aus den Daten eines Motors der Bauform 130. Die Last durch den Flügel, der Losbrechstrom (0,15 A) und die Anlaufzeit (Zeitkonstante 0,1 s) sind angenommen. Machinula rechnet ohne Induktivität.'],
    code: `const uint32_t IN1 = D5;         // DRV8833, Motor an OUT1 und OUT2
const uint32_t IN2 = D9;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  digitalWrite(IN2, LOW);         // Drehrichtung rechts
}

void loop() {
  analogWrite(IN1, 255);          // volle Drehzahl
  delay(1500);
  analogWrite(IN1, 100);          // langsamer
  delay(1500);
  analogWrite(IN1, 0);            // Motor läuft aus
  delay(1500);
}
`,
  },
  drv8833: {
    kurz: 'Der DRV8833 enthält zwei H-Brücken. Damit steuert ein Controller zwei Gleichstrommotoren in beide Richtungen oder einen bipolaren Schrittmotor.',
    pins: [['IN1', 'Eingang für OUT1'], ['IN2', 'Eingang für OUT2'], ['VCC', 'Versorgung für Motor und Baustein, 2,7 … 10,8 V'], ['GND', 'Masse'], ['IN3', 'Eingang für OUT3'], ['IN4', 'Eingang für OUT4'], ['EEP', 'LOW = Schlafmodus (nSLEEP), offen = wach'], ['OUT1', 'Motor 1'], ['OUT2', 'Motor 1'], ['OUT3', 'Motor 2'], ['OUT4', 'Motor 2'], ['ULT', 'Störung (nFAULT): LOW bei Überstrom oder Überhitzung, braucht einen Pull-up']],
    daten: ['Versorgung 2,7 … 10,8 V, Eingänge ab 2 V HIGH (EEP ab 2,5 V)', 'je Brücke 1,5 A dauernd, 2 A kurzzeitig (je nach Gehäuse weniger)', 'Widerstand der eingeschalteten Schalter zusammen 0,36 Ω', 'Eingänge mit Pull-down 150 kΩ'],
    funktion: ['Eine H-Brücke besteht aus vier Schaltern. Sie legt den Motor wahlweise mit + an OUT1 oder mit + an OUT2 an die Versorgung.', 'IN1 HIGH und IN2 LOW: rechts. IN1 LOW und IN2 HIGH: links. Beide LOW: Leerlauf, der Motor läuft aus. Beide HIGH: Der Motor ist kurzgeschlossen und bremst.', 'Für die Drehzahl gibt man an einem Eingang PWM aus.'],
    anschluss: ['VCC an 5V, GND an GND, IN1 und IN2 an PWM-fähige Pins, den Motor an OUT1 und OUT2.'],
    machinula: ['Der gelbe Pfeil zeigt je Brücke die Stromrichtung im Motor.', 'Mit dem Zeiger auf dem Treiber erscheint „Schlafmodus“, wenn EEP LOW ist. Fehlende Versorgung meldet die Prüfung des Aufbaus.'],
    besonderheiten: ['PWM an IN1 bei IN2 = LOW: In den Pausen läuft der Motor frei. Schon kleine Werte ergeben viel Drehzahl. PWM an IN2 bei IN1 = HIGH: In den Pausen bremst der Motor. Die Drehzahl folgt dem Tastgrad fast gleichmäßig, dafür zählt der Wert umgekehrt (0 = volle Drehzahl).', 'Für beide Richtungen mit PWM braucht der Motor zwei Pins mit eigenem Timer-Kanal, z. B. D5 und D9. Nicht zusammen gehen D6 und D9, D3 und D10 sowie D7 und D11, denn sie teilen sich je einen Kanal.', 'Nach dem Aufwecken mit EEP 1 ms warten. Machinula schaltet sofort.', 'EEP ist im Baustein nach GND gezogen. Auf vielen Modulen hält eine Lötbrücke EEP auf HIGH, auf manchen fehlt sie. Dann EEP mit 3V3 verbinden. Machinula rechnet mit einem Pull-up von 47 kΩ (angenommen).', 'Die Namen EEP und ULT stehen so auf den Modulen. Im Datenblatt heißen sie nSLEEP und nFAULT. Bei anderen Modulen sind die Anschlüsse anders angeordnet.', 'Machinula meldet an ULT nie eine Störung und begrenzt den Strom nicht.'],
    code: `const uint32_t IN1 = D5;         // Motor an OUT1 und OUT2
const uint32_t IN2 = D9;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
}

// v = -255 ... 255, negativ = links herum
void fahre(int v) {
  if (v >= 0) {
    analogWrite(IN1, 255);        // rechts, in den Pausen bremsen
    analogWrite(IN2, 255 - v);
  } else {
    analogWrite(IN1, 255 + v);
    analogWrite(IN2, 255);        // links, in den Pausen bremsen
  }
}

void loop() {
  fahre(200);
  delay(1500);
  fahre(0);                       // anhalten
  delay(500);
  fahre(-200);
  delay(1500);
  fahre(0);
  delay(500);
}
`,
  },
  schrittmotor: {
    kurz: 'Der 28BYJ-48 ist ein kleiner Schrittmotor mit Getriebe. Die Treiberplatine mit dem ULN2003A schaltet seine vier Spulen.',
    pins: [['IN1', 'HIGH = Spule A an'], ['IN2', 'HIGH = Spule B an'], ['IN3', 'HIGH = Spule C an'], ['IN4', 'HIGH = Spule D an'], ['-', 'GND'], ['+', 'Versorgung 5 V']],
    daten: ['Versorgung 5 V, Spulenwiderstand 50 Ω, etwa 80 mA je Spule', 'Schrittwinkel im Halbschritt 5,625° / 64, also 4096 Halbschritte je Umdrehung', 'Schrittfrequenz laut Datenblatt mindestens 600 je Sekunde aus dem Stand, 1000 je Sekunde mit Beschleunigen', 'ULN2003A: Restspannung etwa 0,9 V, schaltet mit 3,3 V am Eingang sicher'],
    funktion: ['Eingeschaltete Spulen ziehen den Läufer in eine Stellung. Schaltet man die Spulen der Reihe nach weiter, dreht er sich Schritt für Schritt.', 'Halbschritt: abwechselnd eine und zwei Spulen, A, AB, B, BC, C, CD, D, DA. Vollschritt: nur AB, BC, CD, DA, das sind 2048 Schritte je Umdrehung.', 'In umgekehrter Reihenfolge dreht der Motor zurück.'],
    anschluss: ['+ an 5V, − an GND, IN1 bis IN4 an vier Ausgänge. Der Motor steckt schon an der Platine.'],
    machinula: ['Der Zeiger sitzt auf der Abtriebswelle, den Winkel zeigt die Anzeige am Bauteil. Die LEDs A bis D zeigen die eingeschalteten Spulen.', 'Zu schnelle Schritte meldet Machinula: Der Motor verliert Schritte.'],
    besonderheiten: ['Der Motor meldet seine Stellung nicht zurück. Das Programm muss die Schritte zählen. Eine Nullstellung braucht einen Endschalter.', 'Zwischen zwei Schritten 2 ms warten. Bei zu kurzer Wartezeit brummt der Motor und bleibt stehen.', 'Die Bibliothek Stepper erwartet die Pins in der Reihenfolge IN1, IN3, IN2, IN4.', 'Im Stand alle vier Ausgänge auf LOW setzen, sonst fließt weiter Strom und der Motor wird warm. Das Getriebe hält die Stellung.', 'Das echte Getriebe hat das Verhältnis 63,68 : 1, eine Umdrehung sind also etwa 4076 Halbschritte. Machinula rechnet mit 4096 wie das Datenblatt. Außerdem hat ein echtes Getriebe etwas Spiel.', 'Angenommen sind: rechts herum bei der Reihenfolge A, B, C, D, und ein Spulenmuster muss 0,2 ms anliegen, damit der Läufer folgt. Echte Motoren schaffen oft mehr als die Frequenzen im Datenblatt.'],
    code: `const uint32_t SPULE[4] = {D2, D3, D4, D5};   // IN1 ... IN4
const byte HALBSCHRITT[8] = {0b0001, 0b0011, 0b0010, 0b0110,
                             0b0100, 0b1100, 0b1000, 0b1001};   // Bit 0 = IN1
int stellung = 0;

void schritt(int richtung) {      // 1 = rechts, -1 = links
  stellung = (stellung + richtung + 8) % 8;
  for (int i = 0; i < 4; i++) {
    digitalWrite(SPULE[i], bitRead(HALBSCHRITT[stellung], i));
  }
  delay(2);
}

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(SPULE[i], OUTPUT);
  }
}

void loop() {
  for (int i = 0; i < 1024; i++) {
    schritt(1);                   // 90 Grad rechts
  }
  delay(500);
  for (int i = 0; i < 1024; i++) {
    schritt(-1);                  // 90 Grad zurück
  }
  delay(500);
}
`,
  },
  tastatur: {
    kurz: 'Die Matrixtastatur hat 16 Tasten, braucht aber nur 8 Leitungen: 4 Zeilen und 4 Spalten.',
    pins: [['R1 … R4', 'Zeilen von oben nach unten – an vier Eingänge'], ['C1 … C4', 'Spalten von links nach rechts – an vier weitere Pins']],
    daten: ['Tasten 1 2 3 A, 4 5 6 B, 7 8 9 C, * 0 # D', '16 Schließer, keine Versorgung nötig'],
    funktion: ['Jede Taste verbindet eine Zeile mit einer Spalte. Die 5 verbindet zum Beispiel R2 mit C2.', 'Der Controller legt immer nur eine Spalte auf LOW und liest dann die vier Zeilen. Ist eine Zeile LOW, ist die Taste an dieser Kreuzung gedrückt. Danach kommt die nächste Spalte dran.'],
    anschluss: ['Zeilen an vier Pins mit INPUT_PULLUP, Spalten an vier weitere Pins. Widerstände sind dann nicht nötig.'],
    machinula: ['Im Lauf eine Taste drücken und halten; Loslassen öffnet sie wieder.', 'Eigenschaft „prellt“ im Kontextmenü beim Bearbeiten: Dann prellen alle Tasten etwa 5 ms lang.'],
    besonderheiten: ['Ruhende Spalten nicht auf HIGH treiben: Zwei gedrückte Tasten in einer Zeile verbinden sonst HIGH und LOW, das ist ein Kurzschluss zwischen zwei Pins. Besser ist INPUT_PULLUP wie im Beispiel.', 'Bei drei oder mehr gedrückten Tasten kann eine weitere Taste gedrückt erscheinen, die niemand drückt.', 'Die Reihenfolge der Anschlüsse ist nicht bei jeder Tastatur gleich. Bei einer echten Tastatur mit dem Durchgangsprüfer nachmessen.'],
    code: `const uint32_t ZEILE[4] = {D2, D3, D4, D5};     // R1 ... R4
const uint32_t SPALTE[4] = {D6, D7, D8, D9};    // C1 ... C4
const char TASTE[4][5] = {"123A", "456B", "789C", "*0#D"};
char alt = 0;

char lesen() {                                  // gedrückte Taste, 0 = keine
  char taste = 0;
  for (int s = 0; s < 4; s++) {
    pinMode(SPALTE[s], OUTPUT);
    digitalWrite(SPALTE[s], LOW);               // nur diese Spalte ist LOW
    for (int z = 0; z < 4; z++) {
      if (digitalRead(ZEILE[z]) == LOW) taste = TASTE[z][s];
    }
    pinMode(SPALTE[s], INPUT_PULLUP);
  }
  return taste;
}

void setup() {
  Serial.begin(9600);
  for (int i = 0; i < 4; i++) {
    pinMode(ZEILE[i], INPUT_PULLUP);
    pinMode(SPALTE[i], INPUT_PULLUP);
  }
}

void loop() {
  char taste = lesen();
  if (taste != 0 && taste != alt) Serial.println(taste);
  alt = taste;
  delay(20);                                    // Prellen abwarten
}
`,
  },
  rfid: {
    kurz: 'Der RFID-Leser ID-12LA liest die Nummer einer 125-kHz-Karte und schickt sie als Text über eine UART-Leitung.',
    pins: [['VCC', 'Versorgung 2,8 … 5 V – an 3V3'], ['GND', 'Masse – an GND'], ['RES', 'Rücksetzen – fest mit VCC verbinden'], ['FORM', 'Datenformat – an GND für Text (ASCII)'], ['D0', 'Daten für die UART – an PB7 (D0)'], ['D1', 'Daten invertiert – bleibt frei'], ['TIR', 'HIGH, solange eine Karte vor dem Leser ist'], ['READ, CP, ANT1, ANT2', 'für Summer, andere Formate und Antenne – bleiben frei']],
    daten: ['9600 Baud, 8 Datenbits, keine Parität, 1 Stoppbit', 'Karten nach EM4001 mit 125 kHz', 'Stromaufnahme etwa 35 mA'],
    funktion: ['Kommt eine Karte in das Feld des Lesers, bekommt sie daraus ihre Energie und sendet ihre Nummer. Der Leser gibt sie einmal als Telegramm mit 16 Bytes aus.', 'Telegramm: STX (0x02), 10 Zeichen Kartennummer, 2 Zeichen Prüfsumme, CR, LF, ETX (0x03). Die Prüfsumme ist die XOR-Verknüpfung der fünf Datenbytes.'],
    anschluss: ['VCC und RES an 3V3, GND und FORM an GND, D0 des Lesers an PB7 (D0 am NUCLEO).', 'PA2 und PA3 gehören der Konsole. Deshalb braucht der Leser eine zweite UART: Serial1 an PB7 (RX) und PB6 (TX).'],
    machinula: ['Im Lauf stehen drei Karten neben dem Leser. Ein Klick hält eine Karte davor, ein zweiter nimmt sie weg.', 'Es sind dieselben Karten wie in der Lernsituation „Zutritt mit RFID-Karte“.'],
    besonderheiten: ['Der Leser hat 2 mm Stiftabstand und passt nicht ins Steckbrett. Gezeichnet ist er auf einer Adapterplatine mit 2,54 mm.', 'READ, CP und ANT haben in Machinula keine Funktion. Es gibt nur das Textformat (FORM an GND).', 'Lesereichweite und Lesefehler rechnet Machinula nicht.'],
    code: `Uart Serial1(PB7, PB6);         // RX = PB7 an D0 des Lesers

void setup() {
  Serial.begin(9600);
  Serial1.begin(9600);
}

void loop() {
  if (Serial1.available() > 0) {
    String zeile = Serial1.readStringUntil('\\n');   // bis zum Zeilenende LF
    int start = zeile.indexOf((char)0x02);           // STX = Anfang
    if (start >= 0) {
      Serial.print("Karte: ");
      Serial.println(zeile.substring(start + 1, start + 11));
    }
  }
}
`,
  },
  wlan: {
    kurz: 'Mit dem WLAN-Modul ESP32-C3 kommt der Controller ins Netz: Webseiten abrufen, MQTT, TCP, UDP und ein eigener kleiner Webserver.',
    pins: [['5V', 'Versorgung – an 5V'], ['GND', 'Masse – an GND'], ['7', 'Modul sendet (TX) – an PB7 (D0)'], ['6', 'Modul empfängt (RX) – an PB6 (D1)'], ['3V3', '3,3-V-Ausgang des Moduls – bleibt frei'], ['0 … 5, 8 … 10, 20, 21', 'ohne Funktion mit der AT-Firmware – bleiben frei']],
    daten: ['Board ESP32-C3 SuperMini mit 4 MB Flash und USB-C', 'AT-Firmware von Espressif (ESP-AT für ESP32-C3-MINI-1)', 'UART mit 115200 Baud, 8 Datenbits, keine Parität, 1 Stoppbit', 'WLAN mit 2,4 GHz, beim Senden kurzzeitig über 300 mA'],
    funktion: ['Der Controller schickt dem Modul Textzeilen (AT-Befehle), das Modul erledigt WLAN und Netzwerk und antwortet mit Text.', 'Die Bibliothek PinWlan nimmt dir die AT-Befehle ab. Sie liegt in der Arbeitsvorlage unter lib/PinWlan.', 'Abrufen: get, post. MQTT: mqtt, publish, subscribe, receive. Freie Verbindung: connect, connectUdp, send, read, close. Eigener Webserver: server, request, answer.'],
    anschluss: ['5V an 5V, GND an GND, 7 an PB7 (D0) und 6 an PB6 (D1).', 'Der RFID-Leser braucht dieselbe UART. Beide zusammen gehen nicht.'],
    machinula: ['Simuliertes Netz (Vorgabe): Jedes WLAN klappt, und jede Broker-Adresse mit Port 1883 führt zu einem eingebauten Broker. Fremde Webseiten, TCP und UDP antworten nicht.', 'Eigene Webseite: Läuft der Webserver, öffnet ein Klick auf das Modul sie neben dem Aufbau. Das geht ohne Netz und auch in der HTML-Version.', 'Echtes Netz (nur in VS Code): Rechtsklick auf das Modul → Echtes Netz. Das Modul benutzt dann die Netzverbindung des Rechners. Machinula vergisst die Einstellung beim Schließen.', 'Zeiger auf das Modul: Die Anzeige nennt den Zustand und im echten Netz die Adresse für andere Browser.', 'Echtes Netz nur mit Tempo 1× benutzen. In der Pause antwortet das Programm nicht.'],
    besonderheiten: ['Die AT-Firmware musst du einmal über USB auf das echte Modul spielen. Wie das geht, steht im Handbuch (Kapitel 5.13).', 'Das USB-Kabel am Modul abziehen, bevor 5V vom NUCLEO anliegt.', 'Grenzen: eine eigene Webseite etwa 2500 Zeichen, eine Antwort aus dem Web 1500, eine MQTT-Nachricht mit Topic 230. Alle Grenzen stehen im Handbuch (Kapitel 5.13).', 'Webserver mit Port 80: Ist der Port auf dem Rechner gesperrt oder belegt, nimmt Machinula 8080 oder den nächsten freien. Das echte Modul hat immer Port 80.', 'Bis zu 4 Browser können gleichzeitig verbunden sein. Weitere warten in Machinula kurz, das echte Modul weist sie ab.', 'Fällt der Broker aus, verbindet sich das Modul nach etwa 10 s von selbst neu und abonniert wieder.', 'Zertifikate prüft das Modul nicht, weder bei https noch bei MQTT mit Port 8883 (verschlüsselt). Auf öffentlichen Brokern kann jeder mitlesen, also nichts Persönliches senden.', 'Ein Befehl darf höchstens 256 Zeichen lang sein. Längere Nachrichten mit publish schlagen fehl.'],
    code: `#include <PinWlan.h>
Uart Serial1(PB7, PB6);         // RX = PB7 an 7, TX = PB6 an 6
PinWlan wlan(Serial1);
String topic, text;

void setup() {
  Serial.begin(9600);
  wlan.begin("Schulnetz", "passwort");
  if (wlan.mqtt("test.mosquitto.org", "klasse-4711-gruppe1")) Serial.println("Broker ok");
  wlan.subscribe("klasse-4711/gruppe1/#");
  wlan.publish("klasse-4711/gruppe1/temp", "21.5");
}

void loop() {
  if (wlan.receive(topic, text)) {
    Serial.println(topic + " = " + text);
  }
}
`,
  },
  ntc: {
    kurz: 'Der Widerstand eines NTC sinkt, wenn es wärmer wird. NTC heißt negativer Temperaturkoeffizient.',
    pins: [['1', 'Anschluss 1 – z. B. an 3V3'], ['2', 'Anschluss 2 – an den Analogeingang und über 10 kΩ an GND']],
    daten: ['10 kΩ bei 25 °C, B-Wert 3977 K (Vishay NTCLE100E3103)', '32,6 kΩ bei 0 °C, 3,6 kΩ bei 50 °C, 0,68 kΩ bei 100 °C', 'Messbereich −40 … +125 °C'],
    funktion: ['Zusammen mit einem festen Widerstand bildet der NTC einen Spannungsteiler. Die Spannung in der Mitte hängt von der Temperatur ab.', 'Die Kennlinie ist gekrümmt. Näherung mit T in Kelvin: R = 10 kΩ · e^(B · (1/T − 1/298,15 K)). Umgestellt: 1/T = ln(R / 10 kΩ) / B + 1/298,15 K.'],
    anschluss: ['3V3 → NTC → Analogeingang → 10 kΩ → GND. Dann gilt: wärmer = höhere Spannung.'],
    machinula: ['Im Lauf den Zeiger auf den NTC setzen und die Temperatur am Regler oder mit − und + einstellen.', 'Startwert beim Bearbeiten im Kontextmenü.'],
    besonderheiten: ['Machinula rechnet mit der genauen Formel aus dem Datenblatt. Die Näherung mit dem B-Wert weicht zwischen 0 °C und 100 °C weniger als 1 °C davon ab.', 'In Machinula nimmt der NTC die Temperatur sofort an, in Wirklichkeit braucht er einige Sekunden. Die Erwärmung durch den Messstrom rechnet Machinula nicht.'],
    code: `const uint32_t NTC = A1;        // Mitte des Spannungsteilers

void setup() {
  Serial.begin(9600);
  analogReadResolution(12);     // 0 ... 4095
}

void loop() {
  int x = analogRead(NTC);
  if (x > 0) {
    float r = 10000.0f * (4095 - x) / x;                            // Widerstand in Ohm
    float t = 1 / (logf(r / 10000.0f) / 3977 + 1 / 298.15f) - 273.15f;
    Serial.print("Temperatur: ");
    Serial.println(t, 1);
  }
  delay(500);
}
`,
  },
  hc00: {
    kurz: 'Im 74HC00 stecken vier NAND-Gatter. Der Ausgang ist nur dann LOW, wenn beide Eingänge HIGH sind.',
    pins: [['1A, 1B … 4A, 4B', 'Eingänge der Gatter 1 … 4'], ['1Y … 4Y', 'Ausgänge der Gatter 1 … 4'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['Vier gleiche Gatter mit je zwei Eingängen', 'Versorgung 2 … 6 V, Ausgang höchstens 25 mA'],
    funktion: ['Y = nicht (A und B). Für A B = 00, 01, 10 ist Y = 1, für 11 ist Y = 0.', 'Aus NAND-Gattern lässt sich jede andere Verknüpfung bauen. Beide Eingänge verbunden ergeben einen Inverter.', 'Speicher (RS-Flipflop): 1Y an 2A und 2Y an 1B. Ein LOW an 1A setzt 1Y auf HIGH, ein LOW an 2B setzt es zurück.'],
    anschluss: ['VCC an 3V3, GND an GND. Eingänge an Pins des Controllers oder an Taster mit Pull-Widerstand.', 'Alle unbenutzten Eingänge an GND oder VCC legen.'],
    machinula: ['Der Baustein arbeitet von selbst. Die Pegel siehst du an den Leitungen und mit der Messspitze.'],
    besonderheiten: ['Ein offener Eingang gilt in Machinula als LOW. In Wirklichkeit ist sein Pegel zufällig, deshalb warnt die Prüfung.', 'Laufzeiten im Baustein (etwa 10 ns) rechnet Machinula nicht. Eine Schaltung, die nur wegen der Laufzeit schwingt, schwingt in Machinula nicht.'],
    code: `const uint32_t EIN_A = D5;      // an 1A
const uint32_t EIN_B = D6;      // an 1B
const uint32_t AUS_Y = D4;      // an 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // Wahrheitstabelle
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
`,
  },
  hc08: {
    kurz: 'Im 74HC08 stecken vier UND-Gatter. Der Ausgang ist nur dann HIGH, wenn beide Eingänge HIGH sind.',
    pins: [['1A, 1B … 4A, 4B', 'Eingänge der Gatter 1 … 4'], ['1Y … 4Y', 'Ausgänge der Gatter 1 … 4'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['Vier gleiche Gatter mit je zwei Eingängen', 'Versorgung 2 … 6 V, Ausgang höchstens 25 mA'],
    funktion: ['Y = A und B. Für A B = 00, 01, 10 ist Y = 0, für 11 ist Y = 1.', 'Ein UND-Gatter sperrt oder öffnet ein Signal: Liegt B auf LOW, kommt der Takt an A nicht durch.'],
    anschluss: ['VCC an 3V3, GND an GND. Eingänge an Pins des Controllers oder an Taster mit Pull-Widerstand.', 'Alle unbenutzten Eingänge an GND oder VCC legen.'],
    machinula: ['Der Baustein arbeitet von selbst. Die Pegel siehst du an den Leitungen und mit der Messspitze.'],
    besonderheiten: ['Ein offener Eingang gilt in Machinula als LOW. In Wirklichkeit ist sein Pegel zufällig, deshalb warnt die Prüfung.', 'Laufzeiten im Baustein (etwa 10 ns) rechnet Machinula nicht. Eine Schaltung, die nur wegen der Laufzeit schwingt, schwingt in Machinula nicht.'],
    code: `const uint32_t EIN_A = D5;      // an 1A
const uint32_t EIN_B = D6;      // an 1B
const uint32_t AUS_Y = D4;      // an 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // Wahrheitstabelle
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
`,
  },
  hc32: {
    kurz: 'Im 74HC32 stecken vier ODER-Gatter. Der Ausgang ist HIGH, sobald mindestens ein Eingang HIGH ist.',
    pins: [['1A, 1B … 4A, 4B', 'Eingänge der Gatter 1 … 4'], ['1Y … 4Y', 'Ausgänge der Gatter 1 … 4'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['Vier gleiche Gatter mit je zwei Eingängen', 'Versorgung 2 … 6 V, Ausgang höchstens 25 mA'],
    funktion: ['Y = A oder B. Für A B = 00 ist Y = 0, für 01, 10 und 11 ist Y = 1.'],
    anschluss: ['VCC an 3V3, GND an GND. Eingänge an Pins des Controllers oder an Taster mit Pull-Widerstand.', 'Alle unbenutzten Eingänge an GND oder VCC legen.'],
    machinula: ['Der Baustein arbeitet von selbst. Die Pegel siehst du an den Leitungen und mit der Messspitze.'],
    besonderheiten: ['Ein offener Eingang gilt in Machinula als LOW. In Wirklichkeit ist sein Pegel zufällig, deshalb warnt die Prüfung.', 'Laufzeiten im Baustein (etwa 10 ns) rechnet Machinula nicht. Eine Schaltung, die nur wegen der Laufzeit schwingt, schwingt in Machinula nicht.'],
    code: `const uint32_t EIN_A = D5;      // an 1A
const uint32_t EIN_B = D6;      // an 1B
const uint32_t AUS_Y = D4;      // an 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // Wahrheitstabelle
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
`,
  },
  hc86: {
    kurz: 'Im 74HC86 stecken vier EXOR-Gatter. Der Ausgang ist HIGH, wenn die beiden Eingänge verschieden sind.',
    pins: [['1A, 1B … 4A, 4B', 'Eingänge der Gatter 1 … 4'], ['1Y … 4Y', 'Ausgänge der Gatter 1 … 4'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['Vier gleiche Gatter mit je zwei Eingängen', 'Versorgung 2 … 6 V, Ausgang höchstens 25 mA'],
    funktion: ['Y = A exklusiv-oder B. Für A B = 00 und 11 ist Y = 0, für 01 und 10 ist Y = 1.', 'Mit einem UND-Gatter zusammen entsteht ein Halbaddierer: EXOR liefert die Summe, UND den Übertrag.'],
    anschluss: ['VCC an 3V3, GND an GND. Eingänge an Pins des Controllers oder an Taster mit Pull-Widerstand.', 'Alle unbenutzten Eingänge an GND oder VCC legen.'],
    machinula: ['Der Baustein arbeitet von selbst. Die Pegel siehst du an den Leitungen und mit der Messspitze.'],
    besonderheiten: ['Ein offener Eingang gilt in Machinula als LOW. In Wirklichkeit ist sein Pegel zufällig, deshalb warnt die Prüfung.', 'Laufzeiten im Baustein (etwa 10 ns) rechnet Machinula nicht. Eine Schaltung, die nur wegen der Laufzeit schwingt, schwingt in Machinula nicht.'],
    code: `const uint32_t EIN_A = D5;      // an 1A
const uint32_t EIN_B = D6;      // an 1B
const uint32_t AUS_Y = D4;      // an 1Y

void setup() {
  Serial.begin(9600);
  pinMode(EIN_A, OUTPUT);
  pinMode(EIN_B, OUTPUT);
  pinMode(AUS_Y, INPUT);
  Serial.println("A B | Y");    // Wahrheitstabelle
  for (int i = 0; i < 4; i++) {
    int a = bitRead(i, 1);
    int b = bitRead(i, 0);
    digitalWrite(EIN_A, a);
    digitalWrite(EIN_B, b);
    delay(1);
    Serial.print(a);
    Serial.print(" ");
    Serial.print(b);
    Serial.print(" | ");
    Serial.println(digitalRead(AUS_Y));
  }
}

void loop() {
}
`,
  },
  hc14: {
    kurz: 'Im 74HC14 stecken sechs Inverter mit Schmitt-Trigger. Sie machen aus langsamen oder verrauschten Signalen saubere Flanken.',
    pins: [['1A … 6A', 'Eingänge der Inverter 1 … 6'], ['1Y … 6Y', 'Ausgänge der Inverter 1 … 6'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['Schaltschwellen bei 4,5 V typisch 2,38 V (steigend) und 1,40 V (fallend)', 'Versorgung 2 … 6 V, Ausgang höchstens 25 mA'],
    funktion: ['Y = nicht A. Der Ausgang kippt beim Steigen erst an der oberen und beim Fallen erst an der unteren Schwelle. Dieser Abstand heißt Hysterese.', 'Entprellen: Ein RC-Glied glättet das Prellen, der Schmitt-Trigger macht daraus genau eine Flanke.', 'Taktgeber: Widerstand vom Ausgang zum Eingang, Kondensator vom Eingang nach GND. Der Kondensator pendelt zwischen den beiden Schwellen.'],
    anschluss: ['Taster entprellen: 10 kΩ von 1A nach 3V3, 1 µF und Taster von 1A nach GND, 1Y an den Controller. Gedrückt ist 1Y HIGH.', 'Alle unbenutzten Eingänge an GND oder VCC legen.'],
    machinula: ['Der Baustein arbeitet von selbst. Die Pegel siehst du an den Leitungen und mit der Messspitze.'],
    besonderheiten: ['Für 3,3 V nennt das Datenblatt keine Schwellen. Machinula rechnet mit Werten dazwischen: etwa 1,80 V und 0,98 V. Echte Bausteine weichen davon deutlich ab.', 'Ein offener Eingang gilt in Machinula als LOW. In Wirklichkeit ist sein Pegel zufällig, deshalb warnt die Prüfung.'],
    code: `const uint32_t EIN = D2;        // an 1Y des 74HC14
volatile int anzahl = 0;
int alt = 0;

void zaehlen() {                // eine Flanke je Tastendruck
  anzahl++;
}

void setup() {
  Serial.begin(9600);
  pinMode(EIN, INPUT);
  attachInterrupt(digitalPinToInterrupt(EIN), zaehlen, RISING);
}

void loop() {
  if (anzahl != alt) {
    alt = anzahl;
    Serial.print("Anzahl: ");
    Serial.println(alt);
  }
}
`,
  },
  hc74: {
    kurz: 'Im 74HC74 stecken zwei D-Flipflops. Jedes speichert ein Bit und übernimmt es mit der steigenden Taktflanke.',
    pins: [['1D, 2D', 'Daten'], ['1CP, 2CP', 'Takt, steigende Flanke'], ['/1SD, /2SD', 'Setzen: LOW macht Q HIGH – sonst an VCC'], ['/1RD, /2RD', 'Rücksetzen: LOW macht Q LOW – sonst an VCC'], ['1Q, 2Q', 'Ausgänge'], ['/1Q, /2Q', 'Ausgänge invertiert'], ['VCC, GND', 'Versorgung 2 … 6 V, GND']],
    daten: ['Zwei unabhängige Flipflops', 'Versorgung 2 … 6 V, Ausgang höchstens 25 mA'],
    funktion: ['Bei jeder steigenden Flanke an CP wandert der Pegel von D an den Ausgang Q. Dazwischen bleibt Q unverändert, egal was D macht.', 'Takt halbieren: /1Q an 1D legen. Dann kippt Q bei jeder Taktflanke, die Frequenz an Q ist halb so groß. Zwei Stufen teilen durch 4.', 'Schieberegister: 1Q an 2D, beide Takte gemeinsam.'],
    anschluss: ['VCC, /1RD und /1SD an 3V3, GND an GND. Im Beispiel liegt /1Q an 1D.', 'Das zweite Flipflop braucht auch feste Pegel: /2RD und /2SD an 3V3, 2D und 2CP an GND.'],
    machinula: ['Der Baustein arbeitet von selbst. Die Pegel siehst du an den Leitungen und mit der Messspitze.'],
    besonderheiten: ['Nach dem Einschalten ist Q in Machinula LOW, in Wirklichkeit zufällig. Wer einen festen Anfang braucht, setzt mit /1RD zurück.', 'Ein prellender Taster am Takt liefert mehrere Flanken, das Flipflop kippt dann mehrmals. Vorher mit 74HC14 und RC-Glied entprellen.', 'Ein offener Eingang gilt in Machinula als LOW. In Wirklichkeit ist sein Pegel zufällig, deshalb warnt die Prüfung.'],
    code: `const uint32_t TAKT = D5;       // an 1CP
const uint32_t AUS_Q = D4;      // an 1Q; /1Q liegt an 1D
int nummer = 0;

void setup() {
  Serial.begin(9600);
  pinMode(TAKT, OUTPUT);
  pinMode(AUS_Q, INPUT);
}

void loop() {
  digitalWrite(TAKT, HIGH);     // steigende Flanke: Q übernimmt D
  nummer++;
  Serial.print("Flanke ");
  Serial.print(nummer);
  Serial.print(": Q = ");
  Serial.println(digitalRead(AUS_Q));
  delay(250);
  digitalWrite(TAKT, LOW);      // hier passiert nichts
  delay(250);
}
`,
  },
};

/** Beispielcode in der eingestellten Sprache; Variablennamen und Ablauf sind in beiden gleich */
export const partCodeText = (typ: PartType): string => codeT(PART_DOCS[typ]?.code ?? '');

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Bild des Bauteils mit beschrifteten Anschlüssen (SVG) */
export function partInfoSvg(typ: PartType): string {
  const a = partThumb(typ);
  const xs = Object.values(a.pins).map((p) => p[0]), ys = Object.values(a.pins).map((p) => p[1]);
  // Steckbrett: nur das Bild (die Tabelle erklärt die Lochreihen); dichte Reihen (Abstand < 14): Schrift gedreht
  const ent = typ === 'steckbrett' ? [] : Object.entries(a.pins);
  const dense = ent.some(([n1, p1]) => ent.some(([n2, p2]) => n1 !== n2 && Math.abs(p1[1] - p2[1]) < 1 && Math.abs(p1[0] - p2[0]) < 14));
  const labels = ent.map(([n, [x, y]]) => {
    const below = y > a.h / 2, left = x <= 0;
    const dot = `<circle cx="${x}" cy="${y}" r="2.6" fill="#f2b705" stroke="#5c4300" stroke-width=".8"/>`;
    if (dense && !left) {
      const ab = typ === 'rfid' ? 9 : 6, ty = below ? y + ab : y - ab;   // RFID: Stifte liegen innerhalb der Platine
      return dot + `<text x="${x + 3}" y="${ty}" font-size="8" font-weight="700" text-anchor="${below ? 'end' : 'start'}" fill="currentColor" transform="rotate(-90 ${x + 3} ${ty})">${esc(n)}</text>`;
    }
    if (typ === 'wlan') return dot;   // Namen stehen auf der Platine
    if (typ === 'max7219') return dot + `<text x="${left ? x - 6 : x + 6}" y="${y + 3}" font-size="9" font-weight="700" text-anchor="${left ? 'end' : 'start'}" fill="currentColor">${esc(n.replace('2', ''))}</text>`;   // Stiftleisten rechts und links
    const tx = left ? x - 6 : x, ty = below ? y + 14 : y - 6;
    return dot + `<text x="${tx}" y="${ty}" font-size="9" font-weight="700" text-anchor="${left ? 'end' : 'middle'}" fill="currentColor">${esc(n)}</text>`;
  }).join('');
  const pad = dense ? (ent.some(([n]) => n.length > 4) ? 42 : typ === 'mcp3008' ? 36 : 30) : 22;
  // senkrechte Pinnamen der Zeichnung (TLC555, DIP-Schalter) stehen hier schon groß daneben
  let svg = a.svg.replace(/<text (?:transform="[^"]*rotate\(-90\)"|x="[^"]*" y="[^"]*") font-size="4\.8"[^>]*>[^<]*<\/text>/g, '');
  if (typ === 'rfid') svg = svg.replace(/<text [^>]*font-size="3\.9"[^>]*>[^<]*<\/text>/g, '');
  if (['bc547', 'diode', 'motor', 'hc595', 'hc165', 'hct125', 'pcf8574', 'at24c02', ...LOGIK_TYPES].includes(typ)) svg = svg.replace(/<text [^>]*fill="#9aa7bd"[^>]*>[^<]*<\/text>/g, '');   // Pinnamen stehen schon groß daneben
  const mx = typ === 'max7219' ? 42 : 30, x0 = Math.min(0, ...xs) - mx, y0 = Math.min(0, ...ys) - pad, x1 = Math.max(a.w, ...xs) + mx, y1 = Math.max(a.h, ...ys) + pad + 4;
  return `<svg class="pi-img" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}" role="img" aria-label="${esc(T('{0} mit Anschlüssen', T(PART_NAMES[typ])))}">${svg}${labels}</svg>`;
}

/** Inhalt der Beschreibung (Überschrift und Abschnitte); `pre` = Vorsilbe für die IDs der Knöpfe (seit 0.18.2 auch im Machinula-Fenster) */
export function partInfoBody(typ: PartType, pre = ''): string {
  const d = PART_DOCS[typ];
  const name = T(PART_NAMES[typ]);
  const list = (xs: string[]): string => xs.map((x) => `<p>${esc(T(x))}</p>`).join('');
  const body = d ? `
  <p class="kurz">${esc(T(d.kurz))}</p>
  <section><h2>${T('Anschlüsse')}</h2><div class="pins">${partInfoSvg(typ)}<table>${d.pins.map(([n, t]) => `<tr><th>${esc(T(n))}</th><td>${esc(T(t))}</td></tr>`).join('')}</table></div></section>${LOGIK_TYPES.includes(typ) ? `
  <section><h2>${T('Innenschaltung')}</h2><svg class="pi-img" viewBox="0 0 320 176" role="img" aria-label="${esc(T('Innenschaltung'))}">${innen(typ)}</svg></section>` : ''}
  <section><h2>${T('Daten|Überschrift')}</h2><ul>${d.daten.map((x) => `<li>${esc(T(x))}</li>`).join('')}</ul></section>
  <section><h2>${T('So funktioniert es')}</h2>${list(d.funktion)}</section>
  <section><h2>${T('Anschließen')}</h2>${list(d.anschluss)}</section>
  <section><h2>${T('In Machinula bedienen')}</h2>${list(d.machinula)}</section>
  ${d.besonderheiten ? `<section><h2>${T('Besonderheiten')}</h2><ul>${d.besonderheiten.map((x) => `<li>${esc(T(x))}</li>`).join('')}</ul></section>` : ''}
  <section><h2>${T('Beispiel (STM32duino)')}</h2>
    <div class="cbar"><button id="${pre}open" type="button">${T('Im Editor öffnen')}</button><button id="${pre}copy" type="button" class="sec">${T('Kopieren')}</button><span id="${pre}done" role="status"></span></div>
    <pre><code>${esc(partCodeText(typ))}</code></pre></section>`
    : `<p class="kurz">${T('Für dieses Bauteil gibt es noch keine ausführliche Beschreibung.')}</p>
  <section><h2>${T('Anschlüsse')}</h2><div class="pins">${partInfoSvg(typ)}<table>${PART_PINS[typ].map((n) => `<tr><th>${esc(n)}</th><td></td></tr>`).join('')}</table></div></section>`;
  return `<h1>${esc(name)}</h1>${body}`;
}

/** HTML des Beschreibungsfensters (eigenes VS-Code-Fenster, „↗ In eigenem Fenster“) */
export function partInfoHtml(typ: PartType, nonce: string, cspSource: string, defs: string): string {
  const name = T(PART_NAMES[typ]);
  return `<!DOCTYPE html>
<html lang="${getLang()}"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src ${cspSource} data:;">
<meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(name)}</title>
<style nonce="${nonce}">
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); font-size: 14px; line-height: 1.5; padding: 14px 20px 30px; max-width: 760px; }
  h1 { font-size: 1.5em; margin: 0 0 4px; } h2 { font-size: 1.08em; margin: 0 0 6px; }
  .kurz { font-size: 1.05em; margin: 0 0 14px; }
  .pi-defs { position: absolute; }
  section { border-top: 1px solid var(--vscode-panel-border, #444); padding: 12px 0 6px; }
  section p { margin: 0 0 8px; } ul { margin: 0 0 6px; padding-left: 20px; }
  .pins { display: flex; flex-wrap: wrap; gap: 10px 22px; align-items: center; }
  .pi-img { width: 240px; max-width: 100%; height: auto; background: #f4f5f7; color: #1f2937; border-radius: 8px; padding: 6px; box-sizing: border-box; }
  table { border-collapse: collapse; flex: 1 1 260px; } th { text-align: left; padding: 3px 12px 3px 0; vertical-align: top; white-space: nowrap; }
  td { padding: 3px 0; vertical-align: top; } tr + tr th, tr + tr td { border-top: 1px solid var(--vscode-panel-border, #333); }
  pre { background: var(--vscode-textCodeBlock-background, rgba(128,128,128,.12)); padding: 10px 12px; border-radius: 6px; overflow-x: auto; font-size: 13px; }
  code { font-family: var(--vscode-editor-font-family, monospace); }
  .cbar { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
  button { font: inherit; padding: 4px 12px; border-radius: 4px; border: 1px solid transparent; cursor: pointer; color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button.sec { color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border-color: var(--vscode-dropdown-border); }
  #done { opacity: .75; font-size: .9em; }
</style></head>
<body><svg class="pi-defs" width="0" height="0" aria-hidden="true">${defs}</svg>
<main>${partInfoBody(typ)}</main>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
${SCROLL_KEEP_JS}
  // Rollstand merken: Beim Umschalten der Sprache wird die Seite neu geladen
  const TYP = '${typ}', box = document.querySelector('main'), old = vscode.getState();
  if (old && old.typ === TYP) window.scrollBy(0, scrollBack(0, box, old.at));
  window.addEventListener('scroll', () => vscode.setState({ typ: TYP, at: scrollAt(0, box) }));
  const o = document.getElementById('open'), c = document.getElementById('copy'), dn = document.getElementById('done');
  if (o) o.onclick = () => vscode.postMessage({ cmd: 'openCode' });
  if (c) c.onclick = () => { vscode.postMessage({ cmd: 'copyCode' }); dn.textContent = ${JSON.stringify(T('kopiert'))}; setTimeout(() => { dn.textContent = ''; }, 1500); };
</script>
</body></html>`;
}
