// Rival automático. Usa las mismas órdenes y paga lo mismo que el jugador.
import { N, TPS, UNITS, BUILDINGS, RES, TOOLS } from './data.js';

const LV = {
  facil:   { every: 50, workers: 9,  first: 330, wave: 5,  grow: 2, gap: 130, barracks: 1, towers: 0, ups: 0 },
  medio:   { every: 40, workers: 12, first: 290, wave: 7,  grow: 2, gap: 100, barracks: 1, towers: 1, ups: 1 },
  normal:  { every: 30, workers: 15, first: 240, wave: 8,  grow: 3, gap: 80,  barracks: 2, towers: 1, ups: 2 },
  dificil: { every: 16, workers: 21, first: 180, wave: 10, grow: 4, gap: 45,  barracks: 3, towers: 2, ups: 6 },
};

export function stepAI(sim) {
  sim.s.players.forEach((p, own) => {
    if (p.ai && sim.s.over === null && sim.s.tick % LV[p.ai].every === own) think(sim, own, p, LV[p.ai]);
  });
}

function spotFor(sim, own, type, cx, cy, minR, maxR) {
  const s = BUILDINGS[type].size;
  let best = null, bd = 1e9;
  for (let y = Math.max(1, cy - maxR | 0); y < Math.min(N - s - 1, cy + maxR); y++) for (let x = Math.max(1, cx - maxR | 0); x < Math.min(N - s - 1, cx + maxR); x++) {
    const d = Math.hypot(x + s / 2 - cx, y + s / 2 - cy);
    if (d < minR || d > maxR || d >= bd || !sim.canPlace(own, type, x, y)) continue;
    let ok = true;                                         // un pasillo de una casilla alrededor
    for (let j = -1; j <= s && ok; j++) for (let i = -1; i <= s; i++) if (sim.occ[(y + j) * N + x + i]) { ok = false; break; }
    if (ok) { bd = d; best = [x, y]; }
  }
  return best;
}

function think(sim, own, p, L) {
  const s = sim.s, t = s.tick / TPS, mem = p.mem;
  const us = sim.mine(own, e => e.k === 'u'), bs = sim.mine(own, e => e.k === 'b');
  const workers = us.filter(u => u.type === 'worker'), army = us.filter(u => u.type !== 'worker');
  const of = type => bs.filter(b => b.type === type), done = type => of(type).filter(b => b.prog >= 1);
  const hq = done('hq')[0] || bs[0];
  if (!hq) return;

  // --- economía ---
  const nW = workers.filter(u => u.o.t === 'gather' && u.o.res === 'wood').length;
  const nA = workers.filter(u => u.o.t === 'gather' && u.o.res === 'amber').length;
  let bal = nA - nW;
  const near = [sim.nearVein(hq.x, hq.y, 16), ...done('depot').map(d => sim.nearVein(d.x, d.y, 6))].filter(Boolean);
  const vein = near.find(v => v.amt > 0) || near[0];
  const toWood = u => { const k = sim.nearTree(hq.x, hq.y, 22, (Math.random() * 6) | 0); if (k !== null) sim.gather([u], 'wood', k); };
  for (const u of workers) if (u.o.t === 'idle') {
    if (vein && bal <= 1) { sim.gather([u], 'amber', vein.id); bal++; } else { toWood(u); bal--; }
  }
  if (p.amber > p.wood + 250 && nA > 2) { const u = workers.find(w => w.o.res === 'amber' && !w.carry); if (u) toWood(u); }
  if (vein && p.wood > p.amber + 250 && nW > 2) { const u = workers.find(w => w.o.res === 'wood' && !w.carry); if (u) sim.gather([u], 'amber', vein.id); }
  for (const h of done('hq')) if (workers.length + h.q.length < L.workers && h.q.length < 1) sim.train(h, 'worker');

  // --- obras ---
  const crew = (x, y, n) => workers.filter(u => u.o.t !== 'build').sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)).slice(0, n);
  for (const b of bs) if ((b.prog < 1 || b.hp < b.max * 0.6) && !workers.some(u => u.o.t === 'build' && u.o.id === b.id)) sim.build(crew(b.x, b.y, b.prog < 1 ? 2 : 1), b);
  const pending = bs.filter(b => b.prog < 1).length;
  let save = null;
  const want = (type, x, y, a, b) => {
    if (save || pending > 1 || !sim.unlocked(own, type)) return;
    if (!sim.affords(own, BUILDINGS[type])) { save = BUILDINGS[type]; return; }
    const c = spotFor(sim, own, type, x, y, a, b);
    if (c) sim.place(own, type, c[0], c[1], crew(c[0], c[1], type === 'house' || type === 'depot' ? 1 : 2));
  };
  const fx = hq.x + (N / 2 - hq.x) * 0.22, fy = hq.y + (N / 2 - hq.y) * 0.22;     // hacia el frente
  const houses = of('house');
  if ((p.cap < 60 && p.cap - p.pop < 3 + bs.length / 3 || of('barracks').length && houses.length < 3 || p.food < 15 && houses.length < 9) && !houses.some(b => b.prog < 1)) want('house', hq.x, hq.y, 4.5, 16);
  if (workers.length >= 6 && !of('barracks').length) want('barracks', fx, fy, 0, 12);
  if (workers.length >= 7 && !of('depot').length) { const k = sim.nearTree(hq.x, hq.y, 22); if (k !== null) want('depot', k % N, (k / N) | 0, 0, 6); }
  if (!vein || !vein.amt) { const v = sim.nearVein(hq.x, hq.y); if (v && !of('depot').some(d => sim.gap(d.x, d.y, v) < 6)) want('depot', v.x, v.y, 0, 7); }
  if (army.length >= 4 && !of('forge').length) want('forge', hq.x, hq.y, 5, 14);
  if (army.length >= 5 && of('tower').length < L.towers) want('tower', fx, fy, 1, 12);
  if (done('forge').length && of('barracks').length < L.barracks && p.wood > 220) want('barracks', fx, fy, 0, 14);
  if (!done('hq').length && workers.length) want('hq', hq.x, hq.y, 0, 14);

  // --- tropas ---
  const rich = c => !save || RES.every(k => p[k] - (c[k] || 0) >= (save[k] || 0));
  const n = k => army.filter(u => u.type === k).length + of('barracks').reduce((a, b) => a + b.q.filter(q => q === k).length, 0);
  for (const b of done('barracks')) {
    if (b.q.length > 1) continue;
    const pick = sim.unlocked(own, 'siege') && n('siege') * 6 < army.length ? 'siege' : sim.unlocked(own, 'rider') && p.steel >= 25 && n('rider') * 3 < army.length ? 'rider' : n('ranged') * 1.2 < n('melee') ? 'ranged' : 'melee';
    if (rich(UNITS[pick])) sim.train(b, pick);
    b.rally = b.rally || { x: fx + (N / 2 - fx) * 0.12, y: fy + (N / 2 - fy) * 0.12 };
  }
  for (const f of done('forge')) if (!f.q.length && p.atk + p.arm < L.ups && army.length > 6 && !save) sim.train(f, p.atk <= p.arm ? 'atk' : 'arm');
  // Con lo que sobra mejora herramientas y edificios
  const spare = c => !save && RES.every(k => !c[k] || p[k] >= c[k] + 120);
  if (L.ups > 1 && workers.length >= 10 && army.length > 5) {
    const dep = done('depot').find(b => !b.q.length), k = TOOLS.slice().sort((a, b) => p[a] - p[b])[0];
    if (dep && p[k] < L.ups / 2 && spare(sim.upCost(own, k))) sim.train(dep, k);
    const b = [...done('barracks'), ...done('house')].find(e => (e.lv || 0) < (L.ups > 2 ? 2 : 1) && !e.q.includes('lv') && e.q.length < 2);
    if (b && spare(sim.lvCost(b))) sim.train(b, 'lv');
  }

  // --- guerra ---
  const foe = s.ents.find(e => e.k === 'u' && e.own !== own && bs.some(b => sim.gap(e.x, e.y, b) < 7));
  const free = army.filter(u => u.o.t !== 'attack');
  if (foe) {
    const near = free.filter(u => Math.hypot(u.x - foe.x, u.y - foe.y) > 4);
    if (near.length) sim.move(near, foe.x, foe.y, true);
    if (army.length < 3 && L.every < 50) for (const w of crew(foe.x, foe.y, 5)) if (Math.hypot(w.x - foe.x, w.y - foe.y) < 8 && w.o.t !== 'attack') sim.order(w, { t: 'attack', id: foe.id, auto: { t: 'idle' }, ox: w.x, oy: w.y });
    return;
  }
  const size = L.wave + L.grow * (mem.waves || 0);
  if (!mem.war && t > (mem.next || L.first) && (army.length >= Math.min(size, 30) || p.pop >= p.cap - 1 && army.length >= 12)) { mem.war = 1; mem.waves = (mem.waves || 0) + 1; mem.force = army.length; }
  if (mem.war) {
    if (army.length < mem.force * 0.3) { mem.war = 0; mem.next = t + L.gap; sim.move(army, fx, fy, true); return; }
    const c = army.reduce((a, u) => [a[0] + u.x / army.length, a[1] + u.y / army.length], [0, 0]);
    const goal = s.ents.filter(e => e.k === 'b' && e.own !== own).sort((a, b) => sim.gap(c[0], c[1], a) - sim.gap(c[0], c[1], b))[0];
    const idle = army.filter(u => u.o.t === 'idle');
    if (goal && idle.length) sim.move(idle, goal.x, goal.y, true);
  }
}
