// Sonido y música generados al vuelo: no hay ningún archivo de audio.
export class Sound {
  constructor() { this.sfx = true; this.music = true; this.last = {}; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = this.ctx = new C(), comp = c.createDynamicsCompressor();
    comp.connect(c.destination);
    this.out = c.createGain(); this.out.gain.value = 0.55; this.out.connect(comp);
    this.mus = c.createGain(); this.mus.gain.value = 0.2; this.mus.connect(comp);
    const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.3; this.beat = 0; this.deg = 4;
  }
  pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  tone(f, dur, { type = 'sine', v = 0.2, to = f, at = 0, bus = this.out } = {}) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(f, dur, { q = 1, v = 0.3, type = 'bandpass', at = 0, bus = this.out } = {}) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(bus); s.start(t, Math.random() * 0.8, dur + 0.05);
  }
  play(name, vol = 1) {
    if (!this.ctx || !this.sfx || vol < 0.05) return;
    const now = this.ctx.currentTime, gap = { chop: 0.07, mine: 0.07, hit: 0.05, shoot: 0.06, boom: 0.1, hammer: 0.09 }[name] || 0.03;
    if (now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    const r = 0.92 + Math.random() * 0.16, v = vol;
    switch (name) {
      case 'chop': this.hiss(900 * r, 0.09, { v: 0.35 * v, q: 2 }); this.tone(190 * r, 0.08, { v: 0.16 * v, type: 'triangle', to: 90 }); break;
      case 'mine': this.tone(1750 * r, 0.16, { v: 0.05 * v, type: 'triangle' }); this.tone(2630 * r, 0.1, { v: 0.03 * v }); this.hiss(3000, 0.04, { v: 0.12 * v }); break;
      case 'hammer': this.tone(420 * r, 0.07, { v: 0.09 * v, type: 'square', to: 200 }); this.hiss(1500, 0.04, { v: 0.14 * v }); break;
      case 'hit': this.hiss(500 * r, 0.11, { v: 0.3 * v, q: 0.8 }); this.tone(150 * r, 0.1, { v: 0.16 * v, type: 'triangle', to: 60 }); break;
      case 'shoot': this.tone(700 * r, 0.12, { v: 0.07 * v, to: 280 }); this.hiss(2200, 0.07, { v: 0.08 * v }); break;
      case 'boom': this.hiss(220, 0.5, { v: 0.6 * v, type: 'lowpass' }); this.tone(95 * r, 0.45, { v: 0.36 * v, to: 32 }); break;
      case 'fall': this.hiss(420, 0.5, { v: 0.3 * v }); this.tone(130, 0.3, { v: 0.15 * v, to: 50, at: 0.1 }); break;
      case 'built': [0, 4, 7, 12].forEach((s, i) => this.tone(392 * 2 ** (s / 12), 0.35, { v: 0.1, type: 'triangle', at: i * 0.08 })); break;
      case 'spawn': [0, 5].forEach((s, i) => this.tone(523 * 2 ** (s / 12), 0.16, { v: 0.08, type: 'triangle', at: i * 0.07 })); break;
      case 'alert': [0, 1, 2].forEach(i => this.tone(330, 0.18, { v: 0.13, type: 'sawtooth', to: 300, at: i * 0.2 })); break;
      case 'tap': this.tone(620 * r, 0.05, { v: 0.07, type: 'triangle' }); break;
      case 'go': this.tone(330 * r, 0.09, { v: 0.09, type: 'triangle', to: 440 }); break;
      case 'no': this.tone(200, 0.14, { v: 0.1, type: 'square', to: 150 }); break;
      case 'place': this.hiss(300, 0.2, { v: 0.35, type: 'lowpass' }); this.tone(160, 0.15, { v: 0.18, to: 80 }); break;
      case 'win': [0, 4, 7, 11, 14, 19].forEach((s, i) => this.tone(262 * 2 ** (s / 12), 0.9, { v: 0.12, type: 'triangle', at: i * 0.14 })); break;
      case 'lose': [7, 3, 0, -5].forEach((s, i) => this.tone(220 * 2 ** (s / 12), 1, { v: 0.12, type: 'triangle', at: i * 0.28 })); break;
    }
  }
  // Música: un paseo aleatorio por una escala, con pulso más vivo si hay combate.
  tickMusic(f, war) {
    if (!this.ctx || !this.music || this.ctx.state !== 'running') return;
    if (this.next < this.ctx.currentTime - 1) this.next = this.ctx.currentTime;
    while (this.next < this.ctx.currentTime + 0.25) {
      const at = this.next - this.ctx.currentTime, b = this.beat++, bus = this.mus, sea = f !== 'cendra';
      const scale = sea ? [0, 2, 3, 7, 9] : [0, 1, 5, 7, 8], root = sea ? 146.8 : 110;
      const hz = d => root * 2 ** ((scale[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5)) / 12);
      if (b % 16 === 0) { this.chord = [0, 3, 1, 2][(b / 16) % 4]; for (const k of [0, 2]) this.tone(hz(this.chord + k) / 2, 4.6, { v: 0.16, type: 'triangle', at, bus }); }
      if ((b * 5) % 16 < (war ? 9 : 5)) {
        this.deg = Math.max(2, Math.min(11, this.deg + ((Math.random() * 5) | 0) - 2));
        const h = hz(this.deg);
        this.tone(h * (sea ? 2 : 1), sea ? 1.3 : 0.4, { v: 0.17, type: sea ? 'sine' : 'triangle', at, bus });
        if (sea) this.tone(h * 4.01, 0.5, { v: 0.035, at, bus });
      }
      if (war ? b % 4 === 0 || b % 16 === 14 : b % 16 === 0) this.tone(85, 0.28, { v: 0.5, to: 40, at, bus });
      if (war && b % 4 === 2) this.hiss(1800, 0.06, { v: 0.25, at, bus });
      this.next += war ? 0.21 : 0.29;
    }
  }
}
