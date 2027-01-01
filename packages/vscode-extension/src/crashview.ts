/**
 * Hinweis „Abgestürzt“ in der Kopfleiste (seit 0.28.0): Nach einem HardFault wird die Zustandsanzeige rot, darunter klappt ein
 * Kärtchen auf: was passiert ist, eine häufige Ursache und der Sprung zur Stelle im Prozessor. Ein Klick daneben oder Esc schließt
 * es, ein Klick auf die Anzeige öffnet es wieder (ohne Absturz zeigt der Klick Zyklen, PC und Datei, siehe uiview.ts). Die Lernsituation bleibt stehen oder läuft weiter wie auf der Platine.
 *
 * Seit 0.30.0 auch „Hängt“: Endlosschleife ohne Ausweg (kind 'hang').
 *
 * Datenquelle: `SimSnapshot.crash` (crash.ts). Dieses Modul liefert nur Textbausteine (CSS, HTML, JavaScript) für `webview.ts`.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten.
 */

export const CRASH_CSS = String.raw`
  .pwrap { position: relative; display: inline-flex; flex: none; }
  .hx .pill.s-crash { color: var(--t-rot); background: rgba(229,72,77,.12); border-radius: 8px; padding: 0 10px; cursor: pointer; }
  .hx .pill.s-crash:hover { background: rgba(229,72,77,.20); }
  .hx .pill.s-crash:focus-visible { outline: 2px solid var(--vscode-focusBorder, #0078d4); outline-offset: 1px; }
  .crashbox { position: absolute; top: calc(100% + 11px); left: 0; z-index: 62; box-sizing: border-box; width: min(330px, calc(100vw - 24px)); padding: 13px 16px 14px;
    border-radius: 12px; border: 1px solid var(--vscode-menu-border, var(--vscode-panel-border, #454545)); background: var(--vscode-menu-background, var(--vscode-editorWidget-background, #252526)); color: var(--vscode-menu-foreground, var(--vscode-foreground));
    box-shadow: 0 10px 30px rgba(0,0,0,.28); font-size: 13.5px; line-height: 1.45; white-space: normal; }
  .crashbox[hidden] { display: none; }
  .crashbox::before { content: ''; position: absolute; top: -7px; left: calc(var(--ax, 60px) - 6px); width: 12px; height: 12px; transform: rotate(45deg); background: inherit;
    border-left: 1px solid var(--vscode-menu-border, var(--vscode-panel-border, #454545)); border-top: 1px solid var(--vscode-menu-border, var(--vscode-panel-border, #454545)); }
  .crashbox p { margin: 0 0 6px; overflow-wrap: anywhere; } .crashbox p span { display: inline-block; } .crashbox .cause { color: var(--vscode-descriptionForeground, #8b97ab); }
  .crashbox code { font-family: var(--vscode-editor-font-family, monospace); font-size: .94em; background: rgba(128,128,128,.16); border-radius: 4px; padding: 1px 4px; }
  .crashbox button { margin-top: 6px; }
  #fbar #f-state.crashed { opacity: 1; color: var(--t-rot); font-weight: 600; }
  .ln.fault { background: rgba(229,72,77,.20); outline: 1px solid rgba(229,72,77,.65); }
`;

export const CRASH_HTML = `<div class="crashbox" id="crash" role="group" aria-label="Programm abgestürzt" hidden><p id="crash-text"></p><p class="cause" id="crash-cause"></p><button type="button" class="secondary" id="crash-show">Stelle im Prozessor zeigen</button></div>`;

export const CRASH_JS = String.raw`
  // ---------- Programm abgestürzt ----------
  const CR = { info: null, key: '' };
  function crashText(c) {
    const a = '0x' + (c.address >>> 0).toString(16).toUpperCase().padStart(8, '0');
    switch (c.kind) {
      case 'hang': return c.cause === 'handler' ? TR('Der Interrupt {0} ist eingeschaltet, hat aber keine Funktion.', c.part)
        : c.cause === 'storm' ? TR('läuft ohne Pause. Das Hauptprogramm kommt nicht mehr dran.') : c.cause === 'masked' ? TR('wartet endlos, weil die Interrupts gesperrt sind.')
        : c.cause === 'isrtime' || c.cause === 'isrwait' ? TR('wartet endlos, weil die Interrupt-Funktion noch läuft.') : TR('hält das Programm an.');
      case 'align': return TR('greift auf {0} zu. Für {1} Bytes muss die Adresse durch {1} teilbar sein.', a, c.width);
      case 'jump': return TR('springt zu {0}. Dort ist kein Programm.', a);
      case 'stack': return TR('Der Stack ist voll.');
      case 'opcode': return TR('führt einen ungültigen Befehl aus.');
      case 'missing': return TR('benutzt {0}. Diesen Teil des Controllers bildet Machinula nicht nach.', c.part);
      default: return TR('greift auf {0} zu. Dort ist kein Speicher.', a);
    }
  }
  function crashCause(c) {
    switch (c.cause) {
      case 'smash': return TR('Oft hat ein zu großer Array-Index den Stack überschrieben.');
      case 'recursion': return TR('Oft ruft sich eine Funktion endlos selbst auf.');
      case 'local': return TR('Oft ist ein Array in einer Funktion zu groß.');
      case 'callback': return TR('Oft hat ein Funktionszeiger noch keinen Wert.');
      case 'pointer': return TR('Oft hat ein Zeiger noch keinen Wert.');
      case 'cast': return TR('Oft wurde ein Zeiger in einen anderen Datentyp umgewandelt.');
      case 'board': return TR('Oft ist das Programm für ein anderes Board gebaut.');
      case 'handler': return TR('Oft ist ihr Name falsch geschrieben. Er muss {0} heißen.', c.part + '_IRQHandler');
      case 'storm': return TR('Oft wird das Interrupt-Flag nicht gelöscht.');
      case 'masked': return TR('Oft fehlt {0} nach {1}.', 'interrupts()', 'noInterrupts()');
      case 'isrtime': return TR('In einer Interrupt-Funktion steht die Zeit für delay() und millis() still.');
      case 'isrwait': return TR('Solange sie läuft, kommt kein anderer Interrupt dran.');
      case 'library': return TR('Oft ist ein übergebener Wert oder Pin falsch.');
      case 'machinula': return TR('Auf der Platine läuft das Programm weiter.');
      default: return TR('Oft ist ein Array-Index zu groß.');
    }
  }
  /** Unter die Anzeige, aber immer ganz im Fenster */
  function crashPlace() {
    const box = $('crash');
    if (box.hidden) return;
    const p = $('st-pill').getBoundingClientRect(), mid = p.left + p.width / 2, w = box.offsetWidth;
    const x = Math.max(12, Math.min(document.documentElement.clientWidth - w - 12, mid - w / 2));
    box.style.left = (x - p.left) + 'px';
    box.style.setProperty('--ax', (mid - x) + 'px');
  }
  function crashOpen(on) {
    $('crash').hidden = !on;
    $('st-pill').setAttribute('aria-expanded', on ? 'true' : 'false');
    crashPlace();
  }
  function crashUpdate(c) {
    const pill = $('st-pill'), key = c ? [c.cycle, c.pc, c.kind, LANG].join() : '';
    if (key === CR.key) return;
    const fresh = !!c && !CR.info;
    CR.key = key; CR.info = c;
    $('st-pop').hidden = true; pill.setAttribute('aria-expanded', 'false');
    pill.setAttribute('aria-controls', c ? 'crash' : 'st-pop');
    if (!c) {
      $('crash').hidden = true;
      crashMark(false);
      return;
    }
    const p = $('crash-text'); p.textContent = '';
    const whole = c.kind === 'stack' || c.cause === 'handler';   // Der Satz steht für sich, ohne Funktion davor
    $('crash').setAttribute('aria-label', c.kind === 'hang' ? TR('Programm hängt') : TR('Programm abgestürzt'));
    if (!c.chain.length && !whole) p.appendChild(document.createTextNode(TR('Das Programm')));
    c.chain.forEach((n, i) => {
      if (i) p.appendChild(document.createTextNode(' → '));
      if (n === '…') { p.appendChild(document.createTextNode(n)); return; }
      const k = document.createElement('code'); k.textContent = n + '()'; p.appendChild(k);
    });
    // Der zweite Satz bleibt zusammen: Passt er nicht mehr in die Zeile, beginnt er eine neue
    const t = crashText(c), cut = t.indexOf('. ') + 2;
    p.appendChild(document.createTextNode((!whole ? ' ' : c.chain.length ? ': ' : '') + (cut > 1 ? t.slice(0, cut) : t)));
    if (cut > 1) { const s2 = document.createElement('span'); s2.textContent = t.slice(cut); p.appendChild(s2); }
    // Namen von Funktionen in der Ursache wie im Satz darüber als Code
    const cause = $('crash-cause'); cause.textContent = '';
    crashCause(c).split(/([A-Za-z_]+\(\))/).forEach((s, i) => { if (!s) return; const n = document.createElement(i % 2 ? 'code' : 'span'); n.textContent = s; n.style.display = 'inline'; cause.appendChild(n); });
    $('crash-show').hidden = c.func === null;
    if (fresh) crashOpen(true); else crashPlace();
  }
  /** Zeile des Absturzes in der Assembler-Ansicht */
  function crashMark(scroll) {
    rows.forEach((r, a) => r.classList.toggle('fault', !!CR.info && CR.info.pc === a));
    const r = CR.info && rows.get(CR.info.pc);
    if (scroll && r) r.scrollIntoView({ block: 'center' });
  }
  $('st-pill').addEventListener('click', () => { if (CR.info) crashOpen($('crash').hidden); });
  $('crash-show').onclick = () => {
    const c = CR.info;
    if (!c || c.func === null) return;
    crashOpen(false);
    follow = false; wantAddr = c.func;
    if (listing && listing.address === c.func) crashMark(false);
    showArea('cpu', 'code');
    CR.jump = true;
  };
  document.addEventListener('pointerdown', (e) => { if (!$('crash').hidden && !$('st-wrap').contains(e.target)) crashOpen(false); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('crash').hidden) { const inside = $('crash').contains(document.activeElement); crashOpen(false); if (inside) $('st-pill').focus(); } });
  window.addEventListener('resize', crashPlace);
`;
