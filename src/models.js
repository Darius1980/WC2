// Modelos 3D hechos por código. Cada pieza lleva color y brillo por vértice,
// así que todo el juego comparte un único material.
import * as T from '../vendor/three.module.min.js';

const C = {
  lime: '#e6dcc6', stone: '#a9a294', slab: '#8b8579', wine: '#8e2440', wine2: '#b23a52', gold: '#e2b23c', cloth: '#f1e6cf', steel: '#b9c4cc', iron: '#5d666e',
  skin: '#e8b48c', hair: '#6a4326', leather: '#7a5031', wood: '#8a5a36', dark: '#4a3323', bark: '#6b4630', log: '#c08a52', hay: '#e3bb52', leaf: '#6f9a44',
  orc: '#7d8fa3', orc2: '#65778c', bone: '#efe3c4', hide: '#c39458', hide2: '#9c6f3e', teal: '#23a596', tusk: '#fff6df', soot: '#2c2724', ember: '#ff9a2b', flame: '#ffd15a',
  horse: '#94603a', uro: '#4b3830', pig: '#d98f84', ore: '#ffc83a',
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

const gable = (w, h, d) => {                               // tejado a dos aguas
  const sh = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]);
  return new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
};
const cone = (r, h, n = 10) => new T.ConeGeometry(r, h, n);
const pole = (x, y, z, h, r = 0.05, col = C.wood, rot = [0, 0, 0]) => P(cyl(r, r * 1.15, h, 6), col, { p: [x, y + h / 2, z], r: rot });
const eyes = (x, y, z, r, col = '#1b1512', g = 0) => [-1, 1].map(k => P(ball(6), col, { p: [k * x, y, z], s: r, g }));
// Colmillo curvo: esferas menguantes a lo largo de un arco
const tusk = (R, w, arc = 1.5, col = C.bone, n = 9) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = t * arc, s = w * (1 - t * 0.78); return P(ball(7), col, { p: [R * (1 - Math.cos(a)), R * Math.sin(a), 0], r: [0, 0, -a], s: [s, R * arc / n * 0.95, s] }); });
const banner = (x, y, z, col, mark, h = 1) => [pole(x, y, z, h * 1.15, 0.03, C.dark), P(box(0.36 * h, 0.55 * h, 0.03), col, { p: [x + 0.2 * h, y + h * 0.82, z] }), P(box(0.36 * h, 0.07, 0.035), mark, { p: [x + 0.2 * h, y + h * 0.6, z] }), P(new T.OctahedronGeometry(0.09 * h), mark, { p: [x + 0.2 * h, y + h * 0.86, z], s: [1, 1.3, 0.35] })];
const door = (w, h, z, x = 0, y = 0, col = C.dark) => [P(box(w, h, 0.08), col, { p: [x, y + h / 2, z] }), P(cyl(w / 2, w / 2, 0.08, 12), col, { p: [x, y + h, z], r: [Math.PI / 2, 0, 0] })];
const glowWin = (x, y, z, s = 0.1, ry = 0) => P(box(s, s * 1.5, 0.05), C.flame, { p: [x, y, z], r: [0, ry, 0], g: 0.6 });
const around = (n, f, off = 0) => Array.from({ length: n }, (_, i) => { const a = off + (i / n) * Math.PI * 2; return move([f(i)].flat(9), 0, 0, 0, 1, a); });

// ---------------- unidades ----------------
// part: rol de animación y punto de giro
const leg = (col, h, w, foot) => [P(cyl(w, w * 0.85, h, 7), col, { p: [0, -h / 2, 0] }), P(ball(7), foot, { p: [0, -h, 0.05], s: [w * 1.35, w * 0.85, w * 2] })];
const pair = (x, y, z, geo) => [{ role: 'legL', at: [-x, y, z], geo: merge(geo) }, { role: 'legR', at: [x, y, z], geo: merge(geo) }];

// Humano: cuerpo esbelto y cabeza grande, para que se lea desde lejos
const man = (tunic, { beard, hat = [], extra = [], lean = 0 } = {}) => [
  P(lathe([[0.2, 0], [0.17, 0.12], [0.15, 0.2], [0.2, 0.36], [0.13, 0.42], [0.06, 0.46]], 12), tunic, { p: [0, 0.26, 0] }), P(torus(0.155, 0.03, 6.3, 12), C.leather, { p: [0, 0.45, 0], r: [Math.PI / 2, 0, 0] }),
  P(ball(10), C.skin, { p: [0, 0.85, 0.02], s: [0.16, 0.17, 0.16] }), P(ball(5), C.skin, { p: [0, 0.83, 0.18], s: 0.035 }), eyes(0.062, 0.87, 0.165, 0.023),
  beard ? P(ball(8), beard, { p: [0, 0.77, 0.08], s: [0.13, 0.12, 0.11] }) : [], hat, extra,
];
const manArm = (col, side = 1) => [P(ball(7), col, { s: 0.085 }), P(cyl(0.05, 0.055, 0.24, 6), col, { p: [side * 0.02, -0.08, 0.08], r: [0.8, 0, 0] }), P(ball(6), C.skin, { p: [side * 0.02, -0.15, 0.18], s: 0.055 })];
const helmet = (y, plume) => [P(ball(10), C.steel, { p: [0, y, 0], s: [0.185, 0.17, 0.185] }), P(torus(0.18, 0.025, 6.3, 12), C.gold, { p: [0, y - 0.02, 0], r: [Math.PI / 2, 0, 0] }), P(box(0.035, 0.13, 0.04), C.steel, { p: [0, y - 0.05, 0.175] }), plume ? [0, 1, 2, 3].map(i => P(ball(6), C.wine2, { p: [0, y + 0.18 - i * i * 0.012, 0.08 - i * 0.09], s: [0.04, 0.08, 0.07] })) : []];

// Orco: ancho, encorvado, de piel gris azulada, mandíbula fuerte y colmillos
const orc = (wear, { hair = [], extra = [], bulk = 1 } = {}) => [
  P(ball(11), C.orc, { p: [0, 0.6, -0.02], s: [0.33 * bulk, 0.27, 0.25 * bulk] }), P(lathe([[0.27, 0], [0.24, 0.16], [0.25, 0.26]], 11), wear, { p: [0, 0.24, 0], s: [bulk, 1, bulk] }), P(torus(0.24 * bulk, 0.04, 6.3, 12), C.leather, { p: [0, 0.44, 0], r: [Math.PI / 2, 0, 0] }),
  P(ball(10), C.orc, { p: [0, 0.86, 0.17], s: [0.17, 0.16, 0.17] }), P(ball(8), C.orc2, { p: [0, 0.77, 0.23], s: [0.16, 0.09, 0.14] }), P(ball(5), C.orc2, { p: [0, 0.84, 0.35], s: [0.045, 0.035, 0.04] }),
  [-1, 1].map(k => [P(cone(0.028, 0.13, 6), C.tusk, { p: [k * 0.085, 0.84, 0.345], r: [0.15, 0, -k * 0.2] }), P(cone(0.055, 0.2, 5), C.orc, { p: [k * 0.2, 0.9, 0.12], r: [0, 0, -k * 1.25] }), P(box(0.08, 0.025, 0.04), C.orc2, { p: [k * 0.065, 0.94, 0.31], r: [0, 0, k * 0.35] })]),
  eyes(0.065, 0.905, 0.318, 0.026, C.flame, 0.9), hair, extra,
];
const orcArm = (k = 1) => [P(ball(8), C.orc, { s: [0.14, 0.13, 0.13] }), P(cyl(0.08, 0.1, 0.27, 7), C.orc, { p: [k * 0.05, -0.13, 0.07], r: [0.6, 0, 0] }), P(cyl(0.105, 0.09, 0.13, 7), C.leather, { p: [k * 0.05, -0.21, 0.13], r: [0.6, 0, 0] }), P(ball(7), C.orc2, { p: [k * 0.05, -0.28, 0.19], s: 0.095 })];
const topknot = [P(ball(7), C.soot, { p: [0, 1.02, 0.1], s: [0.1, 0.06, 0.12] }), P(cyl(0.035, 0.035, 0.06, 6), C.bone, { p: [0, 1.07, 0.06] }), P(ball(6), C.soot, { p: [0, 1.13, 0.0], s: [0.05, 0.1, 0.07] })];
const wheel = r => [P(torus(r, r * 0.17, 6.3, 14), C.dark, { r: [0, Math.PI / 2, 0] }), [0, 1, 2].map(i => P(box(0.05, r * 2, r * 0.17), C.wood, { r: [i * 1.047, 0, 0] })), P(cyl(r * 0.24, r * 0.24, 0.13, 8), C.iron, { r: [0, 0, Math.PI / 2] })];
const wheels = (x, r, zs) => zs.flatMap(z => [-x, x].map(X => ({ role: 'wheel', at: [X, r, z], geo: merge(wheel(r)) })));

// Herramientas del obrero. Se modelan de pie, con la mano en el origen y el filo hacia delante (+z),
// y se colocan en la mano ya inclinadas. Cada una es una pieza aparte: solo se dibuja la del trabajo en curso.
const blade = (pts, d) => { const g = new T.ExtrudeGeometry(new T.Shape(pts.map(([z, y]) => new T.Vector2(z, y))), { depth: d, bevelEnabled: false }); return g.translate(0, 0, -d / 2).rotateY(-Math.PI / 2); };
const shaft = (h, r, col, y0 = -0.16) => P(cyl(r, r * 1.15, h, 6), col, { p: [0, y0 + h / 2, 0] });
const spike = (k, y, len, w, col) => [P(cyl(w * 0.62, w, len * 0.55, 6), col, { p: [0, y - 0.01, k * len * 0.27], r: [k * (Math.PI / 2 + 0.12), 0, 0] }), P(cone(w * 0.62, len * 0.55, 6), col, { p: [0, y - 0.07, k * len * 0.78], r: [k * (Math.PI / 2 + 0.34), 0, 0] })];
const axeHead = (y, k) => blade([[-0.07, y - 0.055], [0.05, y - 0.05], [0.17 * k, y - 0.17 * k], [0.25 * k, y - 0.08 * k], [0.27 * k, y], [0.25 * k, y + 0.08 * k], [0.17 * k, y + 0.17 * k], [0.05, y + 0.05], [-0.07, y + 0.055]], 0.05);
const tools = {
  humanos: {
    wood: [shaft(0.7, 0.026, C.wood), P(axeHead(0.45, 1), C.steel)],
    amber: [shaft(0.74, 0.027, C.wood), P(box(0.075, 0.1, 0.11), C.iron, { p: [0, 0.5, 0] }), spike(1, 0.5, 0.36, 0.045, C.steel), spike(-1, 0.5, 0.36, 0.045, C.steel)],
    build: [shaft(0.48, 0.026, C.wood), P(box(0.13, 0.14, 0.3), C.iron, { p: [0, 0.32, 0.01] }), P(box(0.145, 0.155, 0.05), C.steel, { p: [0, 0.32, 0.16] })],
    fight: [shaft(1.05, 0.024, C.wood, -0.45), P(box(0.24, 0.035, 0.035), C.iron, { p: [0, 0.6, 0] }), [-1, 0, 1].map(k => P(cone(0.02, 0.28, 5), C.steel, { p: [k * 0.1, 0.75, 0] }))],
  },
  orcos: {
    wood: [shaft(0.72, 0.036, C.dark), P(axeHead(0.45, 1.15), C.slab), P(torus(0.05, 0.022, 6.3, 8), C.teal, { p: [0, 0.36, 0], r: [Math.PI / 2, 0, 0] })],
    amber: [shaft(0.78, 0.036, C.dark), P(ball(7), C.leather, { p: [0, 0.52, 0], s: [0.07, 0.08, 0.09] }), spike(1, 0.52, 0.42, 0.058, C.bone), spike(-1, 0.52, 0.34, 0.058, C.bone)],
    build: [shaft(0.5, 0.036, C.dark), P(cyl(0.11, 0.11, 0.34, 8), C.slab, { p: [0, 0.34, 0.01], r: [Math.PI / 2, 0, 0] }), P(torus(0.112, 0.022, 6.3, 10), C.leather, { p: [0, 0.34, 0.01] })],
  },
};
const toolArms = (f, at, hand, tilt) => Object.entries(tools[f]).map(([tool, geo]) => ({ role: 'arm', tool, at, geo: merge(geo).scale(1.25, 1.25, 1.25).rotateX(tilt).translate(...hand) }));

export const unitModels = {
  humanos: {
    worker: () => [
      { role: 'body', at: [0, 0, 0], geo: merge(man(C.cloth, { beard: C.hair, hat: [P(cyl(0.29, 0.31, 0.035, 14), C.hay, { p: [0, 0.96, 0] }), P(lathe([[0.17, 0], [0.15, 0.12], [0.02, 0.17]], 10), C.hay, { p: [0, 0.96, 0] }), P(torus(0.165, 0.02, 6.3, 12), C.wine, { p: [0, 0.99, 0], r: [Math.PI / 2, 0, 0] })], extra: [P(box(0.22, 0.26, 0.05), C.wine, { p: [0, 0.38, 0.17], r: [-0.12, 0, 0] }), move(manArm(C.cloth, -1), -0.22, 0.62, 0)] })) },
      ...pair(0.085, 0.28, 0, leg(C.leather, 0.24, 0.06, C.dark)),
      { role: 'arm', at: [0.22, 0.62, 0.02], geo: merge(manArm(C.cloth)) },
      ...toolArms('humanos', [0.22, 0.62, 0.02], [0.02, -0.15, 0.19], 0.45),
    ],
    melee: () => [
      { role: 'body', at: [0, 0, 0], geo: merge(man(C.wine, { beard: C.hair, hat: helmet(0.92, true), extra: [
        P(ball(9), C.steel, { p: [0, 0.6, 0.02], s: [0.2, 0.13, 0.17] }), [-1, 1].map(k => P(ball(7), C.steel, { p: [k * 0.21, 0.68, 0], s: [0.11, 0.08, 0.11] })),
        P(new T.CylinderGeometry(0.25, 0.25, 0.05, 6), C.wine2, { p: [-0.25, 0.5, 0.24], r: [Math.PI / 2, 0, 0], s: [0.9, 1, 1.25] }), P(new T.TorusGeometry(0.25, 0.026, 5, 6), C.gold, { p: [-0.25, 0.5, 0.265], r: [0, 0, Math.PI / 2], s: [1.25, 0.9, 1] }), P(new T.OctahedronGeometry(0.1), C.gold, { p: [-0.25, 0.5, 0.27], s: [0.8, 1.2, 0.4] }),
      ] })) },
      ...pair(0.095, 0.28, 0, leg(C.steel, 0.24, 0.07, C.iron)),
      { role: 'arm', at: [0.25, 0.63, 0.04], geo: merge([manArm(C.wine), P(box(0.055, 0.62, 0.025), C.steel, { p: [0.02, 0.18, 0.28], r: [0.3, 0, 0] }), P(box(0.2, 0.04, 0.05), C.gold, { p: [0.02, -0.11, 0.19], r: [0.3, 0, 0] })]) },
    ],
    ranged: () => [
      { role: 'body', at: [0, 0, 0], geo: merge(man('#55733f', { hat: [P(ball(9), C.wine, { p: [0, 0.9, -0.03], s: [0.19, 0.18, 0.18] }), P(cone(0.11, 0.26, 8), C.wine, { p: [0, 0.96, -0.2], r: [-1.9, 0, 0] })], extra: [P(cyl(0.07, 0.06, 0.36, 8), C.leather, { p: [0.09, 0.62, -0.2], r: [0.15, 0, -0.35] }), [0, 1, 2].map(i => P(cone(0.03, 0.1, 4), C.cloth, { p: [0.12 + i * 0.045, 0.84, -0.24 + (i % 2) * 0.04] })), P(lathe([[0.22, 0], [0.24, 0.04], [0.13, 0.14]], 10), C.wine, { p: [0, 0.6, 0] })] })) },
      ...pair(0.085, 0.28, 0, leg(C.leather, 0.24, 0.055, C.dark)),
      { role: 'arm', at: [-0.2, 0.62, 0.06], geo: merge([manArm('#55733f', -1), P(torus(0.36, 0.024, 2.5, 14), C.wood, { p: [0, -0.08, 0.02], r: [0, -Math.PI / 2, 0], s: 1 }).rotateX(-1.25).translate(0, 0.02, 0.05), P(cyl(0.008, 0.008, 0.66, 3), C.cloth, { p: [0, -0.02, 0.14] }), P(cyl(0.012, 0.012, 0.5, 4), C.log, { p: [0, -0.02, 0.3], r: [Math.PI / 2, 0, 0] }), P(cone(0.03, 0.08, 5), C.steel, { p: [0, -0.02, 0.58], r: [Math.PI / 2, 0, 0] })]) },
    ],
    rider: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(ball(11), C.horse, { p: [0, 0.62, -0.05], s: [0.24, 0.24, 0.5] }), P(cyl(0.11, 0.19, 0.46, 8), C.horse, { p: [0, 0.88, 0.42], r: [0.55, 0, 0] }), P(ball(9), C.horse, { p: [0, 1.08, 0.62], s: [0.11, 0.12, 0.22] }), P(ball(7), C.lime, { p: [0, 1.03, 0.78], s: [0.08, 0.08, 0.08] }),
        [-1, 1].map(k => P(cone(0.035, 0.12, 5), C.horse, { p: [k * 0.06, 1.22, 0.52] })), eyes(0.1, 1.11, 0.66, 0.02), [0, 1, 2, 3].map(i => P(ball(6), C.dark, { p: [0, 1.17 - i * 0.11, 0.44 - i * 0.07], s: [0.035, 0.09, 0.08] })), P(ball(7), C.dark, { p: [0, 0.55, -0.56], s: [0.06, 0.22, 0.08], r: [0.3, 0, 0] }),
        P(lathe([[0.3, 0], [0.27, 0.2], [0.22, 0.26]], 12), C.wine, { p: [0, 0.6, -0.06], s: [0.95, 1, 1.35] }), P(torus(0.29, 0.02, 6.3, 14), C.gold, { p: [0, 0.62, -0.06], r: [Math.PI / 2, 0, 0], s: [0.96, 1.36, 1] }),
        move(man(C.wine, { hat: helmet(0.92, true), extra: [P(ball(9), C.steel, { p: [0, 0.6, 0.02], s: [0.2, 0.14, 0.17] }), [-1, 1].map(k => P(ball(7), C.steel, { p: [k * 0.21, 0.68, 0], s: [0.11, 0.08, 0.11] }))] }), 0, 0.52, -0.08), [-1, 1].map(k => P(cyl(0.06, 0.05, 0.36, 6), C.steel, { p: [k * 0.27, 0.66, 0.04], r: [0.3, 0, k * 0.15] })),
      ]) },
      ...pair(0.14, 0.46, 0, [-0.32, 0.3].map(z => move(leg(C.horse, 0.4, 0.055, C.soot), 0, 0, z)).flat(9)),
      { role: 'arm', at: [0.25, 1.15, 0], geo: merge([manArm(C.wine), P(cyl(0.025, 0.035, 1.3, 6), C.log, { p: [0.02, -0.05, 0.45], r: [1.5, 0, 0] }), P(cone(0.055, 0.2, 6), C.steel, { p: [0.02, 0, 1.18], r: [1.5, 0, 0] }), P(box(0.02, 0.16, 0.26), C.gold, { p: [0.02, 0.05, 0.8] })]) },
    ],
    siege: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        [-1, 1].map(k => [P(box(0.09, 0.1, 1.35), C.wood, { p: [k * 0.3, 0.28, 0] }), P(box(0.08, 0.92, 0.09), C.wood, { p: [k * 0.3, 0.72, 0.2], r: [-0.42, 0, 0] }), P(box(0.08, 0.92, 0.09), C.wood, { p: [k * 0.3, 0.72, -0.16], r: [0.42, 0, 0] })]), [-0.55, 0, 0.55].map(z => P(box(0.62, 0.07, 0.09), C.wood, { p: [0, 0.3, z] })),
        P(cyl(0.05, 0.05, 0.74, 8), C.iron, { p: [0, 1.1, 0.02], r: [0, 0, Math.PI / 2] }), P(box(0.5, 0.2, 0.03), C.wine, { p: [0, 0.4, 0.69] }), P(box(0.5, 0.04, 0.035), C.gold, { p: [0, 0.32, 0.695] }),
      ]) },
      ...wheels(0.42, 0.24, [-0.45, 0.45]),
      { role: 'arm', at: [0, 1.1, 0.02], geo: merge([P(box(0.09, 0.09, 1.45), C.log, { p: [0, 0, -0.38] }), P(box(0.34, 0.34, 0.3), C.slab, { p: [0, -0.16, 0.36] }), P(box(0.36, 0.05, 0.32), C.iron, { p: [0, 0.02, 0.36] }), P(lathe([[0.02, 0], [0.13, 0.03], [0.17, 0.1]], 9), C.leather, { p: [0, 0.03, -1.05] }), P(ball(8), C.stone, { p: [0, 0.14, -1.05], s: 0.12 })]) },
    ],
  },
  orcos: {
    worker: () => [
      { role: 'body', at: [0, 0, 0], geo: merge(orc(C.hide2, { bulk: 0.88, hair: [P(torus(0.165, 0.03, 6.3, 12), C.teal, { p: [0, 0.96, 0.15], r: [Math.PI / 2 - 0.15, 0, 0] })], extra: [move(orcArm(-1), -0.3, 0.66, 0.02), P(box(0.14, 0.24, 0.05), C.teal, { p: [0, 0.32, 0.25] })] })) },
      ...pair(0.13, 0.27, 0, leg(C.orc2, 0.22, 0.085, C.leather)),
      { role: 'arm', at: [0.3, 0.66, 0.02], geo: merge(orcArm()) },
      ...toolArms('orcos', [0.3, 0.66, 0.02], [0.05, -0.28, 0.21], 0.45),
    ],
    melee: () => [
      { role: 'body', at: [0, 0, 0], geo: merge(orc(C.hide, { bulk: 1.12, hair: topknot, extra: [
        move(orcArm(-1), -0.37, 0.68, 0.03, 1.1), P(torus(0.27, 0.055, 6.3, 12), C.hide2, { p: [0, 0.75, 0], r: [Math.PI / 2 + 0.2, 0, 0], s: [1.15, 1, 1] }), [-2, -1, 0, 1, 2].map(i => P(cone(0.035, 0.13, 5), C.bone, { p: [i * 0.085, 0.63 - Math.abs(i) * -0.018, 0.255 - Math.abs(i) * 0.022], r: [Math.PI, 0, 0] })),
        P(box(0.16, 0.27, 0.05), C.teal, { p: [0, 0.31, 0.29] }), P(box(0.055, 0.1, 0.02), C.teal, { p: [0.09, 0.82, 0.375] }),
      ] })) },
      ...pair(0.16, 0.28, 0, leg(C.orc2, 0.22, 0.1, C.leather)),
      { role: 'arm', at: [0.38, 0.69, 0.03], geo: merge([move(orcArm(), 0, 0, 0, 1.1), pole(0.06, -0.42, 0.22, 0.74, 0.035, C.dark, [0.3, 0, 0]), P(cyl(0.12, 0.08, 0.34, 8), C.bone, { p: [0.06, 0.26, 0.4], r: [0.3, 0, 0] }), [0, 1, 2, 3].map(i => P(cone(0.035, 0.12, 5), C.tusk, { p: [0.06 + Math.sin(i * 1.57) * 0.14, 0.3, 0.41 + Math.cos(i * 1.57) * 0.14], r: [Math.cos(i * 1.57) * 1.5, 0, -Math.sin(i * 1.57) * 1.5] }))]) },
    ],
    ranged: () => [
      { role: 'body', at: [0, 0, 0], geo: merge(orc(C.teal, { bulk: 0.84, hair: [-1, 0, 1].map(k => P(ball(6), C.soot, { p: [k * 0.09, 0.98, 0.0], s: [0.05, 0.05, 0.14], r: [0.5, 0, 0] })), extra: [move(orcArm(-1), -0.28, 0.66, 0.02), P(box(0.07, 0.5, 0.03), C.leather, { p: [0, 0.6, 0.235], r: [-0.1, 0, 0.75] }), P(ball(8), C.hide2, { p: [-0.24, 0.38, 0.02], s: [0.1, 0.13, 0.13] }), [0, 1].map(i => P(ball(6), C.slab, { p: [-0.24, 0.5, -0.03 + i * 0.09], s: 0.05 }))] })) },
      ...pair(0.12, 0.27, 0, leg(C.orc2, 0.22, 0.075, C.leather)),
      { role: 'arm', at: [0.28, 0.7, 0.02], geo: merge([orcArm(), P(cyl(0.012, 0.012, 0.36, 4), C.leather, { p: [0.05, -0.12, 0.32], r: [1.2, 0, 0] }), P(cyl(0.012, 0.012, 0.36, 4), C.leather, { p: [0.09, -0.12, 0.32], r: [1.2, 0.1, 0] }), P(ball(7), C.ember, { p: [0.07, -0.05, 0.5], s: 0.085, g: 0.8 })]) },
    ],
    rider: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        P(ball(12), C.uro, { p: [0, 0.62, 0.12], s: [0.36, 0.37, 0.42] }), P(ball(10), C.uro, { p: [0, 0.55, -0.32], s: [0.27, 0.27, 0.36] }), P(ball(9), '#66493c', { p: [0, 0.6, 0.55], s: [0.21, 0.22, 0.24] }), P(ball(7), C.hide, { p: [0, 0.5, 0.75], s: [0.12, 0.1, 0.09] }),
        [-1, 1].map(k => move(tusk(0.34, 0.06, 1.7, C.bone, 8), 0, 0, 0).map(g => g.rotateZ(-Math.PI / 2 * 0.9).scale(k, 1, 1).translate(k * 0.15, 0.74, 0.55))), eyes(0.13, 0.67, 0.71, 0.028, C.flame, 0.8), P(cyl(0.02, 0.03, 0.4, 5), C.uro, { p: [0, 0.5, -0.7], r: [-0.35, 0, 0] }),
        P(lathe([[0.36, 0], [0.31, 0.2], [0.2, 0.26]], 12), C.hide, { p: [0, 0.68, -0.08], s: [1, 1, 1.05] }), P(torus(0.355, 0.028, 6.3, 14), C.teal, { p: [0, 0.7, -0.08], r: [Math.PI / 2, 0, 0] }),
        move(orc(C.hide2, { hair: topknot, extra: [move(orcArm(-1), -0.33, 0.68, 0.03)] }), 0, 0.58, -0.1, 0.94),
      ]) },
      ...pair(0.2, 0.36, 0, [-0.36, 0.22].map(z => move(leg(C.uro, 0.3, 0.085, C.soot), 0, 0, z)).flat(9)),
      { role: 'arm', at: [0.33, 1.22, -0.07], geo: merge([orcArm(), pole(0.05, -0.62, 0.22, 1.1, 0.032, C.dark, [0.35, 0, 0]), P(new T.CylinderGeometry(0.26, 0.26, 0.05, 10, 1, false, 0, Math.PI), C.bone, { p: [0.05, 0.36, 0.52], r: [0, 0, Math.PI / 2] }), P(torus(0.05, 0.02, 6.3, 8), C.teal, { p: [0.05, 0.18, 0.44], r: [Math.PI / 2, 0, 0] })]) },
    ],
    siege: () => [
      { role: 'body', at: [0, 0, 0], geo: merge([
        [-1, 1].map(k => [P(cyl(0.07, 0.07, 1.35, 7), C.dark, { p: [k * 0.32, 0.32, 0], r: [Math.PI / 2, 0, 0] }), move(tusk(0.62, 0.11, 1.35), k * 0.42, 0.3, 0.34, 1).map(g => k > 0 ? g.clone().translate(-0.42, 0, 0).scale(-1, 1, 1).translate(0.42, 0, 0) : g)]), [-0.5, 0.05, 0.5].map(z => P(cyl(0.05, 0.05, 0.72, 6), C.wood, { p: [0, 0.34, z], r: [0, 0, Math.PI / 2] })),
        P(ball(9), C.bone, { p: [0, 0.44, 0.72], s: [0.17, 0.16, 0.2] }), P(box(0.14, 0.06, 0.14), C.bone, { p: [0, 0.3, 0.82] }), eyes(0.07, 0.47, 0.88, 0.045, C.soot), P(cyl(0.055, 0.055, 0.7, 7), C.wood, { p: [0, 0.86, 0.2], r: [0, 0, Math.PI / 2] }), P(box(0.5, 0.26, 0.04), C.teal, { p: [0, 0.4, -0.66] }),
      ]) },
      ...wheels(0.46, 0.27, [-0.42, 0.42]),
      { role: 'arm', at: [0, 0.86, 0.2], geo: merge([P(cyl(0.05, 0.065, 1.2, 7), C.log, { p: [0, 0.1, -0.55], r: [Math.PI / 2 + 0.15, 0, 0] }), P(lathe([[0.02, 0], [0.16, 0.04], [0.21, 0.14]], 9), C.hide, { p: [0, 0.2, -1.1] }), P(ball(8), C.ember, { p: [0, 0.34, -1.1], s: 0.14, g: 0.9 })]) },
    ],
  },
};

// ---------------- edificios ----------------
const tower = (r, h, col = C.lime) => [
  P(lathe([[r * 1.15, 0], [r, h * 0.12], [r * 0.94, h * 0.82], [r * 1.2, h * 0.9], [r * 1.2, h]], 12), col), P(cone(r * 1.42, r * 1.9, 12), C.wine, { p: [0, h + r * 0.95, 0] }), P(torus(r * 1.22, r * 0.09, 6.3, 14), C.gold, { p: [0, h, 0], r: [Math.PI / 2, 0, 0] }), P(ball(6), C.gold, { p: [0, h + r * 1.95, 0], s: r * 0.16 }), glowWin(0, h * 0.62, r * 0.97, r * 0.36),
];
const slab = (w, d, col) => P(box(w, 0.1, d), col, { p: [0, 0.05, 0] });
const earth = r => P(lathe([[0, 0.1], [r * 0.94, 0.1], [r * 1.02, 0]], 18), '#96754f');
const logs = (x, z, ry = 0, n = 3) => move(Array.from({ length: n }, (_, r) => Array.from({ length: n - r }, (_, i) => P(cyl(0.11, 0.11, 0.95, 8), i % 2 ? C.log : C.wood, { p: [(i - (n - r - 1) / 2) * 0.23, 0.11 + r * 0.19, 0], r: [Math.PI / 2, 0, 0] }))), x, 0.1, z, 1, ry);
const house = (w, h, d, roof = C.wine, wall = C.cloth) => [P(box(w, h, d), wall, { p: [0, h / 2, 0] }), P(gable(w * 1.24, w * 0.62, d * 1.18), roof, { p: [0, h, 0] }), P(box(0.07, 0.07, d * 1.22), C.gold, { p: [0, h + w * 0.61, 0] }), [-1, 1].map(k => [P(box(0.06, h, 0.05), C.wood, { p: [k * w * 0.48, h / 2, d / 2 + 0.01] }), P(box(0.05, h, 0.05), C.wood, { p: [k * w * 0.48, h / 2, -d / 2] })]), P(box(w, 0.06, 0.05), C.wood, { p: [0, h * 0.97, d / 2 + 0.01] })];
// Tienda de pieles con costillas de colmillo
const yurt = (r, h, ribs = 8) => [
  P(lathe([[r, 0], [r * 0.98, h * 0.25], [r * 0.72, h * 0.58], [r * 0.3, h * 0.86], [r * 0.17, h * 0.92]], 16), C.hide), P(torus(r * 0.99, r * 0.05, 6.3, 20), C.teal, { p: [0, h * 0.24, 0], r: [Math.PI / 2, 0, 0] }), P(cyl(r * 0.2, r * 0.16, h * 0.08, 8), C.soot, { p: [0, h * 0.94, 0] }),
  around(ribs, i => move(tusk(r * 0.95, r * 0.085, 1.35, i % 2 ? C.bone : C.tusk, 9), 0, 0, 0).map(g => g.scale(1, h / r * 0.98, 1).translate(-r * 1.02, 0, 0))), around(5, () => P(cyl(r * 0.03, r * 0.035, h * 0.36, 5), C.dark, { p: [0, h * 1.02, r * 0.1], r: [0.35, 0, 0] })),
];
const flap = (z, w, h) => [P(cone(w, h, 3), C.soot, { p: [0, h / 2, z], r: [-0.25, Math.PI, 0], s: [1, 1, 0.3] }), [-1, 1].map(k => P(box(w * 0.3, h * 0.9, 0.05), C.teal, { p: [k * w * 0.75, h * 0.42, z + 0.03], r: [-0.25, 0, k * 0.3] }))];
const fire = (x, z, s = 1, y = 0) => [Array.from({ length: 6 }, (_, i) => P(new T.DodecahedronGeometry(0.09 * s), C.slab, { p: [x + Math.cos(i * 1.05) * 0.2 * s, y + 0.06, z + Math.sin(i * 1.05) * 0.2 * s] })), P(cone(0.13 * s, 0.42 * s, 7), C.ember, { p: [x, y + 0.24 * s, z], g: 1 }), P(cone(0.075 * s, 0.3 * s, 6), C.flame, { p: [x + 0.03, y + 0.22 * s, z + 0.06 * s], g: 1.2 })];
const fence = (hx, hz, col, tip) => [-1, 1].flatMap(k => [P(box(hx * 2, 0.045, 0.04), col, { p: [0, 0.27, k * hz] }), P(box(0.04, 0.045, hz * 2), col, { p: [k * hx, 0.27, 0] }), ...[-1, -0.33, 0.33, 1].flatMap(t => [pole(t * hx, 0.08, k * hz, 0.34, 0.035, tip), pole(k * hx, 0.08, t * hz, 0.34, 0.035, tip)])]);

export const buildingModels = {
  humanos: {
    hq: () => [
      slab(3.7, 3.7, C.stone), P(box(2.5, 1.0, 2.5), C.lime, { p: [0, 0.6, 0] }), P(box(2.66, 0.12, 2.66), C.stone, { p: [0, 1.12, 0] }), [-1, 1].flatMap(k => [-0.9, -0.45, 0, 0.45, 0.9].flatMap(t => [P(box(0.22, 0.18, 0.14), C.lime, { p: [t, 1.26, k * 1.25] }), P(box(0.14, 0.18, 0.22), C.lime, { p: [k * 1.25, 1.26, t] })])),
      [-1, 1].flatMap(x => [-1, 1].map(z => move(tower(0.36, z > 0 ? 1.55 : 1.8), x * 1.32, 0.08, z * 1.32))), move(tower(0.66, 2.25), 0, 0.3, -0.2),
      door(0.62, 0.5, 1.28, 0, 0.1), P(torus(0.34, 0.06, Math.PI, 12), C.stone, { p: [0, 0.6, 1.3] }), [-1, 1].map(k => [P(box(0.26, 0.62, 0.04), C.wine, { p: [k * 0.68, 0.72, 1.28] }), P(new T.OctahedronGeometry(0.09), C.gold, { p: [k * 0.68, 0.78, 1.31], s: [0.8, 1.3, 0.4] })]), P(box(0.7, 0.05, 0.6), C.slab, { p: [0, 0.1, 1.6] }),
    ],
    house: () => [
      slab(2.7, 2.7, '#a5805c'), move(house(0.95, 0.62, 1.15), -0.68, 0.08, -0.55), move(door(0.24, 0.26, 0.6), -0.68, 0.08, -0.55), move([glowWin(0.3, 0.38, 0.6)], -0.68, 0.08, -0.55),
      Array.from({ length: 5 }, (_, i) => Array.from({ length: 9 }, (_, j) => P(cone(0.075, 0.42, 5), (i + j) % 3 ? C.hay : '#c99a38', { p: [0.12 + i * 0.25, 0.3, -1.05 + j * 0.17], r: [((i * 7 + j * 3) % 5 - 2) * 0.06, 0, 0.08] }))),
      [0, 1].map(i => P(cyl(0.2, 0.2, 0.34, 12), C.hay, { p: [0.85 - i * 0.48, 0.29, 0.95], r: [0, 0, Math.PI / 2] })), move(fence(1.28, 1.28, C.wood, C.log), 0, 0, 0), P(lathe([[0.2, 0], [0.2, 0.3], [0.17, 0.3], [0.17, 0.12], [0, 0.12]], 10), C.stone, { p: [-0.6, 0.1, 0.8] }),
    ],
    depot: () => [
      slab(1.85, 1.85, '#a5805c'), [-1, 1].flatMap(x => [-0.7, 0.1].map(z => pole(x * 0.72, 0.08, z, 0.85, 0.055))), P(gable(1.8, 0.5, 1.15), C.wine, { p: [0, 0.92, -0.3] }), P(box(0.07, 0.07, 1.2), C.gold, { p: [0, 1.41, -0.3] }), P(box(0.5, 0.36, 1.0), C.wood, { p: [-0.35, 0.26, -0.25] }),
      P(cyl(0.34, 0.34, 0.035, 18), C.steel, { p: [-0.35, 0.5, -0.05], r: [0, 0, Math.PI / 2] }), Array.from({ length: 10 }, (_, i) => P(cone(0.04, 0.1, 4), C.steel, { p: [-0.35, 0.5 + Math.cos(i * 0.628) * 0.36, -0.05 + Math.sin(i * 0.628) * 0.36], r: [i * 0.628, 0, 0] })), logs(0.45, 0.35, 0.15), [0, 1, 2].map(i => P(box(0.26, 0.05, 0.9), C.log, { p: [-0.5, 0.13 + i * 0.06, 0.55], r: [0, 0.1 * i, 0] })),
    ],
    barracks: () => [
      slab(2.75, 2.75, C.stone), move(house(1.35, 0.95, 1.9, C.wine, C.lime), 0, 0.08, -0.25), move(tower(0.32, 1.45), -0.95, 0.08, 0.6), move(tower(0.32, 1.45), 0.95, 0.08, 0.6), door(0.42, 0.42, 0.72, 0, 0.08),
      P(new T.CylinderGeometry(0.26, 0.26, 0.06, 6), C.wine2, { p: [0, 1.25, 0.9], r: [Math.PI / 2, 0, 0], s: [0.85, 1, 1.2] }), [-1, 1].map(k => P(box(0.05, 0.75, 0.03), C.steel, { p: [0, 1.25, 0.94], r: [0, 0, k * 0.75] })),
      [pole(0.5, 0.08, 1.12, 0.55, 0.04), P(cyl(0.12, 0.1, 0.3, 8), C.hay, { p: [0.5, 0.5, 1.12] }), P(box(0.42, 0.05, 0.05), C.wood, { p: [0.5, 0.55, 1.12] }), P(ball(7), C.hay, { p: [0.5, 0.74, 1.12], s: 0.09 })], [0, 1, 2].map(i => pole(-0.62 + i * 0.13, 0.08, 1.12, 0.7, 0.018, C.steel, [0.12, 0, 0])),
    ],
    forge: () => [
      slab(2.7, 2.7, C.stone), P(box(1.7, 0.85, 1.4), C.stone, { p: [-0.25, 0.5, -0.4] }), P(gable(2.05, 0.7, 1.65), C.wine, { p: [-0.25, 0.92, -0.4] }), P(cyl(0.27, 0.42, 2.2, 8), C.slab, { p: [0.92, 1.15, -0.65] }), P(torus(0.29, 0.06, 6.3, 12), C.stone, { p: [0.92, 2.22, -0.65], r: [Math.PI / 2, 0, 0] }), P(ball(7), C.ember, { p: [0.92, 2.24, -0.65], s: [0.2, 0.08, 0.2], g: 1 }),
      door(0.62, 0.28, 0.32, -0.25, 0.1, C.soot), P(box(0.5, 0.3, 0.06), C.ember, { p: [-0.25, 0.26, 0.34], g: 1 }), P(cyl(0.16, 0.2, 0.26, 8), C.wood, { p: [-0.55, 0.23, 0.95] }), P(box(0.44, 0.13, 0.18), C.iron, { p: [-0.55, 0.42, 0.95] }), P(cone(0.09, 0.2, 6), C.iron, { p: [-0.83, 0.43, 0.95], r: [0, 0, Math.PI / 2] }),
      [[0.45, 0], [0.75, 0], [0.6, 1]].map(([x, l]) => P(box(0.26, 0.12, 0.5), C.steel, { p: [x, 0.17 + l * 0.13, 0.85] })),
    ],
    tower: () => [slab(1.6, 1.6, C.stone), move(tower(0.52, 2.1), 0, 0.08, 0), door(0.26, 0.34, 0.57, 0, 0.08), around(6, () => P(box(0.17, 0.17, 0.12), C.lime, { p: [0, 2.24, 0.62] })), P(ball(8), C.flame, { p: [0, 1.75, 0.5], s: [0.14, 0.18, 0.1], g: 1 }), move(banner(0, 0, 0, C.wine, C.gold, 0.8), 0.5, 1.95, 0.3)],
  },
  orcos: {
    hq: () => [earth(1.95), move(yurt(1.45, 2.3, 10), 0, 0.08, -0.1), move(flap(1.36, 0.42, 1.0), 0, 0.1, 0), move(yurt(0.55, 0.95, 6), -1.3, 0.08, 0.95), fire(1.05, 1.35, 1.25, 0.06), move(tusk(1.5, 0.17, 1.15), 0.55, 0.1, 1.55).map(g => g.clone()), move(tusk(1.5, 0.17, 1.15), 0.55, 0.1, -1.55).map(g => g.clone().scale(-1, 1, -1)), move(banner(0, 0, 0, C.teal, C.bone, 1.3), 1.45, 0.05, 0.1)],
    house: () => [
      earth(1.45), move(yurt(0.55, 0.95, 7), -0.68, 0.06, -0.6), move(flap(0.52, 0.17, 0.42), -0.68, 0.06, -0.6), move(fence(0.8, 0.78, C.dark, C.bone), 0.42, 0.02, 0.4), P(box(0.62, 0.13, 0.2), C.wood, { p: [0.5, 0.17, -0.12] }), P(box(0.54, 0.04, 0.13), C.hay, { p: [0.5, 0.24, -0.12] }),
      [[0.1, 0.35, 0.6], [0.75, 0.45, -0.9], [0.4, 0.88, 2.4]].map(([x, z, a]) => move([P(ball(9), C.pig, { p: [0, 0.2, 0], s: [0.15, 0.15, 0.23] }), P(ball(7), C.pig, { p: [0, 0.23, 0.22], s: 0.1 }), P(cyl(0.045, 0.045, 0.06, 7), '#b86d66', { p: [0, 0.21, 0.32], r: [Math.PI / 2, 0, 0] }), [-1, 1].flatMap(k => [P(cone(0.035, 0.08, 4), '#b86d66', { p: [k * 0.06, 0.33, 0.2] }), P(cyl(0.03, 0.03, 0.1, 5), '#b86d66', { p: [k * 0.08, 0.06, 0.1] }), P(cyl(0.03, 0.03, 0.1, 5), '#b86d66', { p: [k * 0.08, 0.06, -0.1] })])], x, 0.08, z, 1, a)),
      [pole(-1.05, 0.05, 0.4, 0.75, 0.03, C.dark), pole(-0.45, 0.05, 0.75, 0.75, 0.03, C.dark), P(cyl(0.02, 0.02, 0.72, 4), C.dark, { p: [-0.75, 0.76, 0.575], r: [Math.PI / 2, 0, 1.04] }), [0, 1, 2].map(i => P(ball(6), '#a4483a', { p: [-0.93 + i * 0.18, 0.6, 0.47 + i * 0.105], s: [0.06, 0.12, 0.05] }))],
    ],
    depot: () => [earth(0.98), logs(-0.35, -0.3, 0, 4), [-1, 1].map(k => move(tusk(0.95, 0.12, 1.4), 0, 0, 0).map(g => g.scale(-k, 1, 1).translate(k * 0.86, 0.05, -0.7))), P(cyl(0.24, 0.28, 0.3, 10), C.log, { p: [0.45, 0.24, 0.4] }), P(cyl(0.21, 0.21, 0.02, 10), C.hay, { p: [0.45, 0.4, 0.4] }), pole(0.5, 0.36, 0.42, 0.55, 0.025, C.dark, [0, 0, -0.5]), P(new T.CylinderGeometry(0.2, 0.2, 0.04, 9, 1, false, 0, Math.PI), C.steel, { p: [0.5, 0.48, 0.42], r: [Math.PI / 2, 0, 1.1] }), P(box(1.5, 0.035, 0.75), C.hide, { p: [0, 1.0, -0.66], r: [0.28, 0, 0] }), P(box(1.52, 0.04, 0.08), C.teal, { p: [0, 0.9, -0.3], r: [0.28, 0, 0] })],
    barracks: () => [
      earth(1.45), P(cyl(0.98, 0.98, 0.03, 20), '#d8b27c', { p: [0, 0.12, 0.05] }), around(20, i => i === 0 || i === 1 || i === 19 ? [] : [P(cyl(0.085, 0.095, 0.72 + (i % 3) * 0.1, 6), i % 2 ? C.wood : C.dark, { p: [0, 0.42, 1.22] }), P(cone(0.085, 0.2, 6), C.bone, { p: [0, 0.88 + (i % 3) * 0.05, 1.22] })]).flat(9),
      [-1, 1].map(k => move(tusk(1.15, 0.13, 1.45), 0, 0, 0).map(g => g.scale(-k, 1, 1).translate(k * 0.62, 0.08, 1.2))), move(yurt(0.6, 1.15, 6), 0, 0.08, -0.72), [P(cyl(0.24, 0.18, 0.34, 10), C.leather, { p: [0.62, 0.27, 0.1] }), P(cyl(0.235, 0.235, 0.03, 10), C.bone, { p: [0.62, 0.45, 0.1] })], P(ball(9), C.bone, { p: [0, 1.32, 1.14], s: [0.19, 0.18, 0.18] }), eyes(0.07, 1.33, 1.29, 0.045, C.soot), move(banner(0, 0, 0, C.teal, C.bone, 1.1), -1.15, 0.05, 0.75), fire(-0.45, 0.35, 0.8, 0.1),
    ],
    forge: () => [
      earth(1.42), [[0, 0.5, -0.35, 0.95], [-0.62, 0.35, 0.05, 0.62], [0.62, 0.4, -0.1, 0.66], [0.05, 1.15, -0.4, 0.66], [-0.05, 1.6, -0.42, 0.42]].map(([x, y, z, s], i) => P(new T.DodecahedronGeometry(s), i % 2 ? '#6d665f' : '#5b554f', { p: [x, y, z], r: [i, i * 2, 0], s: [1, 0.85, 0.9] })),
      P(cyl(0.24, 0.3, 0.2, 9), C.soot, { p: [-0.05, 1.98, -0.42] }), P(ball(8), C.ember, { p: [-0.05, 2.07, -0.42], s: [0.21, 0.1, 0.21], g: 1.1 }), P(ball(9), C.soot, { p: [0, 0.42, 0.42], s: [0.38, 0.34, 0.14] }), P(ball(9), C.ember, { p: [0, 0.4, 0.5], s: [0.28, 0.25, 0.1], g: 1.1 }), P(box(0.18, 0.04, 0.7), C.ember, { p: [0, 0.13, 0.85], g: 0.9 }),
      [-1, 1].map(k => move(tusk(0.8, 0.11, 1.3), 0, 0, 0).map(g => g.scale(-k, 1, 1).translate(k * 0.72, 0.08, 0.55))), P(lathe([[0.02, 0], [0.24, 0.1], [0.28, 0.3], [0.05, 0.45]], 9), C.leather, { p: [0.85, 0.1, 0.72] }), [[-0.85, 0], [-0.62, 0], [-0.73, 1]].map(([x, l]) => P(box(0.2, 0.12, 0.4), C.steel, { p: [x, 0.15 + l * 0.13, 0.95] })),
    ],
    tower: () => [earth(0.88), [-1, 1].flatMap(x => [-1, 1].map(z => P(cyl(0.06, 0.08, 2.0, 6), C.dark, { p: [x * 0.42, 1.05, z * 0.42], r: [z * -0.13, 0, x * 0.13] }))), [0.55, 1.15].map(y => [P(box(0.95, 0.06, 0.05), C.wood, { p: [0, y, 0.5 - y * 0.1], r: [0, 0, 0.3] }), P(box(0.05, 0.06, 0.95), C.wood, { p: [0.5 - y * 0.1, y, 0], r: [0.3, 0, 0] })]), P(cyl(0.62, 0.55, 0.12, 10), C.wood, { p: [0, 2.0, 0] }), around(8, () => P(cone(0.07, 0.38, 5), C.bone, { p: [0, 2.2, 0.58], r: [0.3, 0, 0] })), fire(0, 0, 1.3, 2.05), around(3, () => pole(0, 2.05, -0.45, 0.85, 0.035, C.dark)), P(cone(0.72, 0.42, 9), C.hide, { p: [0, 3.08, 0] }), P(torus(0.68, 0.035, 6.3, 14), C.teal, { p: [0, 2.9, 0], r: [Math.PI / 2, 0, 0] })],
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
    [[-0.2, 0.75, 0, 0.34, 0.95, 0.15], [0.25, 0.6, -0.15, 0.25, 0.75, -0.4], [-0.55, 0.5, 0.2, 0.2, 0.6, 0.6], [0.5, 0.42, 0.42, 0.2, 0.5, -0.5], [0.05, 0.4, 0.5, 0.17, 0.42, 0.1]].map(([x, y, z, w, h, r]) => P(new T.DodecahedronGeometry(1), C.ore, { p: [x, y * 0.92, z * 1.1], s: [w * 0.6, h * 0.36, w * 0.6], r: [z * 0.6, 0.4, r], g: 0.3 })),
  ]),
  log: () => merge([P(cyl(0.08, 0.08, 0.55, 7), C.log, { r: [0, 0, Math.PI / 2] }), P(cyl(0.07, 0.07, 0.5, 7), C.wood, { p: [0, 0.12, 0.04], r: [0, 0.15, Math.PI / 2] })]),
  gem: () => merge([[0, 0, 0, 0.15], [0.15, -0.03, 0.05, 0.1], [-0.13, -0.03, 0.07, 0.11]].map(([x, y, z, r], i) => P(new T.DodecahedronGeometry(r), C.ore, { p: [x, y, z], r: [i, i, 0], g: 0.25 }))),
  food: () => merge([P(ball(12), '#c98a3c', { s: [0.24, 0.13, 0.15] }), [-1, 0, 1].map(i => P(ball(7), '#f6dfae', { p: [i * 0.11, 0.1 - Math.abs(i) * 0.025, 0.02], s: [0.022, 0.03, 0.1], r: [0, 0.5, 0] }))]),
  ingot: () => merge([[-0.13, 0, 0], [0.13, 0, 0], [0, 0.13, 0]].map(([x, y, z], i) => P(box(0.22, 0.11, 0.42), i > 1 ? '#e6eef3' : C.steel, { p: [x, y, z] }))),
  scaffold: () => merge([[-1, 1].flatMap(x => [-1, 1].map(z => P(cyl(0.035, 0.045, 1.5, 5), C.log, { p: [x * 0.46, 0.7, z * 0.46] }))), [0.5, 1.05].flatMap(y => [P(box(0.98, 0.035, 0.035), C.wood, { p: [0, y, 0.46] }), P(box(0.98, 0.035, 0.035), C.wood, { p: [0, y, -0.46] }), P(box(0.035, 0.035, 0.98), C.wood, { p: [0.46, y, 0] }), P(box(0.035, 0.035, 0.98), C.wood, { p: [-0.46, y, 0] })])]),
  flag: () => merge([P(cyl(0.03, 0.03, 1.1, 5), C.bone, { p: [0, 0.55, 0] }), P(new T.ConeGeometry(0.2, 0.5, 3), '#ffd15a', { p: [0.24, 0.95, 0], r: [0, 0, -Math.PI / 2], s: [1, 1, 0.25], g: 0.4 })]),
  bead: () => merge([P(ball(8), '#ffffff', { s: 0.1, g: 0.6 })]),
};
