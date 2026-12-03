<?php
declare(strict_types=1);
header('X-Robots-Tag: noindex, nofollow');

$token = strtolower(trim((string) ($_GET['token'] ?? '')));
$supabaseUrl = 'https://juoyoqcmpqkcwsdtanhv.supabase.co';
$supabaseKey = 'sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN';
$programme = null;

if (preg_match('/^[a-f0-9]{48}$/', $token)) {
    $request = curl_init($supabaseUrl . '/rest/v1/rpc/get_public_loyalty_program');
    curl_setopt_array($request, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => ['apikey: ' . $supabaseKey, 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['p_public_token' => $token], JSON_THROW_ON_ERROR),
    ]);
    $response = curl_exec($request);
    $status = (int) curl_getinfo($request, CURLINFO_HTTP_CODE);
    if ($status === 200 && is_string($response)) {
        $decoded = json_decode($response, true);
        $programme = is_array($decoded) && isset($decoded['business_name']) ? $decoded : null;
    }
}

if (!$programme) {
    http_response_code(404);
    $programme = ['business_name' => 'Carte de fidélité indisponible', 'status' => 'unavailable'];
}

function e(?string $value): string { return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8'); }
$business = (string) $programme['business_name'];
$reward = (string) ($programme['reward_description'] ?? '');
$points = (int) ($programme['points_required'] ?? 0);
$isAvailable = $programme['status'] !== 'unavailable';
?>
<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="robots" content="noindex,follow">
  <meta name="theme-color" content="#981f2f">
  <title><?= e($business) ?> — Carte de fidélité</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/css/fidelite.css?v=3">
  <link rel="stylesheet" href="/assets/css/fidelite-wallet.css?v=1">
</head>
<body data-public-token="<?= e($token) ?>">
  <main class="public-loyalty">
    <header class="brandbar"><a href="../" aria-label="Accueil Butcher"><span>SB</span><b>Butcher</b></a><small>Carte de fidélité digitale</small></header>
    <?php if (!$isAvailable): ?>
      <section class="unavailable"><span>!</span><h1>Cette carte n’est pas disponible</h1><p>Vérifiez le lien ou demandez un nouveau QR code à votre boucherie.</p><a href="../">Retour à l’accueil</a></section>
    <?php else: ?>
      <section class="loyalty-hero">
        <div class="shop-logo"><?php if (!empty($programme['logo_url'])): ?><img src="<?= e($programme['logo_url']) ?>" alt="Logo <?= e($business) ?>"><?php else: ?><span><?= e(mb_strtoupper(mb_substr($business, 0, 2))) ?></span><?php endif; ?></div>
        <p class="eyebrow">Votre boucherie</p><h1><?= e($business) ?></h1><p class="city"><?= e($programme['city'] ?? '') ?></p>
        <article class="digital-card">
          <div><small>Votre fidélité récompensée</small><strong><?= e($business) ?></strong></div>
          <div class="stamps" data-stamps><?php for ($i=1;$i<=$points;$i++): ?><i><?= $i ?></i><?php endfor; ?></div>
          <p><b data-points>0 point</b><span data-progress>Encore <?= $points ?> visite<?= $points > 1 ? 's' : '' ?> avant votre récompense</span></p>
        </article>
        <div class="reward"><span>Récompense</span><h2><?= e($reward) ?></h2><?php if (!empty($programme['terms'])): ?><details><summary>Voir les conditions</summary><p><?= nl2br(e($programme['terms'])) ?></p></details><?php endif; ?></div>
      </section>

      <section class="customer-panel" data-auth-panel>
        <div data-registration>
          <span class="panel-icon">♥</span><h2>Créez votre carte</h2><p>Inscription gratuite en quelques secondes. Aucune application, aucune confirmation par e-mail&nbsp;: votre carte est créée immédiatement.</p>
          <form data-enrolment-form>
            <label>Prénom <input name="first_name" autocomplete="given-name" required maxlength="80" placeholder="Votre prénom"></label>
            <label>Nom <span>facultatif</span><input name="last_name" autocomplete="family-name" maxlength="80" placeholder="Votre nom"></label>
            <label>Adresse e-mail <input name="email" type="email" autocomplete="email" required placeholder="vous@exemple.fr"></label>
            <label>Téléphone <span>facultatif</span><input name="phone" type="tel" autocomplete="tel" maxlength="30" placeholder="06 00 00 00 00"></label>
            <label class="consent"><input name="email_marketing" type="checkbox"> J’accepte de recevoir les offres et actualités par e-mail.</label>
            <label class="consent"><input name="sms_marketing" type="checkbox"> J’accepte de recevoir les offres et actualités par SMS.</label>
            <button type="submit">Créer ma carte de fidélité <span>→</span></button>
            <p class="form-status" data-form-status role="status" aria-live="polite"></p>
          </form>
          <aside><b>Vos données restent protégées.</b><p>Vos informations servent uniquement à créer et gérer votre carte chez <?= e($business) ?>. Votre carte est mémorisée sur ce téléphone&nbsp;: à votre prochaine visite, scannez simplement le QR code. Les consentements marketing sont facultatifs.</p></aside>
        </div>
        <div class="member-view" data-member hidden>
          <span class="success-icon" data-member-icon>✓</span>
          <h2 data-member-title>Votre carte est prête</h2>
          <p data-member-message></p>
          <div class="member-reward" data-member-reward hidden><span>🎁</span><div><b>Récompense disponible</b><small>Présentez cet écran en caisse pour en profiter.</small></div></div>
          <section class="member-wallet" data-member-wallet hidden><b>Gardez votre carte dans votre téléphone</b><p>Vos points et votre récompense restent accessibles depuis votre Wallet.</p><div><button type="button" data-wallet="apple" hidden>▣ Ajouter à Apple Wallet</button><button type="button" data-wallet="google" hidden>▰ Ajouter à Google Wallet</button></div><small data-wallet-status></small></section>
          <p class="member-mail" data-member-mail hidden></p>
          <div class="member-next"><b>À votre prochaine visite</b><p>Rien à installer&nbsp;: scannez le QR code en caisse et votre point est ajouté automatiquement (un point par jour).</p></div>
        </div>
      </section>
      <footer>Programme proposé par <b>Butcher by SB Marketing</b></footer>
    <?php endif; ?>
  </main>
  <?php if ($isAvailable): ?>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <script src="/assets/js/supabase-config.js?v=4"></script>
  <script defer src="/assets/js/fidelite.js?v=4"></script>
  <?php endif; ?>
</body>
</html>
