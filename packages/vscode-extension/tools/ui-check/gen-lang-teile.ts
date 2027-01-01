// Daten für die Sprachprüfung der Bauteilbeschreibungen (seit 0.25.0): Blatt im Machinula-Fenster und eigenes Fenster, wie die Erweiterung
// sie schickt, deutsch und englisch. Aufruf: node tools/ui-check/gen-lang-teile.ts [Ausgabeordner]
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setLang, T, type Lang } from '../../src/i18n.ts';
import { ART_DEFS } from '../../src/aufbau-art.ts';
import { partInfoBody, partInfoHtml } from '../../src/partinfo.ts';
import { PART_NAMES, PART_TYPES } from '../../src/scenes/aufbau-model.ts';

const OUT = process.argv[2] ?? join(tmpdir(), 'm0-ui');
mkdirSync(OUT, { recursive: true });
const all = (l: Lang): Record<string, unknown> => { setLang(l); return Object.fromEntries(PART_TYPES.map((typ) => [typ, { sheet: { type: 'partInfo', typ, title: T(PART_NAMES[typ]), html: partInfoBody(typ, 'ps-') }, win: partInfoHtml(typ, 'abc', '', ART_DEFS) }])); };
writeFileSync(join(OUT, 'lang-teile.json'), JSON.stringify({ de: all('de'), en: all('en') }));
console.log('ok', PART_TYPES.length, 'Beschreibungen');
