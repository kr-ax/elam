// Englische Texte: Schlüssel = deutscher Text im Code. Eine Datei je Bereich; Test: test/i18n.test.ts
import { START } from './start.ts';
import { RAHMEN } from './rahmen.ts';
import { MELDUNGEN } from './meldungen.ts';
import { LERNSITUATIONEN } from './lernsituationen.ts';
export { KERN } from './kern.ts';

export type Dict = Readonly<Record<string, string>>;
export const PARTS: Readonly<Record<string, Dict>> = { START, RAHMEN, MELDUNGEN, LERNSITUATIONEN };
export const EN: Dict = Object.assign({}, ...Object.values(PARTS));
