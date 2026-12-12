#!/usr/bin/env node
// Builds the self-hosted Capacitor OTA update bundle (bundle.zip + latest.json)
// into stamup/app-update/ so sync-stamup.py publishes it to https://stamup.sbmarketing.fr/app-update/.
import { execSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, '..');
const REPO_ROOT = resolve(APP_DIR, '..', '..');
const WWW = join(APP_DIR, 'www');
const OUT = join(REPO_ROOT, 'stamup', 'app-update');

// 1. Rebuild local www/ bundle first.
execSync('node scripts/build-web.mjs', { cwd: APP_DIR, stdio: 'inherit' });

// 2. Compute version tag (YYYY.MM.DD-<git-sha>).
let version = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
try {
  const sha = execSync('git rev-parse --short HEAD', { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  if (sha) version += '-' + sha;
} catch {}

// 3. Zip www/ contents into stamup/app-update/bundle.zip (using Python zipfile for cross-platform reliability).
mkdirSync(OUT, { recursive: true });
const zipPath = join(OUT, 'bundle.zip');
rmSync(zipPath, { force: true });
execSync(
  `python3 -c "import os, zipfile, sys; src, dst = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
  for root, _, files in os.walk(src):
    for f in sorted(files):
      p = os.path.join(root, f)
      z.write(p, os.path.relpath(p, src))" "${WWW}" "${zipPath}"`,
  { stdio: 'inherit' }
);

// 4. Write latest.json manifest consumed by installed Android & iOS apps.
const manifest = {
  version,
  url: 'https://stamup.sbmarketing.fr/app-update/bundle.zip',
  builtAt: new Date().toISOString(),
};
writeFileSync(join(OUT, 'latest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log('Published OTA bundle:', manifest);
