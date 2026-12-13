// Ashen Banner — shared constants: terrain, unit classes, and the three campaign maps.
// Everything the rules and the renderer agree on lives here so a balance tweak is one edit.

export const COLS = 11;
export const ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, def: 0, atk: 0, color: '#8fae5d', dark: '#7d9c50' },
  '=': { name: 'Road', cost: 1, def: 0, atk: 0, color: '#c9b078', dark: '#bda066' },
  F: { name: 'Forest', cost: 2, def: 2, atk: 0, color: '#4d7c46', dark: '#40693b' },
  H: { name: 'Hill', cost: 2, def: 1, atk: 1, color: '#b39b62', dark: '#a28a53' },
  '~': { name: 'River', cost: Infinity, def: 0, atk: 0, color: '#4a7fa5', dark: '#3f7094' },
  '+': { name: 'Fort', cost: 1, def: 3, atk: 0, heal: 4, color: '#9a8f7d', dark: '#877c6a' },
  '#': { name: 'Ruins', cost: 2, def: 2, atk: 1, color: '#7d7468', dark: '#6d6459' },
};

// range: [min, max] Manhattan distance. skill names the unit's special action, if any.
export const CLASSES = {
  knight:  { label: 'Knight',  glyph: 'K', hp: 29, atk: 10,  def: 4, move: 4, range: [1, 1], skill: null,     color: '#3d6fb4', desc: 'Armoured anchor of the line.' },
  cavalry: { label: 'Cavalry', glyph: 'C', hp: 24, atk: 9,  def: 3, move: 6, range: [1, 1], skill: 'charge', color: '#7a4fa3', desc: 'Charge: +3 damage after moving 3+ tiles.' },
  archer:  { label: 'Archer',  glyph: 'A', hp: 19, atk: 9,  def: 2, move: 4, range: [2, 3], skill: null,     color: '#2e8b6e', desc: 'Strikes from 2–3 tiles; cannot counter up close.' },
  mage:    { label: 'Mage',    glyph: 'M', hp: 18, atk: 11, def: 1, move: 4, range: [1, 2], skill: 'splash', color: '#c2543a', desc: 'Fireball splashes 3 damage to foes beside the target.' },
  cleric:  { label: 'Cleric',  glyph: 'H', hp: 19, atk: 5,  def: 2, move: 4, range: [1, 1], skill: 'heal',   color: '#d9a441', desc: 'Heal an ally for 12 HP at range 1–2 instead of attacking.' },
  brute:   { label: 'Brute',   glyph: 'B', hp: 25, atk: 8,  def: 3, move: 4, range: [1, 1], skill: null,     color: '#8c3b34', desc: 'A wall of muscle with an axe.' },
  raider:  { label: 'Raider',  glyph: 'R', hp: 19, atk: 7,  def: 2, move: 5, range: [1, 1], skill: 'charge', color: '#a35a2e', desc: 'Fast, and hits harder on the charge.' },
  crossbow:{ label: 'Crossbow',glyph: 'X', hp: 16, atk: 7,  def: 2, move: 4, range: [2, 3], skill: null,     color: '#6e5540', desc: 'Bolts from 2–3 tiles away.' },
  shaman:  { label: 'Shaman',  glyph: 'S', hp: 17, atk: 8,  def: 1, move: 4, range: [1, 2], skill: 'splash', color: '#5d4a7a', desc: 'Hexfire splashes like a fireball.' },
  warlord: { label: 'Warlord', glyph: 'W', hp: 33, atk: 10, def: 4, move: 4, range: [1, 1], skill: null,     color: '#5e2430', desc: 'The banner-burner himself. End him.' },
};

export const HERO_NAMES = { knight: 'Bram', cavalry: 'Sera', archer: 'Wren', mage: 'Odo', cleric: 'Mira' };

// Each map: terrain rows, hero deployment, enemy deployment, and the par turn count for ranking.
export const MAPS = [
  {
    name: 'Chapter I — The Ford',
    intro: 'Raiders hold the far bank. Cross the river and break them.',
    par: 6,
    rows: [
      '..F....F...',
      '.F...~~..F.',
      '....H~~....',
      '==....==#..',
      '==.F..==...',
      '....H~~..F.',
      '.F...~~....',
      '..F....F.H.',
    ],
    heroes: [
      ['knight', 1, 3], ['cavalry', 1, 4], ['archer', 0, 2], ['mage', 0, 5], ['cleric', 0, 4],
    ],
    foes: [
      ['brute', 8, 3], ['raider', 9, 4], ['crossbow', 10, 2], ['raider', 8, 5], ['shaman', 10, 5],
    ],
  },
  {
    name: 'Chapter II — Ashwood',
    intro: 'The forest road is an ambush. Use the trees; they cut both ways.',
    par: 7,
    rows: [
      'F.FF...FF.F',
      '.F..#F..F..',
      'FF..==..#F.',
      '..F.==.F...',
      '.#..==..FF.',
      'F.F.==.#...',
      '..F....F.F.',
      'F..F.H...F.',
    ],
    heroes: [
      ['knight', 4, 6], ['cavalry', 6, 7], ['archer', 3, 7], ['mage', 5, 7], ['cleric', 4, 7],
    ],
    foes: [
      ['brute', 5, 1], ['raider', 2, 2], ['raider', 8, 2], ['crossbow', 5, 0], ['shaman', 7, 1], ['brute', 3, 1],
    ],
  },
  {
    name: 'Chapter III — The Burned Keep',
    intro: 'The Warlord waits behind his forts. Take the keep, end the burning.',
    par: 8,
    rows: [
      '...+...H...',
      '.F.+.#.....',
      '....~~..F..',
      '.H..~~.+...',
      '....==.....',
      '.F..==..#..',
      '....~~.....',
      '..H.~~..F..',
    ],
    heroes: [
      ['knight', 1, 4], ['cavalry', 1, 5], ['archer', 0, 3], ['mage', 0, 6], ['cleric', 0, 4],
    ],
    foes: [
      ['warlord', 9, 3], ['brute', 8, 4], ['raider', 7, 5], ['crossbow', 10, 1], ['shaman', 9, 5], ['raider', 8, 2], ['brute', 7, 3],
    ],
  },
];
