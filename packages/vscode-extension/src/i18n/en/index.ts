// Englische Texte: Schlüssel = deutscher Text im Code. Eine Datei je Bereich; Test: test/i18n.test.ts
import { START } from './start.ts';
import { RAHMEN } from './rahmen.ts';
import { MELDUNGEN } from './meldungen.ts';
import { LERNSITUATIONEN } from './lernsituationen.ts';
import { SZENEN } from './szenen.ts';
import { BEOBACHTEN } from './beobachten.ts';
import { PROZESSOR } from './prozessor.ts';
import { AUFBAU } from './aufbau.ts';
import { PRUEFUNG } from './pruefung.ts';
import { BESCHREIBUNGEN } from './beschreibungen.ts';
import { BAUTEILE } from './bauteile.ts';
import { WEBSEITE } from './webseite.ts';
export { WEBSEITE };
export { KERN } from './kern.ts';

export type Dict = Readonly<Record<string, string>>;
export const PARTS: Readonly<Record<string, Dict>> = { START, RAHMEN, MELDUNGEN, LERNSITUATIONEN, SZENEN, BEOBACHTEN, PROZESSOR, AUFBAU, PRUEFUNG, BESCHREIBUNGEN, BAUTEILE, WEBSEITE };
export const EN: Dict = Object.assign({}, ...Object.values(PARTS));
/** für die Webview: Beschreibungen (DATA.infoEn, Bauteile) und Befunde zum Versuchsaufbau bekommt sie fertig übersetzt, ihre Texte braucht sie nicht noch einmal. WEBSEITE kommt nur in der Web-Version dazu. */
export const WEB: Dict = Object.fromEntries(Object.entries(EN).filter(([k]) => !Object.hasOwn(BESCHREIBUNGEN, k) && !Object.hasOwn(PRUEFUNG, k) && !Object.hasOwn(BAUTEILE, k) && !Object.hasOwn(WEBSEITE, k)));
