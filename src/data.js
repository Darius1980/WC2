// Reglas y textos del juego. Todo lo que se quiera equilibrar está aquí.
export const N = 64;            // lado del mapa en casillas
export const TPS = 20;          // pasos de simulación por segundo
export const DT = 1 / TPS;
export const POP_MAX = 60;

// Bienes. Oro y madera se recogen; comida y acero los producen los edificios.
export const RES = ['amber', 'wood', 'food', 'steel'];
export const RES_NAME = { amber: 'oro', wood: 'madera', food: 'comida', steel: 'acero' };

export const FACTIONS = {
  humanos: {
    name: 'Reino de Valdoro', color: '#e0b04a', dark: '#6b1f33', race: 'Humanos',
    trait: 'Disciplinados: sus tropas se curan al dejar de luchar.',
  },
  orcos: {
    name: 'Clanes de Ceniza', color: '#38b6a4', dark: '#34414d', race: 'Orcos',
    trait: 'Untan sus armas en brea: el enemigo sigue ardiendo.',
  },
};

// dmg: daño, cd: segundos entre golpes, range: alcance en casillas
export const UNITS = {
  worker: { hp: 40, dmg: 4, arm: 0, cd: 1.2, range: 0.5, spd: 2.5, sight: 7, r: 0.3, pop: 1, amber: 50, time: 8, from: 'hq' },
  melee:  { hp: 95, dmg: 11, arm: 2, cd: 1.1, range: 0.5, spd: 2.4, sight: 7, r: 0.36, pop: 1, amber: 65, food: 20, time: 11, from: 'barracks' },
  ranged: { hp: 52, dmg: 9, arm: 0, cd: 1.3, range: 5, spd: 2.5, sight: 8, r: 0.32, pop: 1, amber: 45, wood: 35, food: 15, time: 11, from: 'barracks' },
  rider:  { hp: 165, dmg: 17, arm: 3, cd: 1.1, range: 0.6, spd: 3.5, sight: 8, r: 0.5, pop: 2, amber: 100, food: 40, steel: 25, time: 17, from: 'barracks', needs: 'forge' },
  siege:  { hp: 130, dmg: 32, arm: 1, cd: 3, range: 7.5, spd: 1.5, sight: 8, r: 0.6, pop: 2, amber: 110, wood: 100, steel: 30, time: 20, from: 'barracks', needs: 'forge', splash: 1.3, vsB: 2.2 },
};

// gives: lo que produce un edificio cada `every` segundos; uses: lo que gasta para ello
export const BUILDINGS = {
  hq:       { size: 4, hp: 1100, arm: 3, sight: 9, amber: 400, wood: 300, time: 55, pop: 10, drop: true },
  house:    { size: 3, hp: 380, arm: 1, sight: 5, wood: 75, time: 13, pop: 8, gives: { food: 4 }, every: 5 },
  depot:    { size: 2, hp: 380, arm: 1, sight: 6, wood: 80, time: 13, drop: true, bonus: 0.25 },
  barracks: { size: 3, hp: 700, arm: 2, sight: 7, amber: 60, wood: 140, time: 22 },
  forge:    { size: 3, hp: 600, arm: 2, sight: 7, amber: 120, wood: 120, time: 24, needs: 'barracks', gives: { steel: 5 }, uses: { amber: 6, wood: 4 }, every: 5, stock: 200 },
  tower:    { size: 2, hp: 480, arm: 3, sight: 9, amber: 60, wood: 90, time: 17, needs: 'barracks', dmg: 11, cd: 1.1, range: 6.5 },
};
export const BUILD_ORDER = ['house', 'depot', 'barracks', 'forge', 'tower', 'hq'];

export const UPGRADES = {
  atk: { max: 3, amber: 90, steel: 35, time: 25, per: 2, from: 'forge' },
  arm: { max: 3, amber: 90, steel: 35, time: 25, per: 1, from: 'forge' },
  // herramientas de los obreros: per es cuánto aceleran el trabajo por nivel
  pick:   { max: 3, amber: 60, wood: 60, time: 20, per: 0.25, from: 'depot' },
  axe:    { max: 3, amber: 60, wood: 60, time: 20, per: 0.25, from: 'depot' },
  hammer: { max: 3, amber: 50, wood: 50, time: 16, per: 0.25, from: 'depot' },
};
export const TOOLS = ['pick', 'axe', 'hammer'];

// Niveles de los edificios (lv 0, 1 y 2, que en pantalla son 1, 2 y 3). hp: vida de más por nivel.
//   rate: producen más rápido · train: entrenan más rápido · bonus: madera de más · dmg y range: la torre
export const LEVEL_MAX = 2;
export const LEVEL_HP = 0.2;
export const LEVELUP = {
  hq:       { amber: 180, wood: 140, time: 30, train: 0.3 },
  house:    { amber: 30, wood: 60, time: 14, rate: 0.4 },
  depot:    { amber: 40, wood: 70, time: 14, bonus: 0.15 },
  barracks: { amber: 80, wood: 100, time: 22, train: 0.3 },
  forge:    { amber: 100, wood: 90, time: 22, rate: 0.4 },
  tower:    { amber: 60, wood: 70, time: 16, dmg: 5, range: 0.7 },
};

export const NAMES = {
  humanos: {
    worker: ['Aldeano', 'Tala, extrae oro y construye'],
    melee: ['Guardia', 'Infantería de espada y escudo'],
    ranged: ['Arquero', 'Dispara flechas a distancia'],
    rider: ['Jinete', 'Caballería rápida y resistente'],
    siege: ['Trabuquete', 'Derriba edificios desde lejos'],
    hq: ['Fortaleza', 'Corazón de la base. Forma aldeanos y guarda recursos'],
    house: ['Granja', 'Produce comida y da sitio a 8 tropas más'],
    depot: ['Serrería', 'Punto de entrega: la madera rinde más. Mejora las herramientas'],
    barracks: ['Cuartel', 'Entrena tropas de combate'],
    forge: ['Fundición', 'Convierte oro y madera en acero. Mejora a las tropas'],
    tower: ['Atalaya', 'Defiende disparando a quien se acerque'],
    atk: ['Filo templado', 'Más daño para todas las tropas'],
    arm: ['Cota doble', 'Más armadura para todas las tropas'],
    pick: ['Picos de acero', 'Se saca oro más rápido y se carga más'],
    axe: ['Hachas de leñador', 'Se tala más rápido y se carga más'],
    hammer: ['Mazos de cantero', 'Se construye y se repara más rápido'],
  },
  orcos: {
    worker: ['Bracero', 'Tala, extrae oro y construye'],
    melee: ['Machacador', 'Orco de choque con maza de hueso'],
    ranged: ['Hondero', 'Lanza piedras ardientes a distancia'],
    rider: ['Jinete de uro', 'Embiste a lomos de un toro salvaje'],
    siege: ['Tirahuesos', 'Derriba edificios desde lejos'],
    hq: ['Gran Tienda', 'Corazón de la base. Cría braceros y guarda recursos'],
    house: ['Corral', 'Produce comida y da sitio a 8 tropas más'],
    depot: ['Tajo', 'Punto de entrega: la madera rinde más. Mejora las herramientas'],
    barracks: ['Foso de Lucha', 'Entrena tropas de combate'],
    forge: ['Horno de Roca', 'Convierte oro y madera en acero. Mejora a las tropas'],
    tower: ['Vigía', 'Defiende disparando a quien se acerque'],
    atk: ['Brea espesa', 'Más daño para todas las tropas'],
    arm: ['Cuero y hueso', 'Más armadura para todas las tropas'],
    pick: ['Picos de colmillo', 'Se saca oro más rápido y se carga más'],
    axe: ['Hachas dentadas', 'Se tala más rápido y se carga más'],
    hammer: ['Mazas de obra', 'Se construye y se repara más rápido'],
  },
};
