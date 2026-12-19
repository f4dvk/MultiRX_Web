# Compteur d'utilisation sur son propre serveur

`counter.php` fait le même travail que le Worker de `worker/`, pour un
serveur Apache avec PHP. La page lui annonce les opérations réussies, par
poste ; il ne garde que ces nombres, dans `counts.json` à côté de lui.

## Mise en place

1. Le serveur doit répondre en **https** (la page est en https : un compteur
   en http serait refusé par le navigateur) et exécuter PHP
   (`sudo apt install libapache2-mod-php` sur Ubuntu s'il manque).
2. Créer un dossier du site, par exemple `multirx/`, et y copier `counter.php`.
3. Donner ce dossier à l'utilisateur d'Apache pour qu'il puisse écrire
   `counts.json` : `sudo chown www-data multirx`.
4. Vérifier : ouvrir `https://<serveur>/multirx/counter.php`, qui doit
   afficher `{"counts":{}}`.
5. Mettre cette adresse dans `COUNTER`, fichier `js/count.js`, et publier.

Lire les nombres : ouvrir cette même adresse. Remettre à zéro : supprimer
`counts.json`.

Seule la page du site peut ajouter (en-tête Origin), et seulement les clés
connues ; les ajouts simultanés sont sérialisés par un verrou de fichier.
