<?php
// Compteur d'utilisation de MultiRX Web, pour un serveur Apache + PHP.
// Il ne garde que des nombres, un par opération et par poste, dans le
// fichier counts.json à côté de ce script : ni adresse, ni identifiant,
// ni date.
//
//   GET  counter.php           -> { "counts": { "flash/rt950/ok": 12, ... } }
//   POST counter.php?k=<clé>   -> ajoute 1 à cette clé, rend les mêmes nombres
//
// Seules les clés de la liste ci-dessous sont acceptées, et seulement
// depuis la page du site (en-tête Origin).

$ORIGINS = ['https://f4dvk.github.io'];
$KEYS = ['visite', 'appli/telechargement'];
foreach (['rt950', 'rd55', 'rm08'] as $r) {
    foreach (['flash/%/ok', 'flash/%/echec', 'liaison/%/cable', 'liaison/%/bluetooth',
        'envoi/%/canaux', 'envoi/%/photo', 'envoi/%/satellites', 'envoi/%/ssb'] as $k) {
        $KEYS[] = str_replace('%', $r, $k);
    }
}
$FILE = __DIR__ . '/counts.json';

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$site = in_array($origin, $ORIGINS, true);
$local = preg_match('#^http://localhost(:\d+)?$#', $origin) === 1;
header('Content-Type: application/json');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: ' . ($site || $local ? $origin : $ORIGINS[0]));
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Vary: Origin');

function done($code, $body) { http_response_code($code); echo $body; exit; }

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') done(204, '');
if ($method !== 'GET' && $method !== 'POST') done(405, '{"error":"method"}');

$add = null;
if ($method === 'POST') {
    // les essais sur l'ordinateur du développeur lisent les nombres sans les changer
    if (!$site) done(403, '{"error":"origin"}');
    $add = $_GET['k'] ?? '';
    if (!in_array($add, $KEYS, true)) done(400, '{"error":"key"}');
}

$f = @fopen($FILE, 'c+');
if (!$f) done(500, '{"error":"store"}');
flock($f, $add === null ? LOCK_SH : LOCK_EX);
$counts = json_decode(stream_get_contents($f), true);
if (!is_array($counts)) $counts = [];
if ($add !== null) {
    $counts[$add] = ($counts[$add] ?? 0) + 1;
    ftruncate($f, 0);
    rewind($f);
    fwrite($f, json_encode($counts));
    fflush($f);
}
flock($f, LOCK_UN);
fclose($f);
done(200, json_encode(['counts' => (object) $counts]));
