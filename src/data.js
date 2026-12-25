// Reglas y textos del juego. Todo lo que se quiera equilibrar está aquí.
export const N = 64;            // lado del mapa en casillas
export const TPS = 20;          // pasos de simulación por segundo
export const DT = 1 / TPS;
export const POP_MAX = 60;

export const FACTIONS = {
  nacar: {
    name: 'Corte de Nácar', color: '#35c9bb', dark: '#0f5f63',
    blurb: 'Pueblo de caparazón que subió con la marea. Construye con concha y perla.',
    trait: 'Sus tropas se curan solas al dejar de luchar.',
  },
  cendra: {
    name: 'Hornos de Cendra', color: '#f0713a', dark: '#7a2a18',
    blurb: 'Vasijas de barro con una brasa dentro. Nacen, trabajan y luchan al rojo vivo.',
    trait: 'Sus golpes prenden fuego y siguen quemando unos segundos.',
  },
};

// dmg: daño, cd: segundos entre golpes, range: alcance en casillas
export const UNITS = {
  worker: { hp: 40, dmg: 4, arm: 0, cd: 1.2, range: 0.5, spd: 2.5, sight: 7, r: 0.3, pop: 1, amber: 50, wood: 0, time: 8, from: 'hq' },
  melee:  { hp: 95, dmg: 11, arm: 2, cd: 1.1, range: 0.5, spd: 2.4, sight: 7, r: 0.38, pop: 1, amber: 70, wood: 20, time: 11, from: 'barracks' },
  ranged: { hp: 52, dmg: 9, arm: 0, cd: 1.3, range: 5, spd: 2.5, sight: 8, r: 0.32, pop: 1, amber: 55, wood: 40, time: 11, from: 'barracks' },
  siege:  { hp: 130, dmg: 32, arm: 1, cd: 3, range: 7.5, spd: 1.5, sight: 8, r: 0.55, pop: 2, amber: 140, wood: 100, time: 20, from: 'barracks', needs: 'forge', splash: 1.3, vsB: 2.2 },
};

export const BUILDINGS = {
  hq:       { size: 4, hp: 1100, arm: 3, sight: 9, amber: 400, wood: 300, time: 55, pop: 10, drop: true },
  house:    { size: 2, hp: 320, arm: 1, sight: 5, amber: 0, wood: 70, time: 13, pop: 8 },
  depot:    { size: 2, hp: 380, arm: 1, sight: 6, amber: 0, wood: 80, time: 13, drop: true },
  barracks: { size: 3, hp: 700, arm: 2, sight: 7, amber: 60, wood: 140, time: 22 },
  forge:    { size: 3, hp: 600, arm: 2, sight: 7, amber: 120, wood: 120, time: 24, needs: 'barracks' },
  tower:    { size: 2, hp: 480, arm: 3, sight: 9, amber: 60, wood: 90, time: 17, needs: 'barracks', dmg: 11, cd: 1.1, range: 6.5 },
};
export const BUILD_ORDER = ['house', 'depot', 'barracks', 'forge', 'tower', 'hq'];

export const UPGRADES = {
  atk: { max: 3, amber: 100, wood: 100, time: 25, per: 2 },
  arm: { max: 3, amber: 100, wood: 100, time: 25, per: 1 },
};

export const NAMES = {
  nacar: {
    worker: ['Mariscador', 'Tala, extrae ámbar y construye'],
    melee: ['Pincero', 'Cangrejo de choque, duro de roer'],
    ranged: ['Lanzaperlas', 'Dispara perlas a distancia'],
    siege: ['Caracola', 'Bombardea edificios desde lejos'],
    hq: ['Concha Madre', 'Corazón de la base. Cría mariscadores y guarda recursos'],
    house: ['Charca', 'Permite tener 8 tropas más'],
    depot: ['Cesta de Marea', 'Punto de entrega. Ponla junto a árboles o ámbar'],
    barracks: ['Arrecife', 'Entrena tropas de combate'],
    forge: ['Telar de Mareas', 'Mejora las tropas y permite criar caracolas'],
    tower: ['Faro de Perla', 'Defiende disparando a quien se acerque'],
    atk: ['Pinzas afiladas', 'Más daño para todas las tropas'],
    arm: ['Doble nácar', 'Más armadura para todas las tropas'],
  },
  cendra: {
    worker: ['Cantarillo', 'Tala, extrae ámbar y construye'],
    melee: ['Tinajón', 'Tinaja con puño de piedra'],
    ranged: ['Candil', 'Escupe llamas a distancia'],
    siege: ['Horno Andante', 'Lanza brasas que hunden edificios'],
    hq: ['Gran Horno', 'Corazón de la base. Cuece cantarillos y guarda recursos'],
    house: ['Alfar', 'Permite tener 8 tropas más'],
    depot: ['Leñera', 'Punto de entrega. Ponla junto a árboles o ámbar'],
    barracks: ['Torno de Guerra', 'Entrena tropas de combate'],
    forge: ['Casa del Esmalte', 'Mejora las tropas y permite cocer hornos andantes'],
    tower: ['Chimenea Vigía', 'Defiende disparando a quien se acerque'],
    atk: ['Brasa viva', 'Más daño para todas las tropas'],
    arm: ['Esmalte grueso', 'Más armadura para todas las tropas'],
  },
};

export const MAPS = {
  vado: ['El Vado', 'Un río y tres pasos'],
  lagunas: ['Las Lagunas', 'Campo abierto entre charcas'],
  espesura: ['La Espesura', 'Claros unidos por sendas'],
};
export const LEVELS = {
  facil: ['Tranquilo', 'Para aprender'],
  normal: ['Reñido', 'Ataca con cabeza'],
  dificil: ['Feroz', 'No da tregua'],
};
