# ashen-banner

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ashen Banner** — a turn-based tactics campaign in three chapters, played in the browser with keyboard and mouse. No dependencies, no network requests.

Command five heroes — Knight, Cavalry, Archer, Mage, Cleric — on an 11×8 terrain grid against raiders, crossbowmen, shamans and the Warlord who burned the keep.

## How it plays

- Click a hero (or press **Tab**): blue tiles are its movement range over terrain costs (forests and hills cost 2, rivers block), red brackets mark foes inside its attack range.
- Hover a foe for a **combat forecast**: damage dealt, splash, and the counterattack you would eat. Surviving defenders counter if you stand inside their range.
- **Skills:** Cavalry charges (+3 damage after moving 3+ tiles), Mage fireballs splash 3 damage to foes beside the target, the Cleric heals 12 HP at range 1–2. Archers strike at range 2–3 and cannot counter adjacent foes.
- **Terrain:** forests and ruins grant defence, hills grant +1 attack, forts grant +3 defence and mend their holder 4 HP each phase.
- **Enemy AI** searches every reachable tile × target, scoring damage, kills, cover and the hero threat on the landing tile — and shoots the medic first. Press **T** to see the enemy threat overlay before you commit.
- Win a chapter by defeating every foe; heroes carry their wounds (+8 HP mended) into the next. Rank S needs par turns with no fallen heroes. 10% of strikes crit for 1.5×.
- Keys: arrows + Enter, Tab next hero, **E** end turn, **W** wait, **U** undo move, **T** threat, **R** restart, **?** help.

## Run it

Serve `game/` with any static server (or open `game/index.html`):

```sh
python3 -m http.server --directory game
```

`node test.mjs` runs the logic tests (movement, forecasts, splash/heal, fort upkeep, AI legality, and full auto-played battles on all three maps).

`main.ts` is the make.fun entry program: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored library in `vendor/`.

## Layout

- `game/src/config.js` — terrain, unit classes, the three chapter maps
- `game/src/state.js` — battle rules: movement, forecasts, combat, healing, ranking
- `game/src/ai.js` — enemy planning over reachable tiles and targets
- `game/src/render.js` — canvas board, turn-order panel, forecast card, overlays
- `game/src/input.js` — pointer/keyboard translation
- `game/src/main.js` — game flow, animation, enemy phase, screenshot states

MIT licensed.
