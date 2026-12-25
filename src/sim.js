// Simulación pura: no sabe nada de gráficos, así que se puede probar en Node.
// Todo lo que vive en `this.s` es JSON simple y sirve tal cual como partida guardada.
import { N, DT, TPS, POP_MAX, UNITS, BUILDINGS, UPGRADES, TOOLS, LEVELUP, LEVEL_MAX, LEVEL_HP, RES } from './data.js';
import { makeMap, idx, GRASS, SAND, WATER, ROCK } from './map.js';
import { findPath, clearLine, M } from './path.js';

export const QUEUE = 5;                                     // trabajos pendientes por personaje, además del que está haciendo
const DIG = { amber: 2.4, wood: 4 };  // segundos de faena por carga (múltiplos de 0,8: un golpe cada vez)
const ELBOW = 0.74;           // hueco que guarda cada obrero con los demás mientras trabaja
const REACH = 1.1;            // distancia a la que un obrero alcanza lo que trabaja
const LOAD = 8;
const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

export class Sim {
  constructor(state) {
    this.s = state;
    this.events = [];
    this.occ = new Int32Array(N * N);
    this.solid = new Uint8Array(M * M);                    // medias casillas con muro
    this.byId = new Map();
    for (const e of state.ents) this.index(e);
    // blocked: casilla ocupada, para construir. wall: media casilla por la que no se puede andar.
    this.blocked = (x, y) => {
      if (!inMap(x, y)) return true;
      const i = idx(x, y), t = this.s.terr[i];
      return t === WATER || t === ROCK || this.s.wood[i] > 0 || this.occ[i] !== 0;
    };
    this.wall = (i, j) => {
      if (i < 0 || j < 0 || i >= M || j >= M || this.solid[j * M + i]) return true;
      const k = idx(i >> 1, j >> 1), t = this.s.terr[k];
      return t === WATER || t === ROCK || this.s.wood[k] > 0;
    };
    this.wallAt = (x, y) => this.wall(Math.floor(x * 2), Math.floor(y * 2));
  }

  static create({ map = 'vado', seed = 1, players, level = null }) {
    const m = makeMap(map, seed);
    const sim = new Sim({
      v: 3, map, seed: m.seed, level: level && { goals: level.goals, allow: level.allow || null, waves: level.waves || [], camp: level.camp || null }, tick: 0, nid: 1, over: null,
      start: m.start, terr: m.terr, wood: m.wood, ents: [], proj: [],
      vis: new Array(N * N).fill(0),
      players: players.map(p => ({
        f: p.f, ai: p.ai || null, amber: 300, wood: 220, food: 60, steel: 0, cap: 0, pop: 0,
        atk: 0, arm: 0, ...Object.fromEntries(TOOLS.map(k => [k, 0])), mem: {}, stats: { kills: 0, lost: 0, amber: 0, wood: 0, food: 0, steel: 0, trained: 0 },
      })),
    });
    for (const [x, y, n] of m.veins) sim.add({ k: 'v', x: x + 1, y: y + 1, tx: x, ty: y, size: 2, amt: n, max: n });
    players.forEach((p, o) => {
      const [cx, cy] = m.start[o];
      if (o && level && !level.foe) return;                // niveles sin base rival
      sim.addBuilding(o, 'hq', cx - (o ? 1 : 2), cy - (o ? 1 : 2), true);
      for (let i = 0; i < 4; i++) sim.addUnit(o, 'worker', cx + (o ? 0.5 : -0.5) + (o ? -1 : 1) * (i % 2) * 1.1, cy + (o ? -1 : 1) * (4 + (i >> 1)) + 0.5);
    });
    if (level) {
      Object.assign(sim.s.players[0], level.start);
      if (level.rich) for (const k of RES) sim.s.players[1][k] += level.rich;
      const [cx, cy] = m.start[1];
      if (level.camp) {
        if (!level.foe) for (const [t, x, y] of [['house', -1, 1], ['depot', 3, -1], ['barracks', -5, -2]]) if (sim.freeRect(cx + x, cy + y, BUILDINGS[t].size)) sim.addBuilding(1, t, cx + x, cy + y, true);
        sim.troop(1, level.camp, cx - 4, cy + 5);
      }
    }
    sim.recount();
    sim.updateVis();
    return sim;
  }

  freeRect(x, y, s) { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (this.blocked(x + i, y + j)) return false; return true; }
  troop(own, units, x, y) {
    const list = Object.entries(units).flatMap(([t, n]) => Array(n).fill(t)), at = this.spread(x, y, list.length);
    return list.map((t, i) => this.addUnit(own, t, at[i][0], at[i][1]));
  }

  // ---------- objetivos del nivel ----------
  goal(g) {                                                // [llevas, total]
    const n = g.t === 'gather' ? this.s.players[0].stats[g.res]
      : g.t === 'units' ? this.mine(0, e => e.k === 'u' && e.type === g.type).length
        : g.t === 'built' ? this.mine(0, e => e.k === 'b' && e.type === g.type && e.prog >= 1).length
          : g.t === 'last' ? Math.floor(this.s.tick / TPS) : 0;
    if (g.t === 'raze') { const left = this.mine(1, e => e.k === 'b').length; return [left ? 0 : 1, 1, left]; }
    return [Math.min(n, g.n), g.n];
  }
  stepLevel() {
    const s = this.s, L = s.level, t = s.tick / TPS;
    while (L.waves.length && t >= L.waves[0][0]) {
      const at = (s.start || [0, [52, 11]])[1], us = this.troop(1, L.waves.shift()[1], ...at), h = this.mine(0, e => e.k === 'b')[0];
      if (h) this.move(us, h.x + 3, h.y - 3, true);
      this.events.push({ type: 'wave' });
    }
    // las oleadas que se queden paradas siguen buscando tu base
    if (s.tick % 100 === 0 && !s.players[1].ai && !L.camp) { const h = this.mine(0, e => e.k === 'b')[0], u = this.mine(1, e => e.k === 'u' && e.o.t === 'idle'); if (h && u.length) this.move(u, h.x, h.y, true); }
    if (!s.ents.some(e => e.own === 0 && e.k === 'b')) this.end(1);
    else if (L.goals.every(g => { const [a, b] = this.goal(g); return a >= b; })) this.end(0);
  }
  end(win) { this.s.over = win; this.events.push({ type: 'over', win }); }

  save() { return JSON.stringify(this.s); }
  static load(json) { return new Sim(typeof json === 'string' ? JSON.parse(json) : json); }

  // ---------- entidades ----------
  index(e) {
    this.byId.set(e.id, e);
    if (e.size) for (let j = 0; j < e.size; j++) for (let i = 0; i < e.size; i++) this.occ[idx(e.tx + i, e.ty + j)] = e.id;
    if (e.size) this.setSolid(e, 1);
  }
  // De un edificio solo cierran el paso sus muros: queda libre media casilla alrededor y, en las granjas, todo el huerto.
  setSolid(e, v) {
    const s = e.size * 2, a = e.k === 'v' ? 0 : 1, b = e.k === 'v' ? s : e.type === 'house' ? 3 : s - 1;
    for (let j = a; j < b; j++) for (let i = a; i < b; i++) this.solid[(e.ty * 2 + j) * M + e.tx * 2 + i] = v;
  }
  add(e) { e.id = this.s.nid++; this.s.ents.push(e); this.index(e); return e; }
  get(id) { return this.byId.get(id); }

  addUnit(own, type, x, y) {
    const p = this.s.players[own];
    const hp = UNITS[type].hp + (type === 'melee' && p.f === 'orcos' ? 0 : 0);
    return this.add({ k: 'u', type, own, x, y, px: x, py: y, a: own ? 0.8 : -2.3, hp, max: hp, cd: 0, o: { t: 'idle' }, carry: null, hitT: -999, atkT: -999, burn: 0 });
  }
  addBuilding(own, type, tx, ty, done) {
    const d = BUILDINGS[type];
    const b = this.add({ k: 'b', type, own, tx, ty, size: d.size, x: tx + d.size / 2, y: ty + d.size / 2, hp: done ? d.hp : d.hp * 0.1, max: d.hp, prog: done ? 1 : 0, cd: 0, q: [], qt: 0, rally: null, hitT: -999, burn: 0, seen: own === 0 });
    for (const u of this.s.ents) if (u.k === 'u' && this.wallAt(u.x, u.y)) this.unstick(u);
    return b;
  }
  remove(e) {
    this.byId.delete(e.id);
    if (e.size) for (let j = 0; j < e.size; j++) for (let i = 0; i < e.size; i++) this.occ[idx(e.tx + i, e.ty + j)] = 0;
    if (e.size) this.setSolid(e, 0);
    e.dead = true;
    this.s.ents.splice(this.s.ents.indexOf(e), 1);
  }
  unstick(u) {
    const f = this.freeNear(u.x, u.y);
    if (f) { u.x = f[0]; u.y = f[1]; u.path = null; }
  }
  freeNear(x, y, max = 24) {
    const X = Math.floor(x * 2), Y = Math.floor(y * 2);
    for (let r = 0; r <= max; r++) {
      let best = null, bd = 1e9;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r || this.wall(X + i, Y + j)) continue;
        const a = (X + i + 0.5) / 2, b = (Y + j + 0.5) / 2, d = Math.hypot(a - x, b - y);
        if (d < bd) { bd = d; best = [a, b]; }
      }
      if (best) return best;
    }
    return null;
  }

  // Distancia desde un punto hasta el borde de una entidad o casilla.
  gap(x, y, e) {
    if (e.k === 'u') return Math.hypot(e.x - x, e.y - y) - UNITS[e.type].r;
    const s = e.size || 1;
    return Math.hypot(Math.max(e.tx - x, 0, x - e.tx - s), Math.max(e.ty - y, 0, y - e.ty - s));
  }
  mine(own, f) { return this.s.ents.filter(e => e.own === own && f(e)); }

  recount() {
    for (const p of this.s.players) p.cap = p.pop = 0;
    for (const e of this.s.ents) {
      if (e.k === 'u') this.s.players[e.own].pop += UNITS[e.type].pop;
      else if (e.k === 'b' && e.prog >= 1) this.s.players[e.own].cap += BUILDINGS[e.type].pop || 0;
    }
    for (const p of this.s.players) p.cap = Math.min(POP_MAX, p.cap);
  }

  // ---------- órdenes del jugador (y de la IA) ----------
  has(own, type) { return this.s.ents.some(e => e.k === 'b' && e.own === own && e.type === type && e.prog >= 1); }
  affords(own, c) { const p = this.s.players[own]; return RES.every(k => p[k] >= (c[k] || 0)); }
  pay(own, c, sign = -1) { const p = this.s.players[own]; for (const k of RES) p[k] += sign * (c[k] || 0); }

  move(units, x, y, attack) {
    const spots = this.spread(x, y, units.length);
    const left = units.slice();
    for (const [sx, sy] of spots) {
      if (!left.length) break;
      let b = 0;
      for (let i = 1; i < left.length; i++) if (Math.hypot(left[i].x - sx, left[i].y - sy) < Math.hypot(left[b].x - sx, left[b].y - sy)) b = i;
      const u = left.splice(b, 1)[0];
      this.order(u, { t: attack && u.type !== 'worker' ? 'amove' : 'move', x: sx, y: sy });
    }
  }
  // Orden con intención: ir a un punto y hacer allí lo que toque. Los soldados luchan con quien encuentren;
  // los obreros terminan una obra, recogen lo que haya cerca o, si no hay nada, se defienden.
  // Devuelve 'work', 'fight' o 'go'.
  smart(units, x, y) {
    const ws = units.filter(u => u.type === 'worker'), rest = units.filter(u => u.type !== 'worker');
    let r = 'go';
    if (rest.length) {
      const e = this.known(rest[0].own, x, y, 4);
      if (e) { this.attack(rest, e); for (const u of rest) u.o.auto = { t: 'amove', x, y }; r = 'fight'; } else this.move(rest, x, y, true);
    }
    if (ws.length) {
      const job = this.jobs(ws, x, y);
      if (job) r = r === 'go' ? job : r;
      else { this.move(ws, x, y); for (const u of ws) u.o.seek = true; }
    }
    return r;
  }
  known(own, x, y, r) {                                    // enemigo cercano que el jugador ya ve
    let best = null, bd = r;
    for (const e of this.s.ents) {
      if (e.k === 'v' || e.own === own || (own === 0 && !(e.k === 'u' ? this.visible(e) : e.seen))) continue;
      const d = this.gap(x, y, e) + (e.k === 'b' ? 0.5 : 0);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  jobs(ws, x, y, R = 3.5) {
    const own = ws[0].own, seen = i => own !== 0 || this.s.vis[i];
    const site = this.s.ents.filter(e => e.k === 'b' && e.own === own && e.prog < 1 && this.gap(x, y, e) < 2).sort((a, b) => this.gap(x, y, a) - this.gap(x, y, b))[0];
    if (site) { this.build(ws, site); return 'work'; }
    const hurt = this.damaged(own, x, y, 1.5)[0];
    if (hurt) { this.repair(ws, hurt); return 'work'; }
    const v = this.nearVein(x, y, R), dv = v && seen(idx(Math.floor(v.x), Math.floor(v.y))) ? this.gap(x, y, v) : 99;
    const t = this.nearTree(x, y, 4), dt = t !== null && seen(t) ? this.gap(x, y, { tx: t % N, ty: (t / N) | 0, size: 1 }) : 99;
    if (dv < 99 && dv <= dt + 1) { this.gather(ws, 'amber', v.id); return 'work'; }
    if (dt < R) { this.gather(ws, 'wood', t); return 'work'; }
    const e = this.known(own, x, y, R);
    if (e) { this.attack(ws, e); return 'fight'; }
    return null;
  }
  spread(x, y, n) {
    const c = this.wallAt(x, y) ? this.freeNear(x, y) || [x, y] : [x, y];
    const out = [];
    for (let i = 0; out.length < n && i < n * 6 + 20; i++) {
      const r = 0.62 * Math.sqrt(i), a = i * 2.39996;
      const X = c[0] + Math.cos(a) * r * 1.25, Y = c[1] + Math.sin(a) * r * 1.25;
      if (!this.wallAt(X, Y) && (i === 0 || clearLine(this.wall, c[0], c[1], X, Y))) out.push([X, Y]);
    }
    while (out.length < n) out.push(c);
    return out;
  }
  order(u, o) { u.o = o; u.path = null; u.fails = 0; }
  attack(units, target) { for (const u of units) this.order(u, { t: 'attack', id: target.id }); }
  gather(units, res, target) {
    units.forEach(u => {
      if (u.type !== 'worker') return;
      let tile = null, id = null;
      if (res === 'wood') tile = target; else id = target;
      this.order(u, { t: 'gather', res, tile, id, ph: u.carry && u.carry.r === res && u.carry.n >= LOAD ? 'ret' : 'go' });
    });
    if (res === 'wood' && units.length > 1) {              // reparte leñadores entre árboles vecinos
      units.slice(1).forEach((u, i) => { if (u.o.res === 'wood') { const t = this.nearTree(target % N + 0.5, ((target / N) | 0) + 0.5, 5, i + 1); if (t !== null) u.o.tile = t; } });
    }
  }
  build(units, b) { for (const u of units) if (u.type === 'worker') this.order(u, { t: 'build', id: b.id }); }

  // ---------- cola de trabajos ----------
  // Da una orden del jugador (fn llama a move, build, smart…). Cada unidad la cumple ya o la deja pendiente:
  // pendiente si se pide (add) y está ocupada, o si es una faena (obra, tala o mina) y ya está con una obra o tiene cola. Una orden directa vacía su cola.
  // Devuelve { r: lo que devuelva fn, n: cuántas la dejan pendiente, now: cuántas la cumplen ya, full: cuántas no pueden más }.
  give(units, fn, add) {
    const was = units.map(u => ({ o: u.o, path: u.path, fails: u.fails, x: u.x, y: u.y })), out = { n: 0, now: 0, full: 0 };
    out.r = fn();
    units.forEach((u, i) => {
      const w = was[i], o = u.o, todo = u.todo || [];
      if (o === w.o) return;
      if (!(add ? w.o.t !== 'idle' : (o.t === 'build' || o.t === 'gather') && ((w.o.t === 'build' && !w.o.self) || todo.length))) { u.todo = []; out.now++; return; }
      u.o = w.o; u.fails = w.fails; u.path = u.x === w.x && u.y === w.y ? w.path : null;
      const same = q => q.t === o.t && (o.t === 'build' || o.t === 'attack') && q.id === o.id;
      const last = todo[todo.length - 1];
      if (same(w.o) || todo.some(same) || (last && o.t === 'gather' && last.t === 'gather' && last.res === o.res && last.id === o.id && last.tile === o.tile)) return;
      if (todo.length >= QUEUE) { out.full++; return; }
      delete o.back;
      u.todo = [...todo, o]; out.n++;
    });
    return out;
  }
  // Empieza el siguiente trabajo pendiente que aún tenga sentido. Devuelve false si no queda ninguno.
  next(u) {
    while (u.todo && u.todo.length) {
      const o = u.todo.shift(), e = o.id ? this.get(o.id) : null;
      if (o.t === 'build' && (!e || (e.prog >= 1 && e.hp >= e.max))) continue;
      if (o.t === 'attack' && !e) continue;
      if (o.t === 'gather' && u.carry && u.carry.r === o.res && u.carry.n >= LOAD) o.ph = 'ret';
      if (o.ph === 'ret' && !u.carry) o.ph = 'go';
      this.order(u, o);
      return true;
    }
    return false;
  }
  // Quita un trabajo pendiente. Si era una obra sin empezar y nadie más va a hacerla, la retira y devuelve lo pagado.
  drop(u, i) {
    const [o] = u.todo.splice(i, 1), b = o && o.t === 'build' && this.get(o.id);
    if (!b || b.prog > 0 || this.s.ents.some(e => e.k === 'u' && [e.o, ...(e.todo || [])].some(q => q.t === 'build' && q.id === b.id))) return;
    this.pay(b.own, BUILDINGS[b.type], 1); this.remove(b);
  }
  spot(o) {                                                // punto del mapa al que lleva una orden
    if (o.x !== undefined) return [o.x, o.y];
    if (o.tile !== undefined && o.tile !== null) return [o.tile % N + 0.5, ((o.tile / N) | 0) + 0.5];
    const e = this.get(o.id);
    return e ? [e.x, e.y + (e.size || 0) / 2] : null;
  }

  // ---------- reparaciones ----------
  damaged(own, x, y, r = 99) { return this.s.ents.filter(e => e.k === 'b' && e.own === own && e.prog >= 1 && e.hp < e.max && this.gap(x, y, e) < r).sort((a, b) => this.gap(x, y, a) - this.gap(x, y, b)); }
  // Al terminar siguen con lo dañado que quede cerca y después vuelven a lo que hacían.
  repair(units, b) {
    for (const u of units) if (u.type === 'worker') {
      const o = u.o, back = o.back || (o.t === 'gather' ? { res: o.res, tile: o.tile, id: o.id } : null);
      this.order(u, { t: 'build', id: b.id, rep: true, back });
    }
  }
  // Cada cual va al edificio dañado que tenga más cerca. Devuelve cuántos han encontrado algo.
  repairAll(units) {
    let n = 0;
    for (const u of units) if (u.type === 'worker') { const b = this.damaged(u.own, u.x, u.y)[0]; if (b) { this.repair([u], b); n++; } }
    return n;
  }

  canPlace(own, type, tx, ty) {
    const s = BUILDINGS[type].size;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      const x = tx + i, y = ty + j;
      if (this.blocked(x, y) || this.s.terr[idx(x, y)] === SAND) return false;
      if (own === 0 && !this.s.vis[idx(x, y)]) return false;
    }
    // deja pasillo libre junto a las vetas
    for (const v of this.s.ents) if (v.k === 'v' && v.tx < tx + s + 1 && v.tx + 3 > tx && v.ty < ty + s + 1 && v.ty + 3 > ty) return false;
    return true;
  }
  allowed(own, type) { const a = own === 0 && this.s.level && this.s.level.allow; return !a || a.includes(type); }
  unlocked(own, type) {
    if (!this.allowed(own, type)) return false;
    const n = (BUILDINGS[type] || UNITS[type] || {}).needs;
    return !n || this.has(own, n);
  }
  place(own, type, tx, ty, workers) {
    const d = BUILDINGS[type];
    if (!this.unlocked(own, type) || !this.affords(own, d) || !this.canPlace(own, type, tx, ty)) return null;
    this.pay(own, d);
    const b = this.addBuilding(own, type, tx, ty, false);
    this.build(workers, b);
    this.emit('place', b);
    return b;
  }
  upCost(own, up) { const l = (this.s.players[own][up] || 0) + 1, U = UPGRADES[up]; return Object.fromEntries(RES.filter(k => U[k]).map(k => [k, U[k] * l])); }
  // Mejorar el edificio. El paso al último nivel pide además acero.
  lvCost(b) { const L = LEVELUP[b.type], n = (b.lv || 0) + 1; return { amber: L.amber * n, wood: L.wood * n, ...(n > 1 ? { steel: 30 } : {}) }; }
  lvGain(b, k) { return (LEVELUP[b.type][k] || 0) * (b.lv || 0); }
  tool(own, k) { return this.s.players[own][k] || 0; }     // nivel de una herramienta
  costOf(b, t) { return t === 'lv' ? this.lvCost(b) : UPGRADES[t] ? this.upCost(b.own, t) : UNITS[t]; }
  timeOf(b, t) { return t === 'lv' ? LEVELUP[b.type].time * ((b.lv || 0) + 1) : (UPGRADES[t] || UNITS[t]).time; }
  train(b, type) {
    if (b.prog < 1 || b.q.length >= 5) return 'full';
    if (type === 'lv') {
      if (!this.allowed(b.own, type)) return 'needs';
      if ((b.lv || 0) >= LEVEL_MAX || b.q.includes(type)) return 'max';
    } else if (UPGRADES[type]) {
      if (!this.allowed(b.own, type)) return 'needs';
      if (this.tool(b.own, type) >= UPGRADES[type].max || this.s.ents.some(e => e.k === 'b' && e.own === b.own && e.q.includes(type))) return 'max';
    } else if (!this.unlocked(b.own, type)) return 'needs';
    const c = this.costOf(b, type);
    if (!this.affords(b.own, c)) return 'cost';
    this.pay(b.own, c);
    b.q.push(type);
    return null;
  }
  unqueue(b, i) {
    const t = b.q[i];
    if (!t) return;
    this.pay(b.own, this.costOf(b, t), 1);
    b.q.splice(i, 1);
    if (!i) b.qt = 0;
  }
  demolish(b) {
    if (b.prog < 1) { const d = BUILDINGS[b.type]; this.pay(b.own, Object.fromEntries(RES.map(k => [k, Math.floor((d[k] || 0) * 0.75)])), 1); }
    this.kill(b, null);
  }

  // ---------- búsquedas ----------
  nearTree(x, y, max = 16, skip = 0) {
    const X = Math.floor(x), Y = Math.floor(y), found = [];
    for (let j = -max; j <= max; j++) for (let i = -max; i <= max; i++) {
      const a = X + i, b = Y + j;
      if (!inMap(a, b) || !this.s.wood[idx(a, b)]) continue;
      if (this.blocked(a + 1, b) && this.blocked(a - 1, b) && this.blocked(a, b + 1) && this.blocked(a, b - 1)) continue;
      found.push([Math.hypot(a + 0.5 - x, b + 0.5 - y), idx(a, b)]);
    }
    if (!found.length) return null;
    found.sort((p, q) => p[0] - q[0]);
    return found[Math.min(skip, found.length - 1)][1];
  }
  nearVein(x, y, max = 99) {
    let best = null, bd = max, poor = null, pd = max;       // primero las que aún rinden bien
    for (const e of this.s.ents) if (e.k === 'v') {
      const d = this.gap(x, y, e);
      if (e.amt > 0) { if (d < bd) { bd = d; best = e; } } else if (d < pd) { pd = d; poor = e; }
    }
    return best || poor;
  }
  nearDrop(u) {
    let best = null, bd = 1e9;
    for (const e of this.s.ents) if (e.k === 'b' && e.own === u.own && e.prog >= 1 && BUILDINGS[e.type].drop) { const d = this.gap(u.x, u.y, e); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  enemyNear(own, x, y, r) {
    let best = null, bd = 1e9;
    for (const e of this.s.ents) {
      if (e.k === 'v' || e.own === own) continue;
      let d = this.gap(x, y, e);
      if (d > r) continue;
      if (e.k === 'b' && e.type !== 'tower') d += 20;        // primero, lo que se defiende
      else if (e.type === 'worker') d += 3;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------- bucle ----------
  emit(type, e, extra) { this.events.push({ type, x: e.x, y: e.y, own: e.own, k: e.k, u: e.type, id: e.id, ...extra }); }

  step() {
    const s = this.s;
    s.tick++;
    for (const e of s.ents.slice()) {
      if (e.dead) continue;
      if (e.burn > 0) {
        e.burn -= DT;
        if (s.tick % 10 === 0) { e.hp -= 1; if (e.hp <= 0) { this.kill(e, 1 - e.own); continue; } }
      }
      if (e.k === 'u') this.stepUnit(e); else if (e.k === 'b') this.stepBuilding(e);
    }
    this.separate();
    this.stepProj();
    if (s.tick % 5 === 0) { this.recount(); this.updateVis(); }
    if (s.tick % 20 === 0 && s.over === null) {
      if (s.level) this.stepLevel();
      else for (const o of [0, 1]) if (!s.ents.some(e => e.k === 'b' && e.own === o)) { s.over = 1 - o; this.events.push({ type: 'over', win: 1 - o }); break; }
    }
  }

  stepBuilding(b) {
    const d = BUILDINGS[b.type], p = this.s.players[b.own];
    if (b.prog < 1) return;
    if (d.gives && !b.off) {
      b.mk = (b.mk || 0) + DT * (1 + this.lvGain(b, 'rate'));
      if (b.mk >= d.every) {
        // la fundición no toca los últimos 80 de oro y madera, para no dejarte sin nada
        const ok = !d.uses || RES.every(k => !d.uses[k] || p[k] >= d.uses[k] + 80) && p.steel < d.stock;
        if (ok) {
          b.mk = 0;
          if (d.uses) this.pay(b.own, d.uses);
          this.pay(b.own, d.gives, 1);
          for (const k in d.gives) { p.stats[k] += d.gives[k]; this.emit('make', b, { r: k, n: d.gives[k] }); }
        } else b.mk = d.every;
      }
    }
    if (b.q.length) {
      const t = b.q[0], lv = t === 'lv', up = UPGRADES[t], time = this.timeOf(b, t);
      b.qt = Math.min(time, b.qt + DT * (lv || up ? 1 : 1 + this.lvGain(b, 'train')));
      if (b.qt >= time) {
        if (lv) {
          const more = d.hp * LEVEL_HP;
          b.lv = (b.lv || 0) + 1; b.max += more; b.hp += more; b.q.shift(); b.qt = 0; this.emit('upgrade', b, { up: t, lv: b.lv });
        } else if (up) { p[t] = (p[t] || 0) + 1; b.q.shift(); b.qt = 0; this.emit('upgrade', b, { up: t }); }
        else if (p.pop + UNITS[t].pop <= p.cap) { b.q.shift(); b.qt = 0; this.spawn(b, t); }
      }
    }
    if (d.dmg) {
      b.cd -= DT;
      if (b.cd <= 0) {
        const e = this.enemyNear(b.own, b.x, b.y, d.range + 1 + this.lvGain(b, 'range'));
        if (e && (e.k === 'u' || e.type === 'tower')) { b.cd = d.cd; this.shoot(b, e, d.dmg + this.lvGain(b, 'dmg') + p.atk * 2, 'ranged', 2); } else b.cd = 0.3;
      }
    }
  }
  spawn(b, t) {
    const p = this.s.players[b.own];
    const aim = b.rally || { x: b.x + (b.own ? -1 : 1), y: b.y + (b.own ? 1 : -1) };
    const a = Math.atan2(aim.y - b.y, aim.x - b.x), r = b.size * 0.75;
    const f = this.freeNear(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r) || [b.x, b.y];
    const u = this.addUnit(b.own, t, f[0], f[1]);
    p.stats.trained++;
    p.pop += UNITS[t].pop;
    if (t === 'worker') {
      const R = b.rally;
      if (R && R.tile != null && this.s.wood[R.tile]) this.gather([u], 'wood', R.tile);
      else if (R && !R.res) this.move([u], R.x, R.y);
      else { const v = (R && this.get(R.id)) || this.nearVein(b.x, b.y, 14); if (v) this.gather([u], 'amber', v.id); }
    } else if (b.rally) this.move([u], b.rally.x, b.rally.y, true);
    this.emit('spawn', u);
  }

  stepUnit(u) {
    const d = UNITS[u.type], p = this.s.players[u.own], s = this.s, o = u.o;
    u.px = u.x; u.py = u.y; u.mv = 0;
    if (u.cd > 0) u.cd -= DT;
    if (p.f === 'humanos' && u.hp < u.max && s.tick - Math.max(u.hitT, u.atkT) > 2 * TPS && s.tick % 10 === 0) u.hp = Math.min(u.max, u.hp + 2);
    const scan = (s.tick + u.id) % 8 === 0;
    switch (o.t) {
      case 'idle':
        if (this.next(u)) break;
        // un obrero ocioso del jugador repara lo que tenga cerca cuando ya no le están pegando
        if (scan && u.type === 'worker' && !p.ai) { const b = this.damaged(u.own, u.x, u.y, 9).find(e => s.tick - e.hitT > 5 * TPS); if (b) { this.repair([u], b); u.o.self = true; } }
        if (scan && u.type !== 'worker') {
          const e = this.enemyNear(u.own, u.x, u.y, d.sight);
          if (e) this.order(u, { t: 'attack', id: e.id, auto: { t: 'move', x: u.x, y: u.y }, ox: u.x, oy: u.y });
        }
        break;
      case 'move':
      case 'amove': {
        if (o.t === 'amove' && scan) {
          const e = this.enemyNear(u.own, u.x, u.y, d.sight);
          if (e) { this.order(u, { t: 'attack', id: e.id, auto: { ...o }, ox: u.x, oy: u.y }); break; }
        }
        if (this.travel(u, { x0: Math.floor(o.x), y0: Math.floor(o.y), x1: Math.floor(o.x) + 1, y1: Math.floor(o.y) + 1, r: 0 }, [o.x, o.y])) { this.order(u, { t: 'idle' }); if (!this.next(u) && o.seek) this.jobs([u], u.x, u.y, 4.5); }   // al llegar mira si hay faena
        break;
      }
      case 'attack': this.doAttack(u, d, p, scan); break;
      case 'gather': this.doGather(u); break;
      case 'build': this.doBuild(u); break;
    }
  }

  // Avanza por el camino. Devuelve true al terminar (haya llegado o no se pueda más).
  travel(u, goal, exact) {
    if (!u.path) {
      const r = findPath(this.wall, u.x, u.y, goal, exact);
      u.path = r.pts; u.pi = 0; u.ok = r.ok; u.st = 0; u.sx = u.x; u.sy = u.y;
    }
    if (u.pi >= u.path.length) return true;
    let left = UNITS[u.type].spd * DT;
    while (left > 0 && u.pi < u.path.length) {
      const [tx, ty] = u.path[u.pi], dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
      if (d < 0.02) { u.pi++; continue; }
      const m = Math.min(left, d), nx = u.x + (dx / d) * m, ny = u.y + (dy / d) * m;
      u.a = Math.atan2(dx, dy);
      if (this.wallAt(nx, ny)) { u.path = null; u.fails = (u.fails || 0) + 1; if (u.fails > 6) { u.fails = 0; return true; } break; }
      u.x = nx; u.y = ny; u.mv = 1; left -= m;
    }
    if (u.path && ++u.st >= 12) {                          // ¿atascado entre compañeros?
      const adv = Math.hypot(u.x - u.sx, u.y - u.sy), end = u.path[u.path.length - 1];
      u.st = 0; u.sx = u.x; u.sy = u.y;
      if (adv < 0.25) {
        if (Math.hypot(end[0] - u.x, end[1] - u.y) < 2.2) return true;
        u.path = null;
      }
    }
    return false;
  }

  doAttack(u, d, p, scan) {
    const o = u.o;
    let e = this.get(o.id);
    const done = () => this.order(u, o.auto || { t: 'idle' });
    if (!e) return done();
    let g = this.gap(u.x, u.y, e) - d.r;
    if (o.auto && scan && g > d.range + 0.2) {
      if (o.auto.t === 'move' && Math.hypot(u.x - o.ox, u.y - o.oy) > 10) return done();
      const n = this.enemyNear(u.own, u.x, u.y, d.sight);
      if (!n) return done();
      if (n !== e) { o.id = n.id; e = n; u.path = null; g = this.gap(u.x, u.y, e) - d.r; }
    }
    if (g <= d.range + (d.range < 1 ? 0.15 : 0)) {
      u.path = null; u.wait = 0;
      u.a = Math.atan2(e.x - u.x, e.y - u.y);
      if (u.cd <= 0) {
        u.cd = d.cd; u.atkT = this.s.tick;
        const dmg = d.dmg + (u.type === 'worker' ? 0 : p.atk * UPGRADES.atk.per);
        if (d.range < 1) this.hurt(e, dmg, u); else this.shoot(u, e, dmg, u.type, 0.8);
      }
      return;
    }
    const s = e.size || 1, X = e.size ? e.tx : Math.floor(e.x), Y = e.size ? e.ty : Math.floor(e.y);
    if (e.k === 'u' && u.path && (this.s.tick + u.id) % 10 === 0) u.path = null;
    if (this.travel(u, { x0: X, y0: Y, x1: X + s, y1: Y + s, r: 1 })) {
      u.path = null;
      u.wait = (u.wait || 0) + 1;                          // no llega: espera un poco y busca otra cosa
      if (u.wait > 25) { u.wait = 0; if (o.auto) { const n = this.enemyNear(u.own, u.x, u.y, d.range + 1.5); if (n && n !== e) o.id = n.id; else if (!u.ok) done(); } else if (!u.ok) done(); }
    }
  }

  shoot(src, e, dmg, kind, h) {
    this.s.proj.push({ x: src.x, y: src.y, sx: src.x, sy: src.y, h, id: e.id, tx: e.x, ty: e.y, dmg, kind, own: src.own, src: src.id, f: this.s.players[src.own].f, sp: kind === 'siege' ? 7 : 12 });
    this.emit('shoot', src, { kind });
  }
  stepProj() {
    const P = this.s.proj;
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i], e = this.get(q.id);
      if (e && q.kind !== 'siege') { q.tx = e.x; q.ty = e.y; }
      const dx = q.tx - q.x, dy = q.ty - q.y, d = Math.hypot(dx, dy), m = q.sp * DT;
      if (d > m) { q.x += (dx / d) * m; q.y += (dy / d) * m; continue; }
      P.splice(i, 1);
      const src = this.get(q.src) || { own: q.own };
      if (q.kind === 'siege') {
        const U = UNITS.siege;
        this.events.push({ type: 'boom', x: q.tx, y: q.ty, f: q.f });
        for (const t of this.s.ents.slice()) {
          if (t.k === 'v' || t.own === q.own) continue;
          const g = this.gap(q.tx, q.ty, t);
          if (g < U.splash) this.hurt(t, q.dmg * (t.k === 'b' ? U.vsB : 1) * (g < 0.5 ? 1 : 0.6), src);
        }
      } else if (e) this.hurt(e, q.dmg, src);
    }
  }
  hurt(e, dmg, src) {
    if (e.dead) return;
    const p = this.s.players[e.own], s = this.s;
    const arm = e.k === 'u' ? UNITS[e.type].arm + (e.type === 'worker' ? 0 : p.arm) : BUILDINGS[e.type].arm;
    e.hp -= Math.max(1, dmg - arm);
    e.hitT = s.tick;
    if (s.players[src.own].f === 'orcos' && e.k === 'u') e.burn = 1.2;
    this.emit('hit', e, { f: s.players[src.own].f });
    if (e.hp <= 0) return this.kill(e, src.own);
    if (e.k === 'u' && e.type !== 'worker' && e.o.t === 'idle' && src.id) this.order(e, { t: 'attack', id: src.id, auto: { t: 'move', x: e.x, y: e.y }, ox: e.x, oy: e.y });
  }
  kill(e, by) {
    if (e.dead) return;
    if (by !== null && by !== undefined) this.s.players[by].stats.kills++;
    this.s.players[e.own].stats.lost++;
    this.emit('die', e, { f: this.s.players[e.own].f, size: e.size || 1 });
    this.remove(e);
  }

  // Sitio propio alrededor de lo que se trabaja (veta, árbol o edificio). Reparte a los obreros por
  // los lados: puntúa mejor lo cercano, pero también lo que queda lejos de los compañeros.
  claim(u, t) {
    const S = t.size, busy = [], out = [];
    for (const e of this.s.ents) if (e.k === 'u' && e !== u && e.o.sp && Math.abs(e.o.sp[0] - u.x) < 40) busy.push(e.o.sp);
    for (const d of [0.42, 1.04]) {                        // primera fila y, si está llena, otra detrás
      const L = S + 2 * d, n = Math.max(1, Math.floor(L / ELBOW)), a = t.tx - d, b = t.ty - d;
      for (let side = 0; side < 4; side++) for (let i = 0; i < n; i++) {
        const k = (L * i) / n, [x, y] = side === 0 ? [a + k, b] : side === 1 ? [a + L, b + k] : side === 2 ? [a + L - k, b + L] : [a, b + L - k];
        if (this.wallAt(x, y) || (u.o.no || []).some(q => Math.hypot(q[0] - x, q[1] - y) < 0.1)) continue;
        let near = 2.2;
        for (const q of busy) near = Math.min(near, Math.hypot(q[0] - x, q[1] - y));
        if (near >= ELBOW - 0.04) out.push([Math.hypot(x - u.x, y - u.y) - near * 1.1, x, y]);
      }
      if (out.length) break;
    }
    out.sort((p, q) => p[0] - q[0]);
    return out[0] ? out[0].slice(1) : null;
  }
  // Lleva al obrero a su sitio. Devuelve 1 si ya puede trabajar, 0 si va de camino y -1 si no hay forma de llegar.
  settle(u, t) {
    const o = u.o, key = t.tx + t.ty * N, there = () => this.gap(u.x, u.y, t) < REACH;
    if (o.sk !== key) { o.sk = key; o.sp = this.claim(u, t); o.no = null; u.path = null; }
    if (!o.sp) {                                           // todo ocupado: se arrima como pueda
      if (there()) { u.path = null; return 1; }
      return this.travel(u, { x0: t.tx, y0: t.ty, x1: t.tx + t.size, y1: t.ty + t.size, r: 1 }) ? -1 : 0;
    }
    const [x, y] = o.sp;
    if (Math.hypot(x - u.x, y - u.y) < 0.06) { u.path = null; return 1; }
    const X = Math.floor(x), Y = Math.floor(y);
    if (!this.travel(u, { x0: X, y0: Y, x1: X + 1, y1: Y + 1, r: 0 }, o.sp)) return 0;
    const ok = u.ok; u.path = null;
    if (Math.hypot(x - u.x, y - u.y) < 0.06) return 1;
    if (ok && there()) { o.sp = [u.x, u.y]; return 1; }
    (o.no ||= []).push(o.sp);                              // no se llega a ese sitio: probar otro
    o.sp = o.no.length < 6 ? this.claim(u, t) : null;
    return 0;
  }

  doGather(u) {
    const o = u.o, s = this.s, p = s.players[u.own];
    if (o.ph === 'ret') {
      const b = this.get(o.drop) || this.nearDrop(u);
      if (!b) { this.next(u); return; }
      o.drop = b.id;
      if (this.gap(u.x, u.y, b) < REACH) {
        const n = u.carry.n + (u.carry.r === 'wood' ? Math.round(u.carry.n * ((BUILDINGS[b.type].bonus || 0) + this.lvGain(b, 'bonus'))) : 0);
        p[u.carry.r] += n; p.stats[u.carry.r] += n;
        this.emit('drop', u, { r: u.carry.r });
        u.carry = null; o.ph = 'go'; o.sk = null; o.full = false; o.drop = null; u.path = null; u.fails = 0;
        this.next(u);                                      // con trabajos pendientes, un viaje y al siguiente
      } else if (this.travel(u, { x0: b.tx, y0: b.ty, x1: b.tx + b.size, y1: b.ty + b.size, r: 1 })) { u.path = null; o.drop = null; }
      return;
    }
    let t;
    if (o.res === 'wood') {
      if (o.tile === null || !s.wood[o.tile]) { o.tile = this.freeTree(u); u.path = null; o.w = 0; }
      if (o.tile === null) return this.order(u, { t: 'idle' });
      t = { tx: o.tile % N, ty: (o.tile / N) | 0, size: 1 };
    } else {
      t = this.get(o.id);
      if (!t) { t = this.nearVein(u.x, u.y, 14); u.path = null; o.w = 0; if (!t) { if (u.carry) o.ph = 'ret'; else this.order(u, { t: 'idle' }); return; } o.id = t.id; }
    }
    const at = this.settle(u, t);
    if (o.res === 'wood' && !o.sp && !o.full) { o.full = true; o.tile = this.freeTree(u); u.path = null; return; }     // árbol sin hueco: otro cercano
    if (at > 0) {
      u.fails = 0;
      u.a = Math.atan2(t.tx + t.size / 2 - u.x, t.ty + t.size / 2 - u.y);
      o.w = (o.w || 0) + DT; u.work = o.res;
      if (Math.floor(o.w / 0.8) !== Math.floor((o.w - DT) / 0.8)) { u.atkT = s.tick; this.emit('work', u, { r: o.res, tx: t.tx + t.size / 2, ty: t.ty + t.size / 2 }); }
      const kind = o.res === 'wood' ? 'axe' : 'pick', tl = this.tool(u.own, kind);
      if (o.w >= DIG[o.res] / (1 + tl * UPGRADES[kind].per)) {
        o.w = 0;
        let n = LOAD + tl;
        if (o.res === 'wood') {
          n = Math.min(n, s.wood[o.tile]); s.wood[o.tile] -= n;
          if (!s.wood[o.tile]) this.events.push({ type: 'tree', tile: o.tile });
        } else if (t.amt > 0) { n = Math.min(n, t.amt); t.amt -= n; if (!t.amt) this.emit('dry', t); }
        else {                                             // veta agotada: siempre queda un poco, para que nadie se atasque
          n = 3;
          const v = this.nearVein(u.x, u.y, 14); if (v && v.amt > 0) o.id = v.id;
        }
        u.carry = { r: o.res, n }; o.ph = 'ret'; o.sp = o.sk = null;
      }
    } else if (at < 0) {
      const bad = !u.ok;
      u.path = null; o.sk = null;
      if (bad) {
        o.miss = (o.miss || 0) + 1;
        if (o.miss > 3) return this.order(u, { t: 'idle' });
        if (o.res === 'wood') o.tile = this.freeTree(u);
      }
    }
  }
  // El árbol más cercano que tenga hueco para otro leñador
  freeTree(u) {
    let first = null;
    for (let k = 0; k < 10; k++) {
      const t = this.nearTree(u.x, u.y, 16, k);
      if (t === null || t === first) break;
      first ??= t;
      if (this.claim(u, { tx: t % N, ty: (t / N) | 0, size: 1 })) return t;
    }
    return first;
  }

  doBuild(u) {
    const b = this.get(u.o.id);
    if (!b) return this.order(u, { t: 'idle' });
    if (b.prog >= 1 && b.hp >= b.max) return this.afterBuild(u, b);
    const at = this.settle(u, b);
    if (at > 0) {
      u.a = Math.atan2(b.x - u.x, b.y - u.y);
      u.work = 'build';
      if ((this.s.tick + u.id) % 14 === 0) { u.atkT = this.s.tick; this.emit('work', u, { r: 'build', tx: b.x, ty: b.y }); }
      const f = DT / BUILDINGS[b.type].time * (1 + this.tool(u.own, 'hammer') * UPGRADES.hammer.per);
      if (b.prog < 1) {
        b.prog += f; b.hp = Math.min(b.max, b.hp + b.max * 0.9 * f);
        if (b.prog >= 1) { b.prog = 1; this.recount(); this.emit('built', b); this.afterBuild(u, b); }
      } else {
        b.hp = Math.min(b.max, b.hp + b.max * f * 0.6);
        if (b.hp >= b.max) this.emit('fixed', b);
      }
    } else if (at < 0) {
      if (!u.ok) this.order(u, { t: 'idle' }); else { u.path = null; u.o.sk = null; }
    }
  }
  afterBuild(u, b) {
    if (this.next(u)) return;
    if (u.o.rep) {
      const more = this.damaged(u.own, u.x, u.y, 12)[0], back = u.o.back;
      if (more) return this.repair([u], more);
      if (back) return this.gather([u], back.res, back.res === 'wood' ? back.tile : back.id);
    }
    const next = this.s.ents.filter(e => e.k === 'b' && e.own === u.own && e.prog < 1).sort((p, q) => this.gap(u.x, u.y, p) - this.gap(u.x, u.y, q))[0];
    if (next && this.gap(u.x, u.y, next) < 12) return this.build([u], next);
    const v = this.nearVein(u.x, u.y, 9), t = this.nearTree(u.x, u.y, 9);
    if (b.type !== 'depot' && v && this.s.players[u.own].amber <= this.s.players[u.own].wood) return this.gather([u], 'amber', v.id);
    if (t !== null) return this.gather([u], 'wood', t);
    if (v) return this.gather([u], 'amber', v.id);
    this.order(u, { t: 'idle' });
  }

  // Empuja con suavidad a las unidades que se pisan. Los obreros en faena no se mueven de su sitio;
  // los que van y vienen se esquivan siempre por el mismo lado, para no atascarse de frente.
  separate() {
    const busy = e => e.o.t === 'gather' || e.o.t === 'build', cells = new Map(), us = this.s.ents.filter(e => e.k === 'u' && (!busy(e) || e.mv));
    for (const u of us) { const k = (u.x | 0) + (u.y | 0) * N; const c = cells.get(k); if (c) c.push(u); else cells.set(k, [u]); }
    for (const u of us) {
      const X = u.x | 0, Y = u.y | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const c = cells.get(X + i + (Y + j) * N);
        if (!c) continue;
        for (const v of c) {
          if (v.id <= u.id) continue;
          let dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy);
          const bu = busy(u), bv = busy(v);
          if (bu !== bv) continue;
          const min = bu ? 0.5 : UNITS[u.type].r + UNITS[v.type].r;
          if (d >= min) continue;
          if (d < 0.01) { dx = Math.cos(u.id); dy = Math.sin(u.id); d = 1; }
          if (bu) [dx, dy] = [dx * 0.4 - dy * 0.5, dy * 0.4 + dx * 0.5];
          const f = ((min - d) / d) * 0.3, fu = u.mv === v.mv ? 0.5 : u.mv ? 0.75 : 0.25;
          this.nudge(u, -dx * f * fu * 2, -dy * f * fu * 2);
          this.nudge(v, dx * f * (1 - fu) * 2, dy * f * (1 - fu) * 2);
        }
      }
    }
  }
  nudge(u, dx, dy) {
    if (!this.wallAt(u.x + dx, u.y)) u.x += dx;
    if (!this.wallAt(u.x, u.y + dy)) u.y += dy;
  }

  updateVis() {
    const v = this.s.vis;
    for (let i = 0; i < v.length; i++) if (v[i] === 2) v[i] = 1;
    for (const e of this.s.ents) {
      if (e.own !== 0) continue;
      const r = e.k === 'u' ? UNITS[e.type].sight : e.prog >= 1 ? BUILDINGS[e.type].sight : 3;
      const X = Math.floor(e.x), Y = Math.floor(e.y);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 1 && inMap(X + i, Y + j)) v[idx(X + i, Y + j)] = 2;
    }
    for (const e of this.s.ents) if (e.k !== 'u' && !e.seen && this.visible(e)) e.seen = true;
  }
  visible(e) {
    const v = this.s.vis;
    if (!e.size) return v[idx(Math.floor(e.x), Math.floor(e.y))] === 2;
    for (let j = 0; j < e.size; j++) for (let i = 0; i < e.size; i++) if (v[idx(e.tx + i, e.ty + j)] === 2) return true;
    return false;
  }
}
export { GRASS, SAND, WATER, ROCK, idx };
