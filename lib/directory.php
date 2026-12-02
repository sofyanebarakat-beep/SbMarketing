<?php
declare(strict_types=1);

const SITE_URL = 'https://butcher.sbmarketing.fr';
const SUPABASE_URL = 'https://juoyoqcmpqkcwsdtanhv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN';

function cities_config(): array {
    static $cities;
    if ($cities === null) {
        $json = file_get_contents(__DIR__ . '/../config/cities.json');
        $cities = json_decode($json ?: '{}', true, 512, JSON_THROW_ON_ERROR);
        // Every city that has a published butcher gets its pages, even if it is not in cities.json.
        foreach (directory_data() as $shop) {
            $slug = (string) ($shop['city_slug'] ?? '');
            if ($slug === '') continue;
            if (!isset($cities[$slug])) {
                $name = (string) ($shop['city'] ?? $slug);
                $cities[$slug] = [
                    'name' => $name,
                    'preposition' => 'à ' . $name,
                    'postal_codes' => [],
                    'intro' => 'Retrouvez les artisans bouchers publiés à ' . $name . ', leurs spécialités, horaires, produits et offres en cours.',
                    'areas' => $name . ' et ses environs.',
                ];
            }
            $code = (string) ($shop['postal_code'] ?? '');
            if ($code !== '' && !in_array($code, $cities[$slug]['postal_codes'], true)) $cities[$slug]['postal_codes'][] = $code;
        }
    }
    return $cities;
}

function esc(?string $value): string { return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function canonical(string $path = '/'): string { return SITE_URL . ($path === '/' ? '/' : '/' . ltrim($path, '/')); }
function is_postal(string $value): bool { return preg_match('/^\d{5}$/', $value) === 1; }

function supabase_rpc(array $params = []): array {
    $url = SUPABASE_URL . '/rest/v1/rpc/get_public_butcher_directory';
    $payload = json_encode($params, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    $headers = [
        'apikey: ' . SUPABASE_KEY,
        'Authorization: Bearer ' . SUPABASE_KEY,
        'Content-Type: application/json',
        'Accept: application/json'
    ];
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $payload, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8]);
        $body = curl_exec($ch); $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    } else {
        $context = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $payload, 'timeout' => 8, 'ignore_errors' => true]]);
        $body = @file_get_contents($url, false, $context); $status = $body === false ? 500 : 200;
    }
    if ($status < 200 || $status >= 300 || !is_string($body)) return [];
    $decoded = json_decode($body, true);
    return is_array($decoded) ? $decoded : [];
}

function supabase_call(string $fn, array $params = []) {
    $ch = curl_init(SUPABASE_URL . '/rest/v1/rpc/' . $fn);
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => ['apikey: ' . SUPABASE_KEY, 'Authorization: Bearer ' . SUPABASE_KEY, 'Content-Type: application/json', 'Accept: application/json'],
        CURLOPT_POSTFIELDS => json_encode($params, JSON_UNESCAPED_UNICODE)]);
    $body = curl_exec($ch); $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    if ($status < 200 || $status >= 300 || !is_string($body)) return null;
    return json_decode($body, true);
}

function directory_data(?string $city = null, ?string $postal = null, ?string $butcher = null): array {
    static $all = null;
    if ($city === null && $postal === null && $butcher === null && $all !== null) return $all;
    $records = supabase_rpc(['p_city_slug' => $city, 'p_postal_code' => $postal, 'p_butcher_slug' => $butcher]);
    $file = __DIR__ . '/../config/featured-businesses.json';
    $featured = is_file($file) ? json_decode((string) file_get_contents($file), true) : [];
    $known = array_column($records, 'slug');
    foreach (is_array($featured) ? $featured : [] as $business) {
        if (in_array($business['slug'] ?? '', $known, true)) continue;
        if ($city !== null && ($business['city_slug'] ?? '') !== $city) continue;
        if ($postal !== null && ($business['postal_code'] ?? '') !== $postal) continue;
        if ($butcher !== null && ($business['slug'] ?? '') !== $butcher) continue;
        $records[] = $business;
    }
    usort($records, static fn(array $a, array $b): int => strcmp((string) ($a['business_name'] ?? ''), (string) ($b['business_name'] ?? '')));
    if ($city === null && $postal === null && $butcher === null) $all = $records;
    return $records;
}

function org_schema(): array {
    return ['@type' => 'Organization', '@id' => SITE_URL . '/#organization', 'name' => 'Les Artisans Bouchers', 'url' => SITE_URL . '/', 'email' => 'contact@sbmarketing.fr'];
}

function json_ld(array $data): string {
    return '<script type="application/ld+json">' . json_encode(['@context' => 'https://schema.org', '@graph' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . '</script>';
}

const CATEGORY_PAGES = [
    'boucherie-halal' => ['label' => 'Boucherie halal', 'plural' => 'boucheries halal', 'match' => ['halal']],
    'boucherie-traditionnelle' => ['label' => 'Boucherie traditionnelle', 'plural' => 'boucheries traditionnelles', 'match' => ['traditionnelle']],
    'charcuterie' => ['label' => 'Charcuterie', 'plural' => 'charcuteries', 'match' => ['charcuterie']],
    'volailles' => ['label' => 'Volailles', 'plural' => 'volaillers et boucheries volailles', 'match' => ['volaille']],
];
function category_matches(array $shop, string $slug): bool {
    $hay = mb_strtolower(implode(' ', array_merge([(string) ($shop['category'] ?? '')], (array) ($shop['certifications'] ?? []), (array) ($shop['specialties'] ?? []))));
    foreach (CATEGORY_PAGES[$slug]['match'] as $needle) if (str_contains($hay, $needle)) return true;
    return false;
}

function search_norm(string $v): string {
    $v = mb_strtolower($v);
    $v = strtr($v, ['à' => 'a', 'â' => 'a', 'ä' => 'a', 'á' => 'a', 'ç' => 'c', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e', 'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ö' => 'o', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ÿ' => 'y', 'œ' => 'oe']);
    return trim((string) preg_replace('/[^a-z0-9]+/', ' ', $v));
}
function shop_matches(array $shop, string $query): bool {
    $hay = search_norm(implode(' ', array_merge([
        $shop['business_name'] ?? '', $shop['city'] ?? '', $shop['postal_code'] ?? '', $shop['address'] ?? '', $shop['category'] ?? '',
    ], (array) ($shop['specialties'] ?? []), (array) ($shop['services'] ?? []), (array) ($shop['certifications'] ?? []))));
    foreach (explode(' ', search_norm($query)) as $word) if ($word !== '' && !str_contains($hay, $word)) return false;
    return true;
}

/** Only photos uploaded by butchers are shown — never the bundled stock/AI pictures. */
function real_img(?string $u): ?string { return ($u && !str_contains($u, '/assets/images/')) ? $u : null; }
