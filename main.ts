// Ashen Banner — entry program (Node 22, standard library only).
//
// The game is the static site in game/: a three-chapter turn-based tactics campaign.
// Five heroes (knight, cavalry, archer, mage, cleric) fight an AI enemy force on an
// 11x8 terrain grid — movement ranges over terrain costs, attack ranges, combat
// forecasts with counterattacks, charge/splash/heal skills, forts that mend, a
// threat overlay, and par-turn ranking. Keyboard and mouse, no network requests.
//
// This program hands the entry in: it copies game/ and screenshots/ into the output
// directory and writes dossier.json there with the vendored make.fun library.
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play by serving game/ with any static server, or open game/index.html.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function main(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`Ashen Banner: game, screenshots and dossier.json written to ${out}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Ashen Banner: dossier refused: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
