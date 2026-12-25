/**
 * Rahmen der Oberfläche: Kopfleiste, Größe der Zeichnung, Fußzeile (Prüfung, Beschreibung, Konsole), Zustandsanzeige.
 * Grundlage: Apple Human Interface Guidelines (Toolbars, Layout, Sidebars, Accessibility, Design principles), Freigabe 23.12.2026.
 * Steht als letzter Baustein in der Seite und gilt für die VS-Code-Ansicht und die HTML-Datei.
 * Das Skript darf weder Backticks noch Dollar-Klammer-Ausdrücke enthalten.
 */
export const UI_CSS = String.raw`
  /* 1 Kopfleiste bleibt stehen, die Seite ist genau so hoch wie das Fenster */
  body { padding: 0; }
  .hx { position: sticky; top: 0; z-index: 55; padding: 10px 14px; background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border, #444); }
  .shell { margin: 0; border-top: 0; }
  #msg:not(:empty) { margin: 0 14px 8px; }
  nav.side { top: var(--hxh, 57px); align-self: flex-start; height: calc(100vh - var(--hxh, 57px)); min-height: 0; overflow-y: auto; }
  /* so breit wie der längste Eintrag: „Versuchsaufbau“ bricht nicht um */
  nav.side button { gap: 8px; padding-right: 6px; } nav.side { flex: 0 0 auto; width: max-content; min-width: 188px; } .shell.mini nav.side { width: 44px; min-width: 0; } nav.side .lbl { white-space: nowrap; }
  .main { padding-bottom: 28px; min-height: calc(100vh - var(--hxh, 57px)); box-sizing: border-box; }
  .credit { opacity: .8; }
  .pbar { top: var(--hxh, 57px); }
  /* Start/Pause steht in jedem Zustand am selben Platz (seit 0.32.0 bei jeder Breite). Eine Zeile: links Name, Mitte Ablauf, rechts Zustand und Programm.
     Rechts ist mindestens Platz für den längsten Text („Neu geladen · ▶ Start drücken“), die Mitte bleibt in der Mitte, solange das reicht. */
  .hx { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(max-content, 1fr); }
  .hx .pgrp { justify-self: end; justify-content: flex-end; min-width: var(--hx-r); } :root { --hx-r: 432px; } :root:lang(en) { --hx-r: 380px; } #hx-warn { display: none; }
  @media (max-width: 1100px) { .hx { gap: 8px 10px; } .hx #scenario { min-width: 120px; } }
  /* zwei Zeilen: Zustand, Programm und Fokus darunter */
  @media (max-width: 960px) { .hx { grid-template-columns: minmax(0, 1fr) auto; } .hx .pgrp { grid-column: 1 / -1; min-width: 0; } .hx .sv .moremenu { left: auto; right: 0; } }
  @media (max-width: 600px) { .hx .prog { position: static; } .hx .prog .moremenu { left: 0; right: 0; min-width: 0; } }
  /* drei Zeilen (VS Code mit Code, Dateiliste und Chat nebeneinander, Handy): die unterste bricht um, statt aus dem Fenster zu ragen (seit 0.31.1) */
  @media (max-width: 499.9px) { .hx { grid-template-columns: minmax(0, 1fr); } .hx .hmid { justify-self: center; } .hx .pgrp { flex-wrap: wrap; gap: 4px 5px; } .hx button.pill { padding: 0 4px; } .hx #more-btn { padding-left: 8px; padding-right: 8px; } #more-btn > [aria-hidden], .hx .pill.s-ready #st-time { display: none; } }
  /* unter 375 px (VS Code auf einem kleinen Bildschirm mit Dateiliste und Chat: rund 310 px) steht die Zeit nur noch in den Angaben zum Zustand, sonst wüchse die Leiste beim Start */
  @media (max-width: 374.9px) { .hx .pgrp { gap: 4px; } .hx .pill #st-time { display: none; } .hx button.pill { padding: 0 2px; } .hx .pill.s-crash { padding: 0 5px; } .hx #more-btn { padding-left: 7px; padding-right: 7px; } }

  /* 2 Die Zeichnung füllt das Fenster, randlos wie der Versuchsaufbau */
  .stage:not(.aufbau), .stage.wide:not(.aufbau) { max-width: none; padding: 0; border: 0; border-radius: 10px; box-shadow: none; }
  .stage:not(.aufbau) #stage { display: grid; place-items: center; min-height: 200px; }
  .stage:not(.aufbau) svg, .stage.wide:not(.aufbau) svg { max-height: none; }
  #scene-ui, #info, .con-wrap { max-width: none; }
  #scene-ui { margin-top: 8px; padding: 0 8px; box-sizing: border-box; } #scene-ui label { max-width: 100%; } #scene-ui select { min-width: 0; max-width: 100%; }   /* Text beginnt auf derselben Linie wie Beschreibung und Konsole */
  body.focus .stage:not(.aufbau) { border-radius: 0; }
  body.focus .main { padding: 0; min-height: 0; } body.focus #scene-ui { padding: 0 14px 6px; } body.focus .foot { margin: 0; } body.focus .foot > :not(.ae-bar.has-f) { display: none !important; }

  /* 3 Eine Taste für Start und Pause */
  #pause, #f-pause { display: none; }
  .hx .seg #start { width: 52px; padding: 6px 0; text-align: center; }
  .hleft { display: flex; align-items: center; gap: 14px; min-width: 0; } .hleft .pick { flex: 1 1 auto; }
  .hx .seg #start:disabled, #f-start:disabled { background: rgba(128,128,128,.22); color: var(--vscode-foreground); opacity: .45; }

  /* 4 Ohne Programm: genau eine blaue Taste, die weiterführt */
  .hx.leer #st-pill { display: none; }
  .hx.leer #more-btn { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: transparent; }

  body:has(#main.on-start) .hx.leer #more-btn { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border-color: var(--vscode-dropdown-border); }

  /* 5 Nichts doppelt: Ort steht in der Leiste, Einzelheiten an der Zustandsanzeige, Beschreibung und Konsole in einer Zeile */
  .shell:not(.mini) #crumb { display: none; }
  #grp-ls { display: none; }
  .shell:not(.mini) #nav-start { margin-bottom: 6px; }
  button.pill { background: transparent; border: 0; border-radius: 6px; padding: 0 8px; cursor: pointer; font: inherit; font-size: .92em; }
  button.pill:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.18)); }
  .pill #st-time { opacity: 1; }
  body.vscode-light .pill.s-running, body.vscode-high-contrast-light .pill.s-running { color: #17703d; }
  #st-pop { min-width: 250px; padding: 10px 14px; } #st-pop .stats { margin: 0; }
  .foot { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 2px 14px; margin-top: 8px; }
  .foot > #info, .foot > .con-wrap { flex: 0 0 auto; margin: 0; }
  .foot > .con-wrap:not(.closed) { flex: 1 1 100%; } .foot #con-clear { color: var(--vscode-dropdown-foreground); background: var(--vscode-dropdown-background); border-color: var(--vscode-dropdown-border); }
  .foot > #info:not(.blatt):not([hidden]) { display: contents; } .foot > #info:not(.blatt) > details { flex: 0 0 auto; margin: 0; } .foot > #info:not(.blatt) > details[open] { flex: 1 1 100%; }
  .foot > .ae-pk { margin: 0; border: 0; border-radius: 6px; } .foot > .ae-pk > summary { min-height: 28px; box-sizing: border-box; padding: 0 8px; border-radius: 6px; } .foot > .ae-pk > summary:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.18)); }
  .foot > .ae-pk[open] { flex: 1 1 100%; border: 1px solid var(--vscode-panel-border, #444); }
  /* Aufgeklapptes bleibt im Fenster: höchstens ein Drittel hoch, die Zeichnung macht Platz */
  .foot > .ae-pk[open], .foot > #info:not(.blatt) > details[open] { max-height: 34vh; overflow: auto; }
  .foot > .ae-pk[open] > summary, .foot > #info:not(.blatt) > details[open] > summary { position: sticky; top: 0; background: var(--vscode-editor-background); }
  .foot > .ae-pk.has-f[open] { border-color: #e5534b; }
  .foot > .ae-pk.has-f > summary { background: color-mix(in srgb, #e5534b 15%, var(--vscode-editor-background)); } .foot > .ae-pk.has-w > summary { background: color-mix(in srgb, #d29922 15%, var(--vscode-editor-background)); }
  /* Beschreibung als Blatt rechts, wie die Bauteilbeschreibung im Versuchsaufbau; breite Fenster: die Zeichnung macht Platz */
  .foot > #info.blatt { display: none; position: fixed; z-index: 40; top: calc(var(--hxh, 57px) + 10px); right: 12px; bottom: 12px; width: min(560px, calc(100vw - 40px)); box-sizing: border-box; overflow: auto; padding: 0 14px 18px;
    background: var(--vscode-editorWidget-background, #252526); color: var(--vscode-editorWidget-foreground, inherit); border: 1px solid var(--vscode-editorWidget-border, #454545); border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,.22); }
  .foot > #info.blatt.offen { display: block; }
  .foot > #info.blatt > details > summary { display: none; }
  .blh { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; margin: 0 -14px 6px; padding: 8px 8px 8px 14px; background: inherit; border-bottom: 1px solid var(--vscode-panel-border, #444); font-size: 1.05em; }
  .blh button { width: 30px; height: 28px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: inherit; font-size: 15px; } .blh button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.25)); }
  #info-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; font-weight: 600; }
  #info-btn::before { content: '▸'; display: inline-block; width: 1em; } #info-btn[aria-expanded=true]::before { content: '▾'; }
  #info-btn:hover, #info-btn[aria-expanded=true] { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.18)); }
  #view-parts[hidden] ~ .foot > #info-btn { display: none; }
  @media (min-width: 1100px) { body.sheet-on:not(.focus) #main:not(.split) { padding-right: 584px; } }
  #view-parts[hidden] ~ .foot > #info, #view-parts[hidden] ~ .foot > .ae-bar { display: none !important; }
  .foot > #info > details { border: 0 !important; padding: 0; background: transparent; }
  .foot > #info > details > summary, .foot .con-head h3 button { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 0 8px; margin: 0; border-radius: 6px; font-weight: 600; cursor: pointer; list-style: none; }
  .foot > #info > details > summary::-webkit-details-marker { display: none; }
  .foot > #info > details > summary::before { content: '▸'; display: inline-block; width: 1em; }
  .foot > #info > details[open] > summary::before { content: '▾'; }
  .foot > #info > details > summary:hover, .foot .con-head h3 button:hover { background: var(--vscode-toolbar-hoverBackground, rgba(128,128,128,.18)); }
  .foot .con-head { margin: 0; gap: 2px; } .foot .con-head h3 { flex: 0 1 auto; } .foot .con-wrap:not(.closed) .con-info { flex: 1; }
  .foot > #info > details > *:not(summary) { margin-left: 8px; margin-right: 8px; }
  #tab-dbg.m-timer label[for=tm-slow] { display: none; }
  nav.side .grp { opacity: .8; }

  /* 6 Signale: 1 Einheit = 1 Bildpunkt, nur nutzbare Bedienelemente */
  svg.timing { min-width: 0; }
  svg.timing text.tl { font-size: 13px; }
  .tcard { max-width: none; }
  .tbar [hidden] { display: none !important; }
  /* untereinander (schmales Fenster): volle Breite, sonst richtet sich die Fläche nach der Zeichnung und beide schrumpfen */
  @media (max-width: 1000px) { #main.split { align-items: stretch; } }
  #main.split .twrap { overflow-x: hidden; }

  /* 7 Versuchsaufbau */
  .stage.aufbau { max-width: none; }
  .stage.aufbau #stage { min-height: 240px; height: var(--aeh, calc(100vh - 170px)); }
  @media (min-width: 861px) { #ae-lib { max-height: var(--aeh, calc(100vh - 170px)); } }   /* darunter steht die Bibliothek über der Fläche (aufbauview.ts) */
  @media (min-width: 1000px) { body.focus #ae-tb { padding-right: 320px; } }   /* Platz für die Leiste des Fokus-Modus */
  .ae-end { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; } #ae-tb .ae-unsaved { margin-left: 4px; }
  #ae-tb button.ae-unsaved { height: 28px; padding: 0 12px; border: 1px solid #9a5b13; border-radius: 14px; font-size: 13px; font-weight: 600; }
  body:has(#ae-ctx) #ae-ftb { display: none; }
  body.vscode-light #ae-ctx .ae-ci.ae-danger { color: #b42318; } body.vscode-light #ae-ctx .ae-ci.ae-danger:hover { color: #fff; }
  body.vscode-light #ae-tb .ae-unsaved, body.vscode-high-contrast-light #ae-tb .ae-unsaved { color: #17703d; border-color: #9cc9ae; }
  body.vscode-light #ae-tb .ae-unsaved.dirty, body.vscode-high-contrast-light #ae-tb .ae-unsaved.dirty { color: #9a4a00; border-color: #e3b27e; }
  body.vscode-light #ae-tb button.on, body.vscode-high-contrast-light #ae-tb button.on { color: #005fb8; }
  body.vscode-light .stage.aufbau text.ae-hell, body.vscode-high-contrast-light .stage.aufbau text.ae-hell { fill: var(--ae-lab); }
`;

export const UI_JS = String.raw`
  // ---------- Rahmen der Oberfläche ----------
  // Beschreibung und Konsole teilen sich eine Zeile unter der Zeichnung
  const FOOT = document.createElement('div'); FOOT.className = 'foot';
  const infoBtn = document.createElement('button'); infoBtn.type = 'button'; infoBtn.id = 'info-btn'; infoBtn.setAttribute('aria-controls', 'info');
  $('con-wrap').parentNode.insertBefore(FOOT, $('con-wrap')); FOOT.appendChild(infoBtn); FOOT.appendChild($('con-wrap')); FOOT.appendChild($('info'));
  /** Beschreibung der Lernsituation: Taste in der Fußzeile, Inhalt als Blatt rechts (ob offen, bleibt gemerkt) */
  function infoBlatt(on) {
    const box = $('info'), d = $('info-d'), has = !!d && !!current && !isAe(current);
    if (!has) box.querySelectorAll('.blh').forEach((o) => o.remove());
    box.classList.toggle('blatt', has); infoBtn.hidden = !has; infoBtn.textContent = TR('Beschreibung');
    if (has && !box.querySelector('.blh')) {
      const h = document.createElement('div'); h.className = 'blh'; const b = document.createElement('b'); b.textContent = TR('Beschreibung'); h.appendChild(b);
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.title = TR('Schließen'); x.setAttribute('aria-label', TR('Schließen')); x.onclick = () => { infoBlatt(false); infoBtn.focus(); }; h.appendChild(x);
      box.insertBefore(h, box.firstChild); d.open = true;
    }
    if (on !== undefined) saveState({ infoOpen: on });
    const open = has && !!(vscode.getState() || {}).infoOpen && (curArea === 'sketch' || splitOn() && !!areaName(curArea));
    box.classList.toggle('offen', open); document.body.classList.toggle('sheet-on', open); infoBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    stageFit();
  }
  infoBtn.onclick = () => infoBlatt(!$('info').classList.contains('offen'));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('info').classList.contains('offen') && !FOCUS.on) infoBlatt(false); });
  // Größe der Zeichnung: so groß, wie Fenster und Bedienleiste es zulassen; kleine Aufbauten höchstens 2,6-fach (im Fokus ohne Grenze).
  // Die Fläche reicht immer bis zur Fußzeile, damit Bedienleiste, Beschreibung und Konsole stets am selben Platz stehen; schmale Fenster: nur so hoch wie nötig
  function stageFit() {
    document.documentElement.style.setProperty('--hxh', FOCUS.on ? '0px' : $('hx').offsetHeight + 'px');
    const box = $('stage-box'), st = $('stage'), svg = st.querySelector('svg'), ui = $('scene-ui');
    const con = $('con-wrap'), line = Math.max(28, $('con-tog').offsetHeight), footH = FOCUS.on ? 0 : line + 8 + (con.classList.contains('closed') ? 0 : con.offsetHeight + 4), uiH = ui.hidden ? 0 : ui.offsetHeight + 8;
    const ae = box.classList.contains('aufbau');   // im Versuchsaufbau zählen Prüfung, Beschreibung und Pins live mit
    // geteilt und untereinander: höchstens die halbe Höhe, damit Signale (oder Pins …) darunter noch im Fenster stehen
    const teil = !FOCUS.on && window.innerWidth <= 1000 && $('main').classList.contains('split') && !$('main').classList.contains('swap') ? .5 : 1;
    if (ae) {   // Fläche und Bibliothek reichen bis zur Fußzeile, gerechnet ab der echten Lage (Menüleiste und Bibliothek können darüber umbrechen)
      const t = st.getBoundingClientRect().top + window.scrollY;
      let h = Math.max(240, Math.floor((window.innerHeight - t - FOOT.offsetHeight - (FOCUS.on ? 0 : 36)) * teil));
      // Webseite darunter: Der Aufbau nimmt nur so viel Höhe, wie er bei voller Breite braucht
      if (curArea === 'web' && window.innerWidth <= 1000 && AE.dims) h = Math.min(h, Math.max(140, Math.ceil(st.clientWidth * AE.dims.h / AE.dims.w) + 6));
      if (box.offsetParent) document.documentElement.style.setProperty('--aeh', h + 'px');
    }
    pageFit();
    if (!svg || ae) { st.style.height = ''; return; }
    if (!box.offsetParent) return;
    const vb = svg.viewBox.baseVal, top = box.getBoundingClientRect().top + window.scrollY;
    const h = Math.max(220, (window.innerHeight - top - uiH - footH - (FOCUS.on ? 0 : 36)) * teil), w = box.clientWidth - (FOCUS.on ? 0 : 20);
    const k = Math.min(w / vb.width, (h - 8) / vb.height, FOCUS.on ? 99 : 2.6);
    svg.style.width = Math.floor(vb.width * k) + 'px'; svg.style.height = Math.floor(vb.height * k) + 'px';
    st.style.height = Math.floor(window.innerWidth >= 900 && !$('main').classList.contains('split') && !$('info').classList.contains('offen') ? h : Math.min(h, vb.height * k + 40)) + 'px';
  }
  /** Bereich gewechselt: Blatt nur bei der Lernsituation, Maße neu */
  function uiArea() { infoBlatt(); T.dirty = true; }
  window.addEventListener('resize', () => { T.dirty = true; stageFit(); });
  // erst im nächsten Bild rechnen: stageFit ändert selbst Größen, sonst meldet der Browser eine Schleife
  { let rq = 0; const ro = new ResizeObserver(() => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; stageFit(); }); }); ro.observe($('hx')); ro.observe($('scene-ui')); ro.observe($('main')); ro.observe($('con-wrap')); ro.observe(FOOT); }
  // Einzelheiten (Zyklen, PC, Geschwindigkeit, Datei) hängen an der Zustandsanzeige; nach einem Absturz öffnet sie das Kärtchen (crashview.ts)
  // Rechtsbündig unter der Plakette, in schmalen Fenstern so weit nach rechts, dass links nichts abgeschnitten ist (seit 0.32.0)
  const stPlace = () => { const p = $('st-pop'); if (p.hidden) return; p.style.right = ''; const x = p.getBoundingClientRect().left; if (x < 8) p.style.right = (x - 8) + 'px'; };
  window.addEventListener('resize', stPlace);
  $('st-pill').onclick = (e) => { e.stopPropagation(); if (CR.info) return; const p = $('st-pop'); p.hidden = !p.hidden; stPlace(); $('st-pill').setAttribute('aria-expanded', p.hidden ? 'false' : 'true'); };
  document.addEventListener('pointerdown', (e) => { if (!$('st-pop').hidden && !$('st-wrap').contains(e.target)) { $('st-pop').hidden = true; $('st-pill').setAttribute('aria-expanded', 'false'); } });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('st-pop').hidden) { $('st-pop').hidden = true; $('st-pill').setAttribute('aria-expanded', 'false'); $('st-pill').focus(); } });
  // Leertaste: Start/Pause, solange kein Bedienelement den Fokus hat
  window.addEventListener('keydown', (e) => {
    if (e.key !== ' ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target; if (t && t !== document.body && t.closest && t.closest('button, select, input, textarea, summary, a, [role=button], [role=switch], [tabindex]')) return;
    e.preventDefault(); if (!$('start').disabled) $('start').click();
  });
  // Mausklick in die Leiste behält den Fokus nicht, sonst drückt die Leertaste dort noch einmal
  $('side').addEventListener('click', (e) => { if (e.detail && document.activeElement && $('side').contains(document.activeElement)) document.activeElement.blur(); });
  var uiReady = true;   // var: vorher undefined, die früher laufenden Teile fragen danach
  infoBlatt();
`;
