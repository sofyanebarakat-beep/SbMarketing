<?php
declare(strict_types=1);
require_once __DIR__ . '/lib/directory.php';
header('Content-Type: application/xml; charset=UTF-8');
$records = directory_data(); $cities = cities_config(); $urls = [[SITE_URL . '/', date('Y-m-d', (int) filemtime(__DIR__ . '/index.html'))]];
foreach ($cities as $slug => $city) {
    $cityRecords = array_values(array_filter($records, static fn(array $r): bool => ($r['city_slug'] ?? '') === $slug));
    if (!$cityRecords) continue;
    $urls[] = [SITE_URL . '/boucheries/' . $slug, date('Y-m-d')];
    foreach ($city['postal_codes'] as $postal) if (array_filter($cityRecords, static fn(array $r): bool => ($r['postal_code'] ?? '') === $postal)) $urls[] = [SITE_URL . '/boucheries/' . $slug . '/' . $postal, date('Y-m-d')];
    foreach (CATEGORY_PAGES as $cs => $cdef) if (array_filter($cityRecords, static fn(array $r): bool => category_matches($r, $cs))) $urls[] = [SITE_URL . '/boucheries/' . $slug . '/' . $cs, date('Y-m-d')];
    foreach ($cityRecords as $record) $urls[] = [SITE_URL . '/boucheries/' . $slug . '/' . $record['slug'], substr((string) ($record['updated_at'] ?? date('c')), 0, 10)];
}
echo '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><?php foreach ($urls as [$loc, $lastmod]): ?><url><loc><?= esc($loc) ?></loc><lastmod><?= esc($lastmod) ?></lastmod></url><?php endforeach; ?></urlset>
