// Englische Bilder und Testdaten (seit 0.25.0): vor einem gen-Skript laden, dann rechnet es auf Englisch.
// node --import ./tools/ui-check/en.ts tools/ui-check/gen-hb.ts D-en     danach: hb-shots.py ZIEL en, kap4-shots.py ZIEL en
import { setLang } from '../../src/i18n.ts';
setLang('en');
