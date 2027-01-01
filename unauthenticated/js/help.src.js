/*
   File:        help.src.js
   Created:     2026-12-30 10:55, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: The Help panel and the Help Center
*/
/*!
 * Meridian for Webmin: the Help panel and the Help Center.
 *
 * Fetched when help is first opened. The guides come from the theme, and the
 * help about single fields from Webmin's own help.cgi. Everything is added as
 * text or from a short list of allowed elements, never as raw HTML.
 *
 * Licensed under MIT, like the rest of the theme.
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const $1 = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const text = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const prefix = () => root.dataset.webprefix || '';
  const centerUrl = (q) => prefix() + '/help_center.cgi' + (q ? '?' + new URLSearchParams(q) : '');
  let h;

  const go = (url) => { if (window.get_pjax_content) window.get_pjax_content(url); else location.href = url; };
  /* A link inside the panel; with a modifier key it opens in a new tab as usual */
  function link(url, label, cls) {
    return h('a' + (cls || ''), { href: url, onclick: (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault(); e.stopPropagation();
      if (panel && matchMedia('(max-width: 864.98px)').matches) close();
      go(url);
    } }, label);
  }

  async function ask(q) {
    const r = await fetch(centerUrl({ format: 'json', ...q }), { headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('No answer');
    return r.json();
  }

  /* The documentation by the makers of Webmin and Virtualmin, in a new tab */
  const official = (u, cls) => (/^https:\/\/(webmin|www\.virtualmin)\.com\/docs\//.test(u || '') ? [h('a' + cls, { href: u, target: '_blank', rel: 'noopener noreferrer' }, 'Official documentation at ' + new URL(u).hostname.replace('www.', '') + ' ↗')] : []);

  /* **bold**, `code` and [label](/address) */
  function rich(tag, t) {
    const e = h(tag);
    for (const part of (t || '').split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(\/[^)\s]*\))/)) {
      let m;
      if (/^\*\*/.test(part)) e.append(h('strong', null, part.slice(2, -2)));
      else if (/^`/.test(part)) e.append(h('code', null, part.slice(1, -1)));
      else if ((m = /^\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)$/.exec(part))) e.append(link(prefix() + m[2], m[1]));
      else e.append(part);
    }
    return e;
  }

  function guide(g, steps) {
    if (!g) return [];
    const out = [];
    if (g.what) { const p = rich('p', g.what); p.className = 'm-h-what'; out.push(p); }
    if (g.do.length) out.push(h(steps ? 'ol.m-h-steps' : 'ul.m-h-do', null, ...g.do.map((x) => rich('li', x))));
    return [...out, ...cares(g.care)];
  }
  const cares = (list) => list.map((c) => h('div.m-h-care', null, h('span.m-h-sr', null, 'Take care: '), rich('span', c)));

  /* One page, for somebody who has never seen it: what it is for, what to fill in,
     the steps, what can go wrong and which other pages belong to it */
  function pageGuide(g) {
    const out = guide({ ...g, care: [] }), head = (t) => out.push(h('h3', null, t));
    const fold = (t, ...inner) => h('details.m-h-topic', null, h('summary', null, t), h('div.m-h-body', null, ...inner));
    if ((g.terms || []).length) { head('What to fill in'); out.push(h('dl.m-h-terms.m-h-fields', null, ...g.terms.flatMap(([a, b]) => [rich('dt', a), rich('dd', b)]))); }
    for (const j of g.jobs || []) { head(j.title); out.push(h('ol.m-h-steps', null, ...j.steps.map((x) => rich('li', x))), ...cares(j.care)); }
    out.push(...cares(g.care));
    if ((g.fits || []).length) { head('How it fits with the rest'); out.push(h('ul.m-h-do', null, ...g.fits.map((x) => rich('li', x)))); }
    if ((g.fixes || []).length) { head('If something goes wrong'); out.push(h('div.m-h-topics', null, ...g.fixes.map(([a, b]) => fold(a, rich('p', b))))); }
    return out;
  }

  /* What is seen, how jobs are done, and what to do when something fails. In the
     panel each job folds, because there is little room beside the page */
  function depth(g, small) {
    if (!g) return [];
    const out = [], head = (t) => h(small ? 'h3' : 'h2', null, t);
    const list = (rows) => h('dl.m-h-terms', null, ...rows.flatMap(([a, b]) => [rich('dt', a), rich('dd', b)]));
    const fold = (t, ...inner) => h('details.m-h-topic', null, h('summary', null, t), h('div.m-h-body', null, ...inner));
    const jobs = g.jobs || [], terms = g.terms || [], fixes = g.fixes || [];
    const steps = (j) => [h('ol.m-h-steps', null, ...j.steps.map((x) => rich('li', x))), ...cares(j.care)];
    if (jobs.length) out.push(head('How to'), h('div.m-h-topics', null, ...jobs.map((j, i) => (small ? fold(j.title, ...steps(j)) : h('section.m-h-job', { id: 'm-job-' + i }, h('h3', null, j.title), ...steps(j))))));
    if (terms.length) out.push(...(small ? [h('div.m-h-topics', null, fold('What the words mean', list(terms)))] : [head('What the words mean'), h('div.m-h-box', null, list(terms))]));
    if (fixes.length) out.push(head('If something goes wrong'), small ? h('div.m-h-topics', null, ...fixes.map(([a, b]) => fold(a, rich('p', b)))) : h('div.m-h-box', null, list(fixes)));
    return out;
  }

  /* ---------- Webmin's own help files ---------- */
  const KEEP = /^(P|B|I|U|TT|CODE|EM|STRONG|UL|OL|LI|BR|TABLE|TBODY|THEAD|TR|TD|TH|PRE|DL|DT|DD|H3|H4|H5|BLOCKQUOTE|SMALL)$/;
  const DROP = /^(SCRIPT|STYLE|LINK|META|TITLE|NOSCRIPT|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|SELECT|TEXTAREA|HR|SVG|IMG)$/i;
  function copy(from, to, base, into) {
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { to.append(n.data); continue; }
      if (n.nodeType !== 1 || DROP.test(n.tagName) || n.matches('.ui_subheading')) continue;
      if (n.tagName === 'A' && n.getAttribute('href')) { to.append(anchor(n, base, into)); continue; }
      if (!KEEP.test(n.tagName)) { copy(n, to, base, into); continue; }
      const e = document.createElement(n.tagName);
      copy(n, e, base, into);
      if (e.tagName !== 'P' || text(e)) to.append(e);
    }
  }
  function anchor(a, base, into) {
    let u;
    try { u = new URL(a.getAttribute('href'), base); } catch (e) { return text(a); }
    if (!/^https?:$/.test(u.protocol)) return text(a);
    if (u.origin !== location.origin) return h('a', { href: u.href, target: '_blank', rel: 'noopener' }, text(a));
    if (u.pathname.includes('/help.cgi/')) return h('a', { href: u.href, onclick: (e) => { e.preventDefault(); e.stopPropagation(); fill(into, u.href); } }, text(a));
    return link(u.pathname + u.search, text(a));
  }
  async function fill(into, url) {
    into.replaceChildren(h('p.m-h-dim', null, 'Loading…'));
    try {
      const r = await fetch(url, { headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
      if (!r.ok) throw new Error(r.status);
      const d = new DOMParser().parseFromString(await r.text(), 'text/html'), out = document.createDocumentFragment();
      copy(d.body, out, new URL(url, location.href), into);
      into.replaceChildren(out);
      if (!text(into)) into.replaceChildren(h('p.m-h-dim', null, 'This help file is empty.'));
    } catch (e) { into.replaceChildren(h('p.m-h-dim', null, 'This help could not be loaded. Close it and open it again to retry.')); }
  }
  function topic(url, title, open) {
    const body = h('div.m-h-body');
    let asked = false;
    const d = h('details.m-h-topic', { ontoggle: () => { if (d.open && (!asked || $1('.m-h-dim', body))) { asked = true; fill(body, url); } } }, h('summary', null, title), body);
    if (open) d.open = true;
    return d;
  }
  const topicUrl = (mod, id) => prefix() + '/help.cgi/' + encodeURIComponent(mod) + '/' + encodeURIComponent(id);

  /* The fields on this page that have help: their names are links to it */
  function fields() {
    const seen = new Set(), out = [];
    for (const a of $$('#content a[href*="/help.cgi/"]')) {
      if (a.closest('#m-help-center') || !a.getClientRects().length && !a.closest('.opener_hidden, .collapse, [class*=hidden]')) continue;
      const name = text(a).replace(/\s*\?+$/, ''), u = a.getAttribute('href');
      if (!name || seen.has(u)) continue;
      seen.add(u); out.push([u, name]);
    }
    return out;
  }

  /* ---------- Help beside a field ----------
   * A "?" after the name of each field that something is known about. It opens a
   * small note with only that. Names that Webmin links to its own help get the same
   * note, with Webmin's words below. Names are compared as text, so a page in
   * another language keeps Webmin's own help and gets no wrong one. */
  const CONTROL = 'input:not([type=hidden]), select, textarea, [contenteditable]';
  const HLINK = 'a[href*="/help.cgi/"]';
  const known = new Map();
  let note = null, noteFor = null;
  const key = (t) => (t || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*"“”]/g, '').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}(]+|[^\p{L}\p{N})%]+$/gu, '').toLowerCase().replace('mariadb', 'mysql');
  const off = () => { try { return localStorage.getItem('m-field-help') === '0'; } catch (e) { return false; } };

  /* Names to texts. "A / B" and "A, B" in a guide explain two fields at once */
  function about(page) {
    if (!known.has(page)) {
      if (known.size > 40) known.clear();
      const p = ask({ fields: page }).then((r) => {
        const m = new Map(), put = (k, v) => { if (k && !m.has(k)) m.set(k, v); };
        const say = (k) => { for (const [names, t, kind] of r.fields || []) if (kind === k) for (const n of names) put(key(n), [t, kind]); };
        say('p'); say('m');
        for (const [names, t, kind] of r.fields || []) if (kind === 'p') for (const n of names) {
          const parts = n.split(/,\s+|\s+\/\s+|\s+(?:or|and)\s+(?=[A-Z*])/).map(key);
          if (parts.length > 1) for (const k of parts) if (k.length > 2) put(k, [t, kind]);
        }
        say('a');
        return m;
      });
      known.set(page, p); p.catch(() => known.delete(page));
    }
    return known.get(page);
  }
  const nameOf = (e) => text(e.matches('.m-q') ? e.closest('td') : e).replace(/[\s?:]+$/, '') || 'This page';

  async function marks() {
    root.classList.toggle('m-no-q', off());
    const page = here(), cells = $$('#content td.col_label:not([data-m-q])').filter((c) => !c.closest('#m-help-center, #m-health, #m-updates') && text(c));
    if (!cells.length || off()) return;
    let m;
    try { m = await about(page); } catch (e) { return; }
    if (here() !== page) return;
    for (const c of cells) {
      if (!c.isConnected || c.dataset.mQ) continue;
      c.dataset.mQ = '1';
      const a = $1(HLINK, c), v = c.nextElementSibling;
      if (a) { a.classList.add('m-q-link'); continue; }
      if (!v || !$1(CONTROL, v) || !m.has(key(text(c)))) continue;
      let to = c;
      while (to.children.length === 1 && to.lastChild === to.firstElementChild && /^(B|SPAN|FONT|DIV)$/.test(to.firstElementChild.tagName)) to = to.firstElementChild;
      to.append(h('button.m-q', { type: 'button', 'aria-expanded': 'false', 'aria-label': 'Help: ' + nameOf(c) }));
    }
  }

  function place() {
    if (!note) return;
    const r = noteFor.getBoundingClientRect();
    if (!noteFor.isConnected || !r.width || r.bottom < 40 || r.top > innerHeight) { shut(); return; }
    const w = note.offsetWidth, below = innerHeight - r.bottom - 16, above = r.top - 16, high = below < Math.min(note.scrollHeight, 300) && above > below;
    note.style.maxHeight = Math.max(120, Math.min(420, high ? above : below)) + 'px';
    note.style.left = Math.max(8, Math.min((noteFor.matches('.m-q') ? r.left - 22 : r.left), innerWidth - w - 8)) + 'px';
    note.style.top = (high ? r.top - note.offsetHeight - 8 : r.bottom + 8) + 'px';
  }
  function shut(back) {
    if (!note) return;
    const at = noteFor;
    note.remove(); note = noteFor = null;
    at.setAttribute('aria-expanded', 'false');
    if (back && at.isConnected) at.focus({ preventScroll: true });
  }
  async function field(at) {
    const again = noteFor === at;
    shut(again);
    if (again) return;
    const page = here(), name = nameOf(at), url = at.matches('a') ? at.href : '';
    const inner = h('div.m-q-body', null, h('p.m-h-dim', null, 'Loading…'));
    const mine = note = h('section.m-q-note', { role: 'dialog', 'aria-label': 'Help: ' + name, tabindex: '-1' },
      h('header', null, h('strong', null, name), h('button.m-h-close', { type: 'button', 'aria-label': 'Close', onclick: () => shut(true) })), inner,
      h('footer', null, h('button.m-q-all', { type: 'button', onclick: () => { shut(true); if (!panel) open(); } }, 'Help for the whole page')));
    noteFor = at; at.setAttribute('aria-expanded', 'true');
    mine.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); shut(true); } e.stopPropagation(); });
    document.body.append(mine); place(); mine.focus({ preventScroll: true });
    let t = null, failed = false;
    try { t = (await about(page)).get(key(name)); } catch (e) { failed = true; }
    if (note !== mine) return;
    /* What is said of every module is less than Webmin's own note on this very field */
    if (t && url && t[1] === 'a') t = null;
    const parts = t ? [rich('p', t[0])] : [];
    let own = null;
    if (url) { own = h('div.m-h-body'); if (t) parts.push(h('h3', null, 'Webmin’s own note')); parts.push(own); }
    if (!parts.length) parts.push(h('p.m-h-dim', null, failed ? 'The help could not be loaded. Close this and try again.' : 'There is no help about this field.'));
    inner.replaceChildren(...parts); place();
    if (own) { await fill(own, url); if (note === mine) place(); }
  }
  document.addEventListener('pointerdown', (e) => { if (note && !note.contains(e.target) && !noteFor.contains(e.target)) shut(); }, true);
  document.addEventListener('scroll', (e) => { if (note && !(e.target.nodeType === 1 && note.contains(e.target))) place(); }, { capture: true, passive: true });
  window.addEventListener('resize', place);
  document.addEventListener('keydown', (e) => { if (note && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); } }, true);

  /* ---------- The panel ---------- */
  let panel, body, title, shown = '', turn = 0, from = null;

  const here = () => location.pathname.slice(prefix().length) + location.search;
  const button = () => $1('.m-btn.m-i-help');

  async function draw() {
    const page = here(), mine = ++turn;
    shown = page;
    title.textContent = text($1('#content [data-main_title]')) || 'This page';
    let g = {};
    try { g = await ask({ page }); } catch (e) { g = { failed: true }; }
    if (mine !== turn || !panel) return;
    const parts = [], own = fields(), about = g.about;
    if (g.failed) parts.push(h('p.m-h-dim', null, 'The help could not be loaded. Check your connection, then open this panel again.'));
    /* Never pass a text about the whole module off as help for one of its pages */
    const inner = g.mod && !/^\/[\w-]+\/(?:index\.cgi)?(?:\?|$)/.test(page);
    if (g.page) parts.push(...pageGuide(g.page));
    else if (inner && !g.failed) parts.push(h('p.m-h-none', null, 'There is no guide to this page itself yet. What follows is Webmin’s own help, and help about ' + (g.title || 'this module') + ' in general.'));
    const top = parts.length;
    if (about) {
      const lines = [...guide(about), ...depth(about, true)];
      if ((g.page || inner) && lines.length) parts.push(h('details.m-h-about', null, h('summary', null, 'About ' + (g.title || 'this module')), h('div.m-h-body', null, ...lines)));
      else parts.push(...lines);
    }
    if (own.length) parts.splice(top || guide(about).length, 0, h('h3', null, g.page && g.page.terms.length ? 'Webmin’s own notes on the fields' : 'Fields on this page'), h('div.m-h-topics', null, ...own.map(([u, n]) => topic(u, n))));
    if (!parts.length) parts.push(h('p.m-h-dim', null, 'There is no help about this page yet. The Help Center may have something about its subject.'));
    const links = [];
    if (g.mod) links.push(link(centerUrl({ mod: g.mod }), g.topics ? 'All help about ' + g.title + ' (' + g.topics + ')' : 'More about ' + g.title, '.m-h-link'));
    if ($1('#content td.col_label')) {
      const box = h('input', { type: 'checkbox', onchange: () => { try { localStorage.setItem('m-field-help', box.checked ? '1' : '0'); } catch (e) { /* only for this visit then */ } root.classList.toggle('m-no-q', !box.checked); marks(); } });
      box.checked = !off();
      links.unshift(h('label.m-h-switch', null, box, 'Show a “?” beside the fields'));
    }
    links.push(link(centerUrl(), 'Open the Help Center', '.m-h-link'), ...official(g.docs, '.m-h-link'));
    body.replaceChildren(...parts, h('div.m-h-links', null, ...links));
    body.scrollTop = 0;
  }

  function open() {
    if (panel) return;
    from = document.activeElement;
    title = h('h2', { id: 'm-help-title', tabindex: '-1' });
    body = h('div.m-h-scroll', { tabindex: '0', role: 'region', 'aria-labelledby': 'm-help-title' }, h('p.m-h-dim', null, 'Loading…'));
    /* Not an <aside>: the theme takes every one of those for its menu */
    panel = h('section.m-help', { role: 'complementary', 'aria-labelledby': 'm-help-title' },
      h('header', null, h('div', null, h('small', null, 'Help'), title), h('button.m-h-close', { type: 'button', 'aria-label': 'Close help', title: 'Close help', onclick: close })), body);
    /* Keys pressed here are not meant for the theme's hotkeys, and clicks are not "clicked elsewhere" */
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } e.stopPropagation(); });
    document.body.append(panel);
    const b = button(); if (b) b.setAttribute('aria-expanded', 'true');
    title.focus({ preventScroll: true });
    draw();
  }
  function close() {
    if (!panel) return;
    const inside = panel.contains(document.activeElement);
    panel.remove(); panel = null; turn++;
    const b = button(); if (b) b.setAttribute('aria-expanded', 'false');
    if (inside) { const to = from && from.isConnected && from !== document.body ? from : b; if (to) to.focus({ preventScroll: true }); }
  }

  /* ---------- The Help Center ---------- */
  let last = '';
  const KIND = { task: 'Step by step', mod: 'Module', job: 'How to', page: 'Page', topic: 'Field or option' };

  function card(m) {
    return h('a.m-h-card', { href: centerUrl({ mod: m.mod }), 'data-m-mod': m.mod, onclick: jump }, h('span.m-chip', { 'data-mod': m.mod, 'aria-hidden': 'true' }),
      h('span', null, h('strong', null, m.title), h('small', null, plain(m.what))));
  }
  const plain = (t) => (t || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '');
  function jump(e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); e.stopPropagation(); go(e.currentTarget.getAttribute('href'));
  }
  const task = (t) => h('a.m-h-card.m-h-task.m-g-' + t.icon, { href: centerUrl({ task: t.id }), onclick: jump }, h('span.m-h-ic', { 'aria-hidden': 'true' }), h('span', null, h('strong', null, t.title), h('small', null, plain(t.what))));

  function hit(x) {
    const q = x.kind === 'task' ? { task: x.id } : x.kind === 'topic' ? { mod: x.mod, topic: x.id } : x.kind === 'page' ? { mod: x.mod, page: x.id } : x.kind === 'job' ? { mod: x.mod, job: x.id } : { mod: x.mod };
    return h('a.m-h-hit', { href: centerUrl(q), onclick: jump },
      h('span', null, h('strong', null, x.title), h('em', null, KIND[x.kind] + (x.of && x.of !== x.title ? ' in ' + x.of : ''))), h('small', null, x.text));
  }

  const back = () => h('p.m-h-back', null, link(centerUrl(last ? { q: last } : null), last ? 'Back to the results for “' + last + '”' : 'All help'));

  async function center(el) {
    const q = new URLSearchParams(location.search), out = h('div.m-h-out', null, h('p.m-h-dim', null, 'Loading…'));
    el.replaceChildren(out);
    const wrong = () => out.replaceChildren(h('p.m-h-dim', null, 'The help could not be loaded. Reload the page to try again.'));
    try {
      if (q.get('mod')) return await oneModule(out, q);
      const all = await ask({});
      if (q.get('task')) {
        const t = all.tasks.find((x) => x.id === q.get('task'));
        out.replaceChildren(back(), ...(t ? [h('article.m-h-article', null, h('h2', null, t.title), ...guide(t, true))] : [h('p.m-h-dim', null, 'This guide does not exist here, or it is about a module that you cannot open.')]));
        return;
      }
      home(el, out, all, q.get('q') || '');
    } catch (e) { wrong(); }
  }

  function home(el, out, all, q) {
    const results = h('div', { 'aria-live': 'polite' }), start = h('div');
    const input = h('input', { type: 'search', id: 'm-h-q', autocomplete: 'off', spellcheck: 'false', placeholder: 'Search all help, for example: certificate', 'aria-label': 'Search all help', oninput: () => { clearTimeout(wait); wait = setTimeout(find, 250); } });
    let wait = 0, n = 0;
    input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); clearTimeout(wait); find(); } });
    const groups = new Map();
    for (const m of all.mods) groups.set(m.group, [...(groups.get(m.group) || []), m]);
    start.append(h('h2', null, 'Step by step'), h('div.m-h-grid', null, ...all.tasks.map(task)));
    for (const [g, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) start.append(h('h2', null, g), h('div.m-h-grid', null, ...list.map(card)));
    async function find() {
      const words = input.value.trim(), mine = ++n;
      last = words;
      start.hidden = !!words;
      if (!words) { results.replaceChildren(); return; }
      if (words.length < 2) { results.replaceChildren(h('p.m-h-dim', null, 'Type at least two letters.')); return; }
      let r;
      try { r = await ask({ q: words }); } catch (e) { r = null; }
      if (mine !== n) return;
      if (!r) { results.replaceChildren(h('p.m-h-dim', null, 'The search did not answer. Try again.')); return; }
      results.replaceChildren(h('p.m-h-count', null, !r.found ? 'Nothing found for “' + words + '”. Try fewer or other words.' : r.found === 1 ? '1 result' : r.found + ' results' + (r.found > r.hits.length ? ', the best ' + r.hits.length + ' are shown' : '')), ...r.hits.map(hit));
    }
    out.replaceChildren(h('div.m-h-find', null, input), results, start);
    if (q) { input.value = q; find(); } else last = '';
    if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  }

  async function oneModule(out, q) {
    const m = await ask({ mod: q.get('mod') });
    if (m.error) { out.replaceChildren(back(), h('p.m-h-dim', null, 'This module is not installed, or you cannot open it.')); return; }
    const parts = [back(), h('article.m-h-article', { 'data-m-mod': m.mod },
      h('header', null, h('span.m-chip', { 'data-mod': m.mod, 'aria-hidden': 'true' }), h('h2', null, m.title), link(prefix() + '/' + m.mod + '/', 'Open this module', '.m-h-open')), ...guide(m.about), ...official(m.docs, '.m-h-official')), ...depth(m.about)];
    let target = null;
    const job = q.get('job');
    const want = q.get('page'), topicWanted = q.get('topic');
    const pages = m.pages.filter((p) => p.title || p.file === want);
    if (pages.length) parts.push(h('h2', null, 'Its pages'), h('div.m-h-topics', null, ...pages.map((p) => {
      const d = h('details.m-h-topic', null, h('summary', null, p.title || m.title), h('div.m-h-body', null, ...pageGuide(p)));
      if (p.file === want) { d.open = true; target = d; }
      return d;
    })));
    if (m.topics.length) {
      const list = h('div.m-h-topics', null, ...m.topics.map((t) => { const d = topic(topicUrl(m.mod, t.id), t.title, t.id === topicWanted); if (t.id === topicWanted) target = d; return d; }));
      parts.push(h('h2', null, 'Fields and options (' + m.topics.length + ')'));
      if (m.topics.length > 12) {
        const none = h('p.m-h-dim', { hidden: '' }, 'No field has this in its name. The search on the first page also looks inside the texts.');
        const f = h('input.m-h-filter', { type: 'search', placeholder: 'Filter by name', 'aria-label': 'Filter by name', oninput: () => {
          const w = f.value.toLowerCase().trim(); let any = false;
          for (const d of list.children) { d.hidden = !!w && !text(d.firstChild).toLowerCase().includes(w); any = any || !d.hidden; }
          none.hidden = any;
        } });
        f.addEventListener('keydown', (e) => e.stopPropagation());
        parts.push(f, none);
      }
      parts.push(list);
    }
    out.replaceChildren(...parts);
    if (job && /^\d+$/.test(job)) target = $1('#m-job-' + job, out);
    if (target) setTimeout(() => { target.scrollIntoView({ block: job ? 'start' : 'center' }); if (job) target.classList.add('is-wanted'); }, 60);
  }

  window.MeridianHelp = {
    init: (make) => { h = make; },
    toggle: () => (panel ? close() : open()),
    marks, field,
    moved: () => { if (note && !noteFor.isConnected) shut(); if (panel && here() !== shown) draw(); },
    center,
  };
})();
