/*
   File:        login.src.js
   Created:     2027-01-01 13:41, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: Signing in behind a proxy or a tunnel
*/
/*!
 * Meridian: signing in
 * After a login, Webmin sends the browser on to the port it listens on itself, such as 10000. Behind a
 * proxy or a tunnel nobody answers there, and the page would wait for ever. So stay at the address that is open.
 */
(() => {
  const real = window.fetch;
  const is = u => { try { const x = new URL(u, location.href); return x.origin === location.origin && /\/(session|pam)_login\.cgi$/.test(x.pathname); } catch (e) { return false; } };
  const home = u => new URL('./', new URL(u, location.href)).href;
  const isIn = r => r.type === 'opaqueredirect';
  // The login page asks with fetch when there are codes
  window.fetch = async (u, o) => {
    if (typeof u !== 'string' || !o || o.redirect || String(o.method).toUpperCase() !== 'POST' || !is(u)) return real.call(window, u, o);
    const r = await real.call(window, u, { ...o, redirect: 'manual' });
    return isIn(r) ? { ok: true, status: 200, statusText: 'OK', url: home(u), headers: new Headers(), text: async () => '' } : r;
  };
  // Without codes it is an ordinary form
  document.addEventListener('submit', async e => {
    const f = e.target, to = f.getAttribute('action');
    if (location.port || !to || !is(to) || document.querySelector('[name="twofactor"]')) return;
    e.preventDefault();
    try {
      const r = await real.call(window, to, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(f)) });
      if (isIn(r)) { location.href = home(to); return; }
      const box = '.container.session_login', now = document.querySelector(box), next = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector(box);
      if (!now || !next) { location.reload(); return; }
      now.innerHTML = next.innerHTML;
      if (typeof theme_content_loaded === 'function') theme_content_loaded();
      const p = now.querySelector('[name="pass"]'); if (p) p.focus();
    } catch (x) { f.submit(); }
  }, true);
})();
