# Ausführlich testen

Was vor einer Veröffentlichung läuft und was zusätzlich für einen gründlichen Test da ist. Zeiten auf zwei Kernen.

## Vor jeder Veröffentlichung

```
cd packages/core && node --no-warnings --test test/*.test.ts                                      # 15 s
cd packages/vscode-extension && node esbuild.mjs && node --no-warnings --test test/*.test.ts      # 20 min, davon fastforward-diff 13 min
```
Dazu die Oberfläche: alle Skripte in `tools/ui-check` (siehe README dort) und in `packages/web/test`:
```
D=/tmp/m0-ui; node tools/ui-check/gen.ts $D; for g in tools/ui-check/gen-*.ts; do node $g $D; done
for p in tools/ui-check/*.py; do case $p in *shot*|*readme*) ;; *) M0_UI=$D python3 $p;; esac; done
cd ../web && node build.mjs && for t in konsole pruefen aufbau touch schmal kontrast; do python3 test/$t.py; done; python3 test/oberflaeche.py chromium firefox webkit; python3 test/webseite.py chromium firefox webkit; python3 test/elam.py chromium firefox webkit; python3 test/tabs.py chromium firefox webkit
```
Nicht nur auf den Rückgabewert achten: Jedes Skript endet mit „alles ok“, „OK“ oder „FEHLER: 0“, sonst stehen die Funde darüber.

Zuletzt, wenn Version, Texte und Downloads fertig sind: `node --no-warnings tools/downloads.ts` baut neu und vergleicht mit `download/`. Die VSIX von 0.31.0
war vor den letzten zwei Korrekturen gebaut.

## Gründlich

| Aufruf | Prüft |
|---|---|
| `packages/core/tools/gen_folgen.py`, `folgen.ts` | zufällige Programme gegen Unicorn (10.000 Programme mit 1,4 Mio. Befehlen: 2 min) |
| `packages/core/tools/mutanten.py` | Mutationsprobe: Bemerken die Tests eine verfälschte Zeile? |
| `tools/zufall.ts` | Simulator in zufälliger Folge bedienen (300 Läufe: 1 min) |
| `tools/alt-neu.ts ORDNER` | zwei Stände von Machinula mit denselben Programmen und Eingaben vergleichen, auch das Tempo |
| `packages/web/test/zufall.py` | Oberfläche zufällig bedienen, in Chromium, Firefox und WebKit |
| `packages/web/test/zufall-aufbau.py` | Versuchsaufbau zufällig bearbeiten, mit Rückgängig und Wiederholen gegen ein Modell |

Danach die gebaute VSIX im echten VS Code ansehen: `https://update.code.visualstudio.com/latest/server-linux-x64-web/stable` laden, Erweiterung mit
`bin/code-server --install-extension` einspielen, mit `--disable-workspace-trust --without-connection-token` starten. Mit Dateiliste und Chat bleiben Machinula dort nur rund 390 px.
