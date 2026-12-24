/* facility.js: a whole building as one live line drawing. Plain WebGL 1, no libraries, no build step.
   Reads data/dc10.json (boxes, cylinders, pipes and trays taken from the issued model, whole centimetres and millimetres) and draws it as solid,
   near-black shapes with thin light edges. Every field of the design is a set of layers that can be lit in its own colour; light travels along
   pipes and trays in the direction of supply.
   Poster first: the host keeps its still picture and the canvas fades in over it once the first frame is drawn. Any failure
   (no WebGL, software-only WebGL, fetch error, lost context) leaves the picture in place.
   Facility.mount(host, options) -> { go, look, mark, pick, ways, moves, pause, reset, zoom, orbit, state, destroy }. The host fires "ready", "view" and, with drag on, "tap". */
(function (root) {
  'use strict';
  var doc = document, RAD = Math.PI / 180, INK = [.949, .941, .922], BG = [10 / 255, 11 / 255, 13 / 255];

  // layers: name, colour when lit. The order is the index in the shaders.
  var LAYER = [
    ['fence', 'ink'], ['road', 'ink'], ['yard', 'ink'], ['slab', 'ink'], ['ext', 'ink'], ['w120', 'ff7a66'], ['w60', 'ffb39e'], ['door', 'ffd27a'],
    ['col', 'ink'], ['foot', 'ink'], ['raft', 'ink'], ['sec', 'ink'], ['roof', 'ink'], ['plinth', 'ink'],
    ['rack', 'ink'], ['rackl', 'ink'], ['crah', '8fd0ff'], ['chiller', '5aa2ff'], ['pump', '7fb8ff'], ['valve', '7fb8ff'], ['cdu', 'a98bff'], ['room', '8fd0ff'], ['vent', 'a8d65c'], ['smoke', 'd98ad6'],
    ['busa', 'ff9f45'], ['busb', '35c9c3'], ['pwra', 'ff9f45'], ['pwrb', '35c9c3'], ['gena', 'ff9f45'], ['genb', '35c9c3'], ['traya', 'ff9f45'], ['trayb', '35c9c3'], ['ats', 'ffe08a'], ['light', 'ffe9b0'], ['earth', '9bd96b'],
    ['chws', '4d9bff'], ['chwr', '9fd3ff'], ['lcs', '9a78ff'], ['lcr', 'c9b6ff'], ['fw', 'ff5a4f'], ['pa', 'ff9466'], ['head', 'ff9466'], ['fpump', 'ff5a4f'], ['detect', 'ffc266'], ['gas', 'ff8fb0'],
    ['water', '4fd39a'], ['drain', 'c9a27a'], ['storm', '9db7c4'], ['fuel', 'f0c93a'], ['tel', 'ff6ec7'], ['bms', '7ef0c8'], ['sec2', 'b9a5ff'], ['room2', 'ink'], ['w0', 'ink']
  ];
  var ROOM = { hall: 'd9d5cc', cooling: '4d9bff', power: 'ff9f45', battery: 'f0c93a', fire: 'ff5a4f', corridor: '8a8f98', support: '6fae8f', telecom: 'ff6ec7', yard: '5c626b' };   // the kinds of room, for the plan view
  var NL = LAYER.length, NZ = Math.ceil(NL / 4), NW = 16, IDX = {}; LAYER.forEach(function (l, i) { IDX[l[0]] = i; });

  // the names stand in capitals, but a unit keeps its own letters: 11 kV, 24 m, 900 m³
  function units(t) { return t.replace(/&/g, '&amp;').replace(/(\d[ \u00a0])(kVA|kV|kWh|kW|L\/s|m³|mm|m)(?![\w³])/g, '$1<span class="fx-u">$2</span>'); }
  // a run of small words keeps the views short: "a b:lit c:off". Styles: off, faint, ghost, line, bright, lit, glass
  var VS_HEAD = 'precision highp float;uniform mat4 m;uniform vec4 A[' + NL + '],B[' + NL + '],S[5];uniform vec4 g;uniform vec4 fg;uniform vec4 Z[' + NZ + '];attribute float st;varying vec3 wp;' +
    'float lift(int i){vec4 q=Z[i/4];int r=i-i/4*4;return r==0?q.x:r==1?q.y:r==2?q.z:q.w;}';
  var CLIP = 'varying vec3 wp;uniform vec4 cp;uniform float cq;';
  // A part that is too small to be seen is left out as a whole: its size counts at its centre, not at each corner (else some corners go and the rest becomes a beam).
  // box: v corner of a cube, n its face. c centre, h half sizes, d direction of the long axis. k: layer, kind (1 wall that is cut, 2 tray without end lines, 3 small part, 4 floor of a room, its colour in place of s0, 5 slab with three corners: the fourth lies on the long side), s0, s1
  var VS_BOX = VS_HEAD + 'attribute vec3 v,n,c,h,d;attribute vec4 k;varying vec2 uv,hs;varying vec3 ec,fc;varying vec4 ex;' +
    'void main(){int i=int(k.x+.5);vec4 a=A[i],b=B[i],s=S[int(st+.5)];vec3 C=c,H=h,e=v;bool wall=k.y>.5&&k.y<1.5,tray=k.y>1.5&&k.y<2.5,tri=k.y>4.5;if(tri&&v.x+v.y>1.5)e.xy=vec2(0.);float lit=step(1.5,a.w)+s.w,w0=max((m*vec4(c,1.)).w,.05),mn=g.z*(a.w>2.5?3.2:1.7)*w0/g.y;' +
    'if(wall){float z0=C.z-H.z,z1=min(C.z+H.z,g.x);C.z=(z0+z1)*.5;H.z=max(0.,(z1-z0)*.5);}' +
    'C.z+=lift(i);float thin=0.;if(lit>.5&&(k.y<2.5||tri)&&!wall){float hi=max(H.x,max(H.y,H.z)),q=tray?max(H.y,H.z):H.x+H.y+H.z-hi-min(H.x,min(H.y,H.z));thin=1.-clamp(q/mn-1.,0.,1.);if(tray)H.yz=max(H.yz,vec2(mn*.62));else H=max(H,vec3(mn*(hi<mn?.8:.5)));}vec3 X=d,Y=abs(d.z)>.9?vec3(0.,1.,0.):normalize(vec3(-d.y,d.x,0.)),Z=cross(X,Y),l=e*H,p=C+X*l.x+Y*l.y+Z*l.z,N=X*n.x+Y*n.y+Z*n.z,an=abs(n);' +
    'vec4 o=m*vec4(p,1.);float px=max(H.x,max(H.y,H.z))*g.y/max((m*vec4(C,1.)).w,.05);' +
    'wp=p;if(a.w<.35||px<(k.y>2.5?g.w:.45)||H.z<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}' +
    'uv=an.x>.5?l.yz:an.y>.5?l.xz:l.xy;hs=an.x>.5?H.yz:an.y>.5?H.xz:H.xy;if(tray)hs=an.x>.5?vec2(1e4):vec2(1e4,hs.y);if(tri&&an.z>.5)uv=vec2(0.,(1.+(e.x+e.y)*.7071)*H.y);' +
    'float q=.4+.6*max(0.,dot(N,vec3(-.35,-.5,.79)));float up=min(1.,a.w);ec=mix(a.rgb,s.rgb,s.w)*up;fc=mix(b.rgb,s.rgb*.2,s.w)*q*up;fc=mix(fc,ec*.9,thin);if(k.y>3.5&&!tri){vec3 z=vec3(mod(k.z,256.),mod(floor(k.z/256.),256.),floor(k.z/65536.))/255.;ec=z*.8*a.r/.949;fc=mix(vec3(.039,.043,.051),z,.27*a.r/.949);}' +
    'ex=vec4(1.-clamp((o.w-fg.x)*fg.y,0.,1.)*fg.z,tray&&k.z>=0.?mix(k.z,k.w,v.x*.5+.5):-1.,tray?b.w:1e6,max(0.,a.w-1.));gl_Position=o;}';
  var FS_BOX = '#extension GL_OES_standard_derivatives : enable\nprecision highp float;' + CLIP + 'varying vec2 uv,hs;varying vec3 ec,fc;varying vec4 ex;uniform vec4 bg;uniform vec4 pl;uniform vec3 gh;' +
    'void main(){float cut=dot(wp,cp.xyz);if(cut>cp.w||cut<cq)discard;vec2 f=fwidth(uv)+1e-5,e=(hs-abs(uv))/f,W=hs*2./f,l=clamp(bg.w+.5-e,0.,1.)*clamp((W-1.)*.16,.1,1.);float L=max(l.x,l.y);vec3 E=ec,F=fc;' +
    'if(ex.y>=0.){float r=clamp((ex.z-ex.y)*.5+.5,0.,1.);E=mix(gh,E,r);F=mix(BG,F,r);float p=fract(ex.y*pl.x-pl.y);p=p*p*p*(1.-smoothstep(.95,1.,p))*min(ex.w,1.)*pl.z*r;F+=ec*p*.55;E*=1.+p*.5;F+=ec*exp(-abs(ex.z-ex.y)*.25)*.6*min(ex.w,1.);}' +
    'gl_FragColor=vec4(mix(bg.rgb,mix(F,E,L),ex.x),1.);}';
  // cylinder: v on the unit cylinder (z along the axis), h: radius, half length
  var VS_CYL = VS_HEAD + 'attribute vec3 v,n,c,h,d;attribute vec4 k;uniform vec3 eye;varying vec3 lc,ec,fc,N,V;varying vec4 ex;' +
    'void main(){int i=int(k.x+.5);vec4 a=A[i],b=B[i],s=S[int(st+.5)];vec3 X=d,Y=abs(d.z)>.9?vec3(0.,1.,0.):normalize(vec3(-d.y,d.x,0.)),Z=cross(X,Y),C=c;C.z+=lift(i);' +
    'vec3 p=C+X*v.z*h.y+(Y*v.x+Z*v.y)*h.x;N=X*n.z+Y*n.x+Z*n.y;V=eye-p;wp=p;vec4 o=m*vec4(p,1.);float px=max(h.x,h.y)*g.y/max((m*vec4(C,1.)).w,.05);' +
    'if(a.w<.35||px<.7){gl_Position=vec4(2.,2.,2.,1.);return;}lc=vec3(v.xy*h.x,v.z*h.y);float q=.4+.6*max(0.,dot(N,vec3(-.35,-.5,.79))),up=min(1.,a.w);ec=mix(a.rgb,s.rgb,s.w)*up;fc=mix(b.rgb,s.rgb*.2,s.w)*q*up;' +
    'ex=vec4(1.-clamp((o.w-fg.x)*fg.y,0.,1.)*fg.z,h.x,h.y,h.x*g.y/max(o.w,.05));gl_Position=o;}';
  var FS_CYL = '#extension GL_OES_standard_derivatives : enable\nprecision highp float;' + CLIP + 'varying vec3 lc,ec,fc,N,V;varying vec4 ex;uniform vec4 bg;' +
    'void main(){float cut=dot(wp,cp.xyz);if(cut>cp.w||cut<cq)discard;vec3 nn=normalize(N);float r=length(lc.xy),cap=step(.5,abs(lc.z)/ex.z*step(r,ex.y*.999)),e1=(ex.y-r)/(fwidth(r)+1e-5),e2=(ex.z-abs(lc.z))/(fwidth(lc.z)+1e-5);' +
    'float side=step(abs(ex.z-abs(lc.z)),ex.z*.0005);float L=side>.5?clamp(bg.w+.5-e1,0.,1.):max(clamp(bg.w+.5-e2,0.,1.),1.-smoothstep(sqrt(max(0.,2.*(bg.w-.4)/ex.w)),sqrt(2.*(bg.w+.6)/ex.w),abs(dot(nn,normalize(V)))));' +
    'gl_FragColor=vec4(mix(bg.rgb,mix(fc,ec,L*clamp((ex.w-1.)*.2,.12,1.)),ex.x),1.);}';
  // pipe: a ribbon that always faces the eye, shaded round. p, q ends; k: layer, radius, s0, s1 (metres from the source; -1 none)
  var VS_PIPE = VS_HEAD + 'attribute vec2 v;attribute vec3 c0,h0;attribute vec4 k;uniform vec3 eye;varying float u;varying vec3 ec;varying vec4 ex,ey;' +
    'void main(){int i=int(k.x+.5);vec4 a=A[i],b=B[i],s=S[int(st+.5)];vec3 c=c0,h=h0,D=h-c;c.z+=lift(i);h.z+=lift(i);float len=max(length(D),1e-4);D/=len;float lit=step(1.5,a.w)+s.w,w0=max((m*vec4(c,1.)).w,.05),mn=g.z*(lit>.5?1.45:1.);bool small=k.z<-1.5;float ext=small?max(0.,lit*mn*w0/g.y-len*.5):k.y*.9;vec3 P=mix(c-D*ext,h+D*ext,v.x);vec4 o=m*vec4(P,1.);float w=max(o.w,.05),px=k.y*g.y/w,r=max(px,mn);wp=P;' +
    'if(a.w<.35||(small&&lit<.5&&max(k.y,len*.5)*g.y/w0<g.w)){gl_Position=vec4(2.,2.,2.,1.);return;}P+=normalize(cross(D,eye-P))*v.y*r*w/g.y;gl_Position=m*vec4(P,1.);u=v.y;ec=mix(a.rgb,s.rgb,s.w)*min(1.,a.w);' +
    'ex=vec4(1.-clamp((o.w-fg.x)*fg.y,0.,1.)*fg.z,lit>.5?1.:clamp(px/r,.42,1.),k.z>=0.?mix(k.z,k.w,v.x):-1.,b.w);ey=vec4(clamp(a.w-1.,0.,1.),r,0.,0.);}';
  var FS_PIPE = 'precision highp float;' + CLIP + 'varying float u;varying vec3 ec;varying vec4 ex,ey;uniform vec4 bg,pl;uniform vec3 gh;' +
    'void main(){float cut=dot(wp,cp.xyz);if(cut>cp.w||cut<cq)discard;float sh=sqrt(max(0.,1.-u*u)),e=(1.-abs(u))*ey.y,big=clamp((ey.y-1.6)*.4,0.,1.),q=mix(.42+.58*sh,max(.10+.30*sh,clamp(bg.w+.5-e,0.,1.)),big);vec3 C=ec*q*ex.y;if(ex.z>=0.){float r=clamp((ex.w-ex.z)*.5+.5,0.,1.),p=fract(ex.z*pl.x-pl.y);p=p*p*p*(1.-smoothstep(.95,1.,p))*pl.z;' +
    'C=mix(C,C*(.74+.5*p)+ec*p*sh*.55+vec3(.3)*p*p*sh*(1.-big*.6),ey.x);C=mix(gh*q*ex.y,C,r)+ec*exp(-abs(ex.w-ex.z)*.22)*ey.x*.9;}gl_FragColor=vec4(mix(bg.rgb,C,ex.x),1.);}';
  // way: one traced line of light, drawn over everything. k: s0, s1 (metres), index of the way
  var VS_WAY = 'precision highp float;attribute vec2 v;attribute vec3 c,h;attribute vec3 k;uniform mat4 m;uniform vec3 eye;uniform vec4 g;uniform float hw;uniform vec4 W[' + NW + '];varying float u,s;varying vec4 wc;' +
    'void main(){vec3 D=h-c;D/=max(length(D),1e-4);vec3 P=mix(c,h,v.x);vec4 o=m*vec4(P,1.);float w=max(o.w,.05);P+=(normalize(cross(D,eye-P))*v.y+D*(v.x*2.-1.)*.6)*hw*w/g.y;gl_Position=m*vec4(P,1.);u=v.y;s=mix(k.x,k.y,v.x);wc=W[int(k.z+.5)];}';
  var FS_WAY = 'precision highp float;varying float u,s;varying vec4 wc;uniform vec4 pl;uniform float halo,seen;' +
    'void main(){vec4 w=wc;if(w.a<.004||s>w.a)discard;float p=fract(s*pl.x-pl.y);p=p*p*p*(1.-smoothstep(.95,1.,p));float a=halo>.5?exp(-u*u*5.)*(.10+.30*p):(1.-smoothstep(.55,1.,abs(u)))*(.55+.45*p);a*=seen;' +
    'vec3 col=mix(w.rgb,vec3(1.),halo>.5?0.:p*.7);gl_FragColor=vec4(col*a,halo>.5?0.:a);}';

  function mq(q) { return !!(root.matchMedia && root.matchMedia(q).matches); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, k) { return a + (b - a) * k; }
  function ease(k) { k = clamp(k, 0, 1); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function mark(n) { try { performance.mark('facility:' + n); } catch (e) {} }
  function hex(h) { if (h === 'ink') return INK; var n = parseInt(h, 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

  // which layer a type belongs to: by its system code and side
  function layerOf(type, sys, side) {
    var s = side === 2 ? 'b' : 'a';
    switch (sys) {
      case 'ITE': return type === 'RCK-H4' ? 'rackl' : 'rack';
      case 'HAC': return 'crah'; case 'LIQ': return /^UV/.test(type) ? 'valve' : 'cdu'; case 'RMC': return 'room';
      case 'CHW': return type === 'CH' ? 'chiller' : /^(UV|VLV)/.test(type) ? 'valve' : 'pump';
      case 'ITP': return /^BUS/.test(type) ? 'bus' + s : 'pwr' + s; case 'MVD': case 'HSP': return 'pwr' + s; case 'MCP': return type === 'ATS-CHL' ? 'ats' : 'pwr' + s;
      case 'GEN': return /^UV/.test(type) ? 'fuel' : /^GS|^NER/.test(type) ? 'pwr' + s : 'gen' + s;
      case 'LTG': return 'light'; case 'ETH': return 'earth'; case 'VEN': return 'vent'; case 'SMK': return 'smoke';
      case 'SPR': return 'head'; case 'FWS': return 'fpump'; case 'FDA': return 'detect'; case 'GAS': return 'gas';
      case 'MUW': return 'water'; case 'STW': return 'storm'; case 'TEL': return 'tel'; case 'BMS': return 'bms'; case 'SEC': return 'sec2'; case 'BLD': return 'vent';
    } return 'pump';
  }
  var RUNS = { CHWS: 'chws', CHWR: 'chwr', LCS: 'lcs', LCR: 'lcr', DCW: 'water', DR: 'drain', STM: 'storm', FO: 'fuel', FW: 'fw', PA: 'pa', MUA: 'vent', SA: 'vent', EA: 'vent', SMK: 'smoke', PWA: 'traya', PWB: 'trayb', TEL: 'tel' };
  var FAB = { fence: 'fence', gate: 'fence', road: 'road', yard: 'yard', bund: 'yard', slab: 'slab', ext: 'ext', w120: 'w120', w60: 'w60', w0: 'w0', col: 'col', foot: 'foot', raft: 'raft', tie: 'raft', sec: 'sec', roof: 'roof', plinth: 'plinth', post: 'sec2' };

  // the file: a short head and one long row of int16 numbers. Everything becomes float rows for the graphics card, in metres.
  function parse(j) {
    var s = atob(j.data), n = s.length, b = new Uint8Array(n), i, a, o = 0, box = [], cyl = [], pipe = [], info = [], M = { max: {}, info: info, ways: j.ways, zones: [], types: j.types };
    for (i = 0; i < n; i++) b[i] = s.charCodeAt(i);
    a = new Int16Array(b.buffer);
    var parts = j.types.map(function (t) { var r = a.subarray(o, o + t[3] * 7); o += t[3] * 7; return r; });
    function addBox(cx, cy, cz, hx, hy, hz, dx, dy, dz, l, kind, s0, s1, id) { box.push(cx, cy, cz, hx, hy, hz, dx, dy, dz, l, kind, s0, s1); M.boxId.push(id); }
    M.boxId = []; M.cylId = []; M.pipeId = [];
    // j.corners: the paved corners of the road, [row, quarter turns]. They are triangles; the box is turned until the right angle lies at its first corner
    var turn = {}; (j.corners || []).forEach(function (c) { turn[c[0]] = c[1]; });
    var o1 = o, nT = 0; j.types.forEach(function (t) { nT += t[4] * 4; }); o += nT; fabric(true); M.ground = box.length / 13; o = o1;
    j.types.forEach(function (t, ti) {
      for (var k = 0; k < t[4]; k++, o += 4) {
        var x = a[o] / 100, y = a[o + 1] / 100, z = a[o + 2] / 100, f = a[o + 3], rot = f & 3, side = f >> 2 & 3, hall = f >> 4, c = rot === 0 ? 1 : rot === 2 ? -1 : 0, q = rot === 1 ? 1 : rot === 3 ? -1 : 0;
        var l = IDX[layerOf(t[0], t[1], side)], id = info.length, P = parts[ti], e; info.push({ type: t[0], sys: t[1], n: k, side: side, hall: hall, x: x, y: y, z: z, layer: l });
        for (e = 0; e < t[3]; e++) {
          var K = P[e * 7], u = P[e * 7 + 1] / 1000, v = P[e * 7 + 2] / 1000, w = P[e * 7 + 3] / 1000, r1 = P[e * 7 + 4] / 1000, r2 = P[e * 7 + 5] / 1000, r3 = P[e * 7 + 6], px = x + u * c - v * q, py = y + u * q + v * c, pz = z + w;
          if (K < 3) addBox(px, py, pz, r1, r2, r3 / 1000, c, q, 0, l, K ? 3 : 0, -1, -1, id);
          else { var ax = r3 === 0 ? [c, q, 0] : r3 === 1 ? [-q, c, 0] : [0, 0, 1];
            if (K === 3) { cyl.push(px, py, pz, r1, r2, 0, ax[0], ax[1], ax[2], l, 0, 0, 0); M.cylId.push(id); }
            else { pipe.push(px - ax[0] * r2, py - ax[1] * r2, pz - ax[2] * r2, px + ax[0] * r2, py + ax[1] * r2, pz + ax[2] * r2, l, r1, -2, -2); M.pipeId.push(id); } }
        }
      }
    });
    function fabric(low) { for (i = 0; i < j.fab; i++, o += 7) {
      var name = j.cats[a[o]]; if (/^(slab|yard|road)$/.test(name) !== low) continue; var L = IDX[FAB[name]], v0 = [a[o + 1], a[o + 2], a[o + 3]], v1 = [a[o + 4], a[o + 5], a[o + 6]], h = [0, 1, 2].map(function (q) { return (v1[q] - v0[q]) / 200; }), m0 = [0, 1, 2].map(function (q) { return (v1[q] + v0[q]) / 200; }), tri = i in turn, t = turn[i] || 0;
      addBox(m0[0], m0[1], m0[2], h[t & 1], h[t & 1 ^ 1], h[2], [1, 0, -1, 0][t], [0, 1, 0, -1][t], 0, L, tri ? 5 : /^(ext|w)/.test(name) ? 1 : 0, -1, -1, -1);
    } }
    fabric(false);
    M.doorAt = box.length / 13; M.zoneAt = M.doorAt + j.doors;
    for (i = 0; i < j.doors; i++, o += 5) { var along = !(a[o + 4] & 1); addBox(a[o] / 100, a[o + 1] / 100, a[o + 3] / 200, a[o + 2] / 200, .09, a[o + 3] / 200, along ? 1 : 0, along ? 0 : 1, 0, IDX.door, 0, -1, -1, -2 - (a[o + 4] >> 1)); }
    for (i = 0; i < j.zones; i++, o += 5) { var fl = a[o + 4], z = [a[o] / 100, a[o + 1] / 100, a[o + 2] / 100, a[o + 3] / 100, fl & 15, fl >> 4 & 1], rc = parseInt(ROOM[j.kinds[z[4]]] || '5c626b', 16); M.zones.push(z); addBox((z[0] + z[2]) / 2, (z[1] + z[3]) / 2, .04, (z[2] - z[0]) / 2 - .12, (z[3] - z[1]) / 2 - .12, .01, 1, 0, 0, IDX.room2, 4, (rc >> 16) + (rc >> 8 & 255) * 256 + (rc & 255) * 65536, 0, -1); }
    for (i = 0; i < j.runs; i++, o += 12) {
      var sys = j.sys[a[o]], ll = IDX[RUNS[sys]], A = [a[o + 4] / 100, a[o + 5] / 100, a[o + 6] / 100], Q = [a[o + 7] / 100, a[o + 8] / 100, a[o + 9] / 100], s0 = a[o + 10] / 10, s1 = a[o + 11] / 10, W = a[o + 2] / 1000, H = a[o + 3] / 1000, d = [Q[0] - A[0], Q[1] - A[1], Q[2] - A[2]], len = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || .001;
      info.push({ run: j.routes[a[o + 1]] || '', type: a[o + 1] < -1 ? j.types[-2 - a[o + 1]][0] : '', sys: sys, x: (A[0] + Q[0]) / 2, y: (A[1] + Q[1]) / 2, z: (A[2] + Q[2]) / 2, layer: ll });
      M.max[ll] = Math.max(M.max[ll] || 0, s0, s1);
      if (H) addBox((A[0] + Q[0]) / 2, (A[1] + Q[1]) / 2, (A[2] + Q[2]) / 2, len / 2, W / 2, H / 2, d[0] / len, d[1] / len, d[2] / len, ll, 2, s0, s1, info.length - 1);
      else { pipe.push(A[0], A[1], A[2], Q[0], Q[1], Q[2], ll, W / 2, s0, s1); M.pipeId.push(info.length - 1); }
    }
    M.box = new Float32Array(box); M.cyl = new Float32Array(cyl); M.pipe = new Float32Array(pipe);
    return M;
  }

  function mount(host, o) {
    var opt = { src: host.getAttribute('data-facility'), views: {}, view: 'all', motion: 'none', swing: 12, period: 36, fov: 20, fit: .9, weight: 1, fade: 450, move: 1300, sweep: 1700, maxDpr: 2, maxPx: 3.4e6, software: false, adapt: true, force: false, hold: -1, drag: false, labels: null, avoid: null, over: null, pulse: 1 };
    var key; for (key in (o || {})) opt[key] = o[key];
    var reduced = mq('(prefers-reduced-motion: reduce)'), canvas = doc.createElement('canvas'), gl = null, ia, G, M;
    var dead = false, lost = false, live = false, visible = true, dirty = true, paused = false, raf = 0, io, ro, rw, ratio = 0, pr = 1;
    var T = 0, vname = null, view = null, look = [], cam = { yaw: 0, pitch: 25, dist: 300, x: 64, y: 27, z: 0, fov: 20, cut: 99 }, from = null, to = null, moveT = 1e9, user = { yaw: 0, pitch: 0, zoom: 1 }, spin = 0, wayOn = [], wayT = [], pulse = 0;
    var lastTick = 0, lastDraw = 0, ticks = -30, slow = 0, crawl = 0, level = 0, minDt = 14, res = 1, rests = [6000, 20000], minMove = 0;
    var tags = [], taken = [], cover = [], tagW = 0, eye = [0, 0, 0], mvp = new Float32Array(16), stBox, stCyl, stPipe, S = new Float32Array(20), tableA = new Float32Array(NL * 4), tableB = new Float32Array(NL * 4), tableZ = new Float32Array(NZ * 4); while (wayOn.length < NW) wayOn.push(0);

    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity ' + opt.fade + 'ms ease' + (opt.drag ? ';touch-action:pan-y pinch-zoom;cursor:grab' : ';pointer-events:none');
    host.appendChild(canvas);

    // ----- styles: what a layer looks like. e edge colour, f face colour, a 0 hidden, 1 shown, 2 shown with moving light
    function styleOf(i, st) {
      var c = hex(LAYER[i][1]), k;
      if (st === 'off') return { e: [0, 0, 0], f: [0, 0, 0], a: 0 };
      if (st === 'lit' || st === 'dots') { k = LAYER[i][1] === 'ink' ? .115 : .2; return { e: c, f: [BG[0] + c[0] * k, BG[1] + c[1] * k, BG[2] + c[2] * k], a: st === 'dots' ? 3 : 2 }; }
      if (st === 'glass') return { e: [c[0] * .62, c[1] * .62, c[2] * .62], f: [BG[0] + c[0] * .06, BG[1] + c[1] * .06, BG[2] + c[2] * .06], a: 1 };
      k = { faint: .13, ghost: .25, line: .5, bright: .9 }[st] || .25;
      return { e: [INK[0] * k, INK[1] * k, INK[2] * k], f: [BG[0] + INK[0] * (.012 + k * .035), BG[1] + INK[1] * (.012 + k * .035), BG[2] + INK[2] * (.012 + k * .035)], a: 1 };
    }
    function parseLook(v) { var d = v.rest || 'off', r = LAYER.map(function () { return d; }); (v.look || '').split(/\s+/).forEach(function (w) { var p = w.split(':'); if (p[0] in IDX) r[IDX[p[0]]] = p[1] || 'line'; }); if (!/(^|\s)w0(:|\s|$)/.test(v.look || '')) r[IDX.w0] = r[IDX.w60]; return r; }   // walls without a fire rating look like the 60-minute ones, unless a view names them
    function parseLift(v) { var r = LAYER.map(function () { return 0; }); (v.lift || '').split(/\s+/).forEach(function (w) { var p = w.split(':'); if (p[0] in IDX) r[IDX[p[0]]] = +p[1] || 0; }); return r; }   // metres a field floats above its place

    // ----- camera
    function basis(yaw, pitch) { var cy = Math.cos(yaw * RAD), sy = Math.sin(yaw * RAD), cp = Math.cos(pitch * RAD), sp = Math.sin(pitch * RAD); return { r: [cy, sy, 0], u: [-sp * sy, sp * cy, cp], b: [cp * sy, -cp * cy, sp] }; }
    // yaw 0 looks north from the south; positive yaw goes round to the east side. b points from the target to the eye
    function fitTo(v) {
      var asp = canvas.width / canvas.height, B = basis(v.yaw, v.pitch), th = Math.tan((v.fov || opt.fov) * RAD / 2), b = v.box, c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], fit = v.fit || opt.fit, R = Math.sqrt(Math.pow(b[3] - b[0], 2) + Math.pow(b[4] - b[1], 2) + Math.pow(b[5] - b[2], 2)) / 2, d = R / th * 2, q, it, j;
      function span(d) { var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, j, X, Y, Z, w, x, y; for (j = 0; j < 8; j++) { X = (j & 1 ? b[3] : b[0]) - c[0]; Y = (j & 2 ? b[4] : b[1]) - c[1]; Z = (j & 4 ? b[5] : b[2]) - c[2]; w = Math.max(.1, d - (X * B.b[0] + Y * B.b[1] + Z * B.b[2])); x = (X * B.r[0] + Y * B.r[1] + Z * B.r[2]) / w / th / asp; y = (X * B.u[0] + Y * B.u[1] + Z * B.u[2]) / w / th; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, x1, y0, y1]; }
      for (it = 0; it < 24; it++) {
        q = span(d); for (j = 0; j < 3; j++) c[j] += (B.r[j] * (q[0] + q[1]) / 2 * asp + B.u[j] * (q[2] + q[3]) / 2) * th * d * .9;
        q = span(d); d = Math.max(d * mix(1, Math.max((q[1] - q[0]) / 2, (q[3] - q[2]) / 2) / fit, .7), R * 1.05);
      }
      return { yaw: v.yaw, pitch: v.pitch, dist: d, x: c[0], y: c[1], z: c[2], fov: v.fov || opt.fov, cut: v.cut === undefined ? 99 : v.cut };
    }
    function matrix() {
      var yaw = cam.yaw + user.yaw + spin, pitch = clamp(cam.pitch + user.pitch, 0, 89.9), d = cam.dist / user.zoom, B = basis(yaw, pitch), asp = canvas.width / canvas.height, f = 1 / Math.tan(cam.fov * RAD / 2), t = [cam.x, cam.y, cam.z], near = Math.max(d * .04, d - 320, .5), far = d + 420, i;
      eye = [t[0] + B.b[0] * d, t[1] + B.b[1] * d, t[2] + B.b[2] * d];
      var R = [B.r, B.u, B.b], tr = R.map(function (a) { return -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]); }), A = (far + near) / (near - far), C = 2 * far * near / (near - far);
      for (i = 0; i < 4; i++) { var x = i < 3 ? R[0][i] : tr[0], y = i < 3 ? R[1][i] : tr[1], z = i < 3 ? R[2][i] : tr[2]; mvp[i * 4] = f / asp * x; mvp[i * 4 + 1] = f * y; mvp[i * 4 + 2] = A * z + (i === 3 ? C : 0); mvp[i * 4 + 3] = -z; }
      return { d: d, ppm: canvas.height / 2 * f };
    }

    function size() {
      ratio = root.devicePixelRatio || 1; var w = host.clientWidth || 1, h = host.clientHeight || 1, d = Math.min(ratio, opt.maxDpr, Math.max(1, Math.sqrt(opt.maxPx / (w * h)))) * res;
      canvas.width = Math.max(1, Math.round(w * d)); canvas.height = Math.max(1, Math.round(h * d)); pr = canvas.width / w; tagW = 0;
      if (view) { var c = fitTo(view); if (moveT >= 1) cam = c; else to = c; }
    }

    // ----- graphics card
    function initGL() {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true, stencil: false, powerPreference: 'default', failIfMajorPerformanceCaveat: !opt.software, preserveDrawingBuffer: opt.hold >= 0 });
      if (!gl) throw new Error('WebGL unavailable');
      ia = gl.getExtension('ANGLE_instanced_arrays'); if (!ia || !gl.getExtension('OES_standard_derivatives')) throw new Error('extension unavailable');
      if (gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) < NL * 2 + NZ + 20) throw new Error('too few uniforms');
      function sh(t, s) { var x = gl.createShader(t); gl.shaderSource(x, s.replace(/\bBG\b/g, 'bg.rgb')); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(x)); return x; }
      function link(vs, fs, at) { var p = gl.createProgram(), u = {}, i, n, nm; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); at.forEach(function (a, i) { gl.bindAttribLocation(p, i, a); }); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
        for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); } return { p: p, u: u }; }
      function buf(d, t, use) { var b = gl.createBuffer(); t = t || gl.ARRAY_BUFFER; gl.bindBuffer(t, b); gl.bufferData(t, d, use || gl.STATIC_DRAW); return b; }
      var v = [], ix = [], f, s, i, e, cv = [], ci = [], N = 28;
      for (f = 0; f < 3; f++) for (s = -1; s < 2; s += 2) { e = v.length / 6; for (i = 0; i < 4; i++) { var p = [0, 0, 0], q = [0, 0, 0]; p[f] = s; q[f] = s; p[(f + 1) % 3] = i & 1 ? 1 : -1; p[(f + 2) % 3] = i & 2 ? 1 : -1; v.push(p[0], p[1], p[2], q[0], q[1], q[2]); } if (s > 0) ix.push(e, e + 1, e + 2, e + 2, e + 1, e + 3); else ix.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); }
      for (i = 0; i <= N; i++) { var a = i / N * 2 * Math.PI, x = Math.cos(a), y = Math.sin(a); cv.push(x, y, -1, x, y, 0, x, y, 1, x, y, 0, x, y, -1, 0, 0, -1, x, y, 1, 0, 0, 1); if (i < N) { e = i * 4; ci.push(e, e + 4, e + 1, e + 1, e + 4, e + 5); if (i > 0 && i < N - 1) { ci.push(2, e + 6, e + 2, 3, e + 3, e + 7); } } }
      G = { box: link(VS_BOX, FS_BOX, ['v', 'n', 'c', 'h', 'd', 'k', 'st']), cyl: link(VS_CYL, FS_CYL, ['v', 'n', 'c', 'h', 'd', 'k', 'st']), pipe: link(VS_PIPE, FS_PIPE, ['v', 'c0', 'h0', 'k', 'st']), way: link(VS_WAY, FS_WAY, ['v', 'c', 'h', 'k']),
        cube: buf(new Float32Array(v)), cubeI: buf(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER), tube: buf(new Float32Array(cv)), tubeI: buf(new Uint16Array(ci), gl.ELEMENT_ARRAY_BUFFER), tubeN: ci.length, quad: buf(new Float32Array([0, -1, 0, 1, 1, -1, 1, 1])),
        ibox: buf(M.box), icyl: buf(M.cyl), ipipe: buf(M.pipe), sbox: buf(stBox, 0, gl.DYNAMIC_DRAW), scyl: buf(stCyl, 0, gl.DYNAMIC_DRAW), spipe: buf(stPipe, 0, gl.DYNAMIC_DRAW), iway: buf(M.way) };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);
    }
    function attr(i, b, n, stride, off, div, type, norm) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type || gl.FLOAT, !!norm, stride, off); ia.vertexAttribDivisorANGLE(i, div); }
    function off(n) { for (var i = n; i < 8; i++) gl.disableVertexAttribArray(i); }

    function tables() {
      var i, j, l;
      for (i = 0; i < NL; i++) { l = look[i]; for (j = 0; j < 3; j++) { tableA[i * 4 + j] = l.e[j]; tableB[i * 4 + j] = l.f[j]; } tableA[i * 4 + 3] = l.a; tableB[i * 4 + 3] = M.max[i] !== undefined ? l.front : 0; tableZ[i] = l.z; }
    }
    function draw() {
      if (dirty) { size(); dirty = false; }
      var C = matrix(), w = canvas.width, h = canvas.height, pen = opt.weight * Math.max(1, pr) * .92, span = view ? view.span || C.d * .36 : 100, u, P, near = C.d - 60 * clamp(C.d / 400, .3, 1);
      tables(); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND);
      var lam = clamp(span / 5, 3, 46), pl = [1 / lam, T / 2600, pulse * opt.pulse, 0], haze = view && view.haze !== undefined ? view.haze : .5;
      function common(P) { u = P.u; gl.useProgram(P.p); gl.uniformMatrix4fv(u.m, false, mvp); if (u.A) gl.uniform4fv(u.A, tableA); if (u.B) gl.uniform4fv(u.B, tableB); if (u.S) gl.uniform4fv(u.S, S); if (u.Z) gl.uniform4fv(u.Z, tableZ); if (u.g) gl.uniform4f(u.g, cam.cut, C.ppm, .62 * pen, 3.2 * pr); if (u.fg) gl.uniform4f(u.fg, near, 1 / Math.max(40, C.d * .55), haze, 0); if (u.eye) gl.uniform3fv(u.eye, eye); if (u.bg) gl.uniform4f(u.bg, BG[0], BG[1], BG[2], pen); if (u.pl) gl.uniform4fv(u.pl, pl); if (u.cp) { var cq = view && view.clip || [0, 0, 0, 1, -1]; gl.uniform4f(u.cp, cq[0], cq[1], cq[2], cq[3]); gl.uniform1f(u.cq, cq[4] === undefined ? -1e6 : cq[4]); } if (u.gh) gl.uniform3f(u.gh, INK[0] * .2, INK[1] * .2, INK[2] * .2); }
      P = G.box; common(P); attr(0, G.cube, 3, 24, 0, 0); attr(1, G.cube, 3, 24, 12, 0); off(7); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.cubeI);
      [[0, M.ground], [M.ground, M.box.length / 13 - M.ground]].forEach(function (r, i) { var b = r[0] * 52; gl.depthMask(i > 0); attr(2, G.ibox, 3, 52, b, 1); attr(3, G.ibox, 3, 52, b + 12, 1); attr(4, G.ibox, 3, 52, b + 24, 1); attr(5, G.ibox, 4, 52, b + 36, 1); attr(6, G.sbox, 1, 1, r[0], 1, gl.UNSIGNED_BYTE); ia.drawElementsInstancedANGLE(gl.TRIANGLES, 36, gl.UNSIGNED_SHORT, 0, r[1]); });
      P = G.cyl; common(P); attr(0, G.tube, 3, 24, 0, 0); attr(1, G.tube, 3, 24, 12, 0); attr(2, G.icyl, 3, 52, 0, 1); attr(3, G.icyl, 3, 52, 12, 1); attr(4, G.icyl, 3, 52, 24, 1); attr(5, G.icyl, 4, 52, 36, 1); attr(6, G.scyl, 1, 1, 0, 1, gl.UNSIGNED_BYTE);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.tubeI); ia.drawElementsInstancedANGLE(gl.TRIANGLES, G.tubeN, gl.UNSIGNED_SHORT, 0, M.cyl.length / 13);
      gl.disable(gl.CULL_FACE); P = G.pipe; common(P); attr(0, G.quad, 2, 0, 0, 0); attr(1, G.ipipe, 3, 40, 0, 1); attr(2, G.ipipe, 3, 40, 12, 1); attr(3, G.ipipe, 4, 40, 24, 1); attr(4, G.spipe, 1, 1, 0, 1, gl.UNSIGNED_BYTE); off(5);
      ia.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, M.pipe.length / 10);
      if (wayOn.some(function (x) { return x > .004; })) {
        P = G.way; common(P); attr(0, G.quad, 2, 0, 0, 0); attr(1, G.iway, 3, 36, 0, 1); attr(2, G.iway, 3, 36, 12, 1); attr(3, G.iway, 3, 36, 24, 1); off(4); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.uniform4fv(u.W, wayTable()); [[1, 9 * pr, 1, 0], [0, 1.5 * pen, .5, 0], [0, 1.5 * pen, 1, 1]].forEach(function (q) { gl.uniform1f(u.halo, q[0]); gl.uniform1f(u.hw, q[1]); gl.uniform1f(u.seen, q[2]); if (q[3]) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST); ia.drawArraysInstancedANGLE(gl.TRIANGLE_STRIP, 0, 4, M.way.length / 9); });
        gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      }
      gl.enable(gl.CULL_FACE); place();
    }
    function wayTable() { var r = new Float32Array(NW * 4); M.wayNames.forEach(function (n, i) { var c = hex(M.wayCol[i]); r[i * 4] = c[0]; r[i * 4 + 1] = c[1]; r[i * 4 + 2] = c[2]; r[i * 4 + 3] = wayOn[i] * M.wayLen[i]; }); return r; }

    // ----- names in the picture: plain HTML, moved with the view
    // A name stays inside the picture. Where it would touch another name, its line or fixed words over the picture (opt.avoid), it stands higher or on the other side of its line, or it waits.
    // What only lies over the picture for a while (opt.over: the card of a part) moves no name. It hides the names it covers, and they are back in the same places when it goes.
    function rects(list, o) { return (list || []).map(function (n) { var r = n.getBoundingClientRect(); return r.width ? [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top] : null; }).filter(Boolean); }
    function same(a, b) { return a.length === b.length && a.every(function (r, i) { return r.every(function (v, j) { return Math.abs(v - b[i][j]) < .5; }); }); }
    function place() {
      if (!tags.length) return; var w = host.clientWidth, h = host.clientHeight, show = moveT >= 1 || !from, stem = view.stem === undefined ? 22 : view.stem, used, lines = [];
      if (w !== tagW) {
        tagW = w; tags.forEach(function (t) { t.w = t.box.offsetWidth; t.h = t.box.offsetHeight; }); var o = host.getBoundingClientRect(), fixed = rects(opt.avoid, o), top = rects(opt.over, o);
        cover = top.length ? fixed.concat(top) : [];
        if (!top.length && !same(fixed, taken)) { taken = fixed; tags.forEach(function (t) { t.up = 0; }); }   // the fixed words changed: the names start again from their first places
      }
      used = taken.slice();
      tags.forEach(function (t) { var p = t.at, W = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15], x = (mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12]) / W, y = (mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13]) / W, ok = show && t.w > 0 && W > 0 && Math.abs(x) < 1 && Math.abs(y) < .98,
        X = (x * .5 + .5) * w, Y = (.5 - y * .5) * h, l = t.left ? X - t.w + 1 : X, s = t.s, r, m, k;
        // tight views: when there is no such place, a name may cross the line of another one, but never its words
        // t.up: 0 to 3 steps up on its own side, 4 to 7 the same on the other side; the place it has now comes first, so that nothing jumps while the model turns
        // names without a stem line stand on their own layer: there or nowhere
        if (ok) { ok = (view.tight ? [1, 0] : [1]).some(function (strict) { return (view.stem < 0 ? [0] : [t.up, 0, 1, 4, 2, 5, 3, 6, 7]).some(function (k) { var b = Y - stem - (k & 3) * (t.h + 3), a = k > 3 ? t.left ? X : X - t.w + 1 : l; s = clamp(a, 4, Math.max(4, w - 4 - t.w)); r = [s, b - t.h, s + t.w, b]; m = [X - 3, b, X + 3, Y]; s -= l; if (r[1] < 2 || used.some(function (q) { return touch(r, q) || strict && touch(m, q); }) || strict && lines.some(function (q) { return touch(r, q) || touch(m, q); })) return false; t.up = k; return true; }); }); if (ok) { used.push(r); lines.push(m); ok = !cover.some(function (q) { return touch(r, q) || touch(m, q); }); } else s = t.s; }
        k = (t.up & 3) * (t.h + 3); if (k !== t.put) { t.put = k; t.el.style.setProperty('--up', k + 'px'); }
        t.el.style.transform = 'translate(' + X.toFixed(1) + 'px,' + Y.toFixed(1) + 'px)'; if (s !== t.s) { t.s = s; t.box.style.transform = s ? 'translateX(' + s.toFixed(1) + 'px)' : ''; } t.el.classList.toggle('on', ok); });
    }
    function touch(a, q) { return a[0] < q[2] && a[2] > q[0] && a[1] < q[3] - 1 && a[3] > q[1] + 1; }
    function setTags(v) {
      if (!opt.labels) return; tags.forEach(function (t) { var e = t.el; e.classList.remove('on'); setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 300); });
      tags = (v.tags || []).map(function (t) { var e = doc.createElement('span'), i = doc.createElement('i'); e.className = 'fx-tag' + (t[4] ? ' ' + t[4] : ''); i.innerHTML = units(t[3]); if (v.stem !== undefined) e.style.setProperty('--stem', v.stem + 'px'); e.appendChild(i); opt.labels.appendChild(e); return { at: t, el: e, box: i, left: t[4] === 'l', s: 0, up: 0, put: 0 }; }); tagW = 0;
    }

    // ----- views
    function go(name, now) {
      var v = opt.views[name]; if (!v) return; var first = !view; vname = name; view = v; now = now || level > 1;   // too slow for movement: the next view at once
      if (!live && !first) return; if (!canvas.width || dirty) size();
      var st = parseLook(v), lf = parseLift(v); to = fitTo(v); from = { yaw: cam.yaw + user.yaw + spin, pitch: cam.pitch + user.pitch, dist: cam.dist / user.zoom, x: cam.x, y: cam.y, z: cam.z, fov: cam.fov, cut: cam.cut };
      if (first) { from = null; cam = to; moveT = 1; } else { while (from.yaw - to.yaw > 180) from.yaw -= 360; while (from.yaw - to.yaw < -180) from.yaw += 360; user = { yaw: 0, pitch: 0, zoom: 1 }; spin = 0; T0 = T; moveT = now || reduced ? 1 : 0; cam = moveT ? to : from; }
      wear(st, lf, now);
      setTags(v); host.dispatchEvent(new CustomEvent('view', { detail: { name: name } })); wake();
    }
    // the look alone: layers change, the camera stays where it is
    function wear(st, lf, now) {
      st.forEach(function (s, i) { var n = styleOf(i, s), l = look[i]; if (!l) { look[i] = { e: n.e.slice(), f: n.f.slice(), a: n.a, front: M.max[i] !== undefined ? 1e4 : 0, tgt: n, name: s, z: lf[i], z0: lf[i], z1: lf[i] }; return; }
        l.z0 = l.z; l.z1 = lf[i]; if (now || reduced) l.z = lf[i];
        if (l.name !== s) { if (M.max[i] !== undefined && s === 'lit' && !reduced && !now) { l.front = 0; l.e = n.e.slice(); l.hid = l.a < .5; if (l.hid) l.a = 2; } l.tgt = n; l.name = s; } });
      if (now || reduced) look.forEach(function (l) { l.e = l.tgt.e.slice(); l.f = l.tgt.f.slice(); l.a = l.tgt.a; l.front = 1e4; });
      pulse = 0;
    }
    var T0 = 0, settled = false;
    function step(dt) {
      var kk = 1 - Math.exp(-dt / 190), e, j;
      if (!paused && opt.hold < 0) T += dt;
      if (moveT < 1) { moveT = Math.min(1, moveT + dt / opt.move); e = ease(moveT); for (j in to) cam[j] = j === 'dist' ? Math.exp(mix(Math.log(from.dist), Math.log(to.dist), e)) : mix(from[j], to[j], e); look.forEach(function (l) { l.z = mix(l.z0, l.z1, e); }); if (moveT >= 1) cam = { yaw: to.yaw, pitch: to.pitch, dist: to.dist, x: to.x, y: to.y, z: to.z, fov: to.fov, cut: to.cut }; }
      pulse += ((moveT >= 1 || !from ? 1 : 0) - pulse) * kk * .5;
      if (opt.motion === 'swing' && !reduced && opt.hold < 0) spin = Math.sin((T - T0) / 1000 / opt.period * 2 * Math.PI) * opt.swing * clamp((T - T0) / 5000, 0, 1);
      settled = true;
      look.forEach(function (l, i) {
        for (j = 0; j < 3; j++) { l.e[j] += (l.tgt.e[j] - l.e[j]) * kk; l.f[j] += (l.tgt.f[j] - l.f[j]) * kk; if (Math.abs(l.tgt.e[j] - l.e[j]) > .004) settled = false; }
        l.a += (l.tgt.a - l.a) * kk; if (Math.abs(l.tgt.a - l.a) < .01) l.a = l.tgt.a; else settled = false;
        if (M.max[i] !== undefined && l.front < M.max[i] + 40) { l.front += dt / opt.sweep * (M.max[i] + 40); settled = false; }
      });
      wayOn.forEach(function (x, i) { var g = wayT[i] || 0; if (x !== g) { wayOn[i] = g ? Math.min(1, x + dt / 2600) : 0; settled = false; } });
    }
    function moving() { return look.some(function (l, i) { return M.max[i] > 0 && l.tgt && l.tgt.a > 1.5; }) || wayT.some(function (x) { return x; }); }
    function animating() { return moveT < 1 || !settled || (level < 2 && !reduced && !paused && opt.hold < 0 && (opt.motion !== 'none' || (moving() && opt.pulse > 0))); }
    function wake() { if (!raf && live && !lost && !dead) raf = requestAnimationFrame(frame); }
    function frame(now) {
      var t; raf = 0; if (dead || lost) return;
      if (!visible || doc.hidden) { lastTick = lastDraw = 0; return; }
      if (root.devicePixelRatio !== ratio) dirty = true;
      if (opt.adapt && lastTick && level < 2) { t = now - lastTick; if (++ticks > 0) { if (t > (level ? 45 : 24)) slow++; if (t > 60) crawl++; }   // a computer that holds 30 pictures a second keeps the live view
        if (crawl > 12 || ticks > 59) { t = level; if (crawl > 12) level = 2; else if (slow > 36) level++; if (level !== t) { minDt = 30; res = .75; dirty = true; } if (level > 1) { res = 1; host.classList.add('is-still'); if (rests.length) setTimeout(again, rests.shift()); } ticks = slow = crawl = 0; } }
      lastTick = now; if (lastDraw && now - lastDraw < minDt - 3) { wake(); return; }
      step(Math.min(lastDraw ? now - lastDraw : 16.7, 100)); lastDraw = now; draw(); if (animating()) wake(); else lastTick = lastDraw = 0;
    }
    function again() { if (dead) return; level = rests.length ? 0 : 1; minDt = level ? 30 : 14; res = level ? .75 : 1; dirty = true; lastTick = lastDraw = 0; host.classList.remove('is-still'); wake(); }
    function watch() { var q = root.matchMedia && root.matchMedia('(resolution: ' + root.devicePixelRatio + 'dppx)'); if (q && q.addEventListener) q.addEventListener('change', function () { if (!dead) { dirty = true; wake(); watch(); } }, { once: true }); }
    function show(on) { if (on) host.classList.remove('is-fallback'); host.classList.toggle('is-live', on); canvas.style.opacity = on ? 1 : 0; }
    function destroy() { dead = true; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) { ro.disconnect(); rw.disconnect(); } doc.removeEventListener('visibilitychange', wake); show(false); var x = gl && gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); if (canvas.parentNode) canvas.parentNode.removeChild(canvas); tags.forEach(function (t) { if (t.el.parentNode) t.el.parentNode.removeChild(t.el); }); tags = []; }
    function fail(e) { if (dead) return; destroy(); host.classList.add('is-fallback'); if (opt.onError) opt.onError(e); }

    // ----- what stands under a point of the picture: a line from the eye against every shown box, cylinder and pipe. x, y in CSS pixels, slack = how many pixels beside a lit part still count
    function pick(x, y, slack) {
      if (!live || lost || dead) return null;
      var w = host.clientWidth, h = host.clientHeight, th = Math.tan(cam.fov * RAD / 2), B = basis(cam.yaw + user.yaw + spin, clamp(cam.pitch + user.pitch, 0, 89.9)), X = (x / w * 2 - 1) * th * w / h, Y = (1 - y / h * 2) * th, q, i, t0 = 0, t1 = 1e6, hit = { t: 1e9 }, near = { t: 1e9 }, floor = { t: 1e9 };
      var D = [0, 1, 2].map(function (i) { return B.r[i] * X + B.u[i] * Y - B.b[i]; }), len = Math.sqrt(dot(D, D)); D = D.map(function (v) { return v / len; }); slack = (slack || 0) * 2 * th / h;   // metres beside the line for each metre away
      if (view && view.clip) { q = view.clip; var e = dot(eye, q), s = dot(D, q), lo = q[4] === undefined ? -1e6 : q[4]; if (Math.abs(s) < 1e-6) { if (e > q[3] || e < lo) return null; } else { t0 = Math.max(0, Math.min((lo - e) / s, (q[3] - e) / s)); t1 = Math.max((lo - e) / s, (q[3] - e) / s); } }
      function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
      function box(o, pad) {   // distance along the line, or -1
        var b = M.box, l = look[b[o + 9]], cz = b[o + 2], hz = b[o + 5], d = [b[o + 6], b[o + 7], b[o + 8]], a = t0, z = t1, k; if (b[o + 10] === 1) { k = Math.min(cz + hz, cam.cut) - (cz - hz); if (k <= 0) return -1; cz = cz - hz + k / 2; hz = k / 2; } if (!hz) return -1;
        var n = Math.abs(d[2]) > .9 ? 1 : Math.sqrt(d[0] * d[0] + d[1] * d[1]), v = Math.abs(d[2]) > .9 ? [0, 1, 0] : [-d[1] / n, d[0] / n, 0], u = [d[1] * v[2] - d[2] * v[1], d[2] * v[0] - d[0] * v[2], d[0] * v[1] - d[1] * v[0]], p = [eye[0] - b[o], eye[1] - b[o + 1], eye[2] - cz - l.z], H = [b[o + 3] + pad, b[o + 4] + pad, hz + pad], A = [d, v, u];
        for (k = 0; k < 3; k++) { var P = dot(p, A[k]), S = dot(D, A[k]); if (Math.abs(S) < 1e-9) { if (Math.abs(P) > H[k]) return -1; continue; } var g = (-H[k] - P) / S, f = (H[k] - P) / S; a = Math.max(a, Math.min(g, f)); z = Math.min(z, Math.max(g, f)); if (a > z) return -1; }
        if (b[o + 10] === 5 && (dot(p, d) + dot(D, d) * a) / H[0] + (dot(p, v) + dot(D, v) * a) / H[1] > 0) return -1;   // a slab with three corners: beside its long side
        return a;
      }
      function rod(A, U, r, z) {   // a round bar from A along U: distance along the line and how far beside it, as [t, gap]
        var p = [eye[0] - A[0], eye[1] - A[1], eye[2] - A[2] - z], b = dot(D, U), c = dot(U, U), d = dot(D, p), e = dot(U, p), m = c - b * b, s = clamp(m > 1e-9 ? (e - b * d) / m : 0, 0, 1), t = s * b - d, g = [0, 1, 2].map(function (i) { return p[i] + D[i] * t - U[i] * s; }); return [t < t0 ? t - r : Math.max(t0, t - r), Math.sqrt(dot(g, g)) - r];
      }
      // a standing cylinder has flat ends, a bar has round ones: does the line meet it?
      function flat(R, pad) { var A = R[0], U = R[1], L = Math.sqrt(dot(U, U)), d = U.map(function (v) { return v / L; }), p = [eye[0] - A[0], eye[1] - A[1], eye[2] - A[2] - look[R[2]].z], P = dot(p, d), S = dot(D, d), a = t0, z = t1, f, h, r = R[3] + pad; if (Math.abs(S) < 1e-9) { if (P < -pad || P > L + pad) return false; } else { f = (-pad - P) / S; h = (L + pad - P) / S; a = Math.max(a, Math.min(f, h)); z = Math.min(z, Math.max(f, h)); } var v = p.map(function (x, k) { return x - P * d[k]; }), w = D.map(function (x, k) { return x - S * d[k]; }), m = dot(w, w), n = dot(v, w), c = dot(v, v) - r * r; if (m < 1e-12) return c <= 0 && a <= z; h = n * n - m * c; if (h < 0) return false; h = Math.sqrt(h); return Math.max(a, (-n - h) / m) <= Math.min(z, (-n + h) / m); }
      function take(t, id, row, lit, gap) { var o = { t: t, id: id, row: row, lit: lit }; if (gap <= 0) { if (row >= 0 && row < M.ground) { if (t < floor.t) floor = o; } else if (t < hit.t) hit = o; } else if (id >= 0 && lit && t < near.t) near = o; }
      function shown(l) { return look[l].tgt.a > .5; }
      function on(l, mark) { return look[l].tgt.a > 1.5 || mark === 1 || mark === 2; }   // lit by its layer, or marked as lost or as taking over
      for (i = 0; i < M.boxId.length; i++) { q = i * 13; var L = M.box[q + 9], lit; if (!shown(L)) continue; lit = on(L, stBox[i]); e = box(q, 0); if (e >= 0) take(e, M.boxId[i], i, lit, 0); else if (lit && slack && M.boxId[i] >= 0) { len = Math.sqrt(Math.pow(M.box[q] - eye[0], 2) + Math.pow(M.box[q + 1] - eye[1], 2) + Math.pow(M.box[q + 2] - eye[2], 2)); e = box(q, slack * len); if (e >= 0) take(e, M.boxId[i], i, lit, 1); } }
      function round(ids, marks, n, get) { for (i = 0; i < ids.length; i++) { q = i * n; var R = get(q), lit = on(R[2], marks[i]), g; if (!shown(R[2])) continue; g = rod(R[0], R[1], R[3], look[R[2]].z); if (g[0] < t0 || g[0] > t1 || n === 13 && !flat(R, slack * g[0])) continue; g[1] -= Math.min(.02, slack * g[0]); if (g[1] <= 0) take(g[0], ids[i], -1, lit, 0); else if (g[1] <= slack * g[0]) take(g[0], ids[i], -1, lit, 1); } }
      round(M.cylId, stCyl, 13, function (q) { var c = M.cyl, k = c[q + 4]; return [[c[q] - c[q + 6] * k, c[q + 1] - c[q + 7] * k, c[q + 2] - c[q + 8] * k], [c[q + 6] * 2 * k, c[q + 7] * 2 * k, c[q + 8] * 2 * k], c[q + 9], c[q + 3]]; });
      round(M.pipeId, stPipe, 10, function (q) { var c = M.pipe; return [[c[q], c[q + 1], c[q + 2]], [c[q + 3] - c[q], c[q + 4] - c[q + 1], c[q + 5] - c[q + 2]], c[q + 6], c[q + 7]]; });
      if (near.t < hit.t + .5 && !(hit.id >= 0 && hit.lit)) hit = near;
      if (floor.t < hit.t && !(hit.id >= 0 && hit.lit)) hit = floor;   // slab, yard and road are drawn see-through: a lit part below them is the one that is meant
      if (hit.t > 1e8) return null;
      var at = [0, 1, 2].map(function (i) { return eye[i] + D[i] * hit.t; }), r = { at: at, t: hit.t, layer: '' };
      if (hit.id >= 0) { r.part = M.info[hit.id]; r.what = r.part.run === undefined ? 'item' : 'run'; r.layer = LAYER[r.part.layer][0]; return r; }
      if (hit.row >= M.doorAt && hit.row < M.zoneAt) { r.what = 'door'; r.n = hit.row - M.doorAt; r.layer = 'door'; return r; }
      r.layer = LAYER[M.box[hit.row * 13 + 9]][0]; r.what = 'fabric'; if (/^(slab|yard|road|room2)$/.test(r.layer)) for (i = 0; i < M.zones.length; i++) { q = M.zones[i]; if (at[0] > q[0] && at[0] < q[2] && at[1] > q[1] && at[1] < q[3]) { r.what = 'room'; r.n = i; break; } } return r;
    }
    // the traced ways, joined into one buffer with the distance along each
    function buildWays() {
      var W = opt.ways || [], out = []; M.wayNames = []; M.wayCol = []; M.wayLen = [];
      W.forEach(function (w, i) { var p = w.points || M.ways[w.name], s = 0, k, l; if (!p) return; M.wayNames.push(w.id || w.name); M.wayCol.push(w.color); for (k = 3; k < p.length; k += 3) { l = Math.sqrt(Math.pow(p[k] - p[k - 3], 2) + Math.pow(p[k + 1] - p[k - 2], 2) + Math.pow(p[k + 2] - p[k - 1], 2)) / 100; out.push(p[k - 3] / 100, p[k - 2] / 100, p[k - 1] / 100, p[k] / 100, p[k + 1] / 100, p[k + 2] / 100, s, s + l, i); s += l; } M.wayLen.push(s); });
      M.way = new Float32Array(out.length ? out : 9);
    }
    // marks: every part gets a number 0 to 4; numbers 1 to 4 have a colour of their own (lost, takes over, ...)
    function setMarks(fn, colours) {
      function run(ids, arr) { for (var i = 0; i < arr.length; i++) arr[i] = ids[i] >= 0 && fn ? fn(M.info[ids[i]]) || 0 : 0; }
      run(M.boxId, stBox); run(M.cylId, stCyl); run(M.pipeId, stPipe); S = new Float32Array(20); (colours || []).forEach(function (c, i) { var r = hex(c[0]); S[(i + 1) * 4] = r[0] * (c[2] || 1); S[(i + 1) * 4 + 1] = r[1] * (c[2] || 1); S[(i + 1) * 4 + 2] = r[2] * (c[2] || 1); S[(i + 1) * 4 + 3] = c[1] === undefined ? 1 : c[1]; });
      [[G.sbox, stBox], [G.scyl, stCyl], [G.spipe, stPipe]].forEach(function (q) { gl.bindBuffer(gl.ARRAY_BUFFER, q[0]); gl.bufferData(gl.ARRAY_BUFFER, q[1], gl.DYNAMIC_DRAW); }); wake();
    }

    function boot() {
      var c = navigator.connection || {}; if (dead || (!opt.force && (c.saveData || /2g/.test(c.effectiveType || '')))) return;
      mark('fetch');
      fetch(opt.src).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
        if (dead) return; mark('data'); M = parse(j); buildWays(); stBox = new Uint8Array(M.box.length / 13); stCyl = new Uint8Array(M.cyl.length / 13); stPipe = new Uint8Array(M.pipe.length / 10); mark('parsed'); initGL(); mark('built');
        size(); dirty = false; view = null; go(opt.view); if (opt.hold >= 0) { T = opt.hold * 1000; pulse = 1; } step(0); draw(); mark('drawn'); live = true;
        requestAnimationFrame(function () { if (dead) return; mark('first-frame'); show(true); host.dispatchEvent(new CustomEvent('ready')); wake(); });
      }).catch(fail);
    }
    function idle() { (root.requestIdleCallback || function (f) { setTimeout(f, 200); })(boot, { timeout: 1500 }); }

    // the graphics card can take its memory back: wait for it a few seconds while the page is seen, then give up and leave the pictures
    var lostT = 0; function gone() { if (!lost || dead) return; if (doc.hidden) lostT = setTimeout(gone, 5000); else fail(new Error('graphics context lost')); }
    function names(on) { if (opt.labels) opt.labels.style.visibility = on ? '' : 'hidden'; }
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (dead) return; lost = true; show(false); names(false); clearTimeout(lostT); lostT = setTimeout(gone, 5000); });
    canvas.addEventListener('webglcontextrestored', function () { if (dead) return; clearTimeout(lostT); try { initGL(); lost = false; dirty = true; lastTick = lastDraw = 0; draw(); show(true); names(true); wake(); } catch (err) { fail(err); } });
    if ('IntersectionObserver' in root) { io = new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; wake(); }); io.observe(host); }
    if ('ResizeObserver' in root) {
      ro = new ResizeObserver(function () { dirty = true; tagW = 0; wake(); }); ro.observe(host);
      rw = new ResizeObserver(function () { tagW = 0; wake(); }); (opt.avoid || []).concat(opt.over || []).forEach(function (n) { rw.observe(n); });   // words or a card over the picture come, go or change their size: the names look again
    }
    doc.addEventListener('visibilitychange', wake); watch();
    if (opt.drag) { var grab = null;
      canvas.addEventListener('pointerdown', function (e) { if (e.button) return; grab = { x: e.clientX, y: e.clientY, yaw: user.yaw + spin, pitch: user.pitch, still: true }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} canvas.style.cursor = 'grabbing'; });
      canvas.addEventListener('pointermove', function (e) { if (!grab) return; if (grab.still && Math.abs(e.clientX - grab.x) + Math.abs(e.clientY - grab.y) < 6) return; if (grab.still) { grab.still = false; grab.x = e.clientX; grab.y = e.clientY; } if (moveT < 1) return; user.yaw = grab.yaw - (e.clientX - grab.x) * .28; spin = 0; user.pitch = clamp(grab.pitch + (e.clientY - grab.y) * .22, 4 - cam.pitch, 89 - cam.pitch); T0 = T; wake(); });
      canvas.addEventListener('pointerup', function (e) { if (!grab || !grab.still) return; var r = canvas.getBoundingClientRect(); host.dispatchEvent(new CustomEvent('tap', { detail: { x: e.clientX - r.left, y: e.clientY - r.top, touch: e.pointerType === 'touch' } })); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { canvas.addEventListener(n, function () { grab = null; canvas.style.cursor = 'grab'; }); }); }
    if (opt.now) boot(); else if (doc.readyState === 'complete') idle(); else root.addEventListener('load', idle, { once: true });

    return {
      go: go, mark: setMarks, pick: pick,
      look: function (s) { if (live && !lost && !dead) { s = { look: s }; wear(parseLook(s), parseLift(view)); wake(); } },
      ways: function (names) { wayT = M ? M.wayNames.map(function (n) { return names && names.indexOf(n) >= 0 ? 1 : 0; }) : []; wayOn = wayOn.map(function (x, i) { return wayT[i] ? (reduced || opt.hold >= 0 ? 1 : 0) : 0; }); if (reduced) settled = false; wake(); },
      moves: function () { return live && !reduced && moving(); },
      pause: function (on) { paused = !!on; lastTick = lastDraw = 0; wake(); },
      zoom: function (f) { user.zoom = clamp(user.zoom * f, .5, 8); wake(); }, orbit: function (a, b) { user.yaw += a; user.pitch = clamp(user.pitch + b, 4 - cam.pitch, 89 - cam.pitch); wake(); }, reset: function () { user = { yaw: 0, pitch: 0, zoom: 1 }; T0 = T; spin = 0; wake(); },
      redraw: function () { if (live && !lost && !dead) { step(0); draw(); } },
      set: function (v) { for (var k in v) opt[k] = v[k]; dirty = true; wake(); },
      state: function () { return { live: live, view: vname, lost: lost, dead: dead, paused: paused, level: level, reduced: reduced, boxes: M ? M.box.length / 13 : 0, cylinders: M ? M.cyl.length / 13 : 0, pipes: M ? M.pipe.length / 10 : 0, canvas: canvas.width + 'x' + canvas.height, cam: cam, user: user }; },
      model: function () { return M; }, destroy: destroy
    };
  }

  // the cover of the home page: one view of the whole site, all in white; then one field at a time in its colour (the letters are those of the project page, z = all of them)
  var BASE = 'slab:faint ext:line w120:ghost w60:ghost rack:faint rackl:faint crah:ghost chiller:ghost pump:ghost cdu:ghost busa:faint busb:faint pwra:ghost pwrb:ghost gena:ghost genb:ghost fpump:ghost ';
  function lit(s) { return s.split(' ').map(function (l) { return l + ':lit'; }).join(' '); }
  var M_ = 'crah chiller pump valve cdu room chws chwr lcs lcr', E_ = 'busa busb pwra pwrb gena genb traya trayb ats', F_ = 'fw pa head fpump gas', T_ = 'tel';
  var COVER = {
    view: { yaw: 62, pitch: 36, fov: 30, fit: .92, box: [-24, -20, 0, 192, 74, 8], cut: 2.4, haze: .42,
      look: 'slab:faint ext:bright w120:line w60:ghost rack:line rackl:line crah:bright chiller:bright pump:bright cdu:bright busa:line busb:line pwra:line pwrb:line gena:bright genb:bright traya:ghost trayb:ghost chws:bright chwr:line lcs:line lcr:line fpump:bright' },
    look: { s: 'slab:faint ext:ghost w120:faint w60:faint rack:faint rackl:faint crah:faint chiller:ghost pump:faint gena:ghost genb:ghost fpump:ghost col:lit raft:lit sec:line foot:line',
      m: BASE + lit(M_), e: BASE + lit(E_), f: BASE + lit(F_), t: BASE + lit(T_), z: BASE + 'ext:bright rack:line rackl:line ' + lit([M_, E_, 'fpump gas', T_].join(' ')) } };

  root.Facility = { mount: mount, cover: COVER, layers: LAYER.map(function (l) { return l[0]; }) };
})(window);
