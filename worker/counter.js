// Compteur d'utilisation de MultiRX Web : un Worker Cloudflare et un
// espace KV. Il ne garde que des nombres, un par opération et par poste :
// ni adresse, ni identifiant, ni date.
//
//   GET  /            -> { counts: { "flash/rt950/ok": 12, ... } }
//   POST /?k=<clé>    -> ajoute 1 à cette clé, rend les mêmes nombres
//
// Seules les clés de la liste ci-dessous sont acceptées, et seulement
// depuis la page du site (en-tête Origin).

const ORIGINS = ['https://f4dvk.github.io'];
const RADIOS = ['rt950', 'rd55', 'rm08'];
const KEYS = new Set(['visite', 'appli/telechargement']);
for (const r of RADIOS) {
  for (const k of ['flash/%/ok', 'flash/%/echec', 'liaison/%/cable', 'liaison/%/bluetooth',
    'envoi/%/canaux', 'envoi/%/photo', 'envoi/%/satellites', 'envoi/%/ssb']) KEYS.add(k.replace('%', r));
}
const STORE = 'counts';

function headers(origin) {
  return {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
    const h = headers(allowed ? origin : ORIGINS[0]);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });

    const counts = JSON.parse((await env.COUNTS.get(STORE)) || '{}');
    if (request.method === 'GET') return new Response(JSON.stringify({ counts }), { headers: h });
    if (request.method !== 'POST') return new Response('{"error":"method"}', { status: 405, headers: h });

    // les essais sur l'ordinateur du développeur lisent les nombres sans les changer
    if (!ORIGINS.includes(origin)) return new Response('{"error":"origin"}', { status: 403, headers: h });
    const key = new URL(request.url).searchParams.get('k') || '';
    if (!KEYS.has(key)) return new Response('{"error":"key"}', { status: 400, headers: h });
    counts[key] = (counts[key] || 0) + 1;
    await env.COUNTS.put(STORE, JSON.stringify(counts));
    return new Response(JSON.stringify({ counts }), { headers: h });
  },
};
