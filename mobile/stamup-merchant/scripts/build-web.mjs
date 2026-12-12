#!/usr/bin/env node
// Bundles the static Stamup merchant web application (loyalty login + dashboard)
// directly into mobile/stamup-merchant/www/ for local Capacitor Android & iOS bundling.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, '..');
const REPO_ROOT = resolve(APP_DIR, '..', '..');
const WWW = join(APP_DIR, 'www');
const SRC = join(APP_DIR, 'src');

rmSync(WWW, { recursive: true, force: true });
mkdirSync(WWW, { recursive: true });

function copyFile(relSrc, relDest = relSrc) {
  const from = join(REPO_ROOT, relSrc);
  const to = join(WWW, relDest);
  if (!existsSync(from)) throw new Error(`Missing source file: ${relSrc}`);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
}

function copyDir(relSrc, relDest = relSrc) {
  const from = join(REPO_ROOT, relSrc);
  const to = join(WWW, relDest);
  if (!existsSync(from)) throw new Error(`Missing source directory: ${relSrc}`);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}

// 1. Copy merchant HTML, JS, CSS, Supabase config, and official Stamup brand assets.
copyFile('loyalty/index.html');
copyFile('loyalty/dashboard/index.html');
for (const asset of ['app.css', 'auth.js', 'card-view.js', 'client.js', 'dashboard.css', 'workspace.css', 'live.js', 'poster.js', 'push.js']) {
  copyFile(`loyalty/assets/${asset}`);
}
copyFile('js/supabase-config.js');
copyDir('images/stamup-brand');
for (const img of ['stamup-logo.svg', 'stamup-logo-light.svg', 'stamup-icon.svg', 'stamup-favicon.png', 'stamup-touch-icon.png']) {
  copyFile(`images/${img}`);
}

// 2. Copy native mobile bridge & safe-area stylesheet (stamping current bundle version).
let bundleVersion = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
try {
  const sha = execSync('git rev-parse --short HEAD', { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  if (sha) bundleVersion += '-' + sha;
} catch {}
cpSync(join(SRC, 'mobile-safearea.css'), join(WWW, 'mobile-safearea.css'));
writeFileSync(
  join(WWW, 'mobile-bridge.js'),
  readFileSync(join(SRC, 'mobile-bridge.js'), 'utf8').replace('__STAMUP_BUNDLE_VERSION__', bundleVersion),
  'utf8'
);

// 3. Patch bundled HTML files: remove www->stamup redirector, inject safe-area CSS + native bridge,
//    and ensure viewport-fit=cover is enabled for iOS notched screens.
for (const page of ['loyalty/index.html', 'loyalty/dashboard/index.html']) {
  const p = join(WWW, page);
  let html = readFileSync(p, 'utf8');
  html = html.replace(/<script src="\/js\/stamup\.js[^"]*"><\/script>/g, '');
  html = html.replace(
    /content="width=device-width,initial-scale=1"/g,
    'content="width=device-width,initial-scale=1,viewport-fit=cover"'
  );
  html = html.replace(
    '</head>',
    '<link rel="stylesheet" href="/mobile-safearea.css"><script defer src="/mobile-bridge.js"></script></head>'
  );
  writeFileSync(p, html, 'utf8');
}

// 4. Patch bundled auth.js: strictly merchant-only (never route to /loyalty/admin/)
//    and use https://stamup.sbmarketing.fr/connexion/ for password-reset e-mail links.
{
  const authPath = join(WWW, 'loyalty/assets/auth.js');
  let js = readFileSync(authPath, 'utf8');
  js = js.replace(
    "location.replace(role.data===true?'/loyalty/admin/':'/loyalty/dashboard/')",
    "location.replace('/loyalty/dashboard/')"
  );
  js = js.replace(
    "redirectTo:location.origin+'/loyalty/'",
    "redirectTo:'https://stamup.sbmarketing.fr/connexion/'"
  );
  writeFileSync(authPath, js, 'utf8');
}

// 5. Create root entry www/index.html -> immediately opens /loyalty/ (login or auto-dashboard).
writeFileSync(
  join(WWW, 'index.html'),
  `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#171717">
  <title>Stamup</title>
  <style>
    body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#171717;color:#F1CA4B}
    svg{width:84px;height:64px;fill:#F1CA4B}
  </style>
</head>
<body>
  <svg viewBox="0 0 160 120" aria-label="stamup."><path d="M76 57C25 57 8 25 25 10C46 -8 76 20 76 57ZM84 57C135 57 152 25 135 10C114 -8 84 20 84 57ZM76 64C25 58 16 92 37 105C59 118 76 86 76 64ZM84 64C135 58 144 92 123 105C101 118 84 86 84 64Z"/></svg>
  <script>location.replace('/loyalty/');</script>
</body>
</html>
`,
  'utf8'
);

console.log('Bundled Stamup merchant web assets into', WWW);
