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
$isDetail = $citySlug && $second && !is_postal($second);
$postal = ($citySlug && $second && is_postal($second)) ? $second : null;
$butcherSlug = $isDetail ? $second : null;

if (count($parts) > 2 || ($citySlug && !isset($cities[$citySlug])) || ($postal && !in_array($postal, $cities[$citySlug]['postal_codes'], true))) {
    http_response_code(404); $citySlug = null; $postal = null; $butcherSlug = null; $parts = [];
}

$records = directory_data($citySlug, $postal, $butcherSlug);
if ($query !== '') {
    $all = directory_data();
    $needle = mb_strtolower($query);
    $records = array_values(array_filter($all, static function (array $shop) use ($needle): bool {
        $haystack = mb_strtolower(implode(' ', [$shop['business_name'] ?? '', $shop['city'] ?? '', $shop['postal_code'] ?? '']));
        return str_contains($haystack, $needle);
    }));
}
if ($category !== '') $records = array_values(array_filter($records, static fn(array $shop): bool => ($shop['category'] ?? '') === $category));

$shop = $isDetail ? ($records[0] ?? null) : null;
if ($isDetail && !$shop) http_response_code(404);
$city = $citySlug ? $cities[$citySlug] : null;
$count = count($records);
$indexable = $shop !== null || ($city && $count > 0);
$robots = $indexable ? 'index,follow,max-image-preview:large' : 'noindex,follow';

if ($shop) {
    $title = $shop['business_name'] . ' — Boucherie ' . $city['preposition'] . ' | La Bonne Boucherie';
    $description = $shop['description'] ?: 'Découvrez ' . $shop['business_name'] . ', ses informations, produits et offres publiées ' . $city['preposition'] . '.';
    $path = '/boucheries/' . $citySlug . '/' . $shop['slug'];
    $h1 = $shop['business_name'];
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
    $title = $query ? 'Résultats pour « ' . $query . ' » | La Bonne Boucherie' : 'Annuaire des boucheries locales | La Bonne Boucherie';
    $description = 'Recherchez une boucherie par nom, ville ou code postal à Nice et au Mans.';
    $path = '/boucheries/' . ($query ? '?q=' . rawurlencode($query) : '');
    $h1 = $query ? 'Résultats pour « ' . $query . ' »' : 'Annuaire des boucheries';
    $robots = 'noindex,follow';
}

$breadcrumbs = [['name' => 'Accueil', 'url' => canonical('/')], ['name' => 'Boucheries', 'url' => canonical('/boucheries/')]];
if ($city) $breadcrumbs[] = ['name' => $city['name'], 'url' => canonical('/boucheries/' . $citySlug)];
if ($postal) $breadcrumbs[] = ['name' => $postal, 'url' => canonical($path)];
if ($shop) $breadcrumbs[] = ['name' => $shop['business_name'], 'url' => canonical($path)];
$schema = [org_schema(), ['@type' => 'BreadcrumbList', 'itemListElement' => array_map(static fn(array $b, int $i): array => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $b['name'], 'item' => $b['url']], $breadcrumbs, array_keys($breadcrumbs))]];

if ($shop) {
    $local = ['@type' => ['ButcherShop', 'LocalBusiness'], '@id' => canonical($path) . '#business', 'name' => $shop['business_name'], 'url' => canonical($path), 'description' => $description, 'address' => ['@type' => 'PostalAddress', 'streetAddress' => $shop['address'], 'postalCode' => $shop['postal_code'], 'addressLocality' => $shop['city'], 'addressCountry' => 'FR']];
    if (!empty($shop['phone'])) $local['telephone'] = $shop['phone'];
    if (!empty($shop['image_url'])) $local['image'] = $shop['image_url'];
    if (!empty($shop['opening_hours'])) $local['openingHours'] = array_values($shop['opening_hours']);
    $schema[] = $local;
    foreach (($shop['products'] ?? []) as $product) {
        $item = ['@type' => 'Product', 'name' => $product['name'], 'description' => $product['description'] ?: null, 'brand' => ['@type' => 'Brand', 'name' => $shop['business_name']]];
        if (!empty($product['price'])) $item['offers'] = ['@type' => 'Offer', 'priceCurrency' => 'EUR', 'price' => (string) $product['price'], 'availability' => 'https://schema.org/InStock', 'url' => canonical($path)];
        $schema[] = array_filter($item, static fn($v): bool => $v !== null);
    }
} elseif ($records) {
    $schema[] = ['@type' => 'ItemList', 'name' => $h1, 'numberOfItems' => $count, 'itemListElement' => array_map(static fn(array $r, int $i): array => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $r['business_name'], 'url' => canonical('/boucheries/' . $r['city_slug'] . '/' . $r['slug'])], $records, array_keys($records))];
}

function page_header(string $title, string $description, string $path, string $robots, array $schema): void { ?>
<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= esc($title) ?></title><meta name="description" content="<?= esc($description) ?>"><meta name="robots" content="<?= esc($robots) ?>"><link rel="canonical" href="<?= esc(canonical($path)) ?>"><meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:site_name" content="La Bonne Boucherie"><meta property="og:title" content="<?= esc($title) ?>"><meta property="og:description" content="<?= esc($description) ?>"><meta property="og:url" content="<?= esc(canonical($path)) ?>"><meta property="og:image" content="<?= esc(canonical('/assets/images/boucherie.webp')) ?>"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet"><link rel="stylesheet" href="/assets/css/style.css?v=20261130-4"><link rel="stylesheet" href="/boucheries/directory.css?v=2"><link rel="stylesheet" href="/boucheries/profile.css?v=4"><link rel="stylesheet" href="/boucheries/header.css?v=2"><?= json_ld($schema) ?></head><body><header class="topbar directory-header"><div class="shell nav-wrap"><a class="logo" href="/" aria-label="La Bonne Boucherie, accueil"><span class="logo-icon">LB</span><span>La Bonne <b>Boucherie</b></span></a><nav aria-label="Navigation principale"><a href="/boucheries/">Boucheries</a><a href="/boucheries/nice">Nice</a><a href="/boucheries/le-mans">Le Mans</a></nav><div class="nav-actions"><a class="login-link" href="/auth/">Connexion</a><a class="join-button" href="/auth/?mode=register">Inscrire ma boucherie</a></div></div></header><main class="directory-main"><div class="directory-shell">
<?php }
function page_footer(): void { ?><section class="faq"><h2>Questions fréquentes</h2><details><summary>Comment les boucheries sont-elles sélectionnées ?</summary><p>Les établissements visibles sont des boucheries inscrites qui ont publié leur fiche. Les informations sont fournies et mises à jour par chaque artisan.</p></details><details><summary>Les produits et promotions sont-ils à jour ?</summary><p>Les produits et offres affichés proviennent des données publiées par les boucheries. Une promotion expirée n’est plus affichée.</p></details><details><summary>Comment rechercher une boucherie proche de chez moi ?</summary><p>Utilisez le nom de la ville, un code postal pris en charge ou le nom de la boucherie dans le champ de recherche.</p></details></section></div></main><footer><div class="shell footer-top"><div><a class="logo footer-logo" href="/"><span class="logo-icon">LB</span><span>La Bonne <b>Boucherie</b></span></a><p>Le guide des artisans bouchers près de chez vous.</p></div><div><h3>Villes</h3><a href="/boucheries/nice">Nice</a><a href="/boucheries/le-mans">Le Mans</a></div><div><h3>Professionnels</h3><a href="/auth/?mode=register">Créer mon espace</a><a href="/auth/">Se connecter</a></div><div><h3>Informations</h3><a href="mailto:contact@sbmarketing.fr">Contact</a><a href="/sitemap.xml">Plan du site</a></div></div><div class="shell footer-bottom"><span>© <?= date('Y') ?> La Bonne Boucherie</span><span>Un projet SB Marketing</span></div></footer></body></html><?php }

page_header($title, $description, $path, $robots, $schema);
?>
<nav class="breadcrumbs" aria-label="Fil d’Ariane"><?php foreach ($breadcrumbs as $i => $crumb): ?><?php if ($i): ?><span aria-hidden="true">/</span><?php endif; ?><a href="<?= esc($crumb['url']) ?>"<?= $i === array_key_last($breadcrumbs) ? ' aria-current="page"' : '' ?>><?= esc($crumb['name']) ?></a><?php endforeach; ?></nav>
<?php if ($shop): ?>
<article class="business-profile">
  <header class="profile-heading"><div class="profile-title"><span class="tag"><?= esc($shop['category']) ?></span><h1><?= esc($shop['business_name']) ?></h1><div class="profile-subline"><span class="verified-pill">✓ Fiche vérifiée</span><a href="#adresse"><?= esc($shop['address']) ?>, <?= esc($shop['postal_code']) ?> <?= esc($shop['city']) ?></a></div></div><div class="profile-tools"><button type="button" onclick="navigator.share?navigator.share({title:document.title,url:location.href}):navigator.clipboard.writeText(location.href)">Partager</button><a href="#contact">Contacter</a></div></header>
  <section class="profile-gallery"><div class="gallery-main-wrap"><img class="gallery-main" src="<?= esc($shop['image_url'] ?: '/assets/images/boucherie.webp') ?>" alt="<?= esc($shop['business_name']) ?>"><span>Voir les photos</span></div><img src="/assets/images/etal.jpg" alt="Étal de boucherie"><img src="/assets/images/loyalty-points-600.webp" alt="Comptoir de boucherie artisanale"><img src="/assets/images/artisan.jpg" alt="Artisan boucher"><img src="/assets/images/boucherie.webp" alt="Boutique de boucherie"></section>
  <div class="profile-layout"><div class="profile-content">
    <section class="profile-block"><h2>À propos de cette boucherie</h2><p><?= esc($shop['description'] ?: 'Cette boucherie présente ici ses informations professionnelles, produits et offres actives.') ?></p><?php if (!empty($shop['certifications'])): ?><div class="chip-list"><?php foreach ($shop['certifications'] as $item): ?><span><?= esc($item) ?></span><?php endforeach; ?></div><?php endif; ?></section>
    <?php $catalogues = !empty($shop['id']) ? (supabase_call('get_public_catalogues', ['p_butcher_id' => $shop['id']]) ?: []) : []; if ($catalogues): ?><section class="profile-block" id="catalogues"><h2>Nos catalogues</h2><div class="catalogue-list"><?php foreach ($catalogues as $cat): ?><a class="catalogue-card" href="/catalogue/<?= esc($cat['public_token']) ?>"><span class="catalogue-cover catalogue-cover--<?= esc($cat['theme'] ?? 'bordeaux') ?>"><?php if (!empty($cat['cover_image_url'])): ?><img src="<?= esc($cat['cover_image_url']) ?>" alt="" loading="lazy"><?php endif; ?><b><?= esc($cat['title']) ?></b></span><span class="catalogue-meta"><strong><?= esc($cat['title']) ?></strong><?php if (!empty($cat['validity']) || !empty($cat['subtitle'])): ?><small><?= esc($cat['validity'] ?: $cat['subtitle']) ?></small><?php endif; ?><em>Feuilleter le catalogue →</em></span></a><?php endforeach; ?></div></section><?php endif; ?>
    <?php if (!empty($shop['specialties'])): ?><section class="profile-block"><h2>Spécialités</h2><div class="specialty-grid"><?php foreach ($shop['specialties'] as $item): ?><div><span>✓</span><?= esc($item) ?></div><?php endforeach; ?></div></section><?php endif; ?>
    <section class="profile-block"><h2>Produits et plats disponibles</h2><div class="product-list"><?php if ($shop['products']): foreach ($shop['products'] as $product): ?><div class="product-item"><div><strong><?= esc($product['name']) ?></strong><span><?= esc($product['description']) ?></span></div><?php if ($product['price']): ?><b><?= esc(number_format((float) $product['price'], 2, ',', ' ')) ?> €</b><?php endif; ?></div><?php endforeach; else: ?><p>Aucun produit publié actuellement.</p><?php endif; ?></div></section>
    <?php if (!empty($shop['services'])): ?><section class="profile-block"><h2>Services proposés</h2><div class="specialty-grid"><?php foreach ($shop['services'] as $item): ?><div><span>✓</span><?= esc($item) ?></div><?php endforeach; ?></div></section><?php endif; ?>
    <?php if (!empty($shop['opening_hours'])): ?><section class="profile-block"><h2>Horaires d’ouverture</h2><ul class="hours-list"><?php foreach ($shop['opening_hours'] as $hours): ?><li><?= esc($hours) ?></li><?php endforeach; ?></ul></section><?php endif; ?>
    <section class="profile-block" id="adresse"><h2>Adresse</h2><div class="address-card"><div><strong><?= esc($shop['business_name']) ?></strong><p><?= esc($shop['address']) ?><br><?= esc($shop['postal_code']) ?> <?= esc($shop['city']) ?></p></div><a href="https://www.google.com/maps/search/?api=1&amp;query=<?= rawurlencode($shop['address'] . ' ' . $shop['postal_code'] . ' ' . $shop['city']) ?>" target="_blank" rel="noopener">Itinéraire</a></div></section>
  </div><aside class="profile-contact" id="contact"><span class="contact-kicker">Contact direct</span><h2>Une question ou une commande&nbsp;?</h2><p>Appelez la boucherie pour vérifier un produit, un prix ou une disponibilité.</p><?php if ($shop['phone']): ?><a class="primary-contact" href="tel:<?= esc(preg_replace('/\s+/', '', $shop['phone'])) ?>">Appeler · <?= esc($shop['phone']) ?></a><?php endif; ?><?php if ($shop['website']): ?><a href="<?= esc($shop['website']) ?>" rel="nofollow noopener" target="_blank">Voir le site officiel</a><?php endif; ?><div class="contact-facts"><span>✓ Coordonnées publiques</span><span>✓ Contact sans intermédiaire</span><span>✓ Aucun paiement sur la plateforme</span></div><small>Les prix et disponibilités sont fournis par la boucherie et peuvent évoluer.</small></aside></div>
</article>
<?php else: ?>
<section class="directory-hero"><h1><?= esc($h1) ?></h1><p><?= esc($city['intro'] ?? $description) ?></p><form class="directory-search" action="/boucheries/" method="get" role="search"><label class="sr-only" for="directory-q">Nom, ville ou code postal</label><input id="directory-q" name="q" value="<?= esc($query) ?>" placeholder="Nom, ville ou code postal…"><button>Rechercher</button></form><?php if (!$indexable): ?><p class="noindex-note">Cette page sera proposée aux moteurs de recherche dès que des informations locales publiées seront disponibles.</p><?php endif; ?></section><div class="directory-layout"><section class="directory-list" aria-label="Résultats"><?php if ($records): foreach ($records as $record): ?><article class="directory-card"><img src="<?= esc($record['image_url'] ?: '/assets/images/boucherie.webp') ?>" alt="<?= esc($record['business_name']) ?>" loading="lazy"><div class="directory-card-body"><span class="category"><?= esc($record['category']) ?></span><h2><?= esc($record['business_name']) ?></h2><p><?= esc($record['address']) ?></p><p><?= esc($record['postal_code']) ?> <?= esc($record['city']) ?></p><a href="/boucheries/<?= esc($record['city_slug']) ?>/<?= esc($record['slug']) ?>">Voir la fiche</a></div></article><?php endforeach; else: ?><div class="empty-directory"><h2>Aucune boucherie publiée pour le moment</h2><p>Les résultats apparaîtront automatiquement dès qu’un artisan de cette zone publiera sa fiche.</p></div><?php endif; ?></section><aside class="directory-aside"><h2>Explorer la zone</h2><?php foreach ($cities as $slug => $item): ?><a href="/boucheries/<?= esc($slug) ?>">Boucheries <?= esc($item['preposition']) ?></a><?php if ($slug === $citySlug || !$citySlug): foreach ($item['postal_codes'] as $code): ?><a href="/boucheries/<?= esc($slug) ?>/<?= esc($code) ?>">Boucherie <?= esc($code) ?></a><?php endforeach; endif; endforeach; ?></aside></div><?php if ($city): ?><section class="local-copy"><h2>Où trouver une boucherie <?= esc($city['preposition']) ?> ?</h2><p><?= esc($city['areas']) ?></p><h3>Informations vérifiées par les artisans</h3><p>Chaque fiche publique indique uniquement les informations renseignées par la boucherie concernée. Les catégories, produits et promotions ne sont affichés que lorsqu’ils ont été publiés.</p></section><?php endif; ?>
<?php endif; ?>
<?php page_footer(); ?>
