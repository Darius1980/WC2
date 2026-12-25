// Sonido generado al vuelo, salvo los golpes de pico (assets/pico.mp3). Los efectos son ruido filtrado por
// resonancias desafinadas entre sí (madera, piedra, metal), para que no suenen a notas.
// Volumen de pico de cada efecto. Se preparan tres variantes de cada uno al empezar.
const LEVEL = {
  chop: 0.5, mine: 0.5, hammer: 0.34, unloadWood: 0.3, unloadGold: 0.22, hit: 0.5, arrow: 0.3, fling: 0.3, catapult: 0.6, boom: 0.9, collapse: 0.95, fall: 0.4, tree: 0.55,
  built: 0.5, forge: 0.35, spawn: 0.3, alert: 0.6, tap: 0.14, go: 0.12, no: 0.35, place: 0.5, win: 0.6, lose: 0.7,
};
const LONG = { win: 2.6, lose: 2.8, collapse: 2.6, tree: 1.6, boom: 1.3, alert: 1.4, catapult: 0.9 };

// segundos de cada bucle: compases × 4 × 60 / pulso
const LOOP = { humanos: [128 * 60 / 88, 192 * 60 / 140], orcos: [128 * 60 / 84, 192 * 60 / 128] };
const WAR_VOL = 1.2;

const rnd = (a, b) => a + Math.random() * (b - a);

export class Sound {
  constructor() { this.sfx = true; this.music = 0; this.last = {}; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (C) this.setup(new C());
  }
  setup(c) {
    this.ctx = c; this.ready = {};
    const comp = c.createDynamicsCompressor();
    comp.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = 0.8; this.out.connect(comp);
    this.mus = c.createGain(); this.mus.gain.value = 0; this.mus.connect(comp);
    this.voz = c.createGain(); this.voz.gain.value = 1; this.voz.connect(comp);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        // viento de fondo, muy bajo
    const w = c.createBufferSource(), f = c.createBiquadFilter(), g = this.wind = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    w.buffer = n; w.loop = true; w.playbackRate.value = 0.5; f.type = 'lowpass'; f.frequency.value = 320; g.gain.value = 0.028;
    l.frequency.value = 0.09; lg.gain.value = 0.012; l.connect(lg).connect(g.gain); l.start();
    w.connect(f).connect(g).connect(this.out); w.start();
    this.prepare();
  }
  // Golpes de pico grabados: sustituyen a los generados en cuanto se cargan.
  async picks() {
    const r = await fetch(new URL('../assets/pico.mp3', import.meta.url));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const b = await this.ctx.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0), R = b.sampleRate, n = Math.floor(R * 0.5), list = [];
    for (let k = 0; k < 4; k++) {
      let i = Math.floor(R * (0.1 + 0.7 * k));
      const end = i + R * 0.4;
      while (i < end && Math.abs(d[i]) < 0.1) i++;
      i = Math.max(0, i - Math.floor(R * 0.003));
      const o = this.ctx.createBuffer(1, n, R), z = o.getChannelData(0);
      for (let j = 0; j < n; j++) z[j] = (d[i + j] || 0) * LEVEL.mine / 0.9;
      list.push(o);
    }
    this.real = { mine: list };
  }
  async prepare() {
    this.picks().catch(e => console.warn('pico', e));
    for (const name of Object.keys(LEVEL)) for (const f of name === 'alert' || name === 'win' ? ['humanos', 'orcos'] : ['']) for (let i = 0; i < (LONG[name] > 2 ? 1 : 3); i++) {
      try { (this.ready[name + f] ||= []).push(await this.bake(name, f)); } catch (e) { console.warn('sonido', name, e); }
    }
  }
  async bake(name, f) {
    const rate = this.ctx.sampleRate, c = new OfflineAudioContext(1, Math.ceil(rate * (LONG[name] || 0.7)), rate), k = new Sound();
    k.ctx = c; k.noise = this.noise; k.out = c.destination;
    k.recipe(name, f);
    const buf = await c.startRendering(), d = buf.getChannelData(0);
    let pk = 0.001;
    for (const x of d) pk = Math.max(pk, Math.abs(x));
    for (let i = 0; i < d.length; i++) d[i] *= LEVEL[name] / pk;
    return buf;
  }
  pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

  // Soplo o impacto: ruido por un filtro, que puede deslizarse de f a to
  hiss(f, dur, { v = 0.3, q = 1, type = 'bandpass', at = 0, to = f, atk = 0.002 } = {}) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = type; b.Q.value = q;
    b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 1.2, dur + 0.05);
  }
  // Cuerpo que resuena: varias resonancias sin relación musical
  body(freqs, dur, { v = 0.3, q = 9, at = 0 } = {}) { const r = rnd(0.9, 1.12); freqs.forEach((f, i) => this.hiss(f * r * rnd(0.97, 1.03), dur * (1 - i * 0.15), { v: v * (1.6 - i * 0.3), q, at })); }
  thud(v, at = 0, f = 110, dur = 0.14) { this.hiss(f * rnd(0.9, 1.1), dur, { v: v * 1.6, type: 'lowpass', to: f * 0.5, at }); }
  wood(v, at = 0) { this.hiss(2600, 0.018, { v: v * 0.7, type: 'highpass', at }); this.body([260, 590, 1130], 0.24, { v: v * 0.9, q: 6, at }); this.thud(v * 0.8, at, 110, 0.2); }
  // Pico de acero contra roca: chasquido seco, tintineo muy corto del hierro, crujido de la piedra y golpe sordo.
  // Los parciales van muy juntos y se apagan a distinta velocidad, así que se oye metal y no una nota.
  pick(v, at = 0) {
    const c = this.ctx, t = c.currentTime + at, r = rnd(0.94, 1.07);
    this.hiss(3000, 0.007, { v: v * 1.5, type: 'highpass', at, atk: 0.0004 });
    for (const [f, a, d] of [[1870, 0.1, 0.05], [2630, 0.2, 0.09], [2790, 0.14, 0.07], [3940, 0.2, 0.11], [4310, 0.13, 0.08], [5870, 0.13, 0.06], [7450, 0.08, 0.04]]) {
      const o = c.createOscillator(), g = c.createGain(), end = t + d * rnd(1.6, 2.1);
      o.frequency.setValueAtTime(f * r * rnd(0.985, 1.015) * 1.01, t); o.frequency.exponentialRampToValueAtTime(f * r, t + 0.012);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * a * rnd(0.6, 1.1), t + 0.0008); g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g).connect(this.out); o.start(t); o.stop(end + 0.02);
    }
    this.hiss(1500, 0.055, { v: v * 2.4, q: 0.7, to: 700, at: at + 0.001, atk: 0.001 });
    this.thud(v * 2.2, at, 210, 0.08);
    for (let i = 0; i < 5; i++) this.hiss(rnd(1800, 5200), rnd(0.008, 0.022), { v: v * rnd(0.08, 0.28), q: 1.5, at: at + 0.05 + rnd(0, 1) ** 1.4 * 0.24, atk: 0.0006 });
  }
  metal(v, at = 0, dur = 0.42) { this.hiss(5000, 0.012, { v: v * 0.6, type: 'highpass', at }); this.body([1730, 2890, 4310, 5870], dur, { v: v * 0.5, q: 32, at }); }
  crumble(v, n, dur, at = 0) { for (let i = 0; i < n; i++) this.hiss(rnd(350, 1900), rnd(0.03, 0.1), { v: v * rnd(0.2, 0.6), q: 2, at: at + rnd(0, 1) ** 1.6 * dur }); }

  play(name, vol = 1, f = 'humanos') {
    if (!this.ctx || !this.sfx || vol < 0.05) return;
    const now = this.ctx.currentTime, gap = { chop: 0.09, mine: 0.09, hit: 0.06, shoot: 0.07, boom: 0.12, hammer: 0.1, unload: 0.12 }[name] || 0.03;
    if (now - (this.last[name] ?? -9) < gap) return;
    this.last[name] = now;
    const list = this.real?.[name] || this.ready[name + (name === 'alert' || name === 'win' ? f : '')];
    if (!list) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = list[(Math.random() * list.length) | 0]; s.playbackRate.value = LONG[name] ? 1 : rnd(0.92, 1.08); g.gain.value = Math.min(1, vol) * rnd(0.85, 1);
    s.connect(g).connect(this.out); s.start();
  }
  recipe(name, f) {
    const v = 1;
    switch (name) {
      case 'chop': this.wood(0.5 * v); if (Math.random() < 0.4) this.crumble(0.12 * v, 3, 0.15, 0.05); break;
      case 'mine': this.pick(0.5 * v); break;
      case 'hammer': this.wood(0.32 * v); break;
      case 'unloadWood': for (const t of [0, 0.09, 0.15]) this.wood(0.2 * v, t); break;
      case 'unloadGold': for (let i = 0; i < 5; i++) this.body([3870, 5230, 7010], 0.14, { v: 0.09 * v, q: 26, at: i * 0.035 + rnd(0, 0.02) }); this.thud(0.15 * v); break;
      case 'hit': if (Math.random() < 0.55) this.metal(0.32 * v); this.hiss(700, 0.14, { v: 0.3 * v, q: 0.8 }); this.thud(0.4 * v, 0, 130, 0.18); break;
      case 'arrow': this.hiss(420, 0.05, { v: 0.35 * v, q: 5 }); this.hiss(3200, 0.2, { v: 0.16 * v, q: 1.5, to: 1300, at: 0.02, atk: 0.03 }); break;
      case 'fling': this.hiss(700, 0.24, { v: 0.3 * v, q: 1.6, to: 1900, atk: 0.09 }); break;
      case 'catapult': this.body([190, 330], 0.2, { v: 0.3 * v, q: 12 }); this.wood(0.5 * v, 0.12); this.hiss(400, 0.45, { v: 0.3 * v, q: 1.2, to: 1300, at: 0.14, atk: 0.12 }); break;
      case 'boom': this.thud(1.1 * v, 0, 150, 0.6); this.hiss(900, 0.22, { v: 0.4 * v, q: 0.6, to: 200 }); this.crumble(0.4 * v, 9, 0.7, 0.08); break;
      case 'collapse': this.thud(1.2 * v, 0, 120, 1.0); this.crumble(0.55 * v, 26, 1.5); for (const t of [0.1, 0.3, 0.65]) this.wood(0.4 * v, t); break;
      case 'fall': this.thud(0.5 * v, 0.06, 120, 0.2); this.hiss(500, 0.14, { v: 0.2 * v, to: 250 }); break;
      case 'tree': for (let i = 0; i < 6; i++) this.hiss(rnd(700, 1500), 0.025, { v: 0.2 * v, q: 7, at: i * 0.06 }); this.hiss(1800, 0.55, { v: 0.28 * v, q: 0.6, to: 500, at: 0.35, atk: 0.2 }); this.thud(0.8 * v, 0.78, 110, 0.35); break;
      case 'built': for (const t of [0, 0.17, 0.34]) this.wood(0.4, t); this.crumble(0.1, 4, 0.2, 0.42); break;
      case 'forge': for (const t of [0, 0.28]) this.metal(0.42 * v, t, 0.6); break;
      case 'spawn': for (const t of [0, 0.16, 0.32]) { this.thud(0.3, t, 140, 0.09); this.hiss(1600, 0.05, { v: 0.07, at: t }); } break;
      case 'alert': this.horn(f); break;
      case 'tap': this.hiss(1500, 0.022, { v: 0.16, q: 2 }); break;
      case 'go': this.hiss(900, 0.03, { v: 0.16, q: 2 }); break;
      case 'no': this.thud(0.45, 0, 190, 0.08); this.thud(0.45, 0.12, 160, 0.1); break;
      case 'place': this.thud(0.7, 0, 130, 0.2); this.crumble(0.18, 5, 0.25, 0.03); break;
      case 'win': this.horn(f); this.horn(f, 1.0); this.drums(5, 0.2); break;
      case 'lose': this.drums(4, 0.55); this.crumble(0.3, 14, 1.8); break;
    }
  }
  drums(n, step) { for (let i = 0; i < n; i++) { this.thud(1, i * step, 105, 0.32); this.hiss(420, 0.05, { v: 0.2, q: 1, at: i * step }); } }
  // Aviso: cuerno de guerra en los humanos, tambores en los orcos
  horn(f, at = 0) {
    if (f === 'orcos') { for (const t of [0, 0.17, 0.34, 0.68]) { this.thud(1, at + t, 115, 0.26); this.hiss(420, 0.05, { v: 0.25, q: 1, at: at + t }); } return; }
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), o2 = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain();
    o.type = o2.type = 'sawtooth';
    for (const [k, d] of [[o, 1], [o2, 1.006]]) { k.frequency.setValueAtTime(150 * d, t); k.frequency.linearRampToValueAtTime(174 * d, t + 0.14); k.frequency.setValueAtTime(174 * d, t + 0.75); k.frequency.linearRampToValueAtTime(160 * d, t + 0.95); }
    b.type = 'lowpass'; b.Q.value = 1.5; b.frequency.setValueAtTime(300, t); b.frequency.linearRampToValueAtTime(1100, t + 0.25); b.frequency.linearRampToValueAtTime(350, t + 0.95);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.1); g.gain.setValueAtTime(0.16, t + 0.7); g.gain.linearRampToValueAtTime(0.0001, t + 0.98);
    o.connect(b); o2.connect(b); b.connect(g).connect(this.out);
    for (const k of [o, o2]) { k.start(t); k.stop(t + 1); }
  }

  // Música opcional: solo percusión lenta, más viva en combate. Sin melodía.
  // ---------- música ----------
  // Dos piezas por bando: una tranquila y otra de guerra. Al haber combate la de guerra arranca desde el principio.
  // Se crean con tools/musica.py. El mp3 lleva medio segundo repetido en cada borde, así que el bucle se cierra sin cortes.
  async song(f) {
    if (this.playing === f || !this.ctx) return;
    this.playing = f; this.fadeSong();
    const get = async part => {
      const r = await fetch(new URL(`../assets/musica-${f}-${part}.mp3`, import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return new OfflineAudioContext(2, 1, 32000).decodeAudioData(await r.arrayBuffer());      // a 32 kHz ocupa menos memoria
    };
    try {
      const war = get('guerra').catch(e => { console.warn('música de guerra', e); return null; }), calm = await get('calma');
      if (this.playing !== f) return;
      const n = this.now = { f, main: this.ctx.createGain(), war: false };
      n.main.connect(this.mus);
      n.calm = this.track(n, calm, 0, 1, 3);
      n.warBuf = await war;
    } catch (e) { console.warn('música', e); if (this.playing === f) this.playing = null; this.noSong = (this.noSong || 0) + 1; }
  }
  track(n, buf, k, vol, sec) {                             // pone una pieza en bucle, entrando en sec segundos
    const c = this.ctx, at = c.currentTime + 0.05, s = c.createBufferSource(), g = c.createGain();
    s.buffer = buf; s.loop = true; s.loopStart = 0.25; s.loopEnd = 0.25 + LOOP[n.f][k];
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + sec);
    s.connect(g).connect(n.main); s.start(at, 0.49);
    return { s, g };
  }
  battle(n, on) {
    const t = this.ctx.currentTime, to = (g, v, tau) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, tau); };
    n.war = on;
    if (on) {
      to(n.calm.g, 0, 0.3);
      if (n.fight && t < n.fight.end) { to(n.fight.g, WAR_VOL, 0.3); n.fight.end = Infinity; }              // vuelve la pelea antes de que se apague: sigue donde iba
      else { n.fight?.s.stop(); n.fight = this.track(n, n.warBuf, 1, WAR_VOL, 0.25); n.fight.end = Infinity; }
    } else { to(n.fight.g, 0, 1.3); n.fight.end = t + 6; to(n.calm.g, 1, 2); }
  }
  fadeSong(sec = 1.5) {
    const n = this.now; this.now = null;
    if (!n) return;
    const t = this.ctx.currentTime;
    n.main.gain.setTargetAtTime(0, t, sec / 3); for (const k of [n.calm, n.fight]) k?.s.stop(t + sec * 1.6);
  }
  // music: 0 la apaga. low: en pausa o al terminar baja, sin cortarse.
  tickMusic(f, war, low) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.music) { if (this.playing) { this.playing = null; this.fadeSong(0.6); } return; }
    if (!(this.noSong > 2)) this.song(f);
    const t = this.ctx.currentTime, n = this.now, v = this.music * (low ? 0.45 : 1) * (t < (this.duck || 0) ? 0.5 : 1);
    if (v !== this.musV) { this.musV = v; this.mus.gain.cancelScheduledValues(t); this.mus.gain.setTargetAtTime(v, t, 0.25); }
    if (n && n.warBuf && n.war !== war) this.battle(n, war);
    if (n && n.fight && !n.war && t > n.fight.end) { n.fight.s.stop(); n.fight = null; }
  }
}
