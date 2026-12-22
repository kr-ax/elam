// Bauteilbeschreibungen englisch (seit 0.25.0): vollständig, Codes nur in Kommentaren und Ausgaben verschieden, Deutsch unverändert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PART_DOCS, partCodeText, partInfoBody, partInfoHtml } from '../src/partinfo.ts';
import { PART_TYPES } from '../src/scenes/aufbau-model.ts';
import { setLang } from '../src/i18n.ts';

const en = <X>(f: () => X): X => { setLang('en'); try { return f(); } finally { setLang('de'); } };
/** Code ohne Kommentare und ohne die Texte in print/println */
export const bare = (c: string): string => c.replace(/(\.print(?:ln)?\()"[^"]*"/g, '$1""').replace(/\/\/.*$/gm, '').replace(/[ \t]+$/gm, '');
const texts = (html: string): string[] => html.replace(/<pre>[\s\S]*?<\/pre>|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ' ').replace(/aria-label="([^"]*)"/g, '>$1<').split(/<[^>]*>|>|</).map((t) => t.trim()).filter(Boolean);
const GERMAN = /[äöüßÄÖÜ„“”]\w*[äöüß]|[äöüßÄÖÜ„]|\d,\d(?!\d\d(?!\d))|\b(und|oder|nicht|der|das|ist|sind|mit|je|zum|zur|von|vom|bei|ein|eine|Masse|Versorgung|Ausgang|Eingang|Takt|Daten|etwa|höchstens)\b/;

test('jede Beschreibung ist ganz englisch: Texte, Tabellen, Bild, Name', () => {
  for (const typ of PART_TYPES) {
    const de = texts(partInfoBody(typ)), e = texts(en(() => partInfoBody(typ)));
    assert.equal(e.length, de.length, typ);
    assert.deepEqual(e.filter((t) => GERMAN.test(t)), [], typ);
  }
  assert.match(en(() => partInfoHtml('led', 'n', 'c', '')), /<html lang="en">[\s\S]*<title>LED<\/title>[\s\S]*"copied"/);
  assert.match(partInfoHtml('led', 'n', 'c', ''), /<html lang="de">[\s\S]*"kopiert"/);
});

test('Beispielcodes: englisch nur Kommentare und Ausgaben, Ablauf und Namen gleich', () => {
  for (const [typ, d] of Object.entries(PART_DOCS)) {
    assert.equal(partCodeText(typ as keyof typeof PART_DOCS), d.code, typ);
    const c = en(() => partCodeText(typ as keyof typeof PART_DOCS));
    assert.equal(bare(c), bare(d.code), typ);
    const shown = [...c.matchAll(/\/\/(.*)$|\.print(?:ln)?\("([^"]*)"/gm)].map((m) => m[1] ?? m[2]);
    assert.deepEqual(shown.filter((t) => GERMAN.test(t)), [], typ);
    assert.ok(c.split('\n').every((l) => l.length <= 110), typ);
    for (const m of c.matchAll(/lcd\.print\("([^"]*)"/g)) assert.ok(m[1].length <= 16, m[1]);
  }
});
