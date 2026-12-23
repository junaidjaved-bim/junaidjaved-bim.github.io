/* hero-model.js: a live reinforcement model for a hero stage. Plain WebGL 1, no libraries, no build step.
   Reads the "UPRB" file of the case-study viewer (int16 millimetres) and draws straight from the file bytes:
   bars as instanced ribbons with analytic anti-aliasing, additive light and depth fade; concrete as a faint shell.
   Poster first: the host keeps its still picture and the canvas fades in over it once the first frame is drawn.
   Any failure (no WebGL, software-only WebGL, fetch error, lost context) leaves the picture in place.
   HeroModel.mount(host, options) -> { setLook, setLayer, setProgress, pause, redraw, state, destroy }.
   The host fires "ready" with detail.sizes (the bar sizes in the file, for example T12, T16, T20, T32). Bar counts are never read.
   The host has the class "is-live" while the live model shows, and "is-still" while slow frames have stopped its movement: it tries again after 6 and after 20 seconds, then stays still. */
(function (root) {
  'use strict';
  var doc = document, RAD = Math.PI / 180, OPEN = 1e3, BUILT = 1950, INTRO = 2400;

  // c: quad corner (x = which end, y = side). p, q: the two ends of one bar segment in mm, one instance per segment.
  var VS_L = 'attribute vec2 c;attribute vec3 p,q;uniform mat4 m;uniform vec2 vp;uniform mediump float w;uniform vec4 dz;varying float vd;varying vec3 vf;' +
    'void main(){vec4 a=m*vec4(p,1.),b=m*vec4(q,1.);vec2 d=normalize((b.xy/b.w-a.xy/a.w)*vp+vec2(1e-5,0.));vec4 o=mix(a,b,c.x);float h=(w+1.)*.5;' +
    'o.xy+=vec2(-d.y,d.x)*c.y*h/vp*o.w;vd=c.y*h;vec3 s=mix(p,q,c.x)*.001;vf=vec3(s.y*dz.w,s.z,1.-clamp((o.w-dz.x)*dz.y,0.,1.)*dz.z);gl_Position=o;}';
  var VS_F = 'attribute vec3 p;uniform mat4 m;uniform vec4 dz;varying float vd;varying vec3 vf;void main(){vd=0.;vf=vec3(p.y*.001*dz.w,p.z*.001,1.);gl_Position=m*vec4(p,1.);}';
  // k: premultiplied colour. cut: x = section front along the box (m), y = build front in height (m), z = softness (m), w = glow at the front.
  var FS = 'precision mediump float;uniform vec4 k,cut;uniform float w;varying float vd;varying vec3 vf;' +
    'void main(){float e=min(cut.x-vf.x,cut.y-vf.y)/cut.z;gl_FragColor=k*(clamp((w+1.)*.5-abs(vd),0.,min(w,1.))*vf.z*clamp(e,0.,1.)*(1.+cut.w*clamp(1.-e*.2,0.,1.)));}';

  function mq(q) { return !!(root.matchMedia && root.matchMedia(q).matches); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function mark(n) { try { performance.mark('hero-model:' + n); } catch (e) {} }
  function colour(s, fallback) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((s || '').trim()), h, n;
    if (!m) return fallback;
    h = m[1]; if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    n = parseInt(h, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  // "UPRB" v1, little-endian: 36-byte header | concrete int16 xyz | u32 triangles | per bar size: u16 diameter, u16, u32 n, int16 xyz pairs.
  // Nothing is converted: the typed arrays are views on the file and go to the graphics card as they are.
  function parse(buf) {
    var dv = new DataView(buf), nV, nT, nG, o = 36, g, n, out;
    if (dv.getUint32(0, true) !== 0x42525055) throw new Error('not a reinforcement model');
    nV = dv.getUint32(8, true); nT = dv.getUint32(12, true); nG = dv.getUint32(16, true);
    out = { cv: new Int16Array(buf, o, nV * 3), sizes: [] };
    o = (o + nV * 6 + 3) & ~3;
    out.ci = new Uint16Array(new Uint32Array(buf, o, nT * 3)); o += nT * 12;
    for (g = 0; g < nG; g++) {
      n = dv.getUint32(o + 4, true);
      out.sizes.push({ d: dv.getUint16(o, true), pts: new Int16Array(buf, o + 8, n * 3) });
      o = (o + 8 + n * 6 + 3) & ~3;
    }
    return out;
  }

  // Outline of the concrete: free edges and edges where two faces meet at an angle (the diagonals of flat faces are dropped).
  function outline(cv, ci) {
    var map = {}, out = [], i, j, a, b, c, n, l, e, id, ka, kb;
    function key(v) { return cv[v * 3] + ',' + cv[v * 3 + 1] + ',' + cv[v * 3 + 2]; }
    for (i = 0; i < ci.length; i += 3) {
      a = ci[i] * 3; b = ci[i + 1] * 3; c = ci[i + 2] * 3;
      n = [(cv[b + 1] - cv[a + 1]) * (cv[c + 2] - cv[a + 2]) - (cv[b + 2] - cv[a + 2]) * (cv[c + 1] - cv[a + 1]),
           (cv[b + 2] - cv[a + 2]) * (cv[c] - cv[a]) - (cv[b] - cv[a]) * (cv[c + 2] - cv[a + 2]),
           (cv[b] - cv[a]) * (cv[c + 1] - cv[a + 1]) - (cv[b + 1] - cv[a + 1]) * (cv[c] - cv[a])];
      l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
      for (j = 0; j < 3; j++) {
        a = ci[i + j]; b = ci[i + (j + 1) % 3]; ka = key(a); kb = key(b); id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
        e = map[id];
        if (!e) map[id] = { a: a, b: b, n: n, keep: 1 };
        else if (Math.abs(e.n[0] * n[0] + e.n[1] * n[1] + e.n[2] * n[2]) > .985) e.keep = 0;
      }
    }
    for (id in map) { e = map[id]; if (e.keep) out.push(cv[e.a * 3], cv[e.a * 3 + 1], cv[e.a * 3 + 2], cv[e.b * 3], cv[e.b * 3 + 1], cv[e.b * 3 + 2]); }
    return new Int16Array(out);
  }

  // Keep every nth bar. A bar is a run of segments that share their end points (straight legs and the short pieces of each bend).
  function thin(p, n) {
    var out = [], bar = 0, i, j;
    if (n < 2) return p;
    for (i = 0; i < p.length; i += 6) {
      if (i && Math.abs(p[i] - p[i - 3]) + Math.abs(p[i + 1] - p[i - 2]) + Math.abs(p[i + 2] - p[i - 1]) > 2) bar++;
      if (bar % n === 0) for (j = 0; j < 6; j++) out.push(p[i + j]);
    }
    return new Int16Array(out);
  }

  function mount(host, o) {
    var opt = { src: host.getAttribute('data-hero-model'), look: 'mono', layer: 'T12', blend: 'add', motion: 'swing', swing: 14, period: 0, yaw: -48, pitch: 20, fov: 20,
      weight: 1, glow: 1, thin: 0, fit: .88, parallax: 4, intro: true, cycle: 0, progress: 'cut', fade: 900, maxDpr: 0, software: false, adapt: true, force: false, hold: -1 };
    var key; for (key in (o || {})) opt[key] = o[key];
    var reduced = mq('(prefers-reduced-motion: reduce)'), phone = mq('(max-width: 760px), (pointer: coarse)');
    var canvas = doc.createElement('canvas'), gl = null, ia, G, model, items = [], sizes = [], lo, hi, R = 1, sg = 1, acc = [0, 0, 0];
    var dead = false, lost = false, live = false, visible = true, dirty = true, settled = false, paused = false, raf = 0, io, ro;
    var T = 0, introT = 0, prog = 0, layer = null, current = null, said, tx = 0, ty = 0, px = 0, py = 0, dist = 1, shift = [0, 0], pr = 1, ppm = 1, nth = 1, ratio = 0;
    var lastTick = 0, lastDraw = 0, ticks = -30, slow = 0, crawl = 0, level = 0, minDt = 14, res = 1, rests = [6000, 20000];   // the first 30 frames are not judged: the page is still loading
    var per = (opt.period || (opt.motion === 'turn' ? 75 : 28)) * 1000;

    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;transition:opacity ' + opt.fade + 'ms ease';
    host.appendChild(canvas);

    // model mm (z up, length along y) -> world m (y up) -> orbit camera -> perspective, as one matrix; dx, dy shift the picture
    function cam(yaw, pitch, d, asp, dx, dy) {
      var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), s = .001, f = 1 / Math.tan(opt.fov * RAD / 2), C = model.c;
      var r = [[s * cy, s * sy, 0], [-s * sp * sy, s * sp * cy, s * cp], [s * cp * sy, -s * cp * cy, s * sp]], m = new Float32Array(16), i, x, y, z;
      for (i = 0; i < 3; i++) r[i][3] = -(r[i][0] * C[0] + r[i][1] * C[1] + r[i][2] * C[2]);
      r[2][3] -= d;
      for (i = 0; i < 4; i++) { x = r[0][i]; y = r[1][i]; z = r[2][i]; m[i * 4] = f / asp * x - dx * z; m[i * 4 + 1] = f * y - dy * z; m[i * 4 + 3] = -z; }
      return m;
    }
    // screen box of the model over its whole movement, in clip units
    function extent(d, asp) {
      var b = [9, -9, 9, -9], n = opt.motion === 'turn' ? 16 : opt.motion === 'swing' ? 5 : 1, i, j, m, X, Y, Z, w, v, ang;
      for (i = 0; i < n; i++) {
        ang = opt.motion === 'turn' ? i / n * 2 * Math.PI : n > 1 ? (i / 2 - 1) * opt.swing * RAD : 0;
        m = cam(opt.yaw * RAD + ang, opt.pitch * RAD, d, asp, 0, 0);
        for (j = 0; j < 8; j++) {
          X = j & 1 ? hi[0] : lo[0]; Y = j & 2 ? hi[1] : lo[1]; Z = j & 4 ? hi[2] : lo[2];
          w = m[3] * X + m[7] * Y + m[11] * Z + m[15];
          v = (m[0] * X + m[4] * Y + m[8] * Z + m[12]) / w; if (v < b[0]) b[0] = v; if (v > b[1]) b[1] = v;
          v = (m[1] * X + m[5] * Y + m[9] * Z + m[13]) / w; if (v < b[2]) b[2] = v; if (v > b[3]) b[3] = v;
        }
      }
      return b;
    }
    // canvas size, then the distance at which the model fills "fit" of the stage, centred
    function size() {
      ratio = root.devicePixelRatio;
      var d = Math.min(ratio || 1, opt.maxDpr || (phone ? 1.5 : 2)) * res, w = host.clientWidth || 1, h = host.clientHeight || 1, a, z, i, b, asp;
      canvas.width = Math.max(1, Math.round(w * d)); canvas.height = Math.max(1, Math.round(h * d)); pr = canvas.width / w; asp = canvas.width / canvas.height;
      a = R * 1.05; z = R * 40;
      for (i = 0; i < 24; i++) { d = (a + z) / 2; b = extent(d, asp); if (b[1] - b[0] > 2 * opt.fit || b[3] - b[2] > 2 * opt.fit) a = d; else z = d; }
      dist = z; b = extent(z, asp); shift = [-(b[0] + b[1]) / 2, -(b[2] + b[3]) / 2];
      ppm = h / 2 / Math.tan(opt.fov * RAD / 2) / dist;                               // CSS pixels per metre at the middle of the model
    }

    function initGL() {
      gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !opt.software });
      if (!gl) throw new Error('WebGL unavailable');
      ia = gl.getExtension('ANGLE_instanced_arrays');
      if (!ia) throw new Error('instancing unavailable');
      function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }
      function link(vs, attribs) {
        var p = gl.createProgram(), u = {}, i, n, nm;
        gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
        attribs.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); });
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + gl.getProgramInfoLog(p));
        for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); }
        return { p: p, u: u };
      }
      function buf(target, data) { var b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; }
      G = { face: link(VS_F, ['p']), line: link(VS_L, ['c', 'p', 'q']), quad: buf(gl.ARRAY_BUFFER, new Float32Array([0, -1, 0, 1, 1, -1, 1, 1])),
        cv: buf(gl.ARRAY_BUFFER, model.cv), ci: buf(gl.ELEMENT_ARRAY_BUFFER, model.ci) };
      items.forEach(function (it, i) { if (i) it.buf = buf(gl.ARRAY_BUFFER, it.pts); });
      gl.enable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.enableVertexAttribArray(0);
      ia.vertexAttribDivisorANGLE(1, 1); ia.vertexAttribDivisorANGLE(2, 1);
    }

    // mono: ink only. accent: ink, one size in the accent. tonal: steps from ink to the accent. A picked size is lit and the rest step back.
    function restyle(now) {
      var cs = getComputedStyle(host), ink = colour(cs.getPropertyValue('--ink'), [.95, .94, .92]), add = opt.blend !== 'over';
      var hl = layer || (opt.look === 'accent' ? opt.layer : null);
      acc = colour(cs.getPropertyValue('--accent'), [.51, .455, .957]);
      sizes.forEach(function (it, i) {
        var t = opt.look === 'tonal' ? i / Math.max(1, sizes.length - 1) : hl && it.name === hl && (opt.look === 'accent' || layer) ? 1 : 0;
        var a = (add ? .095 : .2) * opt.glow * Math.sqrt(nth) * (hl ? (it.name === hl ? 1.6 + t * .5 : .45) : 1 + t * .4);
        it.tgt = [ink[0] + (acc[0] - ink[0]) * t, ink[1] + (acc[1] - ink[1]) * t, ink[2] + (acc[2] - ink[2]) * t, a];
      });
      items[0].tgt = ink.concat(.026 * opt.glow); items[1].tgt = ink.concat((add ? .22 : .3) * opt.glow);
      if (now || reduced || level > 1) items.forEach(function (it) { it.cur = it.tgt.slice(); });   // without movement the light changes at once
      current = hl; settled = false;
    }
    function say(n) { if (n !== said) { said = n; if (opt.onLayer) opt.onLayer(n); } }

    function step(dt) {
      var kk = 1 - Math.exp(-dt / 220), n;
      if (!reduced && !paused && opt.hold < 0) { T += dt; if (introT < INTRO) introT += dt; }
      px += (tx - px) * kk * .5; py += (ty - py) * kk * .5;
      if (opt.cycle > 0 && opt.look === 'accent' && introT >= INTRO) { n = sizes[Math.floor(T / 1000 / opt.cycle) % sizes.length].name; if (n !== opt.layer) { opt.layer = n; restyle(); } }
      settled = true;
      items.forEach(function (it) {
        for (var j = 0, d; j < 4; j++) { d = it.tgt[j] - it.cur[j]; if (Math.abs(d) > .002) { it.cur[j] += d * kk; settled = false; } else it.cur[j] = it.tgt[j]; }
      });
      // the label: the size being built during the intro, then the lit size (or none)
      say(introT >= BUILT ? current : introT < 350 ? null : sizes[sizes.length - 1 - clamp(Math.floor((introT - 350) / 250), 0, sizes.length - 1)].name);
    }

    function draw() {
      if (dirty) { size(); dirty = false; }
      var w = canvas.width, h = canvas.height, soft = 1, a0 = Math.min(sg * lo[1], sg * hi[1]) / 1000, a1 = Math.max(sg * lo[1], sg * hi[1]) / 1000;
      var turn = opt.motion === 'swing' ? Math.sin(T / per * 2 * Math.PI) * opt.swing * RAD * ease(T / 4000) : opt.motion === 'turn' ? T / per * 2 * Math.PI : 0;
      var m = cam(opt.yaw * RAD + turn + px * opt.parallax * RAD, opt.pitch * RAD - py * opt.parallax * RAD * .5, dist, w / h, shift[0], shift[1]);
      var cutOn = opt.progress === 'cut' && prog > 0, cutX = cutOn ? a1 + soft - prog * (a1 - a0 + soft) : OPEN, dim = opt.progress === 'dim' ? 1 - prog : 1 - prog * .35;
      var pen = opt.weight * pr * clamp(Math.sqrt(ppm / 18), .7, 1.15), shellIn = ease(introT / 600);      // a small stage gets a finer pen
      gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, opt.blend !== 'over' ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      items.forEach(function (it, i) {
        var P = i ? G.line : G.face, u = P.u, c = it.cur, a = c[3] * dim * (i > 1 ? 1 : shellIn), y = OPEN, glow = cutOn ? clamp(prog * 10, 0, 1) * .9 : 0, t0, k;
        if (i > 1 && introT < INTRO) {             // each size rises from the raft to the roof, the heaviest bars first, lit in the accent, then cools to its colour
          t0 = introT - 350 - (items.length - 1 - i) * 250; k = 1 - ease((t0 - 450) / 800);
          if (t0 < 850) { y = it.z0 - soft + ease(t0 / 850) * (it.z1 - it.z0 + 2 * soft); glow = 1.4; }
          c = [c[0] + (acc[0] - c[0]) * k, c[1] + (acc[1] - c[1]) * k, c[2] + (acc[2] - c[2]) * k]; a *= 1 + k * .6;
        }
        if (i < 2) {
          gl.useProgram(P.p); gl.uniformMatrix4fv(u.m, false, m); gl.uniform4f(u.dz, dist - R, .5 / R, .78, sg);
          if (i) { gl.uniform2f(u.vp, w / 2, h / 2); gl.bindBuffer(gl.ARRAY_BUFFER, G.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2); }
          else { gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.bindBuffer(gl.ARRAY_BUFFER, G.cv); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 0, 0); }
        }
        gl.uniform4f(u.k, c[0] * a, c[1] * a, c[2] * a, a); gl.uniform4f(u.cut, cutX, y, soft, glow); gl.uniform1f(u.w, i ? it.w * pen : 1);
        if (!i) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.ci); gl.drawElements(gl.TRIANGLES, model.ci.length, gl.UNSIGNED_SHORT, 0); return; }
        gl.bindBuffer(gl.ARRAY_BUFFER, it.buf); gl.vertexAttribPointer(1, 3, gl.SHORT, false, 12, 0); gl.vertexAttribPointer(2, 3, gl.SHORT, false, 12, 6);
        ia.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, it.n);
      });
    }

    function animating() {
      return !reduced && level < 2 && ((opt.hold < 0 && !paused && (opt.motion !== 'none' || introT < INTRO || opt.cycle > 0)) || !settled || Math.abs(tx - px) + Math.abs(ty - py) > .002);
    }
    function wake() { if (!raf && live && !lost && !dead) raf = requestAnimationFrame(frame); }
    function frame(now) {
      var t; raf = 0;
      if (dead || lost) return;
      if (!visible || doc.hidden) { lastTick = lastDraw = 0; return; }             // asleep until it is on screen again
      if (root.devicePixelRatio !== ratio) dirty = true;                          // another screen or another page zoom
      if (opt.adapt && lastTick && introT >= INTRO && level < 2) {                  // slow frames: first 30 a second at 3/4 resolution, then a still frame
        t = now - lastTick; if (++ticks > 0) { if (t > 24) slow++; if (t > 60) crawl++; }   // judged over 60 frames, so one hiccup changes nothing
        if (crawl > 12 || ticks > 59) {
          t = level; if (crawl > 12) level = 2; else if (slow > 36) level++;
          if (level !== t) { minDt = 30; res = .75; dirty = true; }
          if (level > 1) { host.classList.add('is-still'); if (rests.length) setTimeout(again, rests.shift()); }
          ticks = slow = crawl = 0;
        }
      }
      lastTick = now;
      if (lastDraw && now - lastDraw < minDt - 3) { wake(); return; }               // also keeps 120 Hz screens at 60 a second
      step(Math.min(lastDraw ? now - lastDraw : 16.7, 100)); lastDraw = now;
      draw();
      if (animating()) wake();
    }
    // a busy moment is not a slow computer: the first new try is at full quality, the second at the lower one
    function again() {
      if (dead) return;
      level = rests.length ? 0 : 1; minDt = level ? 30 : 14; res = level ? .75 : 1; dirty = true; lastTick = lastDraw = 0;
      host.classList.remove('is-still'); wake();
    }
    // a screen with another pixel ratio: one new frame, also while paused or still
    function watch() {
      var q = root.matchMedia && root.matchMedia('(resolution: ' + root.devicePixelRatio + 'dppx)');
      if (q && q.addEventListener) q.addEventListener('change', function () { if (!dead) { wake(); watch(); } }, { once: true });
    }
    function show(on) { host.classList.toggle('is-live', on); canvas.style.opacity = on ? 1 : 0; }
    function move(e) { tx = e.clientX / root.innerWidth * 2 - 1; ty = e.clientY / root.innerHeight * 2 - 1; wake(); }
    function destroy() {
      dead = true; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect();
      doc.removeEventListener('visibilitychange', wake); root.removeEventListener('pointermove', move);
      show(false);
      var x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext();
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
    function fail(e) { if (dead) return; destroy(); host.classList.add('is-fallback'); if (opt.onError) opt.onError(e); }

    function boot() {
      var c = navigator.connection || {};
      if (dead || (!opt.force && (c.saveData || /2g|3g/.test(c.effectiveType || '')))) return;     // data saver or a slow line: the picture stays
      mark('fetch');
      fetch(opt.src).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        if (!/\.json(\?|$)/.test(opt.src)) return r.arrayBuffer();
        return r.json().then(function (j) { mark('data'); var s = atob(j.data), n = s.length, b = new Uint8Array(n), i; for (i = 0; i < n; i++) b[i] = s.charCodeAt(i); mark('decoded'); return b.buffer; });
      }).then(function (buf) {
        if (dead) return;
        var cv, i, j;
        model = parse(buf); cv = model.cv; lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9];
        for (i = 0; i < cv.length; i++) { j = i % 3; if (cv[i] < lo[j]) lo[j] = cv[i]; if (cv[i] > hi[j]) hi[j] = cv[i]; }
        model.c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
        R = Math.sqrt(Math.pow(hi[0] - lo[0], 2) + Math.pow(hi[1] - lo[1], 2) + Math.pow(hi[2] - lo[2], 2)) / 2000;
        sg = Math.cos(opt.yaw * RAD) > 0 ? -1 : 1;                                   // the section removes the end nearer to the camera
        size(); nth = opt.thin || (ppm > 30 ? 1 : ppm > 13 ? 2 : 3);                  // a small stage draws every 2nd or 3rd bar, so single bars stay legible
        sizes = model.sizes.map(function (g) {
          var z0 = 1e9, z1 = -1e9, p = g.pts, i;
          for (i = 2; i < p.length; i += 3) { if (p[i] < z0) z0 = p[i]; if (p[i] > z1) z1 = p[i]; }
          p = thin(p, nth);
          return { name: 'T' + g.d, n: p.length / 6, pts: p, z0: z0 / 1000, z1: z1 / 1000, w: .62 + g.d / 48 };   // pen weight follows the bar size
        });
        cv = outline(model.cv, model.ci);
        items = [{}, { pts: cv, n: cv.length / 6, w: .9 }].concat(sizes);
        mark('built'); initGL(); restyle(true);
        if (reduced || !opt.intro) introT = INTRO;
        if (opt.hold >= 0) { introT = opt.hold * 1000; T = (opt.at || 0) * 1000; }   // a frozen moment, for posters and stills
        mark('parsed');
        step(0); draw(); mark('drawn');
        live = true;
        requestAnimationFrame(function () { if (dead) return; mark('first-frame'); show(true); host.dispatchEvent(new CustomEvent('ready', { detail: { sizes: sizes.map(function (s) { return s.name; }) } })); wake(); });
      }).catch(fail);
    }
    function idle() { (root.requestIdleCallback || function (f) { setTimeout(f, 200); })(boot, { timeout: 1500 }); }

    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; show(false); });
    canvas.addEventListener('webglcontextrestored', function () { try { initGL(); lost = false; dirty = true; lastTick = lastDraw = 0; draw(); show(true); wake(); } catch (err) { fail(err); } });
    if ('IntersectionObserver' in root) { io = new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; wake(); }); io.observe(host); }
    if ('ResizeObserver' in root) { ro = new ResizeObserver(function () { dirty = true; wake(); }); ro.observe(host); }
    doc.addEventListener('visibilitychange', wake); watch();
    if (!reduced && opt.parallax && mq('(hover: hover) and (pointer: fine)')) root.addEventListener('pointermove', move, { passive: true });
    if (doc.readyState === 'complete') idle(); else root.addEventListener('load', idle, { once: true });

    return {
      setLook: function (name) { opt.look = name; if (live) { restyle(); wake(); } },
      setLayer: function (name) { layer = name || null; if (live) { restyle(); wake(); } },
      setProgress: function (p) { p = clamp(+p || 0, 0, 1); if (p !== prog) { prog = p; wake(); } },
      pause: function (on) { paused = !!on; lastTick = lastDraw = 0; wake(); },        // stops the movement where it stands; a picked size still lights
      redraw: function () { if (live && !lost && !dead) draw(); },
      state: function () { return { live: live, lost: lost, dead: dead, paused: paused, level: level, reduced: reduced, phone: phone, layer: current, everyNthBar: nth, pxPerMetre: +ppm.toFixed(1), ratio: +pr.toFixed(2), canvas: canvas.width + 'x' + canvas.height }; },
      destroy: destroy
    };
  }

  root.HeroModel = { mount: mount };
})(window);
