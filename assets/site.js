// JJ Associates — portfolio behaviour. Everything degrades to plain links and visible content without JS.
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  // Reveal on scroll. Runs first, and content is only hidden ('js' class) once the observer exists,
  // so an error anywhere else can never leave the page blank. What is on screen at load is shown at once; the rest
  // starts 15 % below the screen and is short (site.css), so it is in place before the eye arrives. Things that come
  // into view together arrive in reading order, 70 ms apart (at most 280 ms).
  var revealables = document.querySelectorAll('[data-reveal]');
  try {
    if ('IntersectionObserver' in window && !reduce) {
      var io = new IntersectionObserver(function (entries) {
        var k = 0;
        each(entries, function (en) {
          if (!en.isIntersecting) return;
          var el = en.target;
          if (k) {
            el.style.setProperty('--d', Math.min(k, 4) * 70 + 'ms');
            el.addEventListener('transitionend', function () { el.style.removeProperty('--d'); }, { once: true });
          }
          k++;
          el.classList.add('is-in'); io.unobserve(el);
        });
      }, { rootMargin: '0px 0px 15% 0px', threshold: 0 });
      // A drawing that animates in place (the box section hands itself to io.observe once its SVG is in) waits until it
      // is properly on screen, so the eye sees it draw rather than arriving half way through.
      var drawIO = new IntersectionObserver(function (entries) {
        each(entries, function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); drawIO.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
      var revealObserve = io.observe;
      io.observe = function (el) { if (el.hasAttribute('data-reveal')) revealObserve.call(io, el); else drawIO.observe(el); };
      var vh = window.innerHeight;
      each(revealables, function (el) { if (el.getBoundingClientRect().top < vh) el.classList.add('is-in'); else io.observe(el); });
      doc.classList.add('js');
    }
  } catch (e) { doc.classList.remove('js'); }
  window.addEventListener('beforeprint', function () { each(revealables, function (el) { el.classList.add('is-in'); }); });

  // Header: transparent over the dark hero, solid once the hero has scrolled away or the menu is open.
  // Phones and tablets: it steps aside while you read down and comes back on the first move up ('is-away'). Never
  // near the top, never while the menu is open or keyboard focus is in it, never with reduced motion.
  var header = document.querySelector('.site-header');
  var hero = document.querySelector('.hero, .case-hero');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('nav');
  var lastY = window.scrollY;
  var small = window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;
  var keyFocusIn = function (el) { try { return !!el.querySelector(':focus-visible'); } catch (e) { return el.contains(document.activeElement); } };
  function updateHeader() {
    if (!header) return;
    var y = window.scrollY, dy = y - lastY;
    var limit = hero ? hero.offsetHeight - 90 : 10;
    var menuOpen = !!(nav && nav.classList.contains('is-open'));
    header.classList.toggle('is-scrolled', y > 24);
    header.classList.toggle('is-solid', menuOpen || y > limit || !hero);
    if (reduce || !small || !small.matches || menuOpen || y < 200 || keyFocusIn(header)) { header.classList.remove('is-away'); lastY = y; }
    else if (dy > 6) { header.classList.add('is-away'); lastY = y; }
    else if (dy < -6) { header.classList.remove('is-away'); lastY = y; }
  }
  try {
    updateHeader();
    if (header) header.addEventListener('focusin', function () { header.classList.remove('is-away'); });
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

  // Section-cut cards: behind each featured render sits the drawing it was built from. Only on devices that can hover:
  // a sheet tab names the drawing at rest; the drawings download when the grid comes within one screen (or on the first
  // pointer or focus over it), never on page load. A card's cut only opens once its own drawing has decoded (has-alt),
  // so it never sweeps onto an empty panel. Once the first one has decoded, the first card opens its cut a little, once,
  // when it is in view (not with reduced motion, not while it is hovered). Touch devices never download the drawings.
  try {
    var wg = document.querySelector('.work-grid.is-featured') || document.querySelector('.work-grid');
    if (wg && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      each(wg.querySelectorAll('.card-cut[data-tag]'), function (c) {
        var t = document.createElement('span'); t.className = 'card-sheet'; t.setAttribute('aria-hidden', 'true');
        t.textContent = c.getAttribute('data-tag'); c.parentNode.appendChild(t);
      });
      var peek = function () {
        var card = wg.querySelector('.card'), alt = card && card.querySelector('.card-alt'), media = card && card.querySelector('.card-media');
        if (reduce || !alt || !media || !('IntersectionObserver' in window)) return;
        var watch = function () {
          var seen = new IntersectionObserver(function (es) {
            if (!es[0].isIntersecting) return;
            seen.disconnect();
            if (card.matches(':hover') || card.matches(':focus-within')) return;
            var end = function () { card.classList.remove('is-peek'); };
            media.addEventListener('animationend', end, { once: true });
            setTimeout(end, 3600);
            card.classList.add('is-peek');
          }, { threshold: 0.6 });
          seen.observe(card);
        };
        if (alt.decode) alt.decode().then(watch, function () {}); else alt.addEventListener('load', watch, { once: true });
      };
      var near = null, loaded = false;
      var ready = function (im) {
        var m = im.closest('.card-media'), ok = function () { if (m) m.classList.add('has-alt'); };
        if (im.decode) im.decode().then(ok, function () {}); else if (im.complete && im.naturalWidth) ok(); else im.addEventListener('load', ok, { once: true });
      };
      var loadAlts = function () {
        if (loaded) return; loaded = true;
        wg.removeEventListener('pointerover', loadAlts); wg.removeEventListener('focusin', loadAlts);
        if (near) near.disconnect();
        each(wg.querySelectorAll('.card-alt[data-src]'), function (im) { if (im.getAttribute('data-srcset')) im.srcset = im.getAttribute('data-srcset'); im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); ready(im); });
        peek();
      };
      wg.addEventListener('pointerover', loadAlts); wg.addEventListener('focusin', loadAlts);
      if ('IntersectionObserver' in window) {
        near = new IntersectionObserver(function (es) { if (es[0].isIntersecting) loadAlts(); }, { rootMargin: '100% 0px' });
        var watchNear = function () { if (!loaded) near.observe(wg); };   // after the page's own pictures, so the hero is never slowed
        if (document.readyState === 'complete') watchNear(); else window.addEventListener('load', watchNear, { once: true });
      }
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
  // A set of three or more gets a rail of its sheets beside the stage on wide screens, built only when the viewer opens, from the
  // small files the page already lists. On phones a swipe changes sheet, and a very wide sheet opens at the height of the screen.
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
      '<button type="button" class="lb-zoom" aria-label="Zoom to full size">' + svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6"/><path class="lb-z-plus" d="M11 8v6"/>') + '<span class="lb-hide-sm">Full size</span></button>' +
      '<button type="button" class="lb-close" aria-label="Close viewer">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button>' +
      '</div></div>' +
      '<div class="lb-rail" role="group" aria-label="Pictures in this set" hidden></div>' +
      '<div class="lb-stage"><img alt="" draggable="false"></div>' +
      '<div class="lb-bottom"><div class="lb-cap" aria-live="polite"></div><div class="lb-nav">' +
      '<button type="button" class="lb-prev" aria-label="Previous image">' + svg('<path d="M15 5l-7 7 7 7"/>') + '</button>' +
      '<button type="button" class="lb-next" aria-label="Next image">' + svg('<path d="M9 5l7 7-7 7"/>') + '</button>' +
      '</div></div>';
    document.body.appendChild(lb);

    var stage = lb.querySelector('.lb-stage'), img = stage.querySelector('img'), cap = lb.querySelector('.lb-cap'), count = lb.querySelector('.lb-count'), rail = lb.querySelector('.lb-rail');
    var zoomBtn = lb.querySelector('.lb-zoom'), zoomLabel = zoomBtn.querySelector('.lb-hide-sm'), prevBtn = lb.querySelector('.lb-prev'), nextBtn = lb.querySelector('.lb-next');
    var small = window.matchMedia('(max-width: 900px)'), group = [], index = 0, lastFocus = null, loadToken = 0, anim = null, clearTimer = 0, preTimer = 0;
    var saveData = !!(navigator.connection && navigator.connection.saveData);
    var v = { s: 1, x: 0, y: 0, fit: 1, W: 1, H: 1, full: '', want: '' };

    // Keep keyboard focus inside the viewer while it is open.
    var setInert = function (on) { each(document.body.children, function (el) { if (el !== lb) el.inert = on; }); };
    var abs = function (u) { var a = document.createElement('a'); a.href = u; return a.href; };
    var mid = function (th) { var m = th && (th.getAttribute('srcset') || '').match(/([^ ,]+) 1600w/); return m ? abs(m[1]) : null; };
    var groupOf = function (t) { var g = t.getAttribute('data-group'); return g ? triggers.filter(function (x) { return x.getAttribute('data-group') === g; }) : [t]; };
    var sheetId = function (t) { return t.getAttribute('data-sheet') || ((t.getAttribute('data-group') || 'image') + '-' + (groupOf(t).indexOf(t) + 1)); };
    var zoomed = function () { return v.s > v.fit * 1.02; };
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    // A sheet's caption: its number, title and one-line note from the plate on the page, or else the link's own caption.
    var partsOf = function (t) {
      var fig = t.closest('figure'), q = function (s) { var e = fig && fig.querySelector('figcaption ' + s); return e ? e.textContent.trim() : ''; };
      var title = q('.sheet-title'), th = t.querySelector('img');
      return title ? { no: q('.sheet-no'), title: title, note: q('.sheet-note') } : { no: '', title: t.getAttribute('data-caption') || (th ? th.alt : ''), note: '' };
    };
    // A rail picture: the copy the page already shows if it has loaded, else the smallest file in its srcset. The Enlarge link of a
    // layer viewer has no picture of its own, so it borrows the page's other copy of the same file.
    var thumbOf = function (t) {
      var full = abs(t.getAttribute('href')), th = t.querySelector('img');
      if (!th) th = Array.prototype.filter.call(document.querySelectorAll('img[srcset]'), function (im) { return abs(im.getAttribute('src') || '') === full; })[0];
      if (!th) return full;
      if (th.complete && th.naturalWidth && th.currentSrc) return th.currentSrc;
      var c = (th.getAttribute('srcset') || '').split(',').map(function (s) { var p = s.trim().split(/\s+/); return { u: p[0], w: parseInt(p[1], 10) || 1e9 }; }).sort(function (a, b) { return a.w - b.w; })[0];
      return c && c.u ? abs(c.u) : (th.currentSrc || th.src);
    };
    var buildRail = function () {
      rail.textContent = ''; rail.hidden = group.length < 3;
      if (rail.hidden) return;
      var labelled = group.some(function (t) { return partsOf(t).no; });
      group.forEach(function (t, k) {
        var p = partsOf(t), b = document.createElement('button'), pic = document.createElement('span'), im = document.createElement('img');
        b.type = 'button'; b.className = 'lb-thumb' + (t.hasAttribute('data-photo') ? ' is-photo' : ''); b.tabIndex = -1;
        b.setAttribute('aria-label', (p.no ? p.no + ' · ' : '') + p.title);
        pic.className = 'lb-thumb-pic';
        im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false;
        // A drawing keeps its own proportions (full width, or as high as a 4:3 picture when upright), so the set reads as a stack
        // of sheets with even gaps and the frame hugs the paper. Photographs fill a 4:3 cell.
        var th = t.querySelector('img'), rr = (+t.getAttribute('data-w') || +(th && th.getAttribute('width')) || 4) / (+t.getAttribute('data-h') || +(th && th.getAttribute('height')) || 3);
        if (!t.hasAttribute('data-photo')) { im.style.aspectRatio = String(rr); im.style.width = (rr >= 4 / 3 ? 100 : rr / (4 / 3) * 100) + '%'; }
        im.onerror = function () { if (im.parentNode) im.parentNode.removeChild(im); };
        im.src = thumbOf(t);
        pic.appendChild(im); b.appendChild(pic);
        if (labelled) { var n = document.createElement('span'); n.className = 'lb-thumb-no'; n.textContent = p.no || ' '; b.appendChild(n); }
        b.addEventListener('click', function () { if (k !== index) show(k, k > index ? 1 : -1); });
        rail.appendChild(b);
      });
    };
    // Keep the current sheet in the middle of the rail.
    var toThumb = function (b, smooth) {
      if (!rail.clientHeight) return;
      var top = Math.max(0, b.offsetTop - (rail.clientHeight - b.offsetHeight) / 2);
      if (smooth && !reduce && rail.scrollTo) rail.scrollTo({ top: top, behavior: 'smooth' }); else rail.scrollTop = top;
    };
    // The sheets either side are fetched once this one is in, so paging through a set is instant (never on Save-Data).
    var preload = function () {
      clearTimeout(preTimer);
      if (saveData || group.length < 2) return;
      preTimer = setTimeout(function () {
        if (!lb.classList.contains('is-open')) return;
        (small.matches ? [1] : [1, -1]).forEach(function (d) {
          var t = group[(index + d + group.length) % group.length], im = new Image();
          im.src = (small.matches && mid(t.querySelector('img'))) || abs(t.getAttribute('href'));
        });
      }, 600);
    };
    var apply = function () {
      if (anim) { anim.cancel(); anim = null; }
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
      v.want = src;
      lb.classList.add('is-loading');
      hi.onload = hi.onerror = function () { if (token !== loadToken) return; if (hi.naturalWidth) img.src = src; v.want = ''; lb.classList.remove('is-loading'); };
      hi.src = src;
    };
    var zoomAt = function (s, cx, cy) {
      s = Math.min(Math.max(2, v.fit), Math.max(v.fit, s));
      var k = s / v.s;
      v.x = cx - (cx - v.x) * k; v.y = cy - (cy - v.y) * k; v.s = s;
      settle(); apply();
      if (zoomed() && img.src !== v.full && v.want !== v.full) swap(v.full);
    };
    // Wide screens keep the sheet clear of the edge arrows.
    var fit = function () {
      var r = stage.getBoundingClientRect(), px = small.matches ? 8 : (group.length > 1 ? 72 : 40), py = small.matches ? 8 : 24;
      v.fit = Math.min((r.width - 2 * px) / v.W, (r.height - 2 * py) / v.H, 1);
      v.s = v.fit; settle(); apply();
      zoomBtn.hidden = v.fit >= 1;
    };
    // dir: 1 or -1 when paging (the new sheet comes in from that side), 0 when the viewer opens.
    var show = function (i, dir) {
      if (!group.length) return;
      index = (i + group.length) % group.length;
      var t = group[index], th = t.querySelector('img');
      v.W = +t.getAttribute('data-w') || +(th && th.getAttribute('width')) || 1600; v.H = +t.getAttribute('data-h') || +(th && th.getAttribute('height')) || 1000; v.full = abs(t.getAttribute('href'));
      img.alt = th ? th.alt : '';
      // Caption first (its height sets the stage's): the sheet number, its title and the plate's one-line note from the page.
      var p = partsOf(t), add = function (cls, text) { var s = document.createElement('span'); s.className = cls; s.textContent = text; cap.appendChild(s); cap.appendChild(document.createTextNode(' ')); };
      cap.textContent = '';
      add('sr-only', (index + 1) + ' of ' + group.length + ': ');
      if (p.no) add('lb-no', p.no);
      add('lb-title', p.title || img.alt);
      if (p.note) add('lb-note', p.note);
      count.textContent = two(index + 1) + ' / ' + two(group.length);
      prevBtn.hidden = nextBtn.hidden = group.length < 2;
      // Phones and small tablets: a drawing more than 2.2 times as wide as it is high (a schedule, a strip of details) is too small
      // to read when fitted to the width, so it opens at the height of the stage, left edge first. Drag along it; tap, pinch or 0
      // shows it whole; at its end a further swipe goes on to the next sheet.
      var r = stage.getBoundingClientRect(), tall = 0;
      if (small.matches && !t.hasAttribute('data-photo') && v.W / v.H > 2.2 && v.H * Math.min((r.width - 16) / v.W, 1) < r.height * 0.4) tall = Math.min(1, (r.height - 16) / v.H);
      var first = tall ? v.full : ((small.matches && mid(th)) || v.full);
      img.style.width = v.W + 'px'; img.style.height = v.H + 'px';
      img.classList.toggle('is-photo', t.hasAttribute('data-photo'));
      loadToken++; v.want = ''; lb.classList.remove('is-loading');
      if (th && th.currentSrc && th.complete && th.naturalWidth) { img.src = th.currentSrc; if (img.src !== first) swap(first); }   // the thumbnail is in the cache, so the sheet appears at once
      else { img.removeAttribute('src'); swap(first); }
      img.style.opacity = '';
      try { history.replaceState(history.state, '', location.pathname + location.search + '#sheet=' + encodeURIComponent(sheetId(t))); } catch (e) {}
      fit();
      if (tall > v.fit * 1.2) zoomAt(tall, 0, r.height / 2);
      each(rail.children, function (b, k) { if (k === index) { b.setAttribute('aria-current', 'true'); toThumb(b, !!dir); } else b.removeAttribute('aria-current'); });
      if (dir && !reduce && img.animate) {
        var at = function (dx) { return 'translate(' + (v.x + dx) + 'px,' + v.y + 'px) scale(' + v.s + ')'; };
        try { anim = img.animate([{ opacity: 0, transform: at(dir * 36) }, { opacity: 1, transform: at(0) }], { duration: 280, easing: 'cubic-bezier(.2, .7, .2, 1)' }); } catch (e) { anim = null; }
      }
      preload();
    };
    // Opening adds one history entry, so the phone's Back button (or the browser's) closes the viewer instead of leaving the page.
    // While it is open the page cannot scroll, so the Back step that closes it must not restore an old scroll position either:
    // that would undo bringing the last sheet's plate into view (shut). Restoration goes back to normal after the step.
    var pushed = false, heldScroll = false, scrollMode = 'auto';
    try { scrollMode = history.scrollRestoration || 'auto'; } catch (e) {}
    var open = function (t) {
      clearTimeout(clearTimer);
      group = groupOf(t); lastFocus = t;
      if ('scrollRestoration' in history) { try { history.scrollRestoration = 'manual'; heldScroll = true; } catch (e) {} }   // before the push: the mode belongs to each entry
      try { history.pushState({ lb: 1 }, '', location.pathname + location.search + '#sheet=' + encodeURIComponent(sheetId(t))); pushed = true; } catch (e) { pushed = false; }
      if (!pushed && heldScroll) { heldScroll = false; try { history.scrollRestoration = scrollMode; } catch (e) {} }
      buildRail();
      lb.classList.toggle('has-rail', !rail.hidden);
      lb.classList.add('is-open');
      doc.classList.add('lb-on');   // the page keeps its scrollbar gutter, so nothing behind the fading viewer shifts
      document.body.classList.add('lb-lock');
      setInert(true);
      show(group.indexOf(t), 0);
      lb.querySelector('.lb-close').focus();
      // First use on a touch screen: one short tip, once per visit.
      try {
        if (group.length > 1 && window.matchMedia('(pointer: coarse)').matches && !sessionStorage.getItem('lbTip')) {
          sessionStorage.setItem('lbTip', '1');
          var tip = document.createElement('p'); tip.className = 'lb-tip'; tip.setAttribute('aria-hidden', 'true'); tip.textContent = 'Swipe for the next sheet · pinch to zoom';
          lb.appendChild(tip); setTimeout(function () { if (tip.parentNode) tip.parentNode.removeChild(tip); }, 3400);
        }
      } catch (e) {}
    };
    var shut = function () {
      lb.classList.remove('is-open', 'is-zoomed', 'is-loading');
      doc.classList.remove('lb-on');
      document.body.classList.remove('lb-lock');
      loadToken++; v.want = ''; clearTimeout(preTimer);
      setInert(false);
      var t = group[index] || lastFocus;
      if (t) {
        // Focus returns to the plate of the last sheet seen; after a deep link or paging it may be off screen, so bring it into view first.
        var tr = t.getBoundingClientRect();
        if (tr.bottom <= 0 || tr.top >= window.innerHeight) { try { t.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (x) { t.scrollIntoView(); } }
        t.focus({ preventScroll: true });
      }
      // The viewer fades out with its sheet still in it, then lets the sheet and the rail go.
      clearTimeout(clearTimer);
      clearTimer = setTimeout(function () { if (lb.classList.contains('is-open')) return; if (anim) { anim.cancel(); anim = null; } img.removeAttribute('src'); img.style.opacity = ''; rail.textContent = ''; }, 320);
    };
    var close = function () {
      if (!lb.classList.contains('is-open')) return;
      shut();
      if (pushed) { pushed = false; try { history.back(); } catch (e) {} }
      else { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} }
    };
    window.addEventListener('popstate', function () {
      if (lb.classList.contains('is-open')) { pushed = false; shut(); }
      if (heldScroll) { heldScroll = false; setTimeout(function () { try { history.scrollRestoration = scrollMode; } catch (e) {} }, 250); }
    });
    triggers.forEach(function (t) {
      t.addEventListener('click', function (e) { if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(t); });
    });
    lb.querySelector('.lb-close').addEventListener('click', close);
    prevBtn.addEventListener('click', function () { show(index - 1, -1); });
    nextBtn.addEventListener('click', function () { show(index + 1, 1); });
    zoomBtn.addEventListener('click', function () { var r = stage.getBoundingClientRect(); zoomAt(zoomed() ? v.fit : 1, r.width / 2, r.height / 2); });
    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = stage.getBoundingClientRect();
      zoomAt(v.s * Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    var pts = {}, drag = null, pinch = null, moved = false, swipe = null;
    var ptList = function () { return Object.keys(pts).map(function (k) { return pts[k]; }); };
    var dist2 = function (p) { return Math.sqrt(Math.pow(p[0].x - p[1].x, 2) + Math.pow(p[0].y - p[1].y, 2)) || 1; };
    stage.addEventListener('pointerdown', function (e) {
      if (anim) { anim.cancel(); anim = null; }
      try { stage.setPointerCapture(e.pointerId); } catch (x) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      moved = false;
      var p = ptList();
      if (p.length === 2) { pinch = { d: dist2(p), s: v.s }; drag = null; swipe = null; apply(); img.style.opacity = ''; }
      else {
        drag = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y };
        // One finger on a sheet that fits the screen: swipe sideways for the next sheet, down to close.
        swipe = (e.pointerType !== 'mouse' && !zoomed()) ? { x: e.clientX, y: e.clientY } : null;
        // One finger on an enlarged sheet: a pull past the edge it already sits at turns the page, and a pull down closes the
        // viewer when the sheet already fits the height of the screen (the wide sheets that open at full height on phones).
        if (e.pointerType !== 'mouse' && zoomed()) {
          var r = stage.getBoundingClientRect(), w = v.W * v.s, h = v.H * v.s;
          drag.edge = { l: v.x >= -1, r: v.x <= r.width - w + 1, v: h <= r.height + 1 };
        }
      }
    });
    stage.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var r = stage.getBoundingClientRect(), p = ptList();
      if (pinch && p.length === 2) { moved = true; zoomAt(pinch.s * dist2(p) / pinch.d, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top); return; }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (zoomed()) {
        stage.classList.add('is-dragging');
        var nx = drag.vx + dx, ny = drag.vy + dy, ed = drag.edge, ox = 0, oy = 0;
        v.x = nx; v.y = ny; settle();
        if (ed) {
          if (group.length > 1 && Math.abs(dx) > Math.abs(dy) && ((nx > v.x && ed.l) || (nx < v.x && ed.r))) ox = nx - v.x;
          if (ed.v && dy > Math.abs(dx)) oy = Math.max(0, ny - v.y);
        }
        drag.ox = ox; drag.oy = oy;
        if (ox || oy) {   // the sheet gives a little past its edge, so the pull is visible before it commits
          img.style.transform = 'translate(' + (v.x + ox * 0.4) + 'px,' + (v.y + oy * 0.5) + 'px) scale(' + v.s + ')';
          img.style.opacity = oy ? String(Math.max(0.4, 1 - oy / 420)) : '';
        }
        else { img.style.opacity = ''; apply(); }
      }
      else if (swipe && moved) {
        // The sheet follows the finger, so the gesture is visible before it commits.
        var sx = Math.abs(dx) > Math.abs(dy) ? (group.length > 1 ? dx : dx / 4) : 0, sy = Math.abs(dy) >= Math.abs(dx) ? Math.max(0, dy) : 0;
        img.style.transform = 'translate(' + (v.x + sx) + 'px,' + (v.y + sy) + 'px) scale(' + v.s + ')';
        img.style.opacity = sy ? String(Math.max(0.35, 1 - sy / 420)) : '';
      }
    });
    var lift = function (e) {
      delete pts[e.pointerId];
      var p = ptList();
      if (p.length < 2) pinch = null;
      if (p.length === 1) { drag = { x: p[0].x, y: p[0].y, vx: v.x, vy: v.y }; swipe = null; }
      if (!p.length) {
        var d = drag; drag = null; stage.classList.remove('is-dragging');
        if (swipe && e.type === 'pointerup' && !zoomed()) {
          var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y, ax = Math.abs(dx), ay = Math.abs(dy);
          swipe = null;
          if (group.length > 1 && ax > 56 && ax > ay * 1.4) { moved = true; show(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); return; }
          if (dy > 96 && ay > ax * 1.4) { moved = true; close(); return; }
        }
        swipe = null;
        if (d && e.type === 'pointerup' && (d.ox || d.oy)) {
          var ox = Math.abs(d.ox || 0), oy = Math.abs(d.oy || 0);
          if (ox > 90 && ox > oy * 1.4) { moved = true; show(index + (d.ox < 0 ? 1 : -1), d.ox < 0 ? 1 : -1); return; }
          if (oy > 110 && oy > ox * 1.4) { moved = true; close(); return; }
        }
        // Anything that did not commit eases back into place.
        var from = img.style.transform, op = img.style.opacity;
        img.style.opacity = ''; apply();
        if (from && from !== img.style.transform && !reduce && img.animate) { try { anim = img.animate([{ transform: from, opacity: op || 1 }, { transform: img.style.transform, opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2, .7, .2, 1)' }); } catch (x) { anim = null; } }
      }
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
      else if (k === 'ArrowRight') show(index + 1, 1);
      else if (k === 'ArrowLeft') show(index - 1, -1);
      else if ((k === 'Home' || k === 'End') && group.length > 1) { e.preventDefault(); var to = k === 'Home' ? 0 : group.length - 1; if (to !== index) show(to, to > index ? 1 : -1); }
      else if (k === '+' || k === '=') zoomAt(v.s * 1.25, r.width / 2, r.height / 2);
      else if (k === '-' || k === '_') zoomAt(v.s / 1.25, r.width / 2, r.height / 2);
      else if (k === '0') zoomAt(v.fit, r.width / 2, r.height / 2);
      else if (k === 'z') zoomAt(zoomed() ? v.fit : 1, r.width / 2, r.height / 2);
      else if (k === 'Tab') {
        // Fallback trap for browsers without `inert`.
        var b = Array.prototype.filter.call(lb.querySelectorAll('button:not([tabindex="-1"])'), function (x) { return x.offsetParent && !x.hidden; });
        var first = b[0], last = b[b.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.addEventListener('resize', function () { if (lb.classList.contains('is-open')) fit(); });
    // A link such as page.html#sheet=S-04 opens that sheet directly (when the page loads, or when only the hash changes).
    var fromHash = function () {
      var deep = /^#sheet=(.+)$/.exec(location.hash), want, hit;
      if (!deep || lb.classList.contains('is-open')) return;
      try { want = decodeURIComponent(deep[1]); } catch (e) { return; }
      hit = triggers.filter(function (t) { return sheetId(t) === want; })[0];
      // The page itself stays the entry below, so Back closes the sheet and leaves you on the page.
      if (hit) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} open(hit); }
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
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
      // Phones: the chapters are one row of chips that scrolls sideways; it keeps the current chapter in view (sideways only).
      var list = film.querySelector('.film-notes'), shown = null, still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      var follow = function (b) {
        if (!b || b === shown || !list) return; shown = b;
        if (list.scrollWidth <= list.clientWidth + 2) return;
        var lr = list.getBoundingClientRect(), br = b.getBoundingClientRect(), x = Math.max(0, list.scrollLeft + br.left - lr.left - (lr.width - br.width) / 2);
        try { list.scrollTo({ left: x, behavior: still ? 'auto' : 'smooth' }); } catch (x2) { list.scrollLeft = x; }
      };
      var play = function (t, keep) {
        if (!video) {
          video = document.createElement('video');
          video.controls = true; video.playsInline = true; video.muted = true; video.preload = 'auto';
          video.setAttribute('width', '1920'); video.setAttribute('height', '1080');
          video.setAttribute('aria-label', 'Walkthrough film of Masjid al-Ikhlas, 70 seconds, no sound');
          var poster = frame.querySelector('img'); if (poster) video.poster = poster.currentSrc || poster.src;
          video.src = window.matchMedia('(min-width: 1100px)').matches ? film.getAttribute('data-src') : film.getAttribute('data-src-small');
          frame.textContent = ''; frame.appendChild(video);
          video.addEventListener('timeupdate', function () { var cur = null; each(notes, function (b) { if (+b.getAttribute('data-t') <= video.currentTime + 0.25) cur = b; }); each(notes, function (b) { if (b === cur) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); follow(cur); });
        }
        if (t != null) { try { video.currentTime = t; } catch (x) { video.addEventListener('loadedmetadata', function () { video.currentTime = t; }, { once: true }); } }
        var pr = video.play(); if (pr && pr.catch) pr.catch(function () {});
        if (keep) { var fr = frame.getBoundingClientRect(); if (fr.bottom < 80 || fr.top > window.innerHeight - 80) frame.scrollIntoView({ block: 'center' }); }
        else video.focus();
      };
      film.querySelector('.film-start').addEventListener('click', function (e) { e.preventDefault(); play(null); });
      each(notes, function (b) { b.disabled = false; b.addEventListener('click', function (e) { play(+b.getAttribute('data-t'), e.detail === 0); }); });   // shipped disabled: without JS they are a plain chapter list
    });
  } catch (e) {}
})();
// ——— 13 Dec: system layer viewer, work filter, reading progress, current section, page-transition names ———
(function () {
  var doc = document, root = doc.documentElement;
  function all(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // System layer viewer. A key switches its system off and on. Pointing at a key with a mouse, or reaching it with the keyboard,
  // shows that system on its own; on a touch screen a tap shows it on its own and a second tap shows them all again (the building
  // key keeps its on and off). "Show all" appears once anything is hidden and puts every layer back.
  try {
    all('[data-sysview]').forEach(function (view) {
      var stage = view.querySelector('.sysview-stage'), box = view.querySelector('.sysview-keys'); if (!stage || !box) return;
      var keys = [], pin = null, peek = null, touchAt = 0, quiet = false, more = null;
      all('.sv-key', box).forEach(function (k) {
        var el = stage.querySelector('img[data-layer="' + k.getAttribute('data-layer') + '"]');
        if (el) keys.push({ k: k, el: el, base: el.classList.contains('sv-base') });
      });
      if (!keys.length) return;
      var head = doc.createElement('span'); head.className = 'sv-head label'; head.setAttribute('aria-hidden', 'true');
      head.textContent = /^layer/i.test(box.getAttribute('aria-label') || '') ? 'Layers' : 'Systems';
      box.insertBefore(head, box.firstChild);
      var reset = doc.createElement('button'); reset.type = 'button'; reset.className = 'sv-key sv-all';
      reset.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>Show all';
      // Phones: the key row scrolls sideways, so "Show all" sits on the picture's top-left corner where it is always in sight.
      var narrow = window.matchMedia ? window.matchMedia('(max-width: 640px)') : null;
      var place = function () { var host = narrow && narrow.matches ? stage : box; if (reset.parentNode !== host) host.appendChild(reset); };
      place(); if (narrow) { if (narrow.addEventListener) narrow.addEventListener('change', place); else if (narrow.addListener) narrow.addListener(place); }
      var on = function (o) { return o.k.getAttribute('aria-pressed') === 'true'; };
      var render = function () {
        var lit = peek && on(peek) ? peek : (pin && on(pin) ? pin : null);
        keys.forEach(function (o) { o.el.classList.toggle('is-off', !on(o)); o.el.classList.toggle('is-solo', o === lit); o.k.classList.toggle('is-lit', o === lit); if (o === lit) o.k.setAttribute('aria-current', 'true'); else o.k.removeAttribute('aria-current'); });
        if (lit) stage.setAttribute('data-solo', lit.k.getAttribute('data-layer')); else stage.removeAttribute('data-solo');
        box.classList.toggle('is-pinned', !!pin);
        reset.classList.toggle('is-shown', !!pin || keys.some(function (o) { return !on(o); }));
        if (more) more();
      };
      keys.forEach(function (o) {
        var k = o.k;
        k.addEventListener('pointerdown', function (e) { touchAt = e.pointerType === 'mouse' ? 0 : Date.now(); });
        k.addEventListener('click', function (e) {
          var touch = touchAt && e.detail !== 0 && Date.now() - touchAt < 1500; touchAt = 0;
          if (touch && !o.base) { if (pin === o) pin = null; else { pin = o; k.setAttribute('aria-pressed', 'true'); } }
          else { k.setAttribute('aria-pressed', on(o) ? 'false' : 'true'); if (!o.base) pin = null; }   // the building can go while a system stays lit
          render();
        });
        if (o.base) return;
        k.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { peek = o; render(); } });
        k.addEventListener('pointerleave', function () { if (peek === o) { peek = null; render(); } });
        k.addEventListener('focus', function () { var fv = false; try { fv = k.matches(':focus-visible'); } catch (x) {} if (fv && !quiet) { peek = o; render(); } });
        k.addEventListener('blur', function () { if (peek === o) { peek = null; render(); } });
      });
      reset.addEventListener('click', function () {
        var had = doc.activeElement === reset;
        keys.forEach(function (o) { o.k.setAttribute('aria-pressed', 'true'); });
        pin = null; peek = null; render();
        if (had) { quiet = true; keys[0].k.focus(); quiet = false; }   // it hides itself now, so focus stays with the keys
      });
      // Phones: the keys are one row that scrolls sideways; its far edge fades while more keys are to come.
      more = function () { box.classList.toggle('is-more', box.scrollWidth - box.clientWidth - box.scrollLeft > 4); };
      box.addEventListener('scroll', more, { passive: true }); window.addEventListener('resize', more); more();
      render();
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
          try { var vt = doc.startViewTransition(function () { apply(tag); }); vt.finished.then(done, done); if (vt.ready) vt.ready.catch(function () {}); } catch (x) { done(); apply(tag); }   // a quick second click skips the running transition; its ready promise then rejects, which is expected, so it is caught
        });
      });
    }
  } catch (e) {}

  // Reading progress, case studies only (a long-read aid, not a home-page ornament): it runs along the header's own hairline.
  try {
    var progHost = doc.querySelector('.site-header');
    if (!progHost || !doc.querySelector('.case-hero')) throw 0;
    var prog = doc.createElement('div'); prog.className = 'scroll-progress'; prog.setAttribute('aria-hidden', 'true'); progHost.appendChild(prog);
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

  // (14 Dec) The count-up on key figures was removed: a site whose pitch is traceable numbers never shows a wrong one, even for a second.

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
// ===== LANE G · global finish: header, reveals, scrolling =====
// Long in-page jumps (a menu link from the cover to the contact, more than two and a half screens away) go there at once
// instead of a long smooth scroll through the whole page; short ones keep the smooth scroll. The target's own reveals
// are shown at once, so it never arrives blank. Nothing here runs with reduced motion (the page never scrolls smoothly then).
(function () {
  'use strict';
  try {
    var root = document.documentElement;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var strip = function (p) { return p.replace(/index\.html$/, ''); };
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href*="#"]');
      if (!a || a.target === '_blank' || a.hasAttribute('download') || !a.hash || a.hash === '#') return;
      if (a.origin !== location.origin || strip(a.pathname) !== strip(location.pathname)) return;
      var t; try { t = document.getElementById(decodeURIComponent(a.hash.slice(1))); } catch (err) { return; }
      if (!t || Math.abs(t.getBoundingClientRect().top) < window.innerHeight * 2.5) return;
      root.classList.add('g-jump');   // site.css: no reveal transitions while this is on
      Array.prototype.forEach.call(t.querySelectorAll('[data-reveal]'), function (el) { el.classList.add('is-in'); });
      if (t.hasAttribute('data-reveal')) t.classList.add('is-in');
      root.style.scrollBehavior = 'auto';
      setTimeout(function () { root.style.scrollBehavior = ''; root.classList.remove('g-jump'); }, 150);
    });
  } catch (e) {}
})();
// ===== end LANE G =====
// ===== LANE H · home page =====
// Phones and tablets: the rows that scroll sideways (more work, MEP models, method steps; reviews on phones) get a counter
// and a progress rule, and the rows whose items cannot take focus become keyboard-scrollable groups. Without JS the rows
// still scroll. Built at load, or later when a rotated phone or a resized window comes into range.
(function () {
  try {
    var mq = window.matchMedia && window.matchMedia('(max-width: 900px)');
    if (!mq) return;
    var pad = function (x) { return (x < 10 ? '0' : '') + x; };
    var buildRails = function () { Array.prototype.forEach.call(document.querySelectorAll('#work .work-grid.is-compact, #solved .solved, #method .pipeline, #reviews .quotes'), function (r) {
      if (getComputedStyle(r).overflowX !== 'auto') return;
      var n = r.children.length; if (n < 2) return;
      var next = r.nextElementSibling; if (next && next.classList.contains('rail-meta')) return;
      if (!r.classList.contains('work-grid') && !r.classList.contains('solved')) {   // the work rows and the problems solved are links already; reviews and steps are not
        r.setAttribute('tabindex', '0'); r.setAttribute('role', 'group');
        r.setAttribute('aria-label', r.classList.contains('quotes') ? 'Client reviews, scroll sideways' : 'Method steps, scroll sideways');
      }
      var p = document.createElement('p'); p.className = 'rail-meta label'; p.setAttribute('aria-hidden', 'true');
      var c = document.createElement('span'), bar = document.createElement('i'); p.appendChild(c); p.appendChild(bar);
      var queued = false;
      var set = function () {
        queued = false;
        var w = r.children[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(r).columnGap) || 12), k = Math.min(n, Math.round(r.scrollLeft / w) + 1);
        if (r.scrollLeft + r.clientWidth >= r.scrollWidth - 2) k = n;
        c.textContent = pad(k) + ' / ' + pad(n); bar.style.setProperty('--p', (k / n).toFixed(3));
      };
      r.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(set); } }, { passive: true });
      window.addEventListener('resize', set);
      r.parentNode.insertBefore(p, r.nextSibling); set();
    }); };
    if (mq.matches) buildRails();
    var change = function () { if (mq.matches) buildRails(); };
    [mq, window.matchMedia('(max-width: 640px)')].forEach(function (q) {   // 640: the reviews become a row on phones only
      if (q.addEventListener) q.addEventListener('change', change); else if (q.addListener) q.addListener(change);
    });
  } catch (e) {}
})();
// Phones: the six services fold into an accordion (the first one open). Each heading becomes a button with aria-expanded.
// Without JS, or above 640 px, every description stays open.
(function () {
  try {
    var mq = window.matchMedia && window.matchMedia('(max-width: 640px)');
    var box = document.querySelector('#services .services');
    if (!mq || !box) return;
    var sets = [];
    var build = function () {
      if (sets.length) return;
      box.classList.add('is-acc');
      Array.prototype.forEach.call(box.querySelectorAll('.service'), function (s, i) {
        var h = s.querySelector('h3'); if (!h) return;
        var b = document.createElement('button'); b.type = 'button'; b.className = 'service-toggle';
        var label = document.createElement('span'); label.innerHTML = h.innerHTML; b.appendChild(label);
        h.textContent = ''; h.appendChild(b);
        var set = function (open) { b.setAttribute('aria-expanded', String(open)); s.classList.toggle('is-shut', !open); };
        b.addEventListener('click', function () { set(b.getAttribute('aria-expanded') !== 'true'); });
        set(i === 0); sets.push(set);
      });
    };
    if (mq.matches) build();
    var change = function () { if (mq.matches) build(); else sets.forEach(function (set) { set(true); }); };
    if (mq.addEventListener) mq.addEventListener('change', change); else if (mq.addListener) mq.addListener(change);
  } catch (e) {}
})();
// ===== end LANE H =====
// ===== LANE K · case-study pages =====
// Sheet chips in the story ticks (<a class="sheet-ref" href="#plate-S-03">) open that sheet in the drawing viewer, and when the
// viewer closes, focus comes back to the chip. Without JS, or without the viewer, the chip is a plain link to the sheet on the page.
(function () {
  try {
    var chips = document.querySelectorAll('a.sheet-ref[href^="#plate-"]'), lb = document.querySelector('.lb'), back = null;
    if (!chips.length || !lb) return;
    Array.prototype.forEach.call(chips, function (c) {
      c.addEventListener('click', function (e) {
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        var fig = document.getElementById(c.getAttribute('href').slice(1)), t = fig && fig.querySelector('a[data-zoom]');
        if (!t) return;
        e.preventDefault(); back = c; t.click();
        if (!lb.classList.contains('is-open')) { back = null; fig.scrollIntoView(); }
      });
    });
    if ('MutationObserver' in window) {
      new MutationObserver(function () {
        if (back && !lb.classList.contains('is-open')) { var c = back; back = null; try { c.focus({ preventScroll: true }); } catch (x) { c.focus(); } }
      }).observe(lb, { attributes: true, attributeFilter: ['class'] });
    }
  } catch (e) {}
})();
// Phones: drawing sets and render galleries are rows that swipe sideways (CSS); each gets a counter and a progress rule.
(function () {
  try {
    var mq = window.matchMedia && window.matchMedia('(max-width: 640px)');
    if (!mq || !document.querySelector('.case-hero')) return;
    var pad = function (x) { return (x < 10 ? '0' : '') + x; };
    var build = function () {
      Array.prototype.forEach.call(document.querySelectorAll('.case-hero ~ section .plates, .case-hero ~ section .gallery'), function (r) {
        if (r.hasAttribute('data-rail') || getComputedStyle(r).overflowX !== 'auto') return;
        var n = r.children.length; if (n < 2) return;
        r.setAttribute('data-rail', '');
        var p = document.createElement('p'); p.className = 'rail-meta label'; p.setAttribute('aria-hidden', 'true');
        var c = document.createElement('span'), bar = document.createElement('i'); p.appendChild(c); p.appendChild(bar);
        var queued = false;
        var set = function () {
          queued = false;
          var w = r.children[0].getBoundingClientRect().width + (parseFloat(getComputedStyle(r).columnGap) || 12);
          var k = w > 0 ? Math.min(n, Math.round(r.scrollLeft / w) + 1) : 1;
          if (r.scrollLeft + r.clientWidth >= r.scrollWidth - 2) k = n;
          c.textContent = pad(k) + ' / ' + pad(n); bar.style.setProperty('--p', (k / n).toFixed(3));
        };
        r.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(set); } }, { passive: true });
        window.addEventListener('resize', set);
        r.parentNode.insertBefore(p, r.nextSibling); set();
      });
    };
    if (mq.matches) build();
    var change = function () { if (mq.matches) build(); };
    if (mq.addEventListener) mq.addEventListener('change', change); else if (mq.addListener) mq.addListener(change);
  } catch (e) {}
})();
// ===== end LANE K =====
