// Nadie se queda encerrado: rodea la base de edificios pegados y comprueba que todos salen a trabajar.
import { Sim } from '../src/sim.js';
import { KINDS } from '../src/map.js';
import { BUILDINGS } from '../src/data.js';
import { findPath } from '../src/path.js';
let bad = 0;
for (const map of KINDS) for (const f of ['humanos', 'orcos']) for (const type of ['house', 'depot', 'barracks', 'forge', 'tower']) {
  const s = Sim.create({ map, seed: 9, players: [{ f }, { f: 'orcos' }] }), hq = s.mine(0, e => e.type === 'hq')[0], n = BUILDINGS[type].size;
  // un anillo pegado a la base y otro pegado al primero
  let placed = 0;
  for (const r of [0, n]) for (let y = hq.ty - n - r; y <= hq.ty + 4 + r; y++) for (let x = hq.tx - n - r; x <= hq.tx + 4 + r; x++) if (s.freeRect(x, y, n)) { s.addBuilding(0, type, x, y, true); placed++; }
  const vein = s.nearVein(hq.x, hq.y), ws = s.mine(0, e => e.type === 'worker');
  for (let i = 0; i < 4; i++) s.spawn(hq, 'worker');
  const all = s.mine(0, e => e.type === 'worker'); s.gather(all, 'amber', vein.id);
  const out = all.filter(u => findPath(s.wall, u.x, u.y, { x0: vein.tx, y0: vein.ty, x1: vein.tx + 2, y1: vein.ty + 2, r: 1 }).ok).length;
  const did = new Set(); let inside = 0;
  for (let i = 0; i < 20 * 60; i++) { s.step(); for (const e of s.events) if (e.type === 'drop') did.add(e.id); s.events.length = 0; for (const u of all) if (s.wallAt(u.x, u.y)) inside++; }
  const gold = s.s.players[0].stats.amber, ok = out === all.length && gold >= all.length * 8 && !inside;
  if (!ok) bad++;
  if (!ok || process.argv[2]) console.log(`${ok ? '✓' : '✗'} ${map} ${f} ${type}: ${placed} edificios pegados, salen ${out}/${all.length}, oro ${gold}, dentro de muros ${inside}`);
}
console.log(bad ? `${bad} fallos` : 'todos salen a trabajar');
process.exit(bad ? 1 : 0);
