/*
   File:        update.src.js
   Created:     2026-12-30 15:04, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Updates of the theme from inside the panel
*/
/*!
 * Meridian for Webmin: the page for updates of the theme.
 *
 * Fetched when that page is opened. What a release says about itself comes from
 * a signed file, and is added as text all the same.
 *
 * Licensed under MIT, like the rest of the theme.
 */
(function () {
  'use strict';
  const root = document.documentElement;
  const url = () => (root.dataset.webprefix || '') + '/meridian_updates.cgi';
  const DONE = 'meridian-updated';
  let h, el, busy = false;

  async function ask(body) {
    const r = await fetch(url() + (body ? '' : '?format=json'), { method: body ? 'POST' : 'GET', body: body && new URLSearchParams(body), headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' });
    if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) throw new Error('No answer');
    return r.json();
  }
  const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
  const when = (t) => (t ? new Date(t * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'never');
  const say = (kind, t) => h('p.m-u-say', { 'data-kind': kind, role: kind === 'bad' ? 'alert' : 'status', tabindex: '-1' }, t);

  /* One thing at a time, and nobody should leave while files are being replaced */
  const stay = (e) => { e.preventDefault(); e.returnValue = ''; };
  async function run(body, working) {
    if (busy) return;
    busy = true;
    const wait = say('wait', working), swap = body.action === 'install' || body.action === 'back';
    for (const b of el.querySelectorAll('button, input')) b.disabled = true;
    const old = el.querySelector('.m-u-say'); if (old) old.remove();
    el.prepend(wait); wait.focus({ preventScroll: true });
    if (swap) window.addEventListener('beforeunload', stay);
    let r;
    try { r = await ask(body); } catch (e) { r = null; }
    window.removeEventListener('beforeunload', stay);
    busy = false;
    if (!el.isConnected) return;
    if (swap && r && !r.failed && r.status) {
      try { sessionStorage.setItem(DONE, body.action); } catch (e) { /* only the message is lost */ }
      wait.textContent = 'Done. The page is loading again with version ' + r.status.version + '…';
      location.replace(url() + '?xnavigation=1');
      return;
    }
    if (!r) {
      let s = null;
      try { s = (await ask()).status; } catch (e) { /* said below */ }
      if (s) draw(s, say('bad', 'The answer got lost on the way. You have version ' + s.version + ' now.'));
      else { wait.replaceWith(say('bad', 'There was no answer. Reload the page to see which version you have.')); }
      return;
    }
    if (r.no) return el.replaceChildren(say('bad', r.no));
    draw(r.status, r.failed ? say('bad', r.failed) : body.action === 'check' && !r.status.new ? say('ok', 'You have the newest version.') : null, true);
  }

  function draw(s, note, focus) {
    const n = s.new, ready = n && !s.cannot && !s.needs, parts = [];
    if (note) parts.push(note);
    parts.push(h('section.m-u-card', { 'data-state': n ? 'new' : 'ok' },
      h('h2', null, n ? 'Version ' + n.version + ' is available' : s.checked ? 'You have the newest version' : 'Version ' + s.version),
      h('p', null, n ? 'You have ' + s.version + '. The new one is from ' + n.date + ' and is ' + mb(n.size) + '.' : s.checked ? 'Version ' + s.version + '.' : 'It has not been checked yet whether there is a newer one.'),
      s.cannot ? h('p', null, s.cannot) : null,
      n && s.needs ? h('p', null, 'It needs Webmin ' + s.needs + ' or later. Update Webmin first.') : null,
      h('div.m-u-do', null,
        ready ? h('button.m-att-go', { type: 'button', onclick: () => run({ action: 'install', version: n.version }, 'Downloading, checking and installing version ' + n.version + '. This usually takes a few seconds. Do not close the page.') }, 'Update to ' + n.version) : null,
        h('button.m-att-text', { type: 'button', onclick: () => run({ action: 'check' }, 'Asking GitHub…') }, 'Check now'),
        h('span', null, 'Last checked: ' + when(s.checked) + '.'))));
    if (s.error && !(note && note.dataset.kind === 'bad')) parts.splice(note ? 1 : 0, 0, say('bad', 'The last check did not work. ' + s.error));
    if (n && n.changes.length) parts.push(h('section.m-u-card', null, h('h2', null, 'What changes'), ...n.changes.flatMap((c) => [h('h3', null, c.version + ', ' + c.date), h('ul', null, ...c.lines.map((l) => h('li', null, l)))])));
    if (s.back && !s.cannot) {
      const later = s.back.split(/[.-]/).map(Number), mine = s.version.split(/[.-]/).map(Number), i = later.findIndex((x, k) => x !== mine[k]), up = i >= 0 && later[i] > mine[i];
      parts.push(h('section.m-u-card', null, h('h2', null, up ? 'Return to ' + s.back : 'Go back to ' + s.back),
        h('p', null, 'This is the version you had before. It was kept on this server. Your settings and favorites stay as they are.'),
        h('div.m-u-do', null, h('button.m-att-text.m-u-line', { type: 'button', onclick: (e) => {
          const b = e.currentTarget;
          if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Yes, install ' + s.back; return; }
          run({ action: 'back' }, 'Installing version ' + s.back + '. Do not close the page.');
        } }, 'Install ' + s.back))));
    }
    const daily = h('input', { type: 'checkbox', id: 'm-u-daily', onchange: () => run({ action: 'daily', on: daily.checked ? '1' : '' }, 'Saving…') });
    daily.checked = !!s.daily;
    parts.push(h('section.m-u-card', null, h('h2', null, 'How it works'),
      h('p.m-u-daily', null, daily, h('label', { for: 'm-u-daily' }, 'Look for a new version once a day, when the dashboard is opened')),
      h('p', null, 'Only the version is asked for, from the public page of Meridian at GitHub. Nothing about you, your domains or this server is sent, apart from its address, which every website sees.'),
      h('p', null, 'Nothing is installed without your click. Each version is signed, and this panel refuses a file that was changed by somebody else.'),
      s.usermin ? h('p', null, 'Usermin has its own copy of Meridian, which is not updated here. Install the file there under Usermin Configuration, Usermin Themes.') : null));
    el.replaceChildren(...parts);
    if (focus) { const f = el.querySelector('.m-u-say') || el.querySelector('h2'); f.tabIndex = -1; f.focus({ preventScroll: true }); }
  }

  window.MeridianUpdate = {
    init: (make) => { h = make; },
    async page(to) {
      el = to; busy = false;
      el.replaceChildren(say('wait', 'Loading…'));
      let r, done = null;
      try { done = sessionStorage.getItem(DONE); sessionStorage.removeItem(DONE); } catch (e) { /* no message then */ }
      try { r = await ask(); } catch (e) { el.replaceChildren(say('bad', 'The page could not be loaded. Reload it to try again.')); return; }
      if (r.no) { el.replaceChildren(say('bad', r.no)); return; }
      draw(r.status, done ? say('ok', 'Version ' + r.status.version + ' is installed.') : null);
      if (!done && r.status.due) run({ action: 'check' }, 'Asking GitHub…');
    },
  };
})();
