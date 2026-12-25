// Juega partidas enteras de máquina contra máquina y comprueba que nada se rompe.
import { Sim } from '../src/sim.js';
import { stepAI } from '../src/ai.js';
import { KINDS } from '../src/map.js';
import { TPS, RES } from '../src/data.js';

const games = Number(process.argv[2] || 2), wins = { humanos: 0, orcos: 0, nadie: 0 };
let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.log('  FALLO:', msg); } };
const LV = process.argv[3] || 'normal', LV2 = process.argv[4] || LV;

const only = process.argv[5];
for (const map of only ? [only] : KINDS) for (let g = 0; g < games; g++) {
  const fs = g % 2 ? ['orcos', 'humanos'] : ['humanos', 'orcos'];
  let sim = Sim.create({ map, seed: 100 + g * 7, players: [{ f: fs[0], ai: LV }, { f: fs[1], ai: LV2 }] });
  const t0 = performance.now(); let worst = 0;
  while (sim.s.over === null && sim.s.tick < TPS * 60 * 40) {
    const a = performance.now();
    sim.step(); stepAI(sim);
    worst = Math.max(worst, performance.now() - a);
    sim.events.length = 0;
    if (sim.s.tick === 6000) sim = Sim.load(sim.save());       // guardar y cargar a mitad de partida
    if (sim.s.tick % 200 === 0) for (const e of sim.s.ents) {
      check(Number.isFinite(e.x) && Number.isFinite(e.y), 'posición no válida');
      if (e.k === 'u') check(!sim.blocked(Math.floor(e.x), Math.floor(e.y)), `${e.type} metido en un obstáculo (${e.x.toFixed(1)}, ${e.y.toFixed(1)}) ${e.o.t}`);
    }
    for (const p of sim.s.players) if (RES.some(k => !(p[k] >= 0))) check(false, 'recursos negativos');
  }
  const w = sim.s.over === null ? 'nadie' : fs[sim.s.over];
  wins[w]++;
  const P = sim.s.players.map((p, o) => `${p.f} ${p.stats.trained}t/${p.stats.kills}k ${p.stats.amber}a ${p.stats.wood}m ${p.stats.food}c ${p.stats.steel}s olas${p.mem.waves || 0}`).join(' | ');
  console.log(`${map} #${g}: gana ${w} (j${sim.s.over}) en ${(sim.s.tick / TPS / 60).toFixed(1)} min · ${P} · peor paso ${worst.toFixed(1)} ms · ${((performance.now() - t0) / sim.s.tick).toFixed(2)} ms/paso`);
}
console.log(wins, fails ? `${fails} fallos` : 'sin fallos');
process.exit(fails ? 1 : 0);
