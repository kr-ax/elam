// Erzeugt Snapshots für die UI-Prüfung des Szenarios „Codeschloss mit Matrixtastatur“ (seit 0.13.0).
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-keypad.ts [Ausgabeordner]
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keypadRig } from '../../test/keypad-fw.ts';
import { KEYPAD } from '../../src/scenes/keypad.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const base = JSON.parse(readFileSync(join(OUT, 'snaps.json'), 'utf8')).blink;
const K = (ch: string): number => KEYPAD.keys.indexOf(ch as never);
type Rig = ReturnType<typeof keypadRig>;
const snap = (build: (r: Rig) => void): unknown => {
  const r = keypadRig();
  r.setup();
  for (const p of [KEYPAD.green, KEYPAD.red, KEYPAD.door]) r.pinMode(p, 'OUTPUT');
  r.scan();   // wie im echten Ablauf: Spalten sind danach Eingänge
  build(r);
  const v = r.view();
  return { ...base, state: 'running', message: 'Läuft.', simSeconds: v.t, cycles: Math.round(v.t * 48e6), scene: v };
};
/** Spalte c auf LOW legen (wie Keypad.h mitten in der Abfrage) */
const colLow = (r: Rig, c: number): void => { r.pinMode(KEYPAD.cols[c], 'OUTPUT'); r.digitalWrite(KEYPAD.cols[c], false); };
const S = {
  idle: snap((r) => { r.scan(); }),
  scan5: snap((r) => { r.press(K('5'), true); r.scan(); colLow(r, 1); }),
  held5: snap((r) => { r.press(K('5'), true); colLow(r, 3); }),
  open: snap((r) => { r.digitalWrite(KEYPAD.green, true); r.digitalWrite(KEYPAD.door, true); colLow(r, 3); }),
  wrong: snap((r) => { r.digitalWrite(KEYPAD.red, true); colLow(r, 0); }),
  ghost: snap((r) => { for (const ch of ['1', '2', '4']) r.press(K(ch), true); colLow(r, 1); }),
};
writeFileSync(join(OUT, 'keypad-snaps.json'), JSON.stringify(S));
console.log('ok', Object.keys(S).join(' '));
