# Compteur d'utilisation

Un Worker Cloudflare (`counter.js`) et un espace KV : la page lui annonce les
opérations réussies, par poste, et affiche les nombres (sous le nom de chaque
poste et dans l'onglet Aide). Il ne garde que ces nombres.

Tant que `COUNTER` est vide dans `js/count.js`, la page ne compte rien et
n'appelle personne.

## Mise en place (compte Cloudflare gratuit, une fois)

Depuis le tableau de bord, sans rien installer :

1. **Storage & Databases → KV → Create** : un espace nommé `multirx-counts`.
2. **Workers & Pages → Create → Worker**, nom `multirx-web-counter`, **Deploy**.
3. **Edit code** : remplacer tout le contenu par celui de `counter.js`, **Deploy**.
4. Sur le Worker, **Settings → Bindings → Add → KV namespace** : nom de
   variable `COUNTS`, espace `multirx-counts`.
5. Mettre l'adresse du Worker (`https://multirx-web-counter.<compte>.workers.dev`)
   dans `COUNTER`, fichier `js/count.js`, et publier le site.

Ou en ligne de commande : `npx wrangler kv namespace create COUNTS`, reporter
l'identifiant dans `wrangler.toml`, puis `npx wrangler deploy`.

## Ce qui est compté

`visite`, puis par poste (`rt950`, `rd55`, `rm08`) : `flash/<poste>/ok` et
`/echec`, `liaison/<poste>/cable` et `/bluetooth`, `envoi/<poste>/canaux`,
`/photo`, `/satellites`, `/ssb`. Toute autre clé est refusée, et seule la page
du site peut ajouter (en-tête Origin) ; depuis `localhost`, on lit sans compter.

Lire les nombres : ouvrir l'adresse du Worker dans un navigateur.
Remettre à zéro : supprimer la clé `counts` de l'espace KV.

Limites : ce sont des opérations, pas des personnes ; un bloqueur de publicité
peut les masquer ; l'offre gratuite admet 1 000 ajouts par jour, et deux ajouts
à la même fraction de seconde peuvent n'en compter qu'un.
