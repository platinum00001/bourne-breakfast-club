/* "Ask Us" helper for Bourne Breakfast Club. Runs fully in the browser (no backend).
   Answers come from content/ask-kb.json (FAQ intents) plus the live menu/hours/specials JSON.
   Voice input: Web Speech API SpeechRecognition (falls back to typing). Spoken answers: speechSynthesis. */
(function () {
  'use strict';
  var STOP = 'a an the of on in at to for and or is are am be do does did you your we our i me my it its this that what whats which who how can could would will should please tell any there have has with from by as so if just like want about some get got'.split(' ');
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });
  var GENERIC = { breakfast: 1, lunch: 1, homemade: 1, house: 1, special: 1, sandwich: 1, egg: 1, eggs: 1 };

  function norm(s) { return String(s || '').toLowerCase().replace(/[’'`]/g, '').replace(/&/g, ' and ').replace(/%/g, ' percent ').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stem(w) { if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y'; if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1); return w; }
  function toks(s, keep) { return norm(s).split(' ').filter(function (w) { return w && (keep || !STOPSET[w]); }).map(stem); }
  function lev(a, b) { if (a === b) return 0; var m = a.length, n = b.length, d = [], i, j; for (i = 0; i <= m; i++) d[i] = [i]; for (j = 0; j <= n; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
  function wordEq(q, t) { if (q === t) return true; var L = Math.max(q.length, t.length); return (L >= 5 && lev(q, t) <= 1) || (L >= 9 && lev(q, t) <= 2); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function create(D) {
    var S = D.settings, H = D.hours, M = D.menu, SP = D.specials, KB = D.kb;
    var BBC = window.BBC;
    var addr = S.street + ', ' + S.city + ', ' + S.state + ' ' + S.zip;
    var phoneSpoken = S.phone.replace(/[()]/g, '').replace(/[\s-]+/g, ' ').replace(/(\d)/g, '$1 ').replace(/\s+/g, ' ').trim();
    var dirUrl = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(addr);

    function hoursList() {
      return '<ul class="ans-list">' + H.days.map(function (d) { return '<li>' + esc(d.day) + ': ' + (d.closed ? 'Closed' : esc(BBC.fmt(d.open) + ' – ' + BBC.fmt(d.close))) + '</li>'; }).join('') + '</ul>';
    }
    function todayLine(spoken) {
      var st = BBC.openStatus(H); if (!st) return '';
      var t = st.today;
      var base = t.closed ? 'We are closed today (' + t.day + ').' : 'Today (' + t.day + ') we are open ' + BBC.fmt(t.open) + ' to ' + BBC.fmt(t.close) + '.';
      return spoken ? base + ' ' + st.text + '.' : '<b>' + esc(base) + '</b> ' + esc(st.text) + '.';
    }
    function menuOverview() {
      return 'We serve breakfast and lunch. Menu sections:<ul class="ans-list">' + M.sections.map(function (s) {
        return '<li><b>' + esc(s.title) + '</b>: ' + esc(s.items.slice(0, 4).map(function (i) { return i.name; }).join(', ')) + '</li>';
      }).join('') + '</ul>';
    }
    function orderText() {
      var sq = (S.squareOnlineUrl || '').trim();
      return 'You can dine in, take out, or order delivery on <b>DoorDash</b>.' + (sq ? ' You can also order pickup straight from us online.' : ' Direct online ordering is coming soon, so for now call in your takeout order.');
    }
    function specialsHtml() { return esc(SP.intro) + '<ul class="ans-list">' + SP.items.map(function (i) { return '<li><b>' + esc(i.title) + '</b>: ' + esc(i.text) + '</li>'; }).join('') + '</ul>'; }
    var R = S.rewards || {};
    function fill(t, speak) {
      var map = {
        name: S.name, owner: S.owner, since: S.since, seats: S.seats, phone: S.phone, tel: S.tel, phone_spoken: phoneSpoken, address: addr, facebook: S.facebookUrl,
        hours_today: todayLine(false), hours_today_spoken: todayLine(true), hours_list: hoursList(), hours_note: esc(H.note || S.hoursNote || ''),
        menu_overview: menuOverview(), price_note: esc(S.priceNote || ''), specials: specialsHtml(),
        rewards_stamp: esc(R.stampCard || ''), rewards_discount: esc(R.discount || ''), order_text: orderText()
      };
      return String(t).replace(/\{(\w+)\}/g, function (m, k) { return k in map ? map[k] : m; });
    }
    function plain(html) { var d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); }
    function act(a) {
      var href = a.href;
      if (href === 'tel') href = 'tel:' + S.tel; else if (href === 'facebook') href = S.facebookUrl; else if (href === 'doordash') href = S.doordashUrl; else if (href === 'directions') href = dirUrl;
      else if (href.charAt(0) === '#') href = 'index.html' + href;
      return { label: a.label, href: href, ext: !!a.ext, primary: !!a.primary };
    }

    var items = [];
    M.sections.forEach(function (s) { s.items.forEach(function (it) { var t = toks(it.name); items.push({ it: it, sec: s, toks: t, key: t.filter(function (w) { return !GENERIC[w]; }) }); }); });

    function scoreIntent(qn, qt, intent) {
      var best = 0;
      intent.keywords.forEach(function (k) {
        var kn = norm(k), kw = kn.split(' '), sc = 0;
        if (kw.length > 1) { if ((' ' + qn + ' ').indexOf(' ' + kn + ' ') >= 0) sc = kw.length * 2.2; }
        else { var ks = stem(kn); if (qt.indexOf(ks) >= 0) sc = 2.2; else if (qt.some(function (t) { return wordEq(t, ks); })) sc = 1.6; }
        if (sc > best) best = sc;
      });
      return best;
    }
    function matchItem(qt) {
      var best = null, bh = 0, bc = 0;
      items.forEach(function (x) {
        if (!x.key.length) return;
        var hit = x.key.filter(function (w) { return qt.some(function (t) { return wordEq(t, w); }); }).length;
        var cov = hit / x.key.length;
        if (!hit || (hit < 2 && cov < 0.67) || cov < 0.5) return;
        if (hit > bh || (hit === bh && cov > bc)) { best = x; bh = hit; bc = cov; }
      });
      return best ? { x: best, score: bc } : null;
    }
    var SECGEN = { sweet: 1, griddle: 1, house: 1, specialty: 1, lunch: 1, egg: 1, free: 1, gluten: 1 };
    function matchSection(qt) {
      var found = null;
      M.sections.forEach(function (s) {
        var key = toks(s.title).filter(function (w) { return !SECGEN[w]; });
        if (key.some(function (w) { return qt.some(function (t) { return wordEq(t, w); }); })) found = found || s;
      });
      return found;
    }
    function sectionAnswer(s) {
      var html = '<b>' + esc(s.title) + '</b>' + (s.blurb ? ' <small>' + esc(s.blurb) + '</small>' : '') + '<ul class="ans-list">' + s.items.map(function (i) { return '<li>' + esc(i.name) + '</li>'; }).join('') + '</ul><small>' + esc(S.priceNote) + '</small>';
      return { html: html, speak: s.title + ': ' + s.items.map(function (i) { return i.name; }).join(', ') + '.', actions: [act({ label: 'See the menu', href: '#' + s.id }), act({ label: 'Order on DoorDash', href: 'doordash', ext: true, primary: true })], intent: 'section' };
    }
    function itemAnswer(x) {
      var it = x.it, tags = (it.tags || []).indexOf('gf') >= 0 ? ' It\'s a gluten-free option.' : '';
      var html = '<b>' + esc(it.name) + '</b> (' + esc(x.sec.title) + '): ' + esc(it.desc || '') + tags + '<br><small>' + esc(S.priceNote) + '</small>';
      return { html: html, speak: it.name + '. ' + (it.desc || '') + tags + ' Prices change, so see us in store.', actions: [act({ label: 'See the menu', href: '#' + x.sec.id }), act({ label: 'Order on DoorDash', href: 'doordash', ext: true, primary: true })], intent: 'item' };
    }
    function answer(q) {
      var qn = norm(q), qt = toks(q);
      if (!qn) return null;
      var bi = null, bs = 0;
      KB.intents.forEach(function (it) { var s = scoreIntent(qn, qt, it); if (s > bs) { bs = s; bi = it; } });
      var mi = matchItem(qt);
      if (mi && (!bi || mi.score * 4 >= bs || /^(do you have|have you got|is there|got any)/.test(qn)) && !(bi && bi.id === 'gf' && bs >= 3 && mi.score < 1)) return itemAnswer(mi.x);
      var ms = (!mi && (!bi || bs < 2.2)) ? matchSection(qt) : null;
      if (ms) return sectionAnswer(ms);
      if (bi && bs >= 1.6) {
        var h = fill(bi.answer), sp = fill(bi.speak, true);
        return { html: h, speak: plain(sp), actions: (bi.actions || []).map(act), intent: bi.id };
      }
      return { html: fill(KB.fallback.answer), speak: plain(fill(KB.fallback.speak, true)), actions: [act({ label: 'Call', href: 'tel', primary: true }), act({ label: 'Facebook', href: 'facebook', ext: true })], intent: 'fallback' };
    }
    return { answer: answer, kb: KB };
  }

  /* ---------- UI ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var synth = window.speechSynthesis;

  function mount(el, opts) {
    opts = opts || {};
    window.BBC.ready.then(function (D) {
      var bot = create(D), speakOn = false, rec = null, listening = false, lastVoice = false;
      el.innerHTML = '<div class="ask" role="region" aria-label="Ask Us helper">' +
        '<div class="ask-head"><svg class="mini-sun" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="9" fill="#f2a33a"/><g stroke="#ffd37a" stroke-width="2.5" stroke-linecap="round"><path d="M20 3v5M20 32v5M3 20h5M32 20h5M8 8l3.5 3.5M28.5 28.5L32 32M8 32l3.5-3.5M28.5 11.5L32 8"/></g></svg>' +
        '<div><b>Ask Us</b><small>Hours, menu, specials, rewards &amp; more</small></div>' +
        '<div class="sp"><button class="ask-icon" type="button" data-speak aria-pressed="false" title="Read answers aloud">🔊 Read aloud</button></div></div>' +
        '<div class="ask-log" aria-live="polite"></div>' +
        '<div class="chips"></div>' +
        '<form class="ask-form"><input type="text" name="q" placeholder="Type a question…" aria-label="Your question" autocomplete="off"><button type="button" class="mic" data-mic aria-label="Speak your question" title="Speak your question">🎤</button><button type="submit">Ask</button></form>' +
        '<div class="ask-hint"></div></div>';
      var log = el.querySelector('.ask-log'), chips = el.querySelector('.chips'), form = el.querySelector('form'), inp = form.q;
      var mic = el.querySelector('[data-mic]'), spk = el.querySelector('[data-speak]'), hint = el.querySelector('.ask-hint');

      function say(text) {
        if (!synth || !text) return;
        try { synth.cancel(); var u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = 1; synth.speak(u); } catch (e) { /* ignore */ }
      }
      function add(who, html, extra) {
        var m = document.createElement('div'); m.className = 'msg ' + who; m.innerHTML = html;
        if (extra && extra.length) {
          var a = document.createElement('div'); a.className = 'acts';
          a.innerHTML = extra.map(function (x) { return '<a href="' + esc(x.href) + '"' + (x.ext ? ' target="_blank" rel="noopener"' : '') + (x.primary ? ' class="primary"' : '') + '>' + esc(x.label) + '</a>'; }).join('');
          m.appendChild(a);
        }
        log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
      }
      function ask(q, viaVoice) {
        q = (q || '').trim(); if (!q) return;
        add('me', esc(q));
        var r = bot.answer(q);
        if (r.intent === 'fallback' && D.settings.llmEndpoint) { return askLLM(q, r, viaVoice); }
        show(r, viaVoice);
      }
      function askLLM(q, fb, viaVoice) {
        /* Optional: set "llmEndpoint" in content/settings.json to a serverless function (see SETUP.md section 2). */
        var wait = add('bot', '<small>Thinking…</small>');
        fetch(D.settings.llmEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) })
          .then(function (res) { if (!res.ok) throw new Error('bad'); return res.json(); })
          .then(function (j) { wait.remove(); var t = String(j.answer || '').trim(); if (!t) throw new Error('empty'); show({ html: esc(t), speak: t, actions: fb.actions, intent: 'llm' }, viaVoice); })
          .catch(function () { wait.remove(); show(fb, viaVoice); });
      }
      function show(r, viaVoice) {
        var m = add('bot', r.html, r.actions);
        if (synth) {
          var b = document.createElement('button'); b.type = 'button'; b.textContent = '🔊 Listen'; b.addEventListener('click', function () { say(r.speak); });
          var acts = m.querySelector('.acts'); if (!acts) { acts = document.createElement('div'); acts.className = 'acts'; m.appendChild(acts); } acts.appendChild(b);
        }
        if (speakOn || viaVoice) say(r.speak);
      }
      add('bot', esc(D.kb.welcome));
      chips.innerHTML = D.kb.chips.map(function (c) { return '<button type="button" data-q="' + esc(c.q) + '">' + esc(c.label) + '</button>'; }).join('');
      chips.addEventListener('click', function (e) { var b = e.target.closest('button[data-q]'); if (b) ask(b.getAttribute('data-q')); });
      form.addEventListener('submit', function (e) { e.preventDefault(); var v = inp.value; inp.value = ''; ask(v, lastVoice); lastVoice = false; });

      if (!synth) { spk.hidden = true; }
      spk.addEventListener('click', function () { speakOn = !speakOn; spk.setAttribute('aria-pressed', speakOn); if (!speakOn && synth) synth.cancel(); if (speakOn) say('Voice answers are on.'); });

      if (!SR) {
        mic.disabled = true; mic.title = 'Voice input is not supported in this browser. Please type instead.';
        hint.textContent = 'Voice input isn\'t available in this browser (try Chrome, Edge or Safari). You can still type your question, or call ' + D.settings.phone + '.';
      } else {
        hint.textContent = 'Tap 🎤 to speak. Your browser may ask for microphone permission.';
        mic.addEventListener('click', function () {
          if (listening && rec) { rec.stop(); return; }
          try {
            rec = new SR(); rec.lang = 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
            rec.onstart = function () { listening = true; mic.classList.add('listening'); mic.setAttribute('aria-label', 'Stop listening'); inp.placeholder = 'Listening…'; };
            rec.onresult = function (ev) { var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; inp.value = t; if (ev.results[ev.results.length - 1].isFinal) { lastVoice = true; form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { cancelable: true })); } };
            rec.onerror = function (ev) { hint.textContent = (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') ? 'Microphone access was blocked. Allow it in your browser, or type your question.' : (ev.error === 'no-speech' ? 'I didn\'t hear anything. Tap 🎤 and try again, or type.' : 'Voice input had a problem (' + ev.error + '). Please type your question.'); };
            rec.onend = function () { listening = false; mic.classList.remove('listening'); mic.setAttribute('aria-label', 'Speak your question'); inp.placeholder = 'Type a question…'; };
            rec.start();
          } catch (e) { hint.textContent = 'Voice input couldn\'t start. Please type your question.'; }
        });
      }
      if (opts.focus) inp.focus();
    });
  }

  function fab() {
    if (document.querySelector('.ask-fab')) return;
    var b = document.createElement('button'); b.className = 'ask-fab'; b.type = 'button'; b.setAttribute('aria-expanded', 'false'); b.innerHTML = '☀️ <span>Ask Us</span>';
    var p = document.createElement('div'); p.className = 'ask-panel'; p.id = 'askPanel'; b.setAttribute('aria-controls', 'askPanel');
    document.body.appendChild(p); document.body.appendChild(b);
    var mounted = false;
    b.addEventListener('click', function () {
      var o = p.classList.toggle('open'); b.setAttribute('aria-expanded', o);
      if (o && !mounted) { mounted = true; mount(p, { focus: true }); }
    });
  }

  window.AskUs = { mount: mount, fab: fab };
  document.addEventListener('DOMContentLoaded', function () { var m = document.getElementById('askMount'); if (m) mount(m); });
})();
