#!/bin/sh
# Met à jour counter.php sur le serveur, sans toucher aux nombres (counts.json) :
# copie le script du dépôt, garde l'ancien dans le dossier personnel du compte,
# en ~/counter.php.avant (hors du site : le web ne le sert pas).
#   usage : sh deployer_compteur.sh utilisateur@serveur [dossier]
# dossier : celui du script sur le serveur (/var/www/html/f5zbc/multirx sinon).
# Le mot de passe SSH puis celui de sudo sont demandés par le serveur.
[ -n "$1" ] || { echo "usage : sh $0 utilisateur@serveur [dossier]"; exit 1; }
DIR="${2:-/var/www/html/f5zbc/multirx}"
SRC="$(dirname "$0")/counter.php"
[ -f "$SRC" ] || { echo "counter.php introuvable à côté de ce script"; exit 1; }
scp "$SRC" "$1:/tmp/counter.php.nouveau" || exit 1
ssh -t "$1" "php -l /tmp/counter.php.nouveau \
  && cp '$DIR/counter.php' ~/counter.php.avant \
  && sudo cp --no-preserve=mode,ownership /tmp/counter.php.nouveau '$DIR/counter.php' \
  && rm /tmp/counter.php.nouveau \
  && echo 'counter.php mis à jour ; ancien script : ~/counter.php.avant (hors du site)'"
