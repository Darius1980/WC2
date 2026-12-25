// Frases de cada bando, grabadas con voces de España (assets/voces-<bando>.mp3).
// Si la grabación no se puede cargar, las lee la voz de España del dispositivo.
import { CLIPS } from './voices-data.js';
// Provisional: los avisos humanos se están regrabando con voz masculina. Mientras, se usan frases del
// aldeano y del soldado, y los avisos sin equivalente callan (el texto en pantalla sigue saliendo).
{
  const h = CLIPS.humanos;
  for (const k in h) if (!/^(obrero|soldado)_/.test(k)) delete h[k];
  h.hecho = [h.obrero_va[2]]; h.lista = [h.soldado_elige[2]]; h.victoria = [h.soldado_ataca[0]];
}

const L = {
  humanos: {
    obrero_elige: ['Buenos días.', 'A su orden.', 'Dígame, señor.'], obrero_va: ['Voy para allá.', 'Manos a la obra.', 'Eso está hecho.'], obrero_ataca: ['¡Con lo que tenga a mano!'],
    soldado_elige: ['A su orden.', 'Valdoro, presente.', 'Listos y en formación.'], soldado_va: ['En marcha.', 'Entendido.', 'Paso firme.'], soldado_ataca: ['¡Por Valdoro!', '¡A la carga!', '¡Sin cuartel!'],
    hecho: ['Trabajo finalizado.'], lista: ['Tropa lista.'], ataque: ['¡Nos atacan!'], mejora: ['Mejora completada.'], veta: ['La veta se agota.'], sitio: ['Necesitamos más granjas.'],
    victoria: ['¡Victoria! El valle es nuestro.'], derrota: ['Hemos caído.'],
  },
  orcos: {
    obrero_elige: ['Te escucho.', 'Aquí estoy, jefe.', 'Habla.'], obrero_va: ['Ya voy, ya voy.', 'Brazos no faltan.', 'Se hará.'], obrero_ataca: ['¡A puñetazos!'],
    soldado_elige: ['Tú mandas.', 'El clan escucha.', 'Hueso y ceniza.'], soldado_va: ['Vamos.', 'Abrid paso.', 'Yo primero.'], soldado_ataca: ['¡Por la ceniza!', '¡Aplastadlos!', '¡Que ardan!'],
    hecho: ['Trabajo finalizado.'], lista: ['Nuevo guerrero.'], ataque: ['¡Nos atacan!'], mejora: ['Mejora terminada.'], veta: ['La veta se agota.'], sitio: ['Hacen falta más corrales.'],
    victoria: ['¡Victoria! El valle es del clan.'], derrota: ['El clan ha caído.'],
  },
};
for (const f in L) for (const [k, n] of [['amber', 'oro'], ['wood', 'madera'], ['food', 'comida'], ['steel', 'acero']]) L[f]['falta_' + k] = [`Falta ${n}.`];

const TONE = {                                              // [tono, velocidad]
  humanos: { obrero: [1.25, 1.12], soldado: [0.95, 1.08], aviso: [1.08, 1.05] },
  orcos: { obrero: [0.45, 0.98], soldado: [0.1, 0.86], aviso: [0.2, 0.9] },
};
const MALE = /jorge|pablo|[aá]lvaro|diego|juan|carlos|enrique|male/i;

export class Voices {
  constructor(snd) { this.snd = snd; this.buf = {}; this.on = true; this.last = {}; this.syn = window.speechSynthesis; this.syn?.getVoices(); }
  get works() { return !!this.syn && typeof SpeechSynthesisUtterance === 'function'; }
  // En iPhone la primera frase tiene que salir de un toque: esta es muda.
  unlock() { if (!this.works || this.open) return; this.open = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.syn.speak(u); }
  // Descarga la pista del bando; se llama al empezar la partida para que la primera frase no tarde.
  load(f) {
    return this.buf[f] ||= (async () => {
      const r = await fetch(new URL(`../assets/voces-${f}.mp3`, import.meta.url));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await r.arrayBuffer(); (this.raw ||= {})[f] = b;
    })().catch(e => { console.warn('voces', f, e); this.fail = { ...this.fail, [f]: true }; });
  }
  // Se decodifica cuando ya hay audio, es decir, tras el primer toque.
  async ready(f) {
    await this.load(f);
    const c = this.snd.ctx, r = this.raw?.[f];
    if (!c || !r) return;
    this.raw[f] = null;
    try { const b = await c.decodeAudioData(r); (this.pcm ||= {})[f] = b; } catch (e) { console.warn('voces', f, e); this.fail = { ...this.fail, [f]: true }; }
  }
  play(f, key, i) {
    const c = this.snd.ctx, [at, dur] = CLIPS[f][key][i], s = this.src = c.createBufferSource();
    s.buffer = this.pcm[f]; s.connect(this.snd.voz); s.start(0, at, dur);
    return dur;
  }
  stop() { try { this.src?.stop(); } catch { /* ya había terminado */ } if (this.fail) this.syn?.cancel(); }
  // Solo voces masculinas y de España: si el dispositivo no las tiene, mejor callar.
  get spain() { return this.works ? this.syn.getVoices().filter(v => /^(es|spa)[-_](ES|ESP)\b/i.test(v.lang) && MALE.test(v.name) && !/female/i.test(v.name)) : []; }
  pick(f) { const men = this.spain; return f === 'orcos' ? men[0] : men[1] || men[0]; }      // si hay dos voces, una para cada bando
  // every: segundos mínimos entre dos frases de esta clase; force: corta la anterior
  say(f, key, every = 0, force) {
    const rec = this.pcm?.[f], list = rec ? CLIPS[f][key] : L[f][key], now = performance.now() / 1000;
    if (!rec) this.ready(f);
    if (!this.on || !list || !(rec || (this.fail?.[f] && this.spain.length)) || (every && now - (this.last[key] ?? -99) < every)) return;
    if (/_(va|ataca)$/.test(key) && /_elige/.test(this.said)) force = true;        // la orden corta el saludo
    if (!force && now < (this.until || 0) && (rec || this.syn.speaking)) return;
    let i = (Math.random() * list.length) | 0;
    if (list.length > 1 && this.said === key + i) i = (i + 1) % list.length;
    this.said = key + i; this.last[key] = now; this.until = now + 4;
    if (rec) { this.stop(); this.until = now + this.play(f, key, i); return; }
    const who = key.split('_')[0], [p, r] = TONE[f][who] || TONE[f].aviso, u = this.cur = new SpeechSynthesisUtterance(list[i]), v = this.pick(f);
    u.lang = v.lang; u.voice = v;
    u.pitch = p; u.rate = r; u.volume = 1;
    this.syn.cancel(); this.syn.speak(u);
  }
}
