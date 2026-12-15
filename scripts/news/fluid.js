/* Fluid patterns for the Breaking pages.
   Slow, organic movement drawn with WebGL in the page's own colours: five patterns, one small engine,
   no library. Each surface keeps its CSS pattern underneath, so nothing is lost without WebGL or script.
   Patterns: contours (folding contour lines), silk (ribbons with fine fibres), caustics (moving light seams),
   threads (fine bending filaments) and marble (pastel liquid folds).
   Kept gentle on purpose: fixed composition, no zooms or flashes, 30 frames a second at most, a capped
   drawing size, paused when off screen, in a hidden tab, when the reader presses Pause motion, and still
   by default for readers who ask their device for less motion.
   One surface can also take a drop (AISFluid.drop): rings spread through its pattern like water, then settle. */
(function (w, d) {
  'use strict';
  if (w.AISFluid) return;   // loaded once, even where the page script is run again

  var TAU = 6.283185307179586;
  var CYCLE = 48;            // seconds for one full loop at speed 1
  var MAX_PIXELS = 560000;   // drawing size cap for one surface
  var MAX_DPR = 1.5;
  var FRAME_MS = 1000 / 30;
  var DROP_LIFE = 7;         // seconds a drop's rings last

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

  /* Shared pieces: hash, gradient noise, fractal noise. P is the loop phase (0 to 2 pi), so every
     pattern returns exactly to its start and never drifts into the blocky numbers large times give. */
  var COMMON = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 R;',          // drawing size in pixels
    'uniform float P;',         // loop phase
    'uniform float S;',         // seed
    'uniform float Z;',         // pixels for one pattern unit
    'uniform float A;',         // strength, 0 to 1
    'uniform vec2 F;',          // where the pattern is strongest (0 to 1 across the surface)
    'uniform float G;',         // how far the strong area reaches (0 = everywhere)
    'uniform float K;',         // strength left outside that reach
    'uniform vec3 C0,C1,C2,C3,C4;',
    'uniform vec3 D;',          // a drop in the pool: where it fell (drawing pixels from the top left) and its age in seconds; age below 0 = none
    'uniform float Q;',         // drawing pixels for one CSS pixel
    'float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}',
    'vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}',
    'vec2 grad(vec2 i){float t=6.2831853*hash(i);return vec2(cos(t),sin(t));}',
    'float gn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.);',
    ' float a=dot(grad(i),f),b=dot(grad(i+vec2(1.,0.)),f-vec2(1.,0.)),c=dot(grad(i+vec2(0.,1.)),f-vec2(0.,1.)),e=dot(grad(i+vec2(1.,1.)),f-vec2(1.,1.));',
    ' return mix(mix(a,b,u.x),mix(c,e,u.x),u.y)*1.4;}',
    'float fbm(vec2 p){float s=0.,m=.5;for(int i=0;i<4;i++){s+=m*gn(p);p=p*2.03+vec2(17.3,9.1);m*=.5;}return s;}',
    'float fbm3(vec2 p){float s=0.,m=.5;for(int i=0;i<3;i++){s+=m*gn(p);p=p*2.03+vec2(17.3,9.1);m*=.5;}return s;}',
    /* a line of even width whatever the slope of the field under it */
    'float lineAt(float v,float px,float halfWidth){float f=abs(fract(v-.5)-.5);return 1.-smoothstep(max(0.,halfWidth-.6)*px,(halfWidth+.6)*px,f);}',
    /* strength falls away from the focus point, so text areas stay calm */
    'float reach(vec2 st){if(G<=0.)return 1.;float q=distance(st*vec2(R.x/R.y,1.),F*vec2(R.x/R.y,1.));return mix(K,1.,1.-smoothstep(G*.35,G,q));}',
    'vec3 pattern(vec2 p,vec2 st,vec2 c1);',
    /* The drop. Rings travel out from where it fell at 150 CSS pixels a second, long waves in front and shorter
       ones behind as on real water, each ring losing height as it widens and as the pool settles. The pattern is
       looked up a few pixels along the slope of the water (refraction), and the slope facing the light is
       brightened while the far side is shaded, so the page's own colours bend and glint: nothing is drawn on top. */
    'void main(){vec2 fc=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float lit=0.;',
    ' if(D.z>=0.){vec2 dv=(fc-D.xy)/Q;dv.y*=1.35;float r=length(dv)+.001;float t=D.z;float front=150.*t;',
    '  float back=front-r;',                                                   // how far behind the leading ring this pixel is
    '  float env=smoothstep(-26.,14.,back)*exp(-max(back,0.)/(210.+70.*t));',  // nothing ahead of the front, a fading train behind it
    '  env*=exp(-t/5.2)*(1.-smoothstep(5.4,7.,t))/sqrt(1.+r/320.);',            // the pool settles; wide rings are lower
    '  env*=smoothstep(0.,16.,r);',                                            // calm right under the thing that fell
    '  float k=6.2831853/(46.+r*.04+back*.05);',                               // wavelength: about 46 px, longer far out
    '  float slope=cos(k*back)*env;',
    '  vec2 dir=dv/r;fc+=dir*slope*17.*Q;',
    '  lit=slope*dot(dir,vec2(-.55,-.83))+.35*slope*slope;}',
    ' vec2 st=fc/R;vec2 p=fc/Z+vec2(S*7.31,S*3.17);',
    ' vec3 col=pattern(p,st,vec2(cos(P),sin(P)));',
    ' col=col*(1.-.34*max(-lit,0.))+(1.-col)*.95*max(lit,0.);',
    ' float n=hash(gl_FragCoord.xy+S);',                       // still grain: takes the band edge off soft blends
    ' gl_FragColor=vec4(col+(n-.5)*.012,1.);}'
  ].join('\n');

  var PATTERNS = {
    /* Liquid contours: contour lines folding over a warped field, every fourth line stronger, like a moving map. */
    contours: [
      'vec3 pattern(vec2 p,vec2 st,vec2 c1){',
      ' vec2 c2=vec2(cos(2.*P),sin(2.*P));',
      ' vec2 q=p*.40;',
      ' vec2 wv=vec2(fbm3(q+.5*c1),fbm3(q+vec2(5.2,1.3)-.5*c1.yx));',
      ' float h=fbm3(q+1.1*wv+.2*c2);',
      ' float v=h*18.;',
      ' float px=AA(v);',
      ' float k=reach(st)*A;',
      ' float minor=lineAt(v,px,.45);',
      ' float major=lineAt(v*.25,px*.25,.9);',
      ' vec3 col=mix(C0,C1,smoothstep(-.45,.5,h));',
      ' col=mix(col,C3,.11*k*step(.5,fract(v*.125)));',        // broad zones a shade deeper, like stacked paper
      ' col=mix(col,C3,.55*k*minor);',
      ' col=mix(col,C2,.42*k*major);',
      ' return col;}'
    ].join('\n'),

    /* Silk currents: soft ribbons crossing the surface, each with fine fibres inside and a lit edge.
       Ribbons are placed against the surface itself (top to bottom), so every size of surface gets its share. */
    silk: [
      'vec3 ribbon(vec3 col,vec2 p,vec2 s,float fi,vec3 tint,float k,vec2 c1){',
      ' float H=R.y/Z,W=R.x/Z;',
      ' float dir=mod(fi,2.)*2.-1.;',
      ' float base=H*(.10+.20*fi)+.12*sin(fi*2.1+S);',
      ' float tilt=(.16-.08*fi)*dir;',
      ' float y=base+tilt*(s.x-.5*W)+.20*sin(p.x*(1.05+.13*fi)+P*dir+fi*1.7)+.07*sin(p.x*2.3-2.*P*dir+fi*4.)+.16*gn(vec2(p.x*.6+fi*7.,fi*3.+S)+.45*c1);',
      ' float wd=.19+.06*sin(p.x*.7+fi*2.+P);',
      ' float dd=(s.y-y)/wd;',
      ' float env=smoothstep(1.,.2,abs(dd));',
      ' float fib=.5+.5*sin(dd*26.+4.*gn(vec2(p.x*1.6+fi*3.,dd*1.4+fi)));',
      ' col=mix(col,tint,env*k*(.34+.30*fib));',
      ' col=mix(col,C4,.34*k*env*smoothstep(.20,0.,abs(abs(dd)-.72)));',
      ' return col;}',
      'vec3 pattern(vec2 p,vec2 st,vec2 c1){',
      ' float k=reach(st)*A;',
      ' vec2 s=st*R/Z;',
      ' vec3 col=mix(C0,C1,smoothstep(0.,1.,st.y*.8+.25*fbm3(p*.4+.3*c1)));',
      ' col=ribbon(col,p,s,0.,C3,k,c1);',
      ' col=ribbon(col,p,s,1.,C2,k*.42,c1);',
      ' col=ribbon(col,p,s,2.,C3,k,c1);',
      ' col=ribbon(col,p,s,3.,C2,k*.36,c1);',
      ' col=ribbon(col,p,s,4.,C3,k,c1);',
      ' return col;}'
    ].join('\n'),

    /* Water caustics: a net of light seams between drifting cells, as on the floor of a pool. */
    caustics: [
      'float seam(vec2 p){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;',
      ' for(int y=-1;y<=1;y++){for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 o=hash2(i+g);',
      '  float turns=1.+floor(o.x*2.);o=.5+.36*sin(P*turns+6.2831853*o);vec2 r=g+o-f;float dq=dot(r,r);',
      '  if(dq<d1){d2=d1;d1=dq;}else if(dq<d2){d2=dq;}}}',
      ' return sqrt(d2)-sqrt(d1);}',
      'vec3 pattern(vec2 p,vec2 st,vec2 c1){',
      ' float k=reach(st)*A;',
      ' vec2 wv=vec2(gn(p*.55+.5*c1),gn(p*.55+vec2(3.1,7.7)-.5*c1.yx));',
      ' float s1=seam(p*.95+.42*wv);',
      ' float s2=seam(p*1.7-.30*wv+vec2(4.3,1.9));',
      ' float light=pow(1.-smoothstep(0.,.22,s1),2.4)+.38*pow(1.-smoothstep(0.,.18,s2),2.8);',
      ' float deep=smoothstep(.15,.75,s1);',
      ' vec3 col=mix(C0,C1,.55+.45*fbm3(p*.35-.2*c1));',
      ' col=mix(col,C3,.34*k*deep);',
      ' col=mix(col,C4,clamp(light,0.,1.)*.62*k);',
      ' return col;}'
    ].join('\n'),

    /* Magnetic threads: fine filaments bending together through the surface, brighter where a slow glow passes. */
    threads: [
      'vec3 pattern(vec2 p,vec2 st,vec2 c1){',
      ' float k=reach(st)*A;',
      ' float wv=fbm3(p*.55+.45*c1);',
      ' float w2=gn(p*1.25-.4*c1.yx+vec2(2.,5.));',
      ' float v=(p.y+.62*wv+.13*w2+.16*p.x)*11.;',
      ' float px=AA(v);',
      ' float id=floor(v+.5);',
      ' float along=.5+.5*gn(vec2(p.x*.9+id*.37+c1.x*.6,id*1.31));',
      ' float line=lineAt(v,px,.5)*(.22+.78*smoothstep(.25,.8,along));',
      ' float glow=exp(-pow((st.x-(.5+.42*c1.x))*2.1,2.))*exp(-pow((st.y-(.5+.3*c1.y))*1.6,2.));',
      ' vec3 col=mix(C0,C1,smoothstep(-.4,.5,wv));',
      ' col=mix(col,C3,.16*k*glow);',
      ' col=mix(col,C2,k*line*(.55+.45*glow));',
      ' return col;}'
    ].join('\n'),

    /* Opal marbling: the five pastels folding into each other like marbled paper, with narrow pale veins
       where one fold meets the next. */
    marble: [
      'vec3 fold(float t){t=fract(t)*5.;float f=smoothstep(.12,.88,fract(t));',
      ' if(t<1.)return mix(C1,C4,f);if(t<2.)return mix(C4,C2,f);if(t<3.)return mix(C2,C3,f);if(t<4.)return mix(C3,C0,f);return mix(C0,C1,f);}',
      'vec3 pattern(vec2 p,vec2 st,vec2 c1){',
      ' vec2 c2=vec2(cos(2.*P),sin(2.*P));',
      ' vec2 q0=p*.26;',
      ' vec2 q=vec2(fbm3(q0+.42*c1),fbm3(q0+vec2(5.2,1.3)+.42*c1.yx));',
      ' vec2 r=vec2(fbm3(q0+1.7*q+vec2(1.7,9.2)+.22*c2),fbm3(q0+1.7*q+vec2(8.3,2.8)-.22*c2.yx));',
      ' float f=fbm3(q0+1.9*r);',
      ' float t=f*1.25+.48*q.x+.25*r.y;',
      ' float k=reach(st)*A;',
      ' vec3 col=fold(t);',
      ' col=mix(col,vec3(1.),.10+.26*smoothstep(-.1,.6,r.x));',      // pearly light where the folds lift
      ' col=mix(vec3(1.,.992,.965),col,.22+.78*clamp(A,0.,1.));',    // a lower strength washes the colour towards pearl
      ' float v=t*5.;',
      ' float vein=lineAt(v,AA(v),.55);',
      ' col=mix(col,vec3(1.),.62*k*vein);',
      ' return col;}'
    ].join('\n')
  };

  var reduce = w.matchMedia ? w.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var list = [];             // live surfaces
  var userPaused = false;
  var allowed = !reduce.matches;   // with reduced motion: still until the reader presses Play

  function rgb(str) {
    // "#RRGGBB", "#RGB" or "rgb(r, g, b)" to three floats
    str = (str || '').trim();
    var m = /^#([0-9a-f]{3,8})$/i.exec(str);
    if (m) {
      var h = m[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
    }
    m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(str);
    if (m) return [m[1] / 255, m[2] / 255, m[3] / 255];
    return null;
  }

  function tone(el, name, fallback) {
    // read a colour custom property the way the page resolves it for this element
    var probe = d.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;color:var(' + name + ')';
    el.appendChild(probe);
    var c = rgb(w.getComputedStyle(probe).color);
    el.removeChild(probe);
    return c || rgb(fallback) || [1, 1, 1];
  }

  function palette(el, kind) {
    var white = [1, 1, 1];
    if (kind === 'marble') {
      return [tone(el, '--butter', '#F8F1B4'), tone(el, '--mint', '#D8F3DC'), tone(el, '--lilac', '#DDD4F6'), tone(el, '--peach', '#FFD9C5'), tone(el, '--sky', '#CDE6F4')];
    }
    if (kind === 'forest') {   // the dark sign-off panel: forest ground, acid threads
      return [tone(el, '--forest-deep', '#102C21'), tone(el, '--forest', '#1B4332'), tone(el, '--acid', '#E8FF3A'), tone(el, '--mint-d', '#2D6A4F'), white];
    }
    // a pastel surface: light ground, its mid shade for fine lines, its dark shade for the strong ones
    return [tone(el, '--tone-hi', '#FFFFFF'), tone(el, '--tone', '#D8F3DC'), tone(el, '--tone-d', '#2D6A4F'), tone(el, '--edge', '#A6D3B2'), white];
  }

  function build(gl, kind) {
    var deriv = gl.getExtension('OES_standard_derivatives');
    var fs = (deriv ? '#extension GL_OES_standard_derivatives : enable\n#define AA(x) fwidth(x)\n' : '#define AA(x) (2.2/Z)\n') + COMMON + '\n' + PATTERNS[kind];
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { var msg = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(msg || 'shader'); }
      return s;
    }
    var v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, fs);
    var prog = gl.createProgram();
    gl.attachShader(prog, v); gl.attachShader(prog, f);
    gl.bindAttribLocation(prog, 0, 'a');
    gl.linkProgram(prog);
    gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { var m2 = gl.getProgramInfoLog(prog); gl.deleteProgram(prog); throw new Error(m2 || 'link'); }
    var u = {};
    ['R', 'P', 'S', 'Z', 'A', 'F', 'G', 'K', 'D', 'Q', 'C0', 'C1', 'C2', 'C3', 'C4'].forEach(function (n) { u[n] = gl.getUniformLocation(prog, n); });
    return { prog: prog, u: u };
  }

  function context(canvas) {
    var o = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer: false };
    var gl = null;
    try { gl = canvas.getContext('webgl', o) || canvas.getContext('experimental-webgl', o); } catch (e) {}
    if (!gl) return null;
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return gl;
  }

  function draw(gl, p, o, width, height, ratio, phase, drop) {
    gl.viewport(0, 0, width, height);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.R, width, height);
    gl.uniform1f(p.u.P, phase);
    gl.uniform1f(p.u.S, o.seed);
    gl.uniform1f(p.u.Z, o.unit * ratio);
    gl.uniform1f(p.u.A, o.amount);
    gl.uniform2f(p.u.F, o.focus[0], o.focus[1]);
    gl.uniform1f(p.u.G, o.reach);
    gl.uniform1f(p.u.K, o.calm);
    gl.uniform1f(p.u.Q, ratio);
    if (drop) gl.uniform3f(p.u.D, drop.x * ratio, drop.y * ratio, drop.age); else gl.uniform3f(p.u.D, 0, 0, -1);
    for (var i = 0; i < 5; i++) gl.uniform3f(p.u['C' + i], o.colours[i][0], o.colours[i][1], o.colours[i][2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function size(el, scale) {
    var r = el.getBoundingClientRect();
    var cw = Math.max(1, Math.round(el.clientWidth || r.width)), ch = Math.max(1, Math.round(el.clientHeight || r.height));
    var ratio = Math.min(w.devicePixelRatio || 1, MAX_DPR) * (scale || 1);
    var over = (cw * ratio) * (ch * ratio) / MAX_PIXELS;
    if (over > 1) ratio /= Math.sqrt(over);
    return { w: Math.max(2, Math.round(cw * ratio)), h: Math.max(2, Math.round(ch * ratio)), ratio: ratio };
  }

  /* Settings for one surface. Each can be an attribute (data-fx-seed="3") or, so a breakpoint can change it,
     a CSS custom property on the element (--fx-x, --fx-y, --fx-reach, --fx-calm, --fx-amount, --fx-unit). */
  function options(el) {
    var cs = w.getComputedStyle(el);
    function num(attr, prop, fallback) {
      var v = parseFloat(el.getAttribute(attr));
      if (isNaN(v) && prop) v = parseFloat(cs.getPropertyValue(prop));
      return isNaN(v) ? fallback : v;
    }
    var kind = el.getAttribute('data-fx') || 'contours';
    return {
      kind: PATTERNS[kind] ? kind : 'contours',
      colours: palette(el, el.getAttribute('data-fx-palette') || (kind === 'marble' ? 'marble' : 'tone')),
      seed: num('data-fx-seed', '', 1),
      unit: Math.max(40, num('data-fx-unit', '--fx-unit', 150)),
      amount: Math.max(0, Math.min(1.5, num('data-fx-amount', '--fx-amount', 1))),
      focus: [num('data-fx-x', '--fx-x', .5), num('data-fx-y', '--fx-y', .5)],
      reach: Math.max(0, num('data-fx-reach', '--fx-reach', 0)),
      calm: Math.max(0, Math.min(1, num('data-fx-calm', '--fx-calm', .34))),
      speed: Math.max(0, Math.min(2, num('data-fx-speed', '', .65)))
    };
  }

  /* A surface with its own canvas, moving while it is on screen. */
  function Surface(el) {
    var self = this;
    self.el = el;
    self.o = options(el);
    self.canvas = d.createElement('canvas');
    self.canvas.className = 'fx';
    self.canvas.setAttribute('aria-hidden', 'true');
    self.gl = context(self.canvas);
    if (!self.gl) throw new Error('no webgl');
    self.p = build(self.gl, self.o.kind);
    self.t = (self.o.seed * 7.77) % CYCLE;   // each surface starts at its own point in the loop
    self.last = 0; self.seen = false; self.raf = 0; self.scale = 1; self.slow = 0; self.frames = 0; self.dead = false;
    el.insertBefore(self.canvas, el.firstChild);

    self.onLost = function (e) { e.preventDefault(); self.stop(); el.classList.remove('fx-on'); };
    self.onBack = function () { try { self.gl = context(self.canvas); self.p = build(self.gl, self.o.kind); self.frame(true); el.classList.add('fx-on'); self.wake(); } catch (err) {} };
    self.canvas.addEventListener('webglcontextlost', self.onLost, false);
    self.canvas.addEventListener('webglcontextrestored', self.onBack, false);

    if ('IntersectionObserver' in w) {
      self.io = new IntersectionObserver(function (es) { self.seen = es[es.length - 1].isIntersecting; self.wake(); }, { rootMargin: '80px' });
      self.io.observe(el);
    } else { self.seen = true; }
    if ('ResizeObserver' in w) {
      self.ro = new ResizeObserver(function () { self.o = options(el); if (!self.raf) self.frame(true); });
      self.ro.observe(el);
    }
    self.frame(true);
    el.classList.add('fx-on');
    self.wake();
  }
  Surface.prototype.frame = function (force) {
    if (this.dead || !this.gl || this.gl.isContextLost()) return;
    var s = size(this.el, this.scale);
    if (this.canvas.width !== s.w || this.canvas.height !== s.h) { this.canvas.width = s.w; this.canvas.height = s.h; }
    else if (!force && !this.raf) return;
    var drop = null;
    if (this.dropAt) {
      var age = ((w.performance && performance.now ? performance.now() : Date.now()) - this.dropAt) / 1000;
      if (age >= 0 && age < DROP_LIFE) drop = { x: this.dropX, y: this.dropY, age: age }; else this.dropAt = 0;
    }
    draw(this.gl, this.p, this.o, s.w, s.h, s.ratio, (this.t / CYCLE) * TAU, drop);
  };
  /* Something lands in this surface at x, y (CSS pixels from its top left). Only while it is moving. */
  Surface.prototype.drop = function (x, y) {
    if (!this.raf) return false;
    this.dropX = x; this.dropY = y; this.dropAt = w.performance && performance.now ? performance.now() : Date.now();
    return true;
  };
  Surface.prototype.wake = function () {
    var self = this;
    var run = !self.dead && self.seen && !d.hidden && !userPaused && allowed;
    if (run && !self.raf) {
      self.last = 0;
      var tick = function (now) {
        self.raf = w.requestAnimationFrame(tick);
        if (!self.last) { self.last = now; return; }
        var dt = now - self.last;
        if (dt < FRAME_MS - 4) return;
        self.last = now;
        // if frames keep arriving late the drawing size is too much for this device: step it down, twice at most
        self.frames++;
        if (dt > 55) self.slow++;
        if (self.frames === 45) { if (self.slow > 18 && self.scale > .5) { self.scale *= .72; } self.frames = 0; self.slow = 0; }
        self.t = (self.t + Math.min(dt, 100) / 1000 * self.o.speed) % CYCLE;
        self.frame(true);
      };
      self.raf = w.requestAnimationFrame(tick);
    } else if (!run && self.raf) { self.stop(); }
  };
  Surface.prototype.stop = function () { if (this.raf) { w.cancelAnimationFrame(this.raf); this.raf = 0; } };
  Surface.prototype.destroy = function () {
    this.dead = true; this.stop();
    if (this.io) this.io.disconnect();
    if (this.ro) this.ro.disconnect();
    this.canvas.removeEventListener('webglcontextlost', this.onLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.onBack, false);
    try { var x = this.gl && this.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {}
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.el.classList.remove('fx-on');
    this.gl = null;
  };

  /* Small surfaces (story cards) share one hidden WebGL canvas: each gets a still frame copied onto a plain
     canvas, and only the card under the pointer moves. That keeps a page of cards to one WebGL context. */
  var shared = null;
  function Shared() {
    this.canvas = d.createElement('canvas');
    this.gl = context(this.canvas);
    if (!this.gl) throw new Error('no webgl');
    this.progs = {};
    var self = this;
    this.canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; }, false);
    this.canvas.addEventListener('webglcontextrestored', function () { self.gl = context(self.canvas); self.progs = {}; self.lost = false; }, false);
  }
  Shared.prototype.render = function (o, s, phase) {
    if (this.lost || !this.gl || this.gl.isContextLost()) return false;
    if (!this.progs[o.kind]) this.progs[o.kind] = build(this.gl, o.kind);
    if (this.canvas.width !== s.w || this.canvas.height !== s.h) { this.canvas.width = s.w; this.canvas.height = s.h; }
    draw(this.gl, this.progs[o.kind], o, s.w, s.h, s.ratio, phase);
    return true;
  };

  /* Still frames are drawn one per animation frame, so several cards nearing the screen together
     (a fast scroll, a jump down the page) never hold the page up while they are all drawn at once. */
  var waiting = [], pump = 0;
  function soon(s) {
    if (waiting.indexOf(s) < 0) waiting.push(s);
    if (!pump) pump = w.requestAnimationFrame(nextStill);
  }
  function nextStill() {
    var s = waiting.shift();
    pump = 0;
    if (s && !s.dead) { s.paint(); if (s.done && s.io) { s.io.disconnect(); s.io = null; } }
    if (waiting.length) pump = w.requestAnimationFrame(nextStill);
  }

  function Still(el) {
    var self = this;
    self.el = el;
    self.o = options(el);
    self.canvas = d.createElement('canvas');
    self.canvas.className = 'fx';
    self.canvas.setAttribute('aria-hidden', 'true');
    self.ctx = self.canvas.getContext('2d');
    if (!self.ctx) throw new Error('no canvas');
    if (!shared) shared = new Shared();
    self.t = (self.o.seed * 7.77) % CYCLE;
    self.raf = 0; self.last = 0; self.over = false; self.dead = false; self.done = false;
    el.insertBefore(self.canvas, el.firstChild);
    self.paint = function () {
      if (self.dead) return;
      var s = size(el, 1);
      if (!shared.render(self.o, s, (self.t / CYCLE) * TAU)) return;
      if (self.canvas.width !== s.w || self.canvas.height !== s.h) { self.canvas.width = s.w; self.canvas.height = s.h; }
      self.ctx.drawImage(shared.canvas, 0, 0);
      if (!self.done) { self.done = true; el.classList.add('fx-on'); }
    };
    // draw when the card nears the screen, not all at once on load
    if ('IntersectionObserver' in w) {
      self.io = new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) soon(self); }, { rootMargin: '300px' });
      self.io.observe(el);
    } else { self.paint(); }
    if ('ResizeObserver' in w) {
      self.ro = new ResizeObserver(function () { self.o = options(el); if (self.done && !self.raf) self.paint(); });
      self.ro.observe(el);
    }
    // the card under a mouse pointer comes alive; touch screens keep the still
    var host = el.closest('a,button') || el;
    self.host = host;
    self.enter = function () { self.over = true; self.wake(); };
    self.leave = function () { self.over = false; self.wake(); };
    if (w.matchMedia && w.matchMedia('(hover:hover) and (pointer:fine)').matches) {
      host.addEventListener('pointerenter', self.enter);
      host.addEventListener('pointerleave', self.leave);
    }
  }
  Still.prototype.wake = function () {
    var self = this;
    var run = !self.dead && self.over && self.done && !d.hidden && !userPaused && allowed;
    if (run && !self.raf) {
      self.last = 0;
      var tick = function (now) {
        self.raf = w.requestAnimationFrame(tick);
        if (!self.last) { self.last = now; return; }
        var dt = now - self.last;
        if (dt < FRAME_MS - 4) return;
        self.last = now;
        self.t = (self.t + Math.min(dt, 100) / 1000 * self.o.speed * 1.6) % CYCLE;
        self.paint();
      };
      self.raf = w.requestAnimationFrame(tick);
    } else if (!run && self.raf) { w.cancelAnimationFrame(self.raf); self.raf = 0; }
  };
  Still.prototype.stop = function () { if (this.raf) { w.cancelAnimationFrame(this.raf); this.raf = 0; } };
  Still.prototype.destroy = function () {
    this.dead = true; this.stop();
    if (this.io) this.io.disconnect();
    if (this.ro) this.ro.disconnect();
    this.host.removeEventListener('pointerenter', this.enter);
    this.host.removeEventListener('pointerleave', this.leave);
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    this.el.classList.remove('fx-on');
  };

  function wakeAll() { list.forEach(function (s) { s.wake(); }); }

  var api = {
    supported: null,
    /* Find every [data-fx] surface under root and bring it to life. Safe to call again: it starts clean. */
    start: function (root) {
      api.stop();
      var els = (root || d).querySelectorAll('[data-fx]');
      for (var i = 0; i < els.length; i++) {
        try {
          list.push(els[i].getAttribute('data-fx-still') !== null ? new Still(els[i]) : new Surface(els[i]));
          api.supported = true;
        } catch (e) {
          if (api.supported === null) api.supported = false;
          if (w.console && console.warn && e && e.message !== 'no webgl') console.warn('Fluid pattern not shown: ' + e.message);
        }
      }
      return list.length;
    },
    stop: function () {
      list.forEach(function (s) { s.destroy(); });
      list = [];
      waiting = [];
      if (pump) { w.cancelAnimationFrame(pump); pump = 0; }
      if (shared) { try { var x = shared.gl && shared.gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch (e) {} shared = null; }
    },
    /* The reader's Pause motion key. */
    setPaused: function (on) {
      userPaused = !!on;
      if (!on) allowed = true;   // pressing Play is the reader's own choice, also with reduced motion set
      wakeAll();
    },
    /* Drop something into the surface drawn on el, at a point given in viewport coordinates. The rings spread
       through the pattern itself. Returns false where there is nothing to disturb (no WebGL, paused, off screen). */
    drop: function (el, clientX, clientY) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].el === el && list[i].drop) { var r = el.getBoundingClientRect(); return list[i].drop(clientX - r.left, clientY - r.top); }
      }
      return false;
    },
    paused: function () { return userPaused || !allowed; },
    count: function () { return list.length; },
    kinds: Object.keys(PATTERNS)
  };

  d.addEventListener('visibilitychange', wakeAll);
  if (reduce.addEventListener) reduce.addEventListener('change', function () { allowed = !reduce.matches; wakeAll(); });
  w.AISFluid = api;
})(window, document);
