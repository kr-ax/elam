// Sucht deutsche Texte in src/ (TypeScript samt HTML und JavaScript in den Vorlagen) und die Schlüssel von T(), M() und TR().
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';

export const SRC = new URL('../src/', import.meta.url);
export const FILES = (readdirSync(SRC, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, '/')).filter((f) => f.endsWith('.ts') && !f.startsWith('i18n')).sort();
export const read = (f: string): string => readFileSync(new URL(f, SRC), 'utf8');

export interface Found { text: string; line: number; kind: 'code' | 'html' }
export interface Scan { keys: Set<string>; found: Found[]; statics: Set<string> }

const DE = /[äöüÄÖÜß„“]|\b(der|die|das|und|oder|nicht|ist|sind|mit|ohne|ein|eine|einen|zum|zur|vom|von|auf|aus|bei|im|am|an|zu|wird|werden|kein|keine|Kein|Keine|noch|nur|pro|je|bis|hier|Taste|Zeit|Wert|Werte|Datei|Programm|Strom|Spannung|Takt|Aufbau|Bauteil|Sensor|Motor|Anzeige|Pegel|Eingang|Ausgang|Lampe|Rot|Gelb|Leitung)\b/;
/** sieht der Text nach deutschem Anzeigetext aus? */
export function german(s: string): boolean {
  const t = s.replace(/\{\d\}/g, '').replace(/&[a-z]+;/g, '').trim();
  if (!/[A-Za-zÄÖÜäöüß]{2,}/.test(t)) return false;
  if (DE.test(t)) return true;
  if (/^[A-ZÄÖÜ][a-zäöüß]{2,}([ -].*)?$/.test(t) && !/[{}();=]|=>/.test(t)) return true;
  return /^[\wÄÖÜäöüß][\wÄÖÜäöüß.,:%–()/-]*( [\wÄÖÜäöüß.,:%–()/=…▾▶-]+){2,}$/.test(t) && /\b[a-zäöüß]{4,}\b/.test(t) && !/[{};]|var\(|px/.test(t);
}
const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();
const entities = (s: string): string => s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

export function scan(source: string): Scan {
  const own = /import \{[^}]*\b[TM]\b[^}]*\} from '[\w./-]*i18n\.ts'/.test(source) ? ['T', 'M', 'TR'] : ['TR'];
  const out: Scan = { keys: new Set(), found: [], statics: new Set() };
  const html = (s: string, line: number): void => {
    s = s.replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, ' ')
      .replace(/<script[^>]*>([\s\S]*?)<\/script>/g, (_m, js: string) => { code(js, line); return ' '; })
      .replace(/<(\w+)([^>]*) data-i>([\s\S]*?)<\/\1>/g, (_m, _t, _a, inner: string) => { add(norm(inner)); return ' '; });
    function add(t: string): void { if (!t) return; out.statics.add(t); if (german(t)) out.found.push({ text: t, line, kind: 'html' }); }
    for (const m of s.matchAll(/\b(?:title|aria-label|placeholder)="([^"]*)"/g)) add(norm(entities(m[1])));
    for (const t of s.replace(/<\/?[a-zA-Z][^>]*>?/g, '\u0001').split('\u0001')) add(norm(entities(t)));
  };
  const literal = (text: string, line: number, name: string): void => {
    if (/_CSS$/.test(name)) return;
    if (/_JS$/.test(name) || (text.length > 600 && /\bfunction \w+\(|\bconst \w+ =/.test(text) && !/^\s*</.test(text) && name !== 'code')) return code(text, line);
    if (name === 'code' || /#include|void (setup|loop)\(/.test(text)) {   // Beispielcode: Kommentare zählen
      for (const m of text.matchAll(/\/\/(.*)$|\/\*([\s\S]*?)\*\//gm)) { const c = norm(m[1] ?? m[2]); if (/[a-zäöü]{3}/i.test(c)) out.found.push({ text: c, line, kind: 'code' }); }
      for (const m of text.matchAll(/\.print(?:ln)?\("([^"]*)"\)/g)) if (/[a-zäöü]{3}/i.test(m[1])) out.found.push({ text: norm(m[1]), line, kind: 'code' });   // Ausgaben auf Serial und LCD
      return;
    }
    if (/<\/?[a-z][^>]*>?/i.test(text)) return html(text, line);
    if (german(text)) out.found.push({ text: norm(text), line, kind: 'code' });
  };
  function code(src: string, line0: number): void {
    const sf = ts.createSourceFile('x.ts', src, ts.ScriptTarget.Latest, true);
    const nameOf = (n: ts.Node): string => {
      let p = n.parent;
      while (p && (ts.isAsExpression(p) || ts.isTaggedTemplateExpression(p) || ts.isBinaryExpression(p) || ts.isParenthesizedExpression(p))) p = p.parent;
      return p && (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p)) ? p.name.getText() : '';
    };
    const visit = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n) || (ts.isTypeNode(n) && !ts.isExpressionWithTypeArguments(n))) return;
      const line = line0 + sf.getLineAndCharacterOfPosition(n.getStart()).line;
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && own.includes(n.expression.text) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
        out.keys.add(n.arguments[0].text);
        n.arguments.slice(1).forEach(visit);
        return;
      }
      if (ts.isStringLiteralLike(n)) {
        if (!(ts.isPropertyAssignment(n.parent) && n.parent.name === n) && !ts.isElementAccessExpression(n.parent) && !(ts.isBinaryExpression(n.parent) && /^[!=]==?$/.test(n.parent.operatorToken.getText()))) literal(n.text, line, nameOf(n));
      } else if (ts.isTemplateExpression(n)) {
        literal(n.head.text + n.templateSpans.map((s, i) => `{${i % 10}}` + s.literal.text).join(''), line, nameOf(n));
        n.templateSpans.forEach((s) => visit(s.expression));
        return;
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  // Texte, die nirgends angezeigt werden: Zeilen zwischen „// i18n-aus“ und „// i18n-an“
  code(source.replace(/\/\/ i18n-aus[\s\S]*?\/\/ i18n-an\b/g, (m) => m.replace(/[^\n]/g, '')), 1);
  return out;
}
