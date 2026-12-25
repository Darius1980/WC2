// Generación de mapas: siempre simétricos (giro de 180°) para que sean justos.
import { N } from './data.js';

export const GRASS = 0, WATER = 1, ROCK = 2, SAND = 3;
export const idx = (x, y) => y * N + x;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function noise2(seed) {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const s = t => t * t * (3 - 2 * t);
  const at = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = s(x - xi), v = s(y - yi);
    const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u;
    const b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
  return (x, y) => at(x, y) * 0.65 + at(x * 2.1 + 9, y * 2.1 + 4) * 0.35;
}

export const KINDS = ['vado', 'lagunas', 'espesura', 'riscos', 'pradera'];

// kind: tipo de terreno, o 'portada' para el del menú. Con la misma semilla sale siempre el mismo mapa.
export function makeMap(kind, seed) {
  for (let s = seed; ; s++) {
    const m = tryMap(kind, s);
    if (connected(m)) return m;
  }
}

// Todo se dibuja respecto al centro con dos ejes: `al` va de una base a la otra y `ac` lo cruza.
// Las curvas son impares, así que al girar el mapa 180° queda igual para los dos bandos.
function tryMap(kind, seed) {
  const R = rng(seed), nf = noise2(seed & 0xffff), nr = noise2((seed & 0xffff) + 77), menu = kind === 'portada';
  const rnd = (a, b) => a + R() * (b - a), int = (a, b) => Math.floor(rnd(a, b + 1)), sign = () => (R() < 0.5 ? -1 : 1);
  const terr = new Array(N * N).fill(GRASS), wood = new Array(N * N).fill(0), veins = [];
  const c = (N - 1) / 2;

  // La base puede caer en cualquier esquina o a media altura de cualquier lado
  let S = [int(11, 13), R() < 0.55 ? int(48, 52) : int(33, 47)];
  if (R() < 0.5) S = [S[0], N - 1 - S[1]];
  if (R() < 0.5) S = [S[1], S[0]];
  if (R() < 0.5) S = [N - 1 - S[0], N - 1 - S[1]];
  if (menu) S = [11, N - 12];
  const E = [N - 1 - S[0], N - 1 - S[1]], [sx, sy] = S;
  const D = Math.hypot(c - sx, c - sy), ux = (c - sx) / D, uy = (c - sy) / D;
  const A1 = menu ? 3.5 : rnd(1.5, 5.5) * sign(), F1 = menu ? 0.155 : rnd(0.09, 0.19), A2 = menu ? 0 : rnd(0, 2.5) * sign(), F2 = rnd(0.22, 0.36);
  const bend = t => A1 * Math.sin(t * F1) + A2 * Math.sin(t * F2);

  const base = (x, y) => Math.min(Math.hypot(x - sx, y - sy), Math.hypot(x - E[0], y - E[1]));
  // Vetas: una junto a la base y las demás a distancia creciente, en direcciones al azar
  const spots = [], put = (x, y, n, gap) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 3 || y < 3 || x > N - 5 || y > N - 5) return false;
    const mx = N - 2 - x, my = N - 2 - y;
    if (Math.hypot(x - mx, y - my) < 7) return false;
    if (Math.abs(x + 1 - sx) < 5 && Math.abs(y + 1 - sy) < 8 && Math.hypot(x + 1 - sx, y + 1 - sy) < 8.5) return false;       // sin tapar la salida
    if (spots.some(([a, b]) => Math.min(Math.hypot(x - a, y - b), Math.hypot(mx - a, my - b)) < gap)) return false;
    spots.push([x, y, n]); return true;
  };
  const ring = (r0, r1, n, gap) => { for (let k = 0; k < 60; k++) { const a = rnd(0, 6.2832), r = rnd(r0, r1), x = sx + Math.cos(a) * r, y = sy + Math.sin(a) * r; if (Math.hypot(x - E[0], y - E[1]) > r + 6 && put(x - 1, y - 1, n, gap)) return true; } return false; };
  let good = ring(7, 7.8, 4500, 0) && ring(14, 17.5, 3500, 9) && ring(18, 24, 3500, 9);
  if (kind !== 'vado' && !menu && R() < 0.8) ring(20, 30, 3000, 8);

  const river = kind === 'vado' || menu, wide = menu ? 2.8 : rnd(2, 3.4);
  const fords = menu ? [0, 24] : [[0], [0, rnd(16, 24)], [rnd(8, 15)], [rnd(6, 11), rnd(20, 26)]][int(0, 3)], fw = menu ? 3.4 : rnd(2.6, 4);
  const lakes = [];
  if (kind === 'lagunas' || (!river && !menu && R() < 0.25)) {
    if (R() < 0.6) lakes.push([c, c, rnd(3, 6.5)]);
    for (let k = kind === 'lagunas' ? int(2, 4) : 1, t = 0; k > 0 && t < 60; t++) {
      const x = rnd(5, N - 6), y = rnd(5, N - 6), r = rnd(3, 6);
      if (base(x, y) < r + 11 || lakes.some(([a, b, q]) => Math.hypot(a - x, b - y) < r + q + 3)) continue;
      lakes.push([x, y, r], [N - 1 - x, N - 1 - y, r]); k--;
    }
  }
  const walls = [];                                        // riscos: cordilleras con pasos
  if (kind === 'riscos') for (let k = int(2, 3), i = 0; i < k; i++) { const o = i ? rnd(8, 15) : 0; walls.push({ o, gap: rnd(-20, 20), g2: rnd(-24, 24), w: rnd(1, 1.8) }); }
  const pass = rnd(2.6, 4);
  const dense = { vado: 0.6, lagunas: 0.63, espesura: 0.4, riscos: 0.62, pradera: 0.7, portada: 0.6 }[kind] + (menu ? 0 : rnd(-0.03, 0.03)), grain = menu ? 0.16 : rnd(0.11, 0.2);
  const side = rnd(13, 21), tw = rnd(2.4, 4), ga = Math.atan2(sy - c, sx - c) + (menu ? 0 : rnd(-0.6, 0.6));
  // bosque asegurado a la espalda de cada base
  const grove = [sx + Math.cos(ga) * 9.5, sy + Math.sin(ga) * 9.5], G2 = ga + rnd(1.1, 1.7) * sign(), grove2 = [sx + Math.cos(G2) * 11.5, sy + Math.sin(G2) * 11.5];

  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y);
    if (i >= (N * N) / 2) continue;
    const mx = N - 1 - x, my = N - 1 - y, ds = base(x, y), edge = Math.min(x, y, mx, my);
    const al = (x - c) * ux + (y - c) * uy, ac = (y - c) * ux - (x - c) * uy;
    let t = GRASS, w = 0;
    if (river) {
      const d = Math.abs(al - bend(ac));
      if (ds > 9) { if (d < wide) t = fords.some(f => Math.abs(Math.abs(ac) - f) < fw) ? SAND : WATER; else if (d < wide + 1.2) t = SAND; }
    }
    if (t === GRASS && lakes.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + (nf(x * 0.4, y * 0.4) - 0.5) * 3)) t = WATER;
    if (t === GRASS) {
      const f = nf(x * grain, y * grain);
      if (f > dense || edge < 1 + nf(x * 0.5, y * 0.5) * 2.4) w = 60;
      if (kind === 'espesura' && edge > 2) {               // sendas entre la espesura
        const road = Math.abs(ac - bend(al)) < tw || Math.abs(Math.abs(ac) - side) < 2.6 && Math.abs(al) < D || Math.abs(Math.abs(al) - D * 0.8) < 2.6 || Math.abs(al) < 2.4;
        if (road) w = 0;
      }
      for (const q of walls) for (const k of q.o ? [1, -1] : [1]) {
        const d = Math.abs(al * k - q.o - bend(ac * k) * 0.8), z = ac * k;
        if (d < q.w + nr(x * 0.3, y * 0.3) * 1.2 && ds > 11) { if (q.o ? Math.abs(z - q.gap) > pass && Math.abs(z - q.g2) > pass : Math.abs(Math.abs(z) - Math.abs(q.gap)) > pass) { t = ROCK; w = 0; } else w = 0; }
      }
      if (ds < 8.5 && t === GRASS) w = 0;
      const near = (X, Y) => ds > 6.5 && (Math.hypot(X - grove[0], Y - grove[1]) < 4.2 + nf(X, Y) || Math.hypot(X - grove2[0], Y - grove2[1]) < 2.8 + nf(Y, X));
      if (t === GRASS && (near(x, y) || near(mx, my))) w = 60;
      if (t === GRASS && !w && ds > 11 && nr(x * 0.33, y * 0.33) > 0.79) t = ROCK;
    }
    terr[i] = terr[idx(mx, my)] = t;
    wood[i] = wood[idx(mx, my)] = w;
  }
  for (const [x, y, n] of spots) for (const [a, b] of [[x, y], [N - 2 - x, N - 2 - y]]) {
    for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) {
      const X = a + i, Y = b + j;
      if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      wood[idx(X, Y)] = 0;
      if (terr[idx(X, Y)] !== SAND) terr[idx(X, Y)] = GRASS;
    }
    veins.push([a, b, n]);
  }
  return { terr, wood, veins, seed, start: [S, E], good };
}

function connected({ terr, wood, veins, start: START, good }) {
  if (!good) return false;
  const seen = new Uint8Array(N * N), q = [START[0]];
  seen[idx(...START[0])] = 1;
  while (q.length) {
    const [x, y] = q.pop();
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const i = idx(a, b);
      if (seen[i] || wood[i] || terr[i] === WATER || terr[i] === ROCK) continue;
      seen[i] = 1; q.push([a, b]);
    }
  }
  return seen[idx(...START[1])] && veins.every(([x, y]) => seen[idx(x, y)]);
}
