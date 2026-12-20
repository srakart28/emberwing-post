// Emberwing Post — make.fun entry packager (Node 22, standard library only).
//
// Validates the static game under game/ and the screenshots beside it,
// copies both into the output directory (MAKEFUN_OUTPUT_DIR, else /output),
// writes a manifest of what was shipped, and builds dossier.json with the
// vendored make.fun library so the judge can read the entry.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//   node serve.ts        # play locally at http://localhost:8080

import {
  cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync,
  statSync, writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

const problems: string[] = [];
const fail = (message: string) => problems.push(message);

/** Recursively list files under a directory, paths relative to it. */
function listFiles(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(relative(root, full).split(sep).join('/'));
    }
  };
  walk(root);
  return found.sort();
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// ---- validate the game tree -------------------------------------------------

if (!existsSync(join(gameDir, 'index.html'))) {
  fail('game/index.html is missing — the entry point must exist');
}
const gameFiles = existsSync(gameDir) ? listFiles(gameDir) : [];
if (gameFiles.length === 0) fail('game/ is empty');
if (gameFiles.length > 993) fail(`game/ has ${gameFiles.length} files (cap 993)`);

let gameBytes = 0;
for (const file of gameFiles) {
  const size = statSync(join(gameDir, file)).size;
  gameBytes += size;
  if (Buffer.byteLength(`game/${file}`) > 1000) {
    fail(`game/${file}: path over the 1000-byte cap`);
  }
}
if (gameBytes > 50331648) fail(`game/ is ${gameBytes} bytes (cap 48 MiB)`);

// The game must play offline: no external references in any text source.
const externalRef = /(?:src|href)\s*=\s*["']https?:\/\//i;
const networkCall = /\bfetch\s*\(|XMLHttpRequest|WebSocket\s*\(/;
for (const file of gameFiles) {
  if (!/\.(html|js|mjs|css|json)$/.test(file)) continue;
  const text = readFileSync(join(gameDir, file), 'utf8');
  if (externalRef.test(text)) fail(`game/${file}: loads an external resource (must be offline)`);
  if (networkCall.test(text)) fail(`game/${file}: makes a network call (must be offline)`);
}

// Every module the entry page reaches must actually be present.
const indexHtml = existsSync(join(gameDir, 'index.html'))
  ? readFileSync(join(gameDir, 'index.html'), 'utf8') : '';
for (const match of indexHtml.matchAll(/(?:src|href)\s*=\s*["']\.\/([^"']+)["']/g)) {
  if (!existsSync(join(gameDir, match[1]))) {
    fail(`game/index.html references missing file ${match[1]}`);
  }
}
for (const file of gameFiles.filter((f) => f.endsWith('.js'))) {
  const text = readFileSync(join(gameDir, file), 'utf8');
  for (const match of text.matchAll(/from\s+['"](\.\/[^'"]+)['"]/g)) {
    const target = join(gameDir, file, '..', match[1]);
    if (!existsSync(target)) fail(`game/${file}: imports missing module ${match[1]}`);
  }
}

// ---- validate the screenshots ----------------------------------------------

const shotFiles = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort()
  : [];
if (shotFiles.length < 3 || shotFiles.length > 4) {
  fail(`screenshots/: need 3-4 images, found ${shotFiles.length}`);
}
for (const shot of shotFiles) {
  const size = statSync(join(shotsDir, shot)).size;
  if (size > 262144) fail(`screenshots/${shot}: ${size} bytes (cap 256 KiB)`);
  const head = readFileSync(join(shotsDir, shot)).subarray(0, 3);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head[0] === 0x89 && head[1] === 0x50;
  if (!isJpeg && !isPng) fail(`screenshots/${shot}: not a JPEG or PNG image`);
}

if (problems.length > 0) {
  console.error('Emberwing Post entry is not shippable:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

// ---- copy into the output directory ----------------------------------------
// Empty the output directory's contents without removing the directory
// itself: the grader mounts /output, and deleting the mount point fails.

mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
for (const shot of shotFiles) {
  cpSync(join(shotsDir, shot), join(out, 'screenshots', shot));
}

// Manifest: a stable inventory of exactly what shipped (no timestamps,
// so two runs over the same tree produce byte-identical output).
const manifest = {
  entry: 'Emberwing Post',
  bounty: 'best-flight-game-20261219-1200',
  gameFiles: gameFiles.map((file) => ({
    path: `game/${file}`,
    bytes: statSync(join(gameDir, file)).size,
    sha256: sha256(join(gameDir, file)),
  })),
  screenshots: shotFiles.map((shot) => ({
    path: `screenshots/${shot}`,
    bytes: statSync(join(shotsDir, shot)).size,
    sha256: sha256(join(shotsDir, shot)),
  })),
};
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// ---- dossier -----------------------------------------------------------------

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

console.log(
  `Emberwing Post packaged: ${gameFiles.length} game files `
  + `(${gameBytes} bytes), ${shotFiles.length} screenshots -> ${out}`,
);
