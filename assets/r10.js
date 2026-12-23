/* r10.js: the script of the R10 design. Plain script, no library.
   Nine parts, each in its own try, so that one part can never stop another. */
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }

  /* 1 clock */
  try { (function () {
    /* Bahawalpur time, "14:32 PKT". If it cannot run, the static "UTC+5" stays. */
    var clock = $('.ts-clock'), timer = 0, fmt;
    if (!clock) return;
    fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi' });
    function tick() {
      var n = new Date();
      clock.textContent = fmt.format(n) + ' PKT';
      clearTimeout(timer);
      timer = setTimeout(tick, 60040 - n.getSeconds() * 1000 - n.getMilliseconds());
    }
    tick();
    clock.parentNode.classList.add('is-clock');
    d.addEventListener('visibilitychange', function () { if (!d.hidden) tick(); });
  })(); } catch (e) {}

  /* 2 title strip */
  try { (function () {
    /* Number and name of the [data-sn] element on the middle of the window. No scroll listener. */
    var no = $('.ts-no'), name = $('.ts-name'), all = $$('[data-sn]'), n = all.length, mid, end, cur, io, seen, on = [];
    if (!no || !name || !n) return;
    mid = all[0];   /* a window higher than the first sheet (page 404) */
    function show() {
      var s = end ? all[n - 1] : mid;
      if (!s || s === cur) return;
      cur = s;
      no.textContent = s.getAttribute('data-sn');
      name.textContent = s.getAttribute('data-sname') || '';
    }
    /* a block without a number (key figures, next project) belongs to the numbered one before it */
    function own(e) { while (e && !e.hasAttribute('data-sn')) e = e.previousElementSibling; return e; }
    /* several can touch the middle at once: the lowest of them has just arrived there */
    seen = $$('[data-sn], main > .figs, main > .case-nav');
    io = new IntersectionObserver(function (en) {
      en.forEach(function (e) { on[seen.indexOf(e.target)] = e.isIntersecting; });
      var i = on.lastIndexOf(true);
      if (i > -1) mid = own(seen[i]) || mid;
      show();
    }, { rootMargin: '-45% 0px -50% 0px' });
    seen.forEach(function (s) { io.observe(s); });
    /* A short last sheet takes over once its lower edge is on screen (root: the window and all above it). */
    new IntersectionObserver(function (en) {
      end = en[en.length - 1].intersectionRatio >= .99 && pageYOffset > 0;
      show();
    }, { rootMargin: '99999px 0px 0px 0px', threshold: .99 }).observe(all[n - 1]);
  })(); } catch (e) {}

  /* 3 the phone header's button */
  try { (function () {
    /* html.cta-in-view hides the phone header's "Get a quote" while the cover's own button is on screen. */
    var cta = $('.cover-cta .btn'), hdr = $('.site-header');
    if (!cta) { root.classList.remove('cta-in-view'); return; }
    new IntersectionObserver(function (en) {
      root.classList.toggle('cta-in-view', en[en.length - 1].isIntersecting);
    }, { rootMargin: '-' + (hdr ? hdr.offsetHeight : 60) + 'px 0px 0px 0px' }).observe(cta);
  })(); } catch (e) { root.classList.remove('cta-in-view'); }

  /* 4 filter of the register */
  try { (function () {
    /* The filter of the register: it hides rows, at once, and says how many are left. Cards and page do not move. */
    var box = $('.rg-filter'), btns = $$('.rg-filter button'), rows = $$('.rg-list > li'), num = $('.rg-title > span'), out = $('.rg-status');
    if (!box || !rows.length) return;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'), f, n = 0;
      if (!b) return;
      f = b.getAttribute('data-f');
      btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      rows.forEach(function (r) {
        var on = f === 'all' || r.getAttribute('data-tags').split(' ').indexOf(f) > -1;
        r.hidden = !on;
        r.classList.toggle('is-first', on && ++n === 1);
      });
      num.textContent = f === 'all' ? '01\u2013' + n : n + ' of ' + rows.length;
      out.textContent = 'Showing ' + n + ' of ' + rows.length + ' case studies';
    });
  })(); } catch (e) {}

  /* 5 live model of the cover */
  try { (function () {
    /* The still is the picture of the cover. A desktop with a mouse and a graphics card gets the live model over it, in the
       same pose: tested in this order, before anything is fetched. No scroll listener; nothing can be pinned. */
    var host = $('#hero-model'), cover = $('.cover'), fields = $$('.ck-fields a'), net = navigator.connection || {}, api;
    var wide = window.matchMedia && window.matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
    if (!host || !wide || mq('(prefers-reduced-motion: reduce)')) return;
    if (net.saveData || /2g/.test(net.effectiveType)) return;
    function card() {
      var g = d.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true }), x;
      if (!g || !g.getExtension('ANGLE_instanced_arrays') || !g.getExtension('OES_standard_derivatives')) return false;
      x = g.getExtension('WEBGL_lose_context');
      if (x) x.loseContext();
      return true;
    }
    function light(a) {
      fields.forEach(function (x) { x.classList.toggle('is-on', x === a); });
      api.look(Facility.cover.look[a.getAttribute('data-field')]);
    }
    /* The model lights one field after another. The line under the name is the clock (styles of the cover): when it is full, the
       next one comes. A pointer or the focus on a name holds that field; leaving lets the round go on from there. */
    function round() {
      var key = $('.ck-fields');
      function next() {
        var i = fields.length;
        while (i-- && !fields[i].classList.contains('is-on'));
        light(fields[(i + 1) % fields.length]);
      }
      fields.forEach(function (a) {
        ['pointerenter', 'focus', 'pointerleave', 'blur'].forEach(function (e, k) {
          a.addEventListener(e, function () { cover.classList.toggle('is-held', k < 2); if (k < 2) light(a); });
        });
      });
      key.addEventListener('animationend', function (e) { if (e.animationName === 'r10-field') next(); });
      setTimeout(function () { if (!$('.is-on', key)) next(); }, 2600);
    }
    /* the model never stops by itself, so it gets a pause button, on the line of its name */
    function pause() {
      var key = $('.cover-key'), b = d.createElement('button'), off = false;
      function show() {
        b.setAttribute('aria-label', off ? 'Play the model' : 'Pause the model');
        b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="' + (off ? 'M7 4.5v15l12-7.5z' : 'M8 5v14M16 5v14') + '"/></svg>';
      }
      b.type = 'button';
      b.className = 'ck-pause';
      b.addEventListener('click', function () { off = !off; api.pause(off); cover.classList.toggle('is-paused', off); show(); });
      show();
      key.insertBefore(b, $('.ck-credit', key));
    }
    function start() {
      if (!card()) return;
      /* the state of the model as classes of the cover: is-lit while it is live, is-calm while it stands still */
      new MutationObserver(function () { cover.classList.toggle('is-lit', host.classList.contains('is-live')); cover.classList.toggle('is-calm', host.classList.contains('is-still')); }).observe(host, { attributes: true, attributeFilter: ['class'] });
      var s = d.createElement('script');
      s.src = 'assets/facility.js?v=20261223a';
      s.async = true;
      s.onload = function () {
        host.addEventListener('ready', function () { round(); pause(); }, { once: true });
        api = Facility.mount(host, { views: { cover: Facility.cover.view }, view: 'cover', motion: 'swing', swing: 8, period: 44, fade: 450 });
      };
      d.head.appendChild(s);
    }
    /* the words first: the page is on the screen and its text has come in (about a second), then the model */
    function idle() { window.requestIdleCallback ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 200); }
    function later() { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(idle, 900); }); }); }
    function go() { if (d.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true }); }
    /* a window that is small at first gets the model as soon as it is wide enough */
    if (wide.matches) go(); else if (wide.addEventListener) wide.addEventListener('change', go, { once: true });
  })(); } catch (e) {}
  /* 6 sheet viewer: the way in and the way back */
  try { (function () {
    /* A second click of an impatient hand must not zoom or close what the first one opened. A sheet opened from its number in
       the text leaves the reader on that line, at the same height of the window, also when the phone was turned meanwhile; if he
       went on to another sheet, he stays at that one, with the focus on it. */
    var lb = $('.lb'), was = false, since = 0, stamp = -1e9, line = null, y = 0, seen = null;
    if (!lb || !window.MutationObserver) return;
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a.sheet-ref');
      if (a && !was) { line = a; y = a.getBoundingClientRect().top; stamp = performance.now(); }
    }, true);
    d.addEventListener('focusin', function (e) { if (e.target.hasAttribute('data-zoom')) seen = e.target; });
    lb.addEventListener('click', function (e) {
      var t = performance.now() - since;
      if (t < 350 || (e.detail > 1 && t < 700)) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    /* the sideways row of a phone goes along to the sheet seen last */
    function follow(a) {
      var row = a && a.closest('.plates, .gallery'), b, r;
      if (!row || row.scrollWidth < row.clientWidth + 2) return;
      b = a.getBoundingClientRect(); r = row.getBoundingClientRect();
      if (b.left < r.left || b.right > r.right) row.scrollTo({ left: row.scrollLeft + b.left - r.left - parseFloat(getComputedStyle(row).paddingLeft), behavior: 'instant' });
    }
    new MutationObserver(function () {
      var on = lb.classList.contains('is-open'), n = performance.now(), plate;
      if (on === was) return;
      was = on;
      if (on) { since = n; seen = null; if (n - stamp > 300) line = null; return; }
      if (!line) { follow(d.activeElement); return; }
      plate = d.getElementById(line.getAttribute('href').slice(1));
      if (seen && !(plate && plate.contains(seen))) { seen.focus({ preventScroll: true }); follow(seen); }
      else window.scrollTo({ top: window.pageYOffset + line.getBoundingClientRect().top - (y < window.innerHeight ? y : window.innerHeight / 2), behavior: 'instant' });
      line = null;
    }).observe(lb, { attributes: true, attributeFilter: ['class'] });
  })(); } catch (e) {}

  /* 7 3D viewer: Home resets the view; the page must not jump to its top as well. The focus ring is for the keyboard, not for a drag */
  try {
    $$('.model3d').forEach(function (box) {
      function by(on) { return function () { box.classList.toggle('by-mouse', on); }; }
      box.addEventListener('pointerdown', by(true), true);
      d.addEventListener('keydown', by(false), true);
      box.addEventListener('keydown', function (e) { if (e.key === 'Home' && e.target.tagName === 'CANVAS') e.preventDefault(); });
    });
  } catch (e) {}

  /* 8 compare slider: a name does not lie on the other picture. The line covers the left one and pushes the right one, as far as the frame allows:
     the name of the AI picture stays whole for as long as any of that picture is seen */
  try {
    $$('.compare').forEach(function (box) {
      var r = $('input', box), a = $('.tag.l', box), b = $('.tag.r', box);
      if (!r || !a || !b) return;
      function set() {
        var w = box.clientWidth, x = w * r.value / 100;
        a.style.clipPath = 'inset(0 ' + Math.max(0, a.offsetLeft + a.offsetWidth - x) + 'px 0 0)';
        b.style.transform = 'translateX(' + Math.max(0, Math.min(x + 8, w - b.offsetWidth) - b.offsetLeft) + 'px)';
        b.style.visibility = r.value > 99 ? 'hidden' : '';
      }
      r.addEventListener('input', set);
      window.addEventListener('resize', set);
      set();
    });
  } catch (e) {}

  /* 9 one click at a time */
  try { (function () {
    /* A double click where one click does it: the second one must not hit what the first one has just brought under the pointer
       (a card after "See the work", the running film after Play). On one and the same control every click counts. */
    var was = null, at = -1e9;
    function on(e) { var t = e.target.closest && e.target.closest('a, button, input, label, video, .lb-stage'); return t && t.control || t; }
    d.addEventListener('click', function (e) {
      var t = on(e);
      if (e.detail > 1 && t !== was) { at = performance.now(); e.preventDefault(); e.stopPropagation(); return; }
      was = t;
    }, true);
    d.addEventListener('dblclick', function (e) { if (performance.now() - at < 100) { e.preventDefault(); e.stopPropagation(); } }, true);
  })(); } catch (e) {}
})();
