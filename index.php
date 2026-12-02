<?php
declare(strict_types=1);
require_once __DIR__ . '/lib/directory.php';
$shops = directory_data();
$cityList = [];
foreach ($shops as $shop) {
    $cs = (string) ($shop['city_slug'] ?? '');
    if ($cs === '') continue;
    $cityList[$cs] = $cityList[$cs] ?? ['name' => $shop['city'], 'count' => 0];
    $cityList[$cs]['count']++;
}
uasort($cityList, static fn(array $a, array $b): int => $b['count'] <=> $a['count'] ?: strcmp($a['name'], $b['name']));
$products = []; $offers = [];
foreach ($shops as $shop) {
    foreach (($shop['products'] ?? []) as $p) $products[] = $p + ['shop' => $shop['business_name'], 'city' => $shop['city'], 'url' => '/boucheries/' . $shop['city_slug'] . '/' . $shop['slug']];
    foreach (($shop['promotions'] ?? []) as $o) $offers[] = $o + ['shop' => $shop['business_name'], 'city' => $shop['city'], 'url' => '/boucheries/' . $shop['city_slug'] . '/' . $shop['slug']];
}
$products = array_slice($products, 0, 8);
$offers = array_slice($offers, 0, 6);
$searchIndex = array_map(static fn(array $s): array => [
    'n' => $s['business_name'], 'c' => $s['city'], 'cs' => $s['city_slug'], 'p' => $s['postal_code'] ?? '', 'a' => $s['address'] ?? '',
    'k' => $s['category'] ?? '', 'u' => '/boucheries/' . $s['city_slug'] . '/' . $s['slug'], 'i' => $s['logo_url'] ?? ($s['image_url'] ?? ''),
    'x' => implode(' ', array_merge((array) ($s['specialties'] ?? []), (array) ($s['certifications'] ?? []), (array) ($s['services'] ?? []))),
], $shops);
function euro($v): string { return number_format((float) $v, 2, ',', ' ') . ' €'; }
?>
<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="description" content="Trouvez une boucherie artisanale près de chez vous à Nice et au Mans : boucheries halal et traditionnelles, horaires, spécialités, produits et offres du moment." />
    <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1" />
    <link rel="canonical" href="https://butcher.sbmarketing.fr/" />
    <meta name="theme-color" content="#b51f2e" />
    <title>Boucherie près de chez moi à Nice et au Mans | Les Artisans Bouchers</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="/favicon.ico" sizes="48x48" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="manifest" href="/site.webmanifest" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="fr_FR" />
    <meta property="og:site_name" content="Les Artisans Bouchers" />
    <meta property="og:title" content="Les Artisans Bouchers — les meilleures boucheries de votre ville" />
    <meta property="og:description" content="Boucheries halal et traditionnelles à Nice et au Mans : horaires, spécialités, produits et offres du moment." />
    <meta property="og:url" content="https://butcher.sbmarketing.fr/" />
    <meta property="og:image" content="https://butcher.sbmarketing.fr/assets/images/og-cover.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="preload" as="image" href="/assets/images/loyalty-purchase-v2-960.webp" fetchpriority="high" />
    <script type="application/ld+json">{"@context": "https://schema.org", "@graph": [{"@type": "Organization", "@id": "https://butcher.sbmarketing.fr/#organization", "name": "Les Artisans Bouchers", "url": "https://butcher.sbmarketing.fr/", "logo": "https://butcher.sbmarketing.fr/icon-512.png", "email": "contact@sbmarketing.fr", "parentOrganization": {"@type": "Organization", "name": "SB Marketing", "url": "https://www.sbmarketing.fr/"}}, {"@type": "WebSite", "@id": "https://butcher.sbmarketing.fr/#website", "url": "https://butcher.sbmarketing.fr/", "name": "Les Artisans Bouchers", "inLanguage": "fr-FR", "publisher": {"@id": "https://butcher.sbmarketing.fr/#organization"}, "potentialAction": {"@type": "SearchAction", "target": {"@type": "EntryPoint", "urlTemplate": "https://butcher.sbmarketing.fr/boucheries/?q={search_term_string}"}, "query-input": "required name=search_term_string"}}, {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": "Comment trouver une bonne boucherie près de chez moi ?", "acceptedAnswer": {"@type": "Answer", "text": "Choisissez votre ville (Nice, Le Mans) ou tapez votre code postal : l’annuaire Les Artisans Bouchers affiche les boucheries artisanales du secteur avec leurs horaires, spécialités, produits et offres du moment."}}, {"@type": "Question", "name": "Où trouver une boucherie halal à Nice ?", "acceptedAnswer": {"@type": "Answer", "text": "La page Boucheries halal à Nice regroupe les boucheries halal publiées, avec leurs certifications (AVS, Halal Correct…), adresses, horaires et coordonnées."}}, {"@type": "Question", "name": "Les informations des boucheries sont-elles à jour ?", "acceptedAnswer": {"@type": "Answer", "text": "Chaque fiche est complétée et mise à jour par l’équipe Les Artisans Bouchers avec la boucherie concernée : horaires, produits, promotions et réseaux sociaux."}}, {"@type": "Question", "name": "Je suis artisan boucher, comment apparaître sur le site ?", "acceptedAnswer": {"@type": "Answer", "text": "Cliquez sur « Je suis boucher » pour créer votre espace. Vous y gérez votre fiche, votre carte de fidélité digitale, votre catalogue et vos statistiques."}}]}]}</script>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap"
      rel="stylesheet"
    />
    <link rel="stylesheet" href="/assets/css/style.css?v=20261202-2" />
    <script src="/assets/js/supabase-config.js?v=4"></script>
    <script defer src="/assets/js/app.js?v=20261202-2"></script>
  </head>
  <body>
    <a class="skip" href="#contenu">Aller au contenu</a>
    <header class="topbar">
      <div class="shell nav-wrap">
        <a class="logo" href="/" aria-label="Les Artisans Bouchers, accueil"
          ><span>Les Artisans <b>Bouchers</b></span></a
        >
        <nav aria-label="Navigation principale">
          <a href="#decouvrir">Découvrir</a><a href="#boucheries">Boucheries</a
          ><a href="#offres">Offres</a>
        </nav>
        <div class="nav-actions">
          <form class="header-search" action="/boucheries/" method="get" role="search" data-search
            ><label class="sr-only" for="header-q">Rechercher une boucherie</label
            ><input id="header-q" name="q" type="search" placeholder="Boucherie, ville, code postal…" autocomplete="off" data-search-input
            /><div class="search-suggest" data-search-suggest hidden></div></form
          ><a class="login-link" href="auth/">Connexion</a
          ><a class="join-button" href="auth/?mode=register">Je suis boucher</a
          ><button
            class="menu-button"
            type="button"
            aria-label="Ouvrir le menu"
            aria-expanded="false"
          >
            <i></i><i></i>
          </button>
        </div>
      </div>
      <nav class="mobile-nav">
        <a href="#decouvrir">Découvrir</a><a href="#boucheries">Boucheries</a
        ><a href="#offres">Offres</a
        ><a href="auth/">Connexion</a
        ><a href="auth/?mode=register">Je suis boucher</a>
      </nav>
    </header>
    <main id="contenu">
      <section class="search-hero shell">
        <h1>Trouvez votre boucherie artisanale près de chez vous</h1>
        <form class="main-search" id="search-form" role="search" action="/boucheries/" method="get" data-search>
          <span class="search-icon" aria-hidden="true"></span
          ><label class="sr-only" for="search-input"
            >Rechercher une boucherie, un produit ou une ville</label
          ><input
            id="search-input"
            name="q"
            type="search"
            placeholder="Nom de boucherie, ville, code postal, spécialité…"
            autocomplete="off"
            data-search-input
          /><button>Rechercher</button
          ><div class="search-suggest" data-search-suggest hidden></div>
        </form>
        <p class="search-hint"><?= count($shops) ?> boucheries · <?= count($cityList) ?> villes : <?php foreach ($cityList as $cs => $c): ?><a href="/boucheries/<?= esc($cs) ?>"><?= esc($c['name']) ?></a><?php endforeach; ?></p>      </section>
      <section class="shell spotlight" id="decouvrir">
        <div class="spotlight-media">
          <div class="spot-main">
            <img
              src="/assets/images/loyalty-purchase-v2-960.webp"
              alt="Un boucher souriant sert une cliente au comptoir"
              width="960" height="720" fetchpriority="high"
            />
          </div>
          <div class="spot-small">
            <img
              src="/assets/images/etal-1200.webp"
              alt="Étal d’une boucherie artisanale"
              width="1200" height="675" loading="lazy"
            /><img
              src="/assets/images/loyalty-qr-scan-600.webp"
              alt="Vitrine de viandes fraîches d’une boucherie artisanale"
              width="600" height="450" loading="lazy"
            />
          </div>
        </div>
        <div class="spotlight-copy">
          <span class="spot-label">Sélection locale</span>
          <h2>Le meilleur de votre ville, au même endroit.</h2>
          <p>
            Artisans passionnés, produits de qualité et bonnes affaires près de
            chez vous.
          </p>
          <a href="#boucheries">Découvrir les adresses</a>
        </div>
      </section>
      <section class="section shell category-section">
        <div class="section-title">
          <h2>Trouvez selon vos envies</h2>
          <p>Chaque tradition, chaque spécialité, une bonne adresse.</p>
        </div>
        <div class="category-cards">
          <a class="category-card" data-category="Halal" data-cat="boucherie-halal" href="/boucheries/?categorie=boucherie-halal">
            <img src="/assets/images/loyalty-purchase-v2-600.webp" alt="Boucherie halal" width="600" height="450" loading="lazy" /><strong
              >Boucheries halal</strong
            ></a
          ><a class="category-card" data-category="Traditionnelle" data-cat="boucherie-traditionnelle" href="/boucheries/?categorie=boucherie-traditionnelle">
            <img src="/assets/images/loyalty-points-600.webp" alt="Boucherie traditionnelle" width="600" height="450" loading="lazy" /><strong
              >Traditionnelles</strong
            ></a
          ><a class="category-card" data-category="Charcuterie" data-cat="charcuterie" href="/boucheries/?categorie=charcuterie">
            <img src="/assets/images/etal-1200.webp" alt="Charcuterie artisanale" width="1200" height="675" loading="lazy" /><strong
              >Charcuteries</strong
            ></a
          ><a class="category-card" data-category="Volailles" data-cat="volailles" href="/boucheries/?categorie=volailles">
            <img src="/assets/images/loyalty-qr-scan-600.webp" alt="Volailles chez le boucher" width="600" height="450" loading="lazy" /><strong
              >Volailles</strong
            >
          </a>
        </div>
      </section>
      <section class="section shell" id="boucheries">
        <div class="section-title row-title">
          <div>
            <h2>Trouvez une boucherie dans votre ville</h2>
            <p>Toutes les boucheries artisanales référencées, ville par ville.</p>
          </div>
          <a class="text-action" href="/boucheries/">Voir l’annuaire</a>
        </div>
        <div class="city-chips" role="tablist" aria-label="Filtrer par ville">
          <button type="button" class="is-active" data-city-filter="">Toutes <span><?= count($shops) ?></span></button><?php foreach ($cityList as $cs => $c): ?><button type="button" data-city-filter="<?= esc($cs) ?>"><?= esc($c['name']) ?> <span><?= (int) $c['count'] ?></span></button><?php endforeach; ?>
        </div>
        <div class="shop-grid" id="shop-grid">
          <?php foreach ($shops as $shop): $img = $shop['image_url'] ?: '/assets/images/loyalty-points-600.webp'; ?>
          <a class="shop-card" data-city="<?= esc($shop['city_slug']) ?>" href="/boucheries/<?= esc($shop['city_slug']) ?>/<?= esc($shop['slug']) ?>">
            <span class="shop-photo"><img src="<?= esc($img) ?>" alt="<?= esc($shop['business_name'] . ', boucherie à ' . $shop['city']) ?>" loading="lazy" width="600" height="450"><?php if (!empty($shop['logo_url'])): ?><img class="shop-logo" src="<?= esc($shop['logo_url']) ?>" alt="" loading="lazy" width="56" height="56"><?php endif; ?></span>
            <span class="tag"><?= esc($shop['category']) ?></span>
            <h3><?= esc($shop['business_name']) ?></h3>
            <p><?= esc($shop['address']) ?><br><?= esc($shop['postal_code']) ?> <?= esc($shop['city']) ?></p>
            <?php if (!empty($shop['phone'])): ?><small><?= esc($shop['phone']) ?></small><?php endif; ?>
          </a>
          <?php endforeach; ?>
          <?php if (!$shops): ?><div class="empty-state">Aucune boucherie publiée pour le moment.</div><?php endif; ?>
        </div>
        <div class="city-grid" id="city-grid">
          <?php foreach ($cityList as $cs => $c): ?><a class="city-card" href="/boucheries/<?= esc($cs) ?>"><img src="/assets/images/<?= $cs === array_key_first($cityList) ? 'loyalty-points-600.webp' : 'artisan-1200.webp' ?>" alt="Boucheries à <?= esc($c['name']) ?>" loading="lazy" width="600" height="450"><strong><?= esc($c['name']) ?></strong><small><?= (int) $c['count'] ?> boucherie<?= $c['count'] > 1 ? 's' : '' ?></small></a><?php endforeach; ?>
        </div>
      </section>
      <section class="section section-soft">
        <div class="shell">
          <div class="section-title">
            <h2>Produits populaires près de vous</h2>
            <p>
              Découvrez ce que proposent les artisans bouchers près de chez vous.
            </p>
          </div>
          <div class="listing-row product-row" id="product-grid">
            <?php foreach ($products as $p): ?><a class="listing-card" href="<?= esc($p['url']) ?>"><div class="listing-image"><img src="<?= esc(!empty($p['image_url']) ? $p['image_url'] : '/assets/images/etal-1200.webp') ?>" alt="<?= esc($p['name']) ?>" loading="lazy" width="600" height="450"></div><h3><?= esc($p['name']) ?></h3><p><?= esc($p['description'] ?? '') ?><?= !empty($p['price']) ? ' · ' . esc(euro($p['price'])) : '' ?></p><small><?= esc($p['shop']) ?> · <?= esc($p['city']) ?></small></a><?php endforeach; ?>
            <?php if (!$products): ?><div class="empty-state">Les produits des boucheries apparaîtront ici.</div><?php endif; ?>
          </div>
        </div>
      </section>
      <section class="section shell" id="offres">
        <div class="section-title">
          <h2>Les offres du moment</h2>
          <p>
            Des bons plans proposés par les boucheries référencées.
          </p>
        </div>
        <div class="offer-row" id="offer-grid">
          <?php foreach ($offers as $o): ?><a class="offer-card" href="<?= esc($o['url']) ?>"><small><?= esc($o['shop']) ?> · <?= esc($o['city']) ?></small><strong><?= !empty($o['price']) ? esc(euro($o['price'])) : 'Offre' ?></strong><h3><?= esc($o['title']) ?></h3><p><?= esc($o['description'] ?? '') ?></p></a><?php endforeach; ?>
          <?php if (!$offers): ?><div class="empty-state">Aucune promotion en cours pour le moment.</div><?php endif; ?>
        </div>
      </section>
      <section class="editorial shell">
        <div class="editorial-copy">
          <span>Le guide du bon goût</span>
          <h2>Bien choisir sa viande chez l’artisan.</h2>
          <p>
            Origine, maturation, morceau et cuisson&nbsp;: votre boucher est
            votre meilleur conseiller.
          </p>
          <a href="#boucheries">Trouver mon artisan</a>
        </div>
        <img
          src="/assets/images/artisan-1200.webp"
          alt="Boucher traditionnel à son travail"
          width="1200" height="675" loading="lazy"
        />
      </section>
      <section class="section shell seo-faq" id="faq">
        <div class="section-title">
          <h2>Trouver une boucherie artisanale près de chez vous</h2>
          <p>Les Artisans Bouchers référence les boucheries de quartier à <a href="/boucheries/nice">Nice</a> et au <a href="/boucheries/le-mans">Mans</a> : boucheries halal, boucheries traditionnelles, charcuteries et volaillers. Chaque fiche présente les horaires, les spécialités, les produits et les offres du moment, pour choisir la bonne adresse en quelques secondes.</p>
        </div>
        <div class="faq-list">
          <details><summary>Comment trouver une bonne boucherie près de chez moi&nbsp;?</summary><p>Choisissez votre ville (Nice, Le Mans) ou tapez votre code postal : l’annuaire Les Artisans Bouchers affiche les boucheries artisanales du secteur avec leurs horaires, spécialités, produits et offres du moment.</p></details>
          <details><summary>Où trouver une boucherie halal à Nice&nbsp;?</summary><p>La page <a href="/boucheries/nice/boucherie-halal">Boucheries halal à Nice</a> regroupe les boucheries halal publiées, avec leurs certifications (AVS, Halal Correct…), adresses, horaires et coordonnées.</p></details>
          <details><summary>Les informations des boucheries sont-elles à jour&nbsp;?</summary><p>Chaque fiche est complétée et mise à jour par l’équipe Les Artisans Bouchers avec la boucherie concernée : horaires, produits, promotions et réseaux sociaux.</p></details>
          <details><summary>Je suis artisan boucher, comment apparaître sur le site&nbsp;?</summary><p>Cliquez sur « <a href="/auth/?mode=register">Je suis boucher</a> » pour créer votre espace. Vous y gérez votre fiche, votre carte de fidélité digitale, votre catalogue et vos statistiques.</p></details>
        </div>
      </section>
      <section class="pro-banner shell">
        <div>
          <span>Vous êtes artisan boucher&nbsp;?</span>
          <h2>Faites découvrir votre savoir-faire à toute votre ville.</h2>
          <p>
            Présentez votre boutique, vos produits et vos offres à de nouveaux
            clients.
          </p>
          <a href="auth/?mode=register">Rejoindre la plateforme</a>
        </div>
        <img
          src="/assets/images/produits-1200.webp"
          alt="Étal d’un artisan boucher"
          width="1200" height="800" loading="lazy"
        />
      </section>
    </main>
    <footer>
      <div class="shell footer-top">
        <div>
          <a class="logo footer-logo" href="/"
            ><span>Les Artisans <b>Bouchers</b></span></a
          >
          <p>Le guide des artisans bouchers près de chez vous.</p>
        </div>
        <div>
          <h3>Villes</h3>
          <a href="/boucheries/nice">Boucheries à Nice</a><a href="/boucheries/nice/boucherie-halal">Boucheries halal à Nice</a><a href="/boucheries/le-mans">Boucheries au Mans</a><a href="/boucheries/le-mans/boucherie-halal">Boucheries halal au Mans</a><a href="/boucheries/">Tout l’annuaire</a>
        </div>
        <div>
          <h3>Professionnels</h3>
          <a href="/auth/?mode=register">Créer mon espace</a><a href="/auth/">Se connecter</a><a href="https://www.sbmarketing.fr/marketing-boucherie/">Marketing pour boucheries</a>
        </div>
        <div>
          <h3>Informations</h3>
          <a href="#faq">Questions fréquentes</a><a href="https://www.sbmarketing.fr/politique-de-confidentialite/">Confidentialité</a><a href="mailto:contact@sbmarketing.fr">Contact</a>
        </div>
      </div>
      <div class="shell footer-bottom">
        <span>© <span id="year"></span> Les Artisans Bouchers</span
        ><span>Un projet SB Marketing</span>
      </div>
    </footer>
    <div class="toast" id="toast" role="status" aria-live="polite"></div>
    <script>window.SEARCH_INDEX=<?= json_encode($searchIndex, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?>;</script>
  </body>
</html>
