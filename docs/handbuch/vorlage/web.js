(() => {
  const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)], R = document.documentElement;
  const merken = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  R.classList.add('js');
  // hell oder dunkel: wie das Gerät, bis man selbst wählt
  const nacht = matchMedia('(prefers-color-scheme: dark)'), farbe = () => { R.dataset.hell = merken('machinula-hb-hell') ?? (nacht.matches ? '0' : '1'); };
  farbe(); nacht.addEventListener('change', farbe);
  $('#hell').onclick = () => { R.dataset.hell = R.dataset.hell === '0' ? '1' : '0'; merken('machinula-hb-hell', R.dataset.hell); };

  const seiten = $$('.seite'), titel = (s) => s.id === 'start' ? '' : $('h1, h2', s).textContent, leiste = $('#leiste'), grund = document.title;
  const neu = (tag, klasse, text) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (text !== undefined) e.textContent = text; return e; };
  let jetzt = null, sicht = null;
  const menue = (an) => { document.body.classList.toggle('menue', an); $('#menue').setAttribute('aria-expanded', an); };
  $('#menue').onclick = () => menue(!document.body.classList.contains('menue')); $('#decke').onclick = () => menue(false);

  function zeige() {   // Adresse #5.13 = Abschnitt, #5.13.2 = Zwischenüberschrift, #abb-7 = Bild
    const id = decodeURIComponent(location.hash.slice(1)) || 'start', ziel = document.getElementById(id), s = ziel?.closest('.seite') ?? seiten[0], i = seiten.indexOf(s);
    $('#sprache').href = $('#sprache').href.split('#')[0] + (id === 'start' ? '' : '#' + id); menue(false);
    if (s !== jetzt) {
      jetzt?.classList.remove('da'); s.classList.add('da'); jetzt = s; document.title = s.id === 'start' ? grund : titel(s) + ' – ' + grund;
      $$('.an', leiste).forEach((a) => { a.classList.remove('an'); a.removeAttribute('aria-current'); }); $$('.offen', leiste).forEach((l) => l.classList.remove('offen'));
      const a = $(`a[href="#${CSS.escape(s.id)}"]`, leiste);
      if (a) { a.classList.add('an'); a.setAttribute('aria-current', 'page'); leiste.querySelectorAll(':scope > ul > li').forEach((l) => l.classList.toggle('offen', l.contains(a)));
        const r = a.getBoundingClientRect(), l = leiste.getBoundingClientRect(); if (r.top < l.top + 20 || r.bottom > l.bottom - 60) leiste.scrollTop += r.top - l.top - l.height / 3; }
      const b = $('#blaettern'); b.replaceChildren();
      for (const [k, wort, kl] of [[i - 1, T.zurueck, ''], [i + 1, T.weiter, 'w']]) if (seiten[k]) { const n = neu('a', kl); n.href = '#' + seiten[k].id; n.append(neu('small', '', wort), titel(seiten[k]) || 'Machinula'); b.append(n); }
      const hier = $('#hier'), h3 = $$('h3', s); hier.replaceChildren(); sicht?.disconnect();
      if (h3.length > 1) { hier.append(neu('p', '', T.aufSeite)); for (const h of h3) { const n = neu('a', '', h.textContent); n.href = '#' + h.id; hier.append(n); }
        sicht = new IntersectionObserver(() => { let da = h3[0]; for (const h of h3) if (h.getBoundingClientRect().top < 140) da = h; $$('a', hier).forEach((n) => n.classList.toggle('an', n.hash === '#' + da.id)); }, { rootMargin: '-60px 0px -70% 0px', threshold: [0, 1] }); h3.forEach((h) => sicht.observe(h)); }
    }
    if (ziel && ziel !== s) { ziel.closest('details')?.setAttribute('open', ''); ziel.scrollIntoView(); } else scrollTo(0, 0);
  }
  addEventListener('hashchange', zeige);
  document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a && a.hash === location.hash) zeige(); });
  $('#sprache').dataset.kurz = R.lang === 'de' ? 'EN' : 'DE';

  // Suche: je Zwischenüberschrift ein Eintrag
  let verz = null; const glatt = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
  const baue = () => { verz = []; for (const s of seiten.slice(1)) { let e = { id: s.id, seite: titel(s), h: '', t: '' }; verz.push(e);
    for (const k of s.children) { if (/^H[12]$/.test(k.tagName) || k.className === 'liste') continue; if (k.tagName === 'H3') { e = { id: k.id, seite: titel(s), h: k.textContent, t: '' }; verz.push(e); continue; }
      const c = k.cloneNode(true); $$('.kop', c).forEach((x) => x.remove()); $$('td, th, li, p, figcaption, caption, summary', c).forEach((x) => x.append(' ')); e.t += ' ' + c.textContent; } }
    for (const e of verz) { e.t = e.t.replace(/\s+/g, ' ').trim(); e.gs = glatt(e.seite); e.gh = glatt(e.h); e.gt = glatt(e.t); } };
  const q = $('#q'), tr = $('#treffer'); let wahl = 0;
  const hebe = (text, w) => { const f = document.createDocumentFragment(), g = glatt(text); if (g.length !== text.length) { f.append(text); return f; } let p = 0;
    while (p < text.length) { let a = -1, l = 0; for (const x of w) { const k = g.indexOf(x, p); if (k >= 0 && (a < 0 || k < a)) { a = k; l = x.length; } } if (a < 0) break; f.append(text.slice(p, a), neu('mark', '', text.slice(a, a + l))); p = a + l; } f.append(text.slice(p)); return f; };
  function suche() {
    const w = glatt(q.value).split(/\s+/).filter(Boolean); tr.replaceChildren(); wahl = 0; tr.hidden = !w.length; if (!w.length) return; if (!verz) baue();
    const ganz = w.join(' '), wort = (t, x) => (' ' + t).includes(' ' + x), erg = [];
    for (const e of verz) { if (!w.every((x) => e.gs.includes(x) || e.gh.includes(x) || e.gt.includes(x))) continue; let p = 0;
      for (const x of w) p += (e.gs.includes(x) ? (wort(e.gs, x) ? 12 : 6) * (e.h ? .55 : 1) : 0) + (e.gh.includes(x) ? (wort(e.gh, x) ? 9 : 4) : 0) + Math.min(4, e.gt.split(x).length - 1) * .8;
      if (e.gs.includes(ganz) && !e.h) p += 12; if (e.gt.includes(ganz)) p += 2; if (/^D/.test(e.id)) p *= .7; erg.push([p, e]); }
    erg.sort((a, b) => b[0] - a[0]); if (!erg.length) { tr.append(neu('p', '', T.nichts)); return; }
    for (const [, e] of erg.slice(0, 30)) { const a = neu('a'), b = neu('b'), k = Math.max(0, Math.min(...w.map((x) => e.gt.indexOf(x)).filter((n) => n >= 0), 1e9)); a.href = '#' + e.id; b.append(hebe(e.seite, w)); if (e.h) { const i = neu('i'); i.append(' › ', hebe(e.h, w)); b.append(i); }
      const v = k > 1e8 ? 0 : k > 50 ? e.t.indexOf(' ', k - 45) + 1 : 0, z = neu('span'); z.append((v ? '… ' : ''), hebe(e.t.slice(v, v + 130), w), e.t.length > v + 130 ? ' …' : ''); a.append(b, z); tr.append(a); }
    markiere(0);
  }
  const markiere = (n) => { const a = $$('a', tr); if (!a.length) return; a[wahl]?.classList.remove('an'); wahl = (n + a.length) % a.length; a[wahl].classList.add('an'); a[wahl].scrollIntoView({ block: 'nearest' }); };
  q.addEventListener('input', suche); q.addEventListener('focus', () => { if (q.value) suche(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') markiere(wahl + 1); else if (e.key === 'ArrowUp') markiere(wahl - 1); else if (e.key === 'Enter') $$('a', tr)[wahl]?.click(); else if (e.key === 'Escape') { q.value = ''; tr.hidden = true; q.blur(); } else return; e.preventDefault(); });
  tr.addEventListener('click', (e) => { if (e.target.closest('a')) { tr.hidden = true; q.blur(); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('.suche')) tr.hidden = true; });
  addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'k' || e.metaKey && e.key === 'k' || e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); q.select(); } if (e.key === 'Escape') menue(false); });

  // Quelltext kopieren (auch dort, wo der Browser die Zwischenablage für lokale Dateien sperrt)
  for (const c of $$('.code')) { const b = neu('button', 'kop', T.kopieren); b.type = 'button'; c.append(b); b.onclick = async () => { const t = $('pre', c).textContent.replace(/\n$/, '');
    try { await navigator.clipboard.writeText(t); } catch { const f = neu('textarea'); f.value = t; f.style.cssText = 'position:fixed;opacity:0'; document.body.append(f); f.select(); document.execCommand('copy'); f.remove(); }
    b.textContent = T.kopiert; setTimeout(() => { b.textContent = T.kopieren; }, 1500); }; }
  const lupe = $('#lupe'); for (const b of $$('.bild')) b.onclick = () => { const i = $('img', lupe), o = $('img', b); i.src = o.src; i.alt = o.alt; lupe.showModal(); }; lupe.onclick = () => lupe.close();
  let zu = []; addEventListener('beforeprint', () => { zu = $$('.da details:not([open])'); zu.forEach((d) => { d.open = true; }); }); addEventListener('afterprint', () => zu.forEach((d) => { d.open = false; }));
  zeige();
})();
