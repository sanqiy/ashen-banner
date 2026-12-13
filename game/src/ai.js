// Enemy AI: for each foe, search every reachable tile against every hero it could strike
// from there, and take the plan with the best trade — damage dealt and kills, minus the
// counterattack it would eat and the hero threat the landing tile sits inside.
// A foe with no attack in reach advances toward the nearest hero, preferring cover.

import { alive, reachable, pathTo, targetsFrom, forecast, terrainAt, dist, key } from './state.js';

function heroThreat(battle) {
  // How much damage heroes could plausibly deal to a foe standing on each tile next turn.
  const threat = new Map();
  for (const hero of alive(battle, 'hero')) {
    for (const node of reachable(battle, hero).values()) {
      for (let dx = -hero.range[1]; dx <= hero.range[1]; dx++) {
        for (let dy = -hero.range[1]; dy <= hero.range[1]; dy++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d < hero.range[0] || d > hero.range[1]) continue;
          const k = key(node.x + dx, node.y + dy);
          threat.set(k, Math.max(threat.get(k) || 0, hero.atk));
        }
      }
    }
  }
  return threat;
}

export function planFoe(battle, foe) {
  const heroes = alive(battle, 'hero');
  if (!heroes.length) return { type: 'wait' };
  const threat = heroThreat(battle);
  const moves = reachable(battle, foe);
  let best = null;

  for (const node of moves.values()) {
    const moved = node.cost;
    const cover = terrainAt(battle, node.x, node.y).def;
    const danger = (threat.get(key(node.x, node.y)) || 0) * 0.55;
    for (const target of targetsFrom(battle, foe, node.x, node.y)) {
      const f = forecast(battle, foe, target, node.x, node.y, moved);
      let score = f.dmg * 3 + f.splash * 7 - f.counter * 2.2 + cover * 1.6 - danger;
      if (f.lethal) score += 60;
      if (target.skill === 'heal') score += 9; // shoot the medic first
      if (target.hp <= 8) score += 6;
      if (!best || score > best.score) best = { type: 'attack', node, target, score };
    }
    // Advancing without an attack: close on the weakest nearby hero, stay in cover.
    const nearest = Math.min(...heroes.map(h => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
    const advance = -nearest * 4 + cover * 2.2 - danger * 0.7 + (node.cost > 0 ? 1 : 0);
    if (!best || advance > best.score) {
      // Only let an advance plan win if no attack plan exists yet, or it is clearly safer
      // than a suicidal attack (score below zero).
      if (!best || best.type === 'move' || best.score < 0) {
        if (!best || advance > best.score) best = { type: 'move', node, score: advance };
      }
    }
  }
  if (best && best.node) best.path = pathTo(best.node);
  return best || { type: 'wait' };
}

// Order foes so finishers act first: those who can kill this phase go before the rest.
export function foeOrder(battle) {
  return alive(battle, 'foe')
    .map(foe => ({ foe, plan: planFoe(battle, foe) }))
    .sort((a, b) => (b.plan.score || 0) - (a.plan.score || 0))
    .map(e => e.foe);
}

export { dist };
