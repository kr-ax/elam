/** Mehrere Tabs oder Fenster teilen sich den Speicher des Browsers (seit 0.37.2). Bis 0.37.1 schrieb jeder seinen ganzen Stand zurück und löschte damit
 *  Versuchsaufbauten, die inzwischen ein anderer angelegt oder geändert hatte. Ohne Browser-Aufrufe (testbar). */
import { memAufbauKey, type MemAufbau } from '../../vscode-extension/src/aufbau-info.ts';

const text = (m: MemAufbau | undefined): string => (m ? JSON.stringify([m.text, m.dirty, m.lastFile ?? '']) : '');
const titel = (m: MemAufbau): string => { try { return String(JSON.parse(m.text).titel ?? '') || 'aufbau'; } catch { return 'aufbau'; } };

/** Führt zwei Stände zusammen. `basis` = was dieser Tab zuletzt im Speicher gesehen hat, `hier` = sein Stand, `dort` = der Speicher jetzt.
 *  Was nur eine Seite geändert hat, gilt; haben beide denselben Aufbau geändert, bleiben beide, der fremde unter eigenem Schlüssel.
 *  Hat eine Seite geschlossen, was die andere geändert hat, bleibt der geänderte Aufbau. */
export function zusammenfuehren(basis: readonly MemAufbau[], hier: readonly MemAufbau[], dort: readonly MemAufbau[]): MemAufbau[] {
  const von = (l: readonly MemAufbau[], k: string): MemAufbau | undefined => l.find((m) => m.key === k);
  const out: MemAufbau[] = [], fremd: MemAufbau[] = [];
  for (const h of hier) {
    const b = text(von(basis, h.key)), d = von(dort, h.key);
    if (text(h) === b) { if (d) out.push(text(d) === b ? h : d); continue; }          // hier unverändert: der Speicher gilt, auch wenn er dort fehlt
    out.push(h);
    if (d && text(d) !== b && text(d) !== text(h)) fremd.push(d);
  }
  for (const d of dort) if (!von(hier, d.key) && text(d) !== text(von(basis, d.key))) out.push(d);
  for (const f of fremd) out.push({ ...f, key: memAufbauKey(titel(f), [...out, ...dort]) });
  return out;
}
