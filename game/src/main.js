// Ashen Banner — game flow: selection, movement animation, attacks, the enemy phase,
// chapter progression, and the deterministic ?shot= states used for screenshots.

import { createBattle, reachable, pathTo, targetsFrom, healTargetsFrom, forecast, attack, heal, beginPhase, unitAt, alive, key, threatTiles } from './state.js';
import { planFoe } from './ai.js';
import { draw } from './render.js';
import { attachInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261214;

const state = {
  screen: 'title', battle: createBattle(0, seed), selected: null, hoverUnit: null,
  moveTiles: null, attackTiles: null, pathPreview: null, cursor: null,
  forecast: null, moved: false, preMove: null, animating: false,
  showThreat: false, threat: new Set(), floaters: [], overlayButton: null,
  carryHp: null, chapter: 0,
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function say(text) { status.textContent = text; }

function refreshThreat() {
  state.threat = new Set();
  if (!state.showThreat) return;
  for (const foe of alive(state.battle, 'foe')) for (const k of threatTiles(state.battle, foe)) state.threat.add(k);
}

function clearSelection() {
  state.selected = null; state.moveTiles = null; state.attackTiles = null;
  state.pathPreview = null; state.forecast = null; state.moved = false; state.preMove = null;
}

function select(unit) {
  clearSelection();
  state.selected = unit;
  state.cursor = { x: unit.x, y: unit.y };
  state.moveTiles = reachable(state.battle, unit);
  showTargets(unit, unit.x, unit.y);
  say(`${unit.name} selected. ${state.moveTiles.size} tiles reachable.`);
}

function showTargets(unit, x, y) {
  const tiles = new Set();
  for (const t of targetsFrom(state.battle, unit, x, y)) tiles.add(key(t.x, t.y));
  for (const t of healTargetsFrom(state.battle, unit, x, y)) tiles.add(key(t.x, t.y));
  state.attackTiles = tiles;
}

async function animateMove(unit, path) {
  state.animating = true;
  for (const step of path.slice(1)) {
    unit.x = step.x; unit.y = step.y;
    await sleep(105);
  }
  state.animating = false;
}

function showEvents(events) {
  for (const e of events) {
    if (e.type === 'damage') state.floaters.push({ unit: e.unit, label: e.label, kind: 'damage', age: 0 });
    if (e.type === 'heal') state.floaters.push({ unit: e.unit, label: e.label, kind: 'heal', age: 0 });
    if (e.type === 'death') state.floaters.push({ unit: e.unit, label: '✝', kind: 'damage', age: 0 });
  }
}

function afterAction() {
  refreshThreat();
  if (state.battle.over === 'win') { state.screen = 'chapterWin'; say('Chapter won.'); }
  else if (state.battle.over === 'lose') { state.screen = 'lose'; say('Your company has fallen.'); }
  else if (state.battle.phase === 'hero' && alive(state.battle, 'hero').every(u => u.acted)) {
    state.battle.log.push('All heroes have acted — ending turn.');
    endTurn();
  }
}

async function heroAttack(target) {
  const unit = state.selected;
  clearSelection();
  state.animating = true;
  showEvents(attack(state.battle, unit, target));
  await sleep(620);
  state.animating = false;
  afterAction();
}

async function heroHeal(target) {
  const unit = state.selected;
  clearSelection();
  showEvents(heal(state.battle, unit, target));
  await sleep(420);
  afterAction();
}

async function onTile(x, y) {
  if (state.screen !== 'battle' || state.animating || state.battle.phase !== 'hero' || state.battle.over) return;
  state.cursor = { x, y };
  const clicked = unitAt(state.battle, x, y);
  const sel = state.selected;
  if (sel && !sel.acted) {
    if (clicked && clicked.side === 'foe' && targetsFrom(state.battle, sel, sel.x, sel.y).includes(clicked)) return heroAttack(clicked);
    if (clicked && clicked.side === 'hero' && healTargetsFrom(state.battle, sel, sel.x, sel.y).includes(clicked)) return heroHeal(clicked);
    if (!state.moved && state.moveTiles && state.moveTiles.has(key(x, y)) && !(x === sel.x && y === sel.y)) {
      const node = state.moveTiles.get(key(x, y));
      state.preMove = { x: sel.x, y: sel.y };
      sel.movedTiles = node.cost;
      state.moveTiles = null; state.pathPreview = null;
      await animateMove(sel, pathTo(node));
      state.moved = true;
      showTargets(sel, sel.x, sel.y);
      state.battle.log.push(`${sel.name} advances. Attack, heal, Wait [W], or Undo [U].`);
      return;
    }
  }
  if (clicked && clicked.side === 'hero' && !clicked.acted) select(clicked);
  else if (clicked) { state.hoverUnit = clicked; }
  else if (!state.moved) clearSelection();
}

function onHover(tile) {
  if (state.screen !== 'battle') return;
  if (!tile) { state.hoverUnit = null; state.forecast = null; state.pathPreview = null; return; }
  state.cursor = tile;
  const u = unitAt(state.battle, tile.x, tile.y);
  state.hoverUnit = u;
  const sel = state.selected;
  state.forecast = (sel && u && u.side === 'foe' && targetsFrom(state.battle, sel, sel.x, sel.y).includes(u))
    ? forecast(state.battle, sel, u) : null;
  state.pathPreview = (sel && !state.moved && state.moveTiles && state.moveTiles.has(key(tile.x, tile.y)))
    ? pathTo(state.moveTiles.get(key(tile.x, tile.y))) : null;
}

async function endTurn() {
  if (state.battle.phase !== 'hero' || state.animating || state.battle.over) return;
  clearSelection();
  state.animating = true;
  beginPhase(state.battle, 'foe');
  state.battle.log.push('— Enemy phase —');
  say('Enemy phase.');
  await sleep(480);
  // Re-plan each foe as its turn comes, so earlier kills change later decisions.
  const order = alive(state.battle, 'foe').sort((a, b) => (planFoe(state.battle, b).score || 0) - (planFoe(state.battle, a).score || 0));
  for (const foe of order) {
    if (foe.hp <= 0 || state.battle.over) continue;
    const plan = planFoe(state.battle, foe);
    if (plan.path && plan.path.length > 1) {
      foe.movedTiles = plan.node.cost;
      state.animating = false;
      await animateMove(foe, plan.path);
      state.animating = true;
    }
    if (plan.type === 'attack' && plan.target.hp > 0) {
      showEvents(attack(state.battle, foe, plan.target));
      await sleep(640);
    } else {
      foe.acted = true;
      await sleep(180);
    }
    refreshThreat();
    if (state.battle.over) break;
  }
  state.animating = false;
  if (!state.battle.over) {
    beginPhase(state.battle, 'hero');
    state.battle.log.push(`— Turn ${state.battle.turn}: your phase —`);
    say(`Turn ${state.battle.turn}. Your phase.`);
  }
  afterAction();
}

function startChapter(index, carryHp) {
  state.chapter = index;
  state.battle = createBattle(index, seed, carryHp);
  state.screen = 'battle';
  clearSelection();
  refreshThreat();
  say(state.battle.map.name + '. ' + state.battle.map.intro);
}

function overlayAction() {
  if (state.screen === 'title') startChapter(0, null);
  else if (state.screen === 'help') state.screen = 'battle';
  else if (state.screen === 'chapterWin') {
    if (state.chapter < 2) {
      const carry = {};
      for (const u of state.battle.units.filter(u => u.side === 'hero')) carry[u.cls] = u.hp;
      startChapter(state.chapter + 1, carry);
    } else startChapter(0, null);
  } else if (state.screen === 'lose') startChapter(state.chapter, state.carryHp);
}

function button(id) {
  if (id === 'end') endTurn();
  else if (id === 'wait' && state.selected) {
    state.selected.acted = true;
    state.battle.log.push(`${state.selected.name} waits.`);
    clearSelection();
    afterAction();
  } else if (id === 'threat') { state.showThreat = !state.showThreat; refreshThreat(); }
  else if (id === 'restart') startChapter(state.chapter, state.carryHp);
  else if (id === 'help') state.screen = state.screen === 'help' ? 'battle' : 'help';
}

function command(cmd) {
  if (state.screen !== 'battle') {
    if (cmd === 'confirm' || cmd === 'e') overlayAction();
    return;
  }
  const c = state.cursor || { x: 0, y: 0 };
  if (cmd === 'left') state.cursor = { x: Math.max(0, c.x - 1), y: c.y };
  else if (cmd === 'right') state.cursor = { x: Math.min(10, c.x + 1), y: c.y };
  else if (cmd === 'up') state.cursor = { x: c.x, y: Math.max(0, c.y - 1) };
  else if (cmd === 'down') state.cursor = { x: c.x, y: Math.min(7, c.y + 1) };
  else if (cmd === 'confirm') { if (state.cursor) onTile(state.cursor.x, state.cursor.y); }
  else if (cmd === 'cancel') { if (!state.moved) clearSelection(); }
  else if (cmd === 'tab') {
    const ready = alive(state.battle, 'hero').filter(u => !u.acted);
    if (ready.length) {
      const i = ready.indexOf(state.selected);
      select(ready[(i + 1) % ready.length]);
    }
  }
  else if (cmd === 'e') endTurn();
  else if (cmd === 'w') button('wait');
  else if (cmd === 't') button('threat');
  else if (cmd === 'r') button('restart');
  else if (cmd === '?' || cmd === 'h') button('help');
  else if (cmd === 'u' && state.selected && state.moved && state.preMove && !state.animating) {
    const unit = state.selected;
    unit.x = state.preMove.x; unit.y = state.preMove.y; unit.movedTiles = 0;
    select(unit);
    state.battle.log.push(`${unit.name} steps back.`);
  }
  if (state.cursor) onHover(state.cursor);
}

attachInput(canvas, state, { tile: onTile, hover: onHover, button, overlay: overlayAction, command });

// Deterministic screenshot states: ?shot=title|battle|forecast|win
function setupShot(name) {
  if (name === 'title') { state.screen = 'title'; return; }
  startChapter(name === 'win' ? 2 : 0, null);
  const b = state.battle;
  if (name === 'battle') {
    // Mid-battle: heroes advanced to the ford, knight selected with move range showing.
    const pos = { knight: [4, 3], cavalry: [4, 4], archer: [3, 2], mage: [3, 5], cleric: [2, 4] };
    for (const u of b.units) if (pos[u.cls] && u.side === 'hero') { u.x = pos[u.cls][0]; u.y = pos[u.cls][1]; }
    b.turn = 3; b.kills = 1;
    b.units.find(u => u.cls === 'raider').hp = 0;
    b.units.find(u => u.cls === 'brute').hp = 19;
    b.log = ['Wren hits Brute for 6.', 'Bram advances to the ford.', '— Turn 3: your phase —'];
    state.showThreat = true; refreshThreat();
    select(b.units.find(u => u.cls === 'knight'));
  } else if (name === 'forecast') {
    const pos = { knight: [7, 3], cavalry: [7, 5], archer: [6, 2], mage: [6, 5], cleric: [5, 4] };
    for (const u of b.units) if (pos[u.cls] && u.side === 'hero') { u.x = pos[u.cls][0]; u.y = pos[u.cls][1]; }
    b.turn = 4; b.kills = 2;
    const brute = b.units.find(u => u.cls === 'brute'); brute.hp = 12;
    b.units.find(u => u.cls === 'mage').hp = 11;
    b.log = ['Odo\'s fireball splashes Raider for 3.', 'Shaman hits Odo for 6.', '— Turn 4: your phase —'];
    select(b.units.find(u => u.cls === 'knight'));
    state.moved = true; state.moveTiles = null;
    showTargets(state.selected, state.selected.x, state.selected.y);
    state.hoverUnit = brute;
    state.forecast = forecast(b, state.selected, brute);
    state.floaters.push({ unit: brute, label: '-7', kind: 'damage', age: 120 });
  } else if (name === 'win') {
    b.turn = 7; b.kills = 7; b.losses = 0; b.over = 'win';
    for (const u of b.units) if (u.side === 'foe') u.hp = 0;
    b.log = ['Bram hits Warlord for 8 — CRITICAL!', 'Warlord falls!'];
    state.screen = 'chapterWin';
  }
}
if (params.get('shot')) setupShot(params.get('shot'));
window.__ashen = { state, startChapter, select, endTurn };

let last = performance.now();
function frame(now) {
  const dt = now - last; last = now;
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter(f => f.age < 1150);
  draw(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
