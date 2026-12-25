// Cola de trabajos y mejoras.
import { Sim } from '../src/sim.js';
const s = Sim.create({ map: 'pradera', seed: 3, players: [{ f: 'humanos' }, { f: 'orcos' }] }), p = s.s.players[0];
Object.assign(p, { amber: 9000, wood: 9000, food: 900, steel: 900 }); s.s.vis.fill(2);
const hq = s.mine(0, e => e.type === 'hq')[0], [w, w2] = s.mine(0, e => e.type === 'worker');
const spot = t => { let b = null, d = 99; for (let y = 1; y < 60; y++) for (let x = 1; x < 60; x++) { const q = Math.hypot(x - hq.x, y - hq.y); if (q < d && q > 4 && x % 5 === 0 && y % 5 === 0 && s.canPlace(0, t, x, y)) { d = q; b = [x, y]; } } return b; };
const put = (u, add) => { let b; const q = s.give([u], () => b = s.place(0, 'house', ...spot('house'), [u]), add); return [b, q.n, q.now, q.full]; };
const ok = (n, c) => { console.log(c ? '✓' : '✗ FALLA', n); if (!c) process.exitCode = 1; };
const B = []; for (let i = 0; i < 7; i++) B.push(put(w));
ok('1 en marcha, 5 en cola, la 7.ª no entra', B[0][2] === 1 && B.slice(1, 6).every(b => b[1] === 1) && B[6][3] === 1 && w.todo.length === 5 && w.o.id === B[0][0].id);
s.give([w], () => s.build([w], B[2][0])); ok('no repite un trabajo ya en cola', w.todo.length === 5);
const g = p.amber + p.wood; s.drop(w, 4); ok('anular obra sin empezar devuelve lo pagado', !s.get(B[5][0].id) && p.amber + p.wood > g);
s.demolish(B[2][0]); s.remove(B[6][0]);
const js = Sim.load(JSON.stringify(s.s)); ok('la cola se guarda', js.get(w.id).todo.length === 4);
const done = []; for (let i = 0; i < 20 * 400 && done.length < 4; i++) { s.step(); for (const e of s.events) if (e.type === 'built') done.push(e.id ?? s.s.ents.find(b => b.k === 'b' && b.prog === 1 && b.x === e.x && b.y === e.y)?.id); s.events.length = 0; }
ok('construye por orden, saltando la derribada: ' + done, done.join() === [0, 1, 3, 4].map(i => B[i][0].id).join());
// cola explícita: oro (un viaje) → ir → casa; y una orden directa la vacía
const v = s.nearVein(hq.x, hq.y); s.give([w2], () => s.gather([w2], 'amber', v.id)); s.give([w2], () => s.move([w2], hq.x + 5, hq.y + 5), true); const [h] = put(w2, true); const a0 = p.stats.amber;
ok('sin interrumpir lo actual', w2.o.t === 'gather' && w2.todo.length === 2);
const seq = ['gather']; for (let i = 0; i < 20 * 120 && h.prog < 1; i++) { s.step(); s.events.length = 0; if (w2.o.t !== seq.at(-1)) seq.push(w2.o.t); } ok('secuencia ' + seq, seq.slice(0, 3).join() === 'gather,move,build' && h.prog === 1 && p.stats.amber > a0);
put(w2); put(w2); s.give([w2], () => s.move([w2], hq.x, hq.y + 6)); ok('orden directa vacía la cola', w2.o.t === 'move' && !w2.todo.length);
// construyendo, talar o sacar oro queda pendiente sin pedirlo; talando, un cambio de recurso es inmediato
{
  const q = Sim.create({ map: 'pradera', seed: 3, players: [{ f: 'humanos' }, { f: 'orcos' }] }), P = q.s.players[0]; q.s.vis.fill(2);
  Object.assign(P, { amber: 900, wood: 900 });
  const h = q.mine(0, e => e.type === 'hq')[0], u = q.mine(0, e => e.type === 'worker')[0], vein = q.nearVein(h.x, h.y), tree = q.nearTree(h.x, h.y, 30);
  let at = null; for (let y = 1; y < 60 && !at; y++) for (let x = 1; x < 60; x++) if (Math.hypot(x - h.x, y - h.y) < 8 && q.canPlace(0, 'house', x, y)) { at = [x, y]; break; }
  let b; q.give([u], () => b = q.place(0, 'house', ...at, [u]));
  for (let i = 0; i < 2; i++) q.give([u], () => q.smart([u], vein.x, vein.y));
  ok('sacar oro se encola tras la obra, una sola vez', u.o.t === 'build' && u.todo.map(o => o.t + o.res).join() === 'gatheramber');
  q.give([u], () => q.gather([u], 'wood', tree)); ok('y talar detrás', u.todo.length === 2);
  for (let i = 0; i < 20 * 60 && b.prog < 1; i++) q.step();
  ok('acabada la obra va al oro', b.prog === 1 && u.o.res === 'amber');
  for (let i = 0; i < 20 * 60 && u.o.res === 'amber'; i++) q.step();
  ok('tras un viaje, a talar y se queda', P.stats.amber > 0 && u.o.res === 'wood' && !u.todo.length);
  for (let i = 0; i < 20 * 60; i++) q.step(); ok('sigue talando', u.o.res === 'wood' && P.stats.wood > 8);
  q.give([u], () => q.gather([u], 'amber', vein.id)); ok('sin cola, el cambio es inmediato', u.o.res === 'amber' && !u.todo.length);
}
// mejoras
Object.assign(p, { amber: 9000, wood: 9000, steel: 900, food: 0 }); const H = s.addBuilding(0, 'house', ...spot('house'), true), D = s.addBuilding(0, 'depot', ...spot('depot'), true); const run = n => { for (let i = 0; i < n * 20; i++) { s.step(); s.events.length = 0; } };
const mh = H.max, a1 = p.amber; ok('mejora se paga y no se repite', s.train(H, 'lv') === null && p.amber < a1 && s.train(H, 'lv') === 'max'); s.unqueue(H, 0); ok('anular devuelve', p.amber === a1); s.train(H, 'lv'); run(15); ok('nivel 2 con más vida', H.lv === 1 && H.max > mh); s.train(H, 'lv'); run(30); ok('nivel 3 y tope', H.lv === 2 && s.train(H, 'lv') === 'max');
ok('las granjas mejoradas rinden más: ' + s.lvGain(H, 'rate'), s.lvGain(H, 'rate') === 0.8);
for (const k of ['pick', 'axe', 'hammer']) s.train(D, k); run(60); ok('herramientas', p.pick === 1 && p.axe === 1 && p.hammer === 1);
const rate = k => { const q = Sim.create({ map: 'pradera', seed: 3, players: [{ f: 'humanos' }, { f: 'orcos' }] }), P = q.s.players[0]; P.pick = k; const h = q.mine(0, e => e.type === 'hq')[0]; q.gather(q.mine(0, e => e.type === 'worker'), 'amber', q.nearVein(h.x, h.y).id); for (let i = 0; i < 2400; i++) q.step(); return P.stats.amber; };
console.log('oro en 2 min con pico 0 a 3:', [0, 1, 2, 3].map(rate).join(' '));
