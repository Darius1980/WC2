// Une simulación, dibujo, sonido e interfaz.
import { N, DT, TPS, RES, RES_NAME, FACTIONS, UNITS, BUILDINGS, BUILD_ORDER, UPGRADES, TOOLS, LEVELUP, LEVEL_MAX, NAMES } from './data.js';
import { LEVELS } from './levels.js';
import { Sim, idx, QUEUE } from './sim.js';
import { KINDS } from './map.js';
import { stepAI } from './ai.js';
import { Renderer } from './render.js';
import { Sound } from './audio.js';
import { Voices } from './voices.js';
import { Input } from './input.js';

const $ = id => document.getElementById(id);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('cenizaycorona.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('cenizaycorona.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento: se juega igual */ } },
  del(k) { try { localStorage.removeItem('cenizaycorona.' + k); } catch { /* nada */ } },
};
const cfg = Object.assign({ f: 'humanos', done: {}, tips: true, sfx: true, voice: true, music: 1, speed: 1, gfx: 'auto' }, store.get('cfg'));
if (!FACTIONS[cfg.f]) cfg.f = 'humanos';
const MUSIC = [0, 0.3, 0.6];                                       // volumen de la música: no, suave, alta
const other = f => (f === 'humanos' ? 'orcos' : 'humanos');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

const R = new Renderer($('game')), snd = new Sound(), voz = new Voices(snd);
let img, sim, mode = 'menu', paused = false, sel = [], placing = null, onlyMove = false, chain = false, tip = 0, alertT = -99, raidT = -99, warT = -99, sig = '', lvl = 0, pick0 = -1, goalH = '';

const G = window.juego = {
  voz, snd,                                  // también útil para probar desde la consola
  get sim() { return sim; }, get R() { return R; }, get sel() { return sel; }, get mode() { return mode; },
  select, command, tapAt, canOrder: () => !placing && mineSel().length > 0, startPlacing, movePlacing, fixPlacing, endPlacing, get placing() { return placing; }, boxSelect, sameType,
  fast(sec) { for (let i = 0; i < sec * TPS; i++) { sim.step(); stepAI(sim); react(true); } },
};

// ---------- portada ----------
function diorama() {
  sim = Sim.create({ map: 'portada', seed: 4, players: [{ f: 'humanos' }, { f: 'orcos' }] });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (Math.hypot(x - 31.5, y - 31.5) < 12.5 && Math.hypot(x - 31.5, y - 31.5) > 0) { const d = Math.abs(x + y - 63) + Math.abs(x - y) * 0.2; if (d < 13) sim.s.wood[idx(x, y)] = 0; }
  const b = (o, t, x, y) => sim.addBuilding(o, t, x, y, true), u = (o, t, x, y, a) => { sim.addUnit(o, t, x, y).a = a; };
  b(0, 'hq', 23, 34); b(0, 'tower', 28, 37); b(0, 'house', 21, 38); b(1, 'hq', 36, 24); b(1, 'tower', 33, 23); b(1, 'house', 40, 28);
  for (let i = 0; i < 3; i++) { u(0, 'melee', 28.6 + i * 1.1, 32.4 + i * 1.1, 2.3); u(0, 'ranged', 27.4 + i * 1.1, 33.6 + i * 1.1, 2.3); u(1, 'melee', 32 + i * 1.1, 29 + i * 1.1, -0.9); u(1, 'ranged', 33.2 + i * 1.1, 27.9 + i * 1.1, -0.9); }
  u(0, 'siege', 26.8, 31.4, 2.3); u(1, 'siege', 37.6, 32, -0.9); u(0, 'rider', 31.6, 36.6, 2.3); u(1, 'rider', 31.6, 27.2, -0.9); u(0, 'worker', 25, 39, 0.4); u(1, 'worker', 35, 28.6, -0.2);
  R.load(sim, { fog: false });
}
function showMenu() {
  mode = 'menu'; paused = false; sel = []; endPlacing();
  $('hud').hidden = true; $('modal').hidden = true; $('menu').hidden = false;
  const sv = store.get('save'); $('resume').hidden = !(sv && sv.v === 3);
  diorama(); drawMenu();
}
function drawMenu() {
  const fs = $('factions'); fs.innerHTML = '';
  for (const [k, f] of Object.entries(FACTIONS)) {
    const b = el('button', '', `<img alt="" src="${img[k + '.melee']}"><img alt="" src="${img[k + '.hq']}"><b>${f.race}</b><span>${f.name}. ${f.trait}</span>`);
    b.style.setProperty('--d', f.dark); b.setAttribute('aria-pressed', cfg.f === k);
    b.onclick = () => { cfg.f = k; pick0 = -1; unlock(); snd.play('tap'); save(); drawMenu(); };
    fs.append(b);
  }
  const open = cfg.done[cfg.f] || 0, max = Math.min(open, LEVELS.length - 1);
  if (pick0 > max || pick0 < 0) pick0 = max;
  $('levels').innerHTML = '';
  LEVELS.forEach((L, i) => {
    const b = el('button', i < open ? 'done' : i > open ? 'lock' : '', i > open ? '<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0110 0v2h2v11H5V10zm2.5 0h5V8a2.5 2.5 0 00-5 0z"/></svg>' : i + 1);
    b.setAttribute('aria-pressed', i === pick0); b.setAttribute('aria-label', `Nivel ${i + 1}: ${L.name}${i > open ? ', bloqueado' : ''}`);
    b.disabled = i > open;
    b.onclick = () => { pick0 = i; unlock(); snd.play('tap'); drawMenu(); };
    $('levels').append(b);
  });
  $('about').innerHTML = `<b>${pick0 + 1}. ${LEVELS[pick0].name}</b><span>${LEVELS[pick0].text}</span>`;
}
const unlock = () => { snd.unlock(); voz.unlock(); };
const save = () => store.set('cfg', cfg);

function start(loaded) {
  if (loaded) lvl = loaded.s.level.i;
  const L = LEVELS[lvl];
  const kinds = KINDS.filter(k => k !== cfg.kind), kind = L.map === 'azar' ? kinds[(Math.random() * kinds.length) | 0] : L.map;
  if (!loaded) { cfg.kind = kind; save(); }
  sim = loaded || Sim.create({ map: kind, seed: (Math.random() * 1e6) | 0, level: L, players: [{ f: cfg.f }, { f: other(cfg.f), ai: L.foe }] });
  sim.s.level.i = lvl;
  voz.ready(sim.s.players[0].f);
  mode = 'play'; paused = false; sel = []; tip = 0; goalH = ''; onlyMove = chain = false; sig = ''; alertT = raidT = warT = -99; toastT = 0;
  document.documentElement.style.setProperty('--me', FACTIONS[me().f].color);
  R.load(sim); mini.base = null;
  const hq = sim.mine(0, e => e.k === 'b')[0];
  R.look.x = hq ? hq.x : N / 2; R.look.z = hq ? hq.y + 3 : N / 2; R.look.d = R.w < R.h ? 25 : 22;
  $('menu').hidden = true; $('modal').hidden = true; $('hud').hidden = false; $('mapBox').classList.remove('big'); $('mapBig').setAttribute('aria-expanded', false);
  drawPanel(); layout();
  if (!loaded) brief();
}
function brief() {
  const L = LEVELS[lvl];
  paused = true;
  modal(`<p class="lv">Nivel ${lvl + 1} de ${LEVELS.length}</p><h2>${L.name}</h2><p>${L.text}</p><ul class="list">${L.goals.map(g => `<li>${goalText(g, sim.goal(g)).replace(/: \d+(\/\d+)?$/, '')}</li>`).join('')}</ul>`, [['Empezar', close]]);
}
const me = () => sim.s.players[0];

// ---------- selección y órdenes ----------
function select(list, center) {
  sel = list.filter(e => e && !e.dead); chain = false;
  R.sel = new Set(sel.map(e => e.id)); sig = '';
  if (cfg.hold !== 1 && mode === 'play' && mineSel().length) { cfg.hold = 1; save(); toast('Mantén pulsado un sitio, o clic derecho, y tus elegidos irán a trabajar o luchar allí'); }
  if (center && sel.length) { R.look.x = sel.reduce((a, e) => a + e.x, 0) / sel.length; R.look.z = sel.reduce((a, e) => a + e.y, 0) / sel.length + 1; }
}
const mineSel = () => sel.filter(e => e.own === 0 && e.k === 'u');

function pick(sx, sy) {
  let best = null, bd = 1e9;
  const u = Math.abs(R.toScreen(R.look.x + 1, R.look.z)[0] - R.toScreen(R.look.x, R.look.z)[0]);      // píxeles por casilla
  for (const e of sim.s.ents) if (e.k === 'u' && (e.own === 0 || sim.visible(e))) {
    const [x, y] = R.toScreen(e.x, e.y, 0.5), d = Math.hypot(x - sx, y - sy);
    if (d < Math.max(24, u * 0.75) && d < bd) { bd = d; best = e; }
  }
  const [gx, gy] = R.toGround(sx, sy);
  if (best && bd < u * 0.55) return { e: best };
  for (const dy of [0, 0.8, 1.7]) for (const e of sim.s.ents) if (e.size && (e.own === 0 || e.seen) && gx > e.tx - 0.1 && gx < e.tx + e.size + 0.1 && gy + dy > e.ty && gy + dy < e.ty + e.size + 0.1 && (dy < 1 || e.size > 1)) return { e };
  if (best) return { e: best };
  for (const dy of [0, 0.7]) { const X = Math.floor(gx), Y = Math.floor(gy + dy); if (X >= 0 && Y >= 0 && X < N && Y < N && sim.s.wood[idx(X, Y)] && sim.s.vis[idx(X, Y)]) return { tile: idx(X, Y), x: X + 0.5, y: Y + 0.5 }; }
  return { x: Math.max(0.5, Math.min(N - 0.5, gx)), y: Math.max(0.5, Math.min(N - 0.5, gy)) };
}

const adding = () => chain || input.keys.has('shift');            // ¿la orden va a la cola?
function queued(q) {                                               // cuenta qué ha pasado con una orden que podía ir a la cola
  if (q.n) { const m = Math.max(...mineSel().map(u => (u.todo || []).length), 1); toast(`Pendiente: ${m} de ${QUEUE} en su cola`); }
  else if (q.full && !q.now) deny(`Su cola está llena: ${QUEUE} trabajos pendientes`);
}
function command(t, smart) {                                       // devuelve true si había a quién ordenar
  const us = mineSel();
  if (us.length) { const q = sim.give(us, () => orderTo(us, t, smart), adding()); queued(q); return q.r; }
  const b = sel[0];
  if (b && b.own === 0 && b.k === 'b' && b.prog >= 1 && (b.type === 'hq' || b.type === 'barracks') && !(t.e && t.e.k !== 'v')) {
    b.rally = t.tile !== undefined ? { x: t.x, y: t.y, tile: t.tile, res: 'wood' } : t.e ? { x: t.e.x, y: t.e.y, id: t.e.id, res: 'amber' } : { x: t.x, y: t.y };
    R.ping(b.rally.x, b.rally.y, '#ffd15a'); toast('Las nuevas tropas irán aquí'); snd.play('go');
    return true;
  }
  return false;
}
function orderTo(us, t, smart) {
  const ws = us.filter(u => u.type === 'worker');
  if (t.e && t.e.own === 1) { sim.attack(us, t.e); R.ping(t.e.x, t.e.y, '#ff5a4a'); }
  else if (t.e && t.e.k === 'v') { if (ws.length) sim.gather(ws, 'amber', t.e.id); const r = us.filter(u => u.type !== 'worker'); if (r.length) sim.move(r, t.e.x, t.e.y + 2, true); R.ping(t.e.x, t.e.y, '#ffd15a'); }
  else if (t.tile !== undefined) { if (ws.length) sim.gather(ws, 'wood', t.tile); const r = us.filter(u => u.type !== 'worker'); if (r.length) sim.move(r, t.x, t.y, true); R.ping(t.x, t.y, '#ffd15a'); }
  else if (t.e && t.e.k === 'b' && ws.length && (!smart || t.e.prog < 1 || t.e.hp < t.e.max || (BUILDINGS[t.e.type].drop && ws.some(w => w.carry)))) {
    if (t.e.prog < 1) sim.build(ws, t.e);
    else if (t.e.hp < t.e.max) { sim.repair(ws, t.e); toast('A reparar: ' + NAMES[me().f][t.e.type][0]); }
    else if (BUILDINGS[t.e.type].drop && ws.some(w => w.carry)) ws.forEach(w => { if (w.carry) sim.order(w, { t: 'gather', res: w.carry.r, tile: null, id: null, ph: 'ret', drop: t.e.id }); });
    else return false;
    R.ping(t.e.x, t.e.y, '#7dffb0');
  } else if (smart && (t.x !== undefined || t.e)) {
    const x = t.x ?? t.e.x, y = t.y ?? t.e.y;
    if (onlyMove && us.length > ws.length) { sim.move(us, x, y); R.ping(x, y, '#ffffff'); }
    else { const r = sim.smart(us, x, y); R.ping(x, y, { work: '#ffd15a', fight: '#ff5a4a', go: '#7dffb0' }[r]); snd.play('go'); say(us, r === 'fight' ? 'ataca' : 'va'); return true; }
  } else if (t.x !== undefined) { sim.move(us, t.x, t.y, !onlyMove); R.ping(t.x, t.y, onlyMove ? '#ffffff' : '#7dffb0'); }
  else return false;
  snd.play('go'); say(us, t.e && t.e.own === 1 && us.some(u => u.type !== 'worker') ? 'ataca' : 'va');
  return true;
}
function tapAt(sx, sy, forced) {
  if (placing) { const [x, y] = R.toGround(sx, sy); movePlacing(x, y); fixPlacing(); return; }
  const t = pick(sx, sy);
  if (forced) return command(t, true);
  if (t.e && t.e.own === 0 && t.e.k === 'u') { select([t.e]); snd.play('tap'); say(sel, 'elige'); return; }
  if (command(t)) return;
  if (t.e) { select([t.e]); snd.play('tap'); } else if (!mineSel().length) select([]);
}
function onScreen(e) { const [x, y] = R.toScreen(e.x, e.y); return x > 0 && y > 0 && x < R.w && y < R.h - $('bottom').offsetHeight; }
function sameType(sx, sy) { const t = pick(sx, sy); if (t.e && t.e.own === 0 && t.e.k === 'u') { select(sim.mine(0, e => e.k === 'u' && e.type === t.e.type && onScreen(e))); say(sel, 'elige'); return true; } return false; }
function boxSelect(x0, y0, x1, y1) {
  const [a, b, c, d] = [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)];
  let l = sim.mine(0, e => { if (e.k !== 'u') return false; const [x, y] = R.toScreen(e.x, e.y, 0.4); return x > a && x < c && y > b && y < d; });
  if (l.some(e => e.type !== 'worker')) l = l.filter(e => e.type !== 'worker');       // si hay soldados, deja a los obreros en paz
  if (l.length) { select(l); snd.play('tap'); say(l, 'elige'); }
  setBoxMode(false);
}
function setBoxMode(on) { input.boxMode = on; $('qBox').classList.toggle('on', on); if (on) toast('Arrastra el dedo para rodear a tus tropas'); }

// ---------- construir ----------
function startPlacing(type) {
  const d = BUILDINGS[type];
  if (!sim.unlocked(0, type)) return deny(`Antes necesitas: ${NAMES[me().f][d.needs][0]}`);
  if (!sim.affords(0, d)) return deny(lack(d));
  const s = d.size, w = mineSel()[0] || R.look;
  const cx = w.x, cy = w.y ?? w.z;
  let best = [Math.round(cx), Math.round(cy)], bd = 1e9;
  for (let y = 0; y < N - s; y++) for (let x = 0; x < N - s; x++) { const q = Math.hypot(x + s / 2 - cx, y + s / 2 - cy - 1); if (q < bd && q > s * 0.6 && sim.canPlace(0, type, x, y)) { bd = q; best = [x, y]; } }
  // Con ratón el edificio sigue al cursor hasta el primer clic; con el dedo sale ya en un hueco libre. La V lo confirma.
  placing = { type, s, tx: best[0], ty: best[1], set: !byMouse };
  R.setGhost({ f: me().f, type });
  if (!byMouse) R.look.x = placing.tx + s / 2, R.look.z = placing.ty + s / 2 + 1.5;
  $('placing').hidden = false; $('bottom').style.visibility = 'hidden';
  updateGhost();
}
function movePlacing(x, y) { placing.tx = Math.max(0, Math.min(N - placing.s, Math.round(x - placing.s / 2))); placing.ty = Math.max(0, Math.min(N - placing.s, Math.round(y - placing.s / 2))); updateGhost(); }
function updateGhost() {
  const ok = sim.canPlace(0, placing.type, placing.tx, placing.ty);
  placing.ok = ok; R.moveGhost(placing.tx, placing.ty, ok); drawYes();
  $('placing').firstElementChild.textContent = ok ? `${NAMES[me().f][placing.type][0]}: ${placing.set ? 'pulsa la V para construir o toca otro sitio' : 'haz clic donde la quieras'}` : 'Aquí no cabe. Busca un hueco libre';
}
let byMouse = false;
addEventListener('pointerdown', e => { byMouse = e.pointerType === 'mouse'; }, true);
function fixPlacing() {                                            // deja el edificio en ese sitio, a falta de confirmar
  placing.set = true; updateGhost();
  if (placing.ok) snd.play('tap'); else { if (byMouse) placing.set = false; deny('Aquí no cabe'); }
}
function drawYes() {                                               // la V acompaña al edificio, siempre dentro de la pantalla
  const b = $('pYes'), P = placing;
  b.hidden = !(P && P.set && P.ok);
  if (b.hidden) return;
  const [x, y] = R.toScreen(P.tx + P.s / 2, P.ty + P.s);
  b.style.transform = `translate(${Math.max(40, Math.min(R.w - 40, x))}px,${Math.max(70, Math.min(R.h - $('placing').offsetHeight - 74, y + 6))}px)`;
}
function endPlacing() { placing = null; R.setGhost(null); $('placing').hidden = true; drawYes(); $('bottom').style.visibility = ''; }
function confirmPlacing() {
  if (!placing || !placing.set || !placing.ok) return;
  let ws = mineSel().filter(u => u.type === 'worker');
  if (!ws.length) ws = sim.mine(0, e => e.type === 'worker').slice(0, 1);
  if (ws.length && ws.every(u => u.o.t === 'build' && (u.todo || []).length >= QUEUE)) return deny(`Su cola está llena: ${QUEUE} trabajos pendientes`);
  const q = sim.give(ws, () => sim.place(0, placing.type, placing.tx, placing.ty, ws), adding());
  if (q.r) { snd.play('place'); endPlacing(); queued(q); }
  else { deny(sim.affords(0, BUILDINGS[placing.type]) ? 'Aquí no cabe' : lack(BUILDINGS[placing.type])); updateGhost(); }
}
const lack = c => { const p = me(), l = RES.filter(k => (c[k] || 0) > p[k]); if (l.length) voz.say(me().f, 'falta_' + l[0]); return 'Te falta ' + l.map(k => `${Math.ceil(c[k] - p[k])} de ${RES_NAME[k]}`).join(' y '); };
const deny = m => { toast(m, true); snd.play('no'); };
const say = (l, k) => { const u = l.find(e => e.own === 0 && e.k === 'u'); if (u) voz.say(me().f, (u.type === 'worker' && !l.some(e => e.type !== 'worker') ? 'obrero_' : 'soldado_') + k); };

// ---------- panel ----------
const IC = {
  fight: '<svg viewBox="0 0 24 24"><path d="M3 3l9 9-2 2-7-7zm18 0v4l-9 9 2 2-2 2-3-3-4 4-2-2 4-4-3-3 2-2 2 2 9-9z"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><path d="M5 5h14v14H5z"/></svg>',
  go: '<svg viewBox="0 0 24 24"><path d="M5 3h2v18H5zm3 1h11l-3 4 3 4H8z"/></svg>',
  fix: '<svg viewBox="0 0 24 24"><path d="M14 3l7 7-2 2-2-2L7 20l-3-3L14 7l-2-2z"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 3l8 8h-5v5H9v-5H4zM9 18h6v3H9z"/></svg>',
  chain: '<svg viewBox="0 0 24 24"><path d="M3 5h11v3H3zm0 5.500h11v3H3zM3 16h7v3H3zm13-3h3v3h3v3h-3v3h-3v-3h-3v-3h3z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14l-1 14H6zM9 3h6l1 2h4v1H4V5h4z"/></svg>',
};
const cost = c => `<em>${RES.filter(k => c[k]).map(k => `<u class="${me()[k] < c[k] ? 'no' : ''}"><img alt="${RES_NAME[k]}" src="${img[k]}">${c[k]}</u>`).join('')}</em>`;
function drawPanel() {
  sel = sel.filter(e => !e.dead);
  if (R.sel.size !== sel.length) R.sel = new Set(sel.map(e => e.id));
  const p = me(), f = p.f, a = sel[0], nm = NAMES[f];
  const can = c => (sim.affords(0, c) ? 1 : 0);
  const broken = sim.damaged(0, 0, 0, 999).length > 0, hurt = a && a.k === 'b' && a.own === 0 && a.prog >= 1 && a.hp < a.max;
  const key = !a ? 'none' : [broken, hurt, chain, a.k === 'u' && a.own === 0 && sel.map(e => (e.todo || []).map(o => o.t + (o.id || '')).join()).join(';'), sel.map(e => e.id).join(), a.k, a.own, a.prog < 1, onlyMove, a.q && a.q.join(), BUILD_ORDER.map(t => can(BUILDINGS[t]) + '' + +sim.unlocked(0, t)).join(''), Object.values(UNITS).map(can).join(''), p.atk, p.arm, a.off, a.lv, TOOLS.map(k => p[k]).join(), Object.keys(UPGRADES).map(k => can(sim.upCost(0, k))).join(''), a.k === 'b' && a.own === 0 && can(sim.lvCost(a))].join('|');
  if (key !== sig) {
    sig = key;
    const info = $('info'), acts = $('acts'), sc = acts.scrollLeft;
    info.innerHTML = ''; acts.innerHTML = '';
    const add = (html, fn, cls = '') => { const b = el('button', 'act ' + cls, html); b.setAttribute('aria-label', b.querySelector('span').textContent); b.onclick = () => { fn(); sig = ''; drawPanel(); }; acts.append(b); return b; };
    if (!a) {
      info.append(el('div', '', '<b>Nada seleccionado</b><small>Toca una tropa o un edificio. Arrastra para moverte y pellizca para acercar.</small>'));
    } else {
      const own = a.own === 0, F = a.k === 'v' ? null : sim.s.players[a.own].f, one = sel.length === 1;
      const T = a.k === 'v' ? ['Veta de oro', ''] : NAMES[F][a.type];
      const im = el('img'); im.alt = ''; im.src = a.k === 'v' ? img.vein : img[F + '.' + a.type];
      info.append(im, el('div', '', `<b>${one ? T[0] : sel.length + ' tropas'}</b><small></small>`));
      const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Quitar selección'); x.onclick = () => { select([]); drawPanel(); }; info.append(x);
      if (own && a.k === 'u') {
        const types = [...new Set(sel.map(e => e.type))];
        add(`${IC.chain}<span>${chain ? 'Encolando' : 'Encolar'}</span>`, () => { chain = !chain; toast(chain ? 'Lo que mandes ahora se hará después, por orden' : 'Las órdenes vuelven a cumplirse al momento'); }, chain ? 'on' : '').title = 'También con la tecla Mayús pulsada';
        if (one) (a.todo || []).forEach((o, i) => add(`${jobPic(o, f)}<span>${jobName(o)}</span><i>${i + 1}</i><em>Anular</em>`, () => sim.drop(a, i), 'q'));
        else if (sel.some(u => u.todo && u.todo.length)) add(`${IC.stop}<span>Vaciar cola</span>`, () => sel.forEach(u => { while (u.todo && u.todo.length) sim.drop(u, 0); }), 'q');
        const fixers = sel.filter(e => e.type === 'worker');
        if (broken && fixers.length) add(`${IC.fix}<span>Reparar lo dañado</span>`, () => { queued(sim.give(fixers, () => sim.repairAll(fixers), adding())); snd.play('go'); voz.say(f, 'obrero_va'); }, 'on');
        if (types.length > 1) for (const t of types) { const l = sel.filter(e => e.type === t); add(`<img alt="" src="${img[f + '.' + t]}"><span>${nm[t][0]}</span><i>${l.length}</i>`, () => select(l)); }
        else if (a.type === 'worker') for (const t of BUILD_ORDER) if (sim.allowed(0, t)) add(`<img alt="" src="${img[f + '.' + t]}"><span>${nm[t][0]}</span>${cost(BUILDINGS[t])}`, () => startPlacing(t), sim.unlocked(0, t) && can(BUILDINGS[t]) ? '' : 'off').title = nm[t][1];
        if (sel.some(e => e.type !== 'worker')) add(`${IC.fight}<span>${onlyMove ? 'Solo moverse' : 'Avanzar y luchar'}</span>`, () => { onlyMove = !onlyMove; toast(onlyMove ? 'Irán sin pararse a luchar' : 'Lucharán con quien encuentren'); }, onlyMove ? '' : 'on');
        add(`${IC.stop}<span>Parar</span>`, () => sel.forEach(u => { u.todo = []; sim.order(u, { t: 'idle' }); }));
      } else if (own && a.k === 'b') {
        if (hurt) add(`${IC.fix}<span>Reparar</span>`, () => {
          const free = u => (u.o.t === 'idle' ? 0 : u.o.t === 'build' ? 60 : 12) + sim.gap(u.x, u.y, a), l = sim.mine(0, u => u.type === 'worker' && !(u.o.t === 'build' && u.o.id === a.id)).sort((x, y) => free(x) - free(y)).slice(0, 2);
          if (!l.length) return deny('No tienes obreros libres para reparar');
          sim.give(l, () => sim.repair(l, a)); snd.play('go'); voz.say(f, 'obrero_va'); toast(`${l.length > 1 ? 'Dos obreros van' : 'Un obrero va'} a repararlo`);
        }, 'on');
        if (a.prog >= 1) {
          for (const t of Object.keys(UNITS)) if (UNITS[t].from === a.type && sim.allowed(0, t)) add(`<img alt="" src="${img[f + '.' + t]}"><span>${nm[t][0]}</span>${cost(UNITS[t])}`, () => {
            const r = sim.train(a, t);
            if (r) deny(r === 'cost' ? lack(UNITS[t]) : r === 'needs' ? `Antes necesitas: ${nm[UNITS[t].needs][0]}` : 'La cola está llena');
            else { snd.play('tap'); if (p.pop >= p.cap) { toast('No hay sitio: construye ' + nm.house[0], true); voz.say(f, 'sitio'); } }
          }, can(UNITS[t]) && sim.unlocked(0, t) ? '' : 'off').title = nm[t][1];
          for (const t in UPGRADES) if (UPGRADES[t].from === a.type && sim.allowed(0, t)) {
            const n = p[t] || 0, mx = n >= UPGRADES[t].max, c = sim.upCost(0, t);
            const pic = { atk: 'melee', arm: 'hq' }[t], src = pic ? img[f + '.' + pic] : { pick: img.amber, axe: img.wood }[t];
            add(`${src ? `<img alt="" src="${src}">` : IC.fix}<span>${nm[t][0]}</span><i>${n}/${UPGRADES[t].max}</i>${mx ? '<em>Máximo</em>' : cost(c)}`, () => {
              const r = sim.train(a, t);
              if (r) deny(r === 'cost' ? lack(c) : r === 'max' ? 'Ya está en marcha o al máximo' : 'La cola está llena');
              else { snd.play('tap'); toast(nm[t][1]); }
            }, mx || !can(c) ? 'off' : '').title = nm[t][1];
          }
          if (sim.allowed(0, 'lv') && !a.q.includes('lv')) {
            const n = a.lv || 0, mx = n >= LEVEL_MAX, c = sim.lvCost(a);
            add(`${IC.up}<span>${mx ? 'Nivel máximo' : 'Mejorar edificio'}</span><i>${n + 1}/${LEVEL_MAX + 1}</i>${mx ? '' : cost(c)}`, () => {
              const r = sim.train(a, 'lv');
              if (r) deny(r === 'cost' ? lack(c) : r === 'max' ? 'Ya está al máximo' : 'La cola está llena');
              else { snd.play('tap'); toast(`Al nivel ${n + 2}: ${lvText(a.type)}`); }
            }, mx || !can(c) ? 'off' : '').title = lvText(a.type);
          }
          a.q.forEach((t, i) => add(`${t === 'lv' ? IC.up : `<img alt="" src="${img[f + '.' + (UPGRADES[t] ? UPGRADES[t].from : t)]}">`}<span>${i ? 'En cola' : 'En marcha'}</span><em>Anular</em>${i ? '' : '<div class="bar"></div>'}`, () => sim.unqueue(a, i), 'q'));
        }
        if (a.type === 'forge' && a.prog >= 1) add(`<img alt="" src="${img.steel}"><span>${a.off ? 'Fundición parada' : 'Fundiendo acero'}</span><em>${a.off ? 'Encender' : 'Parar'}</em>`, () => { a.off = !a.off; }, a.off ? '' : 'on');
        if (a.type !== 'hq' || sim.mine(0, e => e.type === 'hq').length > 1) add(`${IC.trash}<span>${a.prog < 1 ? 'Cancelar obra' : 'Derribar'}</span>`, () => ask(a.prog < 1 ? '¿Cancelar la obra?' : '¿Derribar el edificio?', a.prog < 1 ? 'Recuperas tres cuartas partes del coste.' : 'No se recuperan los recursos.', () => { if (!a.dead) sim.demolish(a); }));
      }
    }
    $('bottom').classList.toggle('none', !a);
    acts.scrollLeft = sc;
    acts.hidden = !acts.children.length;
    layout();
  }
  if (a) {
    const sm = $('info').querySelector('small'), hp = `${a.lv ? `Nivel ${a.lv + 1}. ` : ''}Vida ${Math.ceil(a.hp)}/${Math.round(a.max)}`;
    let t;
    if (a.k === 'v') t = a.amt ? `Quedan ${a.amt} de oro` : 'Casi agotada: rinde muy poco';
    else if (sel.length > 1) t = 'Toca el terreno, un enemigo o un recurso';
    else if (a.k === 'b' && a.prog < 1) t = `En obras: ${Math.floor(a.prog * 100)} %`;
    else if (hurt) t = `Dañado. ${hp}`;
    else if (a.k === 'b' && a.own === 0 && BUILDINGS[a.type].gives) { const d = BUILDINGS[a.type]; t = `${hp}. Produce ${Object.entries(d.gives).map(([k, n]) => `${n} de ${RES_NAME[k]}`)} cada ${+(d.every / (1 + sim.lvGain(a, 'rate'))).toFixed(1)} s`.replace(/(\d)\.(\d+) s$/, '$1,$2 s') + (d.uses ? ` con ${d.uses.amber} de oro y ${d.uses.wood} de madera` : ''); }
    else if (a.k === 'b') t = `${hp}. ${NAMES[sim.s.players[a.own].f][a.type][1]}`;
    else { const q = sim.s.players[a.own]; t = `${hp}. Daño ${UNITS[a.type].dmg + (a.type === 'worker' ? 0 : q.atk * 2)}. ${NAMES[q.f][a.type][1]}`; }
    if (sm && sm.textContent !== t) sm.textContent = t;
    const bar = $('acts').querySelector('.bar');
    if (bar && a.q && a.q.length) bar.style.width = (100 * a.qt) / sim.timeOf(a, a.q[0]) + '%';
  }
}
const lvText = t => {                                               // qué se gana al mejorar un edificio
  const L = LEVELUP[t], pc = v => Math.round(v * 100) + ' %';
  return (L.rate ? `produce un ${pc(L.rate)} más rápido` : L.train ? `entrena un ${pc(L.train)} más rápido` : L.bonus ? `la madera rinde un ${pc(L.bonus)} más` : 'más daño y alcance') + ' y resiste más';
};
// Dibujo y nombre de un trabajo pendiente
function jobPic(o, f) {
  const e = sim.get(o.id), pic = src => `<img alt="" src="${src}">`;
  if (o.t === 'build' && e) return e.prog < 1 ? pic(img[f + '.' + e.type]) : IC.fix;
  return o.t === 'gather' ? pic(img[o.res]) : IC[o.t === 'move' ? 'go' : 'fight'];
}
function jobName(o) {
  const e = sim.get(o.id);
  if (o.t === 'build') return e && e.prog >= 1 ? 'Reparar' : e ? NAMES[me().f][e.type][0] : 'Obra';
  return { gather: o.res === 'wood' ? 'Talar' : 'Sacar oro', move: 'Ir', amove: 'Avanzar', attack: 'Atacar' }[o.t];
}
let idleI = 0;
function drawHud() {
  const p = me(), set = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
  set('rA', '' + Math.floor(p.amber)); set('rW', '' + Math.floor(p.wood)); set('rF', '' + Math.floor(p.food)); set('rS', '' + Math.floor(p.steel)); set('rP', `${p.pop}/${p.cap}`);
  $('rP').parentNode.classList.toggle('low', p.pop >= p.cap);
  const us = sim.mine(0, e => e.k === 'u'), idle = us.filter(u => u.type === 'worker' && u.o.t === 'idle').length, army = us.filter(u => u.type !== 'worker').length;
  $('qIdle').lastElementChild.textContent = idle || ''; $('qArmy').lastElementChild.textContent = army || '';
  drawPanel(); drawTip(us, army);
}

// ---------- consejos ----------
const nOf = t => sim.mine(0, e => e.k === 'b' && e.type === t).length;
function foeSide() {
  const [[a, b], [c, d]] = sim.s.start || [[11, 52], [52, 11]], x = c - a, y = d - b;
  const v = Math.abs(y) > 14 ? (y < 0 ? 'arriba' : 'abajo') : '', h = Math.abs(x) > 14 ? (x < 0 ? 'a la izquierda' : 'a la derecha') : '';
  return [v, h].filter(Boolean).join(' ');
}
const TIPS = {
  oro: [n => `Pulsa «Ociosos» para elegir a un ${n.worker[0]} y luego toca la veta de oro: es el punto amarillo del minimapa.`, us => us.some(u => u.o.t === 'gather' && u.o.res === 'amber')],
  madera: [n => `Ahora manda a otro ${n.worker[0]} a talar: elígelo y toca un árbol.`, us => us.some(u => u.o.t === 'gather' && u.o.res === 'wood')],
  obreros: [n => `Toca tu edificio principal (${n.hq[0]}) y saca más obreros.`, us => us.filter(u => u.type === 'worker').length >= 6],
  casa: [n => `Con un obrero elegido, construye: ${n.house[0]}. Da comida y sitio para más tropas.`, () => nOf('house') > 0],
  casa2: [n => `Construye otro edificio como este: ${n.house[0]}. Cuantos más tengas, más comida.`, () => nOf('house') > 1],
  cuartel: [n => `Con un obrero elegido, construye: ${n.barracks[0]}. De ahí salen tus soldados.`, () => sim.has(0, 'barracks')],
  soldados: [n => `Toca tu ${n.barracks[0]} y entrena soldados: mezcla ${n.melee[0]} y ${n.ranged[0]}.`, (us, a) => a >= 6],
  torre: [n => `Construye junto a tu base: ${n.tower[0]}. Dispara sola a quien se acerque.`, () => nOf('tower') > 0],
  fundicion: [n => `Construye: ${n.forge[0]}. Convierte oro y madera en acero.`, () => nOf('forge') > 0],
  mejora: [n => `Toca un edificio y pulsa «Mejorar edificio»: tu ${n.house[0]} dará comida más rápido y tu ${n.barracks[0]} entrenará antes.`, () => sim.s.ents.some(e => e.own === 0 && e.lv)],
  herramientas: [n => `En este edificio, ${n.depot[0]}, puedes mejorar los picos, las hachas y los martillos de tus obreros.`, () => TOOLS.some(k => me()[k] > 0)],
  jinetes: [n => `Con acero ya puedes entrenar: ${n.rider[0]}. Es rápido y aguanta mucho.`, us => us.some(u => u.type === 'rider')],
  ataca: [() => `El enemigo está ${foeSide()}. Pulsa «Tropas», muévete con el minimapa y mantén pulsado el terreno: irán y atacarán.`, () => sim.s.ents.some(e => e.own === 1 && e.k === 'b' && e.seen)],
};
const goalText = (g, [a, b, left]) => {
  const n = NAMES[me().f];
  if (g.t === 'gather') return `Consigue ${b} de ${RES_NAME[g.res]}: ${a}`;
  if (g.t === 'units') return `Ten ${b} de estas tropas, ${n[g.type][0]}: ${a}`;
  if (g.t === 'built') return `Construye ${b > 1 ? b + ' veces ' : ''}${n[g.type][0]}: ${a}/${b}`;
  if (g.t === 'last') { const s = b - a; return `Aguanta ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  return `Destruye los edificios enemigos: quedan ${left}`;
};
function drawTip(us, army) {
  const list = LEVELS[lvl].tips || [];
  while (tip < list.length && TIPS[list[tip]][1](us, army)) tip++;
  const on = cfg.tips && tip < list.length;
  $('goals').hidden = $('tip').hidden = !!placing;
  if (!on) $('tip').hidden = true;
  else { const t = TIPS[list[tip]][0](NAMES[me().f]), q = $('tip').firstElementChild; if (q.textContent !== t) q.textContent = t; }
  const h = sim.s.level.goals.map(g => { const v = sim.goal(g), ok = v[0] >= v[1]; return `<li class="${ok ? 'ok' : ''}">${goalText(g, v)}</li>`; }).join('');
  if (h !== goalH) $('goals').innerHTML = goalH = h;
}
let toastT = 0;
function toast(m, bad) { const t = $('toast'); t.textContent = m; t.className = 'on' + (bad ? ' bad' : ''); toastT = performance.now() + 2600; }

// ---------- minimapa ----------
const mini = { base: null };
function drawMini() {
  const c = $('mini'), x = c.getContext('2d'), W = c.width, k = W / N, s = sim.s;
  x.drawImage(R.mapImage, 0, 0, W, W);
  if (!mini.base) { mini.base = document.createElement('canvas'); mini.base.width = mini.base.height = N; mini.im = mini.base.getContext('2d').createImageData(N, N); }
  const D = mini.im.data;
  for (let i = 0; i < N * N; i++) {
    const v = s.vis[i], w = s.terr[i] === 1, t = s.wood[i] > 0, o = i * 4;
    if (!v) { const e = ((i % N) + ((i / N) | 0)) % 2 ? 1 : 0.965; D[o] = 190 * e; D[o + 1] = 160 * e; D[o + 2] = 110 * e; D[o + 3] = 255; }   // sin explorar: pergamino en blanco, sin pistas del terreno
    else { const m = v === 2 ? 1 : 0.55; D[o] = (w ? 40 : 38) * m; D[o + 1] = (w ? 140 : 84) * m; D[o + 2] = (w ? 160 : 56) * m; D[o + 3] = w || t ? 235 : v === 2 ? 0 : 110; }
  }
  mini.base.getContext('2d').putImageData(mini.im, 0, 0);
  x.imageSmoothingEnabled = false; x.drawImage(mini.base, 0, 0, W, W);
  for (const e of s.ents) {
    if (e.own !== 0 && !(e.k === 'u' ? sim.visible(e) : e.seen)) continue;
    const r = e.size ? Math.max(e.size * k, 16) : 9, g = e.k === 'v' ? 2 : 3;
    x.fillStyle = '#1a1410'; x.fillRect(e.x * k - r / 2 - g, e.y * k - r / 2 - g, r + g * 2, r + g * 2);
    x.fillStyle = e.k === 'v' ? '#ffc62e' : e.own ? '#ff3b2a' : e.k === 'b' ? '#ffffff' : '#7dfff0'; x.fillRect(e.x * k - r / 2, e.y * k - r / 2, r, r);
  }
  if (sim.s.tick - alertT * TPS < 60 && mini.al) { x.strokeStyle = '#ff4636'; x.lineWidth = 8; x.beginPath(); x.arc(mini.al[0] * k, mini.al[1] * k, 24 + (s.tick % 20) * 2, 0, 7); x.stroke(); }
  const bh = R.h - $('bottom').offsetHeight;
  x.beginPath();
  [[0, 0], [R.w, 0], [R.w, bh], [0, bh]].forEach(([a, b], i) => { const [X, Y] = R.toGround(a, b); x[i ? 'lineTo' : 'moveTo'](X * k, Y * k); }); x.closePath(); x.strokeStyle = '#1a1410'; x.lineWidth = 9; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.stroke();
}
const miniGo = e => { if (!e.buttons) return; const r = $('mini').getBoundingClientRect(); R.look.x = ((e.clientX - r.left) / r.width) * N; R.look.z = ((e.clientY - r.top) / r.height) * N; };
$('mini').addEventListener('pointerdown', e => { $('mini').setPointerCapture(e.pointerId); miniGo(e); });
$('mini').addEventListener('pointermove', miniGo);
function bigMap(on) { $('mapBox').classList.toggle('big', on); $('mapBig').setAttribute('aria-expanded', on); $('mapBig').setAttribute('aria-label', on ? 'Reducir el mapa' : 'Ampliar el mapa'); drawMini(); }
// Mantener pulsado un botón del panel dice qué es (en el móvil van sin nombre para que quepan)
let holdT = 0, held = false;
$('acts').addEventListener('pointerdown', e => {
  const b = e.target.closest('.act'); held = false; clearTimeout(holdT);
  if (b) holdT = setTimeout(() => { held = true; toast(b.querySelector('span').textContent + (b.title ? ': ' + b.title.toLowerCase() : '')); }, 420);
});
for (const k of ['pointerup', 'pointercancel', 'pointerleave']) $('acts').addEventListener(k, () => clearTimeout(holdT));
$('acts').addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true);
$('acts').addEventListener('contextmenu', e => e.preventDefault());
$('mapBig').onclick = () => { snd.play('tap'); bigMap(!$('mapBox').classList.contains('big')); };

// ---------- sucesos de la simulación ----------
function react(quiet) {
  const t = sim.s.tick / TPS;
  for (const e of sim.events) {
    if (e.type === 'over') { if (mode === 'play') finish(e.win === 0); continue; }
    if (e.type === 'tree') R.fellTree(e.tile);
    if (e.type === 'wave' && !quiet) { toast('Se acerca un ataque enemigo', true); }
    if (quiet) continue;
    const x = e.x ?? (e.tile % N), y = e.y ?? (e.tile / N) | 0, vis = e.own === 0 || sim.s.vis[idx(Math.max(0, Math.min(N - 1, x | 0)), Math.max(0, Math.min(N - 1, y | 0)))] === 2;
    if (e.type === 'built' && e.own === 0) { toast(`${NAMES[me().f][e.u][0]}: trabajo finalizado`); snd.play('built'); voz.say(me().f, 'hecho'); R.pops.set(e.id, clock); }
    if (e.type === 'upgrade' && e.own === 0) { toast(e.up === 'lv' ? `${NAMES[me().f][e.u][0]}: ya es de nivel ${e.lv + 1}` : `${NAMES[me().f][e.up][0]}: mejora lista`); snd.play('built'); voz.say(me().f, 'mejora'); }
    if (e.type === 'dry' && vis) { voz.say(me().f, 'veta'); toast('Una veta de oro está casi agotada: busca otra'); }
    if (e.type === 'spawn' && e.own === 0) { snd.play('spawn'); if (e.u !== 'worker') voz.say(me().f, 'lista', 12); }
    if (e.type === 'fixed' && e.own === 0) { toast(`${NAMES[me().f][e.u][0]}: reparado`); voz.say(me().f, 'hecho'); }
    if (e.type === 'hit') warT = t;                       // cualquier golpe, dado o recibido, aunque no se vea: suena la música de guerra
    if (e.type === 'hit' && e.own === 0) {
      // Es un ataque del enemigo si golpea un edificio, a un obrero o a tropas que defienden la base; no si has ido tú a por él.
      const raid = e.k === 'b' || e.u === 'worker' || sim.s.ents.some(q => q.k === 'b' && q.own === 0 && Math.hypot(q.x - x, q.y - y) < 12);
      if (raid && t - raidT > 20) { snd.play('alert', 1, me().f); voz.say(me().f, 'ataque', 0, true); }
      if (raid) raidT = t;
      if (t - alertT > 14 && !onScreen(e)) { alertT = t; mini.al = [x, y]; toast(e.k === 'b' ? '¡Atacan tu base!' : '¡Atacan a tus tropas!', true); }
    }
    if (!vis) continue;
    const d = Math.hypot(x - R.look.x, y - R.look.z), v = Math.max(0, 1 - d / (R.look.d * 0.9));
    if (!v) continue;
    const h = R.height(x, y);
    switch (e.type) {
      case 'work': if (e.r === 'wood') { snd.play('chop', v * 0.7); R.burst(e.tx, e.ty, h + 0.5, 4, ['#c08a52', '#8a5a36', '#5b9a4e'], 1.3, 0.055); } else if (e.r === 'amber') { snd.play('mine', v * 0.7); R.burst((x + e.tx) / 2, (y + e.ty) / 2, h + 0.5, 4, ['#ffb52e', '#ffe07a', '#8f8c86'], 1.3, 0.055); } else { snd.play('hammer', v * 0.7); R.burst(x, y, h + 0.5, 2, ['#d9c9b0', '#a5805c'], 1, 0.05); } break;
      case 'hit': snd.play('hit', v); R.burst(x, y, h + 0.6, 4, e.f === 'orcos' ? ['#ff9a2b', '#ffd15a'] : ['#fff3cf', '#c9d2d8'], 1.8, 0.055); break;
      case 'make': if (e.r === 'steel') snd.play('forge', v * 0.4); if (e.own === 0) R.burst(x, y, h + 1.3, 5, e.r === 'food' ? ['#e3bb52', '#f3d69a'] : ['#dfe8ee', '#ff9a2b'], 0.7, 0.07, 2.4); break;
      case 'shoot': snd.play(e.kind === 'siege' ? 'catapult' : sim.s.players[e.own].f === 'orcos' ? 'fling' : 'arrow', v); break;
      case 'drop': snd.play(e.r === 'wood' ? 'unloadWood' : 'unloadGold', v * 0.6); break;
      case 'boom': snd.play('boom', v); R.shake = Math.max(R.shake || 0, 0.18 * v); R.burst(x, y, 0.4, 16, e.f === 'orcos' ? ['#ff9a2b', '#ffd15a', '#5a4a42'] : ['#a9a294', '#d8cbb0', '#7a5031'], 3, 0.12, 3); break;
      case 'die': { const big = e.k === 'b'; snd.play(big ? 'collapse' : 'fall', v); if (big) R.shake = 0.35 * v; R.burst(x, y, h + (big ? 1 : 0.5), big ? 46 : 12, e.f === 'orcos' ? ['#c39458', '#efe3c4', '#23a596', '#7d8fa3'] : ['#e6dcc6', '#8e2440', '#a9a294', '#e2b23c'], big ? 3.6 : 2, big ? 0.17 : 0.1, big ? 4 : 2.6, 6, big ? 1.3 : 0.8); break; }
      case 'tree': snd.play('tree', v * 0.8); break;
    }
  }
  sim.events.length = 0;
}

// ---------- ventanas ----------
function modal(html, btns) {
  const c = $('modal').firstElementChild; c.innerHTML = html;
  for (const [t, fn, cls] of btns) { const b = el('button', cls || 'big', t); b.onclick = () => fn(b); c.append(b); }
  $('modal').hidden = false;
}
const close = () => { $('modal').hidden = true; paused = false; };
function ask(h, p, yes) { paused = true; modal(`<h2>${h}</h2><p>${p}</p>`, [['Sí', () => { close(); yes(); }], ['No', close, 'big alt']]); }
function pauseMenu() {
  if (mode !== 'play') return;
  paused = true; autosave();
  const oo = (v, l) => `<span>${l}</span><b>${v}</b>`, sn = v => (v ? 'Sí' : 'No'), G3 = { auto: 'Automáticos', alto: 'Altos', bajo: 'Ligeros' };
  const again = () => { save(); pauseMenu(); };
  modal('<h2>Pausa</h2>', [
    [oo('×' + cfg.speed, 'Velocidad'), () => { cfg.speed = cfg.speed === 1 ? 1.5 : cfg.speed === 1.5 ? 2 : 1; again(); }, 'opt'],
    [oo(sn(cfg.sfx), 'Efectos'), () => { cfg.sfx = snd.sfx = !cfg.sfx; again(); }, 'opt'],
    [oo(sn(cfg.voice), 'Voces'), () => { cfg.voice = voz.on = !cfg.voice; if (!voz.on) voz.stop(); again(); }, 'opt'],
    [oo(['No', 'Suave', 'Alta'][cfg.music], 'Música'), () => { cfg.music = (cfg.music + 1) % 3; snd.music = MUSIC[cfg.music]; again(); }, 'opt'],
    [oo(sn(cfg.tips), 'Consejos'), () => { cfg.tips = !cfg.tips; again(); }, 'opt'],
    [oo(G3[cfg.gfx], 'Gráficos'), () => { cfg.gfx = cfg.gfx === 'auto' ? 'alto' : cfg.gfx === 'alto' ? 'bajo' : 'auto'; R.setQuality(cfg.gfx === 'bajo' ? 0.6 : 1); again(); }, 'opt'],
    ['Seguir jugando', close], ['Guardar y salir', () => { autosave(); showMenu(); }, 'big alt'],
  ]);
}
function finish(win) {
  mode = 'end'; store.del('save'); endPlacing(); snd.play(win ? 'win' : 'lose', 1, me().f); voz.say(me().f, win ? 'victoria' : 'derrota', 0, true); R.u.uFogOn.value = win ? 1 : 0;
  const f = me().f, first = win && (cfg.done[f] || 0) <= lvl, end = lvl === LEVELS.length - 1;
  if (first) { cfg.done[f] = lvl + 1; save(); }
  pick0 = -1;
  const [a, b] = sim.s.players, m = Math.max(1, Math.round(sim.s.tick / TPS / 60)), row = (l, k) => `<dt>${l}</dt><dd>${a.stats[k]}</dd><dd>${b.stats[k]}</dd>`;
  const table = LEVELS[lvl].foe ? `<dl><dt></dt><dd>Tú</dd><dd>Rival</dd>${row('Tropas entrenadas', 'trained')}${row('Bajas causadas', 'kills')}${row('Oro extraído', 'amber')}${row('Madera talada', 'wood')}${row('Comida producida', 'food')}${row('Acero fundido', 'steel')}</dl>` : '';
  const text = !win ? 'Tu base ha caído. Prueba otra vez: el mapa será distinto.' : end ? `Has completado la campaña. ¿Te atreves con los ${FACTIONS[other(f)].race.toLowerCase()}?` : `Nivel ${lvl + 1} superado en ${m} min.`;
  setTimeout(() => modal(`<h2>${win ? 'Victoria' : 'Derrota'}</h2><p>${text}</p>${table}`, [
    ...(win ? (end ? [] : [['Siguiente nivel', () => { lvl++; start(); }]]) : [['Reintentar', () => start()]]), ['Volver al inicio', showMenu, 'big alt']]), 1400);
}
function autosave() { if (mode === 'play' && sim.s.over === null) store.set('save', sim.s); }

// ---------- arranque y bucle ----------
const input = new Input($('game'), $('box'), R, G, { active: () => mode === 'play' && !paused, unlock: () => unlock(), endBox: () => setBoxMode(false) });
// En el móvil no hay franja inferior: el minimapa flota en un círculo arriba a la derecha y los botones van sueltos abajo.
function layout() {
  const phone = innerWidth <= 700 || (innerHeight <= 560 && innerWidth > innerHeight), box = $('mapBox'), home = phone ? $('hud') : $('bottom');
  document.documentElement.classList.toggle('phone', phone);
  if (box.parentNode !== home) home.prepend(box);
  document.documentElement.style.setProperty('--bh', $('bottom').offsetHeight + 'px');
}
addEventListener('resize', () => { R.resize(innerWidth, innerHeight); layout(); });
// ---------- pantalla completa ----------
// El navegador solo la permite tras una pulsación. Si se jugó así la última vez, vuelve a entrar al empezar.
const D = document, fullNow = () => D.fullscreenElement || D.webkitFullscreenElement;
async function goFull(quiet) {
  const e = D.documentElement, ask = e.requestFullscreen || e.webkitRequestFullscreen;
  try { if (!ask) throw 0; await ask.call(e, { navigationUI: 'hide' }); return true; } catch { if (!quiet) note(/iPhone|iPod/.test(navigator.userAgent) ? 'El iPhone no deja poner juegos web a pantalla completa. Prueba con el móvil en horizontal' : 'Aquí no se puede poner a pantalla completa. Abre el juego en su propia pestaña o prueba con F11'); return false; }
}
async function toggleFull() {
  snd.play('tap');
  if (fullNow()) { cfg.full = false; save(); await (D.exitFullscreen || D.webkitExitFullscreen).call(D); } else if (await goFull()) { cfg.full = true; save(); }
}
const note = m => (mode === 'play' ? toast(m, true) : modal(`<h2>Pantalla completa</h2><p>${m}.</p>`, [['Vale', () => { $('modal').hidden = true; }]]));
for (const k of ['fullscreenchange', 'webkitfullscreenchange']) D.addEventListener(k, () => { D.documentElement.classList.toggle('isfull', !!fullNow()); for (const b of ['mFull', 'qFull']) $(b).setAttribute('aria-label', fullNow() ? 'Salir de pantalla completa' : 'Pantalla completa'); });
$('mFull').onclick = $('qFull').onclick = toggleFull;
const backFull = () => { if (cfg.full && !fullNow()) goFull(true); };

$('play').onclick = () => { backFull(); unlock(); store.del('save'); lvl = pick0; start(); };
$('resume').onclick = () => { backFull(); unlock(); try { start(Sim.load(store.get('save'))); } catch (e) { console.error(e); store.del('save'); showMenu(); } };
$('pause').onclick = pauseMenu;
$('pYes').onclick = confirmPlacing; $('pNo').onclick = endPlacing;
$('tip').lastElementChild.onclick = () => { cfg.tips = false; save(); toast('Puedes volver a activarlos en Pausa'); };
$('qBase').onclick = () => { const h = sim.mine(0, e => e.type === 'hq')[0] || sim.mine(0, e => e.k === 'b')[0]; if (h) select([h], true); snd.play('tap'); };
$('qArmy').onclick = () => { const l = sim.mine(0, e => e.k === 'u' && e.type !== 'worker'); if (l.length) { select(l); snd.play('tap'); say(l, 'elige'); } else toast('Aún no tienes soldados'); };
$('qIdle').onclick = () => { const l = sim.mine(0, e => e.type === 'worker' && e.o.t === 'idle'); if (l.length) { select([l[idleI++ % l.length]], true); snd.play('tap'); say(sel, 'elige'); } else toast('Todos los obreros están trabajando'); };
$('qBox').onclick = () => setBoxMode(!input.boxMode);
addEventListener('keydown', e => { if (e.key === 'Enter' && placing && !paused) { e.preventDefault(); confirmPlacing(); } if (e.key === 'Escape') { if (placing) endPlacing(); else if (mode === 'play') paused ? close() : pauseMenu(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { autosave(); snd.pause(true); if (mode === 'play' && !paused) pauseMenu(); } else snd.pause(false); });
addEventListener('pagehide', autosave);

// Hay guerra si ha habido golpes hace poco o si tus soldados ya se lanzan contra un enemigo cercano
function atWar() {
  const t = sim.s.tick / TPS;
  if (sim.mine(0, u => u.k === 'u' && u.type !== 'worker' && u.o.t === 'attack').some(u => { const e = sim.get(u.o.id); return e && e.own === 1 && sim.gap(u.x, u.y, e) < 9; })) warT = t;
  return t - warT < 9;
}
let last = 0, acc = 0, clock = 0, hudT = 0, musT = 0, saveT = 0, slow = 0, frames = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now; clock += dt;
  if ((musT += dt) > 0.12) { musT = 0; if (mode === 'menu') snd.tickMusic(cfg.f, false); else snd.tickMusic(me().f, atWar(), paused || sim.s.over !== null); }
  if (mode === 'menu') {
    const wide = R.w > R.h;
    R.maxD = 60; R.look.x = 31.5 + Math.sin(clock * 0.12) * 1.6 + (wide ? 5 : 0); R.look.z = (wide ? 32 : 39.5) + Math.cos(clock * 0.09) * 0.7; R.look.d = wide ? 24 : 36;
    R.frame(1, dt, clock);
    return;
  }
  R.maxD = 38;
  if (!paused) {
    acc += dt * cfg.speed;
    let n = 0;
    while (acc >= DT && n++ < 6) { sim.step(); stepAI(sim); acc -= DT; }
    if (n > 6) acc = 0;
    react(); input.update(dt);
    if ((saveT += dt) > 15) { saveT = 0; autosave(); }
  }
  R.frame(paused ? 1 : Math.min(1, acc / DT), paused ? 0 : dt, clock);
  if (placing) drawYes();
  if ((hudT += dt) > 0.12) { hudT = 0; drawHud(); drawMini(); if (toastT && performance.now() > toastT) { $('toast').className = ''; toastT = 0; } }
  // si el móvil va justo, baja la resolución
  if (cfg.gfx === 'auto' && !paused && raw < 0.5) { slow += raw; if (++frames === 90) { if (slow / 90 > 0.03 && R.quality > 0.55) R.setQuality(R.quality - 0.2); slow = frames = 0; } }
}
function boot(data) {
  try { img = R.portraits(); } catch (e) { $('load').innerHTML = '<b>Ceniza y Corona</b><span>Este navegador no puede mostrar gráficos 3D. Prueba con Chrome o Safari actualizados.</span>'; throw e; }
  $('iA').src = img.amber; $('iW').src = img.wood; $('iF').src = img.food; $('iS').src = img.steel;
  R.quality = cfg.gfx === 'bajo' ? 0.6 : 1;
  R.resize(innerWidth, innerHeight);
  snd.sfx = cfg.sfx; snd.music = MUSIC[cfg.music]; voz.on = cfg.voice;
  if (data && data.save && data.save.v === 3) start(Sim.load(data.save)); else showMenu();
  $('load').remove();
  requestAnimationFrame(t => { last = t; loop(t); });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => (mode === 'play' && sim.s.over === null ? { save: sim.s } : {}));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
