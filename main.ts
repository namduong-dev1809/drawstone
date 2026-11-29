// DRAWSTONE — the entry point that hands this game to make.fun.
//
// The game is the static bundle in game/: index.html plus its ES modules, loaded by a desktop
// browser with nothing from the network. This program does three things, in order:
//   1. confirms the bundle's entry page and its 3 or 4 screenshots are present,
//   2. copies game/ and screenshots/ into the output directory (MAKEFUN_OUTPUT_DIR, or /output
//      inside the grader's container),
//   3. writes output/dossier.json, the summary a judge reads, using the vendored make.fun
//      library in vendor/makefun-game.ts.
//
// Try it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// or play the game itself with `node serve.ts` and http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const MIN_SCREENSHOTS = 3;
const MAX_SCREENSHOTS = 4;
const IMAGE_NAME = /\.(?:jpe?g|png)$/i;

const projectDir = fileURLToPath(new URL('.', import.meta.url));
const gameDir = join(projectDir, 'game');
const screenshotsDir = join(projectDir, 'screenshots');
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function stop(message: string): never {
  console.error(`DRAWSTONE: ${message}`);
  process.exit(1);
}

// The dossier builder refuses an entry without these, so fail here with a readable message
// instead of part-way through writing the output.
if (!existsSync(join(gameDir, 'index.html'))) {
  stop('game/index.html is missing — there is no game to hand in.');
}
if (!existsSync(screenshotsDir)) {
  stop('screenshots/ is missing — the judge needs 3 or 4 pictures of the game.');
}
const screenshots = readdirSync(screenshotsDir).filter((name) => IMAGE_NAME.test(name));
if (screenshots.length < MIN_SCREENSHOTS || screenshots.length > MAX_SCREENSHOTS) {
  stop(`expected ${MIN_SCREENSHOTS} or ${MAX_SCREENSHOTS} screenshots, found ${screenshots.length}.`);
}

mkdirSync(outputDir, { recursive: true });
cpSync(gameDir, join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
cpSync(screenshotsDir, join(outputDir, 'screenshots'), { recursive: true });

// These caps mirror the scorer's gate: the dossier text stays under 160 KiB, up to four
// screenshots of at most 256 KiB each, and the game itself under 993 files, 48 MiB and a
// 1000-byte path limit. Anything larger is refused here rather than by the judge.
writeFileSync(
  join(outputDir, 'dossier.json'),
  buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log(`DRAWSTONE handed in: game/ copied, ${screenshots.length} screenshots, dossier.json written.`);
