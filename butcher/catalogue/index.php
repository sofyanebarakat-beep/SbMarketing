<?php
declare(strict_types=1);
header('X-Robots-Tag: noindex, nofollow');
require_once __DIR__ . '/../lib/directory.php';

$token = strtolower(trim((string) ($_GET['token'] ?? '')));
$catalogue = preg_match('/^[a-f0-9]{32}$/', $token) ? supabase_call('get_public_catalogue', ['p_token' => $token]) : null;
if (!is_array($catalogue) || empty($catalogue['title'])) {
    http_response_code(404);
    $catalogue = null;
}
$shop = $catalogue['shop'] ?? [];
$title = $catalogue ? $catalogue['title'] . ' — ' . ($shop['business_name'] ?? 'Catalogue') : 'Catalogue introuvable';
$description = $catalogue ? trim(($catalogue['subtitle'] ?? '') . ' ' . ($catalogue['validity'] ?? '')) ?: 'Feuilletez le catalogue de ' . ($shop['business_name'] ?? 'votre boucherie') . '.' : 'Ce catalogue n’est pas ou plus disponible.';
$image = $catalogue['cover_image_url'] ?? null;
if (!$image) { foreach (($catalogue['products'] ?? []) as $p) { if (!empty($p['image_url'])) { $image = $p['image_url']; break; } } }
if (!$image) $image = '/assets/images/etal.jpg';
if (str_starts_with($image, '/')) $image = SITE_URL . $image;
$url = SITE_URL . '/catalogue/' . $token;
$shopUrl = (!empty($shop['published']) && !empty($shop['city_slug']) && !empty($shop['slug'])) ? '/boucheries/' . $shop['city_slug'] . '/' . $shop['slug'] : null;
$data = $catalogue ? array_merge($catalogue, ['public_url' => $url]) : null;
?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title><?= esc($title) ?></title>
  <meta name="description" content="<?= esc($description) ?>">
  <meta name="robots" content="<?= $catalogue ? 'index,follow' : 'noindex' ?>">
  <link rel="canonical" href="<?= esc($url) ?>">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:title" content="<?= esc($title) ?>">
  <meta property="og:description" content="<?= esc($description) ?>">
  <meta property="og:url" content="<?= esc($url) ?>">
  <meta property="og:image" content="<?= esc($image) ?>">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#1c1918">
  <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/css/catalogue-reader.css?v=1">
  <style>
    html,body{margin:0;height:100%;background:#1c1918;font-family:Outfit,Arial,sans-serif;color:#fff}
    .cp{display:flex;flex-direction:column;height:100vh;height:100dvh}
    .cp-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:#0f0d0d;font-size:14px}
    .cp-bar a{color:#fff;text-decoration:none}.cp-brand{display:flex;align-items:center;gap:10px;font-weight:600;min-width:0}
    .cp-brand span{display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:50%;background:#b51f2e;font-size:11px;font-weight:800}
    .cp-brand b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .cp-shop{flex:none;padding:8px 14px;border-radius:99px;background:rgba(255,255,255,.12);font-weight:600;font-size:13px}.cp-shop:hover{background:rgba(255,255,255,.22)}
    .cp-reader{flex:1;min-height:0}
    .cp-loading{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;height:100%;opacity:.8}
    .cp-loading i{width:42px;height:42px;border:3px solid rgba(255,255,255,.2);border-top-color:#fff;border-radius:50%;animation:cpSpin .8s linear infinite}
    @keyframes cpSpin{to{transform:rotate(360deg)}}
    .cp-missing{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;height:100%;padding:24px;text-align:center}
    .cp-missing a{margin-top:10px;padding:12px 20px;border-radius:12px;background:#b51f2e;color:#fff;text-decoration:none;font-weight:600}
    .cp-share{position:fixed;inset:0;z-index:10000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.5)}
    .cp-share[hidden]{display:none}
    .cp-share div{width:min(420px,100%);margin:16px;padding:18px;border-radius:18px;background:#fff;color:#171717;display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .cp-share b{grid-column:1/-1;font-size:16px;margin-bottom:4px}
    .cp-share a,.cp-share button{display:grid;place-items:center;min-height:46px;border:1px solid #e6e6e6;border-radius:12px;background:#fff;color:#171717;font:600 14px Outfit,Arial,sans-serif;text-decoration:none;cursor:pointer}
    .cp-share [data-close]{grid-column:1/-1;background:#171717;color:#fff;border-color:#171717}
  </style>
</head>
<body>
  <div class="cp">
    <header class="cp-bar">
      <a class="cp-brand" href="/"><b><?= esc($shop['business_name'] ?? 'Les Artisans Bouchers') ?></b></a>
      <?php if ($shopUrl): ?><a class="cp-shop" href="<?= esc($shopUrl) ?>">Voir la boucherie →</a><?php endif; ?>
    </header>
    <main class="cp-reader" id="reader">
      <?php if ($catalogue): ?>
        <div class="cp-loading"><i></i><span>Ouverture du catalogue…</span></div>
      <?php else: ?>
        <div class="cp-missing"><h1>Catalogue introuvable</h1><p>Ce catalogue n’est pas ou plus disponible.</p><a href="/boucheries/">Voir les boucheries</a></div>
      <?php endif; ?>
    </main>
  </div>
  <?php if ($catalogue): ?>
  <div class="cp-share" id="share" hidden><div><b>Partager ce catalogue</b>
    <a target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=<?= rawurlencode($url) ?>">Facebook</a>
    <a target="_blank" rel="noopener" href="https://wa.me/?text=<?= rawurlencode($catalogue['title'] . ' ' . $url) ?>">WhatsApp</a>
    <a target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url=<?= rawurlencode($url) ?>&amp;text=<?= rawurlencode($catalogue['title']) ?>">X (Twitter)</a>
    <button type="button" data-copy>Copier le lien</button>
    <button type="button" data-close>Fermer</button></div></div>
  <script id="catalogue-data" type="application/json"><?= json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
  <script src="/assets/js/catalogue-render.js?v=2"></script>
  <script src="/assets/js/catalogue-reader.js?v=1"></script>
  <script>
  (async function(){
    var data=JSON.parse(document.getElementById('catalogue-data').textContent),share=document.getElementById('share');
    share.addEventListener('click',async function(e){if(e.target===share||e.target.matches('[data-close]'))share.hidden=true;
      if(e.target.matches('[data-copy]')){try{await navigator.clipboard.writeText(data.public_url);e.target.textContent='✓ Lien copié'}catch(x){prompt('Copiez ce lien :',data.public_url)}}});
    try{
      var pages=await CatalogueRender.buildPages(data);
      await CatalogueReader.mount(document.getElementById('reader'),{pages:pages,title:data.title,subtitle:[data.subtitle,data.validity].filter(Boolean).join(' · '),
        onPdf:function(){CatalogueRender.toPdf(data,pages)},onPrint:function(){CatalogueRender.print(pages)},
        onShare:async function(){if(navigator.share){try{await navigator.share({title:data.title,text:data.title+' — '+data.shop.business_name,url:data.public_url});return}catch(x){if(x&&x.name==='AbortError')return}}share.hidden=false}});
    }catch(e){document.getElementById('reader').innerHTML='<div class="cp-missing"><h1>Impossible d’ouvrir le catalogue</h1><p>Rechargez la page pour réessayer.</p></div>'}
  })();
  </script>
  <?php endif; ?>
</body>
</html>
