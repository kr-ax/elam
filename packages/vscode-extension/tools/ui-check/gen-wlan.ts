// Daten für wlan.py (seit 0.35.0): Beispiel sketches/aufbau-wlan vor dem Start, mit WLAN und Broker, mit echtem Netz und eigenem Webserver.
// Vorher gen.ts ausführen. Aufruf: node tools/ui-check/gen-wlan.ts [Ausgabeordner], danach wlan.py
import { writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Simulator } from '../../src/simulator.ts';
import { loadAufbauText, library } from '../../src/aufbau-info.ts';
import { ART_DEFS } from '../../src/aufbau-art.ts';
import { partInfoBody } from '../../src/partinfo.ts';
import { setLang } from '../../src/i18n.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui'), R = join(import.meta.dirname, '..', '..', '..', '..');
const e = loadAufbauText('wlan.machinula', 'wlan.machinula', readFileSync(join(R, 'sketches', 'aufbau-wlan', 'aufbau.machinula'), 'utf8'));
if (e.errors.length) throw new Error(e.errors.join());
const kopie = (sim: Simulator) => JSON.parse(JSON.stringify(sim.snapshot()));
function lauf(netz: unknown) {
  const sim = new Simulator(48e6, netz as never);
  sim.load(new Uint8Array(readFileSync(join(import.meta.dirname, '..', '..', 'test', 'fixtures', 'aufbau', 'aufbau-wlan.elf'))));
  sim.setSpeed(1); sim.setScene('aufbau', { aufbau: e.config! }); sim.setInputs({});
  let now = Date.now() + 1;
  return { sim, run: (s: number) => { const z = sim.snapshot().simSeconds + s; while (sim.snapshot().simSeconds < z) { now += 10; sim.tick(now, 1000); } } };
}
// echtes Netz ohne Netz: Broker und Server antworten sofort
const falsch = { ip: () => '192.168.1.23', open: (_p: string, _h: string, _o: number, _l: unknown, ev: { open(): void; data(b: Uint8Array): void }) => { queueMicrotask(() => ev.open()); return { write: (b: Uint8Array, d: (ok: boolean) => void) => { d(true); const t = b[0] >> 4; if (t === 1) ev.data(Uint8Array.from([32, 2, 0, 0])); if (t === 8) ev.data(Uint8Array.from([144, 3, b[2], b[3], 0])); }, close: () => {} }; }, listen: (_p: number, r: (p: number) => void) => { queueMicrotask(() => r(8080)); return { close: () => {} }; } };
const a = lauf(null), b = lauf(falsch);
const vor = kopie(b.sim);
a.sim.start(); a.run(3); a.sim.sceneParam('B1', 1); a.run(0.2); a.sim.sceneParam('B1', 0); a.run(0.3);
b.sim.sceneParam('n0', 1); b.sim.start();
for (let i = 0; i < 60; i++) { b.run(0.1); await new Promise((r) => setTimeout(r, 0)); }
const info = (l: 'de' | 'en') => { setLang(l); const r = partInfoBody('wlan', 'ps-'); setLang('de'); return r; };
writeFileSync(join(OUT, 'wlan.json'), JSON.stringify({ list: [e], lib: library(), vor, sim: kopie(a.sim), echt: kopie(b.sim), info: info('de'), infoEn: info('en'), defs: ART_DEFS }));
console.log('ok', JSON.stringify(b.sim.snapshot().scene && (b.sim.snapshot().scene as any).chips.WLAN1));
