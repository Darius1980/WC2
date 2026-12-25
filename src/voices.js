// Frases de cada bando. Las dice la voz en español del propio dispositivo,
// aguda y ágil para los humanos, grave y lenta para los orcos.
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
  constructor() { this.on = true; this.last = {}; this.syn = window.speechSynthesis; this.syn?.getVoices(); }
  get works() { return !!this.syn && typeof SpeechSynthesisUtterance === 'function'; }
  // En iPhone la primera frase tiene que salir de un toque: esta es muda.
  unlock() { if (!this.works || this.open) return; this.open = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.syn.speak(u); }
  // Solo castellano de España: si el dispositivo no lo tiene, mejor callar que usar otro acento.
  get spain() { return this.works ? this.syn.getVoices().filter(v => /^(es|spa)[-_](ES|ESP)\b/i.test(v.lang)) : []; }
  pick(f) {
    const list = this.spain;
    const men = list.filter(v => MALE.test(v.name) && !/female/i.test(v.name)), rest = list.filter(v => !men.includes(v));
    return f === 'orcos' ? men[0] || list[0] : men[1] || rest[0] || list[0];      // si hay dos voces, una para cada bando
  }
  // every: segundos mínimos entre dos frases de esta clase; force: corta la anterior
  say(f, key, every = 0, force) {
    const list = L[f][key], now = performance.now() / 1000;
    if (!this.on || !this.spain.length || !list || (every && now - (this.last[key] ?? -99) < every)) return;
    if (!force && this.syn.speaking && now < (this.until || 0)) return;
    let i = (Math.random() * list.length) | 0;
    if (list.length > 1 && this.said === key + i) i = (i + 1) % list.length;
    this.said = key + i; this.last[key] = now; this.until = now + 4;
    const who = key.split('_')[0], [p, r] = TONE[f][who] || TONE[f].aviso, u = this.cur = new SpeechSynthesisUtterance(list[i]), v = this.pick(f);
    u.lang = v.lang; u.voice = v;
    u.pitch = p; u.rate = r; u.volume = 1;
    this.syn.cancel(); this.syn.speak(u);
  }
}
