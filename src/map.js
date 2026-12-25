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

export const START = [[11, N - 12], [N - 12, 11]];   // centro aproximado de cada base

export function makeMap(kind, seed) {
  for (let s = seed; ; s++) {
    const m = tryMap(kind, s);
    if (connected(m)) return m;
  }
}

function tryMap(kind, seed) {
  const R = rng(seed), nf = noise2(seed & 0xffff), nr = noise2((seed & 0xffff) + 77);
  const terr = new Array(N * N).fill(GRASS), wood = new Array(N * N).fill(0), veins = [];
  const c = (N - 1) / 2, [sx, sy] = START[0];
  const lakes = kind === 'lagunas'
    ? [[c, c, 5.5], [15 + R() * 5, 21 + R() * 4, 4.5], [30 + R() * 4, 51 + R() * 4, 4.5], [7, 7, 5]]
    : kind === 'espesura' ? [[c, c, 3.4]] : [];
  const inLake = (x, y) => lakes.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + (nf(x * 0.4, y * 0.4) - 0.5) * 3);
  const onTrail = (x, y) => {
    const d = Math.abs(x + y - 2 * c), k = x - y;                  // eje entre las dos bases
    const w = Math.sin((x - y) * 0.13) * 6;
    return Math.abs(x + y - 2 * c - w) < 4 || (d > 26 && d < 32) || Math.abs(k) < 4;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (idx(x, y) >= (N * N) / 2) continue;
    const i = idx(x, y), mx = N - 1 - x, my = N - 1 - y;
    const ds = Math.min(Math.hypot(x - sx, y - sy), Math.hypot(mx - sx, my - sy));
    const edge = Math.min(x, y, mx, my);
    let t = GRASS, w = 0;
    if (kind === 'vado') {
      const along = x + y - 2 * c, d = Math.abs(x - y + Math.sin(along * 0.11) * 5);
      const ford = Math.abs(along) < 5 || Math.abs(Math.abs(along) - 34) < 4;
      if (d < 4) t = ford ? SAND : WATER; else if (d < 5.6) t = SAND;
    } else if (inLake(x, y) || inLake(mx, my)) t = WATER;
    if (t === GRASS) {
      const f = nf(x * 0.16, y * 0.16);
      const dense = kind === 'espesura' ? 0.4 : kind === 'vado' ? 0.6 : 0.64;
      if (f > dense || edge < 1 + nf(x * 0.5, y * 0.5) * 2.4) w = 60;
      if (kind === 'espesura' && edge > 2 && onTrail(x, y)) w = 0;
      if (ds < 8.5) w = 0;
      // bosque garantizado detrás de cada base
      const near = p => { const [a, b] = p; return a < 5.5 + nf(a, b) * 1.5 && b > sy - 9 && b < sy + 3 || b > N - 6 - nf(b, a) && a > sx - 4 && a < sx + 9; };
      if (near([x, y]) || near([mx, my])) w = 60;
      if (!w && ds > 11 && nr(x * 0.33, y * 0.33) > 0.79) t = ROCK;
    }
    terr[i] = terr[idx(mx, my)] = t;
    wood[i] = wood[idx(mx, my)] = w;
  }
  const spots = [[sx - 5, sy + 4, 4500], [sx + 10, sy - 13, 3500], [sx + 17, sy + 3, 3500]];
  if (kind !== 'vado') spots.push([24, 24, 3000]);
  for (const [x, y, n] of spots) for (const [a, b] of [[x, y], [N - 2 - x, N - 2 - y]]) {
    for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) {
      const X = a + i, Y = b + j;
      if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
      wood[idx(X, Y)] = 0;
      if (terr[idx(X, Y)] !== SAND) terr[idx(X, Y)] = GRASS;
    }
    veins.push([a, b, n]);
  }
  return { terr, wood, veins, seed };
}

function connected({ terr, wood, veins }) {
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
