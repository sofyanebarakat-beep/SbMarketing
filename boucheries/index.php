<?php
declare(strict_types=1);
require_once __DIR__ . '/../lib/directory.php';

$cities = cities_config();
$route = trim((string) ($_GET['route'] ?? ''), '/');
$parts = $route === '' ? [] : explode('/', $route);
$citySlug = $parts[0] ?? null;
$second = $parts[1] ?? null;
$query = trim((string) ($_GET['q'] ?? ''));
$category = trim((string) ($_GET['category'] ?? ''));
$categoryParam = trim((string) ($_GET['categorie'] ?? ''));
$categorySlug = ($citySlug && $second && isset(CATEGORY_PAGES[$second])) ? $second : null;
$isDetail = $citySlug && $second && !is_postal($second) && !$categorySlug;
$postal = ($citySlug && $second && is_postal($second)) ? $second : null;
$butcherSlug = $isDetail ? $second : null;

if (count($parts) > 2 || ($citySlug && !isset($cities[$citySlug])) || ($postal && !in_array($postal, $cities[$citySlug]['postal_codes'], true))) {
    http_response_code(404); $citySlug = null; $postal = null; $butcherSlug = null; $parts = [];
}

$records = directory_data($citySlug, $postal, $butcherSlug);
if ($query !== '') {
    $records = array_values(array_filter(directory_data(), static fn(array $shop): bool => shop_matches($shop, $query)));
}
if ($category !== '') $records = array_values(array_filter($records, static fn(array $shop): bool => ($shop['category'] ?? '') === $category));
if ($categoryParam !== '' && isset(CATEGORY_PAGES[$categoryParam])) { if (!$citySlug && $query === '') $records = directory_data(); $records = array_values(array_filter($records, static fn(array $shop): bool => category_matches($shop, $categoryParam))); }
if ($categorySlug) $records = array_values(array_filter($records, static fn(array $shop): bool => category_matches($shop, $categorySlug)));

$shop = $isDetail ? ($records[0] ?? null) : null;
if ($isDetail && !$shop) http_response_code(404);
$city = $citySlug ? $cities[$citySlug] : null;
$count = count($records);
$indexable = $shop !== null || ($city && $count > 0);
$robots = $indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow';

if ($shop) {
    $title = !empty($shop['seo_title']) ? $shop['seo_title'] : $shop['business_name'] . ' — Boucherie ' . $city['preposition'] . ' | Les Artisans Bouchers';
    $description = !empty($shop['seo_description']) ? $shop['seo_description'] : ($shop['description'] ? mb_strimwidth($shop['description'], 0, 158, '…') : 'Découvrez ' . $shop['business_name'] . ', ses informations, produits et offres publiées ' . $city['preposition'] . '.');
    $ogImage = real_img($shop['image_url'] ?? null) ?: real_img($shop['gallery'][0]['url'] ?? null) ?: real_img($shop['logo_url'] ?? null);
    if ($ogImage && str_starts_with($ogImage, '/')) $ogImage = canonical($ogImage);
    $path = '/boucheries/' . $citySlug . '/' . $shop['slug'];
    $h1 = $shop['business_name'];
} elseif ($city && $categorySlug) {
    $cat = CATEGORY_PAGES[$categorySlug];
    $title = ucfirst($cat['plural']) . ' ' . $city['preposition'] . ' | Adresses, horaires et avis';
    $description = 'Trouvez ' . $cat['plural'] . ' ' . $city['preposition'] . ' : adresses, horaires, spécialités, produits et offres du moment des artisans bouchers publiés.';
    $path = '/boucheries/' . $citySlug . '/' . $categorySlug;
    $h1 = ucfirst($cat['plural']) . ' ' . $city['preposition'];
} elseif ($city && $postal) {
    $title = 'Boucheries ' . $postal . ' ' . $city['name'] . ' | Adresses locales';
    $description = 'Trouvez les boucheries publiées dans le code postal ' . $postal . ' à ' . $city['name'] . ', avec leurs produits, coordonnées et promotions actives.';
    $path = '/boucheries/' . $citySlug . '/' . $postal;
    $h1 = 'Boucheries ' . $postal . ' à ' . $city['name'];
} elseif ($city) {
    $title = 'Boucherie ' . $city['preposition'] . ' | Artisans, produits et offres';
    $description = 'Découvrez les boucheries publiées ' . $city['preposition'] . ', leurs spécialités, produits et offres locales à jour.';
    $path = '/boucheries/' . $citySlug;
    $h1 = 'Les boucheries ' . $city['preposition'];
} else {
    $title = $query ? 'Résultats pour « ' . $query . ' » | Les Artisans Bouchers' : ($categoryParam !== '' && isset(CATEGORY_PAGES[$categoryParam]) ? ucfirst(CATEGORY_PAGES[$categoryParam]['plural']) . ' | Les Artisans Bouchers' : 'Annuaire des boucheries locales | Les Artisans Bouchers');
    $description = 'Recherchez une boucherie par nom, ville, code postal ou spécialité.';
    $path = '/boucheries/' . ($query ? '?q=' . rawurlencode($query) : '');
    $h1 = $query ? 'Résultats pour « ' . $query . ' »' : ($categoryParam !== '' && isset(CATEGORY_PAGES[$categoryParam]) ? ucfirst(CATEGORY_PAGES[$categoryParam]['plural']) : 'Annuaire des boucheries');
    $robots = 'noindex,follow';
}

$breadcrumbs = [['name' => 'Accueil', 'url' => canonical('/')], ['name' => 'Boucheries', 'url' => canonical('/boucheries/')]];
if ($city) $breadcrumbs[] = ['name' => $city['name'], 'url' => canonical('/boucheries/' . $citySlug)];
if ($postal) $breadcrumbs[] = ['name' => $postal, 'url' => canonical($path)];
if ($categorySlug) $breadcrumbs[] = ['name' => ucfirst(CATEGORY_PAGES[$categorySlug]['plural']), 'url' => canonical($path)];
if ($shop) $breadcrumbs[] = ['name' => $shop['business_name'], 'url' => canonical($path)];
$schema = [org_schema(), ['@type' => 'BreadcrumbList', 'itemListElement' => array_map(static fn(array $b, int $i): array => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $b['name'], 'item' => $b['url']], $breadcrumbs, array_keys($breadcrumbs))]];

if ($shop) {
    $local = ['@type' => ['ButcherShop', 'LocalBusiness'], '@id' => canonical($path) . '#business', 'name' => $shop['business_name'], 'url' => canonical($path), 'description' => $description, 'address' => ['@type' => 'PostalAddress', 'streetAddress' => $shop['address'], 'postalCode' => $shop['postal_code'], 'addressLocality' => $shop['city'], 'addressCountry' => 'FR']];
    if (!empty($shop['phone'])) $local['telephone'] = $shop['phone'];
    if (!empty($shop['image_url'])) $local['image'] = $shop['image_url'];
    $images = array_values(array_filter(array_map('real_img', array_merge([$shop['image_url'] ?? null], array_map(static fn($g) => $g['url'] ?? null, $shop['gallery'] ?? [])))));
    if ($images) $local['image'] = $images;
    if (!empty($shop['logo_url'])) $local['logo'] = $shop['logo_url'];
    if (!empty($shop['email'])) $local['email'] = $shop['email'];
    if (!empty($shop['price_range'])) $local['priceRange'] = $shop['price_range'];
    if (!empty($shop['payment_methods'])) $local['paymentAccepted'] = implode(', ', $shop['payment_methods']);
    if (!empty($shop['areas_served'])) $local['areaServed'] = array_map(static fn($a) => ['@type' => 'Place', 'name' => $a], $shop['areas_served']);
    if (isset($shop['latitude'], $shop['longitude'])) $local['geo'] = ['@type' => 'GeoCoordinates', 'latitude' => (float) $shop['latitude'], 'longitude' => (float) $shop['longitude']];
    if (!empty($shop['google_maps_url'])) $local['hasMap'] = $shop['google_maps_url'];
    $sameAs = array_values(array_filter(array_merge([$shop['website'] ?? null], array_map(static fn($k) => $shop['social_links'][$k] ?? null, ['google', 'instagram', 'facebook', 'tiktok', 'youtube'])), static fn($u) => is_string($u) && str_starts_with($u, 'http')));
    if ($sameAs) $local['sameAs'] = $sameAs;
    if (!empty($shop['specialties'])) $local['knowsAbout'] = $shop['specialties'];
    $spec = opening_specification($shop['opening_hours'] ?? []);
    if ($spec) $local['openingHoursSpecification'] = $spec;
    $schema[] = $local;
    $faq = array_values(array_filter($shop['faq'] ?? [], static fn($x) => !empty($x['q']) && !empty($x['a'])));
    if ($faq) $schema[] = ['@type' => 'FAQPage', 'mainEntity' => array_map(static fn($x) => ['@type' => 'Question', 'name' => $x['q'], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $x['a']]], $faq)];
    // Google requires 'offers' (or review/aggregateRating) on a Product: only priced products are marked up.
    // Products without a price stay visible on the page but are not sent as Product structured data.
    foreach (($shop['products'] ?? []) as $product) {
        if (!isset($product['price']) || !is_numeric($product['price']) || (float) $product['price'] <= 0) continue;
        $item = [
            '@type' => 'Product',
            'name' => $product['name'],
            'description' => ($product['description'] ?? '') ?: null,
            'image' => real_img($product['image_url'] ?? null),
            'brand' => ['@type' => 'Brand', 'name' => $shop['business_name']],
            'offers' => ['@type' => 'Offer', 'priceCurrency' => 'EUR', 'price' => number_format((float) $product['price'], 2, '.', ''), 'availability' => 'https://schema.org/InStock', 'url' => canonical($path), 'seller' => ['@id' => canonical($path) . '#business']],
        ];
        $schema[] = array_filter($item, static fn($v): bool => $v !== null);
    }
} elseif ($records) {
    $schema[] = ['@type' => 'ItemList', 'name' => $h1, 'numberOfItems' => $count, 'itemListElement' => array_map(static fn(array $r, int $i): array => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $r['business_name'], 'url' => canonical('/boucheries/' . $r['city_slug'] . '/' . $r['slug'])], $records, array_keys($records))];
}

function opening_specification(array $lines): array {
    $map = ['lundi' => 'Monday', 'mardi' => 'Tuesday', 'mercredi' => 'Wednesday', 'jeudi' => 'Thursday', 'vendredi' => 'Friday', 'samedi' => 'Saturday', 'dimanche' => 'Sunday'];
    $out = [];
    foreach ($lines as $line) {
        if (!preg_match('/^\s*([^:]+?)\s*:\s*(.+)$/u', (string) $line, $m)) continue;
        $day = $map[mb_strtolower(trim($m[1]))] ?? null;
        if (!$day || preg_match('/ferm/iu', $m[2])) continue;
        preg_match_all('/(\d{1,2})[:h](\d{2})\s*[–—-]\s*(\d{1,2})[:h](\d{2})/u', $m[2], $slots, PREG_SET_ORDER);
        foreach ($slots as $sl) $out[] = ['@type' => 'OpeningHoursSpecification', 'dayOfWeek' => 'https://schema.org/' . $day, 'opens' => sprintf('%02d:%s', $sl[1], $sl[2]), 'closes' => sprintf('%02d:%s', $sl[3], $sl[4])];
    }
    return $out;
}

function page_header(string $title, string $description, string $path, string $robots, array $schema): void { ?>
<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= esc($title) ?></title><meta name="description" content="<?= esc($description) ?>"><meta name="robots" content="<?= esc($robots) ?>"><link rel="canonical" href="<?= esc(canonical($path)) ?>"><meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:site_name" content="Les Artisans Bouchers"><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><meta name="theme-color" content="#b51f2e"><meta property="og:title" content="<?= esc($title) ?>"><meta property="og:description" content="<?= esc($description) ?>"><meta property="og:url" content="<?= esc(canonical($path)) ?>"><meta property="og:image" content="<?= esc($GLOBALS['ogImage'] ?? canonical('/assets/images/og-brand.png')) ?>"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="/assets/css/style.css?v=20261202-3"><link rel="stylesheet" href="/boucheries/directory.css?v=3"><link rel="stylesheet" href="/boucheries/profile.css?v=6"><link rel="stylesheet" href="/boucheries/header.css?v=2"><?= json_ld($schema) ?></head><body><header class="topbar directory-header"><div class="shell nav-wrap"><a class="logo" href="/" aria-label="Les Artisans Bouchers, accueil"><span>Les Artisans <b>Bouchers</b></span></a><nav aria-label="Navigation principale"><a href="/boucheries/">Boucheries</a><a href="/boucheries/nice">Nice</a><a href="/boucheries/le-mans">Le Mans</a></nav><div class="nav-actions"><a class="login-link" href="/auth/">Connexion</a><a class="join-button" href="/auth/?mode=register">Inscrire ma boucherie</a></div></div></header><main class="directory-main"><div class="directory-shell">
<?php }
function page_footer(): void { ?><section class="faq"><h2>Questions fréquentes</h2><details><summary>Comment les boucheries sont-elles sélectionnées ?</summary><p>Les établissements visibles sont des boucheries inscrites qui ont publié leur fiche. Les informations sont fournies et mises à jour par chaque artisan.</p></details><details><summary>Les produits et promotions sont-ils à jour ?</summary><p>Les produits et offres affichés proviennent des données publiées par les boucheries. Une promotion expirée n’est plus affichée.</p></details><details><summary>Comment rechercher une boucherie proche de chez moi ?</summary><p>Utilisez le nom de la ville, un code postal pris en charge ou le nom de la boucherie dans le champ de recherche.</p></details></section></div></main><footer><div class="shell footer-top"><div><a class="logo footer-logo" href="/"><span>Les Artisans <b>Bouchers</b></span></a><p>Le guide des artisans bouchers près de chez vous.</p></div><div><h3>Villes</h3><a href="/boucheries/nice">Nice</a><a href="/boucheries/le-mans">Le Mans</a></div><div><h3>Professionnels</h3><a href="/auth/?mode=register">Créer mon espace</a><a href="/auth/">Se connecter</a></div><div><h3>Informations</h3><a href="mailto:contact@sbmarketing.fr">Contact</a><a href="/sitemap.xml">Plan du site</a></div></div><div class="shell footer-bottom"><span>© <?= date('Y') ?> Les Artisans Bouchers</span><span>Un projet SB Marketing</span></div></footer></body></html><?php }

page_header($title, $description, $path, $robots, $schema);
?>
<nav class="breadcrumbs" aria-label="Fil d’Ariane"><?php foreach ($breadcrumbs as $i => $crumb): ?><?php if ($i): ?><span aria-hidden="true">/</span><?php endif; ?><a href="<?= esc($crumb['url']) ?>"<?= $i === array_key_last($breadcrumbs) ? ' aria-current="page"' : '' ?>><?= esc($crumb['name']) ?></a><?php endforeach; ?></nav>
<?php if ($shop): ?>
<article class="business-profile">
  <header class="profile-heading"><div class="profile-title"><span class="tag"><?= esc($shop['category']) ?></span><h1><?= esc($shop['business_name']) ?></h1><div class="profile-subline"><span class="verified-pill">✓ Fiche vérifiée</span><a href="#adresse"><?= esc($shop['address']) ?>, <?= esc($shop['postal_code']) ?> <?= esc($shop['city']) ?></a></div></div><div class="profile-tools"><button type="button" onclick="navigator.share?navigator.share({title:document.title,url:location.href}):navigator.clipboard.writeText(location.href)">Partager</button><a href="#contact">Contacter</a></div></header>
  <?php $mainImg = real_img($shop['image_url'] ?? null); $gal = array_slice(array_values(array_filter($shop['gallery'] ?? [], static fn($g) => real_img($g['url'] ?? null) !== null)), 0, 4); $logoImg = real_img($shop['logo_url'] ?? null); ?>
  <?php if ($mainImg || $gal): ?><section class="profile-gallery<?= count($gal) < 4 ? ' profile-gallery--few' : '' ?>"><div class="gallery-main-wrap"><img class="gallery-main" src="<?= esc($mainImg ?: $gal[0]['url']) ?>" alt="<?= esc($shop['business_name'] . ', boucherie ' . $city['preposition']) ?>"><?php if ($logoImg): ?><img class="profile-logo" src="<?= esc($logoImg) ?>" alt="Logo <?= esc($shop['business_name']) ?>"><?php endif; ?></div><?php foreach ($gal as $g): ?><img src="<?= esc($g['url']) ?>" alt="<?= esc(($g['alt'] ?? '') ?: $shop['business_name'] . ' — photo') ?>" loading="lazy"><?php endforeach; ?></section>
  <?php elseif ($logoImg): ?><section class="profile-brand"><img src="<?= esc($logoImg) ?>" alt="Logo <?= esc($shop['business_name']) ?>"></section><?php endif; ?>
  <div class="profile-layout"><div class="profile-content">
    <section class="profile-block"><h2>À propos de cette boucherie</h2><p><?= esc($shop['description'] ?: 'Cette boucherie présente ici ses informations professionnelles, produits et offres actives.') ?></p><?php if (!empty($shop['certifications'])): ?><div class="chip-list"><?php foreach ($shop['certifications'] as $item): ?><span><?= esc($item) ?></span><?php endforeach; ?></div><?php endif; ?></section>
    <?php $catalogues = !empty($shop['id']) ? (supabase_call('get_public_catalogues', ['p_butcher_id' => $shop['id']]) ?: []) : []; if ($catalogues): ?><section class="profile-block" id="catalogues"><h2>Nos catalogues</h2><div class="catalogue-list"><?php foreach ($catalogues as $cat): ?><a class="catalogue-card" href="/catalogue/<?= esc($cat['public_token']) ?>"><span class="catalogue-cover catalogue-cover--<?= esc($cat['theme'] ?? 'bordeaux') ?>"><?php if (!empty($cat['cover_image_url'])): ?><img src="<?= esc($cat['cover_image_url']) ?>" alt="" loading="lazy"><?php endif; ?><b><?= esc($cat['title']) ?></b></span><span class="catalogue-meta"><strong><?= esc($cat['title']) ?></strong><?php if (!empty($cat['validity']) || !empty($cat['subtitle'])): ?><small><?= esc($cat['validity'] ?: $cat['subtitle']) ?></small><?php endif; ?><em>Feuilleter le catalogue →</em></span></a><?php endforeach; ?></div></section><?php endif; ?>
    <?php if (!empty($shop['specialties'])): ?><section class="profile-block"><h2>Spécialités</h2><div class="specialty-grid"><?php foreach ($shop['specialties'] as $item): ?><div><span>✓</span><?= esc($item) ?></div><?php endforeach; ?></div></section><?php endif; ?>
    <section class="profile-block"><h2>Produits et plats disponibles</h2><div class="product-list"><?php if ($shop['products']): foreach ($shop['products'] as $product): ?><div class="product-item"><div><strong><?= esc($product['name']) ?></strong><span><?= esc($product['description']) ?></span></div><?php if ($product['price']): ?><b><?= esc(number_format((float) $product['price'], 2, ',', ' ')) ?> €</b><?php endif; ?></div><?php endforeach; else: ?><p>Aucun produit publié actuellement.</p><?php endif; ?></div></section>
    <?php if (!empty($shop['services'])): ?><section class="profile-block"><h2>Services proposés</h2><div class="specialty-grid"><?php foreach ($shop['services'] as $item): ?><div><span>✓</span><?= esc($item) ?></div><?php endforeach; ?></div></section><?php endif; ?>
    <?php if (!empty($shop['payment_methods']) || !empty($shop['areas_served'])): ?><section class="profile-block"><h2>Infos pratiques</h2><?php if (!empty($shop['payment_methods'])): ?><p><strong>Paiement :</strong> <?= esc(implode(', ', $shop['payment_methods'])) ?></p><?php endif; ?><?php if (!empty($shop['areas_served'])): ?><p><strong>Secteurs desservis :</strong> <?= esc(implode(', ', $shop['areas_served'])) ?></p><?php endif; ?></section><?php endif; ?>
    <?php if (!empty($shop['opening_hours'])): ?><section class="profile-block"><h2>Horaires d’ouverture</h2><ul class="hours-list"><?php foreach ($shop['opening_hours'] as $hours): ?><li><?= esc($hours) ?></li><?php endforeach; ?></ul></section><?php endif; ?>
    <?php if (!empty($faq)): ?><section class="profile-block faq-block"><h2>Questions fréquentes</h2><?php foreach ($faq as $x): ?><details><summary><?= esc($x['q']) ?></summary><p><?= esc($x['a']) ?></p></details><?php endforeach; ?></section><?php endif; ?>
    <section class="profile-block" id="adresse"><h2>Adresse</h2><div class="address-card"><div><strong><?= esc($shop['business_name']) ?></strong><p><?= esc($shop['address']) ?><br><?= esc($shop['postal_code']) ?> <?= esc($shop['city']) ?></p></div><a href="<?= esc(!empty($shop['google_maps_url']) ? $shop['google_maps_url'] : 'https://www.google.com/maps/search/?api=1&query=' . rawurlencode($shop['address'] . ' ' . $shop['postal_code'] . ' ' . $shop['city'])) ?>" target="_blank" rel="noopener">Itinéraire</a></div></section>
  </div><aside class="profile-contact" id="contact"><span class="contact-kicker">Contact direct</span><h2>Une question ou une commande&nbsp;?</h2><p>Appelez la boucherie pour vérifier un produit, un prix ou une disponibilité.</p><?php if ($shop['phone']): ?><a class="primary-contact" href="tel:<?= esc(preg_replace('/\s+/', '', $shop['phone'])) ?>">Appeler · <?= esc($shop['phone']) ?></a><?php endif; ?><?php if ($shop['website']): ?><a href="<?= esc($shop['website']) ?>" rel="noopener" target="_blank">Voir le site officiel</a><?php endif; ?><?php if (!empty($shop['email'])): ?><a href="mailto:<?= esc($shop['email']) ?>">Écrire un e-mail</a><?php endif; ?><?php $soc = array_filter(['Fiche Google' => $shop['social_links']['google'] ?? null, 'Instagram' => $shop['social_links']['instagram'] ?? null, 'Facebook' => $shop['social_links']['facebook'] ?? null, 'TikTok' => $shop['social_links']['tiktok'] ?? null, 'YouTube' => $shop['social_links']['youtube'] ?? null], static fn($u) => is_string($u) && str_starts_with($u, 'http')); if ($soc || !empty($shop['social_links']['whatsapp'])): ?><div class="profile-socials"><?php foreach ($soc as $label => $u): ?><a href="<?= esc($u) ?>" target="_blank" rel="noopener"><?= esc($label) ?></a><?php endforeach; ?><?php if (!empty($shop['social_links']['whatsapp'])): ?><a href="https://wa.me/<?= esc(preg_replace(['/\D+/', '/^0/'], ['', '33'], $shop['social_links']['whatsapp'])) ?>" target="_blank" rel="noopener">WhatsApp</a><?php endif; ?></div><?php endif; ?><div class="contact-facts"><span>✓ Coordonnées publiques</span><span>✓ Contact sans intermédiaire</span><span>✓ Aucun paiement sur la plateforme</span></div><small>Les prix et disponibilités sont fournis par la boucherie et peuvent évoluer.</small></aside></div>
</article>
<?php else: ?>
<section class="directory-hero"><h1><?= esc($h1) ?></h1><p><?= esc($city['intro'] ?? $description) ?></p><form class="directory-search" action="/boucheries/" method="get" role="search"><label class="sr-only" for="directory-q">Nom, ville ou code postal</label><input id="directory-q" name="q" value="<?= esc($query) ?>" placeholder="Nom, ville ou code postal…"><button>Rechercher</button></form><?php if (!$indexable): ?><p class="noindex-note">Cette page sera proposée aux moteurs de recherche dès que des informations locales publiées seront disponibles.</p><?php endif; ?></section><div class="directory-layout"><section class="directory-list" aria-label="Résultats"><?php if ($records): foreach ($records as $record): ?><article class="directory-card"><?php $ri = real_img($record['image_url'] ?? null) ?: real_img($record['logo_url'] ?? null); ?><?php if ($ri): ?><img src="<?= esc($ri) ?>" alt="<?= esc($record['business_name']) ?>" loading="lazy"<?= real_img($record['image_url'] ?? null) ? '' : ' class="is-logo"' ?>><?php else: ?><span class="card-initial"><?= esc(mb_strtoupper(mb_substr((string) $record['business_name'], 0, 1))) ?></span><?php endif; ?><div class="directory-card-body"><span class="category"><?= esc($record['category']) ?></span><h2><?= esc($record['business_name']) ?></h2><p><?= esc($record['address']) ?></p><p><?= esc($record['postal_code']) ?> <?= esc($record['city']) ?></p><a href="/boucheries/<?= esc($record['city_slug']) ?>/<?= esc($record['slug']) ?>">Voir la fiche</a></div></article><?php endforeach; else: ?><div class="empty-directory"><h2>Aucune boucherie publiée pour le moment</h2><p>Les résultats apparaîtront automatiquement dès qu’un artisan de cette zone publiera sa fiche.</p></div><?php endif; ?></section><aside class="directory-aside"><h2>Explorer la zone</h2><?php foreach ($cities as $slug => $item): ?><a href="/boucheries/<?= esc($slug) ?>">Boucheries <?= esc($item['preposition']) ?></a><?php if ($slug === $citySlug || !$citySlug): foreach (CATEGORY_PAGES as $cs => $cdef): ?><a href="/boucheries/<?= esc($slug) ?>/<?= esc($cs) ?>"><?= esc(ucfirst($cdef['plural'])) ?> <?= esc($item['preposition']) ?></a><?php endforeach; endif; ?><?php if ($slug === $citySlug || !$citySlug): foreach ($item['postal_codes'] as $code): ?><a href="/boucheries/<?= esc($slug) ?>/<?= esc($code) ?>">Boucherie <?= esc($code) ?></a><?php endforeach; endif; endforeach; ?></aside></div><?php if ($city): ?><section class="local-copy"><h2>Où trouver une boucherie <?= esc($city['preposition']) ?> ?</h2><p><?= esc($city['areas']) ?></p><h3>Informations vérifiées par les artisans</h3><p>Chaque fiche publique indique uniquement les informations renseignées par la boucherie concernée. Les catégories, produits et promotions ne sont affichés que lorsqu’ils ont été publiés.</p></section><?php endif; ?>
<?php endif; ?>
<?php page_footer(); ?>
