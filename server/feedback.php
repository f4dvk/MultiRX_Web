<?php
// Messages des utilisateurs de MultiRX Web (bug, demande d'évolution), pour
// un serveur Apache + PHP : le formulaire de l'onglet Aide poste ici, et le
// message part par e-mail à l'adresse écrite dans feedback_to.txt, à côté de
// ce script (une ligne, l'adresse seule ; ce fichier ne va pas dans le dépôt).
// Chaque message est aussi ajouté à feedback.log, au cas où le courrier
// n'arriverait pas.
//
//   POST feedback.php   corps JSON { kind, radio, version, text, name, contact, web }
//                       -> { "ok": true } ou { "error": "..." }
//   POST feedback.php   corps JSON { reply, name, text, web } : un commentaire sous
//                       le message d'identifiant reply. Un courrier part aussi.
//   GET  feedback.php   -> { "items": [ { id, day, kind, radio, version, name, text,
//                       lang, state, replies: [ { c, day, name, text, lang } ] } ] }
//                       (lang : la langue de la page de l'auteur, pour la traduction
//                       faite par le navigateur du lecteur)
//                       les 60 derniers messages, visibles de tous sur la page,
//                       avec le pseudo choisi par chacun : jamais l'indicatif ni
//                       l'adresse de réponse, qui ne sont que dans le courrier et
//                       dans feedback.log.
//   GET  feedback.php?id=..&do=..&sig=..   les liens du courrier : masquer un
//                       message (hide), le remontrer (new), le marquer pris en
//                       compte (seen) ou fait (done) ; do=cdel&c=.. retire un
//                       commentaire. Signés par une clé tirée au premier message,
//                       dans feedback_secret.txt.
//
// Accepté seulement depuis la page du site (en-tête Origin), 4000 caractères
// au plus (1500 pour un commentaire), et pas plus de 5 messages ou commentaires
// par heure et par adresse IP (l'adresse
// n'est gardée que sous forme d'empreinte, dans feedback_rate.json, une heure).

$ORIGINS = ['https://f4dvk.github.io'];
$KINDS   = ['bug' => 'Bug', 'idee' => 'Évolution', 'autre' => 'Autre'];
$RADIOS  = ['rt950' => 'RT-950', 'rd55' => 'RD-55', 'rm08' => 'RM-08', 'site' => 'Site'];
$PER_HOUR = 5;
$MAX_REPLIES = 40;                  // par message

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$site = in_array($origin, $ORIGINS, true);
header('Content-Type: application/json');
header('Cache-Control: no-store');
$local = preg_match('#^http://localhost(:\d+)?$#', $origin) === 1;
header('Access-Control-Allow-Origin: ' . ($site || $local ? $origin : $ORIGINS[0]));
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Vary: Origin');

function done($code, $body) { http_response_code($code); echo $body; exit; }
// une ligne sans retour ni caractère de commande : rien ne s'ajoute aux en-têtes du courrier
// longueur et début d'un texte UTF-8, sans l'extension mbstring
function ulen($s) { return preg_match_all('/./us', $s); }
function ucut($s, $max) { return preg_match('/^.{0,' . $max . '}/us', $s, $m) ? $m[0] : ''; }
function line($s, $max) { return ucut(trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string) $s)), $max); }

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') done(204, '');

$STORE = __DIR__ . '/feedback.json';
$STATES = ['new', 'seen', 'done', 'hide'];
// la liste, lue ou changée sous verrou ; $change reçoit la liste et rend la nouvelle (ou null)
function store($file, $change = null) {
    $f = @fopen($file, 'c+');
    if (!$f) done(500, '{"error":"store"}');
    flock($f, $change ? LOCK_EX : LOCK_SH);
    $items = json_decode(stream_get_contents($f), true);
    if (!is_array($items)) $items = [];
    if ($change) {
        $new = $change($items);
        if (is_array($new)) {
            $items = $new;
            ftruncate($f, 0); rewind($f);
            fwrite($f, json_encode($items, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); fflush($f);
        }
    }
    flock($f, LOCK_UN); fclose($f);
    return $items;
}
function secret() {
    $file = __DIR__ . '/feedback_secret.txt';
    $k = trim((string) @file_get_contents($file));
    if (strlen($k) < 32) { $k = bin2hex(random_bytes(24)); @file_put_contents($file, $k, LOCK_EX); }
    return $k;
}
function sig($id, $do) { return substr(hash_hmac('sha256', "$id/$do", secret()), 0, 32); }

if ($method === 'GET' && isset($_GET['do'])) {
    // lien du courrier
    header('Content-Type: text/plain; charset=UTF-8');
    $id = (string) ($_GET['id'] ?? ''); $do = (string) $_GET['do'];
    if ($do === 'cdel') {
        // retirer un commentaire
        $c = (string) ($_GET['c'] ?? '');
        if (!preg_match('/^[0-9a-f]{12}$/', $id) || !preg_match('/^[0-9a-f]{8}$/', $c)
            || !hash_equals(sig($id, "cdel/$c"), (string) ($_GET['sig'] ?? ''))) done(403, 'Lien refusé.');
        $found = false;
        store($STORE, function ($items) use ($id, $c, &$found) {
            foreach ($items as &$it) {
                if ($it['id'] !== $id || empty($it['replies'])) continue;
                $n = count($it['replies']);
                $it['replies'] = array_values(array_filter($it['replies'], fn($r) => ($r['c'] ?? '') !== $c));
                if (count($it['replies']) < $n) $found = true;
            }
            return $items;
        });
        done($found ? 200 : 404, $found ? "Commentaire $c retiré." : 'Commentaire introuvable.');
    }
    if (!preg_match('/^[0-9a-f]{12}$/', $id) || !in_array($do, $STATES, true)
        || !hash_equals(sig($id, $do), (string) ($_GET['sig'] ?? ''))) done(403, 'Lien refusé.');
    $found = false;
    store($STORE, function ($items) use ($id, $do, &$found) {
        foreach ($items as &$it) if ($it['id'] === $id) { $it['state'] = $do; $found = true; }
        return $items;
    });
    done($found ? 200 : 404, $found ? "Message $id : $do." : 'Message introuvable.');
}
if ($method === 'GET') {
    $out = [];
    foreach (array_reverse(store($STORE)) as $it) {
        if (($it['state'] ?? 'new') === 'hide') continue;
        $out[] = $it;
        if (count($out) >= 60) break;
    }
    done(200, json_encode(['items' => $out], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}
if ($method !== 'POST') done(405, '{"error":"method"}');
if (!$site) done(403, '{"error":"origin"}');

$in = json_decode(file_get_contents('php://input', false, null, 0, 20000), true);
if (!is_array($in)) done(400, '{"error":"body"}');
if (($in['web'] ?? '') !== '') done(200, '{"ok":true}');          // champ caché : rempli par un robot
$reply = isset($in['reply']) ? (string) $in['reply'] : null;        // un commentaire sous ce message
$kind  = $in['kind'] ?? '';
$radio = $in['radio'] ?? '';
if ($reply !== null) { if (!preg_match('/^[0-9a-f]{12}$/', $reply)) done(400, '{"error":"field"}'); }
else if (!isset($KINDS[$kind]) || !isset($RADIOS[$radio])) done(400, '{"error":"field"}');
$text = trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u', ' ', (string) ($in['text'] ?? '')));
if (ulen($text) < ($reply !== null ? 2 : 10)) done(400, '{"error":"short"}');
if (ulen($text) > ($reply !== null ? 1500 : 4000)) done(400, '{"error":"long"}');
// le pseudo, affiché avec le message : il permet de suivre qui dit quoi
$name = line($in['name'] ?? '', 30);
if (ulen($name) < 2) done(400, '{"error":"name"}');
$version = line($in['version'] ?? '', 60);
$contact = line($in['contact'] ?? '', 120);
$lang    = (($in['lang'] ?? '') === 'en') ? 'en' : 'fr';
if ($reply !== null) {
    // le message doit exister, être affiché, et avoir encore de la place
    $ok = false;
    foreach (store($STORE) as $it)
        if ($it['id'] === $reply && ($it['state'] ?? 'new') !== 'hide' && count($it['replies'] ?? []) < $MAX_REPLIES) $ok = true;
    if (!$ok) done(404, '{"error":"gone"}');
}

// débit : 5 par heure et par adresse
$now = time();
$who = substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . __FILE__), 0, 16);
$f = @fopen(__DIR__ . '/feedback_rate.json', 'c+');
if (!$f) done(500, '{"error":"store"}');
flock($f, LOCK_EX);
$rate = json_decode(stream_get_contents($f), true);
if (!is_array($rate)) $rate = [];
foreach ($rate as $k => $times) {
    $rate[$k] = array_values(array_filter($times, fn($t) => $t > $now - 3600));
    if (!$rate[$k]) unset($rate[$k]);
}
$busy = count($rate[$who] ?? []) >= $PER_HOUR;
if (!$busy) $rate[$who][] = $now;
ftruncate($f, 0); rewind($f); fwrite($f, json_encode($rate)); fflush($f);
flock($f, LOCK_UN); fclose($f);
if ($busy) done(429, '{"error":"rate"}');

$me = (empty($_SERVER['HTTPS']) ? 'http' : 'https') . '://' . ($_SERVER['HTTP_HOST'] ?? '') . strtok($_SERVER['REQUEST_URI'] ?? '', '?');
$to = trim((string) @file_get_contents(__DIR__ . '/feedback_to.txt'));
$headers = "MIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit";

if ($reply !== null) {
    // ---- un commentaire : ajouté au message, puis le courrier
    $c = bin2hex(random_bytes(4));
    $about = null;
    store($STORE, function ($items) use ($reply, $c, $name, $text, $lang, $MAX_REPLIES, &$about) {
        foreach ($items as &$it) {
            if ($it['id'] !== $reply || ($it['state'] ?? 'new') === 'hide') continue;
            if (count($it['replies'] ?? []) >= $MAX_REPLIES) continue;
            $it['replies'][] = ['c' => $c, 'day' => gmdate('Y-m-d'), 'name' => $name, 'text' => $text, 'lang' => $lang];
            $about = $it;
        }
        return $about ? $items : null;
    });
    if (!$about) done(404, '{"error":"gone"}');
    $body = "Commentaire de : $name\nLangue de la page : $lang\n\n$text\n\n"
          . "-- Sous le message ({$KINDS[$about['kind']]}, {$RADIOS[$about['radio']]}"
          . (($about['name'] ?? '') !== '' ? ", de {$about['name']}" : '') . ", {$about['day']}) :\n"
          . ucut($about['text'], 600) . "\n";
    @file_put_contents(__DIR__ . '/feedback.log', '--- ' . gmdate('Y-m-d H:i') . " UTC\n$body\n", FILE_APPEND | LOCK_EX);
    $body .= "\n-- \nCe commentaire est affiché sur la page, avec son pseudo.\n"
           . "Retirer ce commentaire : $me?id=$reply&do=cdel&c=$c&sig=" . sig($reply, "cdel/$c") . "\n";
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) done(200, '{"ok":true,"mail":false,"why":"config"}');
    $subject = '=?UTF-8?B?' . base64_encode("[MultiRX Web] Commentaire - {$RADIOS[$about['radio']]}") . '?=';
    if (!@mail($to, $subject, $body, $headers)) done(200, '{"ok":true,"mail":false,"why":"mail"}');
    done(200, '{"ok":true}');
}

$body = "Type : {$KINDS[$kind]}\nPoste : {$RADIOS[$radio]}\nVersion : " . ($version ?: '-')
      . "\nPseudo : $name\nRéponse à : " . ($contact ?: '-') . "\nLangue de la page : $lang\n\n$text\n";
@file_put_contents(__DIR__ . '/feedback.log', '--- ' . gmdate('Y-m-d H:i') . " UTC\n$body\n", FILE_APPEND | LOCK_EX);

// la liste publique : le message, sans l'indicatif ni l'adresse de réponse
$id = bin2hex(random_bytes(6));
store($STORE, function ($items) use ($id, $kind, $radio, $version, $name, $text, $lang) {
    $items[] = ['id' => $id, 'day' => gmdate('Y-m-d'), 'kind' => $kind, 'radio' => $radio,
                'version' => $version, 'name' => $name, 'text' => $text, 'lang' => $lang, 'state' => 'new'];
    return array_slice($items, -500);
});
$body .= "\n-- \nCe message est affiché sur la page, avec son pseudo (sans l'indicatif ni l'adresse de réponse).\n";
foreach (['seen' => 'Marquer « pris en compte »', 'done' => 'Marquer « fait »', 'hide' => 'Masquer', 'new' => 'Remettre à « nouveau »'] as $do => $label)
    $body .= "$label : $me?id=$id&do=$do&sig=" . sig($id, $do) . "\n";

// sans adresse ou sans courrier, le message est quand même gardé et affiché : la page
// ne doit pas inviter à le renvoyer ; "mail": false le dit à qui essaie le script
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) done(200, '{"ok":true,"mail":false,"why":"config"}');
$subject = '=?UTF-8?B?' . base64_encode("[MultiRX Web] {$KINDS[$kind]} - {$RADIOS[$radio]}") . '?=';
if (filter_var($contact, FILTER_VALIDATE_EMAIL)) $headers .= "\r\nReply-To: $contact";
if (!@mail($to, $subject, $body, $headers)) done(200, '{"ok":true,"mail":false,"why":"mail"}');
done(200, '{"ok":true}');
