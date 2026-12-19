// Compteur d'utilisation (worker/counter.js) : la page annonce les
// opérations réussies, par poste, et rien d'autre. Sans adresse de compteur,
// ou si le compteur ne répond pas, il ne se passe rien : jamais une
// opération n'attend ni n'échoue à cause de lui.

export const COUNTER = 'https://f5zbc.fr/multirx/counter.php';

let latest = null;
const listeners = [];
const apply = (r) => { if (r && r.counts) { latest = r.counts; listeners.forEach((f) => f(latest)); } };
const call = (url, method) => fetch(url, { method }).then((r) => (r.ok ? r.json() : null)).then(apply).catch(() => {});

export function onCounts(fn) { listeners.push(fn); if (latest) fn(latest); }
export function refresh() { if (COUNTER) call(COUNTER, 'GET'); }
export function count(key) { if (COUNTER) call(`${COUNTER}?k=${encodeURIComponent(key)}`, 'POST'); }

/** Une fois par session du navigateur (visite, lecture des canaux...). */
export function countOnce(key) {
  try {
    if (sessionStorage.getItem('mrx.c.' + key)) return;
    sessionStorage.setItem('mrx.c.' + key, '1');
  } catch { /* stockage refusé : compté à chaque fois */ }
  count(key);
}
