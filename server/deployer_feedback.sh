#!/bin/sh
# Met à jour feedback.php sur le serveur, sans toucher aux données (messages,
# adresse, clé) : copie le script du dépôt, garde l'ancien dans le dossier personnel
# du compte, en ~/feedback.php.avant (hors du site : le web ne le sert pas).
#   usage : sh deployer_feedback.sh utilisateur@serveur [dossier]
# dossier : celui du script sur le serveur (/var/www/html/f5zbc/multirx sinon).
# Le mot de passe SSH puis celui de sudo sont demandés par le serveur.
[ -n "$1" ] || { echo "usage : sh $0 utilisateur@serveur [dossier]"; exit 1; }
DIR="${2:-/var/www/html/f5zbc/multirx}"
SRC="$(dirname "$0")/feedback.php"
[ -f "$SRC" ] || { echo "feedback.php introuvable à côté de ce script"; exit 1; }
scp "$SRC" "$1:/tmp/feedback.php.nouveau" || exit 1
ssh -t "$1" "php -l /tmp/feedback.php.nouveau \
  && cp '$DIR/feedback.php' ~/feedback.php.avant \
  && sudo cp --no-preserve=mode,ownership /tmp/feedback.php.nouveau '$DIR/feedback.php' \
  && rm /tmp/feedback.php.nouveau \
  && sudo rm -f '$DIR/feedback.php.avant' \
  && echo 'feedback.php mis à jour ; ancien script : ~/feedback.php.avant (hors du site)'"
