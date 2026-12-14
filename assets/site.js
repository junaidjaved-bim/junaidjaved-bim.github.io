// JJ Associates — portfolio behaviour. Everything degrades to plain links and visible content without JS.
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  // Reveal on scroll. Runs first, and content is only hidden ('js' class) once the observer exists,
  // so an error anywhere else can never leave the page blank.
  var revealables = document.querySelectorAll('[data-reveal]');
  try {
    if ('IntersectionObserver' in window && !reduce) {
      var io = new IntersectionObserver(function (entries) {
        each(entries, function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      each(revealables, function (el) { io.observe(el); });
      doc.classList.add('js');
    }
  } catch (e) { doc.classList.remove('js'); }
  window.addEventListener('beforeprint', function () { each(revealables, function (el) { el.classList.add('is-in'); }); });

  // Header: transparent over the dark hero, solid once the hero has scrolled away or the menu is open.
  var header = document.querySelector('.site-header');
  var hero = document.querySelector('.hero, .case-hero');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('nav');
  function updateHeader() {
    if (!header) return;
    var limit = hero ? hero.offsetHeight - 90 : 10;
    var menuOpen = !!(nav && nav.classList.contains('is-open'));
    header.classList.toggle('is-scrolled', window.scrollY > 24);
    header.classList.toggle('is-solid', menuOpen || window.scrollY > limit || !hero);
  }
  try {
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
    window.addEventListener('resize', updateHeader);
  } catch (e) {}

  // Mobile navigation.
  try {
    if (toggle && nav) {
      var setMenu = function (open) {
        nav.classList.toggle('is-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
        document.body.classList.toggle('menu-open', open);
        updateHeader();
      };
      toggle.addEventListener('click', function () { setMenu(!nav.classList.contains('is-open')); });
      nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
      });
      document.addEventListener('click', function (e) {
        if (nav.classList.contains('is-open') && !nav.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
      });
      // The open menu dims the page, so keyboard focus must not wander behind it: close the menu when focus leaves the header.
      if (header) header.addEventListener('focusout', function (e) {
        if (nav.classList.contains('is-open') && e.relatedTarget && !header.contains(e.relatedTarget)) setMenu(false);
      });
      window.addEventListener('resize', function () { if (window.innerWidth > 900 && nav.classList.contains('is-open')) setMenu(false); });
    }
  } catch (e) {}

  // Section-cut cards: the drawing behind each featured render loads on the first pointer or focus over the grid
  // (or when the browser is idle after load), only on devices that can hover. Touch devices never download them.
  try {
    var wg = document.querySelector('.work-grid'), conn = navigator.connection || {};
    if (wg && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      var loadAlts = function () {
        each(document.querySelectorAll('.card-alt[data-src]'), function (im) { if (im.getAttribute('data-srcset')) im.srcset = im.getAttribute('data-srcset'); im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); });
        wg.removeEventListener('pointerover', loadAlts); wg.removeEventListener('focusin', loadAlts);
      };
      wg.addEventListener('pointerover', loadAlts); wg.addEventListener('focusin', loadAlts);
      if (!conn.saveData) window.addEventListener('load', function () { (window.requestIdleCallback || setTimeout)(loadAlts); });
    }
  } catch (e) {}

  // Before / after comparison.
  try {
    each(document.querySelectorAll('.compare'), function (box) {
      var input = box.querySelector('input');
      if (!input) return;
      var set = function () {
        box.style.setProperty('--pos', input.value + '%');
        input.setAttribute('aria-valuetext', input.value + '% Revit model view shown');
      };
      input.addEventListener('input', set);
      set();
    });
  } catch (e) {}

  // Drawing mats: pass each sheet's proportions to CSS so the mat keeps its size before the lazy image loads.
  try {
    each(document.querySelectorAll('.plate-mat img[width][height]'), function (im) { im.style.setProperty('--w', im.getAttribute('width')); im.style.setProperty('--h', im.getAttribute('height')); im.classList.add('has-ratio'); });
  } catch (e) {}

  // Drawing and image viewer. Triggers: <a data-zoom data-group="x" data-caption="..." data-sheet="S-04" href="full.jpg">.
  // Wheel, pinch, click or + / - zoom about the pointer; drag or arrow keys pan; 0 fits. Each sheet has its own link (#sheet=S-04).
  try {
    var triggers = Array.prototype.slice.call(document.querySelectorAll('a[data-zoom]'));
    if (triggers.length) {   // (no early return: later blocks must still run on pages without a viewer)

    var svg = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false">' + d + '</svg>'; };
    var lb = document.createElement('div');
    lb.className = 'lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Image viewer');
    lb.innerHTML =
      '<div class="lb-top"><span class="lb-count"></span><span class="lb-hint label lb-hide-sm">Scroll or pinch to zoom · drag to move · 0 fits</span><div class="lb-tools">' +
      '<button type="button" class="lb-zoom" aria-label="Zoom to full size">' + svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M11 8v6M8 11h6"/>') + '<span class="lb-hide-sm">Full size</span></button>' +
      '<button type="button" class="lb-close" aria-label="Close viewer">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button>' +
      '</div></div>' +
      '<div class="lb-stage"><img alt="" draggable="false"></div>' +
      '<div class="lb-bottom"><span class="lb-cap" aria-live="polite"></span><div class="lb-nav">' +
      '<button type="button" class="lb-prev" aria-label="Previous image">' + svg('<path d="M15 5l-7 7 7 7"/>') + '</button>' +
      '<button type="button" class="lb-next" aria-label="Next image">' + svg('<path d="M9 5l7 7-7 7"/>') + '</button>' +
      '</div></div>';
    document.body.appendChild(lb);

    var stage = lb.querySelector('.lb-stage'), img = stage.querySelector('img'), cap = lb.querySelector('.lb-cap'), count = lb.querySelector('.lb-count');
    var zoomBtn = lb.querySelector('.lb-zoom'), zoomLabel = zoomBtn.querySelector('.lb-hide-sm'), prevBtn = lb.querySelector('.lb-prev'), nextBtn = lb.querySelector('.lb-next');
    var small = window.matchMedia('(max-width: 900px)'), group = [], index = 0, lastFocus = null, loadToken = 0;
    var v = { s: 1, x: 0, y: 0, fit: 1, W: 1, H: 1, full: '' };

    // Keep keyboard focus inside the viewer while it is open.
    var setInert = function (on) { each(document.body.children, function (el) { if (el !== lb) el.inert = on; }); };
    var abs = function (u) { var a = document.createElement('a'); a.href = u; return a.href; };
    var mid = function (th) { var m = th && (th.getAttribute('srcset') || '').match(/([^ ,]+) 1600w/); return m ? abs(m[1]) : null; };
    var groupOf = function (t) { var g = t.getAttribute('data-group'); return g ? triggers.filter(function (x) { return x.getAttribute('data-group') === g; }) : [t]; };
    var sheetId = function (t) { return t.getAttribute('data-sheet') || ((t.getAttribute('data-group') || 'image') + '-' + (groupOf(t).indexOf(t) + 1)); };
    var zoomed = function () { return v.s > v.fit * 1.02; };
    var apply = function () {
      img.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) scale(' + v.s + ')';
      var z = zoomed();
      lb.classList.toggle('is-zoomed', z);
      zoomBtn.setAttribute('aria-label', z ? 'Fit to screen' : 'Zoom to full size');
      if (zoomLabel) zoomLabel.textContent = z ? 'Fit' : 'Full size';
    };
    // Keep the image centred when it is smaller than the stage, and inside the stage edges when it is larger.
    var settle = function () {
      var r = stage.getBoundingClientRect(), w = v.W * v.s, h = v.H * v.s;
      v.x = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, v.x));
      v.y = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, v.y));
    };
    // Load a sharper file in the background, then swap it in (the picture never blanks).
    var swap = function (src) {
      var token = ++loadToken, hi = new Image();
      lb.classList.add('is-loading');
      hi.onload = hi.onerror = function () { if (token !== loadToken) return; if (hi.naturalWidth) img.src = src; lb.classList.remove('is-loading'); };
      hi.src = src;
    };
    var zoomAt = function (s, cx, cy) {
      s = Math.min(Math.max(2, v.fit), Math.max(v.fit, s));
      var k = s / v.s;
      v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.s = s;
      settle(); apply();
      if (zoomed() && img.src !== v.full) swap(v.full);
    };
    var fit = function () {
      var r = stage.getBoundingClientRect(), pad = small.matches ? 8 : 40;
      v.fit = Math.min((r.width - 2 * pad) / v.W, (r.height - 2 * pad) / v.H, 1);
      v.s = v.fit; settle(); apply();
      zoomBtn.hidden = v.fit >= 1;
    };
    var show = function (i) {
      index = (i + group.length) % group.length;
      var t = group[index], th = t.querySelector('img');
      v.W = +t.getAttribute('data-w') || +(th && th.getAttribute('width')) || 1600; v.H = +t.getAttribute('data-h') || +(th && th.getAttribute('height')) || 1000; v.full = abs(t.getAttribute('href'));
      var first = (small.matches && mid(th)) || v.full;
      img.style.width = v.W + 'px'; img.style.height = v.H + 'px';
      img.classList.toggle('is-photo', t.hasAttribute('data-photo'));
      img.alt = th ? th.alt : '';
      loadToken++; lb.classList.remove('is-loading');
      if (th && th.currentSrc && th.complete && th.naturalWidth) { img.src = th.currentSrc; if (img.src !== first) swap(first); }   // the thumbnail is in the cache, so the sheet appears at once
      else { img.removeAttribute('src'); swap(first); }
      var text = t.getAttribute('data-caption') || img.alt;
      cap.textContent = '';
      var pos = document.createElement('span'); pos.className = 'sr-only'; pos.textContent = (index + 1) + ' of ' + group.length + ': ';
      cap.appendChild(pos); cap.appendChild(document.createTextNode(text));
      count.textContent = (index + 1) + ' / ' + group.length;
      prevBtn.hidden = nextBtn.hidden = group.length < 2;
      try { history.replaceState(null, '', '#sheet=' + encodeURIComponent(sheetId(t))); } catch (e) {}
      fit();
    };
    var open = function (t) {
      group = groupOf(t); lastFocus = t;
      lb.classList.add('is-open');
      document.body.classList.add('lb-lock');
      setInert(true);
      show(group.indexOf(t));
      lb.querySelector('.lb-close').focus();
    };
    var close = function () {
      lb.classList.remove('is-open', 'is-zoomed', 'is-loading');
      document.body.classList.remove('lb-lock');
      loadToken++; img.removeAttribute('src');
      setInert(false);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      var t = group[index] || lastFocus;
      if (t) t.focus();
    };
    triggers.forEach(function (t) {
      t.addEventListener('click', function (e) { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(t); });
    });
    lb.querySelector('.lb-close').addEventListener('click', close);
    prevBtn.addEventListener('click', function () { show(index - 1); });
    nextBtn.addEventListener('click', function () { show(index + 1); });
    zoomBtn.addEventListener('click', function () { var r = stage.getBoundingClientRect(); zoomAt(zoomed() ? v.fit : 1, r.width / 2, r.height / 2); });
    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = stage.getBoundingClientRect();
      zoomAt(v.s * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    var pts = {}, drag = null, pinch = null, moved = false;
    var ptList = function () { return Object.keys(pts).map(function (k) { return pts[k]; }); };
    var dist2 = function (p) { return Math.sqrt(Math.pow(p[0].x - p[1].x, 2) + Math.pow(p[0].y - p[1].y, 2)) || 1; };
    stage.addEventListener('pointerdown', function (e) {
      try { stage.setPointerCapture(e.pointerId); } catch (x) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      moved = false;
      var p = ptList();
      if (p.length === 2) { pinch = { d: dist2(p), s: v.s }; drag = null; }
      else drag = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y };
    });
    stage.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var r = stage.getBoundingClientRect(), p = ptList();
      if (pinch && p.length === 2) { moved = true; zoomAt(pinch.s * dist2(p) / pinch.d, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top); return; }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (zoomed()) { stage.classList.add('is-dragging'); v.x = drag.vx + dx; v.y = drag.vy + dy; settle(); apply(); }
    });
    var lift = function (e) {
      delete pts[e.pointerId];
      var p = ptList();
      if (p.length < 2) pinch = null;
      if (p.length === 1) drag = { x: p[0].x, y: p[0].y, vx: v.x, vy: v.y };
      if (!p.length) { drag = null; stage.classList.remove('is-dragging'); }
    };
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointercancel', lift);
    stage.addEventListener('click', function (e) {
      if (moved) { moved = false; return; }
      // Pointer capture retargets the click to the stage, so test the image's box instead of the event target.
      var r = stage.getBoundingClientRect(), ir = img.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
      var onImg = e.clientX >= ir.left && e.clientX <= ir.right && e.clientY >= ir.top && e.clientY <= ir.bottom;
      if (zoomed()) zoomAt(v.fit, cx, cy);
      else if (onImg) { if (v.fit < 1) zoomAt(1, cx, cy); }
      else close();
    });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if ((e.ctrlKey || e.metaKey || e.altKey) && e.key !== 'Tab') return;   // browser zoom and back/forward stay the browser's
      var r = stage.getBoundingClientRect(), step = e.shiftKey ? r.width * 0.8 : 80, k = e.key;
      if (k === 'Escape') close();
      else if (zoomed() && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown')) {
        e.preventDefault();
        v.x += k === 'ArrowLeft' ? step : k === 'ArrowRight' ? -step : 0;
        v.y += k === 'ArrowUp' ? step : k === 'ArrowDown' ? -step : 0;
        settle(); apply();
      }
      else if (k === 'ArrowRight') show(index + 1);
      else if (k === 'ArrowLeft') show(index - 1);
      else if (k === '+' || k === '=') zoomAt(v.s * 1.25, r.width / 2, r.height / 2);
      else if (k === '-' || k === '_') zoomAt(v.s / 1.25, r.width / 2, r.height / 2);
      else if (k === '0') zoomAt(v.fit, r.width / 2, r.height / 2);
      else if (k === 'z') zoomAt(zoomed() ? v.fit : 1, r.width / 2, r.height / 2);
      else if (k === 'Tab') {
        // Fallback trap for browsers without `inert`.
        var b = Array.prototype.filter.call(lb.querySelectorAll('button'), function (x) { return x.offsetParent && !x.hidden; });
        var first = b[0], last = b[b.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.addEventListener('resize', function () { if (lb.classList.contains('is-open')) fit(); });
    // A link such as page.html#sheet=S-04 opens that sheet directly.
    var deep = /^#sheet=(.+)$/.exec(location.hash);
    if (deep) {
      var want = decodeURIComponent(deep[1]), hit = triggers.filter(function (t) { return sheetId(t) === want; })[0];
      if (hit) open(hit);
    }
    }
  } catch (e) {}

  // Copy the email address (contact blocks).
  try {
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-copy]'); if (!b) return;
      var text = b.getAttribute('data-copy'), status = b.parentNode.querySelector('[data-copy-status]');
      var done = function () { b.textContent = 'Copied'; if (status) status.textContent = 'Email address copied'; setTimeout(function () { b.textContent = 'Copy'; if (status) status.textContent = ''; }, 2500); };
      var fallback = function () {
        var t = document.createElement('textarea'), ok = false; t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); try { ok = document.execCommand('copy'); } catch (x) {} document.body.removeChild(t); b.focus();
        if (ok) { done(); return; }
        var link = b.parentNode.querySelector('a'), sel = window.getSelection();
        if (link && sel) { var r = document.createRange(); r.selectNodeContents(link); sel.removeAllRanges(); sel.addRange(r); }
        b.textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '\u2318C' : 'Ctrl+C';
        if (status) status.textContent = 'Copying is blocked here. The address is selected, ready to copy.';
        setTimeout(function () { b.textContent = 'Copy'; if (status) status.textContent = ''; }, 2500);
      };
      if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, fallback); return; }
      fallback();
    });
  } catch (e) {}
  // The box section that draws itself: the SVG (cut from the Revit model) is fetched when it comes near the viewport,
  // then the reveal observer adds .is-in, which starts the line drawing. Without JS the sheet image shows instead.
  try {
    each(document.querySelectorAll('.rebar-live[data-svg]'), function (fig) {
      var stage = fig.querySelector('.rebar-live-stage');
      var got = false;
      var inject = function () {
        if (got) return; got = true;
        fetch(fig.getAttribute('data-svg')).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (txt) {
          stage.innerHTML = txt;
          var svg = stage.querySelector('svg'); if (svg) { svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); }
          if (typeof io !== 'undefined' && io && !reduce) io.observe(fig); else fig.classList.add('is-in');
        }).catch(function () { var im = new Image(); im.src = 'img/underpass/box-1600.jpg'; im.alt = ''; im.width = 1600; im.height = 881; stage.textContent = ''; stage.appendChild(im); });
      };
      if ('IntersectionObserver' in window) { var near = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { near.disconnect(); inject(); } }, { rootMargin: '600px 0px' }); near.observe(fig); } else inject();
      window.addEventListener('load', function () { (window.requestIdleCallback || setTimeout)(inject); });
    });
  } catch (e) {}
  // Walkthrough film: nothing heavy loads until Play; chapter buttons seek the video.
  try {
    each(document.querySelectorAll('.film[data-src]'), function (film) {
      var frame = film.querySelector('.film-frame'), video = null, notes = film.querySelectorAll('.film-notes [data-t]');
      var play = function (t, keep) {
        if (!video) {
          video = document.createElement('video');
          video.controls = true; video.playsInline = true; video.muted = true; video.preload = 'auto';
          video.setAttribute('width', '1920'); video.setAttribute('height', '1080');
          video.setAttribute('aria-label', 'Walkthrough film of Masjid al-Ikhlas, 70 seconds, no sound');
          var poster = frame.querySelector('img'); if (poster) video.poster = poster.currentSrc || poster.src;
          video.src = window.matchMedia('(min-width: 1100px)').matches ? film.getAttribute('data-src') : film.getAttribute('data-src-small');
          frame.textContent = ''; frame.appendChild(video);
          video.addEventListener('timeupdate', function () { var cur = null; each(notes, function (b) { if (+b.getAttribute('data-t') <= video.currentTime + 0.25) cur = b; }); each(notes, function (b) { if (b === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); });
        }
        if (t != null) { try { video.currentTime = t; } catch (x) { video.addEventListener('loadedmetadata', function () { video.currentTime = t; }, { once: true }); } }
        var pr = video.play(); if (pr && pr.catch) pr.catch(function () {});
        if (keep) { var fr = frame.getBoundingClientRect(); if (fr.bottom < 80 || fr.top > window.innerHeight - 80) frame.scrollIntoView({ block: 'center' }); }
        else video.focus();
      };
      film.querySelector('.film-start').addEventListener('click', function (e) { e.preventDefault(); play(null); });
      each(notes, function (b) { b.addEventListener('click', function (e) { play(+b.getAttribute('data-t'), e.detail === 0); }); });
    });
  } catch (e) {}
})();
// ——— 13 Dec: system layer viewer, work filter, reading progress, current section, count-up, page-transition names ———
(function () {
  var doc = document, root = doc.documentElement;
  function all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // System layer viewer: each key switches one picture; pointing at a key with a mouse spotlights that system.
  try {
    all('[data-sysview]').forEach(function (view) {
      var stage = view.querySelector('.sysview-stage'); if (!stage) return;
      function clearSolo() { stage.removeAttribute('data-solo'); all('.is-solo', stage).forEach(function (x) { x.classList.remove('is-solo'); }); }
      all('.sv-key', view).forEach(function (k) {
        var name = k.getAttribute('data-layer'), el = stage.querySelector('img[data-layer="' + name + '"]'); if (!el) return;
        k.addEventListener('click', function () {
          var on = k.getAttribute('aria-pressed') !== 'true';
          k.setAttribute('aria-pressed', on ? 'true' : 'false');
          el.classList.toggle('is-off', !on);
          clearSolo();
        });
        if (el.classList.contains('sv-base')) return;
        k.addEventListener('pointerenter', function (e) {
          if (e.pointerType !== 'mouse' || k.getAttribute('aria-pressed') !== 'true') return;
          clearSolo(); el.classList.add('is-solo'); stage.setAttribute('data-solo', name);
        });
        k.addEventListener('pointerleave', clearSolo);
      });
    });
  } catch (e) {}

  // Work filter: chips show one discipline; cards move to their new places where the browser can animate it.
  try {
    var work = doc.getElementById('work'), bar = work && work.querySelector('.work-filter');
    if (bar) {
      var chips = all('.chip', bar), cards = all('.card[data-tags]', work), status = work.querySelector('[data-filter-status]');
      var apply = function (tag) {
        var shown = 0;
        work.classList.toggle('is-filtered', tag !== 'all');
        cards.forEach(function (c) {
          var show = tag === 'all' || (' ' + c.getAttribute('data-tags') + ' ').indexOf(' ' + tag + ' ') > -1;
          c.hidden = !show; if (show) { shown++; c.classList.add('is-in'); }
        });
        chips.forEach(function (ch) { ch.setAttribute('aria-pressed', ch.getAttribute('data-filter') === tag ? 'true' : 'false'); });
        if (status) status.textContent = shown + ' case studies shown';
      };
      chips.forEach(function (ch) {
        ch.addEventListener('click', function () {
          var tag = ch.getAttribute('data-filter');
          if (reduce || !doc.startViewTransition) { apply(tag); return; }
          cards.forEach(function (c, i) { c.style.viewTransitionName = 'card-' + i; c.style.setProperty('view-transition-class', 'vt-card'); });
          var done = function () { cards.forEach(function (c) { c.style.viewTransitionName = ''; c.style.removeProperty('view-transition-class'); }); };
          try { var vt = doc.startViewTransition(function () { apply(tag); }); vt.finished.then(done, done); } catch (x) { done(); apply(tag); }
        });
      });
    }
  } catch (e) {}

  // Reading progress: a thin rule along the top edge.
  try {
    var prog = doc.createElement('div'); prog.className = 'scroll-progress'; prog.setAttribute('aria-hidden', 'true'); doc.body.appendChild(prog);
    var queued = false;
    var setProg = function () { queued = false; var h = root.scrollHeight - window.innerHeight; prog.style.setProperty('--p', h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)).toFixed(4) : '0'); };
    window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(setProg); } }, { passive: true });
    window.addEventListener('resize', setProg); setProg();
  } catch (e) {}

  // Current section in the header (home page links that point at a section on this page).
  try {
    var spy = all('.nav a[href^="#"]').filter(function (a) { return !a.classList.contains('btn'); })
      .map(function (a) { return { a: a, el: doc.getElementById(a.getAttribute('href').slice(1)) }; }).filter(function (m) { return m.el; });
    if (spy.length && 'IntersectionObserver' in window) {
      var inBand = {};
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { inBand[en.target.id] = en.isIntersecting; });
        spy.forEach(function (m) { if (inBand[m.el.id]) m.a.setAttribute('aria-current', 'true'); else m.a.removeAttribute('aria-current'); });
      }, { rootMargin: '-45% 0px -50% 0px' });
      spy.forEach(function (m) { io.observe(m.el); });
    }
  } catch (e) {}

  // Key figures count up once when they come into view (plain numbers of 10 or more only; the final text is restored exactly).
  try {
    if (!reduce && 'IntersectionObserver' in window) {
      var nums = all('.figures strong, .hero-proof .num').map(function (el) {
        var node = el.firstChild; if (!node || node.nodeType !== 3) return null;
        var m = /^\s*([\d,]+)(\.\d+)?([+%]?)\s*$/.exec(node.nodeValue); if (!m) return null;
        var val = parseFloat((m[1] + (m[2] || '')).replace(/,/g, '')); if (!(val >= 10)) return null;
        return { el: el, node: node, text: node.nodeValue, val: val, dec: m[2] ? m[2].length - 1 : 0, comma: m[1].indexOf(',') > -1, suf: m[3] };
      }).filter(Boolean);
      var fmt = function (n, o) { var s = n.toFixed(o.dec); if (o.comma) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); return s + o.suf; };
      var io2 = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return; io2.unobserve(en.target);
          var o = nums.filter(function (x) { return x.el === en.target; })[0]; if (!o) return;
          var t0 = null, over = false;
          var step = function (t) {
            if (over) return;
            if (t0 === null) t0 = t;
            var k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - k, 3);
            o.node.nodeValue = k < 1 ? fmt(o.val * e, o) : o.text;
            if (k < 1) requestAnimationFrame(step); else over = true;
          };
          requestAnimationFrame(step);
          // Whatever happens to the animation (a background tab, a print, a capture), the real figure is back within 1.5 s.
          setTimeout(function () { over = true; o.node.nodeValue = o.text; }, 1500);
        });
      }, { threshold: 0.6 });
      nums.forEach(function (o) { io2.observe(o.el); });
      window.addEventListener('beforeprint', function () { nums.forEach(function (o) { o.node.nodeValue = o.text; }); });
    }
  } catch (e) {}

  // Page transitions: the picture that was clicked carries the hero's transition name, so it grows into the case hero.
  try {
    var clearNames = function () { all('[data-vt]').forEach(function (x) { x.style.viewTransitionName = ''; x.removeAttribute('data-vt'); }); };
    doc.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a.card, a.next'); if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
      var im = a.querySelector('.card-media > img:not(.card-alt), .next-media > img'); if (!im) return;
      clearNames();
      var hero = doc.querySelector('.tb-media > img'); if (hero) { hero.style.viewTransitionName = 'none'; hero.setAttribute('data-vt', '1'); }
      im.style.viewTransitionName = 'vt-hero'; im.setAttribute('data-vt', '1');
    });
    window.addEventListener('pageshow', function (e) { if (e.persisted) clearNames(); });
  } catch (e) {}
})();