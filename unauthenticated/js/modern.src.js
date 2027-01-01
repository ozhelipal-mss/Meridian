/*
   File:        modern.src.js
   Created:     2026-12-30 07:29, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: The app shell: top bar, command palette and dashboard hero
*/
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
  const press = (name) => {
    /* A menu that was folded away in a wide window comes back for good, not only over the page */
    const fold = name === 'menu' && root.getAttribute('data-navigation-collapsed') === '1' && matchMedia('(min-width: 865px)').matches && $1('#sidebar [data-collapse-trigger]');
    const c = fold || controls[name]();
    if (c) c.click();
  };

  /* With Virtualmin the dashboard is an entry of the menu, and not a part of the switch above it */
  function home() {
    const d = $1('#open_dashboard') || $1('#sidebar a.navigation_module_trigger[href*="/sysinfo.cgi"]');
    if (d) d.click();
    else if (window.get_pjax_content) window.get_pjax_content((root.dataset.webprefix || '') + '/sysinfo.cgi');
  }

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
      h('a.m-brand', { href: '#', onclick: (e) => { e.preventDefault(); home(); } },
        mark(), h('span.m-brand-text', null, h('strong', null, root.dataset.hostname || location.hostname), h('small', null, product))),
      crumbs,
      h('button.m-jump', { type: 'button', 'aria-haspopup': 'dialog', onclick: openPalette },
        h('span', null, placeholder()), h('kbd', null, isMac ? '⌘K' : 'Ctrl K')),
      h('div.m-actions', null,
        h('button.m-btn.m-i-help', { type: 'button', 'aria-label': 'Help for this page', title: 'Help for this page (?)', 'aria-expanded': 'false', onclick: (e) => { e.stopPropagation(); help((x) => x.toggle()); } }),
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
    if ($1('#m-help-center, #m-updates, #m-health')) parts = [text($1('#content [data-main_title]'))];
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
    out.push({ name: 'Help for this page', group: '', run: () => help((x) => x.toggle()), icon: 'help' },
      { name: 'Help Center', group: '', run: () => window.get_pjax_content((root.dataset.webprefix || '') + '/help_center.cgi'), icon: 'help' });
    if ($1('#sidebar a[href*="/virtual-server/"], #sidebar select[name=dom]')) out.push({ name: 'Domain Health: all domains', group: '', run: () => window.get_pjax_content((root.dataset.webprefix || '') + '/domain_health.cgi') });
    if (mayUpdate || $1('#sidebar a[href*="/webmin/"]')) out.push({ name: 'Meridian Updates', group: '', run: () => window.get_pjax_content((root.dataset.webprefix || '') + '/meridian_updates.cgi') });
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
    attention(hero);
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

  /* What is wrong on this server, or soon will be. It is asked for after the page is
     there, so the dashboard does not wait for it. What somebody hides stays away for a
     week, unless it gets worse; that is remembered in this browser only */
  const HIDDEN = 'meridian-attention-hidden';
  const hiddenItems = () => {
    try {
      const all = JSON.parse(localStorage.getItem(HIDDEN)) || {}, now = Date.now();
      return Object.fromEntries(Object.entries(all).filter(([, t]) => t > now));
    } catch (e) { return {}; }
  };
  const keepHidden = (all) => { try { localStorage.setItem(HIDDEN, JSON.stringify(all)); } catch (e) { /* hidden until the page is opened again */ } };
  const listed = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');

  function attention(hero) {
    const base = root.dataset.webprefix || '';
    const card = h('section.m-att', { 'aria-label': 'Needs attention', 'data-state': 'wait' }, h('p.m-att-line', { role: 'status' }, 'Checking what needs attention…'));
    let all = false, off = hiddenItems();
    const key = (x) => x.id + '|' + x.level;
    const ask = async () => {
      let r;
      try {
        const a = await fetch(base + '/attention.cgi', { headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
        if (!a.ok || !/json/.test(a.headers.get('content-type') || '')) throw new Error('No answer');
        r = await a.json();
      } catch (e) {
        card.dataset.state = 'unknown';
        card.replaceChildren(h('p.m-att-line', { role: 'status' }, 'What needs attention could not be checked. '), h('button.m-att-text', { type: 'button', onclick: () => { card.dataset.state = 'wait'; card.firstChild.textContent = 'Checking what needs attention…'; card.lastChild.remove(); ask(); } }, 'Try again'));
        return;
      }
      /* Nothing here that this person may look at */
      if (!r.checked.length && !r.failed.length) { card.remove(); return; }
      draw(r);
    };
    const draw = (r, to) => {
      const show = r.items.filter((x) => !off[key(x)]), away = r.items.length - show.length;
      const bad = show.some((x) => x.level === 'bad');
      card.dataset.state = show.length ? (bad ? 'bad' : 'warn') : r.failed.length ? 'unknown' : 'ok';
      const foot = [];
      if (r.failed.length) foot.push(h('span', null, 'Could not check: ' + listed(r.failed) + '.'));
      if (away) foot.push(h('button.m-att-text', { type: 'button', onclick: () => { for (const x of r.items) delete off[key(x)]; keepHidden(off); draw(r, 'h2'); } }, away === 1 ? 'Show 1 that is hidden' : 'Show ' + away + ' that are hidden'));
      if (!show.length) {
        card.replaceChildren(h('p.m-att-line', { role: 'status', tabindex: '-1' }, h('strong', null, away ? 'Nothing else needs attention.' : 'Nothing needs attention.'), r.checked.length ? ' Checked: ' + listed(r.checked) + '.' : ''), ...(foot.length ? [h('div.m-att-foot', null, ...foot)] : []));
      } else {
        const cut = !all && show.length > 5 ? show.slice(0, 4) : show;
        const rows = cut.map((x) => {
          const q = x.help && new URLSearchParams(x.help[1] ? { mod: x.help[0], page: x.help[1] } : { mod: x.help[0] });
          return h('li', { 'data-level': x.level, 'data-check': x.check },
            h('div.m-att-what', null, h('strong', null, h('span.m-att-sr', null, x.level === 'bad' ? 'Urgent: ' : 'Soon: '), x.title), h('p', null, x.text)),
            h('div.m-att-do', null,
              x.url ? h('a.m-att-go', { href: base + x.url }, x.button) : null,
              q ? h('a.m-att-text', { href: base + '/help_center.cgi?' + q, 'aria-label': 'Guide: ' + x.title }, 'Guide') : null,
              h('button.m-att-text', { type: 'button', title: 'Hide this for a week', 'aria-label': 'Hide for a week: ' + x.title, onclick: () => { off[key(x)] = Date.now() + 6048e5; keepHidden(off); draw(r, 'h2, p[tabindex]'); } }, 'Hide')));
        });
        if (cut.length < show.length) foot.unshift(h('button.m-att-text', { type: 'button', onclick: () => { all = true; draw(r, 'li:nth-child(5) a, li:nth-child(5) button'); } }, 'Show ' + (show.length - cut.length) + ' more'));
        card.replaceChildren(h('header', null, h('h2', { tabindex: '-1' }, 'Needs attention'), h('span.m-att-n', { 'aria-hidden': 'true' }, String(show.length))), h('ul', null, ...rows), ...(foot.length ? [h('div.m-att-foot', null, ...foot)] : []));
      }
      const f = to && $1(to, card);
      if (f) f.focus({ preventScroll: true });
    };
    hero.after(card);
    ask();
    newVersion(card);
  }

  /* A newer Meridian gets a line of its own, because it is not a problem. The server is
     asked first, and it asks GitHub at most once a day */
  let mayUpdate = false;
  async function newVersion(card) {
    const url = (root.dataset.webprefix || '') + '/meridian_updates.cgi', KEY = 'update';
    const ask = async (body) => {
      const r = await fetch(url + (body ? '' : '?format=json'), { method: body ? 'POST' : 'GET', body: body && new URLSearchParams(body), headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
      return r.ok && /json/.test(r.headers.get('content-type') || '') ? (await r.json()).status : null;   // none for people who may not update
    };
    try {
      let s = await ask();
      mayUpdate = !!s;
      if (s && s.due) s = await ask({ action: 'check' });
      if (!s || !s.new || s.quiet || !s.daily || hiddenItems()[KEY + '|' + s.new.version]) return;
      const line = h('p.m-att-new', { role: 'status' }, h('strong', null, 'Meridian ' + s.new.version + ' is available.'), h('span', null, 'You have ' + s.version + '.'),
        h('a.m-att-text', { href: url + '?xnavigation=1', onclick: (e) => {
          /* The theme would open a page of its own in a new tab */
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.button || !window.get_pjax_content) return;
          e.preventDefault(); e.stopPropagation(); window.get_pjax_content(url);
        } }, 'See what changes'),
        h('button.m-att-text', { type: 'button', title: 'Hide this for a week', onclick: () => { const o = hiddenItems(); o[KEY + '|' + s.new.version] = Date.now() + 6048e5; keepHidden(o); line.remove(); } }, 'Hide'));
      const hero = $1('.m-hero');
      if (card.isConnected) card.after(line); else if (hero) hero.after(line);
    } catch (e) { /* the page for updates says what is wrong */ }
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
      $$('[data-icon-tile]', g).forEach((t, i) => {
        t.style.setProperty('--n', Math.min(i, 14));
        const pic = $1('img', t), m = pic && (/images\/shared\/([^/]+)\.svg/.exec(pic.getAttribute('src')) || /([^/]+\/images\/[^/]+)\.svg/.exec(pic.getAttribute('src')));
        if (m) t.dataset.mI = m[1];
      });
    });
  }
  document.addEventListener('pointermove', (e) => {
    const t = e.target.closest && e.target.closest('a[data-icon-tile], .piechart');
    if (!t || e.pointerType === 'touch') return;
    const r = t.getBoundingClientRect();
    t.style.setProperty('--px', Math.round(e.clientX - r.left) + 'px');
    t.style.setProperty('--py', Math.round(e.clientY - r.top) + 'px');
  }, { passive: true });

  /* ---------- Pages: a colour and an icon from the module ---------- */
  function pageHead() {
    const mod = document.body.dataset.module || ($1('#m-help-center') ? 'help' : '');
    if (root.dataset.mMod !== mod) root.dataset.mMod = mod;
    const head = $1('#content #headln2c');
    if (head && !$1('.m-chip', head)) head.prepend(h('span.m-chip', { 'data-mod': mod, 'aria-hidden': 'true' }));
  }

  /* ---------- Tables: cells are dressed by what they hold ----------
   * Text is never changed, only marked, so sorting, filtering, copying and row selection work as before. */
  const HUES = ['teal', 'blue', 'violet', 'rose', 'amber', 'green', 'pink', 'indigo', 'orange'];
  const hueOf = (t) => { let n = 7; for (const c of t) n = (n * 31 + c.codePointAt(0)) >>> 0; return HUES[n % 9]; };
  const STATE = {
    ok: /^(yes|enabled|running|active|online|up|installed|valid|ok|success(ful)?|started|listening|healthy|connected|detected)$/i,
    bad: /^(failed|failure|error|down|offline|expired|dead|critical|disconnected)$/i,
    warn: /^(warning|pending|degraded|paused)$/i,
    off: /^(no|disabled|inactive|stopped|not (running|active|installed|detected|mounted)|unavailable|closed)$/i,
  };
  const KIND = [
    ['skip', /^$/],
    ['pct', /^\d{1,3}(\.\d+)?\s?%$/],
    ['ip', /^((\d{1,3}\.){3}\d{1,3}(\/\d+)?(:\d+)?|[\da-f]{0,4}(:[\da-f]{0,4}){2,7}(\/\d+)?|localhost)$/i],
    ['num', /^-?\d[\d.,]*$/],
    ['path', /^\/[^\s]*$/],
    ['date', /^(\d{1,2}[/.-]\w{2,3}[/.-]\d{2,4}|\d{4}[/.-]\d\d[/.-]\d\d)\b/],
    ['size', /^\d[\d.,]*\s?([kmgtp]i?b|bytes)$/i],
    ['mute', /^(any|all|none|automatic|default|-|—|n\/a)$/i],
  ];
  const kindOf = (t) => {
    for (const k in STATE) if (STATE[k].test(t)) return 'state';
    for (const [k, r] of KIND) if (r.test(t)) return k;
    return 'text';
  };
  /* The innermost element that alone holds the cell's text; a bare text node gets a span of its own */
  function holder(td) {
    let e = td;
    for (;;) {
      const kids = Array.from(e.childNodes).filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.data.trim()));
      if (kids.length !== 1) return null;
      if (kids[0].nodeType === 3) {
        if (e !== td && !e.matches('label')) return e;
        const span = h('span'); kids[0].replaceWith(span); span.append(kids[0]);
        return span;
      }
      e = kids[0];
      if (e.matches('input, select, textarea, button, img, svg, table, .btn')) return null;
    }
  }

  /* The column that names each row: the first one of short, varied text */
  function nameColumn(rows, heads) {
    const width = Math.max(...rows.map((r) => r.cells.length));
    let second = -1;
    for (let c = 0; c < width; c++) {
      /* what can be done to a row is not its name */
      if (/^(actions?|status|state|type|permissions|move)\b/.test(heads[c] || '') || rows.some((r) => r.cells[c] && $1('.btn, button, input:not([type=checkbox], [type=radio])', r.cells[c]))) continue;
      const all = rows.map((r) => text(r.cells[c])).filter(Boolean);
      const words = all.filter((t) => kindOf(t) === 'text' && t.length < 48 && t.split(' ').length < 5);
      if (words.length < all.length * .6 || !words.length) continue;
      const kinds = new Set(words).size;
      if (kinds >= Math.max(2, words.length * .3)) return c;
      if (kinds > 1 && second < 0) second = c;
    }
    return second;
  }

  const TABLES = '#content table.dataTable, #content table.ui_columns, #content table.table-striped.table-hover:not(.table-subtable, .panel-table)';
  function tables() {
    if (/^(filemin|updown)$/.test(document.body.dataset.module || '')) return;
    for (const table of $$(TABLES)) {
      const body = table.tBodies[0];
      if (!body || $1('table', body)) continue;
      const rows = Array.from(body.rows).filter((r) => !r.dataset.m && r.cells.length > 1).slice(0, 4000);
      if (!rows.length) continue;
      table.classList.add('m-table');
      const titles = table.tHead && table.tHead.rows[0] ? Array.from(table.tHead.rows[0].cells).map(text) : [];
      const heads = titles.map((t) => t.toLowerCase());
      if (table.dataset.mName === undefined) table.dataset.mName = nameColumn(rows.slice(0, 200), heads);
      const name = +table.dataset.mName;
      rows.forEach((row, i) => {
        row.dataset.m = '1';
        if (i < 24) row.style.setProperty('--n', i);
        Array.from(row.cells).forEach((td, c) => {
          const t = text(td);
          if (titles[c]) td.dataset.mHead = titles[c];
          if (!t || t.length > 200) return;
          const kind = kindOf(t);
          if (c === name && kind !== 'num') {
            /* a command goes by its program's name, a site without its www */
            const key = t[0] === '/' ? t.split(' ')[0].replace(/^.*\//, '') || t : t.replace(/^www\./, '');
            const letter = (/[\p{L}\p{N}]/u.exec(key) || ['#'])[0].toUpperCase(), hue = hueOf(key);
            td.classList.add('m-name');
            td.dataset.mLetter = letter;
            td.style.setProperty('--c1', 'var(--c-' + hue + '-1)');
            td.style.setProperty('--c2', 'var(--c-' + hue + '-2)');
            return;
          }
          if (kind === 'text' || kind === 'skip') return;
          if (kind === 'num') { td.classList.add('m-num-cell'); if (t === '0') td.classList.add('m-zero'); if (!/^ports?$/.test(heads[c] || '')) return; }
          const e = holder(td);
          if (!e) return;
          if (kind === 'state') { for (const k in STATE) if (STATE[k].test(t)) e.classList.add('m-pill', 'm-' + k); }
          else if (kind === 'num') e.classList.add('m-chipcell', ...(t === '443' || t === '993' || t === '995' || t === '465' ? ['m-tls'] : []));
          else if (kind === 'ip') e.classList.add('m-chipcell');
          else if (kind === 'pct') { e.classList.add('m-meter'); const v = Math.min(100, parseFloat(t)); e.style.setProperty('--v', v); e.dataset.level = v >= 90 ? 'high' : v >= 75 ? 'warn' : 'ok'; }
          else if (kind === 'path') {
            e.classList.add('m-path');
            const node = e.firstChild, cut = node.nodeType === 3 ? node.data.trimEnd().replace(/\/$/, '').lastIndexOf('/') + 1 : 0;
            if (cut > 1) { const tail = node.splitText(cut), dim = h('span.m-dim'); node.replaceWith(dim); dim.append(node); tail.parentNode.normalize(); }
          } else e.classList.add('m-' + kind);
        });
      });
    }
  }

  /* ---------- Fit: no table wider than the page ----------
   * 1 tightens and lets paths break, 2 lets any text break, 3 turns each row into a card. */
  let fitting = 0;
  function fit() {
    fitting = 0;
    for (const table of $$('#content table.m-table')) {
      if (!table.offsetParent) continue;
      let box = table.parentElement;
      while (box && !box.clientWidth) box = box.parentElement;
      const key = Math.round(box.clientWidth) + ':' + table.rows.length;
      if (table.dataset.mFit === key) continue;
      for (const p of $$('.m-path', table)) p.classList.toggle('m-long', p.textContent.length > 26);
      table.classList.remove('m-fit-1', 'm-fit-2', 'm-fit-3');
      for (let n = 1; n < 4 && table.offsetWidth > box.clientWidth + 1; n++) table.classList.add('m-fit-' + n);
      table.dataset.mFit = Math.round(box.clientWidth) + ':' + table.rows.length;
    }
  }
  const fitSoon = () => { if (!fitting) fitting = requestAnimationFrame(fit); };
  addEventListener('resize', fitSoon);

  /* ---------- Dates, times and schedules ----------
   * Webmin's own fields stay in the form and hold the values; these are friendlier hands on them. */
  const lang = (root.lang || 'en').replace('_', '-').toLowerCase();
  const english = lang.startsWith('en');
  const intl = (o) => { try { return new Intl.DateTimeFormat(lang, o); } catch (e) { return new Intl.DateTimeFormat('en', o); } };
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const changed = (e) => e.dispatchEvent(new Event('change', { bubbles: true }));

  /* The theme submits the form on Enter wherever it is pressed: not on these buttons */
  const ownEnter = (e) => { if (e.key === 'Enter' && e.target.closest('button')) e.stopPropagation(); };

  /* A grid of on/off buttons: click or drag with the mouse, arrow keys to move */
  function chips(cls, items, cols, isOn, set) {
    let paint = null;
    const grid = h('div.m-chips.' + cls, { role: 'group', style: '--cols:' + cols });
    const buttons = items.map(([value, label, title]) => {
      const b = h('button', { type: 'button', 'data-v': value, title: title || null, 'aria-label': title || null, tabindex: '-1',
        onpointerdown: (e) => { if (e.pointerType !== 'mouse' || e.button) return; paint = !isOn(value); set(value, paint); addEventListener('pointerup', () => { paint = null; }, { once: true }); },
        onpointerenter: (e) => { if (paint !== null && e.buttons === 1) set(value, paint); },
        onclick: (e) => { if (e.detail === 0 || e.pointerType !== 'mouse') set(value, !isOn(value)); },
      }, label);
      return b;
    });
    grid.append(...buttons);
    if (buttons[0]) buttons[0].tabIndex = 0;
    grid.addEventListener('keydown', (e) => {
      const i = buttons.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
      if (i < 0 || !step || !buttons[i + step]) return;
      e.preventDefault();
      buttons[i].tabIndex = -1; buttons[i + step].tabIndex = 0; buttons[i + step].focus();
    });
    grid.sync = () => { for (const b of buttons) { const on = String(isOn(b.dataset.v)); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); } };
    return grid;
  }

  const FIELDS = { mins: [0, 59], hours: [0, 23], days: [1, 31], months: [1, 12], weekdays: [0, 6] };
  /* A set of numbers as cron writes it; null means all */
  function cron(list, [lo, hi]) {
    if (!list || !list.length) return '*';
    if (list.length > 2) {
      const step = list[1] - list[0];
      if (step > 1 && list[0] === lo && list.every((v, i) => v === lo + i * step) && list[list.length - 1] + step > hi) return '*/' + step;
    }
    const out = [];
    for (let i = 0; i < list.length; i++) {
      let j = i;
      while (list[j + 1] === list[j] + 1) j++;
      out.push(j > i + 1 ? list[i] + '-' + list[j] : list.slice(i, j + 1).join(','));
      i = j;
    }
    return out.join(',');
  }
  const and = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  function inWords(s, names) {
    const step = (l, f) => { const m = /^\*\/(\d+)$/.exec(cron(l, FIELDS[f])); return m && +m[1]; };
    let time;
    const ms = step(s.mins, 'mins'), hs = step(s.hours, 'hours');
    if (!s.mins) time = s.hours ? 'every minute from ' + and(s.hours.map((x) => two(x) + ':00 to ' + two(x) + ':59').slice(0, 3)) + (s.hours.length > 3 ? ' and more' : '') : 'every minute';
    else if (s.hours && !hs && s.mins.length * s.hours.length <= 6) time = 'at ' + and(s.hours.flatMap((x) => s.mins.map((m) => two(x) + ':' + two(m))));
    else {
      time = ms ? 'every ' + ms + ' minutes' : s.mins.length === 1 && !s.mins[0] ? 'on the hour' : 'at ' + and(s.mins.slice(0, 8).map((m) => ':' + two(m))) + (s.mins.length > 8 ? ' and more' : '');
      time += hs ? ', every ' + hs + ' hours' : s.hours ? ', in the hours ' + cron(s.hours, FIELDS.hours).replace(/,/g, ', ').replace(/-/g, ' to ') : ms ? '' : ', every hour';
    }
    const week = s.weekdays && s.weekdays.join();
    const wd = week && (week === '1,2,3,4,5' ? 'Monday to Friday' : week === '0,6' ? 'at weekends' : 'every ' + and(s.weekdays.map((d) => names.weekdays[d])));
    const dm = s.days && 'the ' + (s.days.length > 8 ? cron(s.days, FIELDS.days).replace(/^\*\/(\d+)$/, '1st and every $1 days after').replace(/,/g, ', ') : and(s.days.map(nth)));
    let day = dm && wd ? 'on ' + dm + ', and also ' + wd : dm ? 'on ' + dm + (s.months ? '' : ' of every month') : wd || 'every day';
    if (s.months) day += ' in ' + and(s.months.map((m) => names.months[m]));
    return 'Runs ' + time + ', ' + day;
  }

  function schedules() {
    for (const first of $$('#content select[name="mins"]:not([data-m])')) {
      const form = first.form, all = {};
      if (!form || first.dataset.m) continue;
      for (const f in FIELDS) all[f] = $$('select[name="' + f + '"]', form);
      Object.values(all).flat().forEach((s) => { s.dataset.m = '1'; });
      const multiple = all.mins[0].multiple;
      if (Object.values(all).some((l) => !l.length)) continue;
      let box = first.closest('table');
      while (box && !all.weekdays.every((s) => box.contains(s))) box = box.parentElement.closest('table');
      const radio = (f, v) => $1('input[name="all_' + f + '"][value="' + v + '"]', form);
      if (!box || !form.contains(box) || Object.keys(FIELDS).some((f) => f !== 'mins' && !(radio(f, 0) && radio(f, 1)))) continue;

      const options = {}, names = {};
      for (const f in all) { options[f] = all[f].flatMap((s) => Array.from(s.options)); names[f] = Object.fromEntries(options[f].map((o) => [+o.value, o.text.trim()])); }
      const isAll = (f) => !!(radio(f, 1) && radio(f, 1).checked);
      const get = (f) => isAll(f) ? null : options[f].filter((o) => o.selected).map((o) => +o.value).sort((a, b) => a - b);
      const special = $$('input[name="special_def"]', form), preset = $1('select[name="special"]', form);
      const simple = () => special.some((r) => r.checked && r.value === '1');
      const on = (f, v) => !isAll(f) && options[f].some((o) => +o.value === +v && o.selected);
      function put(f, values) {
        if (!values.length && radio(f, 1)) { radio(f, 1).click(); options[f].forEach((o) => { o.selected = false; }); }
        else {
          if (isAll(f)) options[f].forEach((o) => { o.selected = false; });
          if (radio(f, 0)) radio(f, 0).click();
          for (const o of options[f]) o.selected = values.includes(+o.value);
        }
        if (simple()) { const r = special.find((x) => x.value === '0'); if (r) r.click(); }
        changed(all[f][0]);
        sync();
      }
      const setter = (f) => (v, yes) => {
        const now = get(f) || [];
        if (f === 'mins' && !multiple) return put(f, [+v]);
        put(f, yes ? now.filter((x) => x !== +v).concat(+v) : now.filter((x) => x !== +v));
      };

      let heads = Array.from((box.tHead || box).querySelectorAll('th')).map(text);
      if (heads.length !== 5) { const top = box.rows[0]; heads = top && top.cells.length === 5 && !$1('select', top) ? Array.from(top.cells).map(text) : ['Minutes', 'Hours', 'Days', 'Months', 'Weekdays']; }
      const words = h('p.m-sched-words', { 'aria-live': 'polite' }), code = h('code', { title: 'cron' });
      const grids = [], alls = [];
      const COLS = { mins: 10, hours: 6, days: 7, months: 3, weekdays: 7 };
      const EVERY = { mins: [5, 10, 15, 30], hours: [2, 3, 6, 12] };
      const cards = Object.keys(FIELDS).map((f, i) => {
        const long = f === 'months' || f === 'weekdays';
        const items = options[f].map((o) => [o.value, long ? o.text.trim().slice(0, 3) : f === 'days' ? o.text.trim() : two(+o.value), long ? o.text.trim() : null]);
        const grid = chips('m-c-' + f, items, COLS[f], (v) => on(f, v), setter(f));
        grid.setAttribute('aria-label', heads[i] || f);
        grids.push(grid);
        const label = radio(f, 1) ? text(radio(f, 1).closest('.awradio') || radio(f, 1).parentElement) : '';
        const every = h('div.m-every');
        if (radio(f, 1)) { const b = h('button', { type: 'button', onclick: () => put(f, []) }, label && label.length < 20 ? label : '*'); b.test = () => isAll(f); every.append(b); alls.push(b); }
        if (multiple || f !== 'mins') for (const n of EVERY[f] || []) {
          const list = range(...FIELDS[f]).filter((v) => v % n === 0);
          const b = h('button', { type: 'button', title: english ? 'Every ' + n + (f === 'mins' ? ' minutes' : ' hours') : '*/' + n, onclick: () => put(f, list) }, english ? 'Every ' + n : '*/' + n);
          b.test = () => cron(get(f), FIELDS[f]) === '*/' + n || (n * 2 > FIELDS[f][1] && String(get(f)) === String(list));
          every.append(b); alls.push(b);
        }
        return h('section.m-sched-card.m-s-' + f, {}, h('header', {}, h('b', {}, heads[i] || f), every), grid);
      });
      const quick = h('div.m-quick');
      if (preset && special.length) {
        for (const o of preset.options) {
          const b = h('button', { type: 'button', onclick: () => { preset.value = o.value; const r = special.find((x) => x.value === '1'); if (r) r.click(); changed(preset); sync(); } }, o.text.trim());
          b.test = () => simple() && preset.value === o.value;
          quick.append(b); alls.push(b);
        }
      }
      const panel = h('div.m-sched', { onkeydown: ownEnter }, h('div.m-sched-top', {}, h('div.m-sched-say', {}, words, code), quick.childNodes.length ? quick : null), h('div.m-sched-grid', {}, ...cards));
      function sync() {
        const state = {};
        for (const f in FIELDS) state[f] = get(f);
        const exp = Object.keys(FIELDS).map((f) => cron(state[f], FIELDS[f])).join(' ');
        const isSimple = simple();
        code.hidden = isSimple; if (code.textContent !== exp) code.textContent = exp;
        const say = isSimple ? preset.selectedOptions[0].text.trim() : english ? inWords(state, names) : '';
        if (words.textContent !== say) words.textContent = say;
        panel.classList.toggle('m-simple', isSimple);
        grids.forEach((g) => g.sync());
        alls.forEach((b) => b.setAttribute('aria-pressed', String(b.test())));
      }
      box.before(panel);
      box.classList.add('m-under');
      const note = box.nextElementSibling;
      if (note && !$1('input, select', note) && /ctrl|⌘/i.test(text(note))) note.classList.add('m-under');
      if (preset) { const row = preset.closest('tr'); if (row && !row.contains(panel) && $$('input:not([type=hidden]), select', row).length === special.length + 1) row.classList.add('m-under'); }
      form.addEventListener('change', () => setTimeout(sync, 0));
      form.addEventListener('reset', () => setTimeout(sync, 0));
      sync();
    }
  }

  /* A panel under a field, in the browser's top layer so that nothing can cut it off */
  function drop(anchor, body) {
    const pop = h('div.m-drop', { popover: 'auto', onkeydown: ownEnter }, body);
    const close = () => { try { pop.hidePopover(); } catch (e) { /* already closed */ } };
    pop.addEventListener('toggle', (e) => { if (e.newState === 'closed') { removeEventListener('scroll', close, true); anchor.setAttribute('aria-expanded', 'false'); setTimeout(() => pop.remove(), 0); } });
    anchor.closest('.m-when').append(pop);
    pop.showPopover();
    anchor.setAttribute('aria-expanded', 'true');
    const a = anchor.closest('.m-when').getBoundingClientRect(), p = pop.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(a.left, innerWidth - p.width - 8)) + 'px';
    pop.style.top = (a.bottom + 6 + p.height > innerHeight && a.top > p.height + 14 ? a.top - p.height - 6 : Math.min(a.bottom + 6, innerHeight - p.height - 8)) + 'px';
    setTimeout(() => addEventListener('scroll', close, true), 60);
    return close;
  }

  /* A month at a time. get and set speak [year, month 1-12, day] */
  function calendar(get, set, clear, years) {
    const now = new Date(), v = get() || [now.getFullYear(), now.getMonth() + 1, now.getDate()];
    let [year, month] = v;
    const el = h('div.m-cal');
    let first = 1;
    try { const l = new Intl.Locale(lang), w = l.getWeekInfo ? l.getWeekInfo() : l.weekInfo; if (w) first = w.firstDay % 7; } catch (e) { /* Monday */ }
    const can = (y) => !years || years.includes(y);
    const go = (n) => { const d = new Date(year, month - 1 + n, 1); if (!can(d.getFullYear())) return; year = d.getFullYear(); month = d.getMonth() + 1; draw(n); };
    function draw(dir, focus) {
      const chosen = get(), days = new Date(year, month, 0).getDate(), lead = (new Date(year, month - 1, 1).getDay() - first + 7) % 7;
      const wd = intl({ weekday: 'short' }), full = intl({ dateStyle: 'full' });
      const nav = (n, label, sign) => h('button.m-nav', { type: 'button', 'aria-label': label, title: label, onclick: () => go(n) }, sign);
      const grid = h('div.m-days', { 'data-dir': dir || null }, ...range(0, 6).map((i) => h('span', {}, wd.format(new Date(2023, 0, 1 + first + i)))));
      for (let d = 1; d <= days; d++) {
        const isNow = year === now.getFullYear() && month === now.getMonth() + 1 && d === now.getDate(), is = chosen && chosen[0] === year && chosen[1] === month && chosen[2] === d;
        grid.append(h('button' + (isNow ? '.m-now' : ''), { type: 'button', 'data-d': d, 'aria-pressed': String(!!is), 'aria-label': full.format(new Date(year, month - 1, d)), style: d === 1 ? 'grid-column:' + (lead + 1) : null, onclick: () => { set([year, month, d]); draw(0, d); } }, String(d)));
      }
      grid.addEventListener('keydown', (e) => {
        const d = +(document.activeElement.dataset.d || 0), step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
        if (!d || !step) return;
        e.preventDefault();
        const t = new Date(year, month - 1, d + step);
        if (!can(t.getFullYear())) return;
        const turn = t.getMonth() + 1 !== month; year = t.getFullYear(); month = t.getMonth() + 1;
        if (turn) draw(step, t.getDate()); else $1('[data-d="' + t.getDate() + '"]', grid).focus();
      });
      const foot = h('footer');
      if (!years) foot.append(h('button', { type: 'button', onclick: () => { year = now.getFullYear(); month = now.getMonth() + 1; set([year, month, now.getDate()]); draw(0); } }, new Intl.RelativeTimeFormat(intl({}).resolvedOptions().locale, { numeric: 'auto' }).format(0, 'day')));
      if (clear) foot.append(h('button', { type: 'button', 'aria-label': english ? 'Clear the date' : '×', onclick: () => { clear(); draw(0); } }, english ? 'Clear' : '×'));
      el.replaceChildren(h('header', {}, nav(-12, english ? 'Previous year' : '−12', '«'), nav(-1, english ? 'Previous month' : '−1', '‹'), h('b', { 'aria-live': 'polite' }, intl({ month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1))), nav(1, english ? 'Next month' : '+1', '›'), nav(12, english ? 'Next year' : '+12', '»')), grid, ...(foot.childNodes.length ? [foot] : []));
      if (focus) { const b = $1('[data-d="' + focus + '"]', el); if (b) b.focus(); }
    }
    el.redraw = () => { const g = get(); if (g) [year, month] = g; draw(0); };
    draw(0);
    return el;
  }

  /* Choose the radio button that a field belongs to, as in "between these dates" */
  function chooseRadio(field) {
    const cell = field.closest('td');
    const before = cell ? $$('input[type=radio]', cell).filter((r) => r.compareDocumentPosition(field) & 4).pop() : null;
    if (before && !before.checked && !before.disabled) before.click();
  }

  function dates() {
    for (const b of $$('#content .date_chooser_button:not([data-m])')) {
      b.dataset.m = '1';
      const el = (n) => { const e = b.form ? b.form.elements.namedItem(n) : null; return e && e.tagName ? e : null; };
      const d = el(b.dataset.day), m = el(b.dataset.month), y = el(b.dataset.year);
      if (!d || !m || !y || m.tagName !== 'SELECT' || !m.options.length) continue;
      const base = Number(m.options[0].value) === 1 ? 0 : 1;
      if ((d.value.trim() === '') !== (y.value.trim() === '') || (y.value.trim() && !/^\d{4}$/.test(y.value.trim()))) continue;
      const get = () => d.value && y.value ? [+y.value, +m.value + base, +d.value] : null;
      const field = h('input.m-field', { type: 'date', 'aria-label': b.title || (english ? 'Date' : b.dataset.day) });
      const show = () => { const g = get(), v = g ? String(g[0]).padStart(4, '0') + '-' + two(g[1]) + '-' + two(g[2]) : ''; if (field.value !== v) field.value = v; const off = d.disabled || y.disabled; field.disabled = off; open.disabled = off; };
      const set = ([Y, M, D]) => { d.value = D; m.value = M - base; y.value = Y; chooseRadio(d); [d, m, y].forEach(changed); show(); };
      const clear = () => { d.value = ''; y.value = ''; changed(d); changed(y); show(); };
      const open = h('button.m-open.m-o-date', { type: 'button', 'aria-label': english ? 'Open the calendar' : '…', 'aria-expanded': 'false', onclick: () => { let shut; const cal = calendar(get, (v) => { set(v); setTimeout(() => { shut(); open.focus(); }, 120); }, clear); shut = drop(open, cal); const f = $1('[aria-pressed=true]', cal) || $1('.m-now', cal) || $1('[data-d]', cal); if (f) f.focus(); } });
      field.addEventListener('change', (e) => { e.stopPropagation(); const p = field.value.split('-').map(Number); if (field.value && p[0] > 999) set(p); else if (!field.value) clear(); });
      const when = h('span.m-when', { onkeydown: ownEnter }, field, open);
      const old = d.closest('.ui_date_input') || d;
      old.before(when);
      const hide = d.closest('.ui_date_input') ? [d.closest('.ui_date_input'), b] : [d, m, y, b];
      const walk = document.createTreeWalker(d.closest('td') || d.parentElement, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const n = walk.currentNode; if (/^[\s/]+$/.test(n.data) && d.compareDocumentPosition(n) & 4 && n.compareDocumentPosition(b) & 4) n.data = ' '; }
      hide.forEach((e) => e.classList.add('m-under'));
      if (b.form) { b.form.addEventListener('change', () => setTimeout(show, 0)); b.form.addEventListener('reset', () => setTimeout(show, 0)); }
      show();
    }
    /* An hour box and a minute box side by side */
    for (const hr of $$('#content td.col_value input.ui_textbox:not([data-m]), #content td input[name*="hour"]:not([data-m])')) {
      if (!/hour|^h\d$/i.test(hr.name) || hr.type !== 'text' || hr.size > 3) continue;
      hr.dataset.m = '1';
      const mi = hr.nextElementSibling, sep = hr.nextSibling;
      if (!mi || mi.type !== 'text' || !/min|^m\d$/i.test(mi.name) || !sep || sep.nodeType !== 3 || sep.data.trim() !== ':' || !/^\d{0,2}$/.test(hr.value) || !/^\d{0,2}$/.test(mi.value)) continue;
      mi.dataset.m = '1';
      const field = h('input.m-field', { type: 'time', 'aria-label': english ? 'Time' : hr.name });
      const show = () => { const v = hr.value !== '' && mi.value !== '' ? two(+hr.value) + ':' + two(+mi.value) : ''; if (field.value !== v) field.value = v; field.disabled = open.disabled = hr.disabled; };
      const set = (H, M) => { hr.value = two(H); mi.value = two(M); chooseRadio(hr); changed(hr); changed(mi); show(); };
      const open = h('button.m-open.m-o-time', { type: 'button', 'aria-label': english ? 'Choose a time' : '…', 'aria-expanded': 'false', onclick: () => {
        const a = chips('m-c-hours', range(0, 23).map((x) => [x, two(x)]), 6, (x) => hr.value !== '' && +hr.value === +x, (x) => { set(+x, +mi.value || 0); a.sync(); c.sync(); });
        const c = chips('m-c-mins', range(0, 11).map((x) => [x * 5, ':' + two(x * 5)]), 6, (x) => mi.value !== '' && +mi.value === +x, (x) => { set(+hr.value || 0, +x); a.sync(); c.sync(); });
        a.sync(); c.sync();
        drop(open, h('div.m-time', {}, a, c));
      } });
      field.addEventListener('change', (e) => { e.stopPropagation(); if (field.value) set(...field.value.split(':').map(Number)); });
      hr.before(h('span.m-when', { onkeydown: ownEnter }, field, open));
      sep.data = ' ';
      hr.classList.add('m-under'); mi.classList.add('m-under');
      if (hr.form) hr.form.addEventListener('change', () => setTimeout(show, 0));
      show();
    }
  }

  /* System Time: a calendar beside a clock */
  function clocks() {
    for (const hr of $$('#content select[name="hour"]:not([data-m])')) {
      hr.dataset.m = '1';
      const f = hr.form, el = (n) => f && f.elements.namedItem(n);
      const [d, m, y, mi, se] = ['date', 'month', 'year', 'minute', 'second'].map(el);
      if (![d, m, y, mi, se].every((e) => e && e.tagName === 'SELECT')) continue;
      const body = hr.closest('tbody'), rows = [d, m, y, hr, mi, se].map((e) => e.closest('tr[data-row-type]'));
      if (!body || rows.some((r) => !r || r.parentElement !== body)) continue;
      const label = (e) => text(e.closest('td').previousElementSibling);
      const months = Array.from(m.options).map((o) => +o.value), base = months[0] === 0 ? 1 : 0;
      const pick = (e, v) => { const o = Array.from(e.options).find((x) => +x.value === v); if (o) { e.value = o.value; changed(e); } };
      const cal = calendar(() => [+y.value, +m.value + base, +d.value], ([Y, M, D]) => { pick(y, Y); pick(m, M - base); pick(d, D); }, null, Array.from(y.options).map((o) => +o.value));
      const hand = (c, len) => s('line', { class: c, x1: 100, y1: 100, x2: 100, y2: 100 - len });
      const hands = [hand('m-hh', 46), hand('m-mh', 66), hand('m-sh', 74)];
      const face = s('svg', { viewBox: '0 0 200 200', class: 'm-clock', 'aria-hidden': 'true' }, s('circle', { cx: 100, cy: 100, r: 94 }), ...range(0, 59).map((i) => s('line', { class: i % 5 ? 'm-tick' : 'm-tick m-big', x1: 100, y1: 12, x2: 100, y2: i % 5 ? 16 : 22, transform: 'rotate(' + i * 6 + ' 100 100)' })), ...hands, s('circle', { class: 'm-hub', cx: 100, cy: 100, r: 5 }));
      const dials = [hr, mi, se].map((e) => {
        const n = Array.from(e.options).length, out = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, 'aria-label': label(e), onchange: (ev) => { ev.stopPropagation(); const v = parseInt(ev.target.value, 10); if (v >= 0 && v < n) pick(e, v); sync(); }, onkeydown: (ev) => { const by = { ArrowUp: 1, ArrowDown: -1 }[ev.key]; if (by) { ev.preventDefault(); move(by); } } });
        const move = (by) => pick(e, (+e.value + by + n) % n);
        const b = (by, sign) => h('button', { type: 'button', tabindex: '-1', 'aria-label': label(e) + ' ' + sign, onclick: () => move(by) }, sign);
        const box = h('div.m-dial', {}, b(1, '+'), out, b(-1, '−'), h('small', {}, label(e)));
        box.out = out; box.from = e;
        return box;
      });
      function sync() {
        const [H, M, Sec] = [hr, mi, se].map((e) => +e.value);
        [H * 30 + M / 2, M * 6 + Sec / 10, Sec * 6].forEach((a, i) => { hands[i].style.transform = 'rotate(' + a + 'deg)'; });
        dials.forEach((x) => { x.out.value = two(+x.from.value); });
      }
      const cell = h('td', { colspan: 2 }, h('div.m-set', { onkeydown: ownEnter }, cal, h('div.m-set-time', {}, face, h('div.m-dials', {}, ...dials))));
      body.prepend(h('tr.m-set-row', { 'data-row-type': 'ui-table' }, cell));
      body.classList.add('m-set-body');
      rows.forEach((r) => r.classList.add('m-under'));
      f.addEventListener('change', () => setTimeout(() => { sync(); }, 0));
      sync();
    }
  }

  /* ---------- Scrolling ----------
   * The page sheet scrolls, not the window, so the browser's keys, the wheel
   * outside the sheet and the Back button need to be passed on to it. */
  const sheet = () => (root.dataset.mShell !== undefined ? $1('#content') : null);
  const covered = () => $1('.modal.in, dialog[open], .m-drop, body > .modal-backdrop');
  document.addEventListener('keydown', (e) => {
    const el = sheet(), at = document.activeElement;
    if (!el || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || covered() || (at && at !== document.body && at !== el)) return;
    const page = el.clientHeight * .88, by = { PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page, ArrowDown: 60, ArrowUp: -60, End: 1e7, Home: -1e7 }[e.key];
    if (!by || el.scrollHeight <= el.clientHeight) return;
    e.preventDefault();
    el.scrollBy({ top: by, behavior: motion() && !e.repeat ? 'smooth' : 'auto' });
  });
  document.addEventListener('wheel', (e) => {
    const el = sheet(), t = e.target;
    if (!el || e.ctrlKey || e.defaultPrevented || covered() || !(t === document.body || t === root || t.closest('.m-bar'))) return;
    el.scrollTop += e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? el.clientHeight : 1);
  }, { passive: true });
  const places = new Map();
  let busy = false, back = 0;
  document.addEventListener('scroll', (e) => { if (e.target.id === 'content' && !busy) places.set(location.href, e.target.scrollTop); }, { capture: true, passive: true });
  function placed() {
    const to = back, el = sheet(), here = location.href;
    back = 0; setTimeout(() => { busy = false; }, 60);
    if (!to || !el) return;
    /* Tables and charts may still be growing */
    const from = Date.now(), stop = () => { done = true; };
    let done = false;
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((n) => addEventListener(n, stop, { once: true, passive: true }));
    (function go() { if (done || here !== location.href) return; el.scrollTop = to; if (Math.abs(el.scrollTop - to) > 2 && Date.now() - from < 3000) setTimeout(go, 120); })();
  }

  /* ---------- Webmin / Virtualmin switch ----------
   * The theme ignores a click on it while a page is loading. Keep the click, and
   * pass it on as soon as the theme is ready. */
  let waiting = 0;
  const locked = () => { try { return plugins.navigation.state.blocked(); } catch (e) { return false; } };
  function unwait() {
    clearInterval(waiting);
    $$('#sidebar .switch-toggle .m-wait').forEach((l) => l.classList.remove('m-wait'));
  }
  document.addEventListener('click', (e) => {
    const box = e.target.closest && e.target.closest('#sidebar .switch-toggle input.dynamic');
    if (!box || !e.isTrusted) return;
    unwait();
    if (!locked()) return;
    const id = box.id, till = Date.now() + 120000;
    const l = $1('#sidebar label[for="' + CSS.escape(id) + '"]');
    if (l) l.classList.add('m-wait');
    waiting = setInterval(() => {
      if (locked()) { if (Date.now() > till) unwait(); return; }
      unwait();
      const now = document.getElementById(id);
      if (now && !now.checked) now.click();
    }, 120);
  }, true);

  /* ---------- AWStats report ----------
   * Its own script and styles, fetched when a report is first opened. */
  const own = document.currentScript ? document.currentScript.src : '';
  let statsAsked = false;
  function stats() {
    const el = $1('#m-stats:not([data-m])');
    if (!el) return;
    if (window.MeridianStats) { el.dataset.m = '1'; window.MeridianStats(el, h, s); return; }
    if (statsAsked || !own) return;
    statsAsked = true;
    fetchPart('awstats', refresh, () => { statsAsked = false; });
  }
  function fetchPart(name, then, failed, plain) {
    const js = own.replace('/modern.', '/' + name + '.');
    document.head.append(
      ...(plain ? [] : [h('link', { rel: 'stylesheet', href: js.replace('/js/', '/css/').replace('.js', '.css'), 'data-modern': '' })]),
      h('script', { src: js, onload: then, onerror: failed }));
  }

  /* ---------- Help ----------
   * A panel about the page that is open, and the Help Center. Also fetched when first used. */
  let helpAsked = false, helpNext = [];
  function help(then) {
    if (window.MeridianHelp) return then(window.MeridianHelp);
    helpNext.push(then);
    if (helpAsked || !own) return;
    helpAsked = true;
    fetchPart('help', () => { window.MeridianHelp.init(h); helpNext.splice(0).forEach((f) => f(window.MeridianHelp)); }, () => { helpAsked = false; helpNext = []; });
  }
  function helpCenter() {
    const el = $1('#m-help-center:not([data-m])');
    if (el) { el.dataset.m = '1'; help((x) => x.center(el)); }
  }
  /* A "?" beside the fields. It waits until the page is shown and the browser is idle */
  let markSoon = 0;
  function marks() {
    if (markSoon || !$1('#content td.col_label:not([data-m-q])')) return;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    markSoon = setTimeout(() => idle(() => {
      markSoon = 0;
      for (const c of $$('#content td.col_label:not([data-m-q])')) {
        const v = c.nextElementSibling;
        if (!$1('a[href*="/help.cgi/"]', c) && !(v && $1('input:not([type=hidden]), select, textarea, [contenteditable]', v))) c.dataset.mQ = '1';
      }
      if ($1('#content td.col_label:not([data-m-q])')) help((x) => x.marks());
    }, { timeout: 1500 }), 150);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('.m-q, #content a[href*="/help.cgi/"]');
    if (!a || !own || e.button || a.closest('#m-help-center')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    help((x) => x.field(a));
  }, true);
  /* A button back to the top. It shows once a page has been scrolled by more than a screen */
  function toTop() {
    let area = null, wait = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const b = h('button.m-top', { type: 'button', title: 'Back to the top', 'aria-label': 'Back to the top', hidden: '', onclick: () => {
      const a = area && area.isConnected ? area : document.scrollingElement;
      /* From far down it would glide for seconds */
      if (a.scrollTop > a.clientHeight * 4) a.scrollTop = a.clientHeight;
      a.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
      const c = $1('#content'); if (c) { if (!c.hasAttribute('tabindex')) c.tabIndex = -1; c.focus({ preventScroll: true }); }
    } });
    document.body.append(b);
    const see = () => { wait = 0; const a = area && area.isConnected ? area : document.scrollingElement; b.hidden = a.scrollTop < a.clientHeight; const c = $1('#content'); if (c && !b.hidden) c.classList.add('m-long'); };
    /* The page itself scrolls, or the panel that it is in, but not a box within it */
    document.addEventListener('scroll', (e) => {
      const t = e.target === document ? document.scrollingElement : e.target, c = $1('#content');
      if (!c || !t.contains(c)) return;
      area = t; if (!wait) wait = requestAnimationFrame(see);
    }, { capture: true, passive: true });
    if (window.jQuery) window.jQuery(document).on('pjax:end', () => { const c = $1('#content'); if (c) c.classList.remove('m-long'); if (!wait) wait = requestAnimationFrame(see); });
  }
  /* Warnings before risky actions. Fetched once, when the first page is shown */
  let riskAsked = false;
  function risks() {
    if (window.MeridianRisk) return window.MeridianRisk.look();
    if (riskAsked || !own) return;
    riskAsked = true;
    setTimeout(() => fetchPart('risk', () => { window.MeridianRisk.init(h); window.MeridianRisk.look(); }, () => { riskAsked = false; }), $1('#content form') ? 0 : 1200);
  }
  /* The health check of the domains */
  function healthPage() {
    const el = $1('#m-health:not([data-m])');
    if (!el || !own) return;
    el.dataset.m = '1';
    if (el.firstChild && el.firstChild.nodeType === 3) return;
    const start = () => { window.MeridianHealth.init(h); window.MeridianHealth.page(el); };
    if (window.MeridianHealth) start(); else fetchPart('health', start, () => { el.textContent = 'The page could not be loaded. Reload it to try again.'; });
  }
  /* The page for updates of the theme, fetched in the same way */
  function updatePage() {
    const el = $1('#m-updates:not([data-m])');
    if (!el || !own) return;
    el.dataset.m = '1';
    const start = () => { window.MeridianUpdate.init(h); window.MeridianUpdate.page(el); };
    if (window.MeridianUpdate) start(); else fetchPart('update', start, () => { el.textContent = 'The page could not be loaded. Reload it to try again.'; }, true);
  }
  /* The theme searches with "/", which is the same key on many keyboards, so "?" stops here */
  for (const type of ['keydown', 'keypress', 'keyup']) window.addEventListener(type, (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || !bar || covered()) return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], .xterm, #terminal, .CodeMirror')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (type === 'keydown' && !e.repeat) help((x) => x.toggle());
  }, true);
  /* The theme sends links to reports to a new tab, as the classic report cannot be shown in the page */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href*="virtualmin-awstats/view.cgi?config="], .virtualmin-awstats a[href*="view.cgi?config="]');
    if (a && !/classic=1/.test(a.href)) { a.classList.remove('--to-new-tab'); if (a.target === '_blank') a.removeAttribute('target'); }
  }, true);

  /* ---------- Facts and forms ---------- */
  const FACT = [
    ['cpu', /processor|cpu|core|architecture/i], ['memory-stick', /memory|swap/i], ['circuit-board', /board|bios|firmware|model/i],
    ['barcode', /serial|uuid|\bid\b|identifier/i], ['shield-check', /secur|trusted|certificate|ssl|tls|issuer|permission/i],
    ['terminal', /operating|kernel|command|shell/i], ['hard-drive', /disk|storage|filesystem|mount|partition|device|drive/i],
    ['clock', /time|date|started|expir|modified|last|since/i], ['user', /user|owner|person|author|maintainer|group/i],
    ['folder', /file|path|directory|home/i], ['globe', /address|domain|url|network|gateway|dns|interface|port\b/i],
    ['package', /package|version|release/i], ['activity', /status|state|load|usage|size|percent|speed|nice/i],
    ['server', /host|server|system|chassis|machine|vendor/i],
  ];
  function forms() {
    for (const body of $$('#content tbody[data-tbody-type="ui-table"]:not([data-m])')) {
      body.dataset.m = '1';
      const rows = Array.from(body.children).filter((r) => r.matches('tr[data-row-type="ui-table"]'));
      const cells = rows.flatMap((r) => Array.from(r.children));
      const paired = cells.length > 3 && cells.length % 2 === 0 && cells.every((c, i) => c.matches(i % 2 ? '.col_value' : '.col_label'));
      if (paired && rows.length === body.children.length && !$1('input:not([type=hidden]), select, textarea, button, .btn, table, form', body)) {
        /* Nothing to fill in: show each label and value as a card. The cells are moved, not copied. */
        const cards = [];
        for (let i = 0; i < cells.length; i += 2) {
          const label = text(cells[i]), value = text(cells[i + 1]);
          const icon = (FACT.find(([, r]) => r.test(label)) || ['info'])[0];
          const card = h('tr.m-fact.m-g-' + icon, { 'data-row-type': 'ui-table' }, cells[i], cells[i + 1]);
          card.style.setProperty('--n', Math.min(i / 2, 24));
          if (value.length > 60) card.classList.add('m-wide');
          for (const k in STATE) if (STATE[k].test(value)) { const e = holder(cells[i + 1]); if (e) e.classList.add('m-pill', 'm-' + k); }
          cards.push(card);
        }
        body.classList.add('m-facts');
        body.replaceChildren(...cards);
        continue;
      }
      for (const v of $$('td.col_value', body)) {
        const kids = Array.from(v.children), loose = Array.from(v.childNodes).some((n) => n.nodeType === 3 && n.data.replace(/\u00a0/g, ' ').trim());
        const radios = kids.filter((k) => k.matches('.awradio'));
        if (!loose && radios.length > 1 && radios.length < 6 && radios.length === kids.length && radios.every((r) => text(r) && text(r).length < 34)) v.classList.add('m-seg');
        const boxes = $$('.awcheckbox', v);
        if (boxes.length === 1 && text(boxes[0])) boxes[0].classList.add('m-switch');
      }
    }
  }

  /* ---------- Favorites: a clear name, with the place below it ----------
     The stored names are long, such as "domain - File Manager [/a/long/path]". The
     theme reads them back from the list when it saves, so the text itself stays as
     it is and only what is shown differs */
  function favoriteName(full) {
    let t = full.replace(/^[^\p{L}\p{N}!/]+/u, '').trim(), path = '', of = '', m;
    if ((m = /^(.*?)\s*\[(\/[^\]]*)\]$/.exec(t))) { t = m[1]; path = m[2]; }
    if ((m = /^([^\s]+\.[^\s]+) - (.+)$/.exec(t))) { of = m[1]; t = m[2]; }
    if (t.includes(' ⇾ ')) { const p = t.split(' ⇾ '); t = p.pop(); if (!of) of = p.join(' · '); }
    t = t.replace(/^Dashboard: (?=.)/, '');
    if (path) {
      const parts = path.split('/').filter(Boolean), at = of ? parts.lastIndexOf(of) : -1;
      path = at >= 0 ? parts.slice(at + 1).join('/') : parts.length > 3 ? '…/' + parts.slice(-2).join('/') : path;
    }
    return [t || full, [of, path].filter(Boolean).join(' · ')];
  }
  function favorites() {
    for (const a of $$('.favorites-menu li:not(.exclude) > a')) {
      const s = $1('.f__c', a), full = s && s.textContent.replace(/\s+/g, ' ').trim();
      if (!full || s.dataset.mFull === full) continue;
      const [name, place] = favoriteName(full), i = $1('i[data-product]', a);
      const mod = /^\/([\w-]+)\//.exec(a.pathname.slice((document.documentElement.dataset.webprefix || '').length));
      s.dataset.mFull = a.title = full; s.dataset.mName = name; s.dataset.mPlace = place;
      if (i && mod) { i.classList.add('m-chip'); i.dataset.mod = a.dataset.mMod = mod[1]; }
    }
  }

  /* ---------- Start, and keep up with in-app navigation ---------- */
  let due = 0;
  const seen = new MutationObserver(refresh);
  function refresh() {
    if (due) return;
    due = requestAnimationFrame(() => { due = 0; try { pageHead(); tiles(); tables(); fitSoon(); stats(); helpCenter(); updatePage(); healthPage(); schedules(); dates(); clocks(); forms(); marks(); risks(); syncBar(); dashboard(); } catch (e) { console.warn('Meridian:', e); } });
  }
  function start() {
    if (!$1('#sidebar') || !$1('#content')) return;
    buildBar();
    toTop();
    refresh();
    const kept = $1('.favorites-menu-content');
    if (kept) { favorites(); new MutationObserver(favorites).observe(kept, { childList: true, subtree: true }); }
    /* The cross in the list of favorites empties the star of the open page, whichever page was removed */
    document.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('.favorites-menu li small')) setTimeout(() => { try { plugins.favorites.detect(); } catch (x) { /* No favorites here */ } }, 350);
    }, true);
    if (window.jQuery) window.jQuery(document).on('pjax:send', () => { busy = true; }).on('pjax:popstate', () => { busy = true; back = places.get(location.href) || 0; }).on('pjax:end', placed).on('pjax:end', () => { if (window.MeridianHelp) setTimeout(window.MeridianHelp.moved, 60); });
    const o = seen;
    o.observe($1('#content'), { childList: true, subtree: true });
    o.observe($1('#sidebar'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    o.observe(document.body, { childList: true });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
})();
