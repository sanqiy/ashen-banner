// Battle rules: deployment, movement (Dijkstra over terrain costs), combat forecasts,
// attacks with counterattacks and splash, healing, and the win/lose checks.
// Pure logic with a seeded RNG — no DOM — so the same code is unit-tested under Node.

import { COLS, ROWS, TERRAIN, CLASSES, HERO_NAMES, MAPS } from './config.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

let nextId = 1;
function makeUnit(cls, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side, x, y,
    name: side === 'hero' ? HERO_NAMES[cls] : c.label,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    range: c.range, skill: c.skill, acted: false, movedTiles: 0,
  };
}

export function createBattle(mapIndex, seed = 20261214, carryHp = null) {
  const map = MAPS[mapIndex];
  const units = [];
  for (const [cls, x, y] of map.heroes) {
    const u = makeUnit(cls, 'hero', x, y);
    if (carryHp && carryHp[cls] != null) u.hp = Math.min(u.maxHp, Math.max(1, carryHp[cls] + 8));
    units.push(u);
  }
  for (const [cls, x, y] of map.foes) units.push(makeUnit(cls, 'foe', x, y));
  return {
    mapIndex, map, units, turn: 1, phase: 'hero', // hero -> foe -> hero ...
    rng: makeRng(seed + mapIndex * 7919),
    log: [map.intro], kills: 0, losses: 0, over: null, // over: 'win' | 'lose'
  };
}

export const terrainAt = (battle, x, y) => TERRAIN[battle.map.rows[y][x]];
export const unitAt = (battle, x, y) => battle.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
export const alive = (battle, side) => battle.units.filter(u => u.hp > 0 && u.side === side);

// Tiles a unit can end its move on, with the path cost and a parent pointer for animation.
// Enemies block passage; allies may be passed through but not stopped on.
export function reachable(battle, unit) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(battle, x, y).cost;
      if (!isFinite(step)) continue;
      const occ = unitAt(battle, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const old = best.get(key(x, y));
      if (!old || cost < old.cost) {
        const node = { x, y, cost, from: cur };
        best.set(key(x, y), node);
        queue.push(node);
      }
    }
  }
  for (const [k, node] of best) {
    const occ = unitAt(battle, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(node) {
  const path = [];
  for (let n = node; n; n = n.from) path.unshift({ x: n.x, y: n.y });
  return path;
}

// Every tile the unit could attack from any tile it can reach (the red threat overlay).
export function threatTiles(battle, unit) {
  const out = new Set();
  for (const node of reachable(battle, unit).values()) {
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - node.x) + Math.abs(y - node.y);
      if (d >= unit.range[0] && d <= unit.range[1]) out.add(key(x, y));
    }
  }
  return out;
}

export function targetsFrom(battle, unit, x, y) {
  return alive(battle, unit.side === 'hero' ? 'foe' : 'hero').filter(t => {
    const d = Math.abs(t.x - x) + Math.abs(t.y - y);
    return d >= unit.range[0] && d <= unit.range[1];
  });
}

export function healTargetsFrom(battle, unit, x, y) {
  if (unit.skill !== 'heal') return [];
  return alive(battle, unit.side).filter(t => t !== unit && t.hp < t.maxHp &&
    Math.abs(t.x - x) + Math.abs(t.y - y) >= 1 && Math.abs(t.x - x) + Math.abs(t.y - y) <= 2);
}

function strikeDamage(battle, attacker, defender, movedTiles) {
  const aTerr = terrainAt(battle, attacker.x, attacker.y);
  const dTerr = terrainAt(battle, defender.x, defender.y);
  let dmg = attacker.atk + aTerr.atk - defender.def - dTerr.def;
  if (attacker.skill === 'charge' && movedTiles >= 3) dmg += 3;
  return Math.max(1, dmg);
}

// What the forecast panel shows before the player commits: damage, counter, splash.
export function forecast(battle, attacker, defender, fromX = attacker.x, fromY = attacker.y, movedTiles = attacker.movedTiles) {
  const ghost = { ...attacker, x: fromX, y: fromY };
  const dmg = strikeDamage(battle, ghost, defender, movedTiles);
  const d = dist(ghost, defender);
  const canCounter = defender.hp - dmg > 0 && d >= defender.range[0] && d <= defender.range[1];
  const counter = canCounter ? strikeDamage(battle, defender, ghost, 0) : 0;
  const splash = attacker.skill === 'splash'
    ? alive(battle, defender.side).filter(u => u !== defender && dist(u, defender) === 1).length : 0;
  return { dmg, counter, splash, lethal: dmg >= defender.hp };
}

function hurt(battle, unit, amount, events, label) {
  unit.hp -= amount;
  events.push({ type: 'damage', unit, amount, label });
  if (unit.hp <= 0) {
    unit.hp = 0;
    events.push({ type: 'death', unit });
    battle.log.push(`${unit.name} falls!`);
    if (unit.side === 'foe') battle.kills++; else battle.losses++;
  }
}

// Resolve one attack (and the counterattack / splash). Returns animation events.
export function attack(battle, attacker, defender) {
  const events = [];
  const crit = battle.rng() < 0.1;
  let dmg = strikeDamage(battle, attacker, defender, attacker.movedTiles);
  if (crit) dmg = Math.round(dmg * 1.5);
  battle.log.push(`${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}.`);
  hurt(battle, defender, dmg, events, crit ? 'CRIT ' + dmg : '-' + dmg);
  if (attacker.skill === 'splash') {
    for (const u of alive(battle, defender.side).filter(u => u !== defender && dist(u, defender) === 1)) {
      battle.log.push(`Fire splashes ${u.name} for 3.`);
      hurt(battle, u, 3, events, '-3');
    }
  }
  const d = dist(attacker, defender);
  if (defender.hp > 0 && attacker.hp > 0 && d >= defender.range[0] && d <= defender.range[1]) {
    const back = strikeDamage(battle, defender, attacker, 0);
    battle.log.push(`${defender.name} counters for ${back}.`);
    hurt(battle, attacker, back, events, '-' + back);
  }
  attacker.acted = true;
  checkOver(battle);
  return events;
}

export function heal(battle, cleric, target) {
  const amount = Math.min(12, target.maxHp - target.hp);
  target.hp += amount;
  cleric.acted = true;
  battle.log.push(`${cleric.name} heals ${target.name} for ${amount}.`);
  return [{ type: 'heal', unit: target, amount, label: '+' + amount }];
}

export function checkOver(battle) {
  if (alive(battle, 'foe').length === 0) battle.over = 'win';
  else if (alive(battle, 'hero').length === 0) battle.over = 'lose';
  return battle.over;
}

// Start-of-phase upkeep: forts mend their holder; acted flags reset for the incoming side.
export function beginPhase(battle, side) {
  battle.phase = side;
  if (side === 'hero') battle.turn += battle.turnStarted ? 1 : 0;
  battle.turnStarted = true;
  for (const u of alive(battle, side)) {
    u.acted = false;
    u.movedTiles = 0;
    const t = terrainAt(battle, u.x, u.y);
    if (t.heal && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + t.heal);
      battle.log.push(`${u.name} rests in the fort (+${t.heal} HP).`);
    }
  }
}

export function rankFor(battle) {
  const over = Math.max(0, battle.turn - battle.map.par);
  const score = Math.max(100, 1000 - over * 90 - battle.losses * 160 + battle.kills * 25);
  const rank = battle.losses === 0 && over === 0 ? 'S' : score >= 800 ? 'A' : score >= 600 ? 'B' : 'C';
  return { score, rank };
}
