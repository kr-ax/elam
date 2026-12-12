# ELAM – Beispiel „Eigener Aufbau“ (seit ELAM 0.17.0)

PlatformIO-Projekt mit einer **Aufbau-Datei** `aufbau.elam`: Bauteile und Drähte an den Pins des NUCLEO-C031C6.
ELAM findet jede `*.elam`-Datei im geöffneten Ordner und zeigt sie unter *Sketch → Lernsituation* in der Gruppe
**Eigener Aufbau**. Ändert man die Datei, zeichnet ELAM den Aufbau sofort neu.

## Inhalt

| Datei | Zweck |
|---|---|
| `aufbau.elam` | Aufbau: Poti P1, LED1 mit R1, LED2 mit R2, Taster S1, Verteiler |
| `src/main.cpp` | LED1 blinkt; solange S1 gedrückt ist, leuchtet LED2 per PWM, Helligkeit vom Poti |
| `platformio.ini`, `boards/` | wie in der Arbeitsvorlage Blinkly |

## Aufbau-Datei

```json
{
  "elam": 1,
  "titel": "LEDs, Taster und Poti",
  "aufgabe": "Text, der über der Zeichnung steht",
  "bauteile": [
    { "id": "R1", "typ": "widerstand", "x": 760, "y": 404.6, "eig": { "ohm": 220 } },
    { "id": "LED1", "typ": "led", "x": 837.4, "y": 323, "eig": { "farbe": "rot" } }
  ],
  "drähte": [
    ["Platine:CN10-18", "R1:1", "grün"],
    ["R1:2", "LED1:A", "grün", [[850, 413.6]]]
  ]
}
```

- **Bauteile** (`typ`, Anschlüsse, Eigenschaften `eig`):
  `widerstand` (1, 2; `ohm`), `led` (A, K; `farbe` rot/grün/gelb/blau/weiß), `rgb-led` (R, G, B, K – gemeinsame
  Kathode), `taster` (1, 2; `prellt` true/false), `schalter` (1, 2, 3 – Mitte 2; `stellung` 0/1), `poti` (1, S, 2;
  `ohm`, `start` 0 … 100), `verteiler` (−, +; `laenge`). `x`, `y` = linke obere Ecke, `drehung` 0/90/180/270.
- **Drähte**: `[von, nach, farbe, knickpunkte]`. Anschlüsse heißen `Bauteil:Pin`. An der Platine:
  Leistenpin (`Platine:CN10-23`), Arduino-Name (`Platine:D7`, `Platine:A0`), Port-Pin (`Platine:PB13`) oder
  `Platine:GND`, `Platine:3V3`, `Platine:5V`. Farben: schwarz, rot, grün, gelb, blau, orange, weiß, violett, pink,
  grau, braun, türkis oder `#rrggbb`; ohne Farbe wählt ELAM sie selbst. Knickpunkte sind optional.
- Koordinaten: Zeichenfläche wie in ELAM, Platine links oben bei (110, 60). Fährt man mit der Maus über einen Stift,
  zeigt ELAM Port-Pin und Leistenpin.
- Gesperrt: PA2/PA3 (Konsole), PA13/PA14 (Debug). Nicht verwendbar: CN7-4, CN10-16, CN10-34 (Belegung im Handbuch
  UM2953 unklar) – jedes GPIO ist über einen anderen Stift erreichbar.

## Lizenz

Beispiel und Sketch: MIT-Lizenz, Copyright (c) 2026 Alexander Kramer. Die Board-Datei steht unter der Apache License 2.0
(siehe `boards/LIESMICH.md`).
