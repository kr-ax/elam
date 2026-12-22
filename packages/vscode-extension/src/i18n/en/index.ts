// Englische Texte: Schlüssel = deutscher Text im Code. Eine Datei je Bereich; Test: test/i18n.test.ts
import { START } from './start.ts';
import { RAHMEN } from './rahmen.ts';
import { MELDUNGEN } from './meldungen.ts';
import { LERNSITUATIONEN } from './lernsituationen.ts';
import { SZENEN } from './szenen.ts';
import { BEOBACHTEN } from './beobachten.ts';
import { PROZESSOR } from './prozessor.ts';
import { BESCHREIBUNGEN } from './beschreibungen.ts';
export { KERN } from './kern.ts';

export type Dict = Readonly<Record<string, string>>;
export const PARTS: Readonly<Record<string, Dict>> = { START, RAHMEN, MELDUNGEN, LERNSITUATIONEN, SZENEN, BEOBACHTEN, PROZESSOR, BESCHREIBUNGEN };
export const EN: Dict = Object.assign({}, ...Object.values(PARTS));
/** für die Webview: Die Beschreibungen bekommt sie fertig übersetzt (DATA.infoEn), ihre Texte braucht sie nicht noch einmal. */
export const WEB: Dict = Object.fromEntries(Object.entries(EN).filter(([k]) => !Object.hasOwn(BESCHREIBUNGEN, k)));
