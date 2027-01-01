/*
   File:        risk.src.js
   Created:     2026-12-30 16:11, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: The warnings before risky actions
*/
/*!
 * Meridian for Webmin: warnings before risky actions.
 *
 * On a page that asks "are you sure?", a card above the button says what goes,
 * what stays and whether there is a backup. Before actions for which Webmin asks
 * nothing, a dialog says the same. It only tells: when it cannot be loaded,
 * everything works as without it.
 *
 * Licensed under MIT, like the rest of the theme.
 */
(function () {
  'use strict';
  const RISKS = '__RISKS__';
  const root = document.documentElement;
  const $1 = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const text = (e) => (e ? (e.value && e.matches('input') ? e.value : e.textContent).replace(/\s+/g, ' ').trim() : '');
  const prefix = () => root.dataset.webprefix || '';
  const go = (url) => { if (window.get_pjax_content) window.get_pjax_content(url); else location.href = url; };
  const LEVEL = { gone: 'This cannot be undone', lock: 'This can lock you out', stop: 'This interrupts something', back: 'This can be undone', sure: 'Are you sure?' };
  /* Only these are sent to be looked up, and never a password */
  const NAMES = new Set(['dom', 'db', 'd', 'name', 'type', 'user', 'zone', 'dev', ...Object.values(RISKS).flat().map((x) => x.slice(1).split('=')[0]).filter(Boolean)]);
  const NAME = (n) => NAMES.has(n) || /^(ip|port)(_def)?_\d+$/.test(n);
  let h, passed = null, passedAt = 0, asking = false;

  function rich(tag, t) {
    const e = h(tag);
    for (const part of (t || '').split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(\/[^)\s]*\))/)) {
      let m;
      if (/^\*\*/.test(part)) e.append(h('strong', null, part.slice(2, -2)));
      else if (/^`/.test(part)) e.append(h('code', null, part.slice(1, -1)));
      else if ((m = /^\[([^\]]+)\]\((\/(?!\/)[^)\s]*)\)$/.exec(part))) e.append(link(m[2], m[1]));
      else e.append(part);
    }
    return e;
  }
  const link = (url, label, cls) => h('a' + (cls || ''), { href: prefix() + url, onclick: (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault(); e.stopPropagation();
    const d = e.currentTarget.closest('dialog'); if (d) d.close('no');
    go(prefix() + url);
  } }, label);

  /* Where something is sent, and what of it */
  function target(url) {
    try { url = new URL(url || '', location.href); } catch (e) { return null; }
    const m = url.origin === location.origin && url.pathname.startsWith(prefix() + '/') && /^\/([\w-]+)\/([\w-]+\.cgi)$/.exec(url.pathname.slice(prefix().length));
    return m ? { at: m[1] + '/' + m[2], q: url.searchParams } : null;
  }
  function sentBy(form, by, all) {
    const out = [];
    for (const e of form.elements) {
      if (!e.name || e.disabled || !NAME(e.name) || e.type === 'password' || e.type === 'file') continue;
      if (/^(checkbox|radio)$/.test(e.type) && !e.checked) continue;
      if (/^(submit|button|image)$/.test(e.type) && !all && (!by || by.name !== e.name)) continue;
      out.push([e.name, e.value]);
      if (out.length > 300) break;
    }
    return out;
  }
  function risky(at, kind, sent) {
    return (RISKS[at] || []).some((x) => {
      if (x[0] !== kind) return false;
      const [n, v] = x.slice(1).split('=');
      return !n || sent.some(([a, b]) => a === n && (v === undefined || b === v));
    });
  }
  async function tell(at, kind, sent) {
    const q = new URLSearchParams({ risk: '/' + at, kind: kind === '<' ? 'ask' : 'told' });
    for (const [n, v] of sent) q.append('f_' + n, v);
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
    try {
      const r = await fetch(prefix() + '/risk.cgi', { method: 'POST', body: q, signal: stop.signal, headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
      if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('No answer');
      return await r.json();
    } finally { clearTimeout(t); }
  }

  /* What is known about it, the same in the card and in the dialog */
  function body(r) {
    const part = (cls, title, list) => (list && list.length ? [h('section.' + cls, null, h('h4', null, title), h('ul', null, ...list.map((x) => rich('li', x))))] : []);
    const line = (cls, title, list) => (list && list.length ? [h('p.' + cls, null, h('strong', null, title + ' '), ...list.map((x) => rich('span', x)))] : []);
    const b = r.backup, box = (cls, x) => h('div.m-r-box.m-r-' + cls, { role: 'note' }, h('div', null, ...(x.title ? [h('strong', null, x.title)] : []), h('span', null, x.text)), ...(x.url ? [link(x.url, x.button, '.m-r-go')] : []));
    const both = r.lose && r.lose.length && r.keep && r.keep.length;
    return [
      rich('p', r.text),
      ...(r.notes || []).map((n) => box(n.state, n)),
      h('div.m-r-two' + (both ? '' : '.is-one'), null, ...part('m-r-lose', 'What is lost', r.lose), ...part('m-r-keep', 'What stays', r.keep)),
      ...(b ? [box(b.state, b)] : []),
      ...part('m-r-first', 'Before you go on', r.first),
      ...line('m-r-undo', r.level === 'gone' ? 'Getting it back:' : 'Putting it right:', r.undo),
      ...line('m-r-instead', 'A gentler way:', r.instead),
    ];
  }
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  function typed(r, press) {
    if (!r.type) return null;
    const id = 'm-r-type-' + Math.random().toString(36).slice(2, 8);
    const i = h('input', { type: 'text', id, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
    const say = h('small', { role: 'alert' });
    const el = h('div.m-r-type', null, h('label', { for: id }, 'To be sure, type ' + r.type.what + ': ', h('code', null, r.type.is)), i, say);
    i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); press(); } });
    const x = { el, right: () => same(i.value, r.type.is), wrong: () => { say.textContent = i.value.trim() ? 'That is not the same. Check that you are deleting the right one.' : 'Type it here first.'; i.setAttribute('aria-invalid', 'true'); i.focus(); }, change: null };
    i.addEventListener('input', () => { say.textContent = ''; i.removeAttribute('aria-invalid'); if (x.change) x.change(x.right()); });
    return x;
  }

  /* ---------- The card on a page that asks already ---------- */
  const gates = new WeakMap();
  const submits = (form) => $$('button, input[type=submit]', form).filter((b) => !b.closest('.m-risk') && (b.type === 'submit' || b.matches('button') && b.nextElementSibling && b.nextElementSibling.matches('input[type=submit]')));
  function look() {
    for (const form of $$('#content form[action]:not([data-m-risk])')) {
      const t = target(form.getAttribute('action'));
      if (!t || !RISKS[t.at]) continue;
      form.dataset.mRisk = '1';
      if (!form.closest('.ui_confirmation') && !Array.from(form.elements).some((e) => /^(confirm|confirmed|sure)$/.test(e.name))) continue;
      const sent = sentBy(form, null, true);
      if (risky(t.at, '>', sent)) card(form, t.at, sent);
    }
  }
  async function card(form, at, sent) {
    let r;
    try { r = await tell(at, '>', sent); } catch (e) { return; }
    if (!form.isConnected || !LEVEL[r.level]) return;
    const main = () => submits(form)[0];
    const type = typed(r, () => { const b = main(); if (b) b.click(); });
    const el = h('section.m-risk.m-r-' + r.level, { 'aria-label': LEVEL[r.level] }, h('header', null, h('h3', null, LEVEL[r.level])), h('div.m-r-in', null, ...body(r), ...(type ? [type.el] : [])));
    form.before(el);
    if (type) {
      const set = (ok) => { for (const b of submits(form)) { b.classList.toggle('m-r-wait', !ok); b.setAttribute('aria-disabled', String(!ok)); } };
      type.change = set; set(false); gates.set(form, type);
    }
  }

  /* ---------- The dialog where nothing is asked ---------- */
  function dialog(label, r) {
    return new Promise((done) => {
      const yes = h('button.m-r-yes', { type: 'button', onclick: () => { if (type && !type.right()) type.wrong(); else d.close('yes'); } }, r.button || label);
      const type = typed(r, () => yes.click());
      const no = h('button.m-r-no', { type: 'button', onclick: () => d.close('no') }, 'Cancel');
      const d = h('dialog.m-risk.m-r-' + r.level, { 'aria-labelledby': 'm-r-title' },
        h('header', null, h('h3', null, LEVEL[r.level])),
        h('div.m-r-in', null, h('h2', { id: 'm-r-title' }, r.title || label.replace(/[?.!\s]+$/, '') + '?'), ...body(r), ...(type ? [type.el] : [])),
        h('footer', null, no, yes));
      if (type) { yes.classList.add('m-r-wait'); type.change = (ok) => yes.classList.toggle('m-r-wait', !ok); }
      d.addEventListener('close', () => { const ok = d.returnValue === 'yes'; d.remove(); done(ok); });
      d.addEventListener('keydown', (e) => e.stopPropagation());
      d.addEventListener('click', (e) => { if (e.target === d) d.close('no'); });
      document.body.append(d); d.showModal(); no.focus();
    });
  }
  async function ask(el, label, at, sent) {
    if (asking) return;
    asking = true;
    let ok = false;
    try {
      let r;
      try { r = await tell(at, '<', sent); } catch (e) { r = { level: 'sure', text: 'What this does could not be looked up just now. Go on only if you know it.' }; }
      ok = r.none || r.skip || !LEVEL[r.level] || await dialog(label, r);
    } finally { asking = false; }
    if (!el.isConnected) return;
    if (!ok) { el.focus({ preventScroll: true }); return; }
    passed = el.form || el; passedAt = Date.now();
    el.click();
  }
  window.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('#content button, #content input[type=submit], #content a[href]');
    if (!el || e.button || el.closest('.m-risk')) return;
    const form = el.matches('a') ? null : el.form;
    if (form) {
      if (!submits(form).includes(el)) return;
      const g = gates.get(form);
      if (g && !g.right()) { e.preventDefault(); e.stopImmediatePropagation(); g.wrong(); return; }
    } else if (!el.matches('a')) return;
    const t = target(form ? form.getAttribute('action') : el.getAttribute('href'));
    if (!t || !RISKS[t.at]) return;
    if (passed === (form || el) && Date.now() - passedAt < 1500) return;
    let sent;
    if (form) {
      const by = el.name ? el : el.nextElementSibling && el.nextElementSibling.matches('input[type=submit]') ? el.nextElementSibling : el;
      /* With nothing chosen in a list, Webmin has its own answer */
      const list = Array.from(form.elements).filter((x) => x.type === 'checkbox' && /^(d|idx)$/.test(x.name));
      if (list.length && !list.some((x) => x.checked)) return;
      sent = sentBy(form, by);
    } else sent = [...t.q].filter(([n]) => NAME(n));
    if (!risky(t.at, '<', sent)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    ask(el, text(el) || el.title || el.getAttribute('aria-label') || 'Go on', t.at, sent);
  }, true);

  window.MeridianRisk = { init: (make) => { h = make; }, look };
})();
