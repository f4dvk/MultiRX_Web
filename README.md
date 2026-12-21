# MultiRX Web

Page web qui met à jour le firmware des postes **RT-950**, **RD-55** et
**RM-08** et règle ce que l'appli MultiRX Link règle par Bluetooth : canaux
mémoire, photo à émettre en SSTV, table des satellites, patch SSB du
récepteur HF. Rien à installer : un navigateur Chrome, Edge ou Opera suffit.

| | RT-950 | RD-55 | RM-08 |
|---|---|---|---|
| Firmware | câble de programmation (port série) | câble de programmation (port série) | câble USB (HID) |
| Canaux, photo SSTV | Bluetooth | Bluetooth | Bluetooth |
| Satellites, patch SSB | Bluetooth | — | Bluetooth |

## Ce que fait la page

- **Firmware** : propose les fichiers des dernières publications de chaque
  dépôt (la dernière d'office, les deux précédentes au choix), ou un fichier
  de l'ordinateur. Chaque fichier est vérifié avant l'envoi : empreinte
  SHA-256 de la publication, signature du modèle, vecteurs de départ ; un
  fichier d'un autre poste ou une image non chiffrée sont refusés. L'envoi
  passe par le chargeur d'usine du poste, qui n'est jamais réécrit.
- **Canaux** : lecture, ajout, modification, suppression, import et export
  CSV (nom, fréquences, puissance, largeur, modulation, CTCSS, locator).
- **Photo SSTV** : recadrage à la souris, 640 × 496 ou 320 × 256, JPEG de
  base, envoi vérifié par le poste.
- **Satellites** : catalogue des satellites amateurs (éléments de CelesTrak,
  de l'AMSAT et de SatNOGS, fréquences de SatNOGS), choix des satellites,
  envoi de la table.
- **Patch SSB** : cherché dans le fichier de mise à jour d'origine du
  constructeur (`.BTF` ou `.binX`) que l'utilisateur choisit, vérifié par son
  empreinte, envoyé au poste. Le patch appartient à Silicon Labs : il n'est
  ni dans ce dépôt ni sur le site, et le fichier ne quitte pas l'ordinateur.

## D'où viennent les fichiers

Un navigateur ne peut pas télécharger un fichier de publication GitHub ni
interroger SatNOGS depuis une autre page (ces serveurs ne l'autorisent pas).
L'action `.github/workflows/site.yml` les recopie donc à côté de la page à
chaque publication du site, **toutes les heures** et à la demande (« Run
workflow ») :

- `firmware/manifest.json` et les fichiers des trois dernières publications
  de chaque dépôt de `radios.json` ;
- `data/sats.json`, le catalogue des satellites.

Une nouvelle publication d'un firmware apparaît donc sur le site dans
l'heure, sans rien toucher ici ; entre-temps, la page signale qu'elle existe.
Si une source de satellites est en panne, le catalogue précédent est gardé.
GitHub suspend les actions programmées d'un dépôt resté 60 jours sans
activité : un courriel prévient, un clic les relance.

Ajouter un poste : une entrée dans `radios.json` (dépôt, fichiers à
reprendre, fonctions), sa vérification et son flash dans `js/flash.js`.

## Essayer sur son ordinateur

```sh
npm run sync      # recopie les publications et le catalogue (firmware/, data/)
npm test          # protocoles, contre de faux chargeurs et les vrais fichiers
npm run serve     # http://localhost:8950
python3 tests/e2e.py [fichier d'origine]   # l'interface, dans Chrome, contre de faux postes
```

Le port série, l'USB et le Bluetooth ne sont donnés qu'aux pages servies en
HTTPS ou depuis `localhost`.

## Deux langues

La page est écrite en français ; l'anglais vient du dictionnaire `js/en.js`, rangé par texte français. Le choix FR / EN est en haut de la page, il est mémorisé, et un navigateur non francophone arrive en anglais. Un lien peut imposer la langue : `?lang=en` ou `?lang=fr`.

Pour ajouter un texte : dans le code, `L('texte')` ou ``L`Canal ${n}` `` (module `js/i18n.js`) ; dans `index.html`, écrire le texte en français (attribut `data-i18n` sur un bloc qui contient des balises). Puis ajouter sa traduction à `js/en.js` : `npm test` échoue tant qu'un texte n'a pas la sienne. Les notes de version : la note d'une publication porte le français, puis `<!-- en -->` et sa traduction (un trait et un titre « English » autour, pour le lecteur de GitHub) ; `tools/notes.mjs` les sépare. Sans traduction, la page anglaise montre la note française et le dit.

## Organisation

| Fichier | Rôle |
|---|---|
| `js/flash.js` | les trois chargeurs : RD-55 (`.dat`), RT-950 (`.BTF`), RM-08 (`.binX`) |
| `js/proto.js` | trames de la liaison Bluetooth, envoi de fichier avec reprise |
| `js/channels.js` | canaux mémoire, CSV, locator |
| `js/sat.js` | éléments, émetteurs, table du poste (sert aussi à `tools/sync.mjs`) |
| `js/ssb.js` | recherche du patch SSB dans le fichier d'origine |
| `js/web.js` | port série, USB HID et Bluetooth du navigateur |
| `js/app.js` | l'interface |
| `js/i18n.js`, `js/en.js` | choix de la langue, dictionnaire anglais |
| `tools/sync.mjs` | recopie des publications et du catalogue |

## État

Les protocoles sont portés des outils de référence des dépôts de firmware et
de l'appli MultiRX Link, et essayés contre des postes simulés (tests ci-dessus).
Voir les notes de publication pour ce qui a été validé sur les vrais postes.
