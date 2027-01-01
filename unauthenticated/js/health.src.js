/*
   File:        health.src.js
   Created:     2026-12-30 15:27, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: The health check of a domain
*/
/*!
 * Meridian for Webmin: the health check of the domains.
 *
 * Fetched when that page is opened. Everything that comes from DNS or from a
 * website is added as text.
 *
 * Licensed under MIT, like the rest of the theme.
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const base = () => root.dataset.webprefix || '';
  const url = () => base() + '/domain_health.cgi';
  let h, el;

  const WORD = { bad: 'Does not work', warn: 'Better put right', unknown: 'Not known', info: 'Good to know', ok: 'Fine' };
  const ORDER = ['bad', 'warn', 'unknown', 'info', 'ok'];
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const sum = (r) => [r.bad ? plural(r.bad, 'thing does not work', 'things do not work') : '', r.warn ? plural(r.warn, 'thing is better put right', 'things are better put right') : ''].filter(Boolean).join(', ');
  const state = (r) => (r.bad ? 'bad' : r.warn ? 'warn' : 'ok');
  const sr = (t) => h('span.m-h-sr', null, t);
  const say = (t, kind) => h('p.m-h-say', { role: kind ? 'alert' : 'status', 'data-kind': kind || 'wait', tabindex: '-1' }, t);
  function ago(t) {
    const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60));
    if (m < 2) return 'just now';
    if (m < 60) return m + ' minutes ago';
    if (m < 1440) return plural(Math.round(m / 60), 'hour ago', 'hours ago');
    return plural(Math.round(m / 1440), 'day ago', 'days ago');
  }
  /* The theme would open its own pages in a new tab */
  const go = (to) => (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button || !window.get_pjax_content) return;
    e.preventDefault(); e.stopPropagation(); window.get_pjax_content(to);
  };
  const own = (cls, to, t, more) => h('a' + cls, Object.assign({ href: to + (to.includes('?') ? '&' : '?') + 'xnavigation=1', onclick: go(to) }, more), t);

  async function ask(dom) {
    const r = await fetch(url() + (dom ? '' : '?format=json'), { method: dom ? 'POST' : 'GET', body: dom && new URLSearchParams({ dom, check: '1' }), headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('No answer');
    return r.json();
  }

  function copy(value, what) {
    const b = h('button.m-h-text', { type: 'button', 'aria-label': 'Copy the ' + what, onclick: async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(value); ok = true; } catch (e) {
        /* Without https the browser has only the old way */
        const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = value; b.after(t); t.select();
        try { ok = document.execCommand('copy'); } catch (x) { /* said below */ }
        t.remove(); b.focus();
      }
      b.textContent = ok ? 'Copied' : 'Select it and copy';
      setTimeout(() => { b.textContent = 'Copy'; }, 2500);
    } }, 'Copy');
    return b;
  }

  function item(x) {
    const head = h('div.m-h-head', null, h('span.m-h-dot', { 'aria-hidden': 'true' }), h('div', null, h('h3', null, sr(WORD[x.state] + ': '), x.title), x.text ? h('p', null, x.text) : null));
    const more = [];
    if (x.list) more.push(h('ul.m-h-list', null, ...x.list.map((t) => h('li', null, t))));
    if (x.steps && x.steps.length) more.push(h('h4', null, 'What to do'), h('ol', null, ...x.steps.map((t) => h('li', null, t))));
    if (x.record) {
      more.push(h('dl.m-h-rec', { 'aria-label': 'DNS record' }, ...[['Type', x.record.type], ['Name', x.record.name], ['Value', x.record.value]].map(([k, v]) =>
        h('div', null, h('dt', null, k), h('dd', null, h('code', null, v), k === 'Type' ? null : copy(v, k.toLowerCase()))))));
    }
    const help = x.help && x.state !== 'ok' && new URLSearchParams(x.help[1] ? { mod: x.help[0], page: x.help[1] } : { mod: x.help[0] });
    if (x.url || help) more.push(h('div.m-h-do', null, x.url ? h('a.m-h-go', { href: base() + x.url }, x.button) : null, help ? own('.m-h-text', base() + '/help_center.cgi?' + help, 'Guide', { 'aria-label': 'Guide: ' + x.title }) : null));
    return h('li', { 'data-state': x.state }, head, more.length ? h('div.m-h-more', null, ...more) : null);
  }

  async function one(dom, name, focus) {
    const to = el;
    to.setAttribute('aria-busy', 'true');
    to.replaceChildren(h('section.m-h-top', { 'data-state': 'wait' }, h('h2', { tabindex: '-1' }, 'Checking ' + name + '…'), h('p', { role: 'status' }, 'Looking at it from outside, as a visitor and as a mail server would. This takes a few seconds.')),
      ...['Domain name', 'Website', 'Email'].map((t) => h('section.m-h-group', { 'data-wait': '' }, h('h2', null, t), h('i'), h('i'))));
    if (focus) to.querySelector('h2').focus({ preventScroll: true });
    let r;
    try { r = await ask(dom); } catch (e) { r = null; }
    if (!to.isConnected || to !== el) return;
    to.removeAttribute('aria-busy');
    if (!r || r.no) {
      to.replaceChildren(say(r ? r.no : 'The check did not finish. The server may be busy.', 'bad'), h('div.m-h-do', null, h('button.m-h-go', { type: 'button', onclick: () => one(dom, name, true) }, 'Try again')));
      return;
    }
    const s = state(r), all = r.groups.flatMap((g) => g.items), fine = all.filter((x) => x.state === 'ok').length, un = all.filter((x) => x.state === 'unknown').length;
    const top = h('section.m-h-top', { 'data-state': s },
      h('h2', { tabindex: '-1' }, s === 'ok' ? (un ? 'Nothing wrong was found' : 'This domain is in good health') : sum(r).replace(/^./, (c) => c.toUpperCase())),
      h('p', null, plural(fine, 'check is', 'checks are') + ' fine.' + (un ? ' ' + un + ' could not be done.' : '')),
      h('div.m-h-do', null, h('button.m-h-go', { type: 'button', onclick: () => one(dom, name, true) }, 'Check again'), own('.m-h-text', url(), 'All domains')));
    const groups = r.groups.map((g) => h('section.m-h-group', null, h('h2', null, g.title), h('ul', null, ...g.items.slice().sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state)).map(item))));
    to.replaceChildren(top, ...groups, h('p.m-h-foot', null, 'The check changes nothing. It asks public DNS servers for the records of this domain, and nothing else about it leaves your server.'));
    if (focus) top.querySelector('h2').focus({ preventScroll: true });
  }

  async function many() {
    const to = el;
    to.replaceChildren(say('Loading…'));
    let r;
    try { r = await ask(); } catch (e) { r = { no: 'The page could not be loaded. Reload it to try again.' }; }
    if (!to.isConnected || to !== el) return;
    if (r.no) { to.replaceChildren(say(r.no, 'bad')); return; }
    if (!r.domains.length) { to.replaceChildren(say('There are no domains yet.')); return; }
    const rows = new Map();
    const fill = (x) => {
      const tr = rows.get(x.id), s = x.at ? state(x) : 'none';
      tr.dataset.state = s;
      tr.replaceChildren(h('span.m-h-dot', { 'aria-hidden': 'true' }), h('div', null,
        own('', url() + '?dom=' + x.id, x.name), h('p', null, x.at ? (s === 'ok' ? 'Nothing wrong was found' : sum(x).replace(/^./, (c) => c.toUpperCase())) + (x.first ? '. ' + x.first : '') + '.' : x.off ? 'Switched off.' : 'Not checked yet.')),
        h('span.m-h-when', null, x.at ? ago(x.at) : ''));
    };
    const list = h('ul.m-h-all', null, ...r.domains.map((x) => { const li = h('li'); rows.set(x.id, li); fill(x); return li; }));
    const line = h('p', { role: 'status' }, 'Choose a domain, or check them all. Every domain takes a few seconds.');
    let stop = true;
    const all = h('button.m-h-go', { type: 'button', onclick: async () => {
      if (!stop) { stop = true; all.disabled = true; return; }
      stop = false; all.textContent = 'Stop';
      const todo = r.domains.filter((x) => !x.off);
      let n = 0, failed = 0;
      for (const x of todo) {
        if (stop || !to.isConnected || to !== el) break;
        line.textContent = 'Checking ' + x.name + ' (' + (n + 1) + ' of ' + todo.length + ')…';
        rows.get(x.id).dataset.state = 'wait';
        try {
          const c = await ask(x.id);
          if (c.no) throw new Error(c.no);
          const it = c.groups.flatMap((g) => g.items);
          Object.assign(x, { at: c.at, bad: c.bad, warn: c.warn, first: ((it.find((i) => i.state === 'bad') || it.find((i) => i.state === 'warn')) || {}).title });
        } catch (e) { failed++; }
        fill(x); n++;
      }
      const wrong = todo.filter((x) => x.at && (x.bad || x.warn)).length;
      line.textContent = (n < todo.length ? 'Stopped after ' + n + ' of ' + todo.length + '. ' : '') + (wrong ? plural(wrong, 'domain has', 'domains have') + ' something to put right.' : n ? 'Nothing wrong was found.' : '') + (failed ? ' ' + plural(failed, 'check', 'checks') + ' did not finish.' : '');
      stop = true; all.disabled = false; all.textContent = 'Check all';
    } }, 'Check all');
    to.replaceChildren(h('section.m-h-top', { 'data-state': 'list' }, h('h2', null, plural(r.domains.length, 'domain', 'domains')), line, h('div.m-h-do', null, all)), h('section.m-h-group', null, list));
  }

  window.MeridianHealth = {
    init: (make) => { h = make; },
    page(to) { el = to; if (to.dataset.dom) one(to.dataset.dom, to.dataset.name); else many(); },
  };
})();
