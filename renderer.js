// Adapted from Fog Vision, copyright (c) 2026 Narendra Sisodiya.
// MIT License. Source: https://github.com/nsisodiya/fog-vision/blob/main/index.html
// See README for upstream provenance and LICENSE for terms.
function createRenderer(cv, state) {
  let candidate = '', streak = 0;
var PARAMS = [
  { k:'omega', name:'Haze removal (omega)', min:0, max:1, step:0.01 },
  { k:'cgain', name:'Max contrast gain', min:1, max:10, step:0.1 },
  { k:'flat',  name:'Flatten brightness', min:0, max:1, step:0.01 },
  { k:'expo',  name:'Exposure', min:0.5, max:3, step:0.01 },
  { k:'gam',   name:'Gamma', min:0.4, max:1.6, step:0.01 },
  { k:'nr',    name:'Temporal denoise', min:0, max:0.95, step:0.01 },
  { k:'dn',    name:'Spatial denoise', min:0, max:1, step:0.01 },
  { k:'edge',  name:'Lane / edge highlight', min:0, max:1, step:0.01 },
  { k:'mono',  name:'Monochrome', min:0, max:1, step:0.01 },
  { k:'toon',  name:'Cartoon mode (0 = off, 1 = on)', min:0, max:1, step:1 },
  { k:'levels',name:'Cartoon tone levels', min:2, max:10, step:1 },
  { k:'ink',   name:'Cartoon outline strength', min:0, max:1, step:0.01 },
  { k:'abst',  name:'Cartoon smoothing', min:0, max:1, step:0.01 }
];
var TOON_OFF = { toon:0, levels:5, ink:.9, abst:.55 };
var PRESETS = {
  light: { omega:.60, cgain:2.5, flat:.30, expo:1.10, gam:.95, nr:.30, dn:.30, edge:0,   mono:0 },
  dense: { omega:.88, cgain:5,   flat:.55, expo:1.25, gam:.85, nr:.40, dn:.55, edge:0,   mono:0 },
  lane:  { omega:.88, cgain:6,   flat:.60, expo:1.20, gam:.85, nr:.45, dn:.65, edge:.85, mono:1 },
  night: { omega:.30, cgain:3,   flat:.70, expo:1.80, gam:.70, nr:.50, dn:.70, edge:0,   mono:0 },
  off:   { omega:0,   cgain:1,   flat:0,   expo:1,    gam:1,   nr:0,   dn:0,   edge:0,   mono:0 },
  toon:  { omega:.88, cgain:4,   flat:.60, expo:1.20, gam:.85, nr:.60, dn:.60, edge:.75, mono:0,
           toon:1, levels:5, ink:.9, abst:.55 }
};
['light','dense','lane','night','off'].forEach(function (k) { PRESETS[k] = Object.assign({}, TOON_OFF, PRESETS[k]); });
var gl = cv.getContext('webgl', { alpha:false, antialias:false, depth:false, stencil:false,
  preserveDrawingBuffer:true, powerPreference:'high-performance' }) ||
  cv.getContext('experimental-webgl');
if (!gl) throw new Error('WebGL is unavailable in this browser.');

var VS = 'attribute vec2 p; varying vec2 v; void main(){ v = p*0.5+0.5; gl_Position = vec4(p,0.0,1.0); }';
var HEAD = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v;\n' +
  'float lum(vec3 c){ return dot(c, vec3(0.299,0.587,0.114)); }\n';

var FS_ACC = HEAD +
  'uniform sampler2D uFrame, uPrev; uniform float uK;\n' +
  'void main(){ vec3 f = texture2D(uFrame, v).rgb; vec3 a = texture2D(uPrev, v).rgb;\n' +
  '  gl_FragColor = vec4(mix(a, f, uK), 1.0); }';

// 16 bilinear taps at +-1,+-3 source texels -> averages an 8x8 block
var FS_DOWN1 = HEAD +
  'uniform sampler2D uSrc; uniform vec2 uTs;\n' +
  'void main(){ float d = 0.0, l = 0.0;\n' +
  '  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {\n' +
  '    vec2 o = (vec2(float(i), float(j)) - 1.5) * 2.0;\n' +
  '    vec3 c = texture2D(uSrc, v + o*uTs).rgb;\n' +
  '    d += min(c.r, min(c.g, c.b)); l += lum(c); }\n' +
  '  gl_FragColor = vec4(d/16.0, l/16.0, 0.0, 1.0); }';

var FS_DOWN2 = HEAD +
  'uniform sampler2D uSrc, uMean; uniform vec2 uTs;\n' +
  'void main(){ float s = 0.0;\n' +
  '  for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {\n' +
  '    vec2 uv = v + (vec2(float(i), float(j)) - 1.5) * 2.0 * uTs;\n' +
  '    s += abs(lum(texture2D(uSrc, uv).rgb) - texture2D(uMean, uv).g); }\n' +
  '  gl_FragColor = vec4(clamp(s/16.0*4.0, 0.0, 1.0), 0.0, 0.0, 1.0); }';

var FS_BLUR = HEAD +
  'uniform sampler2D uSrc; uniform vec2 uDir;\n' +
  'void main(){\n' +
  '  vec4 c = texture2D(uSrc, v) * 0.2270270;\n' +
  '  c += texture2D(uSrc, v + uDir*1.3846) * 0.3162162; c += texture2D(uSrc, v - uDir*1.3846) * 0.3162162;\n' +
  '  c += texture2D(uSrc, v + uDir*3.2308) * 0.0702703; c += texture2D(uSrc, v - uDir*3.2308) * 0.0702703;\n' +
  '  gl_FragColor = c; }';

var FS_FINAL = HEAD +
  'uniform sampler2D uAcc, uRaw, uMean, uDev; uniform vec2 uTs; uniform float uA;\n' +
  'uniform float p_omega, p_cgain, p_flat, p_expo, p_gam, p_dn, p_edge, p_mono;\n' +
  'uniform float uCompare, uSplit, uLineW;\n' +
  'float L(vec2 o){ return lum(texture2D(uAcc, v + o*uTs).rgb); }\n' +
  'void main(){\n' +
  '  if (uCompare > 0.5) {\n' +
  '    if (abs(v.x - uSplit) < uLineW) { gl_FragColor = vec4(1.0); return; }\n' +
  '    if (v.x < uSplit) { gl_FragColor = vec4(texture2D(uRaw, v).rgb, 1.0); return; }\n' +
  '  }\n' +
  '  vec3 c = texture2D(uAcc, v).rgb;\n' +
  '  vec3 I = c;\n' +
  '  if (p_dn > 0.001) {\n' +
  '    vec3 n = texture2D(uAcc, v + vec2( 2.0, 0.0)*uTs).rgb + texture2D(uAcc, v + vec2(-2.0, 0.0)*uTs).rgb\n' +
  '           + texture2D(uAcc, v + vec2( 0.0, 2.0)*uTs).rgb + texture2D(uAcc, v + vec2( 0.0,-2.0)*uTs).rgb\n' +
  '           + texture2D(uAcc, v + vec2( 1.0, 1.0)*uTs).rgb + texture2D(uAcc, v + vec2(-1.0, 1.0)*uTs).rgb\n' +
  '           + texture2D(uAcc, v + vec2( 1.0,-1.0)*uTs).rgb + texture2D(uAcc, v + vec2(-1.0,-1.0)*uTs).rgb;\n' +
  '    I = mix(c, n/8.0, p_dn*0.7);\n' +
  '  }\n' +
  '  float Y = lum(I);\n' +
  '  vec3 chroma = clamp(I / max(Y, 0.02), 0.0, 2.0);\n' +
  '  vec4 m = texture2D(uMean, v);\n' +
  '  float dark = m.r, mean = m.g;\n' +
  '  float dev = texture2D(uDev, v).r / 4.0;\n' +
  '  float t = clamp(1.0 - p_omega*dark/uA, 0.12, 1.0);\n' +
  '  float J = (Y - uA)/t + uA;\n' +
  '  float mJ = (mean - uA)/t + uA;\n' +
  '  float dJ = dev/t;\n' +
  '  float lit = smoothstep(0.025, 0.12, mean);\n' +
  '  float g = mix(1.0, clamp(0.075/(dJ + 0.004), 1.0, p_cgain), lit);\n' +
  '  float mOut = mix(mJ, 0.42, p_flat*lit);\n' +
  '  float Yo = mOut + (J - mJ)*g;\n' +
  '  vec3 K = Yo * mix(vec3(1.0), chroma, 0.45*(1.0 - p_mono));\n' +
  '  K = pow(clamp(K*p_expo, 0.0, 1.0), vec3(p_gam));\n' +
  '  if (p_edge > 0.001) {\n' +
  '    float s = 1.5;\n' +
  '    float tl = L(vec2(-s, s)), tc = L(vec2(0.0, s)), tr = L(vec2(s, s));\n' +
  '    float ml = L(vec2(-s, 0.0)),                       mr = L(vec2(s, 0.0));\n' +
  '    float bl = L(vec2(-s,-s)), bc = L(vec2(0.0,-s)), br = L(vec2(s,-s));\n' +
  '    float gx = (tr + 2.0*mr + br) - (tl + 2.0*ml + bl);\n' +
  '    float gy = (tl + 2.0*tc + tr) - (bl + 2.0*bc + br);\n' +
  '    float mag = length(vec2(gx, gy)) * g;\n' +
  '    float e = smoothstep(0.16, 0.45, mag) * lit;\n' +
  '    K = mix(K, vec3(1.0, 0.82, 0.15), e*p_edge);\n' +
  '  }\n' +
  '  gl_FragColor = vec4(K, 1.0);\n' +
  '}';

// ---------- Cartoon (image abstraction) shaders, run at 1/2 resolution ----------
var TOONHEAD = HEAD +
  // structure tensor (E, F, G) -> unit gradient direction (major eigenvector)
  'vec2 gradDir(vec4 t){ float E = t.r, F = t.g*2.0 - 1.0, G = t.b;\n' +
  '  float d = sqrt((E-G)*(E-G) + 4.0*F*F); float l1 = 0.5*(E + G + d);\n' +
  '  vec2 g = vec2(l1 - G, F); float n = length(g);\n' +
  '  if (n < 1e-4) return E >= G ? vec2(1.0, 0.0) : vec2(0.0, 1.0);\n' +
  '  return g / n; }\n';

var FS_COPY = HEAD + 'uniform sampler2D uSrc; void main(){ gl_FragColor = vec4(texture2D(uSrc, v).rgb, 1.0); }';

// Sobel -> structure tensor. The gradient is stored as unit direction * sqrt(clamped magnitude), so
// E,F,G scale linearly with edge strength and survive 8-bit storage.
var FS_ST = HEAD +
  'uniform sampler2D uSrc; uniform vec2 uTs;\n' +
  'float L(vec2 o){ return lum(texture2D(uSrc, v + o*uTs).rgb); }\n' +
  'void main(){\n' +
  '  float tl = L(vec2(-1.0, 1.0)), tc = L(vec2(0.0, 1.0)), tr = L(vec2(1.0, 1.0));\n' +
  '  float ml = L(vec2(-1.0, 0.0)),                         mr = L(vec2(1.0, 0.0));\n' +
  '  float bl = L(vec2(-1.0,-1.0)), bc = L(vec2(0.0,-1.0)), br = L(vec2(1.0,-1.0));\n' +
  '  vec2 g = vec2((tr + 2.0*mr + br) - (tl + 2.0*ml + bl), (tl + 2.0*tc + tr) - (bl + 2.0*bc + br));\n' +
  '  float m = length(g);\n' +
  '  vec2 u = m > 1e-5 ? g/m * sqrt(clamp(m*4.0, 0.0, 1.0)) : vec2(0.0);\n' +
  '  gl_FragColor = vec4(u.x*u.x, u.x*u.y*0.5 + 0.5, u.y*u.y, 1.0); }';

// Orientation-aligned separable bilateral filter: across edges (uAlong=0), then along them (uAlong=1).
var FS_BILAT = TOONHEAD +
  'uniform sampler2D uSrc, uST; uniform vec2 uTs; uniform float uAlong, uSr;\n' +
  'void main(){\n' +
  '  vec2 g = gradDir(texture2D(uST, v));\n' +
  '  vec2 d = uAlong > 0.5 ? vec2(-g.y, g.x) : g;\n' +
  '  float st = uAlong > 0.5 ? 1.5 : 1.0, sig = uAlong > 0.5 ? 4.0 : 2.0;\n' +
  '  float k = 1.0/(2.0*uSr*uSr);\n' +
  '  vec3 c = texture2D(uSrc, v).rgb, s = c; float ws = 1.0;\n' +
  '  for (int i = 1; i <= 5; i++) {\n' +
  '    float x = float(i)*st; float wsp = exp(-x*x/(2.0*sig*sig));\n' +
  '    vec3 a = texture2D(uSrc, v + d*x*uTs).rgb, b = texture2D(uSrc, v - d*x*uTs).rgb;\n' +
  '    vec3 da = a - c, db = b - c;\n' +
  '    float wa = wsp*exp(-dot(da, da)*k), wb = wsp*exp(-dot(db, db)*k);\n' +
  '    s += a*wa + b*wb; ws += wa + wb; }\n' +
  '  gl_FragColor = vec4(s/ws, 1.0); }';

// R: difference of Gaussians across the edge (outlines). G: bright-ridge detector at two widths (lane paint).
var FS_DOG = TOONHEAD +
  'uniform sampler2D uSrc, uST; uniform vec2 uTs;\n' +
  'float Ls(vec2 o){ return lum(texture2D(uSrc, v + o*uTs).rgb); }\n' +
  'void main(){\n' +
  '  vec2 g = gradDir(texture2D(uST, v));\n' +
  '  float s1 = 0.0, w1 = 0.0, s2 = 0.0, w2 = 0.0;\n' +
  '  for (int i = -5; i <= 5; i++) {\n' +
  '    float x = float(i); float l = Ls(g*x);\n' +
  '    float a = exp(-x*x*0.5), b = exp(-x*x/5.12);\n' +
  '    s1 += l*a; w1 += a; s2 += l*b; w2 += b; }\n' +
  '  float D = s1/w1 - s2/w2;\n' +
  '  float L0 = Ls(vec2(0.0));\n' +
  '  float r1 = min(L0 - Ls(g*2.5), L0 - Ls(-g*2.5));\n' +
  '  float r2 = min(L0 - Ls(g*6.0), L0 - Ls(-g*6.0));\n' +
  '  gl_FragColor = vec4(clamp(D*3.0 + 0.5, 0.0, 1.0), clamp(max(r1, r2)*2.0, 0.0, 1.0), 0.0, 1.0); }';

// Line integral along the edge-tangent flow: joins broken edges into long, smooth, straight strokes.
var FS_FLOW = TOONHEAD +
  'uniform sampler2D uSrc, uST; uniform vec2 uTs;\n' +
  'void main(){\n' +
  '  vec4 acc = texture2D(uSrc, v); float ws = 1.0;\n' +
  '  vec2 g0 = gradDir(texture2D(uST, v)); vec2 t0 = vec2(-g0.y, g0.x);\n' +
  '  for (int s = 0; s < 2; s++) {\n' +
  '    vec2 p = v; vec2 t = s == 0 ? t0 : -t0;\n' +
  '    for (int i = 1; i <= 8; i++) {\n' +
  '      vec2 g = gradDir(texture2D(uST, p)); vec2 t2 = vec2(-g.y, g.x);\n' +
  '      t = dot(t2, t) < 0.0 ? -t2 : t2;\n' +
  '      p += t*uTs;\n' +
  '      float x = float(i); float w = exp(-x*x/18.0);\n' +
  '      acc += texture2D(uSrc, p)*w; ws += w; } }\n' +
  '  gl_FragColor = acc/ws; }';

// Cel shading + ink outlines + lane paint (+ compare split), full resolution, to screen.
var FS_TOON = HEAD +
  'uniform sampler2D uBase, uEdge, uRaw;\n' +
  'uniform float p_levels, p_ink, p_edge, p_mono, uCompare, uSplit, uLineW;\n' +
  'void main(){\n' +
  '  if (uCompare > 0.5) {\n' +
  '    if (abs(v.x - uSplit) < uLineW) { gl_FragColor = vec4(1.0); return; }\n' +
  '    if (v.x < uSplit) { gl_FragColor = vec4(texture2D(uRaw, v).rgb, 1.0); return; }\n' +
  '  }\n' +
  '  vec3 c = texture2D(uBase, v).rgb; float L = lum(c);\n' +
  '  vec3 ch = clamp(c/max(L, 0.02), 0.0, 2.0);\n' +
  '  float f = L*p_levels;\n' +
  '  float Lq = (floor(f) + smoothstep(0.3, 0.7, fract(f)))/p_levels;\n' +
  '  vec3 col = Lq*mix(vec3(1.0), ch, 0.85*(1.0 - p_mono));\n' +
  '  vec4 e = texture2D(uEdge, v);\n' +
  '  float D = (e.r - 0.5)/3.0, R = e.g*0.5;\n' +
  '  float ink = 1.0 - smoothstep(-0.025, -0.006, D);\n' +
  '  col = mix(col, vec3(0.02, 0.02, 0.03), ink*p_ink);\n' +
  '  float lane = smoothstep(0.03, 0.08, R);\n' +
  '  col = mix(col, vec3(1.0, 0.85, 0.2), lane*p_edge);\n' +
  '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0); }';

function compile(type, src) {
  var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(s));
  return s;
}
function program(fs) {
  var pr = gl.createProgram();
  gl.attachShader(pr, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(pr, 0, 'p');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('Link: ' + gl.getProgramInfoLog(pr));
  var u = {}, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
  for (var i = 0; i < n; i++) { var a = gl.getActiveUniform(pr, i); u[a.name] = gl.getUniformLocation(pr, a.name); }
  return { pr:pr, u:u };
}

var P = {};
if (gl) {
  try {
    P.acc = program(FS_ACC); P.down1 = program(FS_DOWN1); P.down2 = program(FS_DOWN2);
    P.blur = program(FS_BLUR); P.fin = program(FS_FINAL);
    P.copy = program(FS_COPY); P.st = program(FS_ST); P.bilat = program(FS_BILAT);
    P.dog = program(FS_DOG); P.flow = program(FS_FLOW); P.toon = program(FS_TOON);
  } catch (e) { throw new Error('WebGL setup failed: ' + e.message); }
}
if (gl) {
  var quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
}

function newTex(w, h) {
  var t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  return t;
}
function newTarget(w, h) {
  var t = newTex(w, h), f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t:t, f:f, w:w, h:h };
}
function freeTarget(r) { if (r) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); } }

var frameTex = gl ? newTex(0, 0) : null;
var B = null;         // buffers
var W = 0, H = 0, SW = 0, SH = 0, HW = 0, HH = 0;
var BUFS = ['accA','accB','mean','meanT','dev','devT','enh','hA','hB','st','stT','e1','e2'];
var resetAcc = true;
var airA = -1, frameNo = 0, pix = null;

function alloc(w, h) {
  if (B) BUFS.forEach(function (k) { freeTarget(B[k]); });
  W = w; H = h; SW = Math.max(1, Math.ceil(w/8)); SH = Math.max(1, Math.ceil(h/8));
  HW = Math.max(1, Math.ceil(w/2)); HH = Math.max(1, Math.ceil(h/2));
  B = { accA:newTarget(W,H), accB:newTarget(W,H), mean:newTarget(SW,SH), meanT:newTarget(SW,SH),
        dev:newTarget(SW,SH), devT:newTarget(SW,SH), enh:newTarget(W,H),
        hA:newTarget(HW,HH), hB:newTarget(HW,HH), st:newTarget(HW,HH), stT:newTarget(HW,HH),
        e1:newTarget(HW,HH), e2:newTarget(HW,HH) };
  cv.width = W; cv.height = H;
  pix = new Uint8Array(SW*SH*4);
  resetAcc = true;
}

function bindTex(unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); }
function target(r) {
  if (r) { gl.bindFramebuffer(gl.FRAMEBUFFER, r.f); gl.viewport(0, 0, r.w, r.h); }
  else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); }
}
function draw() { gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }

function blur2(a, tmp, passes) {        // H+V applied `passes` times (default 2): a -> tmp -> a ...
  gl.useProgram(P.blur.pr);
  for (var pass = 0; pass < (passes || 2); pass++) {
    target(tmp); bindTex(0, a.t, P.blur.u.uSrc); gl.uniform2f(P.blur.u.uDir, 1/a.w, 0); draw();
    target(a);   bindTex(0, tmp.t, P.blur.u.uSrc); gl.uniform2f(P.blur.u.uDir, 0, 1/a.h); draw();
  }
}

function lineW() {
  var r = cv.getBoundingClientRect();
  var dispScale = Math.min((r.width || W) / W, (r.height || H) / H) || 1;
  return Math.max(1, 1.5 / dispScale) / W;
}

function renderToon(p) {
  var u;
  // half-res copy of the dehazed image
  gl.useProgram(P.copy.pr); target(B.hA); bindTex(0, B.enh.t, P.copy.u.uSrc); draw();
  // structure tensor, smoothed
  u = P.st.u; gl.useProgram(P.st.pr); target(B.st);
  bindTex(0, B.hA.t, u.uSrc); gl.uniform2f(u.uTs, 1/HW, 1/HH); draw();
  blur2(B.st, B.stT, 1);
  // edge-preserving, flow-aligned smoothing (3 iterations)
  u = P.bilat.u; gl.useProgram(P.bilat.pr);
  gl.uniform2f(u.uTs, 1/HW, 1/HH); gl.uniform1f(u.uSr, 0.03 + 0.22*p.abst);
  for (var i = 0; i < 3; i++) {
    target(B.hB); bindTex(0, B.hA.t, u.uSrc); bindTex(1, B.st.t, u.uST); gl.uniform1f(u.uAlong, 0); draw();
    target(B.hA); bindTex(0, B.hB.t, u.uSrc); bindTex(1, B.st.t, u.uST); gl.uniform1f(u.uAlong, 1); draw();
  }
  // outlines + lane ridges, then integrate them along the edge flow
  u = P.dog.u; gl.useProgram(P.dog.pr); target(B.e1);
  bindTex(0, B.hA.t, u.uSrc); bindTex(1, B.st.t, u.uST); gl.uniform2f(u.uTs, 1/HW, 1/HH); draw();
  u = P.flow.u; gl.useProgram(P.flow.pr); target(B.e2);
  bindTex(0, B.e1.t, u.uSrc); bindTex(1, B.st.t, u.uST); gl.uniform2f(u.uTs, 1/HW, 1/HH); draw();
  // composite
  u = P.toon.u; gl.useProgram(P.toon.pr); target(null);
  bindTex(0, B.hA.t, u.uBase); bindTex(1, B.e2.t, u.uEdge); bindTex(2, frameTex, u.uRaw);
  gl.uniform1f(u.p_levels, Math.max(2, Math.round(p.levels)));
  gl.uniform1f(u.p_ink, p.ink); gl.uniform1f(u.p_edge, p.edge); gl.uniform1f(u.p_mono, p.mono);
  gl.uniform1f(u.uCompare, state.compare ? 1 : 0); gl.uniform1f(u.uSplit, state.split);
  gl.uniform1f(u.uLineW, lineW());
  draw();
}

function estimateAirlight() {
  target(B.mean);
  gl.readPixels(0, 0, SW, SH, gl.RGBA, gl.UNSIGNED_BYTE, pix);
  var hist = new Uint32Array(256), n = SW*SH;
  for (var i = 0; i < n; i++) hist[pix[i*4+1]]++;
  var want = n * 0.995, acc = 0, v = 255;
  for (var k = 0; k < 256; k++) { acc += hist[k]; if (acc >= want) { v = k; break; } }
  var est = Math.max(0.25, v/255);
  airA = airA < 0 ? est : 0.8*airA + 0.2*est;
  if (!state.auto) return;
  // Sample the middle/lower scene to reduce the influence of bright sky.
  var light = 0, neutral = 0, count = 0;
  for (var y = 0; y < Math.ceil(SH * .62); y += 2) {
    for (var x = Math.floor(SW * .15); x < Math.ceil(SW * .85); x += 2) {
      var i = (y * SW + x) * 4;
      light += pix[i + 1] / 255;
      neutral += pix[i] / 255;
      count++;
    }
  }
  var brightness = light / count, lowChannel = neutral / count;
  var next = brightness < .22 ? 'night'
    : lowChannel > .51 && brightness - lowChannel < .15 ? 'dense'
    : lowChannel > .33 && brightness - lowChannel < .16 ? 'light' : 'off';
  if (candidate !== next) { candidate = next; streak = 0; }
  if (++streak >= 3 || !state.effective) state.effective = candidate;
}

// ---------- Source handling ----------
var source = null;   // HTMLVideoElement or HTMLImageElement
var uploadCanvas = document.createElement('canvas');
var uploadContext = uploadCanvas.getContext('2d');
function srcSize() {
  if (!source) return null;
  var w = source.videoWidth || source.naturalWidth || source.width, h = source.videoHeight || source.naturalHeight || source.height;
  if (!w || !h) return null;
  var s = Math.min(1, 1280/Math.max(w, h));
  return [Math.max(8, Math.round(w*s)), Math.max(8, Math.round(h*s))];
}

function render() {
  var sz = srcSize();
  if (!sz) return false;
  if (source instanceof HTMLVideoElement && source.readyState < 2) return false;
  if (!B || sz[0] !== W || sz[1] !== H) alloc(sz[0], sz[1]);

  // upload frame
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, frameTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  var sourceWidth = source.videoWidth || source.naturalWidth || source.width;
  var sourceHeight = source.videoHeight || source.naturalHeight || source.height;
  var upload = source;
  if (sourceWidth !== W || sourceHeight !== H) {
    if (uploadCanvas.width !== W || uploadCanvas.height !== H) {
      uploadCanvas.width = W;
      uploadCanvas.height = H;
    }
    uploadContext.drawImage(source, 0, 0, W, H);
    upload = uploadCanvas;
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  var p = state.p;
  // 1. temporal denoise (ping-pong)
  gl.useProgram(P.acc.pr);
  target(B.accB);
  bindTex(0, frameTex, P.acc.u.uFrame);
  bindTex(1, B.accA.t, P.acc.u.uPrev);
  gl.uniform1f(P.acc.u.uK, resetAcc ? 1 : 1 - p.nr);
  draw();
  var t = B.accA; B.accA = B.accB; B.accB = t;
  resetAcc = false;
  var acc = B.accA;

  // 2. local dark channel + mean luminance at 1/8, blurred
  gl.useProgram(P.down1.pr);
  target(B.mean);
  bindTex(0, acc.t, P.down1.u.uSrc);
  gl.uniform2f(P.down1.u.uTs, 1/W, 1/H);
  draw();
  blur2(B.mean, B.meanT);

  // 3. local mean absolute deviation at 1/8, blurred
  gl.useProgram(P.down2.pr);
  target(B.dev);
  bindTex(0, acc.t, P.down2.u.uSrc);
  bindTex(1, B.mean.t, P.down2.u.uMean);
  gl.uniform2f(P.down2.u.uTs, 1/W, 1/H);
  draw();
  blur2(B.dev, B.devT);

  // 4. airlight
  if (airA < 0 || frameNo % 6 === 0) estimateAirlight();
  frameNo++;
  var preset = state.auto ? state.effective : state.mode;
  p = state.auto ? PRESETS[preset] : p;
  if (preset === 'off') {
    gl.useProgram(P.copy.pr);
    target(null);
    bindTex(0, frameTex, P.copy.u.uSrc);
    draw();
    return true;
  }

  // 5. final
  var f = P.fin, toon = p.toon > 0.5;
  gl.useProgram(f.pr);
  target(toon ? B.enh : null);
  bindTex(0, acc.t, f.u.uAcc);
  bindTex(1, frameTex, f.u.uRaw);
  bindTex(2, B.mean.t, f.u.uMean);
  bindTex(3, B.dev.t, f.u.uDev);
  gl.uniform2f(f.u.uTs, 1/W, 1/H);
  gl.uniform1f(f.u.uA, airA);
  PARAMS.forEach(function (d) { if (f.u['p_' + d.k]) gl.uniform1f(f.u['p_' + d.k], p[d.k]); });
  if (toon) gl.uniform1f(f.u.p_edge, 0);   // lanes are painted by the cartoon stage instead
  gl.uniform1f(f.u.uCompare, state.compare && !toon ? 1 : 0);
  gl.uniform1f(f.u.uSplit, state.split);
  gl.uniform1f(f.u.uLineW, lineW());
  draw();
  if (toon) renderToon(p);
  return true;
}


  return {
    params: PARAMS,
    presets: PRESETS,
    render,
    setSource(element) {
      source = element;
      resetAcc = true;
      airA = -1;
      frameNo = 0;
      candidate = '';
      streak = 0;
      state.effective = '';
    },
    resetHistory() {
      resetAcc = true;
      airA = -1;
    }
  };
}
