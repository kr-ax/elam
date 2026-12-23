# ELAM im Browser (Prototyp)

Statische Seite ohne Server und ohne Compiler. Simulator und Oberfläche kommen aus `packages/core` und
`packages/vscode-extension/src`; hier liegt nur, was in VS Code die Erweiterung übernimmt.

| Datei | Aufgabe |
|---|---|
| `src/host.ts` | Gegenstück zu `extension.ts`: Programm laden (Auswahl, Hineinziehen), Musterlösung, Sprache, Farbschema, Gemerktes |
| `src/worker.ts` | Simulator-Thread, Kern in `simloop.ts` |
| `src/theme.css`, `src/touch.css` | Farben, die sonst VS Code liefert; Bedienung mit dem Finger |
| `build.mjs` | baut `dist/`; `PROTOTYP` nennt die angebotenen Lernsituationen |

```
npm ci                               # im Hauptordner
npm run build -w @m0plus/web         # dist/ für einen Webserver, dist/elam.html als Einzeldatei
python3 packages/web/test/pruefen.py         # Bedienung in Chromium, Firefox und WebKit, Maus und Touch
node packages/web/build.mjs --alle && python3 packages/web/test/echtzeit.py bahnuebergang i2c-ampel
```
