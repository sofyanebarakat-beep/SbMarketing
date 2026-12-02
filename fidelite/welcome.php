<?php
declare(strict_types=1);
header('X-Robots-Tag: noindex, nofollow');
/**
 * Sends the loyalty welcome e-mail once per membership.
 * The browser only passes its member token; the address and card data come from Supabase
 * (claim_loyalty_welcome_email returns them a single time), so this endpoint cannot be used
 * to send arbitrary or repeated e-mails.
 */
const SUPABASE_URL = 'https://juoyoqcmpqkcwsdtanhv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Wn1V8FZCZ1C05UdtYopqvA_K5PpKPEN';
const MAIL_FROM = 'contact@sbmarketing.fr';
const SITE = 'https://butcher.sbmarketing.fr';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo '{"sent":false}'; exit; }

$input = json_decode((string) file_get_contents('php://input'), true);
$memberToken = strtolower(trim((string) ($input['member_token'] ?? '')));
if (!preg_match('/^[a-f0-9]{48}$/', $memberToken)) { http_response_code(400); echo '{"sent":false}'; exit; }

$ch = curl_init(SUPABASE_URL . '/rest/v1/rpc/claim_loyalty_welcome_email');
curl_setopt_array($ch, [
    CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8,
    CURLOPT_HTTPHEADER => ['apikey: ' . SUPABASE_KEY, 'Authorization: Bearer ' . SUPABASE_KEY, 'Content-Type: application/json'],
    CURLOPT_POSTFIELDS => json_encode(['p_member_token' => $memberToken]),
]);
$body = curl_exec($ch);
$status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
$card = ($status === 200 && is_string($body)) ? json_decode($body, true) : null;
if (!is_array($card) || empty($card['email']) || !filter_var($card['email'], FILTER_VALIDATE_EMAIL)) { echo '{"sent":false}'; exit; }

function h($v): string { return htmlspecialchars((string) $v, ENT_QUOTES, 'UTF-8'); }

$business = (string) ($card['business_name'] ?? 'Votre boucherie');
$first = (string) ($card['first_name'] ?? '');
$points = max(0, (int) ($card['points_balance'] ?? 0));
$required = max(1, (int) ($card['points_required'] ?? 10));
$rewards = (int) ($card['available_rewards'] ?? 0);
$reward = (string) ($card['reward_description'] ?? '');
$address = trim(implode(', ', array_filter([(string) ($card['address'] ?? ''), trim(($card['postal_code'] ?? '') . ' ' . ($card['city'] ?? ''))])));
$cardUrl = SITE . '/fidelite/' . rawurlencode((string) $card['public_token']) . '?m=' . rawurlencode($memberToken);
$remaining = $required - $points;

// stamp grid: 5 per row
$stamps = '';
for ($i = 0; $i < $required; $i++) {
    if ($i % 5 === 0) $stamps .= ($i ? '</tr>' : '') . '<tr>';
    $on = $i < $points;
    $stamps .= '<td style="padding:5px"><div style="width:34px;height:34px;border-radius:50%;'
        . ($on ? 'background:#ffffff;' : 'border:2px dashed rgba(255,255,255,.55);box-sizing:border-box;')
        . 'text-align:center;line-height:34px;font-size:15px;color:#9f2030;font-weight:700">' . ($on ? '✓' : '') . '</div></td>';
}
$stamps .= '</tr>';

$status = $rewards > 0
    ? 'Une récompense vous attend : ' . h($reward)
    : 'Encore ' . $remaining . ' visite' . ($remaining > 1 ? 's' : '') . ' avant votre récompense';

$html = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Votre carte de fidélité</title></head>'
. '<body style="margin:0;padding:0;background:#f4f1ee;font-family:Helvetica,Arial,sans-serif;color:#1d1d1d">'
. '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ee;padding:28px 12px"><tr><td align="center">'
. '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden">'
// header
. '<tr><td style="padding:30px 32px 8px;text-align:center"><div style="display:inline-block;width:52px;height:52px;border-radius:16px;background:#9f2030;color:#fff;font-size:24px;line-height:52px">🎁</div>'
. '<h1 style="margin:18px 0 6px;font-size:26px;line-height:1.2">Merci ' . h($first) . '&nbsp;!</h1>'
. '<p style="margin:0;font-size:15px;color:#666;line-height:1.5">Votre carte de fidélité <b style="color:#1d1d1d">' . h($business) . '</b> est prête.</p></td></tr>'
// card
. '<tr><td style="padding:22px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#9f2030;background-image:linear-gradient(150deg,#b02638,#6f1420);border-radius:18px">'
. '<tr><td style="padding:22px 22px 6px;color:#fff"><div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;opacity:.75">Carte de fidélité</div>'
. '<div style="font-size:20px;font-weight:700;margin-top:4px">' . h($business) . '</div>'
. ($address ? '<div style="font-size:12px;opacity:.75;margin-top:2px">' . h($address) . '</div>' : '') . '</td></tr>'
. '<tr><td align="center" style="padding:8px 16px"><table role="presentation" cellpadding="0" cellspacing="0">' . $stamps . '</table></td></tr>'
. '<tr><td style="padding:6px 22px 22px;color:#fff"><div style="font-size:22px;font-weight:700">' . $points . ' / ' . $required . ' points</div>'
. '<div style="font-size:13px;opacity:.85;margin-top:2px">' . $status . '</div></td></tr></table></td></tr>'
// reward
. ($reward ? '<tr><td style="padding:0 28px"><div style="background:#f8eef0;border-radius:14px;padding:14px 16px;font-size:14px"><span style="color:#9f2030;font-weight:700">Votre récompense :</span> ' . h($reward) . '</div></td></tr>' : '')
// next time
. '<tr><td style="padding:22px 28px 6px"><h2 style="margin:0 0 10px;font-size:17px">La prochaine fois, c’est encore plus simple</h2>'
. '<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;color:#444;line-height:1.5">'
. '<tr><td style="padding:4px 10px 4px 0;vertical-align:top;color:#9f2030;font-weight:700">✓</td><td style="padding:4px 0">Rien à installer, aucune application.</td></tr>'
. '<tr><td style="padding:4px 10px 4px 0;vertical-align:top;color:#9f2030;font-weight:700">✓</td><td style="padding:4px 0">Scannez simplement le QR code en caisse.</td></tr>'
. '<tr><td style="padding:4px 10px 4px 0;vertical-align:top;color:#9f2030;font-weight:700">✓</td><td style="padding:4px 0">Votre point est ajouté automatiquement (un point par jour).</td></tr></table></td></tr>'
// button
. '<tr><td align="center" style="padding:22px 28px 30px"><a href="' . h($cardUrl) . '" style="display:inline-block;background:#1d1d1d;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:12px">Voir ma carte de fidélité →</a></td></tr>'
. '</table>'
. '<p style="max-width:520px;margin:16px auto 0;font-size:11.5px;color:#8a8a8a;line-height:1.5;text-align:center">Vous recevez cet e-mail car vous venez de créer votre carte de fidélité chez ' . h($business) . '. '
. 'Programme proposé par Les Artisans Bouchers · SB Marketing.</p>'
. '</td></tr></table></body></html>';

$text = "Merci $first !\n\nVotre carte de fidélité $business est prête.\n$points / $required points.\n"
    . ($reward ? "Votre récompense : $reward\n" : '')
    . "\nLa prochaine fois : rien à installer, scannez simplement le QR code en caisse et votre point sera ajouté automatiquement.\n\nVoir ma carte : $cardUrl\n";

$boundary = 'b' . bin2hex(random_bytes(12));
$fromName = '=?UTF-8?B?' . base64_encode($business) . '?=';
$subject = '=?UTF-8?B?' . base64_encode('Bienvenue ' . $first . ' ! Votre carte de fidélité ' . $business) . '?=';
$headers = implode("\r\n", [
    'MIME-Version: 1.0',
    'From: ' . $fromName . ' <' . MAIL_FROM . '>',
    'Reply-To: ' . MAIL_FROM,
    'Content-Type: multipart/alternative; boundary="' . $boundary . '"',
]);
$message = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
    . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html))
    . "--$boundary--";

$sent = @mail($card['email'], $subject, $message, $headers, '-f' . MAIL_FROM);
echo json_encode(['sent' => (bool) $sent]);
