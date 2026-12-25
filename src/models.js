// Modelos 3D hechos por código. Cada pieza lleva color y brillo por vértice,
// así que todo el juego comparte un único material.
import * as T from '../vendor/three.module.min.js';

const C = {
  pearl: '#f4ece4', shell: '#e9d3cb', teal: '#22b0a6', deep: '#0e666c', coral: '#f47a6c', rose: '#f7aaa0', aqua: '#7ff5e6',
  clay: '#cf6237', brick: '#9c3d22', soot: '#33231f', cream: '#f0d7a4', ember: '#ff9a2b', flame: '#ffd15a', glaze: '#2f6fae',
  wood: '#8a5a36', bark: '#6b4630', log: '#c08a52', amber: '#ffb52e', stone: '#8f8c86',
};
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

// Pieza: geometría + color + colocación. g = brillo propio (0..1+)
function P(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, g = 0 } = {}) {
  const m = new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), Array.isArray(s) ? V(...s) : V(s, s, s));
  let q = geo.index ? geo.toNonIndexed() : geo.clone();
  q.applyMatrix4(m);
  const n = q.attributes.position.count, c = new T.Color(color), col = new Float32Array(n * 3), glow = new Float32Array(n).fill(g);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const out = new T.BufferGeometry();
  out.setAttribute('position', q.attributes.position);
  out.setAttribute('normal', q.attributes.normal);
  out.setAttribute('color', new T.BufferAttribute(col, 3));
  out.setAttribute('glow', new T.BufferAttribute(glow, 1));
  return out;
}
export function merge(list) {
  const flat = list.flat(9), n = flat.reduce((a, g) => a + g.attributes.position.count, 0), out = new T.BufferGeometry();
  for (const [k, w] of [['position', 3], ['normal', 3], ['color', 3], ['glow', 1]]) {
    const arr = new Float32Array(n * w);
    let o = 0;
    for (const g of flat) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
    out.setAttribute(k, new T.BufferAttribute(arr, w));
  }
  return out;
}
const move = (list, x, y, z, s = 1, ry = 0) => list.flat(9).map(g => g.clone().rotateY(ry).scale(s, s, s).translate(x, y, z));

const ball = (d = 10) => new T.SphereGeometry(1, d, Math.max(5, Math.round(d * 0.7)));
const cyl = (a, b, h, n = 8) => new T.CylinderGeometry(a, b, h, n);
const lathe = (pts, n = 14) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n);
const torus = (R, r, arc = Math.PI * 2, n = 14) => new T.TorusGeometry(R, r, 6, n, arc);
const box = (x, y, z) => new T.BoxGeometry(x, y, z);

// Concha plana en espiral (mira de lado)
function spiral(R, a, b, turns = 2.1, n = 15) {
  const out = [];
  let x = 0, y = 0;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), an = t * turns * Math.PI * 2, rr = R * 0.62 * Math.pow(1 - t, 1.25);
    x = Math.cos(an) * rr; y = Math.sin(an) * rr;
    const s = R * (0.46 * (1 - t) + 0.13);
    out.push(P(ball(8), i % 2 ? a : b, { p: [t * R * 0.25, y, x], s: [s * (0.85 + t * 0.35), s, s] }));
  }
  return out;
}
// Aguja en espiral, como un cuerno marino
function spire(h, r, a, b, n = 13, turns = 3) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), an = t * turns * Math.PI * 2, s = r * (1 - t * 0.82);
    out.push(P(ball(9), i % 2 ? a : b, { p: [Math.cos(an) * s * 0.45, t * h, Math.sin(an) * s * 0.45], s: [s, s * 0.72 + 0.03, s] }));
  }
  return out;
}
// Abanico de concha
function fan(R, a, b, ribs = 9, open = 1.05) {
  const out = [];
  for (let i = 0; i < ribs; i++) {
    const an = ((i / (ribs - 1)) * 2 - 1) * open, L = R * (1 - Math.abs(an) * 0.13);
    out.push(P(ball(8), i % 2 ? a : b, { p: [Math.sin(an) * L * 0.5, Math.cos(an) * L * 0.5, 0], r: [0, 0, -an], s: [R * 0.13, L * 0.52, R * 0.085] }));
  }
  return out;
}
function coral(h, col, tip) {
  const out = [];
  const branch = (x, y, z, L, rx, rz, w, d) => {
    const dir = V(0, 1, 0).applyEuler(new T.Euler(rx, 0, rz));
    out.push(P(cyl(w * 0.75, w, L, 6), col, { p: [x + dir.x * L / 2, y + dir.y * L / 2, z + dir.z * L / 2], r: [rx, 0, rz] }));
    const e = [x + dir.x * L, y + dir.y * L, z + dir.z * L];
    if (!d) { out.push(P(ball(6), tip, { p: e, s: w * 1.25 })); return; }
    branch(...e, L * 0.7, rx + 0.5, rz + 0.45, w * 0.75, d - 1);
    branch(...e, L * 0.75, rx - 0.45, rz - 0.55, w * 0.75, d - 1);
  };
  branch(0, 0, 0, h * 0.42, 0.05, 0.08, h * 0.085, 2);
  return out;
}
const eyes = (x, y, z, r, col = '#1b1512', g = 0) => [-1, 1].map(k => P(ball(7), col, { p: [k * x, y, z], s: r, g }));
const arch = (w, h, z, y = 0, g = 1) => [
  P(cyl(w, w, 0.08, 12), C.soot, { p: [0, y + h, z], r: [Math.PI / 2, 0, 0], s: 1.28 }), P(box(w * 2.56, h, 0.1), C.soot, { p: [0, y + h / 2, z] }),
  P(cyl(w, w, 0.1, 12), C.ember, { p: [0, y + h, z + 0.03], r: [Math.PI / 2, 0, 0], g }), P(box(w * 2, h, 0.12), C.ember, { p: [0, y + h / 2, z + 0.03], g }),
];
const around = (n, f, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + (i / n) * Math.PI * 2; return move([f(i)].flat(9), 0, 0, 0, 1, a); });

// ---------------- unidades ----------------
// part: rol de animación y punto de giro
const leg = (col, h, w, foot) => [P(cyl(w, w * 0.8, h, 6), col, { p: [0, -h / 2, 0] }), P(ball(6), foot, { p: [0, -h, 0.05], s: [w * 1.5, w * 0.9, w * 2.1] })];
const pair = (x, y, z, geo) => [{ role: 'legL', at: [-x, y, z], geo: merge(geo) }, { role: 'legR', at: [x, y, z], geo: merge(geo) }];

export const unitModels = {
  nacar: {
    worker: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(ball(10), C.teal, { p: [0, 0.42, 0.06], s: [0.24, 0.25, 0.23] }), P(ball(8), C.pearl, { p: [0, 0.38, 0.17], s: [0.17, 0.17, 0.14] }),
        move(spiral(0.32, C.pearl, C.rose), -0.03, 0.6, -0.17),
        [-1, 1].map(k => P(cyl(0.025, 0.03, 0.24, 5), C.teal, { p: [k * 0.1, 0.72, 0.17], r: [0.15, 0, -k * 0.15] })),
        eyes(0.12, 0.85, 0.2, 0.062, C.pearl), eyes(0.12, 0.86, 0.25, 0.034),
      ]) },
      ...pair(0.13, 0.24, 0.05, leg(C.deep, 0.2, 0.05, C.teal)),
      { role: 'arm', at: [0.26, 0.45, 0.08], geo: merge([P(ball(7), C.teal, { s: 0.09 }), P(cyl(0.028, 0.028, 0.62, 5), C.wood, { p: [0, 0.12, 0.14], r: [0.5, 0, 0] }), move(fan(0.24, C.pearl, C.coral, 5, 0.9), 0, 0.36, 0.28)]) },
    ],
    melee: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(ball(12), C.coral, { p: [0, 0.42, 0], s: [0.46, 0.25, 0.34] }), P(ball(10), C.rose, { p: [0, 0.36, 0.1], s: [0.38, 0.17, 0.28] }),
        [-0.24, 0, 0.24].map((x, i) => P(new T.ConeGeometry(0.085, 0.2, 6), C.pearl, { p: [x, 0.68 - Math.abs(x) * 0.25, -0.08], r: [-0.3, 0, -x * 1.6] })),
        P(torus(0.3, 0.035, Math.PI, 10), C.teal, { p: [0, 0.44, 0.02], s: [1.35, 0.82, 1] }),
        [-1, 1].map(k => P(cyl(0.022, 0.028, 0.18, 5), C.coral, { p: [k * 0.13, 0.66, 0.24] })), eyes(0.13, 0.77, 0.25, 0.06, C.pearl), eyes(0.13, 0.78, 0.3, 0.034),
        P(ball(8), C.coral, { p: [-0.48, 0.36, 0.2], s: [0.13, 0.11, 0.2] }), P(ball(7), C.pearl, { p: [-0.46, 0.36, 0.38], s: [0.06, 0.05, 0.1] }),
      ]) },
      ...pair(0.34, 0.3, -0.02, [-0.18, 0.02, 0.2].map((z, i) => [P(cyl(0.035, 0.05, 0.26, 5), C.coral, { p: [0, -0.1, z], r: [0, 0, 0] }), P(ball(5), C.deep, { p: [0, -0.25, z], s: 0.055 })]).flat()),
      { role: 'arm', at: [0.42, 0.44, 0.12], geo: merge([
        P(cyl(0.07, 0.09, 0.26, 7), C.coral, { p: [0.03, 0.03, 0.1], r: [1.2, 0, 0] }), P(ball(10), C.coral, { p: [0.04, 0.12, 0.34], s: [0.17, 0.22, 0.24] }),
        P(new T.ConeGeometry(0.12, 0.42, 7), C.pearl, { p: [-0.04, 0.24, 0.6], r: [1.45, 0, 0.2] }), P(new T.ConeGeometry(0.09, 0.34, 7), C.pearl, { p: [0.07, 0.03, 0.58], r: [1.75, 0, 0] }),
      ]) },
    ],
    ranged: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(lathe([[0.02, 0], [0.17, 0.03], [0.2, 0.18], [0.13, 0.42], [0.1, 0.56]], 10), C.teal, { p: [0, 0.22, 0] }), P(lathe([[0.1, 0], [0.12, 0.05], [0.09, 0.3]], 8), C.pearl, { p: [0, 0.32, 0.075] }),
        P(ball(10), C.teal, { p: [0, 0.86, 0.03], s: [0.15, 0.16, 0.18] }), P(cyl(0.05, 0.075, 0.26, 8), C.teal, { p: [0, 0.82, 0.24], r: [1.5, 0, 0] }), P(torus(0.055, 0.022, 6.3, 8), C.pearl, { p: [0, 0.83, 0.37] }),
        move(fan(0.38, C.coral, C.rose, 7, 1.0).map(g => g.rotateX(-0.5)), 0, 0.88, -0.07), move(spiral(0.24, C.pearl, C.shell, 1.9, 11), -0.02, 0.48, -0.2),
        eyes(0.12, 0.92, 0.11, 0.045),
      ]) },
      ...pair(0.09, 0.26, 0, leg(C.deep, 0.22, 0.042, C.coral)),
      { role: 'arm', at: [0.18, 0.56, 0.05], geo: merge([P(ball(8), C.aqua, { p: [0.04, 0.02, 0.16], s: 0.085, g: 0.8 }), P(cyl(0.03, 0.04, 0.18, 5), C.teal, { p: [0.01, 0, 0.07], r: [1.4, 0, 0] })]) },
    ],
    siege: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(ball(12), C.deep, { p: [0, 0.17, 0.05], s: [0.36, 0.18, 0.78] }), P(ball(10), C.teal, { p: [0, 0.32, 0.62], s: [0.24, 0.28, 0.24] }),
        [-1, 1].map(k => P(cyl(0.028, 0.045, 0.32, 6), C.teal, { p: [k * 0.13, 0.66, 0.68], r: [0.25, 0, -k * 0.25] })), eyes(0.17, 0.83, 0.72, 0.075, C.pearl), eyes(0.18, 0.84, 0.78, 0.042),
        move(spiral(0.62, C.coral, C.pearl, 2.2, 17), -0.08, 0.72, -0.25),
      ]) },
      { role: 'arm', at: [0, 0.98, -0.2], geo: merge([P(lathe([[0.13, 0], [0.2, 0.18], [0.17, 0.5], [0.27, 0.72], [0.2, 0.7], [0.1, 0.4]], 12), C.pearl, { r: [0.85, 0, 0] }), P(torus(0.23, 0.035, 6.3, 12), C.teal, { p: [0, 0.46, 0.53], r: [-0.72, 0, 0] }), P(ball(8), C.aqua, { p: [0, 0.42, 0.48], s: 0.15, g: 0.9 })]) },
    ],
  },
  cendra: {
    worker: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(lathe([[0.02, 0], [0.13, 0.02], [0.26, 0.2], [0.27, 0.32], [0.16, 0.5], [0.11, 0.56], [0.16, 0.64], [0.1, 0.63], [0.06, 0.5]], 12), C.clay, { p: [0, 0.2, 0] }),
        P(torus(0.265, 0.026, 6.3, 14), C.cream, { p: [0, 0.47, 0], r: [Math.PI / 2, 0, 0] }), P(ball(8), C.ember, { p: [0, 0.76, 0], s: [0.09, 0.07, 0.09], g: 1 }),
        [-1, 1].map(k => P(torus(0.1, 0.028, 4.2, 8), C.brick, { p: [k * 0.22, 0.65, 0], r: [0, 0, k > 0 ? -1.7 : 0.6] })),
        eyes(0.09, 0.57, 0.215, 0.042, C.flame, 1.1), P(box(0.12, 0.028, 0.04), C.ember, { p: [0, 0.45, 0.268], g: 1 }),
      ]) },
      ...pair(0.11, 0.24, 0, leg(C.brick, 0.19, 0.055, C.soot)),
      { role: 'arm', at: [0.29, 0.45, 0.05], geo: merge([P(ball(7), C.brick, { s: 0.09 }), P(cyl(0.03, 0.03, 0.62, 5), C.wood, { p: [0, 0.14, 0.12], r: [0.45, 0, 0] }), P(box(0.07, 0.1, 0.4), C.stone, { p: [0, 0.42, 0.25], r: [0.45, 0, 0] })]) },
    ],
    melee: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(lathe([[0.02, 0], [0.22, 0.02], [0.42, 0.22], [0.43, 0.42], [0.3, 0.62], [0.24, 0.66], [0.29, 0.75], [0.2, 0.75], [0.14, 0.6]], 14), C.brick, { p: [0, 0.22, 0] }),
        [0.42, 0.62].map(y => P(torus(y < 0.5 ? 0.42 : 0.425, 0.034, 6.3, 16), C.cream, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] })), P(ball(8), C.ember, { p: [0, 0.94, 0], s: [0.18, 0.08, 0.18], g: 1 }),
        [-0.13, 0.13].map(x => P(box(0.13, 0.05, 0.06), C.flame, { p: [x, 0.73, 0.35], r: [0, x * 1.2, -Math.sign(x) * 0.3], g: 1.1 })), P(box(0.05, 0.16, 0.05), C.ember, { p: [0, 0.52, 0.425], g: 0.9 }),
        P(ball(8), C.clay, { p: [-0.46, 0.5, 0.06], s: [0.15, 0.17, 0.15] }), P(ball(8), C.brick, { p: [-0.5, 0.33, 0.14], s: [0.12, 0.13, 0.12] }),
      ]) },
      ...pair(0.18, 0.28, 0, leg(C.soot, 0.22, 0.09, C.brick)),
      { role: 'arm', at: [0.45, 0.56, 0.05], geo: merge([P(ball(8), C.clay, { s: 0.16 }), P(cyl(0.075, 0.09, 0.34, 7), C.brick, { p: [0.03, -0.03, 0.2], r: [1.45, 0, 0] }), P(new T.DodecahedronGeometry(0.25), C.stone, { p: [0.04, 0.02, 0.48] }), P(torus(0.15, 0.03, 6.3, 10), C.ember, { p: [0.03, 0, 0.3], g: 0.8 })]) },
    ],
    ranged: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(lathe([[0.03, 0], [0.14, 0.02], [0.08, 0.12], [0.1, 0.18], [0.25, 0.3], [0.24, 0.42], [0.1, 0.52], [0.02, 0.54]], 12), C.clay, { p: [0, 0.24, 0] }),
        P(lathe([[0.03, 0], [0.09, 0.02], [0.05, 0.1], [0.03, 0.16]], 8), C.cream, { p: [0, 0.77, -0.02] }), P(torus(0.24, 0.022, 6.3, 14), C.glaze, { p: [0, 0.6, 0], r: [Math.PI / 2, 0, 0] }),
        P(cyl(0.06, 0.12, 0.36, 8), C.clay, { p: [0, 0.68, 0.3], r: [1.05, 0, 0] }), P(torus(0.13, 0.03, 4.4, 10), C.brick, { p: [0, 0.62, -0.31], r: [0, Math.PI / 2, 0.9] }),
        eyes(0.13, 0.66, 0.19, 0.04, C.flame, 1.1),
      ]) },
      ...pair(0.08, 0.28, 0, leg(C.brick, 0.23, 0.042, C.soot)),
      { role: 'arm', at: [0, 0.8, 0.5], geo: merge([P(ball(8), C.ember, { p: [0, 0.02, 0], s: [0.085, 0.1, 0.085], g: 1 }), P(new T.ConeGeometry(0.065, 0.24, 7), C.flame, { p: [0, 0.16, 0], g: 1.2 })]) },
    ],
    siege: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(lathe([[0.02, 0], [0.5, 0.02], [0.58, 0.18], [0.54, 0.42], [0.38, 0.66], [0.2, 0.78], [0.2, 0.98], [0.26, 1.02], [0.16, 1.02], [0.12, 0.8]], 14), C.clay, { p: [0, 0.34, 0] }),
        [0.55, 0.78].map((y, i) => P(torus(i ? 0.54 : 0.58, 0.04, 6.3, 18), C.cream, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] })), P(ball(8), C.ember, { p: [0, 1.3, 0], s: 0.15, g: 1 }),
        move(arch(0.17, 0.12, 0.52, 0.42), 0, 0, 0), [-0.22, 0.22].map(x => P(ball(7), C.flame, { p: [x, 0.94, 0.38], s: 0.06, g: 1.1 })),
      ]) },
      ...pair(0.36, 0.38, 0, [-0.26, 0.26].map(z => [P(cyl(0.11, 0.09, 0.3, 7), C.soot, { p: [0, -0.13, z] }), P(ball(7), C.brick, { p: [0, -0.3, z + 0.03], s: [0.14, 0.08, 0.17] })]).flat()),
      { role: 'arm', at: [0, 1.2, -0.1], geo: merge([P(cyl(0.05, 0.05, 0.5, 6), C.wood, { p: [0, 0.16, -0.2], r: [-0.9, 0, 0] }), P(lathe([[0.02, 0], [0.18, 0.05], [0.22, 0.16], [0.17, 0.15], [0.02, 0.06]], 10), C.soot, { p: [0, 0.32, -0.42] }), P(ball(7), C.ember, { p: [0, 0.46, -0.42], s: 0.14, g: 1 })]) },
    ],
  },
};

// ---------------- edificios ----------------
const kiln = (r, h, col = C.clay) => [
  P(lathe([[r, 0], [r * 1.02, h * 0.22], [r * 0.96, h * 0.4], [r * 0.78, h * 0.62], [r * 0.5, h * 0.82], [r * 0.26, h * 0.92], [r * 0.26, h], [r * 0.32, h * 1.03], [r * 0.18, h * 1.03], [r * 0.1, h * 0.9]], 18), col),
  [0.22, 0.42].map((k, i) => P(torus(r * (i ? 0.965 : 1.03), r * 0.045, 6.3, 22), C.cream, { p: [0, h * k, 0], r: [Math.PI / 2, 0, 0] })),
  P(ball(8), C.ember, { p: [0, h * 0.99, 0], s: r * 0.2, g: 1 }),
];
const clayBase = r => P(lathe([[0, 0.12], [r * 0.94, 0.12], [r, 0.06], [r * 1.03, 0]], 20), '#a5805c');
const shellBase = r => P(lathe([[0, 0.12], [r * 0.92, 0.13], [r, 0.07], [r * 1.04, 0]], 22), '#d9c9b0');
const jar = (s, col, x, z) => move([P(lathe([[0.02, 0], [0.6, 0.05], [1, 0.7], [0.9, 1.2], [0.45, 1.6], [0.6, 1.85], [0.3, 1.8]], 10), col), P(torus(0.98, 0.09, 6.3, 12), C.cream, { p: [0, 0.75, 0], r: [Math.PI / 2, 0, 0] })], x, 0.1, z, s);

export const buildingModels = {
  nacar: {
    hq: () => [
      shellBase(1.95), P(lathe([[1.5, 0], [1.52, 0.35], [1.25, 0.95], [0.7, 1.35], [0, 1.5]], 20), C.teal, { p: [0, 0.1, 0] }),
      around(8, () => P(ball(8), C.pearl, { p: [0, 0.42, 1.44], s: [0.2, 0.42, 0.13] })), P(torus(1.3, 0.07, 6.3, 24), C.coral, { p: [0, 0.96, 0], r: [Math.PI / 2, 0, 0] }),
      move(fan(2.35, C.pearl, C.rose, 11, 1.15), 0, 0.65, -0.95), [-1, 1].map(k => move(fan(1.35, C.shell, C.coral, 7, 0.95), k * 1.2, 0.35, -0.55, 1, -k * 0.7)),
      move(spire(1.5, 0.5, C.pearl, C.rose), 0, 1.35, 0.05), P(ball(12), C.aqua, { p: [0, 3.05, 0.05], s: 0.2, g: 0.9 }),
      P(cyl(0.42, 0.42, 0.1, 14), C.deep, { p: [0, 0.5, 1.5], r: [Math.PI / 2 - 0.12, 0, 0] }), P(torus(0.43, 0.08, Math.PI, 12), C.pearl, { p: [0, 0.5, 1.54] }), P(box(0.84, 0.5, 0.12), C.deep, { p: [0, 0.25, 1.52] }),
      [-1, 1].map(k => P(ball(8), C.aqua, { p: [k * 0.68, 0.5, 1.62], s: 0.12, g: 0.8 })),
    ],
    house: () => [
      P(lathe([[0, 0.14], [0.6, 0.14], [0.72, 0.24], [0.86, 0.2], [0.93, 0]], 16), '#d9c9b0'), P(cyl(0.62, 0.62, 0.04, 16), '#39c9c4', { p: [0, 0.2, 0], g: 0.35 }),
      around(7, i => P(ball(7), i % 2 ? C.shell : C.pearl, { p: [0, 0.2, 0.8], s: [0.17, 0.13, 0.13] })),
      move([P(lathe([[0.42, 0], [0.42, 0.2], [0.3, 0.46], [0, 0.6]], 14), C.coral), P(ball(8), C.soot, { p: [0, 0.16, 0.36], s: [0.14, 0.18, 0.1] }), move(spiral(0.3, C.pearl, C.rose, 1.9, 11), 0, 0.62, 0)], -0.18, 0.18, -0.18),
      move(coral(0.8, C.teal, C.aqua), 0.5, 0.15, 0.3),
    ],
    depot: () => [
      P(lathe([[0, 0.1], [0.55, 0.1], [0.78, 0.45], [0.9, 0.62], [0.82, 0.62], [0.6, 0.3], [0, 0.24]], 16), C.shell), around(10, () => P(cyl(0.03, 0.04, 0.72, 5), C.coral, { p: [0, 0.35, 0.72], r: [0.6, 0, 0] })),
      move(fan(1.5, C.teal, C.deep, 9, 1.1).map(g => g.rotateX(-0.45)), 0, 0.42, -0.62), [[-0.25, 0.1], [0.2, 0.2], [0, -0.2]].map(([x, z]) => P(new T.OctahedronGeometry(0.22), C.amber, { p: [x, 0.48, z], r: [x, z, 0.4], g: 0.35 })),
      [0, 1].map(i => P(cyl(0.09, 0.09, 0.8, 7), C.log, { p: [0.25 - i * 0.2, 0.5, 0.42], r: [0, 0, 1.5] })),
    ],
    barracks: () => [
      shellBase(1.45), [0, 1, 2].map(i => P(torus(0.95 - i * 0.12, 0.13, Math.PI, 14), i % 2 ? C.rose : C.coral, { p: [0, 0.1, 0.85 - i * 0.62] })), P(lathe([[0.72, 0], [0.7, 0.35], [0.45, 0.75], [0, 0.9]], 16), C.teal, { p: [0, 0.1, -0.35] }),
      move(coral(1.9, C.coral, C.rose), -1.05, 0.1, -0.65), move(coral(1.6, C.coral, C.rose), 1.05, 0.1, -0.75, 1, 1), move(fan(0.7, C.pearl, C.shell, 7), 0, 1.0, 0.86), P(ball(8), C.aqua, { p: [0, 1.14, 0.98], s: 0.11, g: 0.8 }),
      [-1, 1].map(k => P(new T.ConeGeometry(0.14, 0.65, 7), C.pearl, { p: [k * 0.98, 0.42, 1.0], r: [0.25, 0, 0] })),
    ],
    forge: () => [
      shellBase(1.4), [-1, 1].map(k => P(torus(1.5, 0.13, 1.5, 12), C.pearl, { p: [k * 0.42, 0.1, -0.15], r: [0, k > 0 ? 0 : Math.PI, 0] })), [-1, 1].map(k => P(torus(1.5, 0.05, 1.45, 12), C.coral, { p: [k * 0.42, 0.1, 0.0], r: [0, k > 0 ? 0 : Math.PI, 0] })),
      Array.from({ length: 9 }, (_, i) => { const x = (i - 4) * 0.21, h = Math.sqrt(1.5 - x * x * 0.55); return P(cyl(0.018, 0.018, h, 4), C.aqua, { p: [x, 0.1 + h / 2, -0.12], g: 0.7 }); }),
      [0.45, 0.75].map(y => P(box(1.9, 0.06, 0.05), C.teal, { p: [0, y, -0.1] })), move(spiral(0.5, C.rose, C.pearl), 0.85, 0.52, 0.65), P(lathe([[0.3, 0], [0.42, 0.25], [0.36, 0.26], [0, 0.1]], 12), C.deep, { p: [-0.7, 0.1, 0.7] }), P(cyl(0.34, 0.34, 0.03, 12), C.aqua, { p: [-0.7, 0.32, 0.7], g: 0.6 }),
    ],
    tower: () => [shellBase(0.88), move(spire(2.0, 0.62, C.pearl, C.teal, 15, 2.6), 0, 0.3, 0), around(5, () => P(ball(7), C.coral, { p: [0, 0.2, 0.68], s: [0.13, 0.24, 0.1] })), move(fan(0.5, C.coral, C.rose, 5), 0, 2.2, -0.1), P(ball(12), C.aqua, { p: [0, 2.55, 0.05], s: 0.24, g: 1 })],
  },
  cendra: {
    hq: () => [
      clayBase(1.95), move(kiln(1.45, 2.6), 0, 0.1, 0), move(arch(0.42, 0.4, 1.44, 0.1), 0, 0, 0), [-1.57, 1.57].map(a => move(arch(0.27, 0.28, 1.44, 0.1), 0, 0, 0, 1, a)),
      around(3, () => move(kiln(0.42, 1.25, C.brick), 0, 0.1, 1.5), Math.PI / 3 * 1).flat(9).slice(0), around(10, () => P(box(0.16, 0.2, 0.1), C.glaze, { p: [0, 1.35, 1.24], r: [-0.42, 0, 0] })),
      jar(0.2, C.glaze, 1.25, 1.25), jar(0.15, C.clay, 0.85, 1.62), jar(0.18, C.cream, -1.15, 1.4),
    ],
    house: () => [clayBase(0.95), move(kiln(0.55, 1.15), -0.28, 0.1, -0.2), move(kiln(0.38, 0.8, C.brick), 0.48, 0.1, 0.2), move(arch(0.14, 0.14, 0.55, 0), -0.28, 0.1, -0.2), jar(0.13, C.glaze, 0.05, 0.62), jar(0.1, C.cream, -0.35, 0.65)],
    depot: () => [
      clayBase(0.95), P(new T.CylinderGeometry(0.75, 0.75, 1.3, 14, 1, true, -Math.PI / 2, Math.PI), C.clay, { p: [0, 0.12, -0.1], r: [-Math.PI / 2, 0, 0] }), P(new T.CylinderGeometry(0.66, 0.66, 1.29, 14, 1, true, -Math.PI / 2, Math.PI), C.soot, { p: [0, 0.12, -0.1], r: [-Math.PI / 2, 0, 0], s: [-1, 1, 1] }),
      P(cyl(0.75, 0.75, 0.05, 14), C.soot, { p: [0, 0.1, -0.6], r: [Math.PI / 2, 0, 0] }), P(torus(0.72, 0.07, Math.PI, 12), C.cream, { p: [0, 0.12, 0.56] }),
      [[-0.3, 0.22], [0, 0.22], [0.3, 0.22], [-0.15, 0.45], [0.15, 0.45]].map(([x, y]) => P(cyl(0.13, 0.13, 1, 8), C.log, { p: [x, y, 0.15], r: [Math.PI / 2, 0, 0] })), P(new T.OctahedronGeometry(0.17), C.amber, { p: [0.72, 0.24, 0.62], g: 0.4 }),
    ],
    barracks: () => [
      clayBase(1.45), P(cyl(1.05, 1.12, 0.26, 20), C.stone, { p: [0, 0.26, 0] }), P(torus(1.06, 0.05, 6.3, 22), C.cream, { p: [0, 0.38, 0], r: [Math.PI / 2, 0, 0] }),
      P(lathe([[0.4, 0], [0.75, 0.35], [0.78, 0.65], [0.5, 1.05], [0.42, 1.2], [0.6, 1.4], [0.45, 1.38], [0.3, 1.1]], 18), C.clay, { p: [0, 0.38, 0] }), [0.8, 1.02].map(y => P(torus(0.77, 0.045, 6.3, 20), y < 1 ? C.glaze : C.cream, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] })), P(ball(8), C.ember, { p: [0, 1.68, 0], s: [0.36, 0.1, 0.36], g: 1 }),
      around(4, () => [P(cyl(0.12, 0.17, 1.35, 7), C.brick, { p: [0, 0.75, 1.25] }), P(ball(7), C.ember, { p: [0, 1.5, 1.25], s: [0.13, 0.17, 0.13], g: 1 })], Math.PI / 4), [-0.22, 0.22].map(x => P(box(0.22, 0.09, 0.06), C.flame, { p: [x, 1.17, 0.68], r: [-0.3, 0, -Math.sign(x) * 0.3], g: 1 })),
    ],
    forge: () => [
      clayBase(1.4), P(lathe([[0.85, 0], [0.9, 0.5], [0.8, 0.95], [0.45, 1.4], [0.27, 1.9], [0.25, 2.3], [0.33, 2.36], [0.2, 2.36]], 18), C.brick, { p: [-0.2, 0.1, -0.25] }), [0.55, 1.05].map((y, i) => P(torus(i ? 0.8 : 0.91, 0.05, 6.3, 20), i ? C.glaze : C.cream, { p: [-0.2, y, -0.25], r: [Math.PI / 2, 0, 0] })),
      move(arch(0.26, 0.26, 0.87, 0), -0.2, 0.1, -0.25), P(ball(8), C.ember, { p: [-0.2, 2.42, -0.25], s: 0.2, g: 1 }), jar(0.26, C.glaze, 0.95, 0.35), jar(0.2, '#3f9a78', 0.75, 0.95), jar(0.2, C.cream, 1.02, -0.4), jar(0.15, '#c8b23a', 0.25, 1.1),
    ],
    tower: () => [
      clayBase(0.88), P(lathe([[0.62, 0], [0.5, 0.5], [0.36, 1.4], [0.33, 1.8], [0.58, 2.0], [0.6, 2.12], [0.3, 2.12]], 14), C.brick, { p: [0, 0.1, 0] }), [0.5, 1.1].map((y, i) => P(torus(i ? 0.42 : 0.52, 0.05, 6.3, 16), C.cream, { p: [0, y + 0.1, 0], r: [Math.PI / 2, 0, 0] })),
      around(4, () => P(cyl(0.04, 0.05, 0.5, 5), C.soot, { p: [0, 2.45, 0.42] }), Math.PI / 4), P(new T.ConeGeometry(0.62, 0.4, 12), C.clay, { p: [0, 2.88, 0] }), P(ball(10), C.ember, { p: [0, 2.42, 0], s: 0.27, g: 1.1 }), move(arch(0.13, 0.2, 0.6, 0), 0, 0.08, 0),
    ],
  },
};

// ---------------- naturaleza y objetos ----------------
export const props = {
  treeA: () => merge([
    P(cyl(0.07, 0.12, 0.9, 6), C.bark, { p: [0, 0.45, 0], r: [0.05, 0, 0.06] }),
    P(new T.IcosahedronGeometry(1, 1), '#3f7d4a', { p: [0, 1.08, 0], s: [0.62, 0.34, 0.62] }), P(new T.IcosahedronGeometry(1, 1), '#5b9a4e', { p: [0.1, 1.35, 0.06], s: [0.42, 0.27, 0.42] }),
  ]),
  treeB: () => merge([
    P(cyl(0.06, 0.1, 0.6, 6), C.bark, { p: [0, 0.3, 0] }),
    P(new T.IcosahedronGeometry(1, 1), '#2f6b52', { p: [0, 0.85, 0], s: [0.42, 0.5, 0.42] }), P(new T.IcosahedronGeometry(1, 1), '#478a5c', { p: [0.02, 1.36, 0], s: [0.29, 0.42, 0.29] }),
  ]),
  rock: () => merge([P(new T.DodecahedronGeometry(0.52), C.stone, { p: [0, 0.22, 0], s: [1.05, 0.95, 0.9], r: [0.3, 0.5, 0] }), P(new T.DodecahedronGeometry(0.3), '#a39f96', { p: [0.3, 0.14, 0.28], r: [1, 0.2, 0.4] }), P(new T.DodecahedronGeometry(0.26), '#7a776f', { p: [-0.34, 0.1, 0.2], r: [0.2, 1, 0.4] })]),
  tuft: () => merge([[-0.5, 0, 0.55].map((a, i) => P(new T.ConeGeometry(0.055, 0.22 + i * 0.03, 3), i % 2 ? '#9db35a' : '#7f9c48', { p: [a * 0.12, 0.1, (i - 1) * 0.05], r: [0, a, -a * 0.6] }))]),
  flower: () => merge([P(cyl(0.012, 0.012, 0.18, 3), '#6f8f45', { p: [0, 0.09, 0] }), P(new T.IcosahedronGeometry(0.055, 0), '#ffffff', { p: [0, 0.2, 0] })]),
  vein: () => merge([
    P(new T.DodecahedronGeometry(0.62), C.stone, { p: [-0.25, 0.2, -0.1], r: [0.4, 0.2, 0.1] }), P(new T.DodecahedronGeometry(0.5), '#7a776f', { p: [0.42, 0.14, 0.25], r: [0.9, 0.2, 0.5] }), P(new T.DodecahedronGeometry(0.36), '#a39f96', { p: [0.2, 0.1, -0.6] }),
    [[-0.2, 0.75, 0, 0.34, 0.95, 0.15], [0.25, 0.6, -0.15, 0.25, 0.75, -0.4], [-0.55, 0.5, 0.2, 0.2, 0.6, 0.6], [0.5, 0.42, 0.42, 0.2, 0.5, -0.5], [0.05, 0.4, 0.5, 0.17, 0.42, 0.1]].map(([x, y, z, w, h, r]) => P(new T.OctahedronGeometry(1), C.amber, { p: [x, y, z], s: [w * 0.62, h * 0.62, w * 0.62], r: [z * 0.6, 0.4, r], g: 0.45 })),
  ]),
  log: () => merge([P(cyl(0.08, 0.08, 0.55, 7), C.log, { r: [0, 0, Math.PI / 2] }), P(cyl(0.07, 0.07, 0.5, 7), C.wood, { p: [0, 0.12, 0.04], r: [0, 0.15, Math.PI / 2] })]),
  gem: () => merge([P(new T.OctahedronGeometry(0.17), C.amber, { s: [0.85, 1.2, 0.85], g: 0.5 })]),
  scaffold: () => merge([[-1, 1].flatMap(x => [-1, 1].map(z => P(cyl(0.035, 0.045, 1.5, 5), C.log, { p: [x * 0.46, 0.7, z * 0.46] }))), [0.5, 1.05].flatMap(y => [P(box(0.98, 0.035, 0.035), C.wood, { p: [0, y, 0.46] }), P(box(0.98, 0.035, 0.035), C.wood, { p: [0, y, -0.46] }), P(box(0.035, 0.035, 0.98), C.wood, { p: [0.46, y, 0] }), P(box(0.035, 0.035, 0.98), C.wood, { p: [-0.46, y, 0] })])]),
  flag: () => merge([P(cyl(0.03, 0.03, 1.1, 5), C.pearl, { p: [0, 0.55, 0] }), P(new T.ConeGeometry(0.2, 0.5, 3), '#ffd15a', { p: [0.24, 0.95, 0], r: [0, 0, -Math.PI / 2], s: [1, 1, 0.25], g: 0.4 })]),
  bead: () => merge([P(ball(8), '#ffffff', { s: 0.1, g: 0.6 })]),
};
