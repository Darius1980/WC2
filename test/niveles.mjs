// Un jugador automático recorre la campaña: todos los niveles tienen que poder ganarse.
import { Sim } from '../src/sim.js';
import { stepAI } from '../src/ai.js';
import { TPS } from '../src/data.js';
import { KINDS } from '../src/map.js';
import { LEVELS } from '../src/levels.js';

const tries = Number(process.argv[2] || 3);
let bad = 0;
const only = Number(process.argv[3] || 0);
LEVELS.forEach((L, i) => {
  if (only && i + 1 !== only) return;
  const out = [];
  for (let k = 0; k < tries; k++) {
    const f = k % 2 ? ['orcos', 'humanos'] : ['humanos', 'orcos'];
    const sim = Sim.create({ map: L.map === 'azar' ? KINDS[(k + i) % KINDS.length] : L.map, seed: 500 + k * 31 + i, level: L, players: [{ f: f[0], ai: 'dificil' }, { f: f[1], ai: L.foe }] });
    while (sim.s.over === null && sim.s.tick < TPS * 60 * 25) { sim.step(); stepAI(sim); sim.events.length = 0; }
    out.push((sim.s.over === 0 ? 'gana' : sim.s.over === 1 ? 'pierde' : 'sin acabar ' + JSON.stringify(L.goals.map(g => sim.goal(g)))) + ' ' + (sim.s.tick / TPS / 60).toFixed(1) + ' min');
  }
  const ok = out.some(o => o.startsWith('gana'));
  if (!ok) bad++;
  console.log(`${ok ? '✓' : '✗'} ${i + 1}. ${L.name}: ${out.join(' · ')}`);
});
process.exit(bad ? 1 : 0);
