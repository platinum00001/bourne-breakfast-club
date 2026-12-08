/* Bourne Breakfast Club: renders the site from /content/*.json (edited via Sveltia CMS at /admin). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function get(n) { return fetch('content/' + n + '.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(n); return r.json(); }); }

  var ready = Promise.all([get('settings'), get('hours'), get('menu'), get('specials'), get('ask-kb')]).then(function (a) {
    return { settings: a[0], hours: a[1], menu: a[2], specials: a[3], kb: a[4] };
  });

  /* ---- time helpers ---- */
  function fmt(t) { // "07:00" -> "7:00 AM"
    if (!t) return '';
    var p = t.split(':'), h = +p[0], m = p[1], ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12; return h + ':' + m + ' ' + ap;
  }
  function nowIn(tz) {
    var parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
    return { day: o.weekday, mins: (+o.hour % 24) * 60 + (+o.minute) };
  }
  function toMin(t) { var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
  function openStatus(hours) {
    var tz = hours.timezone || 'America/New_York', n = nowIn(tz), days = hours.days;
    var idx = days.findIndex(function (d) { return d.day === n.day; }); if (idx < 0) return null;
    var t = days[idx];
    if (!t.closed && t.open && n.mins >= toMin(t.open) && n.mins < toMin(t.close)) {
      return { open: true, today: t, text: 'Open now until ' + fmt(t.close) };
    }
    if (!t.closed && t.open && n.mins < toMin(t.open)) return { open: false, today: t, text: 'Opens today at ' + fmt(t.open) };
    for (var i = 1; i <= 7; i++) {
      var d = days[(idx + i) % 7];
      if (!d.closed && d.open) return { open: false, today: t, text: 'Closed now. Opens ' + (i === 1 ? 'tomorrow' : d.day) + ' at ' + fmt(d.open) };
    }
    return { open: false, today: t, text: 'Closed' };
  }

  window.BBC = { ready: ready, esc: esc, fmt: fmt, openStatus: openStatus, $: $, $$: $$ };

  /* ---- renderers ---- */
  function renderMenu(menu) {
    $('#menuNote').textContent = menu.note || '';
    $('#menuTabs').innerHTML = menu.sections.map(function (s) { return '<a href="#' + esc(s.id) + '">' + esc(s.title) + '</a>'; }).join('');
    $('#menuMount').innerHTML = menu.sections.map(function (s) {
      return '<div class="msec" id="' + esc(s.id) + '"><h3>' + esc(s.title) + '</h3>' + (s.blurb ? '<p class="blurb">' + esc(s.blurb) + '</p>' : '') +
        '<div class="cards">' + s.items.map(function (it) {
          var tags = (it.tags || []).map(function (t) { return '<span class="tag ' + esc(t) + '">' + (t === 'gf' ? 'Gluten-free' : t === 'popular' ? 'Popular' : esc(t)) + '</span>'; }).join('');
          return '<article class="card">' + (it.image ? '<img src="' + esc(it.image) + '" alt="' + esc(it.name) + ' (illustration)" loading="lazy" width="900" height="675">' : '') +
            '<div class="body"><div class="tagrow">' + tags + '</div><h4>' + esc(it.name) + '</h4><p>' + esc(it.desc || '') + '</p><span class="price">See in store</span></div></article>';
        }).join('') + '</div></div>';
    }).join('');
  }
  function renderSpecials(sp) {
    $('#specialsHead').textContent = sp.heading || 'Daily Specials';
    $('#specialsIntro').textContent = sp.intro || '';
    $('#specialsMount').innerHTML = (sp.items || []).map(function (i) { return '<article class="card"><div class="body"><h4>' + esc(i.title) + '</h4><p>' + esc(i.text) + '</p></div></article>'; }).join('');
  }
  function renderHours(h) {
    var st = openStatus(h), today = st && st.today && st.today.day;
    $('#hoursTable tbody').innerHTML = h.days.map(function (d) {
      return '<tr' + (d.day === today ? ' class="today"' : '') + '><th scope="row">' + esc(d.day) + '</th><td>' + (d.closed ? '<span class="closed">Closed</span>' : esc(fmt(d.open) + ' – ' + fmt(d.close))) + '</td></tr>';
    }).join('');
    $('#hoursNote').textContent = (h.note || '');
    if (st) { var p = $('#openPill'); p.hidden = false; p.classList.add(st.open ? 'is-open' : 'is-closed'); $('#openText').textContent = st.text; }
  }
  function applySettings(s) {
    $$('[data-fb]').forEach(function (a) { if (s.facebookUrl) a.href = s.facebookUrl; });
    $$('[data-dd]').forEach(function (a) { if (s.doordashUrl) a.href = s.doordashUrl; });
    $$('[data-tel]').forEach(function (a) { a.href = 'tel:' + s.tel; });
    var sq = (s.squareOnlineUrl || '').trim();
    if (sq) { /* ONE config value (content/settings.json -> squareOnlineUrl) turns the Square buttons on */
      $$('[data-sq]').forEach(function (a) { a.href = sq; a.target = '_blank'; a.rel = 'noopener'; a.removeAttribute('aria-disabled'); });
      var so = $('#sqSoon'); if (so) so.hidden = true;
      var tx = $('#sqText'); if (tx) tx.textContent = 'Order straight from us for pickup or delivery.';
    }
    var r = s.rewards || {};
    if (r.stampCard) $('#rwStamp').textContent = r.stampCard;
    if (r.discount) $('#rwDisc').textContent = r.discount;
    var st = $('#rewards .stamps'); if (st) { var h = ''; for (var i = 1; i <= 11; i++) h += '<span' + (i === 11 ? ' class="free" title="Free meal"' : '') + '>' + (i === 11 ? 'FREE' : i) + '</span>'; st.innerHTML = h; }
    var y = $('#yr'); if (y) y.textContent = new Date().getFullYear();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = $('.menu-btn'), nav = $('#nav');
    if (btn) {
      btn.addEventListener('click', function () { var o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
      $$('#nav a').forEach(function (a) { a.addEventListener('click', function () { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }); });
    }
    ready.then(function (d) {
      applySettings(d.settings);
      if ($('#menuMount')) renderMenu(d.menu);
      if ($('#specialsMount')) renderSpecials(d.specials);
      if ($('#hoursTable')) renderHours(d.hours);
      if (window.AskUs && !document.body.classList.contains('ask-page')) window.AskUs.fab();
    }).catch(function (e) { console.warn('content load failed', e); });
  });
})();
