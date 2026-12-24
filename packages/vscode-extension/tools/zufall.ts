// Zufällige Bedienung des Simulators ohne Oberfläche (seit 0.31.1): Start, Pause, Reset, Tempo, Einzelschritt, Pipeline, Haltepunkte,
// Szenen, Eingänge, Konsole und Programmwechsel in beliebiger Folge. Geprüft wird nach jedem Aufruf: kein Fehler, keine kaputte Meldung,
// die Zeit läuft nie rückwärts, kein Aufruf dauert länger als 4 s.
// Aufruf: node --no-warnings tools/zufall.ts [Startwert] [Läufe] [Aufrufe je Lauf]     (300 Läufe mit 130 Aufrufen: etwa 1 min)
import { readFileSync, readdirSync } from 'node:fs';
import { Simulator, SCENE_IDS } from '../src/simulator.ts';
import { setLang } from '../src/i18n.ts';

let z = Number(process.argv[2] ?? 1);
const zz = (n: number): number => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return Math.floor((z / 2 ** 32) * n); };
const aus = <T>(a: readonly T[]): T => a[zz(a.length)]!;
const LAEUFE = Number(process.argv[3] ?? 300), AUFRUFE = Number(process.argv[4] ?? 130);
const ordner = (p: string): string => new URL(p, import.meta.url).pathname;
// Prüfprogramme mit den Zeichen, auf die sie reagieren; dazu alle Musterlösungen
const PRUEF: Array<[string, string]> = [['neustart', 'wgsdfztmel'], ['schlaf', 'esihwWF'], ['uhr', 'uzatknlb'], ['gesperrt', 'abcdefghijk'], ['absturz', '0123456789abcdefg'], ['konsole', '?zswbd1A\n'], ['haenger', 'abcd']]
  .map(([n, c]) => [`${ordner('../test/fixtures/')}${n}.elf`, c!]);
const LOES = readdirSync(ordner('../loesungen/')).filter((f) => f.endsWith('.elf')).map((f): [string, string] => [ordner('../loesungen/') + f, 'abc 123\n']);
let fehler = 0, aufrufe = 0;

for (let i = 0; i < LAEUFE; i++) {
  const start = z, sim = new Simulator(), log: string[] = [];
  let zeichen = 'abc', now = Date.now(), alt = 0, epoch = -1;
  setLang(aus(['de', 'en'] as const));
  const lade = (): void => { const [d, c] = aus(zz(3) ? PRUEF : LOES); zeichen = c; log.push('load ' + d.split('/').pop()); sim.load(new Uint8Array(readFileSync(d))); };
  const AKTIONEN: Array<[number, string, () => void]> = [
    [3, 'start', () => sim.start()], [2, 'pause', () => sim.pause()], [1, 'reset', () => sim.reset()], [1, 'load', lade],
    [12, 'tick', () => { sim.tick(now += aus([1, 16, 40, 300]), 40); }], [2, 'speed', () => sim.setSpeed(aus([1, 0.5, 0.000001, 4, Infinity]))],
    [2, 'debug', () => sim.setDebug(!!zz(3))], [5, 'step', () => sim.stepInstruction()], [2, 'stepOver', () => sim.stepOver()],
    [2, 'pipelineStep', () => sim.pipelineStep(1 + zz(30), !!zz(2))], [1, 'pipelineMode', () => sim.setPipelineMode(aus(['forward', 'stall', 'none'] as const))], [1, 'pipelineRefill', () => sim.pipelineRefill()],
    [1, 'views', () => { sim.setPipelineView(!!zz(2)); sim.setMemoryView(zz(3) ? 0x2000_0000 + zz(0x3100) : aus([null, 0, 0xffff_ffff, 0x4000_2800])); sim.setStackView(!!zz(2)); sim.setTimingView(!!zz(2)); sim.setTimerView(!!zz(2)); }],
    [1, 'breakpoint', () => { const f = sim.functions(); if (f.length) sim.toggleBreakpoint(aus(f).address + 2 * zz(4)); }], [1, 'listing', () => { sim.listing(zz(2) ? undefined : 0x0800_0000 + 2 * zz(0x4000)); }],
    [1, 'scene', () => { const id = zz(4) ? aus(SCENE_IDS) : null; if (id !== 'aufbau') sim.setScene(id, { intervalS: 10 + zz(50), firstS: zz(3) }); }],
    [2, 'sceneParam', () => { sim.sceneParam(aus(['drain', 'light', 'auto', 'rpm', 'btn', 'k5', 'card', 'wind', 'rain', 'pressAt', 'dip', 'bounce', 'b1', 'x']), aus([0, 1, 50, 100, -5, 1e9])); }],
    [1, 'sceneCmd', () => { sim.sceneCmd(aus(['trainNow', 'resetScore', 'nextStep', 'swapBox', 'moduleOff', 'moduleOn'] as const)); }],
    [3, 'inputs', () => sim.setInputs(Object.fromEntries(['PA7', 'PA0', 'PC13', 'PB5', 'PA10'].filter(() => zz(2)).map((p) => [p, !!zz(2)])))], [1, 'bounce', () => sim.setBounce(['PA7', 'PA0'], aus([0, 5, 20]))],
    [6, 'konsole', () => sim.consoleInput(zz(8) ? 2 : 1, [zeichen.charCodeAt(zz(zeichen.length))])], [1, 'lang', () => setLang(aus(['de', 'en'] as const))],
  ];
  const summe = AKTIONEN.reduce((a, b) => a + b[0], 0);
  try {
    lade(); if (zz(2)) sim.start();
    for (let k = 0; k < AUFRUFE; k++) {
      let w = zz(summe), a = AKTIONEN[0]!;
      for (const x of AKTIONEN) { if (w < x[0]) { a = x; break; } w -= x[0]; }
      log.push(a[1]); const t0 = performance.now(); a[2](); const dauer = performance.now() - t0; aufrufe++;
      if (dauer > 4000) throw new Error(`${a[1]} dauerte ${dauer.toFixed(0)} ms`);
      const x = sim.snapshot();
      if (x.state === 'error' || x.state === 'empty') throw new Error(`Zustand ${x.state}: ${x.message}`);
      if (/undefined|NaN|\[object|\{\d\}/.test(x.message)) throw new Error(`Meldung „${x.message}“`);
      if (!Number.isSafeInteger(x.cycles)) throw new Error(`Takte ${x.cycles}`);
      if (x.epoch === epoch && x.cycles < alt) throw new Error(`Zeit läuft rückwärts: ${alt} → ${x.cycles}`);
      if (x.crash && x.crash.seconds > x.simSeconds + 1e-9) throw new Error(`Absturz in der Zukunft: ${x.crash.seconds} > ${x.simSeconds}`);
      alt = x.cycles; epoch = x.epoch;
      if (x.console) sim.markConsoleSent(x.console.last);
      if (x.timing) sim.markTimingSent(x.timing.last);
    }
  } catch (e) { fehler++; console.log(`FEHLER Startwert ${start}: ${(e as Error).message}\n   zuletzt: ${log.slice(-14).join(', ')}\n   ${(e as Error).stack?.split('\n')[1]?.trim()}`); }
}
console.log(`${LAEUFE} Läufe, ${aufrufe} Aufrufe, ${fehler} Fehler`);
process.exit(fehler ? 1 : 0);
