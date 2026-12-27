// Formulaire « Signaler un bug, demander une évolution » de l'onglet Aide :
// le message est posté à server/feedback.php, qui l'envoie par e-mail et le
// garde pour la liste affichée sous le formulaire (sans l'indicatif ni l'adresse
// de réponse). Il ne contient que ce que l'utilisateur a écrit. Sans adresse
// ici, le formulaire n'apparaît pas.

export const FEEDBACK = 'https://f5zbc.fr/multirx/feedback.php';

/** Envoie le message ; rend null si c'est fait, sinon le code de l'erreur. */
export async function sendFeedback(msg) {
  try {
    const r = await fetch(FEEDBACK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msg) });
    const j = await r.json().catch(() => null);
    return r.ok && j && j.ok ? null : (j && j.error) || 'server';
  } catch { return 'network'; }
}

/** Les messages déjà reçus, le plus récent d'abord ; [] si le serveur ne répond pas. */
export async function listFeedback() {
  try {
    const r = await fetch(FEEDBACK);
    const j = r.ok ? await r.json() : null;
    return (j && Array.isArray(j.items)) ? j.items : [];
  } catch { return []; }
}
