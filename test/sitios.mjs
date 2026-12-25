// Comprueba que los obreros se reparten alrededor de lo que trabajan sin pisarse.
// Uso: node test/sitios.mjs [obreros en el oro] [en la madera] [construyendo]
import { Sim } from '../src/sim.js';
import { KINDS } from '../src/map.js';
import { N, TPS } from '../src/data.js';

const [G = 8, W = 8, B = 4] = process.argv.slice(2).map(Number);
let fails = 0;
for (const map of KINDS) {
  const sim = Sim.create({ map, seed: 7, players: [{ f: 'humanos' }, { f: 'orcos' }] });
  const hq = sim.mine(0, e => e.type === 'hq')[0], us = sim.mine(0, e => e.type === 'worker');
  while (us.length < G + W + B) { const [x, y] = sim.freeNear(hq.x + 3, hq.y + 3); us.push(sim.addUnit(0, 'worker', x, y)); }
  sim.gather(us.slice(0, G), 'amber', sim.nearVein(hq.x, hq.y).id);
  sim.gather(us.slice(G, G + W), 'wood', sim.nearTree(hq.x, hq.y, 25));
  let spot = null;
  for (let r = 3; r < 12 && !spot; r++) for (let i = -r; i <= r && !spot; i++) if (sim.canPlace(0, 'barracks', hq.tx + i, hq.ty + r)) spot = [hq.tx + i, hq.ty + r];
  const b = sim.addBuilding(0, 'barracks', ...spot, false); b.prog = 0.01; sim.build(us.slice(G + W, G + W + B), b);
  const a0 = sim.s.players[0].amber, w0 = sim.s.players[0].wood;
  let min = 9, pairs = 0, over = 0, sum = 0, n = 0, sides = new Set();
  for (let t = 0; t < 60 * TPS; t++) {
    sim.step(); sim.events.length = 0;
    if (t % 5) continue;
    const busy = us.filter(u => !u.mv && (u.o.t === 'build' || (u.o.t === 'gather' && u.o.ph !== 'ret')));
    sum += busy.length; n++;
    for (const u of busy) if (u.o.res === 'amber') { const v = sim.get(u.o.id); sides.add(Math.round(Math.atan2(u.y - v.y, u.x - v.x) / Math.PI * 2)); }
    for (let i = 0; i < busy.length; i++) for (let j = 0; j < i; j++) { const d = Math.hypot(busy[i].x - busy[j].x, busy[i].y - busy[j].y); min = Math.min(min, d); pairs++; if (d < 0.6) over++; }
  }
  const p = sim.s.players[0], bad = over / pairs > 0.002; fails += bad;
  console.log(`${bad ? '✗' : '✓'} ${map}: distancia mínima ${min.toFixed(2)}, parejas pisándose ${over} de ${pairs}, trabajando a la vez ${(sum / n).toFixed(1)}, lados de la veta ${sides.size}, oro +${p.amber - a0}, madera +${p.wood - w0}, edificio ${(b.prog * 100) | 0}%`);
}
process.exit(fails ? 1 : 0);
