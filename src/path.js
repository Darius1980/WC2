// A* sobre la rejilla, con atajo en línea recta cuando el camino está libre.
import { N } from './data.js';

const g = new Float32Array(N * N), from = new Int32Array(N * N), stamp = new Uint32Array(N * N), closed = new Uint32Array(N * N);
let run = 0;
const heapI = [], heapF = [];

function push(i, f) {
  let k = heapI.length;
  heapI.push(i); heapF.push(f);
  while (k) {
    const p = (k - 1) >> 1;
    if (heapF[p] <= f) break;
    heapI[k] = heapI[p]; heapF[k] = heapF[p]; k = p;
  }
  heapI[k] = i; heapF[k] = f;
}
function pop() {
  const top = heapI[0], i = heapI.pop(), f = heapF.pop(), n = heapI.length;
  if (n) {
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= n) break;
      if (c + 1 < n && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      heapI[k] = heapI[c]; heapF[k] = heapF[c]; k = c;
    }
    heapI[k] = i; heapF[k] = f;
  }
  return top;
}

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export function clearLine(blocked, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.2);
  if (!n) return true;
  const ox = (-(y1 - y0) / d) * 0.27, oy = ((x1 - x0) / d) * 0.27;
  for (let k = 1; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
    if (blocked(Math.floor(x + ox), Math.floor(y + oy)) || blocked(Math.floor(x - ox), Math.floor(y - oy))) return false;
  }
  return true;
}

// goal: rectángulo de casillas [x0,x1)×[y0,y1) y margen r (1 = basta con quedar al lado).
export function findPath(blocked, sx, sy, goal, exact) {
  const { x0, y0, x1, y1, r } = goal;
  const h = (x, y) => {
    const dx = Math.max(x0 - x, 0, x - x1 + 1), dy = Math.max(y0 - y, 0, y - y1 + 1);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  const near = (x, y) => Math.max(x0 - x, x - x1 + 1, y0 - y, y - y1 + 1) <= r;
  run++;
  heapI.length = heapF.length = 0;
  const X = Math.floor(sx), Y = Math.floor(sy), s = Y * N + X;
  g[s] = 0; from[s] = -1; stamp[s] = run;
  push(s, h(X, Y));
  let best = s, bh = h(X, Y), end = -1;
  while (heapI.length) {
    const i = pop();
    if (closed[i] === run) continue;
    closed[i] = run;
    const x = i % N, y = (i / N) | 0, hh = h(x, y);
    if (hh < bh) { bh = hh; best = i; }
    if (near(x, y)) { end = i; break; }
    for (const [dx, dy, c] of DIRS) {
      const a = x + dx, b = y + dy;
      if (blocked(a, b) || (dx && dy && (blocked(x + dx, y) || blocked(x, y + dy)))) continue;
      const j = b * N + a, ng = g[i] + c;
      if (stamp[j] === run && g[j] <= ng) continue;
      stamp[j] = run; g[j] = ng; from[j] = i;
      push(j, ng + h(a, b));
    }
  }
  const ok = end >= 0, cells = [];
  for (let i = ok ? end : best; i !== -1; i = from[i]) cells.push([(i % N) + 0.5, ((i / N) | 0) + 0.5]);
  cells.reverse();
  if (ok && exact) cells[cells.length - 1] = exact;
  const out = [];
  let cx = sx, cy = sy, k = 0;
  while (k < cells.length) {
    let j = Math.min(cells.length - 1, k + 14);
    while (j > k && !clearLine(blocked, cx, cy, cells[j][0], cells[j][1])) j--;
    out.push(cells[j]);
    [cx, cy] = cells[j];
    k = j + 1;
  }
  return { ok, pts: out };
}
