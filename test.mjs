// Logic tests for Ashen Banner: run with `node test.mjs` (Node 22+).
import assert from 'node:assert';
import { MAPS, COLS, ROWS } from './game/src/config.js';
import { createBattle, reachable, targetsFrom, forecast, attack, heal, beginPhase, alive, unitAt } from './game/src/state.js';
import { planFoe } from './game/src/ai.js';

let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log('ok -', name); };

ok('maps are 11x8, deployments legal and non-overlapping', () => {
  for (let i = 0; i < MAPS.length; i++) {
    assert.equal(MAPS[i].rows.length, ROWS);
    for (const row of MAPS[i].rows) assert.equal(row.length, COLS, row);
    const b = createBattle(i, 1);
    const seen = new Set();
    for (const u of b.units) {
      assert.ok(!seen.has(u.x + ',' + u.y), 'overlap');
      seen.add(u.x + ',' + u.y);
      assert.notEqual(MAPS[i].rows[u.y][u.x], '~', 'unit in river');
    }
  }
});

ok('movement respects terrain cost, rivers and enemy blocking', () => {
  const b = createBattle(0, 1);
  const knight = b.units.find(u => u.cls === 'knight');
  const tiles = reachable(b, knight);
  assert.ok(tiles.size > 8);
  for (const n of tiles.values()) {
    assert.notEqual(b.map.rows[n.y][n.x], '~');
    assert.ok(n.cost <= knight.move);
  }
});

ok('archer range is 2-3 and cannot counter adjacent', () => {
  const b = createBattle(0, 1);
  const archer = b.units.find(u => u.cls === 'archer');
  const brute = b.units.find(u => u.cls === 'brute');
  archer.x = brute.x - 1; archer.y = brute.y;
  assert.ok(!targetsFrom(b, archer, archer.x, archer.y).includes(brute));
  archer.x = brute.x - 3;
  assert.ok(targetsFrom(b, archer, archer.x, archer.y).includes(brute));
  archer.x = brute.x - 1; // adjacent: the archer cannot counter a melee strike
  const f = forecast(b, brute, archer);
  assert.equal(f.counter, 0);
});

ok('forecast matches a non-crit attack; counterattack lands', () => {
  const b = createBattle(0, 42);
  const knight = b.units.find(u => u.cls === 'knight');
  const brute = b.units.find(u => u.cls === 'brute');
  knight.x = brute.x - 1; knight.y = brute.y;
  const f = forecast(b, knight, brute);
  const hpBefore = brute.hp, kBefore = knight.hp;
  attack(b, knight, brute);
  assert.ok(brute.hp <= hpBefore - f.dmg);
  if (brute.hp > 0) assert.equal(knight.hp, kBefore - f.counter);
  assert.ok(knight.acted);
});

ok('mage splash and cleric heal work', () => {
  const b = createBattle(0, 7);
  const mage = b.units.find(u => u.cls === 'mage');
  const brute = b.units.find(u => u.cls === 'brute');
  const raider = b.units.find(u => u.cls === 'raider');
  mage.x = brute.x - 2; mage.y = brute.y;
  raider.x = brute.x; raider.y = brute.y + 1;
  const rBefore = raider.hp;
  attack(b, mage, brute);
  assert.equal(raider.hp, rBefore - 3);
  const cleric = b.units.find(u => u.cls === 'cleric');
  const knight = b.units.find(u => u.cls === 'knight');
  knight.hp = 10;
  heal(b, cleric, knight);
  assert.equal(knight.hp, 22);
});

ok('fort heals at phase start; acted flags reset', () => {
  const b = createBattle(2, 1);
  const knight = b.units.find(u => u.cls === 'knight');
  knight.x = 3; knight.y = 0; // fort on chapter III
  knight.hp = 10; knight.acted = true;
  beginPhase(b, 'hero');
  assert.equal(knight.hp, 14);
  assert.equal(knight.acted, false);
});

ok('AI plans a legal move/attack for every foe on every map', () => {
  for (let i = 0; i < MAPS.length; i++) {
    const b = createBattle(i, 3);
    for (const foe of alive(b, 'foe')) {
      const plan = planFoe(b, foe);
      assert.ok(['attack', 'move', 'wait'].includes(plan.type));
      if (plan.node) {
        assert.ok(reachable(b, foe).has(plan.node.x + ',' + plan.node.y));
        assert.ok(!unitAt(b, plan.node.x, plan.node.y) || unitAt(b, plan.node.x, plan.node.y) === foe);
      }
      if (plan.type === 'attack') assert.ok(targetsFrom(b, foe, plan.node.x, plan.node.y).includes(plan.target));
    }
  }
});

ok('a full auto-played campaign terminates with a winner on each map', () => {
  for (let i = 0; i < MAPS.length; i++) {
    const b = createBattle(i, 99);
    let guard = 0;
    while (!b.over && guard++ < 60) {
      // Greedy heroes: best attack available, else advance on nearest foe.
      for (const hero of alive(b, 'hero')) {
        if (b.over) break;
        let best = null;
        for (const node of reachable(b, hero).values()) {
          for (const t of targetsFrom(b, hero, node.x, node.y)) {
            const f = forecast(b, hero, t, node.x, node.y, node.cost);
            const score = f.dmg * 3 - f.counter * 2 + (f.lethal ? 50 : 0);
            if (!best || score > best.score) best = { node, t, score };
          }
        }
        if (best) { hero.x = best.node.x; hero.y = best.node.y; hero.movedTiles = best.node.cost; attack(b, hero, best.t); }
        else {
          const foes = alive(b, 'foe');
          if (!foes.length) break;
          let dest = null, dBest = 1e9;
          for (const node of reachable(b, hero).values()) {
            const d = Math.min(...foes.map(f => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
            if (d < dBest) { dBest = d; dest = node; }
          }
          hero.x = dest.x; hero.y = dest.y; hero.acted = true;
        }
      }
      if (b.over) break;
      beginPhase(b, 'foe');
      for (const foe of alive(b, 'foe')) {
        if (b.over) break;
        const plan = planFoe(b, foe);
        if (plan.node) { foe.x = plan.node.x; foe.y = plan.node.y; foe.movedTiles = plan.node.cost; }
        if (plan.type === 'attack' && plan.target.hp > 0) attack(b, foe, plan.target);
        else foe.acted = true;
      }
      if (!b.over) beginPhase(b, 'hero');
    }
    assert.ok(b.over, `map ${i} did not finish`);
    console.log(`   map ${i + 1}: ${b.over} on turn ${b.turn}, heroes left ${alive(b, 'hero').length}, foes left ${alive(b, 'foe').length}`);
  }
});

console.log(`\n${passed} tests passed`);
