# Machinula im Browser

Statische Seite ohne Server und ohne Compiler. Simulator und Oberfläche kommen aus `packages/core` und
`packages/vscode-extension/src`; hier liegt nur, was in VS Code die Erweiterung übernimmt.

| Datei | Aufgabe |
|---|---|
| `src/host.ts` | Gegenstück zu `extension.ts`: Programm laden (Auswahl, Hineinziehen), Musterlösung, Sprache, Farbschema, Gemerktes |
| `src/aufbau.ts`, `src/dialog.ts` | Versuchsaufbau: anlegen, öffnen, speichern, im Browser merken; Rückfrage und Meldung |
| `src/worker.ts` | Simulator-Thread, Kern in `simloop.ts` |
| `src/touch.ts` | Tipp knapp neben eine Taste der Zeichnung gilt für diese Taste |
| `src/theme.css`, `src/touch.css` | Farben, die sonst VS Code liefert; Bedienung mit dem Finger |
| `build.mjs` | baut `dist/` |

```
npm ci                               # im Hauptordner
npm run build -w @m0plus/web         # dist/ für einen Webserver, dist/machinula.html als Einzeldatei
python3 packages/web/test/pruefen.py         # Bedienung in Chromium, Firefox und WebKit, Maus und Touch
python3 packages/web/test/touch.py           # Bedienung der Zeichnungen mit dem Finger
python3 packages/web/test/aufbau.py          # Versuchsaufbau mit dem Finger
python3 packages/web/test/schmal.py          # nichts breiter als das Fenster, 320 bis 1024 px, alle Bereiche
python3 packages/web/test/webseite.py        # Webseite des Controllers mit echter Firmware, Ausbruchsversuche, in Chromium, Firefox und WebKit
python3 packages/web/test/elam.py            # Gemerktes und .elam-Dateien aus Versionen bis 0.36.1, als Wert auch die alte HTML-Datei
python3 packages/web/test/zufall.py          # zufällige Bedienung, siehe packages/vscode-extension/tools/TESTEN.md
python3 packages/web/test/zufall-aufbau.py   # Versuchsaufbau zufällig bearbeiten, Rückgängig und Wiederholen
node packages/web/build.mjs && python3 packages/web/test/echtzeit.py bahnuebergang i2c-ampel
```
