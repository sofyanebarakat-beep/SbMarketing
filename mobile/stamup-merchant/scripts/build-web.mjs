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

// 4. Patch bundled auth.js & client.js: strictly merchant-only with explicit .html paths
//    so Android WebViewAssetLoader / Capacitor never stalls on bare directory URLs.
{
  const authPath = join(WWW, 'loyalty/assets/auth.js');
  let js = readFileSync(authPath, 'utf8');
  js = js.replace(
    "location.replace(role.data === true ? '/loyalty/admin/' : '/loyalty/dashboard/')",
    "location.replace('/loyalty/dashboard/index.html')"
  );
  js = js.replace(
    "redirectTo: location.origin + '/loyalty/'",
    "redirectTo: 'https://stamup.sbmarketing.fr/connexion/'"
  );
  writeFileSync(authPath, js, 'utf8');
}
{
  const clientPath = join(WWW, 'loyalty/assets/client.js');
  let js = readFileSync(clientPath, 'utf8');
  js = js.replace(/location\.replace\('\/loyalty\/'\)/g, "location.replace('/loyalty/index.html')");
  writeFileSync(clientPath, js, 'utf8');
}

// 5. Create root entry www/index.html -> smooth Stamup Butterfly Bloom intro animation,
//    then opens /loyalty/index.html (Login / Register Business, or auto-dashboard if signed in).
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
    *{box-sizing:border-box}
    body{margin:0;min-height:100dvh;display:grid;place-items:center;background:radial-gradient(circle at 50% 42%,rgba(241,202,75,.22),transparent 58%),#171717;color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,"Inter",system-ui,sans-serif;overflow:hidden;transition:opacity .35s ease}
    body.is-leaving{opacity:0}
    .intro{display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px;padding:24px}
    .bloom-wrap{position:relative;width:116px;height:116px;display:grid;place-items:center}
    .bloom-ring{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle,rgba(241,202,75,.34),transparent 68%);animation:pulse 1.5s ease-out forwards}
    .bloom-svg{width:88px;height:66px;fill:#F1CA4B;filter:drop-shadow(0 10px 24px rgba(241,202,75,.32));transform-origin:center;animation:bloom .95s cubic-bezier(.22,1,.36,1) both}
    .wordmark{margin:0;font-size:32px;font-weight:800;letter-spacing:-.03em;color:#FFFFFF;opacity:0;transform:translateY(10px);animation:rise .55s .35s ease forwards}
    .wordmark span{color:#F1CA4B}
    .tagline{margin:0;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#F1CA4B;opacity:0;transform:translateY(8px);animation:rise .55s .55s ease forwards}
    .bar{width:128px;height:3px;border-radius:999px;background:rgba(255,255,255,.14);overflow:hidden;margin-top:8px;opacity:0;animation:rise .4s .55s ease forwards}
    .bar i{display:block;height:100%;width:100%;background:#F1CA4B;transform-origin:left;transform:scaleX(0);animation:load 1.15s .35s cubic-bezier(.4,0,.2,1) forwards}
    @keyframes bloom{0%{opacity:0;transform:scale(.45) rotate(-8deg)}60%{opacity:1;transform:scale(1.08) rotate(2deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
    @keyframes pulse{0%{opacity:0;transform:scale(.5)}50%{opacity:1;transform:scale(1.25)}100%{opacity:.5;transform:scale(1.4)}}
    @keyframes rise{to{opacity:1;transform:translateY(0)}}
    @keyframes load{to{transform:scaleX(1)}}
  </style>
</head>
<body>
  <div class="intro">
    <div class="bloom-wrap">
      <div class="bloom-ring" aria-hidden="true"></div>
      <svg class="bloom-svg" viewBox="0 0 160 120" aria-label="stamup."><path d="M76 57C25 57 8 25 25 10C46 -8 76 20 76 57ZM84 57C135 57 152 25 135 10C114 -8 84 20 84 57ZM76 64C25 58 16 92 37 105C59 118 76 86 76 64ZM84 64C135 58 144 92 123 105C101 118 84 86 84 64Z"/></svg>
    </div>
    <h1 class="wordmark">stamup<span>.</span></h1>
    <p class="tagline">Stamp. Bloom. Grow.</p>
    <div class="bar" aria-hidden="true"><i></i></div>
  </div>
  <script>
    setTimeout(function () {
      document.body.classList.add('is-leaving');
      setTimeout(function () { location.replace('/loyalty/index.html'); }, 320);
    }, 1350);
  </script>
</body>
</html>
`,
  'utf8'
);

console.log('Bundled Stamup merchant web assets into', WWW);
