// Deutsch/Englisch (seit 0.25.0). Der deutsche Text steht im Code und ist der Schlüssel, Englisch in src/i18n/en/.
// Drei Orte haben je eine eigene Sprachvariable: Erweiterung, Simulator-Thread (Nachricht „lang“) und Webview (I18N_JS).
import { EN, KERN } from './i18n/en/index.ts';

export type Lang = 'de' | 'en';
/** Text mit Werten, der erst beim Anzeigen übersetzt wird (z. B. gemerkte Meldungen) */
export type Msg = string | readonly [key: string, ...args: unknown[]];   // ein Wert darf selbst eine Msg sein

let lang: Lang = 'de';
/** Dezimalzeichen und Gebietsschema der gewählten Sprache: x.toFixed(2).replace('.', DEC), n.toLocaleString(LOC) */
export let DEC = ',';
export let LOC = 'de-DE';

export const getLang = (): Lang => lang;
export function setLang(l: Lang): void {
  lang = l;
  DEC = l === 'en' ? '.' : ',';
  LOC = l === 'en' ? 'en-US' : 'de-DE';
}

const fill = (s: string, args: readonly unknown[]): string => (args.length ? s.replace(/\{(\d)\}/g, (m, i) => (Number(i) < args.length ? String(args[Number(i)]) : m)) : s);

/** Übersetzt einen festen Text: T('Takt {0} Hz', f). „ein|Schalter“: Der Teil ab | unterscheidet nur die Bedeutung. */
export function T(key: string, ...args: unknown[]): string {
  const en = lang === 'en' && Object.hasOwn(EN, key) ? EN[key] : undefined;
  return fill(en ?? key.replace(/\|[^|\s]+$/, ''), args);
}

/** Beispielcode: übersetzt nur Kommentare und die Texte in print/println (Serial, LCD); Leerzeichen am Rand bleiben */
export const codeT = (code: string): string => (lang !== 'en' ? code : code
  .replace(/(\.print(?:ln)?\(")(\s*)([^"]*?)(\s*"\))/g, (_m, a, b, t, z) => a + b + T(t) + z)
  .replace(/(\/\/\s*)(.*?)(\s*)$/gm, (_m, a, c, z) => a + T(c) + z));

/** Meldung merken (Schlüssel und Werte) */
export const M = (key: string, ...args: unknown[]): Msg => [key, ...args];
/** Gemerkte Meldung in der aktuellen Sprache; Texte aus dem Kern (auch als Wert) werden mit übersetzt */
export const TM = (m: Msg): string => (typeof m === 'string' ? TK(m) : T(m[0], ...m.slice(1).map((a) => (typeof a === 'string' ? TK(a) : Array.isArray(a) ? TM(a as unknown as Msg) : a))));

let kern: Array<[RegExp, string]> | undefined;
/** Fertige deutsche Texte aus dem Kern (packages/core bleibt unverändert): Muster aus i18n/en/kern.ts, das erste passende gilt */
export function TK(text: string, l: Lang = lang): string {
  if (l !== 'en') return text;
  kern ??= Object.entries(KERN).map(([k, v]) => [new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)') + '$'), v]);
  for (const [re, en] of kern) { const m = re.exec(text); if (m) return fill(en, m.slice(1).map((x) => TK(x, l))); }
  return text;
}

/** Dasselbe für die Webview. TR statt T, weil T dort das Timing-Diagramm ist. DATA.en und LANG0 setzt webview.ts. */
export const I18N_JS = `
  let LANG = 'de', DEC = ',', LOC = 'de-DE';
  function TR(key) {
    const a = arguments, en = LANG === 'en' && Object.hasOwn(DATA.en, key) ? DATA.en[key] : undefined;
    const s = en === undefined ? key.replace(/\\|[^|\\s]+$/, '') : en;
    return a.length < 2 ? s : s.replace(/\\{(\\d)\\}/g, (m, i) => (+i + 1 < a.length ? String(a[+i + 1]) : m));
  }
  // Feste Texte der Seite: Textknoten und Beschriftungen, die im Wörterbuch stehen. data-i = ganzer Absatz mit Auszeichnung.
  // Hat das Programm einen Text inzwischen selbst gesetzt, gehört er ihm und bleibt hier unberührt.
  const I18N = [];
  {
    const add = (de, get, set) => { const k = de.replace(/\\s+/g, ' ').trim(); if (k && Object.hasOwn(DATA.en, k)) I18N.push({ k: k, de: de, last: de, get: get, set: set }); };
    document.querySelectorAll('body [data-i]').forEach((e) => add(e.innerHTML, () => e.innerHTML, (v) => { e.innerHTML = v; }));
    document.querySelectorAll('body *').forEach((e) => {
      if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE') return;
      ['title', 'aria-label', 'placeholder'].forEach((n) => { const v = e.getAttribute(n); if (v) add(v, () => e.getAttribute(n), (x) => e.setAttribute(n, x)); });
      if (!e.closest('[data-i]')) e.childNodes.forEach((t) => { if (t.nodeType === 3) add(t.data, () => (t.isConnected ? t.data : null), (v) => { t.data = v; }); });
    });
  }
  function langSet(l) {
    LANG = l === 'en' ? 'en' : 'de'; DEC = LANG === 'en' ? '.' : ','; LOC = LANG === 'en' ? 'en-US' : 'de-DE';
    document.documentElement.lang = LANG;
    I18N.forEach((x) => {
      if (x.get() !== x.last) return;
      x.set(LANG === 'de' ? x.de : x.de.match(/^\\s*/)[0] + TR(x.k) + x.de.match(/\\s*$/)[0]);
      x.last = x.get();
    });
  }
  langSet(LANG0);
`;

/** Rollstand als Abschnitt und Anteil darin: So bleibt beim Umschalten der Sprache dieselbe Stelle oben, auch wenn die Texte verschieden lang sind.
 *  `scrollAt(top, box)` liefert ihn, `scrollBack(top, box, stand)` rechnet zurück, um wie viel zu rollen ist (box = Element mit den Abschnitten, top = Oberkante des sichtbaren Teils). */
export const SCROLL_KEEP_JS = `
  const secTops = (box) => [box.getBoundingClientRect().top].concat([].map.call(box.querySelectorAll('section'), (s) => s.getBoundingClientRect().top), [box.lastElementChild ? box.lastElementChild.getBoundingClientRect().bottom : 0]);
  const scrollAt = (top, box) => { const t = secTops(box); let i = 0; while (i < t.length - 2 && t[i + 1] <= top + 1) i++; return [i, (top - t[i]) / Math.max(1, t[i + 1] - t[i])]; };
  const scrollBack = (top, box, k) => { const t = secTops(box), i = Math.min(k[0], t.length - 2); return t[i] + k[1] * (t[i + 1] - t[i]) - top; };
`;
