// Emberreach entry program: hand the game in.
//
// The game is the static site under game/ (index.html plus its ES modules,
// no build step, no network). This program copies game/ and screenshots/
// into the output directory and writes dossier.json there with the vendored
// make.fun library, which is the summary the judge reads.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally: node serve.ts, then http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty. text_max_bytes shapes the dossier text;
// the rest refuse an entry the gate would refuse anyway, so a local run
// surfaces the problem before submission instead of after.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

copyTree(join(repoDir, 'game'), join(outDir, 'game'));
if (existsSync(join(repoDir, 'screenshots'))) {
  copyTree(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
} else {
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  for (const line of explainRefusals(outDir)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// buildDossier stops at its first refusal. This walk names every cap the
// entry is over, so one local run shows the whole list. It only reads
// directory listings and file sizes.
function explainRefusals(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  let fileCount = 0;
  let totalBytes = 0;
  const walk = (at: string, rel: string): void => {
    let entries;
    try {
      entries = readdirSync(at, { withFileTypes: true });
    } catch {
      problems.push(`game/${rel} cannot be read`);
      return;
    }
    for (const entry of entries) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (Buffer.byteLength(`game/${childRel}`, 'utf8') > caps.game_path_max_bytes) {
        problems.push(`path too long: game/${childRel}`);
      }
      if (entry.isDirectory()) {
        fileCount += 1;
        walk(join(at, entry.name), childRel);
      } else if (entry.isFile()) {
        fileCount += 1;
        totalBytes += statSync(join(at, entry.name)).size;
      } else {
        problems.push(`not a plain file: game/${childRel}`);
      }
    }
  };
  walk(gameDir, '');
  if (fileCount > caps.game_max_files) {
    problems.push(`game/ holds ${fileCount} entries, cap is ${caps.game_max_files}`);
  }
  if (totalBytes > caps.game_max_bytes) {
    problems.push(`game/ is ${totalBytes} bytes, cap is ${caps.game_max_bytes}`);
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    problems.push('game/index.html is missing');
  } else if (statSync(indexPath).size > 1024 * 1024) {
    problems.push('game/index.html is over 1 MiB');
  }
  const shotsDir = join(dir, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => !name.startsWith('.'))
    : [];
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    problems.push(`screenshots/ holds ${shots.length} images, need 3 to ${caps.screenshots.max}`);
  }
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${name} is ${size} bytes, cap is ${caps.screenshots.max_bytes}`);
    }
  }
  if (problems.length === 0) problems.push('no cap breach found; see the refusal above');
  return problems;
}
