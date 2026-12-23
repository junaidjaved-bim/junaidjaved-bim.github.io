/* JJ Associates — reinforcement model viewer.
   Hand-written WebGL (no libraries). Reads a compact binary exported from the Revit model through the API:
   concrete as a triangle mesh, reinforcement as line segments grouped by bar diameter.
   Bars are drawn as screen-space ribbons whose width follows the bar size.
   Calm by design: one short settle on load, then it only redraws when the visitor does something. */
(function () {
  'use strict';
  var hosts = document.querySelectorAll('[data-rebar-model]');
  if (!hosts.length) return;
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var reduceMotion = mq('(prefers-reduced-motion: reduce)');

  // Colour by bar size: a colour-blind-safe set (Okabe-Ito based), all well above 3:1 on the dark stage.
  var PALETTE = { 10: '#8fd3f4', 12: '#56b4e9', 16: '#2bb673', 20: '#f0e442', 25: '#e69f00', 32: '#f07850', 40: '#cc79a7' };
  function hex(h) { return [parseInt(h.substr(1, 2), 16) / 255, parseInt(h.substr(3, 2), 16) / 255, parseInt(h.substr(5, 2), 16) / 255]; }
  function colourFor(d) {
    if (PALETTE[d]) return PALETTE[d];
    var keys = Object.keys(PALETTE).map(Number), best = keys[0];
    keys.forEach(function (k) { if (Math.abs(k - d) < Math.abs(best - d)) best = k; });
    return PALETTE[best];
  }

  // ---------- binary format "UPRB" v1 (little-endian) ----------
  // magic | u32 version | u32 nVerts | u32 nTris | u32 nGroups | f32 x4 (reserved)
  // concrete verts: i16 x,y,z in mm (model centred) * nVerts, padded to 4 bytes | concrete tris: u32 * 3 * nTris
  // per group: u16 diameter (mm) | u16 bar count | u32 nSegVerts | i16 x,y,z * nSegVerts (segment end pairs), padded to 4
  function parse(buf) {
    var dv = new DataView(buf), o = 0, i;
    var magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)); o = 4;
    if (magic !== 'UPRB') throw new Error('not a reinforcement model');
    var version = dv.getUint32(o, true); o += 4;
    var nV = dv.getUint32(o, true); o += 4;
    var nT = dv.getUint32(o, true); o += 4;
    var nG = dv.getUint32(o, true); o += 4;
    o += 16;
    var cv = new Float32Array(nV * 3);
    for (i = 0; i < nV * 3; i++) { cv[i] = dv.getInt16(o, true) / 1000; o += 2; }
    o = (o + 3) & ~3;
    var ci = new Uint32Array(nT * 3);
    for (i = 0; i < nT * 3; i++) { ci[i] = dv.getUint32(o, true); o += 4; }
    var groups = [];
    for (var g = 0; g < nG; g++) {
      var d = dv.getUint16(o, true); o += 2;
      var bars = dv.getUint16(o, true); o += 2;
      var n = dv.getUint32(o, true); o += 4;
      var p = new Float32Array(n * 3);
      for (i = 0; i < n * 3; i++) { p[i] = dv.getInt16(o, true) / 1000; o += 2; }
      o = (o + 3) & ~3;
      groups.push({ d: d, bars: bars, pts: p });
    }
    return { version: version, cv: cv, ci: ci, groups: groups };
  }

  // ---------- small matrix helpers ----------
  function persp(fovy, asp, n, f) { var t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]; }
  function lookAt(e, c, u) {
    var z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = norm(cross(u, z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function mul(a, b) { var r = new Array(16); for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; r[i * 4 + j] = s; } return r; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function shader(gl, type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function program(gl, vs, fs) { var p = gl.createProgram(); gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }

  // The section cut runs along the box (local z after the y-up mapping): fragments beyond "cut" are discarded.
  var VS_C = 'attribute vec3 p;attribute vec3 n;uniform mat4 m;varying vec3 vn;varying float vz;void main(){vn=n;vz=p.z;gl_Position=m*vec4(p,1.0);}';
  var FS_C = 'precision mediump float;varying vec3 vn;varying float vz;uniform vec3 l;uniform float cut;uniform float a;void main(){if(vz>cut)discard;float d=abs(dot(normalize(vn),l));vec3 c=mix(vec3(0.30,0.32,0.36),vec3(0.80,0.81,0.84),d);gl_FragColor=vec4(c,a);}';
  var VS_B = 'attribute vec3 p;attribute vec3 q;attribute float s;uniform mat4 m;uniform vec2 vp;uniform float w;varying float vz;void main(){vz=p.z;vec4 a=m*vec4(p,1.0);vec4 b=m*vec4(q,1.0);vec2 sa=a.xy/a.w*vp;vec2 sb=b.xy/b.w*vp;vec2 dir=normalize(sb-sa+vec2(1e-6,0.0));vec2 nrm=vec2(-dir.y,dir.x);a.xy+=nrm*s*w/vp*a.w;gl_Position=a;}';
  var FS_B = 'precision mediump float;varying float vz;uniform vec3 c;uniform float cut;void main(){if(vz>cut)discard;gl_FragColor=vec4(c,1.0);}';

  function build(host, model) {
    var canvas = host.querySelector('canvas');
    var gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL unavailable');
    var ext = gl.getExtension('OES_element_index_uint');
    var pc = program(gl, VS_C, FS_C), pb = program(gl, VS_B, FS_B);

    // bounds and centre
    var min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    function grow(arr) { for (var i = 0; i < arr.length; i += 3) for (var k = 0; k < 3; k++) { if (arr[i + k] < min[k]) min[k] = arr[i + k]; if (arr[i + k] > max[k]) max[k] = arr[i + k]; } }
    grow(model.cv); model.groups.forEach(function (g) { grow(g.pts); });
    var centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    var radius = Math.sqrt(Math.pow(max[0] - min[0], 2) + Math.pow(max[1] - min[1], 2) + Math.pow(max[2] - min[2], 2)) / 2;
    function map(x, y, z) { return [x - centre[0], z - centre[2], -(y - centre[1])]; }   // Revit z-up to y-up; model y (box length) becomes -z

    // concrete: de-indexed for flat normals
    var nT = model.ci.length / 3, cp = new Float32Array(nT * 9), cn = new Float32Array(nT * 9);
    for (var t = 0; t < nT; t++) {
      var vs = [];
      for (var k = 0; k < 3; k++) { var i = model.ci[t * 3 + k] * 3; vs.push(map(model.cv[i], model.cv[i + 1], model.cv[i + 2])); }
      var nn = norm(cross([vs[1][0] - vs[0][0], vs[1][1] - vs[0][1], vs[1][2] - vs[0][2]], [vs[2][0] - vs[0][0], vs[2][1] - vs[0][1], vs[2][2] - vs[0][2]]));
      for (k = 0; k < 3; k++) { cp.set(vs[k], t * 9 + k * 3); cn.set(nn, t * 9 + k * 3); }
    }
    function vbo(arr) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW); return b; }
    var bufCP = vbo(cp), bufCN = vbo(cn);

    // bars: 4 vertices per segment (p, q, side) and 6 indices
    var groups = model.groups.map(function (g) {
      var segs = g.pts.length / 6, P = new Float32Array(segs * 12), Q = new Float32Array(segs * 12), S = new Float32Array(segs * 4);
      for (var s = 0; s < segs; s++) {
        var a = map(g.pts[s * 6], g.pts[s * 6 + 1], g.pts[s * 6 + 2]), b = map(g.pts[s * 6 + 3], g.pts[s * 6 + 4], g.pts[s * 6 + 5]);
        var quad = [[a, b, -1], [a, b, 1], [b, a, 1], [b, a, -1]];
        for (var v = 0; v < 4; v++) { P.set(quad[v][0], (s * 4 + v) * 3); Q.set(quad[v][1], (s * 4 + v) * 3); S[s * 4 + v] = quad[v][2]; }
      }
      var drawSegs = ext ? segs : Math.min(segs, 16383);
      var idx = ext ? new Uint32Array(drawSegs * 6) : new Uint16Array(drawSegs * 6);
      for (s = 0; s < drawSegs; s++) { var o = s * 4; idx.set([o, o + 1, o + 2, o, o + 2, o + 3], s * 6); }
      var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      return { d: g.d, segs: drawSegs, p: vbo(P), q: vbo(Q), s: vbo(S), ib: ib, type: ext ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, on: true, col: colourFor(g.d) };
    });

    // legend: one checkbox per bar size present in the model
    var legend = host.querySelector('[data-rm-legend]');
    if (legend) {
      legend.innerHTML = '';
      groups.forEach(function (g) {
        var lab = document.createElement('label');
        lab.innerHTML = '<input type="checkbox" checked data-rm-dia="' + g.d + '"><span class="rm-swatch" style="background:' + g.col + '"></span>T' + g.d;
        legend.appendChild(lab);
      });
    }

    // camera, section cut and redraw on demand
    var home = { yaw: -0.85, pitch: 0.42, dist: radius * 2.85 };
    var yaw = home.yaw, pitch = home.pitch, dist = home.dist, target = [0, 0, 0];
    var half = (max[1] - min[1]) / 2, spanLen = max[1] - min[1];
    var introOn = !reduceMotion, introT0 = 0, raf = 0, concreteOn = true;
    var slider = host.querySelector('[data-rm-cut]');
    var uiBar = host.querySelector('.model3d-ui');
    function uiFrac() { return uiBar && canvas.clientHeight ? Math.min(0.6, uiBar.offsetHeight / canvas.clientHeight) : 0; }   // share of the stage under the controls
    function fit() { return radius * 2.85 * Math.max(1, 0.77 / (1 - uiFrac()), 1.05 * canvas.clientHeight / Math.max(1, canvas.clientWidth)); }   // the distance that shows the whole model; portrait stages need more
    function request() { if (!raf) raf = requestAnimationFrame(frame); }
    function stopIntro() { introOn = false; }
    function cutValue() {
      if (!slider) return 1e9;
      var f = Number(slider.value) / 100;
      return f >= 0.999 ? 1e9 : -half + spanLen * f;
    }
    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2), r = canvas.getBoundingClientRect();
      var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (canvas.width === w && canvas.height === h) return;
      canvas.width = w; canvas.height = h;
      var was = home.dist;   // a turned phone, a narrower window: fit again and keep the zoom
      home.dist = fit(); dist = clamp(dist * (home.dist / was), radius * 0.6, Math.max(radius * 5, home.dist));
    }
    function frame(now) {
      raf = 0;
      if (introOn) {
        if (!introT0) introT0 = now;
        var k = Math.min(1, (now - introT0) / 3000);
        yaw = home.yaw - 0.5 + 0.5 * (1 - Math.pow(1 - k, 3));
        if (k === 1) introOn = false;
      }
      draw();
      if (introOn) request();
    }
    function draw() {
      resize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      var eye = [target[0] + dist * Math.cos(pitch) * Math.sin(yaw), target[1] + dist * Math.sin(pitch), target[2] + dist * Math.cos(pitch) * Math.cos(yaw)];
      var P = persp(0.62, canvas.width / canvas.height, radius * 0.02, radius * 12); P[9] = -uiFrac();   // lift the model clear of the controls
      var M = mul(P, lookAt(eye, target, [0, 1, 0]));
      var clipZ = cutValue(), dpr = Math.min(window.devicePixelRatio || 1, 2), pxm = canvas.height / 2 / Math.tan(0.31) / dist;   // pixels per metre at the model
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(pb);
      var lp = gl.getAttribLocation(pb, 'p'), lq = gl.getAttribLocation(pb, 'q'), ls = gl.getAttribLocation(pb, 's');
      gl.uniformMatrix4fv(gl.getUniformLocation(pb, 'm'), false, M);
      gl.uniform2f(gl.getUniformLocation(pb, 'vp'), canvas.width / 2, canvas.height / 2);
      gl.uniform1f(gl.getUniformLocation(pb, 'cut'), clipZ);
      groups.forEach(function (g) {
        if (!g.on) return;
        gl.uniform3fv(gl.getUniformLocation(pb, 'c'), hex(g.col));
        gl.uniform1f(gl.getUniformLocation(pb, 'w'), Math.max(0.55 * dpr, g.d / 1000 * pxm));   // true bar diameter, never thinner than a hairline
        gl.bindBuffer(gl.ARRAY_BUFFER, g.p); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.q); gl.enableVertexAttribArray(lq); gl.vertexAttribPointer(lq, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.s); gl.enableVertexAttribArray(ls); gl.vertexAttribPointer(ls, 1, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib); gl.drawElements(gl.TRIANGLES, g.segs * 6, g.type, 0);
      });
      gl.disableVertexAttribArray(lq); gl.disableVertexAttribArray(ls);
      if (concreteOn) {
        gl.useProgram(pc); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        var cpL = gl.getAttribLocation(pc, 'p'), cnL = gl.getAttribLocation(pc, 'n');
        gl.uniformMatrix4fv(gl.getUniformLocation(pc, 'm'), false, M);
        gl.uniform3fv(gl.getUniformLocation(pc, 'l'), norm([0.4, 0.8, 0.45]));
        gl.uniform1f(gl.getUniformLocation(pc, 'cut'), clipZ);
        gl.uniform1f(gl.getUniformLocation(pc, 'a'), 0.16);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufCP); gl.enableVertexAttribArray(cpL); gl.vertexAttribPointer(cpL, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, bufCN); gl.enableVertexAttribArray(cnL); gl.vertexAttribPointer(cnL, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, nT * 3);
        gl.disableVertexAttribArray(cnL);
        gl.depthMask(true);
      }
    }

    // controls
    function setCutText() {
      if (!slider) return;
      var f = Number(slider.value) / 100;
      slider.setAttribute('aria-valuetext', f >= 0.999 ? 'Whole box' : 'Cut at ' + Math.round(f * 100) + ' percent of the box length');
    }
    if (slider) { setCutText(); slider.addEventListener('input', function () { stopIntro(); setCutText(); request(); }); }
    var ghost = host.querySelector('[data-rm-concrete]');
    if (ghost) ghost.addEventListener('change', function () { concreteOn = ghost.checked; request(); });
    host.querySelectorAll('[data-rm-dia]').forEach(function (cb) {
      cb.addEventListener('change', function () { var d = Number(cb.getAttribute('data-rm-dia')); groups.forEach(function (g) { if (g.d === d) g.on = cb.checked; }); request(); });
    });
    function resetView() { stopIntro(); yaw = home.yaw; pitch = home.pitch; dist = home.dist; if (slider) { slider.value = 100; setCutText(); } request(); }
    var reset = host.querySelector('[data-rm-reset]');
    if (reset) reset.addEventListener('click', resetView);
    host.querySelectorAll('[data-rm-zoom]').forEach(function (b) {
      b.addEventListener('click', function () { stopIntro(); dist = clamp(dist * Number(b.getAttribute('data-rm-zoom')), radius * 0.6, radius * 5); request(); });
    });

    // pointer: mouse/pen drag turns and tilts; one finger only turns (vertical swipes keep scrolling the page); two fingers pinch
    var pts = {}, startDist = 0, startZoom = dist;
    canvas.addEventListener('pointerdown', function (e) {
      stopIntro();
      if (e.pointerType !== 'touch') { try { canvas.focus({ preventScroll: true }); } catch (err) { canvas.focus(); } }
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY, t: e.pointerType };
    });
    canvas.addEventListener('pointermove', function (e) {
      var p0 = pts[e.pointerId]; if (!p0) return;
      var ids = Object.keys(pts);
      if (ids.length === 1) {
        yaw -= (e.clientX - p0.x) * 0.006;
        if (e.pointerType !== 'touch') pitch = clamp(pitch + (e.clientY - p0.y) * 0.006, -0.2, 1.45);
      } else if (ids.length === 2) {
        pts[e.pointerId] = { x: e.clientX, y: e.clientY, t: e.pointerType };
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));
        if (!startDist) { startDist = d; startZoom = dist; }
        dist = clamp(startZoom * startDist / d, radius * 0.6, radius * 5);
      }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY, t: e.pointerType };
      request();
    });
    function up(e) { delete pts[e.pointerId]; if (Object.keys(pts).length < 2) startDist = 0; }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    // the wheel zooms only once the model has focus; otherwise the page scrolls as usual
    canvas.addEventListener('wheel', function (e) {
      if (document.activeElement !== canvas) return;
      var nd = clamp(dist * Math.exp(e.deltaY * 0.0012), radius * 0.6, radius * 5);
      if (nd === dist) return;   // at the zoom limit the page scrolls again
      e.preventDefault(); stopIntro(); dist = nd; request();
    }, { passive: false });
    canvas.addEventListener('dblclick', resetView);
    canvas.addEventListener('keydown', function (e) {
      var k = e.key, used = true;
      if (k === 'ArrowLeft') yaw += 0.08; else if (k === 'ArrowRight') yaw -= 0.08;
      else if (k === 'ArrowUp') pitch = Math.min(1.45, pitch + 0.06); else if (k === 'ArrowDown') pitch = Math.max(-0.2, pitch - 0.06);
      else if (k === '+' || k === '=') dist = Math.max(radius * 0.6, dist * 0.9); else if (k === '-' || k === '_') dist = Math.min(radius * 5, dist * 1.1);
      else if (k === 'Home' || k === '0') { resetView(); return; } else used = false;
      if (used) { e.preventDefault(); stopIntro(); request(); }
    });
    if ('ResizeObserver' in window) new ResizeObserver(request).observe(canvas); else window.addEventListener('resize', request);
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); host.classList.remove('is-live'); host.classList.add('is-fallback'); canvas.removeAttribute('tabindex'); var n = host.querySelector('.model3d-note'); if (n) n.hidden = false; });
    host.classList.add('is-live');
    canvas.tabIndex = 0;   // a focus stop only once the model is live (the markup has none, so there is none without JS)
    home.dist = dist = fit();
    request();
  }

  hosts.forEach(function (host) {
    var src = host.getAttribute('data-rebar-model');
    var loadBtn = host.querySelector('.model3d-load'), note = host.querySelector('.model3d-note');
    var started = false;
    function fail() { host.classList.add('is-fallback'); if (note) note.hidden = false; if (loadBtn) loadBtn.hidden = true; }
    function go() {
      if (started) return; started = true;
      if (loadBtn) { loadBtn.disabled = true; loadBtn.textContent = 'Loading the model…'; }
      fetch(src).then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        if (!/\.json(\?|$)/.test(src)) return r.arrayBuffer();
        // JSON wrapper: the same binary, base64-encoded (some hosts only serve text data types)
        return r.json().then(function (j) { var s = atob(j.data), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b.buffer; });
      })
        .then(function (buf) { build(host, parse(buf)); if (loadBtn) loadBtn.hidden = true; })
        .catch(fail);
    }
    var conn = navigator.connection || {};
    var light = mq('(max-width: 900px)') || conn.saveData || /2g/.test(conn.effectiveType || '');
    if (light && loadBtn) {
      loadBtn.hidden = false;
      loadBtn.addEventListener('click', go);
      return;
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); go(); } }, { rootMargin: '300px' });
      io.observe(host);
    } else go();
  });
})();
