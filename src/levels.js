// La campaña. Cada nivel abre algo nuevo; el mapa se genera distinto en cada intento.
//   map: tipo de terreno (ver KINDS en map.js) o 'azar', que evita repetir el de la partida anterior
//   goals: lo que hay que cumplir · allow: lo que se puede construir y entrenar (sin allow, todo); 'lv' es mejorar edificios
//   foe: nivel del rival automático · camp: campamento quieto · waves: ataques programados (segundo, tropas)
const B1 = ['worker', 'house', 'depot'], B2 = [...B1, 'barracks', 'melee', 'ranged', 'lv', 'pick', 'axe', 'hammer'], B3 = [...B2, 'forge', 'rider', 'atk', 'arm'];

export const LEVELS = [
  { name: 'Manos a la tierra', text: 'Aprende a mandar a tus obreros: oro de la veta y madera del bosque.', map: 'azar', allow: [], start: { amber: 0, wood: 0, food: 0 }, goals: [{ t: 'gather', res: 'amber', n: 64 }, { t: 'gather', res: 'wood', n: 64 }], tips: ['oro', 'madera'] },
  { name: 'Techo y pan', text: 'Haz crecer el poblado: más obreros y los primeros edificios que producen comida.', map: 'azar', allow: B1, goals: [{ t: 'units', type: 'worker', n: 7 }, { t: 'built', type: 'house', n: 2 }, { t: 'gather', res: 'food', n: 40 }], tips: ['oro', 'obreros', 'casa', 'casa2'] },
  { name: 'La primera guardia', text: 'Levanta un cuartel y forma a tus primeros soldados.', map: 'azar', allow: B2, goals: [{ t: 'built', type: 'barracks', n: 1 }, { t: 'units', type: 'melee', n: 3 }, { t: 'units', type: 'ranged', n: 3 }], tips: ['oro', 'madera', 'casa', 'cuartel', 'soldados'] },
  { name: 'Humo al otro lado', text: 'Hay un campamento enemigo pasado el río. Reúne tropas y arrásalo.', map: 'vado', allow: B2, camp: { melee: 3, ranged: 1 }, goals: [{ t: 'raze' }], tips: ['cuartel', 'soldados', 'ataca'] },
  { name: 'Tres noches', text: 'Vienen a por ti. Aguanta los ataques hasta que amanezca.', map: 'azar', allow: [...B2, 'tower'], waves: [[120, { melee: 3 }], [210, { melee: 3, ranged: 2 }], [300, { melee: 5, ranged: 4 }]], goals: [{ t: 'last', n: 390 }], tips: ['cuartel', 'torre', 'mejora'] },
  { name: 'Hierro candente', text: 'Funde acero y monta a tus primeros jinetes mientras te hostigan.', map: 'azar', allow: [...B3, 'tower'], waves: [[200, { melee: 3, ranged: 1 }], [320, { melee: 4, ranged: 2 }]], goals: [{ t: 'gather', res: 'steel', n: 60 }, { t: 'units', type: 'rider', n: 2 }], tips: ['cuartel', 'fundicion', 'herramientas', 'jinetes'] },
  { name: 'Cara a cara', text: 'Tu primer rival de verdad: construye y ataca como tú. Destruye su base.', map: 'azar', foe: 'facil', goals: [{ t: 'raze' }], tips: ['ataca'] },
  { name: 'Aguas partidas', text: 'Campo abierto entre lagos. Quien domine las vetas del centro, manda.', map: 'lagunas', foe: 'medio', goals: [{ t: 'raze' }] },
  { name: 'Entre los árboles', text: 'Sendas estrechas y emboscadas. Las máquinas de asedio abren camino.', map: 'espesura', foe: 'medio', goals: [{ t: 'raze' }] },
  { name: 'El vado rojo', text: 'Un rival curtido, que mejora a sus tropas y no perdona descuidos.', map: 'vado', foe: 'normal', goals: [{ t: 'raze' }] },
  { name: 'Sin descanso', text: 'Ataques seguidos y cada vez mayores. Defiende bien antes de avanzar.', map: 'azar', foe: 'dificil', goals: [{ t: 'raze' }] },
  { name: 'Ceniza o corona', text: 'La batalla final: el enemigo empieza con más tropas y más recursos.', map: 'espesura', foe: 'dificil', camp: { melee: 1, ranged: 1 }, rich: 60, goals: [{ t: 'raze' }] },
];
