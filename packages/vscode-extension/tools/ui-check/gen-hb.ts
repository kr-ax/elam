// Zustände für die Handbuch-Bilder (hb-shots.py, seit 0.18.0): Wassertank mit Konsole, Blinkly angehalten in loop()
// (Assembler, Codespeicher) und in delay() (Stack). Aufruf: node tools/ui-check/gen-hb.ts /tmp/m0-ui
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const elf = (n: string) => new Uint8Array(readFileSync(new URL('../../loesungen/' + n, import.meta.url)));
const copy = (x: unknown) => JSON.parse(JSON.stringify(x));

// Wassertank: 14 s mit Konsole, Abfluss 50 %
const t = new Simulator();
t.load(elf('wassertank.elf'));
t.setScene('tank'); t.sceneParam('drain', 50); t.setSpeed(1); t.start();
const tank: unknown[] = [];
let now = 0;
while (t.snapshot().cycles < 48e3 * 14000) { now += 4; t.tick(now, 2000); if (now % 200 === 0) tank.push(copy(t.snapshot())); }

// Blinkly: angehalten am Haltepunkt in loop()
const halt = (fn: string, off: number, ms: number) => {
  const b = new Simulator();
  b.load(elf('blinkly.elf'));
  b.setSpeed(1); b.start();
  b.setStackView(true); b.setMemoryView(0x08000000);
  let n = 0;
  while (b.snapshot().cycles < 48e3 * ms) { n += 4; b.tick(n, 2000); }
  b.setDebug(true);
  const f = b.functions().find((x) => x.name === fn)!;
  b.toggleBreakpoint(f.address + off);
  for (let i = 0; i < 40000 && b.snapshot().state === 'running'; i++) { n += 4; b.tick(n, 2000); }
  return { snap: copy(b.snapshot()), functions: b.functions(), listing: b.listing(f.address) };
};
const loop = halt('loop', 4, 1200);
const delay = halt('delay', 0, 1300);
writeFileSync(join(OUT, 'hb-snaps.json'), JSON.stringify({ tank, loop, delay }));
console.log('ok', tank.length, loop.snap.state, delay.snap.state);

// Bauteilbeschreibung (Fenster) und Bilder aller Bauteile für Anhang E
import { partInfoHtml, partInfoSvg, partInfoBody } from '../../src/partinfo.ts';
import { ART_DEFS } from '../../src/aufbau-art.ts';
import { PART_TYPES } from '../../src/scenes/aufbau-model.ts';
const VARS = '<style>:root{--vscode-font-family:"Segoe UI",system-ui,sans-serif;--vscode-foreground:#333;--vscode-editor-background:#fff;--vscode-button-background:#007acc;--vscode-button-foreground:#fff;--vscode-button-secondaryBackground:#e5e5e5;--vscode-button-secondaryForeground:#333;--vscode-panel-border:#ddd;--vscode-textCodeBlock-background:#f3f3f3;--vscode-editor-font-family:Consolas,monospace}body{background:#fff}</style>';
// seit 0.18.2: Beschreibung als Blatt im Machinula-Fenster (Inhalt wie im eigenen Fenster)
writeFileSync(join(OUT, 'partsheet-led.json'), JSON.stringify({ type: 'partInfo', typ: 'led', title: 'LED', html: partInfoBody('led', 'ps-') }));
writeFileSync(join(OUT, 'partinfo_led.html'), partInfoHtml('led', 'n0', 'file:', ART_DEFS).replace('<head>', '<head>' + VARS).replace('<body', '<body class="vscode-light"'));
for (const t of PART_TYPES) writeFileSync(join(OUT, 'pi_' + t + '.html'), '<html><body style="margin:0;background:#fff;color:#1f2937;font-family:sans-serif"><svg width="0" height="0">' + ART_DEFS + '</svg>' + partInfoSvg(t).replace('class="pi-img"', 'class="pi-img" id="img" style="width:' + (t === 'steckbrett' ? 640 : t === 'verteiler' ? 520 : 360) + 'px;display:block"') + '</body></html>');
// Innenschaltungen der Logikbausteine, wie im Blatt der Beschreibung
import { innen } from '../../src/aufbau-parts-logik.ts';
import { LOGIK_TYPES } from '../../src/scenes/logik.ts';
for (const t of LOGIK_TYPES) writeFileSync(join(OUT, 'in_' + t + '.html'), '<html><body style="margin:0;background:#f4f5f7;color:#1f2937;font-family:sans-serif"><svg width="0" height="0">' + ART_DEFS + '</svg><svg id="img" viewBox="0 0 320 176" style="width:560px;display:block;background:#f4f5f7;border-radius:8px;padding:10px;box-sizing:border-box">' + innen(t) + '</svg></body></html>');
console.log('Bauteile', PART_TYPES.length);

// Bahnübergang mit Timer-Ansicht (TIM3, ARR = 499)
const c = new Simulator();
c.load(elf('bahnuebergang.elf'));
c.setScene('crossing'); c.setTimerView(true); c.setSpeed(1); c.start();
c.sceneCmd('trainNow');
const cross: unknown[] = []; now = 0;
while (c.snapshot().cycles < 48e3 * 5200) { now += 4; c.tick(now, 2000); if (now % 200 === 0) cross.push(copy(c.snapshot())); }
writeFileSync(join(OUT, 'hb-timer.json'), JSON.stringify(cross.slice(-6)));
