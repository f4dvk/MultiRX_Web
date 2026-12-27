#!/bin/sh
# Ferme l'accès web aux fichiers de données de feedback.php sur un serveur
# Apache (Ubuntu / Debian) : écrit /etc/apache2/conf-available/multirx-feedback.conf,
# l'active, vérifie la syntaxe et recharge Apache seulement si elle est bonne.
#   usage : sh proteger_feedback.sh utilisateur@serveur
# Le mot de passe SSH puis celui de sudo sont demandés par le serveur.
[ -n "$1" ] || { echo "usage : sh $0 utilisateur@serveur"; exit 1; }
ssh -t "$1" 'echo IyBNdWx0aVJYIFdlYiA6IGxlcyBmaWNoaWVycyBkZSBkb25uw6llcyBkdSBmb3JtdWxhaXJlIG5lIHNlIGxpc2VudCBwYXMgZGVwdWlzIGxlIHdlYgo8RmlsZXNNYXRjaCAiXmZlZWRiYWNrKF90b1wudHh0fF9zZWNyZXRcLnR4dHxcLmxvZ3xcLmpzb258X3JhdGVcLmpzb24pJCI+CiAgUmVxdWlyZSBhbGwgZGVuaWVkCjwvRmlsZXNNYXRjaD4K | base64 -d | sudo tee /etc/apache2/conf-available/multirx-feedback.conf > /dev/null \
  && sudo a2enconf -q multirx-feedback \
  && sudo apachectl configtest \
  && sudo systemctl reload apache2 \
  && echo "Apache rechargé." \
  && sudo cat /etc/apache2/conf-available/multirx-feedback.conf'
