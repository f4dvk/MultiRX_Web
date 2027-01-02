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

Une nouvelle clé (par exemple `appli/telechargement`, les téléchargements de
l'application Android) n'est comptée qu'une fois le script du serveur mis à
jour : `sh deployer_compteur.sh utilisateur@serveur` (les nombres ne sont pas
touchés, l'ancien script reste en `~/counter.php.avant`, hors du site).

# Messages des utilisateurs (bug, demande d'évolution)

`feedback.php` reçoit le formulaire « Signaler un bug, demander une
évolution » de l'onglet Aide, envoie le message par e-mail et le garde dans
`feedback.json` : la page affiche les messages reçus, pour que chacun voie ce
qui est déjà signalé. Chaque message porte le pseudo choisi par son auteur,
et chacun peut le commenter, avec un pseudo lui aussi : un courrier part à
chaque message et à chaque commentaire, avec les liens pour marquer, masquer
ou retirer. L'indicatif ou l'adresse de réponse n'est jamais affiché : il
n'est que dans le courrier.

Mettre à jour le script sur le serveur : `sh deployer_feedback.sh
utilisateur@serveur` (les données ne sont pas touchées, l'ancien script reste
en `~/feedback.php.avant`, hors du site).

## Mise en place

1. Copier `feedback.php` dans le même dossier que `counter.php` (dossier
   où Apache peut écrire).
2. Y créer `feedback_to.txt` : une ligne, l'adresse qui reçoit les messages.
   Ce fichier ne va pas dans le dépôt.
3. Fermer l'accès direct aux fichiers de données, dans le `.htaccess` du
   dossier (ou la configuration du site) :

   ```
   <FilesMatch "^feedback(_to\.txt|_secret\.txt|\.log|\.json|_rate\.json)$">
     Require all denied
   </FilesMatch>
   ```

   Vérifier : `https://<serveur>/multirx/feedback_to.txt` doit répondre 403.
4. Le serveur doit savoir envoyer du courrier avec `mail()` de PHP (un
   `sendmail`, `postfix` ou `msmtp` configuré). `installer_courrier.sh`
   installe et règle `msmtp` sur le compte de l'adresse de `feedback_to.txt` ;
   `essai_mail.sh` envoie un courrier d'essai sans rien poster sur la page ;
   `proteger_feedback.sh` pose le bloc de l'étape 3. Essai à la main :
   `php -r 'var_dump(mail("vous@exemple.fr", "essai", "essai"));'`
   Sans courrier, le message reste dans `feedback.log` et s'affiche quand
   même sur la page ; la réponse du script porte alors `"mail": false`.
5. Vérifier : `https://<serveur>/multirx/feedback.php` doit afficher
   `{"items":[]}`.
6. Mettre cette adresse dans `FEEDBACK`, fichier `js/feedback.js`, et
   publier. Tant qu'elle est vide, le formulaire n'apparaît pas.

## Suivre les messages

Chaque courrier se termine par quatre liens : **pris en compte**, **fait**,
**masquer** (le message disparaît de la page), **remettre à nouveau**. Ils
sont signés par une clé tirée au premier message (`feedback_secret.txt`) :
personne d'autre ne peut changer l'état d'un message. Pour tout effacer,
supprimer `feedback.json`.

Seule la page du site peut poster (en-tête Origin) ; 4000 caractères au plus,
5 messages par heure et par adresse IP (gardée une heure, sous forme
d'empreinte). La page affiche le texte tel quel, jamais comme du HTML.
