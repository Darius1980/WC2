// Dibujo 3D: terreno, agua, niebla de guerra, unidades instanciadas y partículas.
import * as T from '../vendor/three.module.min.js';
import { N, UNITS, BUILDINGS, FACTIONS, TPS } from './data.js';
import { idx, noise2, rng, WATER, ROCK, SAND } from './map.js';
import { unitModels, buildingModels, props, merge } from './models.js';

const SCALE = 0.78;           // tamaño de los personajes respecto a los edificios

const M = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), A = new T.Vector3(), S = new T.Vector3(), COL = new T.Color();
const trs = (m, x, y, z, ry = 0, s = 1, sy = s, rx = 0, rz = 0) => m.compose(A.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(s, sy, s));
const CHUNK = 16;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.outputColorSpace = T.SRGBColorSpace;
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    this.cam = new T.PerspectiveCamera(34, 1, 1, 160);
    this.look = { x: N / 2, z: N / 2, d: 24 };
    this.pitch = 0.94;
    this.fogTex = new T.DataTexture(new Uint8Array(N * N), N, N, T.RedFormat);
    this.fogTex.magFilter = this.fogTex.minFilter = T.LinearFilter;
    this.fogNow = new Float32Array(N * N);
    this.u = { uFog: { value: this.fogTex }, uFogOn: { value: 1 }, uTime: { value: 0 } };
    this.mat = this.veil(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }), true);
    this.quality = 1;
    this.geo = { u: {}, b: {}, p: {} };
    for (const f of Object.keys(FACTIONS)) {
      this.geo.u[f] = {}; this.geo.b[f] = {};
      for (const t of Object.keys(UNITS)) this.geo.u[f][t] = unitModels[f][t]();
      for (const t of Object.keys(BUILDINGS)) this.geo.b[f][t] = merge(buildingModels[f][t]());
    }
    for (const k of Object.keys(props)) this.geo.p[k] = props[k]();
  }

  // Añade a un material la niebla de guerra y el brillo por vértice.
  veil(mat, glow) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vMap;${glow ? 'attribute float glow; varying float vGlow;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvMap=(modelMatrix*wq).xz/${N}.;${glow ? 'vGlow=glow;' : ''}`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vMap;uniform sampler2D uFog;uniform float uFogOn;uniform float uTime;${glow ? 'varying float vGlow;' : ''}`)
        .replace('#include <emissivemap_fragment>', glow ? '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vGlow*(.95+.2*sin(uTime*3.+vMap.x*90.));' : '')
        .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${VEIL}`);
    };
    mat.customProgramCacheKey = () => (glow ? 'g' : 'n') + (mat.transparent ? 't' : '');
    return mat;
  }

  // ---------- escena de una partida ----------
  load(sim, { fog = true } = {}) {
    this.sim = sim;
    this.u.uFogOn.value = fog ? 1 : 0;
    if (this.scene) this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    const sc = this.scene = new T.Scene();
    sc.background = new T.Color('#0c1a20');
    sc.add(new T.HemisphereLight('#dff1ff', '#8c7a55', 1.35));
    const sun = this.sun = new T.DirectionalLight('#fff0d2', 3.0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
    sc.add(sun, sun.target);
    this.buildGround(sim);
    this.buildNature(sim);
    this.units = {}; this.blds = {};
    for (const f of Object.keys(FACTIONS)) {
      this.units[f] = {}; this.blds[f] = {};
      for (const t of Object.keys(UNITS)) this.units[f][t] = this.geo.u[f][t].map(p => ({ ...p, mesh: this.inst(p.geo, 70) }));
      for (const t of Object.keys(BUILDINGS)) this.blds[f][t] = this.inst(this.geo.b[f][t], 40);
    }
    this.scaf = this.inst(this.geo.p.scaffold, 30);
    this.logs = this.inst(this.geo.p.log, 70); this.gems = this.inst(this.geo.p.gem, 70);
    this.beads = this.inst(this.geo.p.bead, 120); this.flags = this.inst(this.geo.p.flag, 240);
    // aros de selección y barras de vida
    const flat = (color, op = 1) => new T.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false });
    const ring = new T.RingGeometry(0.86, 1, 28).rotateX(-Math.PI / 2);
    this.rings = this.inst(ring, 140, flat('#ffffff', 0.95), false); this.rings.renderOrder = 2;
    const bar = flat('#ffffff'); bar.depthTest = false;
    this.barBg = this.inst(new T.PlaneGeometry(1, 1), 200, bar, false); this.barFg = this.inst(new T.PlaneGeometry(1, 1).translate(0.5, 0, 0), 200, bar, false);
    this.barBg.renderOrder = 8; this.barFg.renderOrder = 9;
    this.parts = this.inst(new T.IcosahedronGeometry(1, 0), 500, this.veil(new T.MeshBasicMaterial({ toneMapped: false })), false);
    this.sparks = []; this.pings = [];
    this.pops = new Map();                                 // cuándo se terminó cada obra, para el saltito; no se guarda con la partida: el reloj empieza de cero al volver
    this.ghost = null; this.sel = new Set();
    this.fogNow.fill(0); this.first = true;
  }
  inst(geo, n, mat = this.mat, shadow = true) {
    const m = new T.InstancedMesh(geo, mat, n);
    m.setColorAt(0, COL.set('#fff'));
    m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = shadow;
    this.scene.add(m);
    return m;
  }

  height(x, y) {
    const s = (X, Y) => this.hmap[Math.max(0, Math.min(N * 2, Y)) * (N * 2 + 1) + Math.max(0, Math.min(N * 2, X))];
    const fx = x * 2, fy = y * 2, X = Math.floor(fx), Y = Math.floor(fy), u = fx - X, v = fy - Y;
    return (s(X, Y) * (1 - u) + s(X + 1, Y) * u) * (1 - v) + (s(X, Y + 1) * (1 - u) + s(X + 1, Y + 1) * u) * v;
  }

  buildGround(sim) {
    const { terr, wood, seed } = sim.s, nz = noise2(seed & 0xffff);
    const mask = f => {                                    // máscara suavizada por casillas
      const a = Float32Array.from({ length: N * N }, (_, i) => (f(i) ? 1 : 0)), b = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let t = 0, w = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = Math.min(N - 1, Math.max(0, x + i)), Y = Math.min(N - 1, Math.max(0, y + j)), k = i || j ? 1 : 2.5; t += a[idx(X, Y)] * k; w += k; }
        b[idx(x, y)] = t / w;
      }
      return b;
    };
    const at = (m, x, y) => {
      x = Math.max(0, Math.min(N - 1.001, x - 0.5)); y = Math.max(0, Math.min(N - 1.001, y - 0.5));
      const X = x | 0, Y = y | 0, u = x - X, v = y - Y, i = idx(X, Y);
      return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + N] * (1 - u) + m[i + N + 1] * u) * v;
    };
    const wet = mask(i => terr[i] === WATER), sand = mask(i => terr[i] === SAND), wd = mask(i => wood[i] > 0), rk = mask(i => terr[i] === ROCK);
    const G = N * 2 + 1;
    this.hmap = new Float32Array(G * G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const w = at(wet, x / 2, y / 2);
      this.hmap[y * G + x] = nz(x * 0.11, y * 0.11) * 0.34 - 0.1 - T.MathUtils.smoothstep(w, 0.22, 0.85) * 1.1 + at(wd, x / 2, y / 2) * 0.12 + at(rk, x / 2, y / 2) * 0.2;
    }
    // textura pintada
    const K = 16, W = N * K, cv = document.createElement('canvas');
    cv.width = cv.height = W;
    const cx = cv.getContext('2d'), im = cx.createImageData(W, W), D = im.data;
    const NS = 256, tile = new Float32Array(NS * NS), R = rng(seed);
    for (let i = 0; i < tile.length; i++) tile[i] = R();
    const big = new Float32Array(NS * NS);
    for (let y = 0; y < NS; y++) for (let x = 0; x < NS; x++) big[y * NS + x] = nz(x * 0.05, y * 0.05) * 0.6 + nz(x * 0.19 + 7, y * 0.19) * 0.4;
    const soft = (x, y) => {                               // muestreo suave y repetible de la mancha grande
      const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = X & 255, b = (X + 1) & 255, c = (Y & 255) * NS, d = ((Y + 1) & 255) * NS;
      return (big[c + a] * (1 - u) + big[c + b] * u) * (1 - v) + (big[d + a] * (1 - u) + big[d + b] * u) * v;
    };
    const c1 = [118, 148, 72], c2 = [160, 172, 88], c3 = [88, 124, 70], sd = [222, 196, 142], dk = [72, 92, 52], bd = [92, 118, 104], st = [146, 140, 122];
    const mix = (a, b, t) => { a[0] += (b[0] - a[0]) * t; a[1] += (b[1] - a[1]) * t; a[2] += (b[2] - a[2]) * t; };
    const sm = (e0, e1, v) => { v = Math.max(0, Math.min(1, (v - e0) / (e1 - e0))); return v * v * (3 - 2 * v); };
    const c = [0, 0, 0];
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const b = soft(x * 0.22, y * 0.22), f = tile[(y % NS) * NS + (x % NS)], f2 = tile[((y >> 1) % NS) * NS + ((x >> 1) % NS)];
      const b2 = soft(x * 0.4 + 90, y * 0.4 + 31), X = x / K + (b2 - 0.5) * 1.6, Y = y / K + (b - 0.5) * 1.6;
      c[0] = c1[0]; c[1] = c1[1]; c[2] = c1[2];
      mix(c, c2, sm(0.5, 0.72, b)); mix(c, c3, sm(0.52, 0.34, b) * 0.9);
      mix(c, dk, at(wd, X, Y) * 0.75); mix(c, st, sm(0.15, 0.5, at(rk, X, Y)));
      const w = at(wet, X, Y);
      mix(c, sd, Math.max(sm(0.06, 0.2, w), sm(0.25, 0.55, at(sand, X, Y)))); mix(c, bd, sm(0.4, 0.8, w));
      const g = 0.95 + f * 0.05 + f2 * 0.03 + (b2 - 0.5) * 0.22, o = (y * W + x) * 4;
      D[o] = c[0] * g; D[o + 1] = c[1] * g; D[o + 2] = c[2] * g; D[o + 3] = 255;
    }
    cx.putImageData(im, 0, 0);
    // tierra pisada alrededor de bases y vetas
    for (const e of sim.s.ents) if (e.size) {
      const r = e.size * (e.k === 'v' ? 1.0 : 0.95) * K, g = cx.createRadialGradient(e.x * K, e.y * K, r * 0.4, e.x * K, e.y * K, r);
      g.addColorStop(0, 'rgba(176,140,92,.85)'); g.addColorStop(1, 'rgba(176,140,92,0)');
      cx.fillStyle = g; cx.fillRect(e.x * K - r, e.y * K - r, r * 2, r * 2);
    }
    this.mapImage = cv;
    const tx = new T.CanvasTexture(cv);
    tx.colorSpace = T.SRGBColorSpace; tx.flipY = false; tx.anisotropy = 4;
    const geo = new T.BufferGeometry(), pos = new Float32Array(G * G * 3), uv = new Float32Array(G * G * 2), ix = new Uint32Array((G - 1) * (G - 1) * 6);
    for (let y = 0, k = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const i = y * G + x;
      pos.set([x / 2, this.hmap[i], y / 2], i * 3); uv.set([x / 2 / N, y / 2 / N], i * 2);
      if (x < G - 1 && y < G - 1) { ix.set([i, i + G, i + 1, i + 1, i + G, i + G + 1], k); k += 6; }
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(new T.BufferAttribute(ix, 1)); geo.computeVertexNormals();
    const ground = new T.Mesh(geo, this.veil(new T.MeshStandardMaterial({ map: tx, roughness: 0.95 })));
    ground.receiveShadow = true; ground.frustumCulled = false;
    this.scene.add(ground);
    // agua
    const wt = new T.DataTexture(Uint8Array.from(wet, v => v * 255), N, N, T.RedFormat);
    wt.magFilter = wt.minFilter = T.LinearFilter; wt.needsUpdate = true;
    const water = new T.Mesh(new T.PlaneGeometry(N, N).rotateX(-Math.PI / 2).translate(N / 2, -0.3, N / 2), new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { ...this.u, uWet: { value: wt } },
      vertexShader: `varying vec2 vMap;void main(){vMap=position.xz/${N}.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 vMap;uniform sampler2D uFog,uWet;uniform float uFogOn,uTime;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){vec2 p=vMap*${N}.;float w=texture2D(uWet,vMap).r;float t=uTime*.5;
        float a=n(p*1.3+vec2(t,t*.6)),b=n(p*2.1-vec2(t*.7,t));float d=smoothstep(.35,.95,w);
        vec3 c=mix(vec3(.25,.72,.70),vec3(.05,.33,.45),d);
        c+=smoothstep(.93,1.,1.-abs(a-b)*1.2)*.16;
        float foam=smoothstep(.62,.45,w+ (a-.5)*.16+sin(uTime*1.3+p.x*.6+p.y*.4)*.03);
        c=mix(c,vec3(.95,.99,.96),foam*.75);
        gl_FragColor=vec4(c,mix(.72,.93,d));
        ${VEIL}}`,
    }));
    water.renderOrder = 1;
    this.scene.add(water);
  }

  buildNature(sim) {
    const { terr, wood, seed } = sim.s, R = rng(seed + 5), cells = new Map();
    this.treeAt = new Map();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (wood[idx(x, y)]) {
      const kind = R() < 0.6 ? 'treeA' : 'treeB', k = `${kind}|${(x / CHUNK) | 0}|${(y / CHUNK) | 0}`;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push([x, y, R(), R(), R(), R()]);
    }
    for (const [k, list] of cells) {
      const m = this.inst(this.geo.p[k.split('|')[0]], list.length);
      m.count = list.length;
      list.forEach(([x, y, a, b, c, d], i) => {
        const X = x + 0.3 + a * 0.4, Y = y + 0.3 + b * 0.4;
        trs(M, X, this.height(X, Y) - 0.05, Y, c * 6.3, 0.9 + d * 0.4, 0.85 + c * 0.45);
        m.setMatrixAt(i, M);
        // algunas copas tiran a dorado o a coral
        COL.set(d > 0.93 ? '#ffb27a' : d > 0.84 ? '#f6e08a' : '#ffffff').multiplyScalar(0.85 + a * 0.3); m.setColorAt(i, COL);
        this.treeAt.set(idx(x, y), [m, i]);
      });
      m.frustumCulled = true; m.computeBoundingSphere();
    }
    const scatter = (geo, pts, cols) => { const m = this.inst(geo, Math.max(1, pts.length)); m.count = pts.length; pts.forEach((p, i) => { trs(M, p[0], this.height(p[0], p[1]), p[1], R() * 6.3, p[2]); m.setMatrixAt(i, M); m.setColorAt(i, COL.set(cols ? cols[(R() * cols.length) | 0] : '#fff')); }); return m; };
    const rocks = [], tufts = [], flowers = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y);
      if (terr[i] === ROCK) rocks.push([x + 0.5, y + 0.5, 0.95 + R() * 0.45]);
      else if (terr[i] === 0 && !wood[i] && !sim.occ[i]) { if (R() < 0.3) tufts.push([x + R(), y + R(), 0.8 + R() * 0.7]); if (R() < 0.07) flowers.push([x + R(), y + R(), 0.9 + R() * 0.5]); }
    }
    scatter(this.geo.p.rock, rocks); scatter(this.geo.p.tuft, tufts).castShadow = false; scatter(this.geo.p.flower, flowers, ['#ffffff', '#ff9d8a', '#ffe07a']).castShadow = false;
    this.veins = this.inst(this.geo.p.vein, 14);
  }
  fellTree(tile) {
    const t = this.treeAt.get(tile);
    if (!t) return;
    t[0].setMatrixAt(t[1], M.makeScale(0, 0, 0)); t[0].instanceMatrix.needsUpdate = true;
    this.treeAt.delete(tile);
    this.burst((tile % N) + 0.5, ((tile / N) | 0) + 0.5, 0.8, 10, ['#5b9a4e', '#3f7d4a', '#c08a52'], 1.6, 0.1);
  }

  // ---------- partículas y avisos ----------
  burst(x, y, h, n, cols, v = 1.5, size = 0.07, up = 2, g = 5, life = 0.7) {
    if (this.sparks.length > 440) return;
    n = Math.ceil(n * (this.quality < 0.8 ? 0.6 : 1));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.3, s = v * (0.3 + Math.random() * 0.7);
      this.sparks.push({ x, y, h, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vh: up * (0.4 + Math.random() * 0.8), g, s: size * (0.6 + Math.random() * 0.8), t: 0, l: life * (0.6 + Math.random() * 0.7), c: cols[(Math.random() * cols.length) | 0] });
    }
  }
  ping(x, y, color) { this.pings.push({ x, y, color, t: 0 }); }
  setGhost(g) {
    if (this.ghost) { this.scene.remove(this.ghost.mesh, this.ghost.pad); this.ghost = null; }
    if (!g) return;
    const mat = new T.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72 });
    const mesh = new T.Mesh(this.geo.b[g.f][g.type], mat), s = BUILDINGS[g.type].size;
    const pad = new T.Mesh(new T.PlaneGeometry(s, s).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthTest: false, toneMapped: false }));
    pad.renderOrder = 3;
    this.scene.add(mesh, pad);
    this.ghost = { mesh, pad, s };
  }
  moveGhost(tx, ty, ok) {
    const g = this.ghost, x = tx + g.s / 2, z = ty + g.s / 2;
    g.mesh.position.set(x, this.height(x, z), z); g.pad.position.set(x, this.height(x, z) + 0.08, z);
    g.mesh.material.color.set(ok ? '#ffffff' : '#ff7a6a'); g.pad.material.color.set(ok ? '#7dffb0' : '#ff3b30');
  }

  // ---------- cámara ----------
  resize(w, h) {
    this.w = w; this.h = h;
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * this.quality);
    this.gl.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = w < h ? 44 : 32;
    this.cam.updateProjectionMatrix();
  }
  setQuality(q) { this.quality = q; if (this.sun) { const s = q < 0.7 ? 1024 : 2048; if (this.sun.shadow.mapSize.x !== s) { this.sun.shadow.mapSize.set(s, s); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } } } this.resize(this.w, this.h); }
  aim() {
    const L = this.look;
    L.d = Math.max(11, Math.min(this.maxD || 38, L.d)); L.x = Math.max(3, Math.min(N - 3, L.x)); L.z = Math.max(3, Math.min(N - 1, L.z));
    const sh = this.shake || 0, jx = sh ? (Math.random() - 0.5) * sh : 0;
    this.cam.position.set(L.x + jx, Math.sin(this.pitch) * L.d, L.z + Math.cos(this.pitch) * L.d);
    this.cam.lookAt(L.x + jx, 0, L.z);
    this.cam.updateMatrixWorld();
  }
  toGround(sx, sy) {
    const v = new T.Vector3((sx / this.w) * 2 - 1, 1 - (sy / this.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position);
    const k = -this.cam.position.y / Math.min(-0.01, v.y);
    return [this.cam.position.x + v.x * k, this.cam.position.z + v.z * k];
  }
  toScreen(x, y, h = 0) { const v = new T.Vector3(x, h, y).project(this.cam); return [(v.x + 1) * this.w / 2, (1 - v.y) * this.h / 2]; }

  // ---------- fotograma ----------
  frame(alpha, dt, time) {
    const sim = this.sim, s = sim.s, tick = s.tick - 1 + alpha;
    this.u.uTime.value = time;
    this.shake = Math.max(0, (this.shake || 0) - dt * 0.6);
    this.aim();
    const L = this.look, ext = Math.min(30, L.d * 0.72 + 3), cam = this.sun.shadow.camera;
    this.sun.position.set(L.x - 14, 26, L.z + 6); this.sun.target.position.set(L.x, 0, L.z - 1);
    if (cam.right !== ext) { cam.left = cam.bottom = -ext; cam.right = cam.top = ext; cam.near = 1; cam.far = 70; cam.updateProjectionMatrix(); }

    if (this.u.uFogOn.value) {
      const D = this.fogTex.image.data, k = this.first ? 1 : Math.min(1, dt * 5);
      for (let i = 0; i < D.length; i++) { const t = s.vis[i] === 2 ? 255 : s.vis[i] === 1 ? 118 : 0; this.fogNow[i] += (t - this.fogNow[i]) * k; D[i] = this.fogNow[i]; }
      this.fogTex.needsUpdate = true; this.first = false;
    }
    const fogged = this.u.uFogOn.value === 1;
    for (const f in this.units) { for (const t in this.units[f]) for (const p of this.units[f][t]) p.mesh.count = 0; for (const t in this.blds[f]) this.blds[f][t].count = 0; }
    for (const m of [this.scaf, this.logs, this.gems, this.beads, this.rings, this.barBg, this.barFg, this.veins, this.flags, this.parts]) m.count = 0;
    const put = (mesh, m, col) => { if (mesh.count >= mesh.instanceMatrix.count) return; mesh.setMatrixAt(mesh.count, m); mesh.setColorAt(mesh.count++, COL.set(col || '#fff')); };
    const bar = (x, h, y, w, f, col) => {
      M.compose(A.set(x, h, y), this.cam.quaternion, S.set(w + 0.08, 0.17, 1)); put(this.barBg, M, '#101a1c');
      A.set(-w / 2, 0, 0.01).applyQuaternion(this.cam.quaternion); A.x += x; A.y += h; A.z += y;
      M.compose(A, this.cam.quaternion, S.set(Math.max(0.01, w * f), 0.1, 1)); put(this.barFg, M, col);
    };
    const hpCol = (e, f) => (e.own ? '#ff5a4a' : f > 0.6 ? '#6fe08a' : f > 0.3 ? '#ffd15a' : '#ff7a4a');

    for (const e of s.ents) {
      const on = this.sel.has(e.id);
      if (e.k === 'v') {
        if (fogged && !e.seen) continue;
        const k = 0.75 + 0.35 * (e.amt / e.max);
        trs(M, e.x, this.height(e.x, e.y), e.y, e.id * 1.7, k * 1.1); put(this.veins, M);
        if (on) { trs(M, e.x, this.height(e.x, e.y) + 0.06, e.y, 0, 1.35); put(this.rings, M, '#ffd15a'); }
        continue;
      }
      const f = s.players[e.own].f;
      if (e.k === 'b') {
        if (fogged && e.own && !e.seen) continue;
        const h = this.height(e.x, e.y), g = e.prog < 1 ? 0.15 + e.prog * 0.85 : 1, t1 = this.pops.get(e.id), pop = t1 === undefined ? 1 : Math.max(0, Math.min(1, (time - t1) / 0.35));
        const bounce = pop < 1 ? 1 + Math.sin(pop * Math.PI) * 0.08 : 1;
        const lv = e.lv || 0;
        trs(M, e.x, h, e.y, 0, bounce * (1 + lv * 0.04) * (e.type === 'house' ? 1 : f === 'orcos' && e.type === 'barracks' ? 0.86 : 0.93), g * bounce * (1 + lv * 0.09)); COL.set('#fff');
        const m = this.blds[f][e.type]; put(m, M); if (tick - e.hitT < 2) m.setColorAt(m.count - 1, COL.setRGB(1.7, 1.6, 1.5));
        if (e.prog < 1) { trs(M, e.x, h, e.y, 0, e.size * 0.95, 0.7 + e.size * 0.28); put(this.scaf, M); }
        for (let i = 0; i < lv; i++) { trs(M2, e.x + (i ? 0.5 : -0.5) * e.size * 0.98, h, e.y + e.size * 0.5, 0, 1.3 + e.size * 0.16); put(this.flags, M2, FACTIONS[f].color); }      // un estandarte por mejora
        const lost = 1 - e.hp / e.max;
        if (e.prog >= 1 && (!fogged || sim.visible(e))) {
          const smoke = e.type === 'forge' && !e.off ? 3 : f === 'orcos' && (e.type === 'hq' || e.type === 'tower') ? 0.8 : 0;
          if (Math.random() < dt * smoke) this.burst(e.x, e.y, BUILDINGS[e.type].size * 0.75, 1, ['#8b8078', '#a79c92'], 0.15, 0.13, 0.9, -0.2, 2.2);
          if (lost > 0.45 && Math.random() < dt * 14 * lost) this.burst(e.x + (Math.random() - 0.5) * e.size * 0.6, e.y + (Math.random() - 0.5) * e.size * 0.6, 0.8, 1, ['#ff9a2b', '#ffd15a', '#5a4a42'], 0.3, 0.14, 1.6, -0.6, 1);
        }
        if (on) { trs(M, e.x, h + 0.07, e.y, 0, e.size * 0.68); put(this.rings, M, e.own ? '#ff5a4a' : '#ffffff'); }
        const top = h + e.size * 0.75 + 0.9;
        if (e.prog < 1) bar(e.x, top, e.y, e.size * 0.6, e.prog, '#ffd15a');
        else if (on || lost > 0.01 && tick - e.hitT < 100) bar(e.x, top, e.y, e.size * 0.6, e.hp / e.max, hpCol(e, e.hp / e.max));
        if (on && !e.own && e.rally) { trs(M, e.rally.x, this.height(e.rally.x, e.rally.y), e.rally.y, 0, 1); put(this.flags, M); }
        continue;
      }
      // unidad
      if (on && !e.own && e.todo) for (const o of e.todo) { const q = sim.spot(o); if (q) { trs(M, q[0], this.height(q[0], q[1]), q[1], 0, 1); put(this.flags, M); } }   // banderas en lo que tiene pendiente
      if (fogged && e.own && s.vis[idx(Math.floor(e.x), Math.floor(e.y))] !== 2) continue;
      const x = e.px + (e.x - e.px) * alpha, y = e.py + (e.y - e.py) * alpha, on0 = sim.occ[idx(Math.floor(x), Math.floor(y))] ? 0.09 : 0;
      e.up = (e.up || 0) + (on0 - (e.up || 0)) * Math.min(1, dt * 10);       // sube al piso del edificio que pisa
      const h = Math.max(-0.28, this.height(x, y)) + e.up;
      if (e.va === undefined) { e.va = e.a; e.ph = e.id; e.gm = 0; }
      let da = e.a - e.va; da -= Math.round(da / 6.2832) * 6.2832; e.va += da * Math.min(1, dt * 12);
      e.gm += ((e.mv ? 1 : 0) - e.gm) * Math.min(1, dt * 12); e.ph += dt * (e.type === 'siege' ? 7 : 12) * (e.mv ? 1 : 0);
      const since = (tick - e.atkT) / TPS; let hit = since < 0.4 ? Math.sin((since / 0.4) * Math.PI) : 0; const wind = since >= 0 && since < 0.12 ? 1 : 0;
      // El obrero lleva la herramienta de su tarea. Alza y descarga de modo que el golpe caiga justo cuando suena.
      const job = e.type !== 'worker' ? '' : e.o.t === 'gather' ? e.o.res : e.o.t === 'build' ? 'build' : e.o.t === 'attack' ? 'fight' : '';
      let chop = null;
      if (job && job !== 'fight' && !e.mv && since < 1) {
        const c = job === 'build' ? 14 / TPS : 0.8, k = Math.min(1, (since + alpha / TPS) / c), big = job === 'build' ? 0.65 : 1;
        chop = big * (k < 0.18 ? 0.75 : k < 0.62 ? 0.75 - 1.95 * (1 - Math.cos((k - 0.18) / 0.44 * Math.PI)) / 2 : k < 0.8 ? -1.2 : -1.2 + 1.95 * ((k - 0.8) / 0.2) ** 2);
        hit = Math.max(0, chop) / 0.75;
      }
      const swing = Math.sin(e.ph) * 0.65 * e.gm, bob = Math.abs(Math.sin(e.ph)) * 0.06 * e.gm + Math.sin(time * 2.2 + e.id) * 0.012, sc = SCALE;
      trs(M2, x + Math.sin(e.va) * hit * 0.1, h + bob * sc, y + Math.cos(e.va) * hit * 0.1, e.va, sc, sc * (1 + 0), e.type === 'siege' ? 0 : hit * 0.14, e.type === 'siege' ? 0 : swing * (e.type === 'rider' ? 0.05 : 0.1));
      const flash = tick - e.hitT < 2;
      for (const p of this.units[f][e.type]) {
        if (p.tool && p.tool !== job) continue;
        const r = p.role === 'legL' ? swing : p.role === 'wheel' ? (e.ph * 0.9) % 6.2832 : p.role === 'legR' ? -swing : p.role === 'arm' ? (chop !== null ? chop : e.type === 'siege' ? hit * 1.7 : e.type === 'rider' ? hit * 0.35 - 0.05 : e.type === 'ranged' ? 0 : hit * 1.5 - wind * 0.4 - 0.1) : 0;
        trs(M3, p.at[0], p.at[1] + (p.role[0] === 'l' ? -bob : 0), p.at[2], 0, p.role === 'arm' && e.type === 'ranged' ? 1 + hit * 0.18 : 1, undefined, r); M.multiplyMatrices(M2, M3);
        put(p.mesh, M);
        if (flash) p.mesh.setColorAt(p.mesh.count - 1, COL.setRGB(2.4, 2.1, 2));
        else if (e.burn > 0) p.mesh.setColorAt(p.mesh.count - 1, COL.setRGB(1.25, 0.85, 0.7));
      }
      if (e.carry) { trs(M3, 0, 0.72, -0.3, 0, 0.9); M.multiplyMatrices(M2, M3); put(e.carry.r === 'wood' ? this.logs : this.gems, M); }
      if (e.burn > 0 && Math.random() < dt * 6) this.burst(x, y, h + 0.6, 1, ['#ff9a2b', '#ffd15a'], 0.3, 0.06, 1.2, -0.5, 0.5);
      const R = UNITS[e.type].r;
      if (on) { trs(M, x, h + 0.07, y, 0, R * 1.2 + 0.08); put(this.rings, M, e.own ? '#ff5a4a' : '#ffffff'); }
      else if (e.own) { trs(M, x, h + 0.06, y, 0, R * 1.1); put(this.rings, M, '#e2453a'); }
      const q = e.hp / e.max;
      if (on || q < 0.999) bar(x, h + (e.type === 'siege' ? 2 : e.type === 'rider' ? 2.35 : 1.6) * 0.7, y, e.type === 'siege' || e.type === 'rider' ? 0.9 : 0.6, q, hpCol(e, q));
    }

    for (const q of s.proj) {
      if (fogged && s.vis[idx(Math.max(0, Math.min(N - 1, q.x | 0)), Math.max(0, Math.min(N - 1, q.y | 0)))] !== 2) continue;
      const D = Math.hypot(q.tx - q.sx, q.ty - q.sy) || 1, k = Math.min(1, Math.hypot(q.x - q.sx, q.y - q.sy) / D), big = q.kind === 'siege';
      const h = q.h * (1 - k) + 0.4 * k + (big ? Math.sin(k * Math.PI) * D * 0.35 + 0.4 * (1 - k) : Math.sin(k * Math.PI) * 0.35);
      trs(M, q.x, h, q.y, 0, big ? 2 : 1.05); put(this.beads, M, q.f === 'humanos' ? '#efe3c4' : '#ff9a2b');
      if (q.f === 'orcos' && Math.random() < dt * 30) this.burst(q.x, q.y, h, 1, ['#ff9a2b', '#ffd15a'], 0.2, big ? 0.1 : 0.05, 0.3, 0, 0.35);
    }
    this.pings = this.pings.filter(p => (p.t += dt) < 0.6);
    for (const p of this.pings) for (const k of [0, 0.22]) { const r = 0.95 - p.t * 1.4 - k; if (r > 0.05) { trs(M, p.x, this.height(p.x, p.y) + 0.09, p.y, 0, r); put(this.rings, M, p.color); } }
    this.sparks = this.sparks.filter(p => (p.t += dt) < p.l);
    for (const p of this.sparks) {
      p.vh -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt;
      if (p.h < 0.05 && p.g > 0) { p.h = 0.05; p.vh *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
      trs(M, p.x, p.h, p.y, p.t * 6, p.s * (p.g < 0 ? Math.sin(Math.min(1, p.t / p.l + 0.15) * Math.PI) : 1 - p.t / p.l)); put(this.parts, M, p.c);
    }
    this.scene.traverse(o => { if (o.isInstancedMesh && !o.frustumCulled && o.count) { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; } });
    this.gl.render(this.scene, this.cam);
  }

  // Retratos para los botones, sacados de los propios modelos.
  portraits(size = 144) {
    const sc = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 0.1, 50), out = {};
    sc.add(new T.HemisphereLight('#ffffff', '#a08a70', 1.7));
    const l = new T.DirectionalLight('#fff0d2', 3); l.position.set(-3, 5, 5); sc.add(l);
    const mat = this.veil(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), true), fogOn = this.u.uFogOn.value;
    this.u.uFogOn.value = 0;
    this.gl.setPixelRatio(1); this.gl.setSize(size, size, false);
    const shot = (key, geos, ry = 0.55) => {
      const g = new T.Group();
      for (const [geo, at] of geos) { const m = new T.Mesh(geo, mat); m.position.set(...at); g.add(m); }
      g.rotation.y = ry; sc.add(g);
      const b = new T.Box3().setFromObject(g).getBoundingSphere(new T.Sphere()), d = b.radius / Math.sin(0.2269) * 0.78;
      cam.position.set(b.center.x, b.center.y + d * 0.36, b.center.z + d * 0.93); cam.lookAt(b.center);
      this.gl.setClearColor(0, 0); this.gl.render(sc, cam);
      out[key] = this.canvas.toDataURL('image/png');
      sc.remove(g);
    };
    for (const f of Object.keys(FACTIONS)) {
      for (const t of Object.keys(UNITS)) shot(`${f}.${t}`, this.geo.u[f][t].filter(p => !p.tool || p.tool === 'amber').map(p => [p.geo, p.at]));
      for (const t of Object.keys(BUILDINGS)) shot(`${f}.${t}`, [[this.geo.b[f][t], [0, 0, 0]]]);
    }
    shot('wood', [[this.geo.p.log, [0, 0, 0]]], 0.5); shot('amber', [[this.geo.p.gem, [0, 0, 0]]]); shot('food', [[this.geo.p.food, [0, 0, 0]]]); shot('steel', [[this.geo.p.ingot, [0, 0, 0]]]); shot('vein', [[this.geo.p.vein, [0, 0, 0]]]);
    this.u.uFogOn.value = fogOn;
    return out;
  }
}

const VEIL = `if(uFogOn>.5){float fv=texture2D(uFog,vMap).r;vec3 dk=vec3(.047,.1,.125);
vec3 gr=mix(vec3(dot(gl_FragColor.rgb,vec3(.3,.59,.11))),gl_FragColor.rgb,.55)*.52;
vec3 c0=mix(dk,gr,smoothstep(.02,.44,fv));gl_FragColor.rgb=mix(c0,gl_FragColor.rgb,smoothstep(.5,.95,fv));
vec2 ed=smoothstep(vec2(0.),vec2(.035),vMap)*smoothstep(vec2(0.),vec2(.035),1.-vMap);gl_FragColor.rgb=mix(vec3(.047,.1,.125),gl_FragColor.rgb,ed.x*ed.y);}`;
