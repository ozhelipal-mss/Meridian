/*!
 * Meridian for Webmin: app shell.
 *
 * Adds the top bar, the command palette and the dashboard hero on top of the
 * theme's own markup. Nothing here replaces a feature: every button passes the
 * click on to the control the theme already has, so options, hotkeys and access
 * rights keep working. If this file does not run, the stock layout is used.
 *
 * Licensed under MIT, like the rest of the theme.
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const $1 = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const text = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const isMac = /Mac|iP(hone|ad)/.test(navigator.platform);

  /* h('div.cls', {attr: value}, ...children): text is always set as text, never as HTML */
  function h(sel, attrs, ...kids) {
    const [tag, ...cls] = sel.split('.');
    const e = document.createElement(tag);
    if (cls.length) e.className = cls.join(' ');
    for (const k in attrs || {}) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    }
    e.append(...kids.filter((x) => x !== null && x !== undefined));
    return e;
  }
  function s(tag, attrs, ...kids) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    e.append(...kids);
    return e;
  }

  /* Webmin already ships translated names for all of these controls: reuse them */
  const label = (e, fallback) => (e && (e.getAttribute('aria-label') || e.getAttribute('data-title'))) || fallback;

  const controls = {
    menu: () => $1('.mobile-menu-toggler .btn-menu-toggler'),
    dark: () => $1('#sidebar .user-link.palette-toggle'),
    terminal: () => $1('#sidebar .user-link.ported-console'),
    favorites: () => $1('#sidebar .user-link.favorites'),
    bell: () => $1('.right-side-tabs-toggler .btn-menu-toggler'),
    options: () => $1('#sidebar .user-link.theme-options a'),
    user: () => $1('#sidebar .user-link-acl a'),
    logout: () => $1('#sidebar .__logout-link a'),
  };
  const press = (name) => { const c = controls[name](); if (c) c.click(); };

  /* ---------- Top bar ---------- */
  let bar, crumbs, badge;

  function mark() {
    return s('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true', class: 'm-mark' },
      s('circle', { cx: 16, cy: 16, r: 13 }),
      s('ellipse', { cx: 16, cy: 16, rx: 6, ry: 13 }),
      s('path', { d: 'M3.6 12h24.8M3.6 20h24.8' }),
      s('path', { d: 'M16 1v30', class: 'm-prime' }));
  }

  function barButton(name, fallback) {
    if (!controls[name]()) return null;
    const title = label(controls[name](), fallback);
    return h('button.m-btn.m-i-' + name, { type: 'button', 'aria-label': title, title,
      /* A click that went on to the page would count as "clicked elsewhere" and close what it just opened */
      onclick: (e) => { e.stopPropagation(); press(name); } });
  }

  function buildBar() {
    const product = (root.dataset.titleInitial || 'Webmin').replace(/\s*\(.*$/, '');
    crumbs = h('nav.m-crumbs', { 'aria-label': 'Breadcrumb' });
    bar = h('header.m-bar', { id: 'm-bar' },
      barButton('menu', 'Menu'),
      h('a.m-brand', { href: '#', onclick: (e) => { e.preventDefault(); const d = $1('#open_dashboard'); if (d) d.click(); } },
        mark(), h('span.m-brand-text', null, h('strong', null, root.dataset.hostname || location.hostname), h('small', null, product))),
      crumbs,
      h('button.m-jump', { type: 'button', 'aria-haspopup': 'dialog', onclick: openPalette },
        h('span', null, placeholder()), h('kbd', null, isMac ? '⌘K' : 'Ctrl K')),
      h('div.m-actions', null,
        barButton('terminal', 'Terminal'), barButton('favorites', 'Favorites'),
        barButton('dark', 'Light/dark')));
    document.body.prepend(bar);
    /* The menu's own search field gives way to the palette; its hotkey now opens it */
    document.addEventListener('focusin', (e) => {
      if (e.target.matches && e.target.matches('#sidebar .sidebar-search')) { e.target.blur(); openPalette(); }
    });
    root.dataset.mShell = '1';
  }

  const placeholder = () => { const i = $1('#sidebar .sidebar-search'); return (i && i.placeholder) || 'Search'; };

  function syncBar() {
    const active = $1('#sidebar ul.sub > li.sub_active > a') || $1('#sidebar ul.navigation > li.sub_active > a');
    let parts = [];
    if (active) {
      const sub = active.closest('ul.sub');
      const head = sub && $1('#sidebar a[href="#' + CSS.escape(sub.id) + '"]');
      if (head) parts.push(text(head));
      parts.push(text(active));
    } else if (document.body.classList.contains('dashboard')) parts.push(text($1('label[for=open_dashboard]')));
    else parts.push(text($1('#content [data-main_title]')));
    parts = parts.filter(Boolean);
    const next = parts.join('\u0000');
    if (crumbs.dataset.v !== next) {
      crumbs.dataset.v = next;
      crumbs.replaceChildren(...parts.map((p, i) => h('span', i === parts.length - 1 ? { 'aria-current': 'page' } : null, p)));
    }
    /* The theme adds its notifications toggle after the page has loaded */
    if (!badge && controls.bell()) {
      const bell = barButton('bell', 'Notifications');
      bell.append((badge = h('span.m-badge', { hidden: '' })));
      $1('.m-actions', bar).append(bell);
      seen.observe($1('.right-side-tabs-toggler'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
    }
    if (badge) {
      const holder = badge.closest('button'), off = $1('.right-side-tabs-toggler').classList.contains('hidden');
      if (holder.hidden !== off) holder.hidden = off;
      const n = text($1('.right-side-tabs-toggler .badge'));
      if (badge.textContent !== n) badge.textContent = n;
      badge.hidden = !n || n === '0';
    }
  }

  /* ---------- Command palette ---------- */
  let dialog, input, list, items = [], shown = [], at = 0;

  function collect() {
    const out = [];
    for (const a of $$('#sidebar ul.sub > li > a[href], #sidebar ul.navigation > li[data-linked]:not(.hidden) > a[href]')) {
      const name = text(a);
      if (!name || a.getAttribute('href') === '#') continue;
      const sub = a.closest('ul.sub');
      out.push({ name, group: sub ? text($1('#sidebar a[href="#' + CSS.escape(sub.id) + '"]')) : '', run: () => a.click(), href: a.getAttribute('href') });
    }
    const dash = $1('#open_dashboard');
    if (dash) out.unshift({ name: text($1('label[for=open_dashboard]')), group: '', run: () => dash.click(), icon: 'dash' });
    for (const name of ['dark', 'terminal', 'favorites', 'options', 'user', 'logout']) {
      const c = controls[name]();
      const holder = c && c.closest('.user-link');
      if (c) out.push({ name: label(c.matches('.user-link') ? c : holder, name), group: '', run: () => press(name), icon: name });
    }
    return out;
  }

  /* Every typed word must appear; a match at the start of the name, then of a word, ranks first */
  function rank(item, words) {
    const n = item.name.toLowerCase(), all = n + ' ' + item.group.toLowerCase();
    let score = 0;
    for (const w of words) {
      const i = all.indexOf(w);
      if (i < 0) return -1;
      score += n.startsWith(w) ? 4 : (' ' + n).includes(' ' + w) ? 3 : n.includes(w) ? 2 : 1;
    }
    return score;
  }

  function webminSearch(q) {
    const field = $1('#sidebar .sidebar-search'), form = field && field.closest('form');
    if (!form) return;
    field.value = q;
    form.requestSubmit ? form.requestSubmit() : form.submit();
  }

  function draw() {
    const q = input.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean);
    shown = words.length
      ? items.map((i) => [rank(i, words), i]).filter((r) => r[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 9).map((r) => r[1])
      : items.slice(0, 9);
    if (q && $1('#sidebar .sidebar-search')) shown.push({ name: placeholder() + ': ' + q, group: '', icon: 'search', run: () => webminSearch(q) });
    at = Math.min(at, Math.max(shown.length - 1, 0));
    list.replaceChildren(...shown.map((item, i) => {
      const li = h('li', { role: 'option', id: 'm-opt-' + i, 'aria-selected': String(i === at), onclick: () => choose(i),
        onmousemove: () => { if (at !== i) { at = i; mark2(); } } },
      item.href ? h('a', { href: item.href, tabindex: '-1', onclick: (e) => e.preventDefault() }, item.name) : h('span.m-act.m-i-' + item.icon, null, item.name),
      item.group ? h('small', null, item.group) : null);
      return li;
    }));
    mark2();
  }
  function mark2() {
    $$('li', list).forEach((li, i) => { li.setAttribute('aria-selected', String(i === at)); if (i === at) li.scrollIntoView({ block: 'nearest' }); });
    input.setAttribute('aria-activedescendant', shown.length ? 'm-opt-' + at : '');
  }
  function choose(i) {
    const item = shown[i];
    dialog.close();
    if (item) setTimeout(item.run, 0);
  }

  function openPalette() {
    if (!dialog) {
      input = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'm-list', autocomplete: 'off', spellcheck: 'false', placeholder: placeholder(), 'aria-label': placeholder(),
        oninput: () => { at = 0; draw(); } });
      list = h('ul', { id: 'm-list', role: 'listbox' });
      dialog = h('dialog.m-palette', { 'aria-label': placeholder(), onclick: (e) => { if (e.target === dialog) dialog.close(); } }, h('div', null, input, list));
      /* Keep keys typed here away from the theme's global hotkeys */
      dialog.addEventListener('keydown', (e) => {
        e.stopPropagation();
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (step && shown.length) { e.preventDefault(); at = (at + step + shown.length) % shown.length; mark2(); }
        else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); choose(at); }
      });
      for (const t of ['keyup', 'keypress']) dialog.addEventListener(t, (e) => e.stopPropagation());
      document.body.append(dialog);
    }
    if (dialog.open) return;
    items = collect(); at = 0; input.value = '';
    draw(); dialog.showModal(); input.focus();
  }

  window.addEventListener('keydown', (e) => {
    if ((isMac ? e.metaKey : e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && bar) {
      if (e.target.closest && e.target.closest('.xterm, #terminal, .CodeMirror')) return;
      e.preventDefault(); e.stopPropagation(); openPalette();
    }
  }, true);

  /* ---------- Dashboard ---------- */
  const cell = (id) => $1('#system-status [data-id="sysinfo_' + id + '"]');

  /* Sun height on its arc for the server's own clock; midnight and midnight sit at the two ends */
  function serverMinutes() {
    const a = $1('[data-convertible-date-full]', cell('local_time') || document);
    const m = a && /(\d{1,2}):(\d{2}):\d{2}/.exec(a.getAttribute('data-convertible-date-full'));
    return m ? +m[1] * 60 + +m[2] : null;
  }
  const W = 300, BASE = 92;
  const height = (t) => BASE - 46 + Math.cos(t * 2 * Math.PI) * 38;
  const two = (n) => String(n).padStart(2, '0');
  const motion = () => getComputedStyle(root).getPropertyValue('--m-motion').trim() === '1' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* The sun climbs to the current time when the page opens, then keeps the server's time */
  function sky(mins) {
    let d = 'M0 ' + height(0);
    for (let i = 1; i <= 60; i++) d += 'L' + (i / 60) * W + ' ' + height(i / 60).toFixed(1);
    const ticks = [];
    for (let i = 0; i <= 24; i++) ticks.push(s('path', { d: 'M' + (i / 24) * W + ' 100v' + (i % 6 ? 4 : 8), class: i === 12 ? 'm-noon' : '' }));
    const halo = s('circle', { r: 11, class: 'm-halo' }), disc = s('circle', { r: 5.5 });
    const svg = s('svg', { viewBox: '-8 0 316 112', class: 'm-arc', 'aria-hidden': 'true' },
      s('path', { d: 'M0 46h300', class: 'm-horizon' }), s('path', { d: 'M150 2v98', class: 'm-noon' }), s('path', { d, class: 'm-path' }), ...ticks, halo, disc);
    const clock = h('strong');
    const place = (m) => {
      const t = m / 1440, x = t * W, y = height(t);
      for (const c of [halo, disc]) { c.setAttribute('cx', x); c.setAttribute('cy', y); }
      disc.setAttribute('class', y > 46 ? 'm-moon' : 'm-sun');
      halo.setAttribute('class', 'm-halo' + (y > 46 ? '' : ' m-day'));
    };
    const tell = (m) => { clock.textContent = two(Math.floor(m / 60)) + ':' + two(Math.floor(m % 60)); };
    const from = performance.now(), now = () => (mins + (performance.now() - from) / 60000) % 1440;
    tell(mins);
    if (motion()) {
      const step = (at) => {
        const k = Math.min(1, Math.max(0, (at - from) / 1500));
        place(mins * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      place(0); requestAnimationFrame(step);
    } else place(mins);
    const timer = setInterval(() => { if (!svg.isConnected) return clearInterval(timer); place(now()); tell(now()); }, 5000);
    return { svg, clock };
  }

  function buildHero(panel) {
    const mins = serverMinutes();
    const link = (id, cls) => {
      const c = cell(id), a = c && $1('a[href]', c);
      if (!text(c)) return null;
      return a ? h('a' + cls, { href: a.getAttribute('href') }, text(a)) : h('span' + cls, null, text(c));
    };
    const now = mins === null ? null : sky(mins);
    const up = cell('uptime'), upLabel = up && text(up.closest('td').previousElementSibling);
    const pkg = cell('package_message'), pkgA = pkg && $1('a[href]', pkg);
    const hero = h('section.m-hero', null,
      h('div.m-hero-main', null,
        h('h1', null, root.dataset.hostname || location.hostname),
        h('p', null, link('os', ''), link('kernel_arch', '')),
        pkgA ? h('a.m-note', { href: pkgA.getAttribute('href') }, text(pkgA)) : null),
      mins === null ? null : h('div.m-hero-sky', null, now.svg,
        h('div', null, now.clock,
          text(up) ? h('span', null, (upLabel ? upLabel + ': ' : '') + text(up)) : null)));
    panel.before(hero);
  }

  function buildMeters(panel) {
    const detail = { cpu: text(cell('load')) || loadText(), mem: text(cell('mem') || cell('real')), virt: text(cell('virt')), disk: text(cell('disk')) };
    for (const p of $$('.piechart[data-charts]', panel)) {
      const pct = $1('.percent', p), key = (/sysinfo_(\w+)_percent/.exec(p.dataset.charts) || [])[1];
      const set = () => {
        const v = Math.max(0, Math.min(100, parseInt(pct.textContent, 10) || 0));
        p.style.setProperty('--p', v);
        p.dataset.level = v >= 90 ? 'high' : v >= 75 ? 'warn' : 'ok';
      };
      set();
      new MutationObserver(set).observe(pct, { childList: true, characterData: true, subtree: true });
      p.dataset.meter = key || '';
      p.append(h('div.m-num', { 'aria-hidden': 'true' }), h('div.m-scale', { 'aria-hidden': 'true' }));
      if (detail[key]) p.append(h('div.m-detail', null, detail[key]));
    }
  }
  function loadText() {
    const td = $$('#system-status .table td').find((t) => /\(1 min\)|\(1 /.test(t.textContent) && t.previousElementSibling);
    return td ? text(td) : '';
  }

  function dashboard() {
    const panel = $1('#content #system-status');
    if (!panel || !$1('.piechart, [data-id]', panel)) return;
    if (!$1('.m-hero', panel.parentElement)) buildHero(panel);
    if ($1('.piechart', panel) && !$1('.m-scale', panel)) buildMeters(panel);
  }

  /* ---------- Tiles ---------- */
  /* Tiles arrive one after another; the light on a tile follows the pointer */
  function tiles() {
    $$('#content .icons-tiles').forEach((g) => {
      if (g.dataset.m) return;
      g.dataset.m = '1';
      $$('[data-icon-tile]', g).forEach((t, i) => t.style.setProperty('--n', Math.min(i, 28)));
    });
  }
  document.addEventListener('pointermove', (e) => {
    const t = e.target.closest && e.target.closest('a[data-icon-tile], .piechart');
    if (!t || e.pointerType === 'touch') return;
    const r = t.getBoundingClientRect();
    t.style.setProperty('--px', Math.round(e.clientX - r.left) + 'px');
    t.style.setProperty('--py', Math.round(e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ---------- Start, and keep up with in-app navigation ---------- */
  let due = 0;
  const seen = new MutationObserver(refresh);
  function refresh() {
    if (due) return;
    due = requestAnimationFrame(() => { due = 0; try { tiles(); syncBar(); dashboard(); } catch (e) { console.warn('Meridian:', e); } });
  }
  function start() {
    if (!$1('#sidebar') || !$1('#content')) return;
    buildBar();
    refresh();
    const o = seen;
    o.observe($1('#content'), { childList: true, subtree: true });
    o.observe($1('#sidebar'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    o.observe(document.body, { childList: true });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
