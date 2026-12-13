// Input translation: pointer position -> board tile or button, keys -> named commands.
// main.js supplies the handlers; this file knows geometry, not rules.

import { VIEW, buttons } from './render.js';
import { COLS, ROWS } from './config.js';

export function tileAt(clientX, clientY, rect) {
  const x = (clientX - rect.left) * (VIEW.w / rect.width);
  const y = (clientY - rect.top) * (VIEW.h / rect.height);
  const tx = Math.floor((x - VIEW.ox) / VIEW.tile);
  const ty = Math.floor((y - VIEW.oy) / VIEW.tile);
  return { px: x, py: y, tile: tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS ? { x: tx, y: ty } : null };
}

export function attachInput(canvas, state, handlers) {
  canvas.addEventListener('pointermove', (e) => {
    const { px, py, tile } = tileAt(e.clientX, e.clientY, canvas.getBoundingClientRect());
    handlers.hover(tile, px, py);
  });
  canvas.addEventListener('pointerdown', (e) => {
    const { px, py, tile } = tileAt(e.clientX, e.clientY, canvas.getBoundingClientRect());
    if (state.overlayButton) {
      const b = state.overlayButton;
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { handlers.overlay(); return; }
      if (state.screen !== 'battle') return;
    }
    for (const b of buttons(state)) {
      if (b.enabled && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { handlers.button(b.id); return; }
    }
    if (tile) handlers.tile(tile.x, tile.y);
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'Tab') { e.preventDefault(); handlers.command('tab'); }
    else if (k.startsWith('Arrow')) { e.preventDefault(); handlers.command(k.slice(5).toLowerCase()); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); handlers.command('confirm'); }
    else if (k === 'Escape') handlers.command('cancel');
    else if (k.length === 1) handlers.command(k.toLowerCase());
  });
}
