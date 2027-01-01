// Vergleicht zwei Stände von Machinula (seit 0.31.1): Jede Firmware läuft in beiden mit denselben Eingaben. Pegelwechsel, gesendete Zeichen,
// ihre Takte und die Hinweise („Abgestürzt“, „Hängt“) müssen gleich sein. Zeigt außerdem, ob Machinula schneller oder langsamer geworden ist.
// Aufruf: git worktree add /tmp/alt v031 && (cd /tmp/alt && npm ci) ; node --no-warnings tools/alt-neu.ts /tmp/alt [Sekunden] [Ordner mit weiteren ELF …]
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const [andere, sek = '1.2', ...ordner] = process.argv.slice(2);
if (!andere) { console.log('Aufruf: node --no-warnings tools/alt-neu.ts ORDNER_DES_ANDEREN_STANDS [Sekunden] [Ordner …]'); process.exit(2); }
const S = Number(sek), HZ = 48e6, pfad = (p: string): string => new URL(p, import.meta.url).pathname;
const alt = await import(`${andere}/packages/vscode-extension/src/simulator.ts`), neu = await import('../src/simulator.ts');
let z = 5;
const zz = (n: number): number => { z = (Math.imul(z, 1103515245) + 12345) >>> 0; return Math.floor((z / 2 ** 32) * n); };
/** Eingabe: Pin auf Pegel legen oder Text an USART2 senden */
type Eingabe = { at: number; pin: string; wert: boolean | string };

function lauf(M: any, elf: Uint8Array, eingaben: Eingabe[], ende: number): { sig: string[]; hinweis: string; ms: number } {
  const sim = new M.Simulator(); sim.load(elf);
  const cpu = sim.cpu, offen = [...eingaben], grenze = [0, 0], gelesen = [0, 0], pegel: string[] = [], zeichen: Array<[number, number, number]> = [];
  sim.setTimingView(true); sim.setSpeed(Infinity); sim.start();
  let zu = false;                                         // Am Ende den Stand merken: Der Lauf hält nicht in beiden Fassungen am selben Takt an
  cpu.tickers.push(() => {
    while (offen.length && cpu.cycles >= offen[0]!.at) { const e = offen.shift()!; if (typeof e.wert === 'string') sim.usarts[1].feed([...e.wert].map((c) => c.charCodeAt(0))); else sim.drive(e.pin, e.wert); }
    if (!zu && cpu.cycles >= ende) { zu = true; sim.usarts.forEach((u: any, n: number) => { grenze[n] = u.bytesSince(0).at(-1)?.seq ?? 0; }); }
  });
  cpu.eventSources.push(() => (offen.length ? Math.max(0, offen[0]!.at - cpu.cycles) : zu ? Infinity : Math.max(0, ende - cpu.cycles)));
  const t0 = performance.now(); let now = Date.now(), zustand = 'running';
  while (cpu.cycles < ende && zustand === 'running') {
    sim.tick(now += 16, 40); const x = sim.snapshot(); zustand = x.state;
    for (const e of x.timing.events) if (e[1] <= ende) pegel.push(`${e[1]} ${e[2]}=${e[3]}`);
    sim.markTimingSent(x.timing.last); sim.markConsoleSent(x.console?.last ?? 0);
    sim.usarts.forEach((u: any, n: number) => { for (const b of u.bytesSince(gelesen[n])) { gelesen[n] = b.seq; if (!zu || b.seq <= grenze[n]!) zeichen.push([n, b.cycle, b.byte]); } });
  }
  let c = sim.snapshot().crash; if (c && c.cycle > ende) c = null;      // nach dem Vergleichsfenster
  zeichen.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { sig: [...pegel, ...zeichen.map(([n, t, b]) => `${t} USART${n + 1} ${b}`), zustand], hinweis: c ? `${c.kind}/${c.cause} ${c.chain.join('→')} ${c.part}` : '', ms: performance.now() - t0 };
}

const PINS = ['PA7', 'PA0', 'PA1', 'PA10', 'PB3', 'PB5', 'PB4', 'PC13', 'PA8', 'PA9'], TEXTE = ['a', '1', '5\n', 'H', 'L', '100\n', 'x'];
let n = 0, anders = 0, msAlt = 0, msNeu = 0;
for (const d of [...['../../core/test/fixtures/', '../../core/test/fixtures/stufen/', '../loesungen/', '../test/fixtures/'].map(pfad), ...ordner].filter(existsSync)) {
  for (const f of readdirSync(d).filter((x) => x.endsWith('.elf')).sort()) {
    const elf = new Uint8Array(readFileSync(`${d}/${f}`)), eingaben: Eingabe[] = [], ende = S * HZ;
    for (let t = 0.2; t < S; t += 0.03 + zz(100) / 400) eingaben.push(zz(3) ? { at: Math.round(t * HZ) + zz(999), pin: PINS[zz(PINS.length)]!, wert: !!zz(2) } : { at: Math.round(t * HZ) + zz(999), pin: '', wert: TEXTE[zz(TEXTE.length)]! });
    const a = lauf(alt, elf, eingaben, ende), b = lauf(neu, elf, eingaben, ende), k = a.sig.findIndex((e, i) => e !== b.sig[i]); n++; msAlt += a.ms; msNeu += b.ms;
    if (k >= 0 || a.sig.length !== b.sig.length || a.hinweis !== b.hinweis) { anders++; console.log(`ANDERS ${f}: Nr. ${k} vorher „${a.sig[k]}“, jetzt „${b.sig[k]}“ (${a.sig.length}/${b.sig.length}); Hinweis vorher „${a.hinweis}“, jetzt „${b.hinweis}“`); }
  }
}
console.log(`${n} Programme je ${S} s, ${anders} verschieden; Rechenzeit vorher ${(msAlt / 1000).toFixed(1)} s, jetzt ${(msNeu / 1000).toFixed(1)} s`);
