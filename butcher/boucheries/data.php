<?php
declare(strict_types=1);
require_once __DIR__ . '/../lib/directory.php';
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: public, max-age=300');
$city = isset($_GET['city']) ? trim((string) $_GET['city']) : null;
if ($city !== null && !isset(cities_config()[$city])) { http_response_code(400); echo '[]'; exit; }
echo json_encode(directory_data($city), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
