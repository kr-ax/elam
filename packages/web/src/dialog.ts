/** Kleine Helfer, die in VS Code das Programm selbst stellt: Rückfrage, kurze Meldung, Zwischenablage, Datei speichern */
import { T } from '../../vscode-extension/src/i18n.ts';

const button = (text: string, cls: string): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.className = cls; return b; };

export function confirmBox(title: string, detail: string, okText: string): Promise<boolean> {
  return new Promise((done) => {
    const d = document.createElement('dialog'); d.className = 'webdlg';
    const h = document.createElement('b'); h.textContent = title; h.id = 'webdlg-t'; d.setAttribute('aria-labelledby', h.id);
    const p = document.createElement('p'); p.textContent = detail;
    const row = document.createElement('div');
    const no = button(T('Abbrechen'), 'secondary'), yes = button(okText, '');
    row.append(no, yes); d.append(h, p, row); document.body.append(d);
    let ok = false;
    yes.onclick = () => { ok = true; d.close(); };
    no.onclick = () => d.close();
    d.onclose = () => { d.remove(); done(ok); };
    d.showModal(); no.focus();
  });
}

export function toast(text: string): void {
  document.querySelector('.webtoast')?.remove();
  const t = document.createElement('div'); t.className = 'webtoast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), 2500);
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* als lokale Datei je nach Browser gesperrt */ }
  const t = document.createElement('textarea'); t.value = text; t.className = 'webcopy'; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove(); return ok;
}

export function download(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
