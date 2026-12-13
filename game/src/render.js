// Canvas renderer: the board with terrain and range overlays, unit tokens with HP bars,
// the right-hand panel (turn order, unit card, combat forecast, buttons), and the
// title / chapter / victory overlays. Pure drawing — input.js owns every decision.

import { COLS, ROWS, CLASSES, TERRAIN } from './config.js';
import { key, terrainAt, alive, rankFor } from './state.js';

export const VIEW = { w: 1280, h: 720, tile: 62, ox: 28, oy: 96, panelX: 736, panelW: 516 };
export const tileCenter = (x, y) => ({ px: VIEW.ox + x * VIEW.tile + VIEW.tile / 2, py: VIEW.oy + y * VIEW.tile + VIEW.tile / 2 });

export function buttons(state) {
  const x = VIEW.panelX + 18, y = 548, w = 152, h = 44, gap = 12;
  return [
    { id: 'end', label: 'End Turn  [E]', x, y, w, h, enabled: state.screen === 'battle' && state.battle.phase === 'hero' && !state.animating },
    { id: 'wait', label: 'Wait  [W]', x: x + w + gap, y, w, h, enabled: !!state.selected && !state.selected.acted && state.battle.phase === 'hero' },
    { id: 'threat', label: state.showThreat ? 'Threat: ON [T]' : 'Threat  [T]', x: x + 2 * (w + gap), y, w, h, enabled: state.screen === 'battle' },
    { id: 'restart', label: 'Restart  [R]', x, y: y + h + 10, w, h, enabled: state.screen === 'battle' },
    { id: 'help', label: 'How to Play  [?]', x: x + w + gap, y: y + h + 10, w: w * 2 + gap, h, enabled: true },
  ];
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawTerrain(ctx, battle) {
  const { tile, ox, oy } = VIEW;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = battle.map.rows[y][x];
    const t = TERRAIN[ch];
    const px = ox + x * tile, py = oy + y * tile;
    ctx.fillStyle = (x + y) % 2 ? t.color : t.dark;
    ctx.fillRect(px, py, tile, tile);
    ctx.save();
    ctx.translate(px, py);
    if (ch === 'F') {
      ctx.fillStyle = '#2f5a2c';
      for (const [tx, ty, s] of [[16, 34, 15], [38, 28, 18], [27, 44, 13]]) {
        ctx.beginPath(); ctx.moveTo(tx, ty - s); ctx.lineTo(tx - s * 0.62, ty + s * 0.7); ctx.lineTo(tx + s * 0.62, ty + s * 0.7); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#5a4028'; ctx.fillRect(36, 42, 4, 9);
    } else if (ch === 'H') {
      ctx.fillStyle = '#8a7444';
      ctx.beginPath(); ctx.moveTo(8, 48); ctx.lineTo(30, 16); ctx.lineTo(54, 48); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e0cc';
      ctx.beginPath(); ctx.moveTo(24, 25); ctx.lineTo(30, 16); ctx.lineTo(36, 25); ctx.lineTo(30, 21); ctx.closePath(); ctx.fill();
    } else if (ch === '~') {
      ctx.strokeStyle = 'rgba(220,240,255,0.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (const wy of [18, 34, 50]) {
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) ctx.lineTo(8 + i * 12, wy + (i % 2 ? -3.4 : 3.4));
        ctx.stroke();
      }
    } else if (ch === '+') {
      ctx.fillStyle = '#6f6455'; ctx.fillRect(10, 18, 42, 34);
      ctx.fillStyle = '#857a68';
      for (let i = 0; i < 4; i++) ctx.fillRect(10 + i * 12, 10, 8, 10);
      ctx.fillStyle = '#3d362c'; ctx.fillRect(26, 34, 10, 18);
      ctx.fillStyle = '#c9a13b'; ctx.fillRect(29, 2, 2.4, 10);
      ctx.beginPath(); ctx.moveTo(31.4, 2); ctx.lineTo(42, 5); ctx.lineTo(31.4, 8.4); ctx.closePath(); ctx.fill();
    } else if (ch === '#') {
      ctx.fillStyle = '#5d554b';
      ctx.fillRect(10, 30, 9, 22); ctx.fillRect(27, 20, 9, 32); ctx.fillRect(44, 36, 9, 16);
      ctx.fillStyle = '#8b8174'; ctx.fillRect(8, 26, 13, 5); ctx.fillRect(25, 16, 13, 5);
    } else if (ch === '=') {
      ctx.fillStyle = 'rgba(120,96,58,0.55)';
      ctx.fillRect(6, 14, 7, 4); ctx.fillRect(30, 40, 8, 4); ctx.fillRect(46, 22, 6, 4);
    } else {
      ctx.fillStyle = 'rgba(255,255,240,0.16)';
      ctx.fillRect(12, 16, 3, 7); ctx.fillRect(42, 38, 3, 7); ctx.fillRect(28, 50, 3, 6);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(30,36,24,0.28)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  }
  ctx.strokeStyle = '#2c2418'; ctx.lineWidth = 3;
  ctx.strokeRect(ox - 1.5, oy - 1.5, COLS * tile + 3, ROWS * tile + 3);
}

function overlayTile(ctx, x, y, fill, stroke) {
  const { tile, ox, oy } = VIEW;
  ctx.fillStyle = fill;
  ctx.fillRect(ox + x * tile + 2, oy + y * tile + 2, tile - 4, tile - 4);
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.strokeRect(ox + x * tile + 2.5, oy + y * tile + 2.5, tile - 5, tile - 5); }
}

function drawUnit(ctx, unit, state, t) {
  const { px, py } = tileCenter(unit.x, unit.y);
  const cls = CLASSES[unit.cls];
  const bob = state.selected === unit && !unit.acted ? Math.sin(t / 220) * 2.2 : 0;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 22 - bob, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  // banner token: a shield for heroes, a jagged pennant for foes
  ctx.beginPath();
  if (unit.side === 'hero') {
    ctx.moveTo(-17, -20); ctx.lineTo(17, -20); ctx.lineTo(17, 4); ctx.quadraticCurveTo(17, 18, 0, 24); ctx.quadraticCurveTo(-17, 18, -17, 4);
  } else {
    ctx.moveTo(-17, -20); ctx.lineTo(17, -20); ctx.lineTo(11, -4); ctx.lineTo(17, 8); ctx.lineTo(0, 24); ctx.lineTo(-17, 8); ctx.lineTo(-11, -4);
  }
  ctx.closePath();
  ctx.fillStyle = unit.acted && unit.side === 'hero' ? '#6b7280' : cls.color;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = unit.side === 'hero' ? '#f3d98b' : '#2b1618';
  ctx.stroke();
  ctx.fillStyle = '#fff8e7';
  ctx.font = '800 21px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(cls.glyph, 0, -3);
  if (unit.cls === 'warlord') {
    ctx.fillStyle = '#f3d98b';
    ctx.beginPath();
    ctx.moveTo(-12, -24); ctx.lineTo(-12, -33); ctx.lineTo(-5, -27); ctx.lineTo(0, -35); ctx.lineTo(5, -27); ctx.lineTo(12, -33); ctx.lineTo(12, -24);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // HP bar + number
  const bw = 46, bx = px - bw / 2, by = py + 25;
  ctx.fillStyle = 'rgba(12,12,12,0.72)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 9);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c84c' : frac > 0.25 ? '#e0a83c' : '#d84a3a';
  ctx.fillRect(bx, by, bw * frac, 7);
  ctx.fillStyle = '#fff'; ctx.font = '700 10.5px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(String(unit.hp), px, by + 6.4);
}

function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(24,20,16,0.92)'; rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = '#8a7444'; ctx.lineWidth = 1.6; rr(ctx, x, y, w, h, 10); ctx.stroke();
  if (title) {
    ctx.fillStyle = '#f3d98b'; ctx.font = '800 15px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(title, x + 14, y + 24);
  }
}

function drawPanel(ctx, state) {
  const { panelX, panelW } = VIEW;
  const battle = state.battle;
  // Turn order
  panelBox(ctx, panelX, 96, panelW, 212, 'TURN ORDER');
  ctx.font = '600 13.5px system-ui, sans-serif';
  let y = 140;
  const row = (u, tag) => {
    const cls = CLASSES[u.cls];
    ctx.fillStyle = u.hp <= 0 ? '#5a5348' : cls.color;
    rr(ctx, panelX + 14, y - 13, 20, 18, 4); ctx.fill();
    ctx.fillStyle = '#fff8e7'; ctx.font = '800 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(cls.glyph, panelX + 24, y + 1);
    ctx.textAlign = 'left'; ctx.font = '600 13.5px system-ui, sans-serif';
    ctx.fillStyle = u.hp <= 0 ? '#6b6257' : u.acted ? '#9a9184' : '#f0e9da';
    const label = `${u.name} · ${cls.label}${u.hp <= 0 ? '  ✝' : u.acted ? '  ✓ done' : ''}`;
    ctx.fillText(label, panelX + 42, y + 1);
    ctx.fillStyle = '#cbbd9d'; ctx.textAlign = 'right';
    ctx.fillText(u.hp > 0 ? `HP ${u.hp}/${u.maxHp}` : tag, panelX + panelW - 14, y + 1);
    ctx.textAlign = 'left';
    y += 19;
  };
  for (const u of battle.units.filter(u => u.side === 'hero')) row(u, 'fallen');
  y += 4;
  ctx.strokeStyle = 'rgba(201,161,59,0.4)'; ctx.beginPath(); ctx.moveTo(panelX + 14, y - 12); ctx.lineTo(panelX + panelW - 14, y - 12); ctx.stroke();
  // Foes in two columns to fit the panel
  const foes = battle.units.filter(u => u.side === 'foe');
  const savedY = y;
  foes.forEach((u, i) => {
    if (i === 4) y = savedY;
    const colX = i < 4 ? 0 : panelW / 2;
    const cls = CLASSES[u.cls];
    ctx.fillStyle = u.hp <= 0 ? '#5a5348' : cls.color;
    rr(ctx, panelX + 14 + colX, y - 13, 20, 18, 4); ctx.fill();
    ctx.fillStyle = '#fff8e7'; ctx.font = '800 12px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(cls.glyph, panelX + 24 + colX, y + 1);
    ctx.textAlign = 'left'; ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = u.hp <= 0 ? '#6b6257' : '#f0e9da';
    ctx.fillText(`${cls.label}${u.hp <= 0 ? ' ✝' : ''}  ${Math.max(0, u.hp)}/${u.maxHp}`, panelX + 42 + colX, y + 1);
    y += 19;
  });

  // Selected / hovered unit card
  const focus = state.hoverUnit || state.selected;
  panelBox(ctx, panelX, 316, panelW, 120, focus ? `${focus.name.toUpperCase()} — ${CLASSES[focus.cls].label.toUpperCase()}${focus.side === 'foe' ? '  (ENEMY)' : ''}` : 'SELECT A UNIT');
  ctx.font = '600 14.5px system-ui, sans-serif'; ctx.fillStyle = '#f0e9da';
  if (focus) {
    const cls = CLASSES[focus.cls];
    const terr = terrainAt(battle, focus.x, focus.y);
    ctx.fillText(`HP ${focus.hp}/${focus.maxHp}    ATK ${focus.atk}    DEF ${focus.def}    MOVE ${focus.move}    RANGE ${focus.range[0]}–${focus.range[1]}`, panelX + 14, 366);
    ctx.fillStyle = '#cbbd9d'; ctx.font = '500 13.5px system-ui, sans-serif';
    ctx.fillText(cls.desc, panelX + 14, 388);
    ctx.fillText(`Standing on ${terr.name}${terr.def ? ` (+${terr.def} DEF)` : ''}${terr.atk ? ` (+${terr.atk} ATK)` : ''}${terr.heal ? ` (heals ${terr.heal}/turn)` : ''}.`, panelX + 14, 408);
    if (state.forecast) {
      const f = state.forecast;
      ctx.fillStyle = '#ffb59d'; ctx.font = '800 15px system-ui, sans-serif';
      ctx.fillText(`⚔ Forecast: deal ${f.dmg}${f.lethal ? ' — LETHAL' : ''}${f.splash ? ` + splash ×${f.splash}` : ''}   ·   counter ${f.counter || 'none'}`, panelX + 14, 428);
    } else if (focus.side === 'hero' && !focus.acted && battle.phase === 'hero') {
      ctx.fillStyle = '#a8d8ff'; ctx.font = '700 13.5px system-ui, sans-serif';
      ctx.fillText(state.moved ? 'Now click a red foe to attack, an ally to heal, or Wait.' : 'Blue tiles: move. Then attack a foe in red range.', panelX + 14, 428);
    }
  } else {
    ctx.fillStyle = '#cbbd9d'; ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillText('Click a blue-banner hero (or press Tab). Blue = move range,', panelX + 14, 366);
    ctx.fillText('red = attack range. Forests and forts grant defence;', panelX + 14, 386);
    ctx.fillText('hills grant +1 attack. Defeat every foe to win the chapter.', panelX + 14, 406);
  }

  // Objective strip
  panelBox(ctx, panelX, 444, panelW, 92, 'OBJECTIVE');
  ctx.fillStyle = '#f0e9da'; ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText(`Defeat all foes — ${alive(battle, 'foe').length} remain · heroes standing ${alive(battle, 'hero').length}/5`, panelX + 14, 486);
  ctx.fillStyle = '#cbbd9d'; ctx.font = '500 13.5px system-ui, sans-serif';
  ctx.fillText(`Turn ${battle.turn} · par ${battle.map.par} · foes felled ${battle.kills} · heroes fallen ${battle.losses}`, panelX + 14, 508);
  ctx.fillText(battle.phase === 'hero' ? 'Your phase — every hero acts once, then End Turn.' : 'Enemy phase — hold the line…', panelX + 14, 528);

  for (const b of buttons(state)) {
    ctx.fillStyle = b.enabled ? (b.id === 'end' ? '#7a4a1e' : '#3a332a') : '#26221d';
    rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.strokeStyle = b.enabled ? '#c9a13b' : '#4a4338'; ctx.lineWidth = 1.6; rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.stroke();
    ctx.fillStyle = b.enabled ? '#fff3d6' : '#7d7668';
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 28);
    ctx.textAlign = 'left';
  }
}

function drawHeader(ctx, state) {
  const battle = state.battle;
  ctx.fillStyle = '#171310'; ctx.fillRect(0, 0, VIEW.w, 84);
  ctx.fillStyle = '#c9a13b'; ctx.fillRect(0, 84, VIEW.w, 3);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3d98b'; ctx.font = '900 34px Georgia, serif';
  ctx.fillText('⚑ ASHEN BANNER', 28, 46);
  ctx.fillStyle = '#cbbd9d'; ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(battle.map.name + ' — ' + battle.map.intro, 28, 72);
  ctx.textAlign = 'right';
  ctx.fillStyle = battle.phase === 'hero' ? '#a8d8ff' : '#ffb59d';
  ctx.font = '900 26px Georgia, serif';
  ctx.fillText(battle.phase === 'hero' ? `TURN ${battle.turn} · YOUR PHASE` : `TURN ${battle.turn} · ENEMY PHASE`, VIEW.w - 28, 46);
  ctx.fillStyle = '#cbbd9d'; ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(`Foes left ${alive(battle, 'foe').length} · Heroes ${alive(battle, 'hero').length}/5 · Par ${battle.map.par} turns`, VIEW.w - 28, 72);
  ctx.textAlign = 'left';
}

function drawLog(ctx, state) {
  ctx.fillStyle = 'rgba(20,17,13,0.94)';
  rr(ctx, 28, 604, VIEW.panelX - 44, 100, 10); ctx.fill();
  ctx.strokeStyle = '#8a7444'; rr(ctx, 28, 604, VIEW.panelX - 44, 100, 10); ctx.stroke();
  ctx.fillStyle = '#f3d98b'; ctx.font = '800 13px Georgia, serif';
  ctx.fillText('BATTLE LOG', 44, 626);
  ctx.font = '500 14px system-ui, sans-serif'; ctx.fillStyle = '#e8dfca';
  state.battle.log.slice(-3).forEach((line, i) => ctx.fillText('• ' + line, 44, 650 + i * 20));
}

function overlay(ctx, title, lines, buttonLabel) {
  ctx.fillStyle = 'rgba(10,8,6,0.78)'; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 760, h = 120 + lines.length * 30 + 84, x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2;
  ctx.fillStyle = '#211b14'; rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = '#c9a13b'; ctx.lineWidth = 2.4; rr(ctx, x, y, w, h, 16); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3d98b'; ctx.font = '900 44px Georgia, serif';
  ctx.fillText(title, VIEW.w / 2, y + 66);
  ctx.fillStyle = '#f0e9da'; ctx.font = '500 17.5px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, y + 112 + i * 30));
  const bw = 340, bh = 54, bx = VIEW.w / 2 - bw / 2, by = y + h - bh - 26;
  ctx.fillStyle = '#7a4a1e'; rr(ctx, bx, by, bw, bh, 10); ctx.fill();
  ctx.strokeStyle = '#f3d98b'; ctx.lineWidth = 2; rr(ctx, bx, by, bw, bh, 10); ctx.stroke();
  ctx.fillStyle = '#fff3d6'; ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText(buttonLabel, VIEW.w / 2, by + 35);
  ctx.textAlign = 'left';
  return { x: bx, y: by, w: bw, h: bh };
}

export function draw(ctx, state, t) {
  const battle = state.battle;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#241d15'); grad.addColorStop(1, '#14100c');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawHeader(ctx, state);
  drawTerrain(ctx, battle);

  if (state.showThreat) {
    for (const k of state.threat) { const [x, y] = k.split(',').map(Number); overlayTile(ctx, x, y, 'rgba(216,60,40,0.20)'); }
  }
  if (state.moveTiles) {
    for (const node of state.moveTiles.values()) overlayTile(ctx, node.x, node.y, 'rgba(70,150,255,0.38)', 'rgba(170,215,255,0.8)');
  }
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,243,180,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.setLineDash([2, 9]);
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => { const { px, py } = tileCenter(p.x, p.y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke(); ctx.setLineDash([]);
  }
  if (state.cursor) {
    const { tile, ox, oy } = VIEW;
    ctx.strokeStyle = '#fff3b4'; ctx.lineWidth = 3;
    ctx.strokeRect(ox + state.cursor.x * tile + 3, oy + state.cursor.y * tile + 3, tile - 6, tile - 6);
  }
  for (const u of battle.units) if (u.hp > 0) drawUnit(ctx, u, state, t);
  if (state.attackTiles) {
    // Red corner brackets + diamond, drawn over tokens so targets stay readable.
    for (const k of state.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      const px = VIEW.ox + x * VIEW.tile, py = VIEW.oy + y * VIEW.tile, t2 = VIEW.tile, L = 15;
      ctx.strokeStyle = '#ff4632'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (const [cx, cy, dx, dy] of [[px + 3, py + 3, 1, 1], [px + t2 - 3, py + 3, -1, 1], [px + 3, py + t2 - 3, 1, -1], [px + t2 - 3, py + t2 - 3, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
      }
      const { px: cx2, py: cy2 } = tileCenter(x, y);
      ctx.fillStyle = '#ff4632';
      ctx.beginPath(); ctx.moveTo(cx2, cy2 - 30); ctx.lineTo(cx2 + 7, cy2 - 21); ctx.lineTo(cx2, cy2 - 12); ctx.lineTo(cx2 - 7, cy2 - 21); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffe2d6'; ctx.lineWidth = 1.3; ctx.stroke();
    }
  }
  if (state.selected && state.selected.hp > 0) {
    const { px, py } = tileCenter(state.selected.x, state.selected.y);
    ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py - 2, 27 + Math.sin(t / 200) * 2, 0, Math.PI * 2); ctx.stroke();
  }
  for (const f of state.floaters) {
    const { px, py } = tileCenter(f.unit.x, f.unit.y);
    ctx.globalAlpha = Math.max(0, 1 - f.age / 1100);
    ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const label = f.label;
    ctx.strokeText(label, px, py - 34 - f.age / 28);
    ctx.fillStyle = f.kind === 'heal' ? '#8be26a' : '#ffd9c9';
    ctx.fillText(label, px, py - 34 - f.age / 28);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  drawPanel(ctx, state);
  drawLog(ctx, state);

  state.overlayButton = null;
  if (state.screen === 'title') {
    state.overlayButton = overlay(ctx, '⚑ ASHEN BANNER', [
      'A turn-based tactics campaign in three chapters.',
      'Command 5 heroes — Knight, Cavalry, Archer, Mage, Cleric —',
      'against raiders, shamans and the Warlord who burned the keep.',
      '',
      'Click a hero: blue tiles are its move, red diamonds its attack range.',
      'Forests and forts grant defence, hills grant attack. Watch the',
      'counterattack in the forecast before you strike. [T] shows enemy threat.',
      'Keyboard: arrows + Enter, Tab next hero, E end turn, W wait, R restart.',
    ], '▶  BEGIN CHAPTER I');
  } else if (state.screen === 'help') {
    state.overlayButton = overlay(ctx, 'HOW TO PLAY', [
      'Each hero acts once per turn: move, then attack, heal, or Wait.',
      'Cavalry charges (+3) after moving 3+ tiles. Mage fireballs splash',
      '3 damage to foes beside the target. The Cleric heals 12 at range 1–2.',
      'Archers strike at range 2–3 and cannot counter adjacent foes.',
      'Forts heal their holder 4 HP at the start of its side\'s phase.',
      '10% of strikes crit for 1.5×. Surviving defenders counterattack',
      'if the attacker stands inside their range — check the forecast!',
      'Win a chapter by defeating every foe; heroes carry wounds (+8 healed)',
      'into the next. Rank S needs par turns and no fallen heroes.',
    ], '←  BACK TO BATTLE');
  } else if (state.screen === 'chapterWin') {
    const { score, rank } = rankFor(battle);
    state.overlayButton = overlay(ctx, '🏆 CHAPTER WON!', [
      `${battle.map.name} is yours in ${battle.turn} turns (par ${battle.map.par}).`,
      `Foes felled ${battle.kills} · heroes fallen ${battle.losses} · score ${score} · rank ${rank}`,
      state.battle.mapIndex < 2 ? 'Your heroes march on, wounds partly mended (+8 HP).' : 'The Warlord is dead and the banner flies again.',
    ], state.battle.mapIndex < 2 ? '▶  NEXT CHAPTER' : '↻  PLAY AGAIN');
  } else if (state.screen === 'lose') {
    state.overlayButton = overlay(ctx, '☠ THE BANNER FALLS', [
      `Your company was wiped out on turn ${battle.turn} of ${battle.map.name}.`,
      'Use forests and forts, focus fire, keep the Cleric behind the line,',
      'and press [T] to see where the enemy can strike before you commit.',
    ], '↻  RETRY CHAPTER');
  }
}
