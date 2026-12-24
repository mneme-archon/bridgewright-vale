import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// No timestamps, absolute build paths, or random metadata enter the output.
// Only the playable static tree, the four real renders, and the kit dossier
// are shipped. The kit itself stays byte-for-byte unchanged.
const root = dirname(fileURLToPath(import.meta.url));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
if (output === root || root.startsWith(output + '/')) {
  throw new Error('Refusing to overwrite the source repository. Choose a separate output directory.');
}
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  mkdirSync(output, { recursive: true });
  for (const name of ['game', 'screenshots']) {
    rmSync(join(output, name), { recursive: true, force: true });
    cpSync(join(root, name), join(output, name), { recursive: true });
  }
  const dossier = buildDossier(output, caps);
  writeFileSync(join(output, 'dossier.json'), dossier);
  console.log(`Bridgewright Vale packaged: ${output}`);
  console.log(`Dossier: ${dossier.length} bytes. Static files only; no submission performed.`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`Dossier refused${error.limit ? ` [${error.limit}]` : ''}: ${error.message}`);
  } else {
    console.error(`Packaging failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exitCode = 1;
}
