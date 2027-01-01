/*
   File:        awstats.src.js
   Created:     2026-12-30 09:14, by Mark Storey & Claude
   Modified:    2027-01-02 06:51
   Description: The AWStats report
*/
/*!
 * Meridian for Webmin: the AWStats report.
 *
 * Draws what extensions/awstats/awstats-lib.pl reads from AWStats' files. Page
 * names, referrers and the like were sent by visitors, so everything goes on the
 * page as text through h() and s(), and nothing here builds HTML from strings.
 *
 * World outlines: Natural Earth (public domain).
 * Licensed under MIT, like the rest of the theme.
 */
(function () {
  'use strict';
  let h, s;
  const root = document.documentElement;
  const lang = (root.lang || 'en').replace('_', '-');
  const intl = (C, o) => { try { return new C(lang, o); } catch (e) { return new C('en', o); } };
  const full = intl(Intl.NumberFormat), short = intl(Intl.NumberFormat, { notation: 'compact', maximumFractionDigits: 1 });
  const pct = (a, b) => (b ? (a / b * 100) : 0), pc = (v) => (v > 0 && v < 1 ? '<1%' : Math.round(v) + '%');
  const day = (o) => { const f = intl(Intl.DateTimeFormat, Object.assign({ timeZone: 'UTC' }, o)); return (y, m, d) => f.format(new Date(Date.UTC(y, m - 1, d || 1))); };
  const monthName = day({ month: 'long', year: 'numeric' }), monthShort = day({ month: 'short' }), monthLong = day({ month: 'long' });
  const dayName = day({ weekday: 'short', day: 'numeric', month: 'short' }), weekday = day({ weekday: 'short' }), weekdayLong = day({ weekday: 'long' });
  const two = (n) => String(n).padStart(2, '0');
  function bytes(n) {
    const u = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
    let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return intl(Intl.NumberFormat, { maximumFractionDigits: n < 10 && i ? 1 : 0 }).format(n) + ' ' + u[i];
  }
  const plural = (n, one, many) => full.format(n) + ' ' + (n === 1 ? one : many);

  /* name, column in a day's row, how to write it, one, many */
  const METRICS = {
    visits: { name: 'Visits', at: 4, fmt: (n) => full.format(n), one: 'visit', many: 'visits' },
    pages: { name: 'Page views', at: 1, fmt: (n) => full.format(n), one: 'page view', many: 'page views' },
    hits: { name: 'Requests', at: 2, fmt: (n) => full.format(n), one: 'request', many: 'requests' },
    bytes: { name: 'Data sent', at: 3, fmt: bytes },
  };
  const say = (m, n) => (METRICS[m].one ? plural(n, METRICS[m].one, METRICS[m].many) : bytes(n) + ' sent');
  const TABS = [['overview', 'Overview'], ['audience', 'Audience'], ['content', 'Content'], ['sources', 'Sources'], ['health', 'Health']];
  const CODES = { 206: 'Part of a file', 301: 'Moved for good', 302: 'Moved for now', 400: 'Bad request', 401: 'Sign-in needed', 403: 'Not allowed', 404: 'Page not found', 405: 'Method not allowed', 406: 'Not acceptable', 408: 'Request timed out', 410: 'Gone', 413: 'Request too large', 414: 'Address too long', 416: 'Bad range', 421: 'Wrong server', 429: 'Too many requests', 499: 'Visitor closed the page', 500: 'Server error', 501: 'Not supported', 502: 'Bad gateway', 503: 'Service unavailable', 504: 'Gateway timed out' };
  const LENGTHS = [['0s-30s', 'Under 30 seconds'], ['30s-2mn', '30 seconds to 2 minutes'], ['2mn-5mn', '2 to 5 minutes'], ['5mn-15mn', '5 to 15 minutes'], ['15mn-30mn', '15 to 30 minutes'], ['30mn-1h', '30 minutes to an hour'], ['1h+', 'Over an hour']];
  const DOMAINS = { com: 'Commercial (.com)', net: 'Networks (.net)', org: 'Organizations (.org)', edu: 'Education (.edu)', gov: 'US government (.gov)', mil: 'US military (.mil)', arpa: 'Old ARPA network', biz: 'Businesses (.biz)', info: 'Information (.info)', eu: 'European Union', int: 'International' };
  const country = (c) => (c === 'uk' ? 'gb' : c);
  let regions;
  function place(c) {
    if (!c || c === 'ip' || c === 'unknown' || c === 'zz') return 'Unknown';
    if (DOMAINS[c]) return DOMAINS[c];
    if (!regions) regions = intl(Intl.DisplayNames, { type: 'region' });
    try { return /^[a-z]{2}$/.test(c) ? regions.of(country(c).toUpperCase()) : '.' + c; } catch (e) { return '.' + c; }
  }
  const readable = (u) => { try { return decodeURIComponent(u); } catch (e) { return u; } };
  const web = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } };
  const outside = (href, ...kids) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, ...kids);
  /* Webmin refuses requests that do not say where they come from, so this one does */
  const classic = (dom) => h('a', { href: base + 'view.cgi?config=' + encodeURIComponent(dom) + '&classic=1', target: '_blank', rel: 'noopener' }, 'Open the classic report');

  /* ---------- One tooltip for every chart ---------- */
  let tip;
  function showTip(x, y, title, lines) {
    if (!tip) { tip = h('div.m-tip', { 'aria-hidden': 'true' }); document.body.append(tip); }
    tip.replaceChildren(h('b', {}, title), ...lines.map((l) => h('span', {}, l[1] ? h('i', { style: 'background:' + l[1] }) : null, l[0])));
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.transform = 'translate(' + Math.round(Math.max(8, Math.min(x - r.width / 2, innerWidth - r.width - 8))) + 'px,' + Math.round(y - r.height - 14 < 8 ? y + 18 : y - r.height - 14) + 'px)';
  }
  const hideTip = () => { if (tip) tip.hidden = true; };
  addEventListener('scroll', hideTip, true);

  /* Round numbers for an axis */
  function ticks(max, size) {
    if (max <= 0) return [0, 1];
    const base = size ? Math.pow(1024, Math.floor(Math.log(max) / Math.log(1024))) : 1, v = max / base, p = Math.pow(10, Math.floor(Math.log10(v)));
    let step = [0.25, 0.5, 1, 2, 2.5, 5].map((x) => x * p).find((x) => v / x <= 4) || p * 5;
    if (!size) step = Math.max(1, Math.ceil(step));
    const out = [];
    for (let i = 0; i <= Math.ceil(v / step - 1e-9); i++) out.push(i * step * base);
    return out;
  }

  /* A line that bends without passing the values */
  function curve(p) {
    if (p.length < 3) return 'M' + p.map((q) => q.join(' ')).join('L');
    const n = p.length, m = [], d = [];
    for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
    for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    let o = 'M' + p[0].join(' ');
    for (let i = 0; i < n - 1; i++) { const w = (p[i + 1][0] - p[i][0]) / 3; o += 'C' + [p[i][0] + w, p[i][1] + m[i] * w, p[i + 1][0] - w, p[i + 1][1] - m[i + 1] * w, p[i + 1][0], p[i + 1][1]].map((x) => +x.toFixed(1)).join(' '); }
    return o;
  }

  /* One chart: columns, or a line with the period before behind it.
   * points: [{ label, title, value, before, beforeTitle }] */
  function plot(o) {
    const box = h('div.m-plot', { tabindex: '0', role: 'group', style: 'min-height:' + o.height + 'px', 'aria-label': o.label + '. Use the arrow keys to read the values.' });
    const live = h('span.m-vh', { 'aria-live': 'polite' });
    let at = -1, width = 0;
    function draw() {
      const W = width, H = o.height, L = o.axis === false ? 2 : 50, B = 24, T = 20, n = o.points.length, line = o.kind === 'line';
      const T0 = ticks(Math.max(...o.points.map((p) => Math.max(p.value || 0, p.before || 0))), o.metric === 'bytes'), top = T0[T0.length - 1];
      const band = (W - L - 4) / n, x = (i) => L + band * (i + .5), y = (v) => T + (H - T - B) * (1 - v / top);
      const tickText = (v) => (o.metric === 'bytes' ? bytes(v) : v >= 10000 || top >= 10000 ? short.format(v) : full.format(v));
      const g = s('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' });
      if (o.axis !== false) for (const t of T0) g.append(s('line', { class: 'm-grid', x1: L, x2: W, y1: y(t), y2: y(t) }), s('text', { class: 'm-ytick', x: L - 9, y: y(t) + 4 }, tickText(t)));
      else g.append(s('line', { class: 'm-grid', x1: L, x2: W, y1: y(0), y2: y(0) }));
      const every = Math.max(1, Math.ceil(n * (o.labelWidth || 30) / (W - L)));
      o.points.forEach((p, i) => { if (i % every === 0) g.append(s('text', { class: 'm-xtick', x: x(i), y: H - 6 }, p.label)); });
      const known = o.points.map((p, i) => [p, i]).filter(([p]) => p.value !== null);
      const peak = known.reduce((a, b) => (a === null || b[0].value > a[0].value ? b : a), null);
      const cross = s('line', { class: 'm-cross', y1: T - 6, y2: y(0) }), dot = s('circle', { class: 'm-dot', r: 5 });
      if (line) {
        const past = o.points.map((p, i) => (p.before === undefined || p.before === null ? null : [+x(i).toFixed(1), +y(p.before).toFixed(1)])).filter(Boolean);
        if (past.length > 1) g.append(s('path', { class: 'm-past', d: curve(past) }));
        const pts = known.map(([p, i]) => [+x(i).toFixed(1), +y(p.value).toFixed(1)]);
        if (pts.length > 1) { const d = curve(pts); g.append(s('path', { class: 'm-area', d: d + 'L' + pts[pts.length - 1][0] + ' ' + y(0) + 'L' + pts[0][0] + ' ' + y(0) + 'Z' }), s('path', { class: 'm-line', d, pathLength: 1 })); }
        else if (pts.length) g.append(s('circle', { class: 'm-dot', r: 5, cx: pts[0][0], cy: pts[0][1] }));
      } else {
        const w = Math.max(2, Math.min(24, band - 2));
        for (const [p, i] of known) {
          const t = y(p.value), hgt = y(0) - t, r = Math.min(4, w / 2, hgt);
          if (hgt > 0) g.append(s('path', { class: 'm-bar' + (p === peak[0] ? ' m-peak' : ''), 'data-i': i, style: '--n:' + i, d: 'M' + (x(i) - w / 2) + ' ' + y(0) + 'v' + -(hgt - r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + (hgt - r) + 'z' }));
        }
      }
      if (peak && peak[0].value > 0 && n > 1) g.append(s('text', { class: 'm-peaktext', x: Math.max(L + 24, Math.min(x(peak[1]), W - 26)), y: y(peak[0].value) - 8 }, tickText(peak[0].value)));
      g.append(cross, dot);
      box.replaceChildren(g, live);
      function read(i, quiet) {
        const p = o.points[i];
        at = i;
        if (!p) { g.classList.remove('m-on'); hideTip(); return; }
        g.classList.add('m-on');
        g.querySelectorAll('.m-bar').forEach((b) => b.classList.toggle('m-hot', +b.dataset.i === i));
        const v = p.value === null ? 0 : p.value;
        cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
        cross.style.display = line ? '' : 'none'; dot.style.display = line && p.value !== null ? '' : 'none';
        dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(v));
        const lines = [];
        if (p.value !== null) lines.push([say(o.metric, p.value), 'var(--s1)']);
        if (p.before !== undefined && p.before !== null) lines.push([p.beforeTitle + ': ' + METRICS[o.metric].fmt(p.before), 'var(--m-past)']);
        (p.more || []).forEach((l) => lines.push([l]));
        const r = box.getBoundingClientRect();
        showTip(r.left + x(i), r.top + (p.value === null ? y(p.before || 0) : y(v)), p.title, lines.length ? lines : [['No data yet']]);
        if (!quiet) live.textContent = p.title + ': ' + lines.map((l) => l[0]).join(', ');
      }
      box.onpointermove = (e) => { const i = Math.floor((e.clientX - box.getBoundingClientRect().left - L) / band); if (i !== at || (tip && tip.hidden)) read(Math.max(0, Math.min(n - 1, i)), true); };
      box.onpointerleave = () => read(-1);
      box.onblur = () => read(-1);
      box.onkeydown = (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); read(Math.max(0, Math.min(n - 1, at + k))); } else if (e.key === 'Escape') read(-1); };
    }
    new ResizeObserver((e) => { const w = Math.floor(e[0].contentRect.width); if (w > 40 && w !== width) { width = w; draw(); } }).observe(box);
    return box;
  }

  /* ---------- Cards ---------- */
  function save(name, head, rows) {
    /* A cell that starts like a formula would run in a spreadsheet: these names come from visitors */
    const cell = (v) => { v = String(v === undefined || v === null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    const url = URL.createObjectURL(new Blob(['\ufeff' + [head].concat(rows).map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    h('a', { href: url, download: name.replace(/[^\w.-]+/g, '-').toLowerCase() + '.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  const card = (cls, title, note, tools, ...kids) => h('section.m-card' + (cls ? '.' + cls : ''), { 'aria-label': title },
    h('header', {}, h('div', {}, h('h3', {}, title), note ? h('p', {}, note) : null), tools ? h('div.m-tools', {}, ...[].concat(tools)) : null), ...kids);

  /* A ranked list. rows: [{ name, code, href, value, text, more: [..], title }] */
  function list(o) {
    const total = o.total || o.rows.reduce((a, r) => a + r.value, 0), max = Math.max(1, ...o.rows.map((r) => r.value)), few = o.few || 8;
    let all = false, find = '';
    const body = h('ol.m-list'), foot = h('footer');
    const input = h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find in ' + o.title, oninput: (e) => { find = e.target.value.toLowerCase(); fill(true); } });
    function fill(typing) {
      const rows = o.rows.filter((r) => !find || (r.name + ' ' + (r.code || '') + ' ' + (r.sub || '')).toLowerCase().includes(find)), shown = rows.slice(0, all || find ? 250 : few);
      body.replaceChildren(...shown.map((r, i) => h('li', { style: '--v:' + (r.value / max * 100).toFixed(2) + '%;--n:' + Math.min(i, 12), title: r.title || r.name },
        r.code ? h('code', {}, r.code) : r.dot ? h('i', { style: 'background:' + r.dot }) : null,
        h('span.m-what', {}, r.href ? outside(r.href, r.name) : h('span', {}, r.name), r.sub ? h('small', {}, r.sub) : null),
        ...(r.more || []).map((m) => h('span.m-more', {}, m)),
        h('b', {}, r.text || full.format(r.value)), o.share === false ? null : h('span.m-share', {}, pc(pct(r.value, total))))));
      if (!shown.length) body.replaceChildren(h('li.m-none', {}, 'Nothing matches'));
      /* The box being typed in stays where it is, or it would lose the cursor */
      if (!typing) foot.replaceChildren(...(o.rows.length > few ? [h('button', { type: 'button', onclick: () => { all = !all; if (!all) { find = ''; input.value = ''; } fill(); } }, all ? 'Show fewer' : 'Show ' + (o.count > o.rows.length ? 'top ' + o.rows.length : 'all ' + o.rows.length)), all ? input : null].filter(Boolean) : []));
      body.classList.toggle('m-tall', all);
    }
    const tools = o.rows.length ? [o.tools, h('button.m-ic.m-ic-save', { type: 'button', title: 'Download as CSV', 'aria-label': 'Download ' + o.title + ' as CSV', onclick: () => save(D.domain + '-' + o.title + '-' + D.period, o.head || [o.title, o.unit || 'Count'], o.csv || o.rows.map((r) => [r.name, r.value])) })].filter(Boolean) : null;
    if (o.rows.length) fill();
    return card(o.cls, o.title, o.note, tools, o.above, o.rows.length ? body : h('p.m-empty', {}, o.empty || 'Nothing recorded for this period.'), o.rows.length ? foot : null);
  }

  /* One whole, split into its parts */
  function parts(items, unit) {
    const total = items.reduce((a, i) => a + i.value, 0), live = items.filter((i) => i.value > 0);
    if (!total) return h('p.m-empty', {}, 'Nothing recorded for this period.');
    return h('div', {}, h('div.m-parts', { role: 'img', 'aria-label': live.map((i) => i.name + ' ' + pc(pct(i.value, total))).join(', ') }, ...live.map((i) => h('span', { style: 'flex-grow:' + i.value + ';background:' + i.color,
      onpointermove: (e) => showTip(e.clientX, e.currentTarget.getBoundingClientRect().top, i.name, [[full.format(i.value) + ' ' + unit + ', ' + pc(pct(i.value, total))]]), onpointerleave: hideTip }))),
    h('ul.m-key', {}, ...live.map((i) => h('li', {}, h('i', { style: 'background:' + i.color }), h('span', {}, i.name), h('b', {}, pc(pct(i.value, total))), h('small', {}, full.format(i.value))))));
  }

  /* ---------- Data helpers ---------- */
  let D, el, base, metric = 'visits', tab = 'overview', asked = 0;
  const rowsOf = (n) => {
    const l = D.lists && D.lists[n];
    return l ? l.rows.map((r) => { const o = { key: String(r[0]) }; l.cols.forEach((c, i) => { o[c] = r[i + 1]; }); return o; }) : [];
  };
  const sumOf = (n, c) => (D.lists && D.lists[n] && D.lists[n].sum ? D.lists[n].sum[c] || 0 : 0);
  const countOf = (n) => (D.lists && D.lists[n] ? D.lists[n].count : 0);
  const nameOf = (n, k) => (D.names && D.names[n] && D.names[n][k]) || k;
  const when = (t) => { t = String(t || ''); return t.length >= 12 && +t ? dayName(+t.slice(0, 4), +t.slice(4, 6), +t.slice(6, 8)) + ', ' + t.slice(8, 10) + ':' + t.slice(10, 12) : ''; };
  const isYear = () => D.period.length === 4;
  const stamp = (t) => Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12), +t.slice(12, 14));
  function ago(t) {
    if (!/^\d{14}/.test(t || '')) return '';
    const m = Math.round((stamp(D.now) - stamp(t)) / 60000), f = intl(Intl.RelativeTimeFormat, { numeric: 'auto' });
    return m < 1 ? 'just now' : m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day');
  }

  /* This period and the one before, over the same stretch of time */
  function compare() {
    const now = { visits: 0, pages: 0, hits: 0, bytes: 0 }, old = { visits: 0, pages: 0, hits: 0, bytes: 0 };
    let label = '', known = false;
    const y = +D.period.slice(0, 4), m = +D.period.slice(4, 6);
    if (isYear()) {
      const mine = D.months.filter((x) => x.startsWith(D.period)), last = mine.map((x) => String(+x - 100));
      mine.forEach((x) => { for (const k in now) now[k] += D.totals[x][k]; });
      known = last.every((x) => D.totals[x]);
      if (known) last.forEach((x) => { for (const k in old) old[k] += D.totals[x][k]; });
      label = mine.length === 12 ? String(y - 1) : 'the same months of ' + (y - 1);
      now.unique = D.trimmed ? mine.reduce((a, x) => a + D.totals[x].unique, 0) : countOf('visitor');
    } else {
      const t = D.totals[D.period], b = D.before, bt = b && D.totals[b.period], end = Math.max(0, ...D.days.map((d) => +d[0].slice(6, 8))), length = new Date(Date.UTC(y, m, 0)).getUTCDate(), whole = end >= length || !D.now.startsWith(D.period);
      for (const k in now) now[k] = t[k];
      now.unique = t.unique;
      /* A first month that began part way through would make a false comparison */
      known = !!(b && b.days.length && +b.days[0][0].slice(6, 8) <= 2);
      if (known) {
        const by = +b.period.slice(0, 4), bm = +b.period.slice(4, 6), upTo = whole ? 31 : end;
        b.days.filter((d) => +d[0].slice(6, 8) <= upTo).forEach((d) => { for (const k in old) old[k] += d[METRICS[k].at]; });
        label = whole ? monthLong(by, bm) : '1 to ' + end + ' ' + monthLong(by, bm);
        if (whole && bt) old.unique = bt.unique;
      }
    }
    return { now, old, label, known };
  }

  /* ---------- The page ---------- */
  function top() {
    const some = D.months.length > 0;
    const y = +D.period.slice(0, 4), m = +D.period.slice(4, 6), years = [...new Set(D.months.map((x) => x.slice(0, 4)))], set = isYear() ? years : D.months, i = set.indexOf(D.period);
    const step = (n, label, sign) => h('button', { type: 'button', 'aria-label': label, title: label, disabled: set[i + n] ? null : '', onclick: () => load(set[i + n]) }, sign);
    const pick = h('select', { 'aria-label': 'Period', onchange: (e) => load(e.target.value) }, ...set.slice().reverse().map((p) => h('option', { value: p, selected: p === D.period ? '' : null }, p.length === 4 ? p : monthName(+p.slice(0, 4), +p.slice(4, 6)))));
    const mode = (label, on, to) => h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { if (!on) load(to); } }, label);
    const updated = D.months.length ? (D.totals[D.months[D.months.length - 1]] || {}).updated : '';
    return h('div.m-bar-top', {},
      D.domains && D.domains.length > 1 ? h('select.m-domain', { 'aria-label': 'Domain', onchange: (e) => { const u = base + 'view.cgi?config=' + encodeURIComponent(e.target.value); if (window.get_pjax_content) window.get_pjax_content(u); else location.href = u; } }, ...D.domains.map((d) => h('option', { value: d, selected: d === D.domain ? '' : null }, d))) : null,
      !some ? null : h('div.m-step', {}, step(-1, 'Earlier', '‹'), pick, step(1, 'Later', '›')),
      !some ? null : h('div.m-seg2', { role: 'group', 'aria-label': 'Length of the period' }, mode('Month', !isYear(), D.months.filter((x) => x.startsWith(D.period)).pop()), mode('Year', isYear(), String(y))),
      h('span.m-gap'),
      updated ? h('span.m-ago', { title: when(updated) }, 'Updated ' + ago(updated)) : null, some ? refreshButton() : null);
  }
  function refreshButton() {
    const b = h('button.m-update', { type: 'button', onclick: async () => {
      if (b.disabled) return;
      const was = D.months.length ? D.totals[D.months[D.months.length - 1]] : null, before = was && was.updated;
      b.disabled = true; b.classList.add('m-busy'); b.lastChild.data = 'Reading the logs…';
      let ok = false;
      try { const r = await fetch(base + 'generate.cgi?dom=' + encodeURIComponent(D.domain), { credentials: 'same-origin' }); await r.text(); ok = r.ok; } catch (e) { /* told below */ }
      const mine = el;
      await load(D.period);
      if (mine !== el || !mine.isConnected) return;
      const last = D.months.length ? D.totals[D.months[D.months.length - 1]] : null;
      if (!ok || !last || last.updated === before) note('No new results were added. ', h('a', { href: base + 'generate.cgi?dom=' + encodeURIComponent(D.domain) }, 'Run it again and see the details'));
    } }, h('i'), document.createTextNode('Update now'));
    return b;
  }
  function note(...kids) { const n = h('p.m-note', { role: 'status' }, ...kids); const t = el.querySelector('.m-bar-top'); if (t) t.after(n); }

  function tiles(c) {
    const T = [['unique', 'Visitors', 'users'], ['visits', 'Visits', 'visit'], ['pages', 'Page views', 'page'], ['hits', 'Requests', 'hit'], ['bytes', 'Data sent', 'data']];
    return h('div.m-kpis', {}, ...T.map(([k, name, ic], n) => {
      const v = c.now[k], o = c.known ? c.old[k] : undefined, can = k !== 'unique', diff = o ? (v - o) / o * 100 : null;
      const chip = diff === null ? null : h('span.m-delta' + (Math.abs(diff) < .5 ? '' : diff > 0 ? '.m-up' : '.m-down'), {}, (Math.abs(diff) < .5 ? '= ' : diff > 0 ? '▲ ' : '▼ ') + Math.abs(diff).toFixed(Math.abs(diff) < 10 ? 1 : 0) + '%');
      const text = k === 'unique' ? (c.now.unique ? intl(Intl.NumberFormat, { maximumFractionDigits: 1 }).format(c.now.visits / c.now.unique) + ' visits each' : '') : k === 'pages' && c.now.visits ? intl(Intl.NumberFormat, { maximumFractionDigits: 1 }).format(v / c.now.visits) + ' in each visit' : '';
      const kids = [h('i.m-k-' + ic), h('span', {}, name), h('strong', { title: can && k !== 'bytes' ? full.format(v) : null }, k === 'bytes' ? bytes(v) : v >= 100000 ? short.format(v) : full.format(v)), h('small', {}, chip, chip ? ' vs ' + c.label : text || '\u00a0')];
      return can ? h('button.m-kpi', { type: 'button', style: '--n:' + n, 'aria-pressed': String(metric === k), title: 'Show ' + name.toLowerCase() + ' in the charts', onclick: () => { metric = k; draw(true); } }, ...kids) : h('div.m-kpi', { style: '--n:' + n }, ...kids);
    }));
  }

  function trend(c) {
    const M = METRICS[metric], y = +D.period.slice(0, 4), m = +D.period.slice(4, 6);
    let points, table = false;
    if (isYear()) {
      points = Array.from({ length: 12 }, (_, i) => { const k = D.period + two(i + 1), o = D.totals[(y - 1) + two(i + 1)], t = D.totals[k]; return { label: monthShort(y, i + 1), title: monthName(y, i + 1), value: t ? t[metric] : null, before: o ? o[metric] : null, beforeTitle: String(y - 1) }; });
    } else {
      const by = {}, old = {}, n = new Date(Date.UTC(y, m, 0)).getUTCDate(), end = D.now.startsWith(D.period) ? +D.now.slice(6, 8) : n;
      D.days.forEach((d) => { by[+d[0].slice(6, 8)] = d[M.at]; });
      const b = D.before; if (b) b.days.forEach((d) => { old[+d[0].slice(6, 8)] = d[M.at]; });
      const bn = b ? new Date(Date.UTC(+b.period.slice(0, 4), +b.period.slice(4, 6), 0)).getUTCDate() : 0;
      points = Array.from({ length: n }, (_, i) => ({ label: String(i + 1), title: dayName(y, m, i + 1), value: i + 1 > end ? null : by[i + 1] || 0, before: b && i < bn ? old[i + 1] || 0 : null, beforeTitle: b ? dayName(+b.period.slice(0, 4), +b.period.slice(4, 6), i + 1) : '' }));
    }
    const holder = h('div'), hasOld = points.some((p) => p.before !== null);
    const oldName = isYear() ? String(y - 1) : D.before ? monthName(+D.before.period.slice(0, 4), +D.before.period.slice(4, 6)) : '', newName = isYear() ? D.period : monthName(y, m);
    const button = h('button.m-ic.m-ic-table', { type: 'button', 'aria-pressed': 'false', title: 'Show as a table', 'aria-label': 'Show as a table', onclick: () => { table = !table; button.setAttribute('aria-pressed', String(table)); fill(); } });
    function fill() {
      holder.replaceChildren(table ? h('div.m-scroll', {}, h('table.m-plain', {}, h('thead', {}, h('tr', {}, h('th', {}, isYear() ? 'Month' : 'Day'), h('th', {}, newName), hasOld ? h('th', {}, oldName) : null)), h('tbody', {}, ...points.filter((p) => p.value !== null).map((p) => h('tr', {}, h('td', {}, p.title), h('td', {}, M.fmt(p.value)), hasOld ? h('td', {}, p.before === null ? '' : M.fmt(p.before)) : null)))))
        : plot({ kind: isYear() && !hasOld ? 'bars' : 'line', label: M.name + ' for ' + newName, metric, points, height: 286, labelWidth: isYear() ? 42 : 27 }));
    }
    fill();
    const legend = hasOld ? h('ul.m-legend', {}, h('li', {}, h('i', { style: 'background:var(--s1)' }), newName), h('li', {}, h('i', { style: 'background:var(--m-past)' }), oldName)) : null;
    return card('m-wide.m-trend', M.name + (isYear() ? ' by month' : ' by day'), null, [legend, button, h('button.m-ic.m-ic-save', { type: 'button', title: 'Download as CSV', 'aria-label': 'Download as CSV', onclick: () => save(D.domain + '-' + D.period + '-' + (isYear() ? 'months' : 'days'), isYear() ? ['Month', 'Visits', 'Pages', 'Hits', 'Bytes'] : ['Day', 'Visits', 'Pages', 'Hits', 'Bytes'], isYear() ? D.months.filter((x) => x.startsWith(D.period)).map((x) => [x.slice(0, 4) + '-' + x.slice(4), D.totals[x].visits, D.totals[x].pages, D.totals[x].hits, D.totals[x].bytes]) : D.days.map((d) => [d[0].replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3'), d[4], d[1], d[2], d[3]])) })].filter(Boolean), holder);
  }

  function rhythm() {
    const k = metric === 'visits' ? 'pages' : metric, at = { pages: 0, hits: 1, bytes: 2 }[k], M = METRICS[metric];
    const hours = D.hours.map((v, i) => ({ label: String(i), title: two(i) + ':00 to ' + two(i) + ':59', value: v[at] }));
    const week = Array.from({ length: 7 }, () => [0, 0]), today = D.now.slice(0, 8);
    D.days.forEach((d) => { if (d[0] === today) return; const w = new Date(Date.UTC(+d[0].slice(0, 4), +d[0].slice(4, 6) - 1, +d[0].slice(6, 8))).getUTCDay(); week[w][0] += d[M.at]; week[w][1]++; });
    const days = [1, 2, 3, 4, 5, 6, 0].map((w) => ({ label: weekday(2023, 1, 1 + w), title: weekdayLong(2023, 1, 1 + w) + ', on average', value: week[w][1] ? Math.round(week[w][0] / week[w][1]) : 0 }));
    return [card('', 'Time of day', METRICS[k].name + ' in each hour, by the server’s clock', null, plot({ kind: 'bars', label: METRICS[k].name + ' by hour', metric: k, points: hours, height: 176, axis: false, labelWidth: 26 })),
      card('', 'Day of the week', 'Average ' + M.name.toLowerCase() + ' per day', null, plot({ kind: 'bars', label: 'Average ' + M.name.toLowerCase() + ' by day of the week', metric, points: days, height: 176, axis: false, labelWidth: 40 }))];
  }

  const pageRow = (r, v, text) => ({ name: readable(r.key), value: v, text, href: r.key.startsWith('/') && !r.key.startsWith('//') ? 'https://' + D.domain + r.key : null });
  function pages(few) {
    const all = rowsOf('sider'), V = { pages: ['Most viewed', 'page views'], entry: ['Arrive on', 'visits that started here'], exit: ['Leave from', 'visits that ended here'] };
    const cards = {};
    const holder = h('div.m-swap');
    const show = (k) => {
      const seg = h('div.m-seg2', { role: 'group', 'aria-label': 'Which pages' }, ...Object.keys(V).map((x) => h('button', { type: 'button', 'aria-pressed': String(x === k), onclick: () => { show(x); const b = holder.querySelector('[aria-pressed=true]'); if (b) b.focus(); } }, V[x][0])));
      const rows = all.filter((r) => r[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 250);
      cards[k] = list({ title: 'Pages', note: 'By ' + V[k][1], rows: rows.map((r) => pageRow(r, r[k])), total: sumOf('sider', k), count: countOf('sider'), few, tools: seg, head: ['Page', 'Views', 'Entries', 'Exits', 'Bytes'], csv: rows.map((r) => [r.key, r.pages, r.entry, r.exit, r.bytes]) });
      holder.replaceChildren(cards[k]);
    };
    show('pages');
    return holder;
  }

  const ORIGIN = { From0: ['Direct', 'Typed in, a bookmark, or an app that does not say'], From2: ['Search engines'], From3: ['Other websites'], From5: ['News groups'], From1: ['Unknown'] };
  const COLOR = { From2: 'var(--s1)', From3: 'var(--s2)', From0: 'var(--s3)', From5: 'var(--s4)', From1: 'var(--s5)' };
  const origins = () => { const o = Object.fromEntries(rowsOf('origin').map((r) => [r.key, r.pages])); return ['From2', 'From3', 'From0', 'From5', 'From1'].map((k) => ({ name: ORIGIN[k][0], value: o[k] || 0, color: COLOR[k] })); };
  const sources = () => card('', 'How people arrive', 'Where the first page view came from', null, parts(origins(), 'arrivals'));

  function sites(few) {
    const by = new Map();
    for (const r of rowsOf('pagerefs')) { const u = web(r.key), k = u ? u.host.replace(/^www\./, '') : r.key, o = by.get(k) || { name: k, value: 0, n: 0, href: null }; o.value += r.pages; o.n++; if (u && !o.href) o.href = u.href; by.set(k, o); }
    const rows = [...by.values()].sort((a, b) => b.value - a.value).slice(0, 250);
    rows.forEach((r) => { if (r.n > 1) r.sub = r.n + ' pages link here'; });
    return list({ title: 'Websites that link here', note: 'Take care with sites you do not know: some send false visits to be seen here', rows, total: sumOf('pagerefs', 'pages'), few, head: ['Address', 'Pages', 'Hits'], csv: rowsOf('pagerefs').map((r) => [r.key, r.pages, r.hits]), empty: 'No visits came from other websites.' });
  }

  /* The world in dots, darker where more views come from */
  function world(few) {
    const rows = rowsOf('domain'), known = rows.filter((r) => WORLD[country(r.key)]), total = sumOf('domain', 'pages'), max = Math.max(1, ...known.map((r) => r.pages)), by = {};
    known.forEach((r) => { by[country(r.key)] = r; });
    const cards = [];
    if (known.length) {
      const g = s('svg', { viewBox: '0 0 1000 470', class: 'm-world', role: 'img', 'aria-label': 'Map of page views. ' + known.slice(0, 5).map((r) => place(r.key) + ' ' + full.format(r.pages)).join(', ') });
      for (const c in WORLD) {
        const r = by[c], p = s('path', { d: WORLD[c].split(',').map((q) => 'M' + q + 'h0').join(''), class: r ? 'm-lit' : '', style: r ? '--v:' + Math.round(26 + 74 * Math.sqrt(r.pages / max)) + '%' : '' });
        if (r) { p.addEventListener('pointermove', (e) => showTip(e.clientX, e.clientY, place(c), [[plural(r.pages, 'page view', 'page views') + ', ' + pc(pct(r.pages, total))], [bytes(r.bytes) + ' sent']])); p.addEventListener('pointerleave', hideTip); }
        g.append(p);
      }
      cards.push(card('m-two.m-map', 'Around the world', 'Page views by country', h('span.m-scale', {}, 'Fewer', h('i'), 'More'), g));
    }
    const lost = rows.filter((r) => /^(ip|unknown|zz)$/.test(r.key)).reduce((a, r) => a + r.pages, 0);
    cards.push(list({ title: 'Countries', note: known.length ? plural(known.length, 'country', 'countries') : null, rows: rows.map((r) => ({ name: place(r.key), code: /^[a-z]{2}$/.test(r.key) && r.key !== 'ip' && r.key !== 'zz' ? country(r.key).toUpperCase() : '··', value: r.pages })), total, count: countOf('domain'), few: few || 10, head: ['Code', 'Pages', 'Hits', 'Bytes'], csv: rows.map((r) => [r.key, r.pages, r.hits, r.bytes]),
      above: total && lost / total > .5 ? h('p.m-hint', {}, 'AWStats could not tell the country of most visitors. It needs its GeoIP plugin and a country database for that.') : null }));
    return cards;
  }

  const kind = (k) => (/^(ios_iphone|ios_ipod|android|winphone|winmobile|wince|blackberry|symbian|j2me)/.test(k) || /phone/i.test(k) ? 'phone' : /ipad|tablet/i.test(k) ? 'tablet' : /^(win|mac|linux|bsd|sun|chromeos|unix|cros|aix|hp-ux|irix|os\/2)/i.test(k) ? 'computer' : 'other');
  function audience() {
    const os = rowsOf('os'), dev = { computer: 0, phone: 0, tablet: 0, other: 0 };
    os.forEach((r) => { dev[kind(r.key)] += r.hits; });
    const fam = new Map();
    for (const r of rowsOf('browser')) { const k = nameOf('browser', r.key), v = (r.key.match(/^[a-z_]+([\d.]+)$/) || [])[1], o = fam.get(k) || { name: k === 'Unknown' ? 'Unknown' : k, value: 0, v: [] }; o.value += r.hits; if (v) o.v.push(v.replace(/(\.0)+$/, '')); fam.set(k, o); }
    const br = [...fam.values()].sort((a, b) => b.value - a.value);
    br.forEach((b) => { if (b.v.length) b.sub = 'Version' + (b.v.length > 1 ? 's ' : ' ') + b.v.slice(0, 4).join(', ') + (b.v.length > 4 ? ' and ' + (b.v.length - 4) + ' more' : ''); });
    const ses = Object.fromEntries(rowsOf('session').map((r) => [r.key, r.visits])), lens = LENGTHS.map(([k, n]) => ({ name: n, value: ses[k] || 0 }));
    const who = rowsOf('visitor'), logins = rowsOf('login');
    return [...world(), 
      card('', 'Devices', 'By requests', null, parts([{ name: 'Computers', value: dev.computer, color: 'var(--s1)' }, { name: 'Phones and Android', value: dev.phone, color: 'var(--s2)' }, { name: 'iPads and tablets', value: dev.tablet, color: 'var(--s3)' }, { name: 'Unknown', value: dev.other, color: 'var(--m-past)' }], 'requests')),
      list({ title: 'Browsers', note: 'By requests', rows: br, total: sumOf('browser', 'hits'), few: 6 }),
      list({ title: 'Systems', note: 'By requests', rows: os.map((r) => ({ name: nameOf('os', r.key), value: r.hits })), total: sumOf('os', 'hits'), few: 6 }),
      list({ title: 'Length of visit', note: 'From the first page to the last', rows: ses && lens.some((l) => l.value) ? lens : [], total: sumOf('session', 'visits'), few: 7 }),
      list({ cls: 'm-two', title: 'Most active visitors', note: plural(countOf('visitor'), 'address', 'addresses') + ' in this period', rows: who.map((r) => ({ name: r.key, value: r.pages, sub: when(r.last) ? 'Last seen ' + when(r.last) : null, more: [bytes(r.bytes)] })), total: sumOf('visitor', 'pages'), count: countOf('visitor'), head: ['Address', 'Pages', 'Hits', 'Bytes', 'Last seen'], csv: who.map((r) => [r.key, r.pages, r.hits, r.bytes, r.last]) }),
      logins.length ? list({ title: 'Signed-in people', rows: logins.map((r) => ({ name: r.key, value: r.pages })), total: sumOf('login', 'pages') }) : null];
  }
  function content() {
    const down = rowsOf('downloads'), types = rowsOf('filetypes');
    const big = pages(14); big.classList.add('m-two');
    return [big,
      list({ title: 'Kinds of file', note: 'By data sent', rows: types.slice().sort((a, b) => b.bytes - a.bytes).map((r) => ({ name: r.key === 'Unknown' ? 'Unknown' : '.' + r.key, value: r.bytes, text: bytes(r.bytes) })), total: sumOf('filetypes', 'bytes'), few: 10, head: ['Type', 'Bytes'] }),
      list({ cls: 'm-two', title: 'Downloads', note: 'Files such as PDF and ZIP', rows: down.map((r) => Object.assign(pageRow(r, r.hits), { more: [bytes(r.bytes)] })), total: sumOf('downloads', 'hits'), head: ['File', 'Downloads', 'Bytes'], csv: down.map((r) => [r.key, r.hits, r.bytes]), empty: 'No files were downloaded.' })];
  }
  function from() {
    const se = rowsOf('sereferrals'), sw = rowsOf('searchwords');
    return [sources(), sites(12),
      list({ title: 'Search engines', rows: se.map((r) => ({ name: nameOf('sereferrals', r.key).replace(/^(\S+) : .*$/, '$1').replace(/^Google \.com$/, 'Google'), value: r.pages })), total: sumOf('sereferrals', 'pages'), empty: 'No visits came from search engines.' }),
      list({ cls: 'm-two', title: 'Searches', note: 'Google and most others no longer say what was searched for, so this is a small part', rows: sw.map((r) => ({ name: readable(r.key.replace(/\+/g, ' ')), value: r.count })), total: sumOf('searchwords', 'count'), empty: 'No search words were passed on.' })];
  }
  function health() {
    const mine = isYear() ? D.months.filter((x) => x.startsWith(D.period)).map((x) => D.totals[x]) : [D.totals[D.period]], add = (k) => mine.reduce((a, t) => a + (t[k] || 0), 0);
    const er = rowsOf('errors'), bots = rowsOf('robot'), failed = rowsOf('failed'), worms = rowsOf('worms'), viewed = add('hits'), other = add('nv_hits');
    return [card('', 'People and machines', 'All requests to the site', null, parts([{ name: 'People', value: viewed, color: 'var(--s1)' }, { name: 'Robots, errors and others', value: other, color: 'var(--m-past)' }], 'requests')),
      list({ title: 'Problems', note: 'Requests that did not end well', rows: er.map((r) => ({ name: CODES[r.key] || 'Code ' + r.key, code: r.key, value: r.hits })), total: sumOf('errors', 'hits'), empty: 'No problems were recorded. That is good news.' }),
      list({ title: 'Robots', note: 'Search engines and other programs', rows: bots.map((r) => ({ name: nameOf('robot', r.key), value: r.hits, sub: when(r.last) ? 'Last seen ' + when(r.last) : null })), total: sumOf('robot', 'hits'), empty: 'No robots were recognized.', head: ['Robot', 'Hits'] }),
      list({ cls: 'm-wide', title: 'Pages that failed', note: 'Fix a link, or send the old address to a new page', rows: failed.map((r) => { const i = r.key.indexOf(' '), f = web(r.from); return { name: readable(r.key.slice(i + 1)), code: r.key.slice(0, i), value: r.hits, sub: f ? 'Linked from ' + f.host + readable(f.pathname) : null }; }), total: sumOf('failed', 'hits'), count: countOf('failed'), few: 12, share: false, head: ['Code and address', 'Hits', 'Linked from'], csv: failed.map((r) => [r.key, r.hits, r.from]), empty: 'Every page that was asked for was found.' }),
      worms.length ? list({ title: 'Attacks by worms', rows: worms.map((r) => ({ name: r.key, value: r.hits })) }) : null];
  }
  function overview(c) {
    const w = world(8);
    const big = pages(12);
    big.classList.add('m-two');
    return [trend(c), ...rhythm(), big, h('div.m-stack', {}, sources(), sites(5)), ...w];
  }

  function draw(quiet) {
    if (!D.months.length) {
      el.replaceChildren(top(), h('div.m-card.m-start', {}, h('i'), h('h3', {}, 'No visits recorded yet'), h('p', {}, 'AWStats has not read the logs of this site. It does so on a schedule, or you can start it now.'), refreshButton()));
      return;
    }
    const c = compare(), views = { overview: () => overview(c), audience, content, sources: from, health };
    const go = (k) => { tab = k; try { sessionStorage.setItem('m-stats-tab', k); } catch (e) { /* private window */ } draw(true); const b = el.querySelector('[role=tab][aria-selected=true]'); if (b) b.focus(); };
    const tabs = h('div.m-tabs2', { role: 'tablist', 'aria-label': 'Parts of the report', onkeydown: (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return; const i = TABS.findIndex((t) => t[0] === tab); go(TABS[(i + k + TABS.length) % TABS.length][0]); } }, ...TABS.map(([k, n]) => h('button', { type: 'button', role: 'tab', id: 'm-tab-' + k, 'aria-controls': 'm-panel', 'aria-selected': String(tab === k), tabindex: tab === k ? '0' : '-1', onclick: () => go(k) }, n)));
    el.classList.toggle('m-still', !!quiet);
    el.replaceChildren(top(), tiles(c), tabs, h('div.m-cards', { id: 'm-panel', role: 'tabpanel', 'aria-labelledby': 'm-tab-' + tab }, ...views[tab]().filter(Boolean)),
      h('p.m-foot', {}, 'Counted by AWStats from the web server’s logs. ' + (isYear() && D.trimmed ? 'Visitors of the year are added up month by month, so people who came in several months count more than once. ' : ''), classic(D.domain)));
    const on = tabs.querySelector('[aria-selected=true]');
    if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = on.offsetLeft - (tabs.clientWidth - on.offsetWidth) / 2;
  }

  async function load(period) {
    const mine = el, n = ++asked;
    mine.classList.add('m-wait');
    let data;
    try {
      const r = await fetch(base + 'view.cgi?config=' + encodeURIComponent(mine.dataset.config) + '&format=json' + (period ? '&period=' + encodeURIComponent(period) : ''), { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      data = await r.json();
    } catch (e) { data = { error: 'The report could not be loaded.' }; }
    if (n !== asked || !mine.isConnected) return;
    mine.classList.remove('m-wait');
    hideTip();
    if (data.error) { mine.replaceChildren(h('div.m-card.m-start', {}, h('i'), h('h3', {}, 'The report could not be shown'), h('p', {}, data.error), classic(mine.dataset.config))); return; }
    D = data;
    if (!D.period) D.period = D.now.slice(0, 6);
    D.lists = D.lists || {};
    draw();
  }

  window.MeridianStats = (e, H, SVG) => {
    h = H; s = SVG; el = e; base = e.dataset.base;
    try { const t = sessionStorage.getItem('m-stats-tab'); if (TABS.some((x) => x[0] === t)) tab = t; } catch (x) { /* private window */ }
    el.replaceChildren(h('div.m-kpis.m-ghost', {}, ...[0, 1, 2, 3, 4].map(() => h('div.m-kpi'))), h('div.m-card.m-ghost', { style: 'height:340px' }));
    load();
  };

  /* Dots of land for each country: "x y,x y" on a map of 1000 by 470 */
  const WORLD =
    {"ad":"504 138","ae":"644 197","af":"678 153,665 161,674 161,682 161,661 168,670 168,678 168,665 175,674 175","ag":"333 218","ai":"330 215","al":"551 142","am":"615 146","ao":"544 299,552 299,539 306,548 306,556 306,544 314,552 314,560 314,539 321,548 321,556 321,544 328,552 328,560 328","ar":"321 350,329 350,338 350,325 357,334 357,342 357,321 364,329 364,338 364,346 364,317 372,325 372,334 372,342 372,321 379,329 379,338 379,346 379,325 386,334 386,342 386,350 386,321 394,329 394,338 394,346 394,325 401,334 401,342 401,321 408,329 408,338 408,325 415,334 415,329 423,325 430,334 430,329 437,342 444","as":"36 318","at":"535 124","au":"863 314,871 314,888 314,842 321,850 321,859 321,867 321,892 321,838 328,846 328,854 328,863 328,871 328,888 328,833 335,842 335,850 335,859 335,867 335,875 335,884 335,892 335,812 343,821 343,829 343,838 343,846 343,854 343,863 343,871 343,880 343,888 343,896 343,808 350,817 350,825 350,833 350,842 350,850 350,859 350,867 350,875 350,884 350,892 350,901 350,804 357,812 357,821 357,829 357,838 357,846 357,854 357,863 357,871 357,880 357,888 357,896 357,905 357,808 364,817 364,825 364,833 364,842 364,850 364,859 364,867 364,875 364,884 364,892 364,901 364,804 372,812 372,821 372,829 372,838 372,846 372,854 372,863 372,871 372,880 372,888 372,896 372,808 379,817 379,850 379,859 379,867 379,875 379,884 379,892 379,863 386,871 386,880 386,859 394,867 394,875 394,867 408","aw":"309 233","ax":"545 84","az":"623 146","ba":"544 132","bb":"338 231","bd":"737 197","be":"511 112","bf":"489 234,497 234,506 234","bg":"560 139,569 139","bh":"634 190","bi":"582 284","bj":"506 248","bl":"330 216","bm":"331 170","bn":"815 259","bo":"321 306,317 314,325 314,313 321,321 321,329 321,317 328,325 328,334 328,342 328,321 335,329 335,325 343","br":"329 263,317 270,325 270,334 270,342 270,350 270,359 270,313 277,321 277,329 277,338 277,346 277,355 277,363 277,371 277,317 284,325 284,334 284,342 284,350 284,359 284,367 284,376 284,384 284,392 284,304 292,313 292,321 292,329 292,338 292,346 292,355 292,363 292,371 292,380 292,388 292,397 292,300 299,308 299,317 299,325 299,334 299,342 299,350 299,359 299,367 299,376 299,384 299,392 299,401 299,313 306,329 306,338 306,346 306,355 306,363 306,371 306,380 306,388 306,397 306,334 314,342 314,350 314,359 314,367 314,376 314,384 314,392 314,338 321,346 321,355 321,363 321,371 321,380 321,388 321,350 328,359 328,367 328,376 328,384 328,392 328,346 335,355 335,363 335,371 335,380 335,388 335,350 343,359 343,367 343,376 343,384 343,363 350,371 350,359 357,367 357,355 364,363 364,359 372,367 372","bs":"296 196","bt":"739 186","bw":"565 335,560 343,569 343,577 343,556 350,565 350","by":"556 103,565 103,573 103","bz":"260 218","ca":"329 30,338 30,346 30,363 30,371 30,317 37,334 37,342 37,350 37,279 44,329 44,338 44,250 52,266 52,275 52,283 52,300 52,334 52,342 52,212 59,220 59,229 59,237 59,245 59,271 59,287 59,296 59,304 59,329 59,346 59,355 59,199 66,208 66,216 66,224 66,233 66,241 66,250 66,258 66,266 66,275 66,283 66,292 66,300 66,308 66,350 66,359 66,367 66,195 73,203 73,212 73,220 73,229 73,237 73,245 73,254 73,262 73,271 73,279 73,287 73,296 73,313 73,321 73,346 73,355 73,191 81,199 81,208 81,216 81,224 81,233 81,241 81,250 81,258 81,266 81,275 81,283 81,334 81,203 88,212 88,220 88,229 88,237 88,245 88,254 88,262 88,271 88,279 88,287 88,329 88,338 88,355 88,199 95,208 95,216 95,224 95,233 95,241 95,250 95,258 95,266 95,275 95,283 95,292 95,317 95,325 95,334 95,342 95,350 95,195 103,203 103,212 103,220 103,229 103,237 103,245 103,254 103,262 103,271 103,279 103,287 103,296 103,304 103,321 103,329 103,338 103,346 103,355 103,363 103,199 110,208 110,216 110,224 110,233 110,241 110,250 110,258 110,266 110,275 110,283 110,292 110,300 110,317 110,325 110,334 110,342 110,350 110,359 110,367 110,203 117,212 117,220 117,229 117,237 117,245 117,254 117,262 117,279 117,287 117,296 117,304 117,313 117,321 117,329 117,363 117,300 124,308 124,317 124,325 124,304 132,338 132,292 139","cd":"556 263,565 263,573 263,581 263,552 270,560 270,569 270,577 270,548 277,556 277,565 277,573 277,552 284,560 284,569 284,577 284,539 292,548 292,556 292,565 292,573 292,560 299,569 299,577 299,565 306,573 306","cf":"560 241,548 248,556 248,565 248,544 255,552 255,560 255,569 255","cg":"548 263,544 270,535 284,544 284","ch":"518 124","ci":"485 241,481 248,489 248,485 255","ck":"71 340","cl":"313 335,317 343,313 350,317 357,313 364,317 386,313 394,317 401,317 415,321 423,334 444","cm":"539 234,539 248,527 255,535 255,531 263,539 263","cn":"787 110,796 110,783 117,791 117,800 117,808 117,703 124,712 124,720 124,796 124,804 124,812 124,821 124,707 132,716 132,724 132,733 132,783 132,791 132,800 132,808 132,817 132,825 132,703 139,712 139,720 139,728 139,737 139,745 139,754 139,770 139,779 139,787 139,796 139,804 139,812 139,821 139,691 146,699 146,707 146,716 146,724 146,733 146,741 146,749 146,758 146,766 146,775 146,783 146,791 146,800 146,808 146,695 153,703 153,712 153,720 153,728 153,737 153,745 153,754 153,762 153,770 153,779 153,787 153,796 153,804 153,812 153,707 161,716 161,724 161,733 161,741 161,749 161,758 161,766 161,775 161,783 161,791 161,800 161,712 168,720 168,728 168,737 168,745 168,754 168,762 168,770 168,779 168,787 168,796 168,804 168,812 168,716 175,724 175,733 175,741 175,749 175,758 175,766 175,775 175,783 175,791 175,800 175,808 175,817 175,728 183,737 183,745 183,762 183,770 183,779 183,787 183,796 183,804 183,812 183,821 183,766 190,775 190,783 190,791 190,800 190,808 190,817 190,770 197,779 197,787 197,796 197,804 197,812 197,796 212","co":"300 241,296 248,292 255,300 255,308 255,296 263,304 263,313 263,292 270,300 270,308 270,304 277,308 284","cr":"266 241","cu":"287 204","cv":"435 222","cw":"312 234","cy":"585 162","cz":"539 117","de":"523 103,531 103,518 110,527 110,535 110,523 117,531 117","dj":"616 236","dk":"523 96","dm":"333 224","do":"308 212","dz":"497 161,506 161,514 161,502 168,510 168,518 168,489 175,497 175,506 175,514 175,523 175,485 183,493 183,502 183,510 183,518 183,489 190,497 190,506 190,514 190,523 190,493 197,502 197,510 197,518 197,527 197,506 204,514 204,523 204,510 212","ec":"283 270,279 277,287 277,283 284","ee":"556 88","eg":"573 175,581 175,590 175,569 183,577 183,586 183,573 190,581 190,590 190,569 197,577 197,586 197,594 197","eh":"472 190,464 204","er":"602 226,611 226","es":"485 139,493 139,502 139,489 146,497 146,485 153,493 153","et":"598 234,607 234,615 234,594 241,602 241,611 241,598 248,607 248,615 248,623 248,602 255,611 255,619 255","fi":"556 59,552 66,560 66,556 73,565 73,552 81,560 81","fj":"983 328","fk":"359 437","fm":"920 249","fo":"485 78","fr":"497 117,506 117,514 117,502 124,510 124,497 132,506 132,514 132,355 263","ga":"527 270,535 270,531 277,539 277","gb":"493 95,497 103","gd":"332 235","ge":"611 139","gg":"494 116","gh":"493 241,497 248,493 255","gl":"388 30,397 30,405 30,413 30,422 30,430 30,439 30,447 30,455 30,464 30,472 30,367 37,376 37,384 37,392 37,401 37,409 37,418 37,426 37,434 37,443 37,451 37,460 37,388 44,397 44,405 44,413 44,422 44,430 44,439 44,447 44,455 44,392 52,401 52,409 52,418 52,426 52,434 52,443 52,451 52,397 59,405 59,413 59,422 59,430 59,439 59,447 59,392 66,401 66,409 66,418 66,426 66,388 73,397 73,405 73,392 81,401 81","gm":"458 230","gn":"464 234,468 241,476 241","gq":"528 268","gr":"556 146,565 161","gs":"415 445","gt":"254 219","gu":"894 230","gw":"459 235","gy":"338 248,334 255,342 255,338 263","hk":"806 202","hm":"673 441","hn":"258 226,266 226","hr":"539 132","ht":"304 213","hu":"544 124,552 124","id":"762 255,779 270,787 270,812 270,821 270,783 277,808 277,817 277,833 277,867 277,787 284,829 284,871 284,880 284,884 292,804 299,812 299,880 299","ie":"481 103","il":"592 173","im":"489 101","in":"695 168,703 168,699 175,707 175,695 183,703 183,712 183,754 183,691 190,699 190,707 190,716 190,724 190,733 190,741 190,749 190,686 197,695 197,703 197,712 197,720 197,728 197,745 197,691 204,699 204,707 204,716 204,724 204,733 204,703 212,712 212,720 212,728 212,699 219,707 219,716 219,703 226,712 226,707 234,716 234,712 241","io":"698 296","iq":"607 161,615 161,602 168,611 168,619 168,615 175,623 175","ir":"619 153,644 153,623 161,632 161,640 161,649 161,657 161,628 168,636 168,644 168,653 168,632 175,640 175,649 175,657 175,636 183,644 183,653 183,661 183,657 190","is":"451 66,455 73","it":"527 124,523 132,535 139,523 146,535 153","je":"495 117","jm":"291 215","jo":"598 175","jp":"859 146,850 161,859 161,838 168,846 168","ke":"598 263,607 263,602 270,611 270,598 277,607 277","kg":"686 139,695 139,682 146","kh":"783 234,791 234","ki":"39 270","km":"619 311","kn":"330 218","kp":"817 146","kr":"829 153,833 161","kw":"625 180","ky":"282 211","kz":"649 103,657 103,665 103,653 110,661 110,670 110,678 110,686 110,615 117,623 117,632 117,640 117,649 117,657 117,665 117,674 117,682 117,691 117,699 117,707 117,619 124,636 124,644 124,653 124,661 124,670 124,678 124,686 124,695 124,632 132,657 132,665 132,674 132,682 132,691 132,699 132,670 139","la":"775 204,779 212,787 226","lb":"593 165","lc":"334 229","li":"523 123","lk":"721 249","lr":"472 248,476 255","ls":"574 367","lt":"552 95","lu":"515 115","lv":"560 95","ly":"531 175,539 175,548 175,556 175,565 175,527 183,535 183,544 183,552 183,560 183,531 190,539 190,548 190,556 190,565 190,535 197,544 197,552 197,560 197,556 204,565 204","ma":"485 168,493 168,481 175,476 183,464 190,460 197,455 204","mc":"518 134","md":"570 123","me":"548 137","mf":"330 215","mg":"632 321,619 328,628 328,623 335,619 343,628 343,623 350","mh":"966 251","mk":"554 140","ml":"485 197,489 204,497 204,485 212,493 212,502 212,489 219,497 219,506 219,468 226,476 226,485 226,493 226,472 234,481 234","mm":"758 190,754 197,762 197,749 204,758 204,766 204,754 212,762 212,758 219,766 219","mn":"737 110,716 117,724 117,733 117,741 117,749 117,758 117,766 117,775 117,728 124,737 124,745 124,754 124,762 124,770 124,779 124,787 124,741 132,749 132,758 132,766 132,775 132,762 139","mo":"804 202","mp":"895 223","mr":"481 190,468 197,476 197,472 204,481 204,460 212,468 212,476 212,464 219,472 219,481 219","ms":"332 220","mt":"537 159","mu":"655 337","mv":"701 261","mw":"593 315","mx":"212 175,220 175,199 183,208 183,216 183,224 183,233 183,203 190,212 190,220 190,229 190,237 190,216 197,224 197,233 197,220 204,229 204,237 204,224 212,233 212,258 212,229 219,237 219,245 219,250 226","my":"779 255,821 255,783 263,817 263,804 270","mz":"594 314,602 314,590 321,598 321,607 321,594 328,602 328,590 335,586 343,594 343,590 350,586 357","na":"535 328,539 335,548 335,556 335,544 343,552 343,539 350,548 350,544 357,552 357,548 364","nc":"947 343","ne":"531 204,539 204,518 212,527 212,535 212,514 219,523 219,531 219,539 219,502 226,510 226,518 226,527 226,535 226","nf":"942 366","ng":"514 234,523 234,531 234,510 241,518 241,527 241,535 241,514 248,523 248,531 248,518 255","ni":"271 234","nl":"510 110","no":"544 37,539 59,548 59,523 73,518 81,527 81,514 88","np":"720 183","nr":"958 275","nu":"42 334","nz":"951 394,947 401,934 408,922 415","om":"653 197,657 204,644 212,653 212,649 219","pa":"279 248,287 248","pe":"296 277,292 284,300 284,279 292,287 292,296 292,292 299,287 306,296 306,304 306,292 314,300 314,308 314,296 321,304 321,308 328","pf":"107 320","pg":"888 284,892 292,901 292,909 292,888 299,905 299","ph":"829 226,838 241,842 248","pk":"691 161,686 168,682 175,691 175,670 183,678 183,686 183,665 190,674 190,682 190","pl":"539 103,548 103,544 110,552 110","pm":"362 124","pn":"158 351","pr":"320 215","ps":"592 171","pt":"481 146","pw":"868 250","py":"338 335,334 343,342 343,346 350,355 350,350 357","qa":"636 192","ro":"560 124,569 124,556 132,565 132","rs":"548 132","ru":"674 30,615 44,674 44,682 44,691 44,699 44,707 44,716 44,611 52,644 52,653 52,661 52,670 52,678 52,686 52,695 52,703 52,712 52,720 52,728 52,737 52,745 52,754 52,787 52,565 59,573 59,632 59,649 59,665 59,674 59,682 59,691 59,699 59,707 59,716 59,724 59,733 59,741 59,749 59,758 59,766 59,775 59,783 59,791 59,800 59,808 59,817 59,825 59,833 59,842 59,850 59,859 59,867 59,124 66,132 66,569 66,577 66,586 66,602 66,611 66,619 66,628 66,636 66,644 66,661 66,670 66,678 66,686 66,695 66,703 66,712 66,720 66,728 66,737 66,745 66,754 66,762 66,770 66,779 66,787 66,796 66,804 66,812 66,821 66,829 66,838 66,846 66,854 66,863 66,871 66,880 66,573 73,581 73,590 73,598 73,607 73,615 73,623 73,632 73,640 73,649 73,657 73,665 73,674 73,682 73,691 73,699 73,707 73,716 73,724 73,733 73,741 73,749 73,758 73,766 73,775 73,783 73,791 73,800 73,808 73,817 73,825 73,833 73,842 73,850 73,859 73,867 73,875 73,884 73,569 81,577 81,586 81,594 81,602 81,611 81,619 81,628 81,636 81,644 81,653 81,661 81,670 81,678 81,686 81,695 81,703 81,712 81,720 81,728 81,737 81,745 81,754 81,762 81,770 81,779 81,787 81,796 81,804 81,812 81,821 81,829 81,838 81,846 81,871 81,880 81,565 88,573 88,581 88,590 88,598 88,607 88,615 88,623 88,632 88,640 88,649 88,657 88,665 88,674 88,682 88,691 88,699 88,707 88,716 88,724 88,733 88,741 88,749 88,758 88,766 88,775 88,783 88,791 88,800 88,808 88,817 88,867 88,569 95,577 95,586 95,594 95,602 95,611 95,619 95,628 95,636 95,644 95,653 95,661 95,670 95,678 95,686 95,695 95,703 95,712 95,720 95,728 95,737 95,745 95,754 95,762 95,770 95,779 95,787 95,796 95,804 95,812 95,863 95,871 95,581 103,590 103,598 103,607 103,615 103,623 103,632 103,640 103,674 103,682 103,691 103,699 103,707 103,716 103,724 103,733 103,741 103,749 103,758 103,766 103,775 103,783 103,791 103,800 103,808 103,817 103,825 103,867 103,586 110,594 110,602 110,611 110,619 110,628 110,636 110,644 110,695 110,703 110,712 110,720 110,728 110,745 110,754 110,762 110,770 110,779 110,804 110,812 110,821 110,829 110,598 117,607 117,817 117,825 117,833 117,602 124,611 124,829 124,838 124,598 132,607 132,615 132,833 132,619 139","rw":"582 279","sa":"607 175,594 183,602 183,611 183,619 183,628 183,598 190,607 190,615 190,623 190,632 190,611 197,619 197,628 197,636 197,607 204,615 204,623 204,632 204,640 204,649 204,611 212,619 212,628 212,636 212","sb":"943 306","sc":"652 288","sd":"573 204,581 204,590 204,598 204,569 212,577 212,586 212,594 212,573 219,581 219,590 219,598 219,569 226,577 226,586 226,594 226,565 234,573 234,581 234,590 234,577 241,586 241","se":"535 66,544 66,531 73,539 73,535 81,531 88,535 95","sg":"785 269","sh":"474 312","si":"536 126","sk":"548 117","sl":"468 246","sm":"531 133","sn":"460 226,455 234","so":"636 241,632 248,628 255,615 263,623 263,619 270","sr":"350 255,346 263","ss":"569 241,573 248,581 248,590 248,577 255,586 255,594 255","st":"518 272","sv":"258 229","sx":"330 216","sy":"598 161,594 168","sz":"584 358","tc":"307 204","td":"548 204,544 212,552 212,560 212,548 219,556 219,565 219,544 226,552 226,560 226,548 234,556 234,544 241,552 241","tf":"670 430","tg":"502 241","th":"770 212,775 219,783 219,770 226,779 226,770 241,775 248","tj":"686 153","tl":"844 301","tm":"636 139,644 139,640 146,649 146,657 146,653 153,661 153,670 153","tn":"523 161,527 168","to":"30 338","tr":"573 146,581 146,590 146,598 146,607 146,577 153,586 153,594 153,602 153,611 153","tt":"333 240","tw":"823 197","tz":"590 277,586 284,594 284,602 284,581 292,590 292,598 292,586 299,594 299,602 299,598 306,607 306","ua":"560 110,569 110,577 110,556 117,565 117,573 117,581 117,590 117,586 124","ug":"590 263,586 270,594 270,581 277","us":"161 59,170 59,178 59,187 59,195 59,203 59,149 66,166 66,174 66,182 66,191 66,153 73,161 73,170 73,178 73,187 73,140 81,149 81,157 81,174 81,182 81,145 88,195 88,132 95,271 117,199 124,208 124,216 124,224 124,233 124,241 124,250 124,258 124,266 124,275 124,283 124,292 124,334 124,195 132,203 132,212 132,220 132,229 132,237 132,245 132,254 132,262 132,271 132,279 132,287 132,296 132,313 132,321 132,191 139,199 139,208 139,216 139,224 139,233 139,241 139,250 139,258 139,266 139,275 139,283 139,300 139,308 139,317 139,187 146,195 146,203 146,212 146,220 146,229 146,237 146,245 146,254 146,262 146,271 146,279 146,287 146,296 146,304 146,191 153,199 153,208 153,216 153,224 153,233 153,241 153,250 153,258 153,266 153,275 153,283 153,292 153,300 153,195 161,203 161,212 161,220 161,229 161,237 161,245 161,254 161,262 161,271 161,279 161,287 161,296 161,199 168,208 168,216 168,224 168,233 168,241 168,250 168,258 168,266 168,275 168,283 168,292 168,229 175,237 175,245 175,254 175,262 175,271 175,279 175,241 183,283 183","uy":"350 372,355 379","uz":"640 132,649 132,653 139,661 139,678 139,665 146,674 146","va":"531 140","vc":"333 231","ve":"308 241,317 241,325 241,304 248,313 248,321 248,329 248,317 255,325 255,321 263","vg":"326 214","vi":"325 216","vn":"783 204,796 226,787 241","vu":"955 325","wf":"18 317","ws":"32 317","xk":"552 139","ye":"623 219,632 219,640 219,619 226,628 226","za":"573 350,581 350,560 357,569 357,577 357,556 364,565 364,573 364,581 364,552 372,560 372,569 372,577 372,548 379,556 379,565 379","zm":"581 306,590 306,569 314,577 314,586 314,565 321,573 321,581 321,569 328","zw":"577 328,586 328,573 335,581 335"};
})();
