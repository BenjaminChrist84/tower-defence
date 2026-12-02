// ============================================================
//  Spieldaten: Türme (Gallier), Gegner (Römer), Level, Dorf
// ============================================================

const TILE = 48;
const COLS = 20;
const ROWS = 12;

// ---------- Gallische Verteidiger (Türme) ----------
// Jede Stufe: dmg, rate (Schüsse/s), range (Felder), cost (Upgrade-Kosten auf diese Stufe)
const TOWERS = {
  spear: {
    name: 'Speerwerfer',
    desc: 'Verlässlicher Krieger. Wirft schwere Speere auf einzelne Römer.',
    unlock: 1, cost: 60, dtype: 'phys', projectile: 'spear', projSpeed: 9,
    levels: [
      { dmg: 16, rate: 1.0, range: 2.6 },
      { dmg: 28, rate: 1.1, range: 2.8, cost: 70 },
      { dmg: 48, rate: 1.25, range: 3.0, cost: 130 },
      { dmg: 82, rate: 1.4, range: 3.3, cost: 230 },
    ],
  },
  archer: {
    name: 'Bogenschütze',
    desc: 'Schnelle Pfeile mit großer Reichweite. Schwach gegen Rüstung.',
    unlock: 1, cost: 75, dtype: 'phys', projectile: 'arrow', projSpeed: 13,
    levels: [
      { dmg: 7, rate: 2.0, range: 3.6 },
      { dmg: 12, rate: 2.3, range: 3.9, cost: 80 },
      { dmg: 19, rate: 2.6, range: 4.2, cost: 140 },
      { dmg: 31, rate: 3.0, range: 4.6, cost: 240 },
    ],
  },
  sling: {
    name: 'Steinschleuderer',
    desc: 'Schleudert Felsbrocken – Flächenschaden gegen dichte Formationen.',
    unlock: 2, cost: 100, dtype: 'phys', projectile: 'stone', projSpeed: 6,
    levels: [
      { dmg: 20, rate: 0.7, range: 2.9, splash: 0.9 },
      { dmg: 34, rate: 0.75, range: 3.1, splash: 1.0, cost: 100 },
      { dmg: 56, rate: 0.8, range: 3.3, splash: 1.1, cost: 170 },
      { dmg: 92, rate: 0.9, range: 3.6, splash: 1.3, cost: 280 },
    ],
  },
  druid: {
    name: 'Druide',
    desc: 'Mistelzauber durchdringt jede Rüstung und verlangsamt die Feinde.',
    unlock: 3, cost: 110, dtype: 'magic', projectile: 'magic', projSpeed: 8,
    levels: [
      { dmg: 8, rate: 1.2, range: 2.6, slow: 0.35 },
      { dmg: 14, rate: 1.3, range: 2.8, slow: 0.45, cost: 100 },
      { dmg: 23, rate: 1.4, range: 3.0, slow: 0.52, cost: 170 },
      { dmg: 38, rate: 1.6, range: 3.3, slow: 0.6, cost: 280 },
    ],
  },
  fire: {
    name: 'Feuertopfwerfer',
    desc: 'Brennende Tontöpfe: Flächenschaden und Brand, halbiert Rüstung.',
    unlock: 5, cost: 150, dtype: 'fire', projectile: 'firepot', projSpeed: 6,
    levels: [
      { dmg: 14, rate: 0.6, range: 3.0, splash: 0.8, burn: 10 },
      { dmg: 22, rate: 0.65, range: 3.2, splash: 0.9, burn: 18, cost: 140 },
      { dmg: 35, rate: 0.7, range: 3.4, splash: 1.0, burn: 30, cost: 230 },
      { dmg: 56, rate: 0.8, range: 3.7, splash: 1.2, burn: 50, cost: 360 },
    ],
  },
  bard: {
    name: 'Barde',
    desc: 'Kampflieder stärken alle Verteidiger in der Nähe (mehr Schaden).',
    unlock: 7, cost: 120, dtype: 'none', projectile: null,
    levels: [
      { buff: 0.15, range: 2.0 },
      { buff: 0.22, range: 2.2, cost: 110 },
      { buff: 0.30, range: 2.4, cost: 180 },
      { buff: 0.40, range: 2.7, cost: 300 },
    ],
  },
};
const TOWER_ORDER = ['spear', 'archer', 'sling', 'druid', 'fire', 'bard'];
const MAX_LEVEL_DORF_REQ = 6; // Turmstufe 4 benötigt Dorfstufe 6

// ---------- Römische Angreifer ----------
const ENEMIES = {
  legionary: { name: 'Legionär', desc: 'Standard-Infanterie mit Scutum.', hp: 55, speed: 1.0, armor: 0.2, gold: 5, xp: 2, coins: 1, cost: 1, lives: 1, spacing: 0.9 },
  velites: { name: 'Veles', desc: 'Leichte, schnelle Plänkler ohne Rüstung.', hp: 32, speed: 1.6, armor: 0, gold: 4, xp: 2, coins: 1, cost: 1, lives: 1, spacing: 0.6 },
  eques: { name: 'Reiter', desc: 'Römische Kavallerie – sehr schnell.', hp: 85, speed: 2.0, armor: 0.15, gold: 9, xp: 4, coins: 2, cost: 2.5, lives: 2, spacing: 0.8 },
  testudo: { name: 'Testudo', desc: 'Schildkrötenformation – extrem gepanzert gegen Pfeile & Speere.', hp: 140, speed: 0.6, armor: 0.6, gold: 11, xp: 5, coins: 2, cost: 3, lives: 2, spacing: 1.5 },
  aquilifer: { name: 'Adlerträger', desc: 'Trägt den Legionsadler und heilt Römer in der Nähe.', hp: 110, speed: 0.9, armor: 0.2, gold: 12, xp: 6, coins: 3, cost: 4, lives: 2, spacing: 1.6, heal: 0.03 },
  centurio: { name: 'Centurio', desc: 'Erfahrener Offizier – zäh und gut gerüstet.', hp: 320, speed: 0.8, armor: 0.35, gold: 25, xp: 10, coins: 5, cost: 7, lives: 3, spacing: 2.0 },
  ram: { name: 'Rammbock', desc: 'Belagerungsgerät. Enorm viele Lebenspunkte.', hp: 900, speed: 0.45, armor: 0.45, gold: 60, xp: 25, coins: 12, cost: 20, lives: 8, spacing: 3.0, boss: true },
  legatus: { name: 'Legatus', desc: 'Der Feldherr persönlich. Heilt und treibt seine Truppen an.', hp: 2600, speed: 0.5, armor: 0.3, gold: 150, xp: 80, coins: 40, lives: 20, spacing: 3.0, boss: true, heal: 0.02 },
};
const ENEMY_ORDER = ['legionary', 'velites', 'eques', 'testudo', 'aquilifer', 'centurio', 'ram', 'legatus'];

// ---------- Level / Feldzüge ----------
// Pfad-Wegpunkte in Feldkoordinaten (Spalte, Zeile). -1 / 20 / 12 = außerhalb des Feldes.
const LEVELS = [
  {
    name: 'Waldrand', sub: 'Die ersten Späher der Legion', theme: 'forest',
    waves: 5, hpMult: 1.0, budget: 6, startGold: 160, rec: 1,
    enemies: { legionary: 1, velites: 2 },
    paths: [[[-1, 2], [5, 2], [5, 8], [12, 8], [12, 4], [20, 4]]],
  },
  {
    name: 'Flussfurt', sub: 'Die Römer queren den Fluss', theme: 'river',
    waves: 6, hpMult: 1.5, budget: 7, startGold: 180, rec: 2,
    enemies: { legionary: 1, velites: 1, testudo: 3 },
    paths: [[[-1, 9], [4, 9], [4, 3], [9, 3], [9, 9], [15, 9], [15, 2], [20, 2]]],
    water: [[11, 0, 2, 12]],
  },
  {
    name: 'Hügelpass', sub: 'Reiter im Gebirge', theme: 'hills',
    waves: 7, hpMult: 2.1, budget: 8, startGold: 200, rec: 3,
    enemies: { legionary: 1, velites: 1, testudo: 3, eques: 2 },
    paths: [[[3, -1], [3, 4], [8, 4], [8, 1], [14, 1], [14, 7], [6, 7], [6, 10], [20, 10]]],
  },
  {
    name: 'Moorland', sub: 'Ein Centurio führt den Marsch', theme: 'moor',
    waves: 8, hpMult: 2.9, budget: 9, startGold: 220, rec: 4,
    enemies: { legionary: 1, velites: 1, testudo: 2, eques: 2, centurio: 5 },
    paths: [[[-1, 1], [16, 1], [16, 5], [3, 5], [3, 9], [18, 9], [18, 12]]],
    water: [[0, 6, 2, 2], [8, 10, 3, 2], [18, 2, 2, 3], [10, 3, 2, 1]],
  },
  {
    name: 'Heiliger Hain', sub: 'Sie wollen unsere Druiden!', theme: 'grove',
    waves: 9, hpMult: 3.8, budget: 10, startGold: 240, rec: 5,
    enemies: { legionary: 1, velites: 1, testudo: 2, eques: 2, centurio: 4, aquilifer: 3 },
    boss: 'ram',
    paths: [[[-1, 6], [4, 6], [4, 2], [10, 2], [10, 9], [15, 9], [15, 4], [20, 4]]],
  },
  {
    name: 'Küstendorf', sub: 'Landung am Strand', theme: 'coast',
    waves: 10, hpMult: 4.9, budget: 11, startGold: 260, rec: 6,
    enemies: { legionary: 1, velites: 1, testudo: 2, eques: 1, centurio: 3, aquilifer: 3 },
    boss: 'ram',
    paths: [[[20, 10], [13, 10], [13, 4], [8, 4], [8, 10], [3, 10], [3, 4], [-1, 4]]],
    water: [[0, 0, 20, 2]],
  },
  {
    name: 'Winterfeste', sub: 'Schnee, Eis und Eisen', theme: 'winter',
    waves: 12, hpMult: 6.2, budget: 12, startGold: 280, rec: 7,
    enemies: { legionary: 1, velites: 1, testudo: 1, eques: 1, centurio: 3, aquilifer: 2 },
    boss: 'ram',
    paths: [[[-1, 1], [18, 1], [18, 10], [2, 10], [2, 4], [14, 4], [14, 7], [6, 7]]],
  },
  {
    name: 'Die große Belagerung', sub: 'Der Legatus greift von zwei Seiten an', theme: 'siege',
    waves: 15, hpMult: 7.8, budget: 13, startGold: 320, rec: 8,
    enemies: { legionary: 1, velites: 1, testudo: 1, eques: 1, centurio: 2, aquilifer: 2, ram: 8 },
    boss: 'legatus',
    paths: [
      [[-1, 1], [6, 1], [6, 4], [12, 4], [12, 6], [20, 6]],
      [[-1, 10], [6, 10], [6, 8], [12, 8], [12, 6], [20, 6]],
    ],
  },
];

const THEMES = {
  forest: { grass: '#5d8a3a', grass2: '#4f7a30', path: '#a5834f', path2: '#bf9c66', tree: '#2f5a24', deco: 0.10 },
  river:  { grass: '#679a41', grass2: '#588a37', path: '#a88553', path2: '#c3a06c', tree: '#335f27', deco: 0.06 },
  hills:  { grass: '#7c9a4a', grass2: '#6b8840', path: '#9c7f55', path2: '#b5976a', tree: '#3d6230', deco: 0.05, rocks: true },
  moor:   { grass: '#5b6e3a', grass2: '#4d5f31', path: '#7d6a48', path2: '#94805c', tree: '#33452a', deco: 0.06, water: '#3f5a4c' },
  grove:  { grass: '#4f8a3f', grass2: '#427834', path: '#a5834f', path2: '#bf9c66', tree: '#24502a', deco: 0.12, stones: true },
  coast:  { grass: '#8aa84f', grass2: '#7a9846', path: '#d2b37a', path2: '#e3c992', tree: '#3d6a2c', deco: 0.04, water: '#3f86b5' },
  winter: { grass: '#dfe8ee', grass2: '#cdd9e2', path: '#9a8a78', path2: '#b3a593', tree: '#2f4d3a', deco: 0.07, snow: true },
  siege:  { grass: '#7a8a46', grass2: '#6b7a3c', path: '#8c7350', path2: '#a58b65', tree: '#3a5a2a', deco: 0.04 },
};

// ---------- Dorf-Ausbau (Meta-Progression) ----------
const UPGRADE_COSTS = [40, 90, 160, 260, 400];
const UPGRADE_REQ = [1, 2, 4, 6, 8]; // benötigte Dorfstufe pro Ausbaustufe
const VILLAGE_UPGRADES = {
  schmiede:  { name: 'Waffenschmiede', desc: '+10 % Schaden aller Verteidiger', icon: '⚒️' },
  schatz:    { name: 'Schatzkammer',  desc: '+40 Startgold pro Mission', icon: '💰' },
  palisade:  { name: 'Palisade',      desc: '+4 Leben pro Mission', icon: '🪵' },
  uebung:    { name: 'Übungsplatz',   desc: '+6 % Reichweite aller Verteidiger', icon: '🎯' },
  markt:     { name: 'Marktplatz',    desc: '+10 % Gold pro besiegtem Römer', icon: '⚖️' },
  zimmerei:  { name: 'Zimmerei',      desc: '−6 % Bau- und Ausbaukosten', icon: '🪚' },
  kraeuter:  { name: 'Kräutergarten', desc: '−10 % Abklingzeit der Fähigkeiten, +15 % Wildschwein-Schaden', icon: '🌿' },
};
const UPGRADE_ORDER = ['schmiede', 'schatz', 'palisade', 'uebung', 'markt', 'zimmerei', 'kraeuter'];

// ---------- Fähigkeiten ----------
const ABILITIES = {
  potion: { name: 'Kräutertrank', desc: '8 s lang +50 % Schaden und +25 % Angriffstempo', unlock: 1, cooldown: 50, duration: 8 },
  boars:  { name: 'Wildschwein-Ansturm', desc: 'Eine Rotte Wildschweine stürmt den Weg entlang', unlock: 4, cooldown: 70 },
};

// ---------- Dorfstufen (Erfahrung) ----------
const DORF_XP = [0, 120, 350, 700, 1150, 1700, 2400, 3200, 4200, 5400, 6800, 8400, 10200, 12200, 14500];
const MAX_DORF = DORF_XP.length;

function dorfLevelFromXp(xp) {
  let lvl = 1;
  for (let i = 1; i < DORF_XP.length; i++) if (xp >= DORF_XP[i]) lvl = i + 1;
  return lvl;
}
