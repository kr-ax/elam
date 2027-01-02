// Karte im Editor-Tab einer .machinula-Datei (seit 0.18.1): Doppelklick im Explorer zeigt Titel und Inhalt und fragt
// „Wie möchtest du den Versuchsaufbau öffnen?“ – „Im Machinula-Fenster öffnen“ (Hauptknopf) / „Als Text bearbeiten“.
// Seit 0.18.2 öffnet erst der Klick Machinula (vorher sofort beim Doppelklick → zwei Fenster); danach schließt sich der Tab.

import { T, getLang } from './i18n.ts';
import { ohneBom, PART_NAMES, type PartType } from './scenes/aufbau-model.ts';

const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ergebnis des Öffnens: Datei im Projekt, Kopie ins Projekt, nur im Speicher, nicht geöffnet */
export type MachinulaOpen = 'frage' | 'projekt' | 'kopie' | 'speicher' | 'abbruch';

export interface MachinulaFileSummary { ok: boolean; title: string; aufgabe: string; parts: string[]; wires: number; error?: string }


/** Kurzfassung des Datei-Inhalts für die Karte; fehlerhafte Dateien liefern ok = false. */
export function summarizeMachinula(text: string, fileName: string): MachinulaFileSummary {
  try {
    const j = JSON.parse(ohneBom(text)) as { titel?: unknown; aufgabe?: unknown; bauteile?: unknown; draehte?: unknown; ['drähte']?: unknown };
    const parts = Array.isArray(j.bauteile) ? j.bauteile.map((b: { id?: unknown; typ?: unknown }) => {
      const typ = String(b?.typ ?? '');
      return `${String(b?.id ?? '?')} (${PART_NAMES[typ as PartType] ? T(PART_NAMES[typ as PartType]) : typ})`;
    }) : [];
    return {
      ok: true,
      title: typeof j.titel === 'string' && j.titel.trim() ? j.titel : fileName,
      aufgabe: typeof j.aufgabe === 'string' ? j.aufgabe : '',
      parts,
      wires: Array.isArray(j.draehte) ? j.draehte.length : Array.isArray(j['drähte']) ? j['drähte'].length : 0,
    };
  } catch (e) {
    return { ok: false, title: fileName, aufgabe: '', parts: [], wires: 0, error: (e as Error).message };
  }
}

const status = (o: MachinulaOpen): string => ({
  frage: T('Wie möchtest du den Versuchsaufbau öffnen?'),
  projekt: T('Dieser Versuchsaufbau ist im Machinula-Fenster geöffnet. Änderungen dort werden automatisch in dieser Datei gespeichert.'),
  kopie: T('Eine Kopie im Projekt ist im Machinula-Fenster geöffnet. Änderungen werden in der Kopie gespeichert, nicht in dieser Datei.'),
  speicher: T('Dieser Versuchsaufbau ist im Machinula-Fenster nur im Speicher geöffnet. Sichern mit „Speichern unter …“ in der Menüleiste.'),
  abbruch: T('Der Versuchsaufbau ist gerade nicht im Machinula-Fenster geöffnet.'),
})[o];

export function machinulaFileHtml(nonce: string, cspSource: string, s: MachinulaFileSummary, opened: MachinulaOpen): string {
  const info = s.ok
    ? `<p>${status(opened)}</p>`
      + (s.aufgabe ? `<p class="aufg">${esc(s.aufgabe)}</p>` : '')
      + `<p class="small">${T('Bauteile: {0} · Drähte: {1}', s.parts.length ? esc(s.parts.join(', ')) : T('keine|Bauteile'), s.wires)}</p>`
    : `<p class="err">${T('Die Datei ist kein gültiger Versuchsaufbau: {0}', esc(s.error ?? ''))}</p><p>${T('Öffne sie als Text und korrigiere sie, oder lege in Machinula einen neuen Versuchsaufbau an.')}</p>`;
  return `<!DOCTYPE html><html lang="${getLang()}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src ${cspSource};">
<style nonce="${nonce}">
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 24px; }
  .card { max-width: 640px; padding: 18px 22px; border: 1px solid var(--vscode-panel-border, #8884); border-radius: 10px;
          background: var(--vscode-editorWidget-background, transparent); }
  h1 { font-size: 1.35em; margin: 0 0 8px; }
  p { line-height: 1.45; margin: 6px 0 12px; }
  .aufg { opacity: .85; }
  .small { font-size: .92em; opacity: .75; margin-top: 14px; }
  .err { color: var(--vscode-errorForeground, #c00); }
  button { font: inherit; padding: 6px 14px; margin: 4px 8px 0 0; border: 0; border-radius: 3px; cursor: pointer;
           background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  button.sec { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  button:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
</style></head><body>
<div class="card" role="region" aria-label="${T('Versuchsaufbau')}">
  <h1>⚡ ${esc(s.title)}</h1>
  ${info}
  ${s.ok ? `<button id="show" autofocus>${opened === 'frage' || opened === 'abbruch' ? T('Im Machinula-Fenster öffnen') : T('Im Machinula-Fenster zeigen')}</button>` : ''}<button id="text" class="${s.ok ? 'sec' : ''}">${T('Als Text bearbeiten')}</button>
</div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const b = document.getElementById('show');
  if (b) { b.addEventListener('click', function () { vscode.postMessage({ cmd: 'show' }); }); b.focus(); }
  document.getElementById('text').addEventListener('click', function () { vscode.postMessage({ cmd: 'text' }); });
</script></body></html>`;
}
