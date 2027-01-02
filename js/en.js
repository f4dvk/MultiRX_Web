// Dictionnaire anglais, rangé par texte français. EN : les textes du code (clé = le texte passé à L,
// les valeurs d'un gabarit notées {} dans la clé et {0}, {1} dans la traduction). EN_HTML : les textes
// de index.html (texte entre balises, attribut, ou HTML d'un bloc marqué data-i18n). SAME : ce qui
// s'écrit pareil dans les deux langues. tests/all.test.mjs vérifie qu'aucun texte n'est oublié.

export const EN = {
  "Ce fichier remet le firmware Radtel d'origine (V0.30) en une seule fois : au premier démarrage il remet la mémoire du processeur comme à la sortie d'usine, puis le firmware Radtel démarre. Essayé sur un poste. Les réglages et les canaux de notre firmware restent dans le poste et se retrouvent en le reflashant ; le firmware Radtel peut en revanche effacer une partie des images SSTV gardées.":
    "This file puts the original Radtel firmware (V0.30) back in one go: at the first start it sets the processor memory as it left the factory, then the Radtel firmware starts. Tried on a radio. The settings and channels of our firmware stay in the radio and are found again when it is flashed back; the Radtel firmware may however erase part of the stored SSTV pictures.",
  "Ce fichier remet le firmware Radtel d'origine en une seule fois : au premier démarrage il remet la mémoire du processeur comme à la sortie d'usine, puis le firmware Radtel démarre. Si le poste s'éteint à ce premier allumage, le rallumer. Pas encore essayé sur un poste : si l'écran reste noir, prendre l'« image de retour usine » d'une version précédente, puis le fichier Radtel.":
    "This file puts the original Radtel firmware back in one go: at the first start it sets the processor memory as it left the factory, then the Radtel firmware starts. If the radio switches off at that first power-on, switch it on again. Not yet tried on a radio: if the screen stays dark, take the “factory return image” of an earlier version, then the Radtel file.",
  "C'est le firmware Radtel d'origine : après lui, le poste ne tourne plus avec notre firmware.":
    "This is the original Radtel firmware: after it, the radio no longer runs our firmware.",
  "Firmware Radtel envoyé. Si le poste s'éteint au premier allumage, le rallumer.":
    "Radtel firmware sent. If the radio switches off at the first power-on, switch it on again.",
  "Retour au firmware Radtel, en un seul fichier":
    "Back to the Radtel firmware, in a single file",
  "Retour au firmware Radtel V0.16, en un seul fichier":
    "Back to the Radtel V0.16 firmware, in a single file",
  "Bug":
    "Bug",
  "Je ne sais pas":
    "I don't know",
  "Évolution":
    "Feature",
  "Autre":
    "Other",
  "pris en compte":
    "acknowledged",
  "fait":
    "done",
  "Cette page":
    "This page",
  "Le message est trop court : décrivez ce qui se passe en quelques mots.":
    "The message is too short: describe what happens in a few words.",
  "Le message est trop long (4000 caractères au plus).":
    "The message is too long (4000 characters at most).",
  "Trop de messages envoyés depuis une heure : réessayez plus tard.":
    "Too many messages sent in the last hour: try again later.",
  "Le serveur ne répond pas : vérifiez la connexion et réessayez.":
    "The server does not answer: check the connection and try again.",
  "Envoi…":
    "Sending…",
  "Le message n'est pas parti : réessayez plus tard.":
    "The message was not sent: try again later.",
  "Message envoyé, merci.":
    "Message sent, thank you.",
  "Indiquez un pseudo (2 caractères au moins) : il est affiché avec le message et permet de suivre l'échange.":
    "Give a nickname (at least 2 characters): it is shown with the message and lets the exchange be followed.",
  "Ce message n'est plus affiché, ou il a déjà trop de commentaires.":
    "This message is no longer shown, or it already has too many comments.",
  "Le commentaire est trop court.":
    "The comment is too short.",
  "Le commentaire est trop long (1500 caractères au plus).":
    "The comment is too long (1500 characters at most).",
  "Commenter":
    "Comment",
  "Votre pseudo":
    "Your nickname",
  "Votre commentaire":
    "Your comment",
  "Envoyer le commentaire":
    "Send the comment",
  "Le commentaire n'est pas parti : réessayez plus tard.":
    "The comment was not sent: try again later.",
  "Commentaire envoyé, merci.":
    "Comment sent, thank you.",
  "Traduction automatique par le navigateur ; le texte d'origine apparaît au survol.":
    "Automatic translation by the browser; the original text shows when hovering.",
  " Ko":
    " KB",
  "{} %{}":
    "{0}%{1}",
  "Continuer":
    "Continue",
  "Changer de langue ?":
    "Change language?",
  "La page se recharge dans l'autre langue : la liaison avec le poste sera fermée.":
    "The page reloads in the other language: the link with the radio will be closed.",
  "Sous Linux, le navigateur ne donne le Bluetooth aux pages web qu'après un réglage : ouvrir chrome://flags/#enable-web-bluetooth ":
    "On Linux, the browser only gives Bluetooth to web pages once a setting is changed: open chrome://flags/#enable-web-bluetooth ",
  "(à défaut chrome://flags/#enable-experimental-web-platform-features), choisir « Enabled », puis relancer le navigateur.":
    "(or else chrome://flags/#enable-experimental-web-platform-features), choose “Enabled”, then restart the browser.",
  "Ce navigateur n'a pas le Bluetooth pour les pages web : utiliser Chrome, Edge ou Opera.":
    "This browser has no Bluetooth for web pages: use Chrome, Edge or Opera.",
  "Aucun appareil choisi.":
    "No device chosen.",
  "Firmwares envoyés depuis cette page, tous utilisateurs confondus":
    "Firmware images sent from this page, all users together",
  "s":
    "es",
  "Le {} n'a pas cette fonction":
    "The {0} does not have this feature",
  "Brancher le câble de programmation sur le poste et sur l'ordinateur.":
    "Plug the programming cable into the radio and into the computer.",
  "Allumer le poste normalement.":
    "Switch the radio on normally.",
  "Cliquer sur « Choisir le poste et flasher » et choisir le port série du câble : le poste redémarre de lui-même dans son chargeur.":
    "Click “Choose the radio and flash” and choose the serial port of the cable: the radio restarts into its bootloader by itself.",
  "Laisser le bouton du poste sur marche et retirer la batterie.":
    "Leave the power knob of the radio on and remove the battery.",
  "Tenir les deux touches latérales du bas et remettre la batterie en les tenant : l'écran reste noir.":
    "Hold the two lower side keys and put the battery back while holding them: the screen stays black.",
  "Brancher le câble de programmation, cliquer sur « Choisir le poste et flasher » et choisir son port série.":
    "Plug in the programming cable, click “Choose the radio and flash” and choose its serial port.",
  "Batterie en place, poste éteint, câble de programmation branché.":
    "Battery fitted, radio off, programming cable plugged in.",
  "Tenir le PTT et les deux touches latérales, puis allumer en les tenant : l'écran reste noir et figé.":
    "Hold PTT and the two side keys, then switch on while holding them: the screen stays black and frozen.",
  "Cliquer sur « Choisir le poste et flasher » et choisir le port série du câble.":
    "Click “Choose the radio and flash” and choose the serial port of the cable.",
  "Après le flash, vérifier l'heure de compilation dans « À propos » : ce chargeur acquitte parfois sans écrire. Si elle n'a pas changé, éteindre, revenir en mode mise à jour et recommencer.":
    "After flashing, check the build time in “About”: this bootloader sometimes acknowledges without writing. If it has not changed, switch off, go back to update mode and start again.",
  "Poste éteint, relié à l'ordinateur par son câble USB.":
    "Radio off, connected to the computer by its USB cable.",
  "Tenir EXIT et BAND, puis allumer : l'écran reste noir.":
    "Hold EXIT and BAND, then switch on: the screen stays black.",
  "Cliquer sur « Choisir le poste et flasher » et choisir le périphérique « KD32 Custm HID ».":
    "Click “Choose the radio and flash” and choose the “KD32 Custm HID” device.",
  "Après le flash, vérifier l'heure de compilation dans « À propos » : ce chargeur acquitte parfois sans écrire.":
    "After flashing, check the build time in “About”: this bootloader sometimes acknowledges without writing.",
  "L'image de retour usine ne sert qu'à revenir au firmware Radtel : elle remet la mémoire du processeur comme à la sortie d'usine (rétroéclairage allumé, écran vide, LED verte fixe = fait). Envoyer ensuite le fichier Radtel avec l'outil du constructeur.":
    "The factory return image is only for going back to the Radtel firmware: it puts the memory of the processor back as it left the factory (backlight on, blank screen, steady green LED = done). Then send the Radtel file with the manufacturer's tool.",
  " — la dernière":
    " — latest",
  " (pré-version)":
    " (pre-release)",
  "Aucune version recopiée sur ce site":
    "No release copied to this site",
  "Fichier":
    "File",
  "aucun : choisir un fichier de cet ordinateur":
    "none: choose a file from this computer",
  "Publié le":
    "Published",
  "Taille":
    "Size",
  "État":
    "Status",
  "téléchargement…":
    "downloading…",
  "empreinte différente de celle de la publication":
    "checksum differs from the published one",
  "Contenu":
    "Contents",
  "prêt, empreinte vérifiée":
    "ready, checksum verified",
  "inutilisable : ":
    "unusable: ",
  " (de cet ordinateur)":
    " (from this computer)",
  "prêt":
    "ready",
  "refusé : ":
    "rejected: ",
  "Le dépôt vient de publier {} : elle sera proposée ici dans l'heure. En attendant, la télécharger depuis GitHub et la choisir ci-dessous.":
    "The repository has just published {0}: it will be offered here within the hour. Meanwhile, download it from GitHub and choose it below.",
  "Ce navigateur ne sait pas parler au poste : utiliser Chrome, Edge ou Opera sur ordinateur.":
    "This browser cannot talk to the radio: use Chrome, Edge or Opera on a computer.",
  "{} va être écrit dans le {}.":
    "{0} is about to be written to the {1}.",
  "Ne pas débrancher ni éteindre pendant l'envoi. Le chargeur d'usine n'est pas réécrit : en cas d'échec, on recommence.":
    "Do not unplug or switch off while sending. The factory bootloader is not rewritten: if it fails, just start again.",
  "C'est l'image de retour usine : après elle, le poste n'a plus de firmware utilisable tant que celui de Radtel n'est pas envoyé.":
    "This is the factory return image: after it, the radio has no usable firmware until the Radtel one is sent.",
  "Ce fichier vient de votre ordinateur : la page a vérifié sa forme, pas son origine.":
    "This file comes from your computer: the page checked its format, not where it came from.",
  "Flasher le {} ?":
    "Flash the {0}?",
  "Choisir le poste et flasher":
    "Choose the radio and flash",
  "recherche du chargeur":
    "looking for the bootloader",
  "{} sur {}":
    "{0} of {1}",
  "terminé en {} s":
    "done in {0} s",
  "Image de retour usine envoyée. Attendre la LED verte fixe avant d'éteindre.":
    "Factory return image sent. Wait for the steady green LED before switching off.",
  "Firmware envoyé en {} s : le poste redémarre. Vérifier l'heure de compilation dans « À propos ».":
    "Firmware sent in {0} s: the radio restarts. Check the build time in “About”.",
  "Flash terminé":
    "Flash complete",
  "Échec : ":
    "Failed: ",
  "Déconnecter":
    "Disconnect",
  "Connecter le poste":
    "Connect the radio",
  "Poste non connecté : par le câble de programmation ou par Bluetooth":
    "Radio not connected: use the programming cable or Bluetooth",
  "Bluetooth : poste non connecté":
    "Bluetooth: radio not connected",
  "{} connecté{}":
    "{0} connected{1}",
  "Poste":
    "Radio",
  " par le câble":
    " by cable",
  "inconnu (poste non connecté, ou firmware sans cette fonction)":
    "unknown (radio not connected, or firmware without this feature)",
  "absent du poste":
    "not in the radio",
  "présent dans la mémoire du poste":
    "present in the memory of the radio",
  "compris dans le firmware":
    "included in the firmware",
  "Dans le poste":
    "In the radio",
  "À envoyer":
    "To send",
  "{} octets, empreinte vérifiée":
    "{0} bytes, checksum verified",
  "choisir le fichier d'origine":
    "choose the original file",
  "Catalogue du {} : {} satellites amateurs (CelesTrak, AMSAT, SatNOGS).":
    "Catalogue of {0}: {1} amateur satellites (CelesTrak, AMSAT, SatNOGS).",
  " Le poste en a {}":
    " The radio holds {0}",
  ", table du {}.":
    ", table of {0}.",
  "Poste reconnu : {}":
    "Radio recognised: {0}",
  "modèle ":
    "model ",
  "Interrogation sans réponse : ":
    "Poll without answer: ",
  "Liaison fermée":
    "Link closed",
  "Ce navigateur n'a pas le port série pour les pages web : utiliser Chrome, Edge ou Opera sur ordinateur.":
    "This browser has no serial port for web pages: use Chrome, Edge or Opera on a computer.",
  "Câble":
    "Cable",
  " : connexion…":
    ": connecting…",
  "Le câble a été débranché":
    "The cable was unplugged",
  "La liaison Bluetooth s'est coupée":
    "The Bluetooth link dropped",
  "le poste ne répond pas sur le câble. Poste allumé, câble bien enfoncé ? Il faut aussi un firmware qui a la liaison par câble (voir l'onglet Aide).":
    "the radio does not answer on the cable. Is it switched on, the cable pushed fully in? It also needs a firmware that has the cable link (see the Help tab).",
  "Liaison ouverte par le câble (115 200 bauds)":
    "Link open by cable (115,200 baud)",
  "Envoi de {} octets en {} s ({} reprise(s))":
    "Sent {0} bytes in {1} s ({2} retry(ies))",
  "Envoyé et vérifié par le poste en {} s.":
    "Sent and verified by the radio in {0} s.",
  "écoute seule":
    "receive only",
  "Modifier":
    "Edit",
  "Supprimer":
    "Delete",
  "canal {} sur {}":
    "channel {0} of {1}",
  "{} canal(aux) lus.":
    "{0} channel(s) read.",
  "aucun":
    "none",
  "Nouveau canal":
    "New channel",
  "Canal APRS":
    "APRS channel",
  "Canal {}":
    "Channel {0}",
  "Ce canal a un code DCS : il est conservé tel quel.":
    "This channel has a DCS code: it is kept as it is.",
  "Fréquence illisible : canal non enregistré.":
    "Unreadable frequency: channel not saved.",
  "Locator illisible (attendu : JN18 ou JN18EU) : canal non enregistré.":
    "Unreadable locator (expected: JN18 or JN18EU): channel not saved.",
  "Canal « {} » enregistré dans le poste.":
    "Channel “{0}” saved in the radio.",
  "Supprimer ce canal ?":
    "Delete this channel?",
  "Canal {} « {} ». Les suivants remontent d'un rang.":
    "Channel {0} “{1}”. The following ones move up one position.",
  "Canal supprimé.":
    "Channel deleted.",
  "Lire d'abord les canaux du poste.":
    "Read the channels of the radio first.",
  "La mémoire des canaux du poste est pleine.":
    "The channel memory of the radio is full.",
  "Aucun canal lisible dans ce fichier.":
    "No readable channel in this file.",
  "Le fichier a {} canaux, il reste {} places dans le poste.":
    "The file has {0} channels, the radio has room for {1} more.",
  "Ajouter ces canaux ?":
    "Add these channels?",
  "{} canal(aux) de « {} » seront ajoutés à la suite des {} du poste. Rien n'est effacé.":
    "{0} channel(s) from “{1}” will be added after the {2} in the radio. Nothing is erased.",
  "Ajouter":
    "Add",
  "{} canal(aux) ajoutés.":
    "{0} channel(s) added.",
  "Poids":
    "Size",
  "ce navigateur produit un JPEG que le poste ne lit pas":
    "this browser produces a JPEG the radio cannot read",
  "Cette image ne s'ouvre pas.":
    "This image cannot be opened.",
  "Catalogue des satellites indisponible : ":
    "Satellite catalogue unavailable: ",
  "Envoyer ":
    "Send ",
  "Le poste prend {} satellites au plus.":
    "The radio takes {0} satellites at most.",
  "{} — décodeur : {}":
    "{0} — decoder: {1}",
  "aucune fréquence connue à portée du poste":
    "no known frequency within reach of the radio",
  "aujourd'hui":
    "today",
  "il y a {} j":
    "{0} d ago",
  "{} choisis sur {} au plus":
    "{0} selected, {1} at most",
  "Aucun satellite choisi.":
    "No satellite selected.",
  "Recherche du patch…":
    "Looking for the patch…",
  "Patch trouvé dans « {} » : {} octets, empreinte vérifiée.":
    "Patch found in “{0}”: {1} bytes, checksum verified.",
  "Pas de patch dans « {} ». Il faut le fichier de mise à jour d'origine du constructeur (.BTF du RT-950 ou .binX du RM-08) : nos firmwares ne le contiennent pas.":
    "No patch in “{0}”. The manufacturer's original update file is needed (.BTF of the RT-950 or .binX of the RM-08): our firmwares do not contain it.",
  "le port série":
    "the serial port",
  "l'USB":
    "USB",
  "le Bluetooth":
    "Bluetooth",
  " Le flash du firmware, lui, marche sans cela.":
    " Flashing the firmware works without it.",
  "Ce navigateur ne donne aux pages web ni le port série, ni l'USB, ni le Bluetooth : la page se consulte, mais ne peut pas parler au poste. Utiliser Chrome, Edge ou Opera sur ordinateur.":
    "This browser gives web pages neither the serial port, nor USB, nor Bluetooth: the page can be read, but cannot talk to the radio. Use Chrome, Edge or Opera on a computer.",
  "Ce navigateur ne donne pas {} aux pages web : une partie des fonctions manquera (voir l'onglet Aide).":
    "This browser does not give web pages {0}: some features will be missing (see the Help tab).",
  " ni ":
    " or ",
  "La page n'a pas pu charger la liste des postes : ":
    "The page could not load the list of radios: ",
  "Publications recopiées le {}.":
    "Releases copied on {0}.",
  "aucune photo choisie":
    "no photo chosen",
  "{} visite(s) de la page.":
    "{0} visit(s) to the page.",
  "Ce poste ne donne pas ses canaux par la liaison.":
    "This radio does not give its channels over the link.",
  "Le poste a refusé le changement.":
    "The radio rejected the change.",
  "Le poste n'a pas pu enregistrer (mémoire pleine ?).":
    "The radio could not save (memory full?).",
  "Le poste n'a pas confirmé le changement.":
    "The radio did not confirm the change.",
  "Colonne « rx_mhz » absente : ce fichier ne vient pas de cette page.":
    "Column “rx_mhz” missing: this file does not come from this page.",
  "Ce fichier n'est pas un paquet .dat pour le RD-55.":
    "This file is not a .dat package for the RD-55.",
  "Paquet abîmé : {} octets annoncés, {} présents.":
    "Damaged package: {0} bytes announced, {1} present.",
  "Paquet sans image valide (pile de départ hors mémoire).":
    "Package without a valid image (initial stack outside memory).",
  "ancien":
    "old",
  "modèle {}, matériel {}, {} octets":
    "model {0}, hardware {1}, {2} bytes",
  "{} : réponse « {} » au lieu de « A ».":
    "{0}: answer “{1}” instead of “A”.",
  "aucune":
    "none",
  "Le poste répond « {} » : il n'est pas en mode flash (écran noir), ou ce paquet n'est pas pour ce matériel.":
    "The radio answers “{0}”: it is not in flash mode (black screen), or this package is not for this hardware.",
  "Le poste ne répond pas : mode flash (écran noir), câble, batterie en place ?":
    "The radio does not answer: flash mode (black screen), cable, battery fitted?",
  "Chargeur trouvé : ":
    "Bootloader found: ",
  "Acquittement":
    "Acknowledgement",
  "Bloc {} : réponse « {} ». Éteindre le poste, revenir en mode flash et recommencer.":
    "Block {0}: answer “{1}”. Switch the radio off, go back to flash mode and start again.",
  "Fin":
    "End",
  "Somme envoyée : 0x":
    "Checksum sent: 0x",
  "longueur fausse":
    "wrong length",
  "données non vérifiées":
    "data not verified",
  "erreur d'écriture en flash":
    "flash write error",
  "commande hors de propos":
    "command out of sequence",
  "modèle différent":
    "different model",
  "Ce fichier n'est pas une mise à jour .BTF du RT-950.":
    "This file is not an RT-950 .BTF update.",
  "Signature « RT-950 » absente du fichier : ce .BTF est pour un autre poste.":
    "“RT-950” signature missing from the file: this .BTF is for another radio.",
  "Fichier .BTF sans image valide (vecteurs de départ).":
    ".BTF file without a valid image (start vectors).",
  "modèle {}, {} octets, {} blocs":
    "model {0}, {1} bytes, {2} blocks",
  "{} : le chargeur ne répond plus.":
    "{0}: the bootloader no longer answers.",
  "{} : refusé ({}).":
    "{0}: rejected ({1}).",
  "Le poste a pris la demande mais pas « UPDATE ». Éteindre, rallumer, recommencer.":
    "The radio took the request but not “UPDATE”. Switch off, switch on, start again.",
  "Le poste redémarre dans son chargeur":
    "The radio restarts into its bootloader",
  "Pas de réponse du firmware : essai du chargeur directement":
    "No answer from the firmware: trying the bootloader directly",
  "Le chargeur n'a pas répondu après le redémarrage. Passer par le mode de secours (deux touches latérales du bas).":
    "The bootloader did not answer after the restart. Use the rescue mode (the two lower side keys).",
  "Le poste ne répond pas. Allumé et relié par le câble de programmation ? Sinon : mode de secours (deux touches latérales du bas).":
    "The radio does not answer. Is it on and connected by the programming cable? Otherwise: rescue mode (the two lower side keys).",
  "Chargeur trouvé":
    "Bootloader found",
  "Version du chargeur":
    "Bootloader version",
  "Vérification du modèle":
    "Model check",
  "Nombre de blocs":
    "Block count",
  "Bloc {}":
    "Block {0}",
  "Tous les blocs sont passés, mais le chargeur n'a pas confirmé la fin.":
    "All blocks went through, but the bootloader did not confirm the end.",
  "Réponse de fin : 0x":
    "End answer: 0x",
  "Ce fichier n'est pas une mise à jour .binX du RM-08.":
    "This file is not an RM-08 .binX update.",
  "Signature « C8000 » absente du fichier : ce .binX est pour un autre poste.":
    "“C8000” signature missing from the file: this .binX is for another radio.",
  "Fichier .binX sans image valide (vecteurs de départ).":
    ".binX file without a valid image (start vectors).",
  "Ce fichier ressemble à une image NON chiffrée (.bin) : le chargeur la brouillerait. Prendre le .binX.":
    "This file looks like an UNENCRYPTED image (.bin): the bootloader would scramble it. Use the .binX.",
  "modèle C8000 (RM-08), {} octets, {} paquets":
    "model C8000 (RM-08), {0} bytes, {1} packets",
  "Commande":
    "Command",
  "pas de réponse":
    "no answer",
  "réponse abîmée":
    "damaged answer",
  "réponse à une autre commande":
    "answer to another command",
  "{} : le poste répond l'erreur 0x{}.":
    "{0}: the radio answers error 0x{1}.",
  "{} : {} après {} essai(s).":
    "{0}: {1} after {2} attempt(s).",
  "Poignée de main":
    "Handshake",
  "Nombre de paquets":
    "Packet count",
  "Mémoire effacée, envoi":
    "Memory erased, sending",
  "Paquet {}":
    "Packet {0}",
  "refusé : la zone image du poste contient d'autres données":
    "rejected: the image area of the radio holds other data",
  "l'image n'est pas arrivée intacte":
    "the image did not arrive intact",
  "le poste est en train d'émettre une image":
    "the radio is transmitting an image",
  "refusé : la zone du patch dans la mémoire du poste contient d'autres données":
    "rejected: the patch area in the memory of the radio holds other data",
  "le patch n'est pas arrivé intact dans le poste":
    "the patch did not arrive intact in the radio",
  "le poste est en train de charger le patch : quittez l'écran HF et recommencez":
    "the radio is loading the patch: leave the HF screen and start again",
  "refusé : la zone des satellites dans la mémoire du poste contient d'autres données":
    "rejected: the satellite area in the memory of the radio holds other data",
  "la table n'est pas arrivée intacte dans le poste":
    "the table did not arrive intact in the radio",
  "table refusée par le poste (firmware trop ancien ?)":
    "table rejected by the radio (firmware too old?)",
  "terminé":
    "done",
  "refusé par le poste":
    "rejected by the radio",
  "erreur d'écriture dans la mémoire du poste":
    "write error in the memory of the radio",
  "les données ne sont pas arrivées intactes":
    "the data did not arrive intact",
  "demande refusée par le poste":
    "request rejected by the radio",
  "le poste est occupé":
    "the radio is busy",
  "réponse inconnue ({})":
    "unknown answer ({0})",
  "trame trop longue":
    "frame too long",
  "Le poste ne répond pas. Vérifiez que son Bluetooth est en service.":
    "The radio does not answer. Check that its Bluetooth is switched on.",
  "Réponse du poste incomplète.":
    "Incomplete answer from the radio.",
  "Rien à envoyer.":
    "Nothing to send.",
  "Trop grand : {} Ko pour {} Ko dans le poste.":
    "Too large: {0} KB for {1} KB in the radio.",
  "Envoi annulé.":
    "Transfer cancelled.",
  "La liaison avec le poste est coupée.":
    "The link with the radio is lost.",
  "Données":
    "Data",
  "Linéaire":
    "Linear",
  "Autre":
    "Other",
  "hors portée":
    "out of reach",
  "éléments illisibles":
    "unreadable elements",
  "Le port série s'est fermé (câble débranché ?).":
    "The serial port closed (cable unplugged?).",
  "Le câble a été débranché.":
    "The cable was unplugged.",
  "Aucun poste choisi.":
    "No radio chosen.",
  "Ce périphérique (« {} ») est le poste allumé normalement, pas son chargeur. Éteindre, tenir EXIT + BAND, allumer.":
    "This device (“{0}”) is the radio switched on normally, not its bootloader. Switch off, hold EXIT + BAND, switch on.",
  "Connexion Bluetooth impossible : ":
    "Bluetooth connection failed: ",
  "relié au module Bluetooth, mais le poste ne répond pas. Sur le poste : Service → BT sur ON. ":
    "connected to the Bluetooth module, but the radio does not answer. On the radio: Service → BT set to ON. ",
  "Sinon l'éteindre cinq secondes et le rallumer, puis reconnecter.":
    "Otherwise switch it off for five seconds, switch it back on, then reconnect.",
  "Le poste répond":
    "The radio answers",
  "Plus de réponse après le changement de vitesse":
    "No more answer after the speed change",
  "le poste ne répond plus après l'essai de taille d'écriture. Merci de transmettre ce journal.":
    "the radio no longer answers after the write size test. Please pass this log on.",
  "Liaison ouverte ({} bauds, écritures de {} octets)":
    "Link open ({0} baud, writes of {1} bytes)",
  "La liaison Bluetooth s'est coupée.":
    "The Bluetooth link dropped.",
  "Écriture Bluetooth impossible : ":
    "Bluetooth write failed: ",
  "Passage à 115 200 bauds refusé : retour à 9 600":
    "Switch to 115,200 baud refused: back to 9,600",
  "Écriture de {} octets : {}":
    "Write of {0} bytes: {1}",
  "passe":
    "passes",
  "sans réponse":
    "no answer",
  "refusée par le navigateur":
    "refused by the browser",
  "Image de retour usine":
    "Factory return image",
  "Choisir un fichier":
    "Choose a file",
  "Aucun fichier choisi":
    "No file chosen",
  "Notes de cette version":
    "Release notes",
  "Notes de cette version (en français)":
    "Release notes (in French)",
  "{} téléchargement(s) depuis cette page":
    "{0} download(s) from this page",
  "{} téléchargement(s) de l'application Android.":
    "{0} download(s) of the Android app.",
  "Mo":
    "MB",
};

export const EN_HTML = {
  "<strong>RT-950, retour au firmware Radtel</strong> : choisir « Retour au firmware Radtel, en un seul fichier » dans la liste des fichiers et le flasher comme un firmware. Il remet aussi la mémoire du processeur comme à la sortie d'usine, ce que le fichier de Radtel envoyé tel quel ne fait pas. Pour revenir ensuite à notre firmware, le flasher normalement : réglages et canaux sont gardés.":
    "<strong>RT-950, back to the Radtel firmware</strong>: choose “Back to the Radtel firmware, in a single file” in the list of files and flash it like a firmware. It also sets the processor memory as it left the factory, which the Radtel file sent as it is does not do. To come back to our firmware afterwards, flash it as usual: settings and channels are kept.",
  "<strong>RM-08, retour au firmware Radtel</strong> : choisir « Retour au firmware Radtel, en un seul fichier » dans la liste des fichiers et le flasher comme un firmware. Envoyé tel quel, le fichier de Radtel laisse l'écran noir. Si le fichier unique ne démarre pas, l'« image de retour usine » des versions précédentes reste valable : l'envoyer, attendre la LED verte fixe, puis envoyer le fichier Radtel avec l'outil du constructeur.":
    "<strong>RM-08, back to the Radtel firmware</strong>: choose “Back to the Radtel firmware, in a single file” in the list of files and flash it like a firmware. Sent as it is, the Radtel file leaves the screen dark. If the single file does not start, the “factory return image” of the earlier versions still works: send it, wait for the steady green LED, then send the Radtel file with the manufacturer's tool.",
  "Bug / demande":
    "Bug / request",
  "Votre message est envoyé par e-mail à l'auteur des firmwares et <strong>affiché plus bas avec votre pseudo, visible de tous</strong>, pour que chacun voie ce qui est déjà signalé et puisse le commenter. L'indicatif ou l'e-mail de réponse n'est pas affiché.":
    "Your message is sent by e-mail to the author of the firmwares and <strong>shown below with your nickname, visible to everyone</strong>, so that each can see what has already been reported and comment on it. The callsign or e-mail for the answer is not shown.",
  "Traduire les messages écrits dans l'autre langue":
    "Translate the messages written in the other language",
  "Pseudo, affiché avec le message":
    "Nickname, shown with the message",
  "Déjà signalé ou demandé":
    "Already reported or asked for",
  "Signaler un bug, demander une évolution":
    "Report a bug, ask for a feature",
  "Sujet":
    "About",
  "Un bug":
    "A bug",
  "Une demande d'évolution":
    "A feature request",
  "Autre chose":
    "Something else",
  "Cette page":
    "This page",
  "Version du firmware":
    "Firmware version",
  "Version ou heure du build (« À propos »)":
    "Version or build time (“About”)",
  "Indicatif ou e-mail, pour une réponse (facultatif)":
    "Callsign or e-mail, for an answer (optional)",
  "Votre message":
    "Your message",
  "Ce que vous avez fait, ce que vous attendiez, ce qui s'est passé…":
    "What you did, what you expected, what happened…",
  "Envoyer le message":
    "Send the message",
  "MultiRX Web — firmware et réglages des postes":
    "MultiRX Web — radio firmware and settings",
  "Mettre à jour le firmware des postes RT-950, RD-55 et RM-08 et régler leurs canaux, satellites, photo SSTV et patch SSB, depuis le navigateur.":
    "Update the firmware of the RT-950, RD-55 and RM-08 radios and set up their channels, satellites, SSTV photo and SSB patch, from the browser.",
  "Déposer une photo ici, ou la choisir ci-contre.<br>Elle se recadre à la souris : glisser pour déplacer, molette pour agrandir.":
    "Drop a photo here, or choose it on the side.<br>Crop it with the mouse: drag to move, wheel to zoom.",
  "Le récepteur HF du poste (SI4732) ne reçoit la BLU qu'avec un patch qui appartient à Silicon Labs. Il n'est ni dans nos firmwares ni sur ce site : il se trouve dans le <strong>fichier de mise à jour d'origine du constructeur</strong>, que vous possédez avec votre poste.":
    "The HF receiver of the radio (SI4732) only receives SSB with a patch that belongs to Silicon Labs. It is neither in our firmwares nor on this site: it is in the <strong>manufacturer's original update file</strong>, which you own with your radio.",
  "Choisissez ce fichier (<code>.BTF</code> ou <code>.binX</code> du firmware Radtel) : la page y cherche le patch, vérifie son empreinte, et l'envoie au poste. Le fichier ne quitte pas votre ordinateur.":
    "Choose that file (<code>.BTF</code> or <code>.binX</code> of the Radtel firmware): the page looks for the patch in it, verifies its checksum, and sends it to the radio. The file does not leave your computer.",
  "<strong>Un navigateur Chrome, Edge ou Opera récent</strong>, sur ordinateur. Firefox et Safari n'ont ni le port série, ni l'USB, ni le Bluetooth pour les pages web.":
    "<strong>A recent Chrome, Edge or Opera browser</strong>, on a computer. Firefox and Safari have neither the serial port, nor USB, nor Bluetooth for web pages.",
  "<strong>Firmware du RT-950 et du RD-55</strong> : le câble de programmation du poste (port série USB).":
    "<strong>RT-950 and RD-55 firmware</strong>: the programming cable of the radio (USB serial port).",
  "<strong>Firmware du RM-08</strong> : son câble USB (le poste se présente comme un périphérique USB).":
    "<strong>RM-08 firmware</strong>: its USB cable (the radio shows up as a USB device).",
  "<strong>Canaux, photo, satellites, patch SSB du RT-950</strong> : le même câble de programmation que pour le firmware (bouton « Câble » du bandeau du bas), poste allumé normalement, avec un firmware qui a la liaison par câble (les versions d'avant ne répondent pas : la page le dit). Le Bluetooth marche aussi.":
    "<strong>Channels, photo, satellites, SSB patch of the RT-950</strong>: the same programming cable as for the firmware (“Cable” button in the bottom bar), radio switched on normally, with a firmware that has the cable link (earlier versions do not answer: the page says so). Bluetooth works too.",
  "<strong>Canaux, photo, satellites, patch SSB des autres postes</strong> : le Bluetooth de l'ordinateur ; le poste doit tourner avec notre firmware, Bluetooth en service (Service → BT). Sur téléphone Android, Chrome suffit pour cette partie.":
    "<strong>Channels, photo, satellites, SSB patch of the other radios</strong>: the Bluetooth of the computer; the radio must run our firmware, with Bluetooth switched on (Service → BT). On an Android phone, Chrome is enough for this part.",
  "Port série : votre compte doit être dans le groupe <code>dialout</code> (<code>sudo usermod -aG dialout $USER</code>, puis se reconnecter).":
    "Serial port: your account must be in the <code>dialout</code> group (<code>sudo usermod -aG dialout $USER</code>, then log in again).",
  "RM-08 : une règle udev donne l'accès au périphérique USB :<br><code>SUBSYSTEM==\"hidraw\", ATTRS{idVendor}==\"2e3c\", ATTRS{idProduct}==\"5745\", MODE=\"0660\", TAG+=\"uaccess\"</code><br>dans <code>/etc/udev/rules.d/70-rm08.rules</code>, puis <code>sudo udevadm control --reload</code> et rebrancher.":
    "RM-08: a udev rule gives access to the USB device:<br><code>SUBSYSTEM==\"hidraw\", ATTRS{idVendor}==\"2e3c\", ATTRS{idProduct}==\"5745\", MODE=\"0660\", TAG+=\"uaccess\"</code><br>in <code>/etc/udev/rules.d/70-rm08.rules</code>, then <code>sudo udevadm control --reload</code> and plug it in again.",
  "Bluetooth : Chrome ne le donne aux pages web qu'après un réglage. Ouvrir <code>chrome://flags/#enable-web-bluetooth</code> (à défaut <code>chrome://flags/#enable-experimental-web-platform-features</code>), choisir « Enabled », relancer le navigateur. Le service <code>bluetooth</code> du système doit tourner.":
    "Bluetooth: Chrome only gives it to web pages once a setting is changed. Open <code>chrome://flags/#enable-web-bluetooth</code> (or else <code>chrome://flags/#enable-experimental-web-platform-features</code>), choose “Enabled”, restart the browser. The <code>bluetooth</code> service of the system must be running.",
  "<strong>Le chargeur d'usine du poste n'est jamais réécrit</strong> : un flash interrompu se reprend toujours en remettant le poste en mode mise à jour et en recommençant.":
    "<strong>The factory bootloader of the radio is never rewritten</strong>: an interrupted flash can always be redone by putting the radio back in update mode and starting again.",
  "<strong>Après chaque flash</strong>, vérifier l'heure de compilation dans « À propos » : le chargeur du RD-55 et celui du RM-08 acquittent parfois sans écrire. Si l'heure n'a pas changé, recommencer.":
    "<strong>After each flash</strong>, check the build time in “About”: the bootloaders of the RD-55 and of the RM-08 sometimes acknowledge without writing. If the time has not changed, start again.",
  "<strong>RD-55</strong> : batterie en place pendant le flash (sans elle, l'écriture décroche).":
    "<strong>RD-55</strong>: battery fitted while flashing (without it, the write drops out).",
  "<strong>Bluetooth</strong> : une seule application à la fois peut être reliée au poste. Fermer l'appli du téléphone avant de connecter cette page.":
    "<strong>Bluetooth</strong>: only one application at a time can be connected to the radio. Close the phone app before connecting this page.",
  "Langue":
    "Language",
  "Poste":
    "Radio",
  "Opérations":
    "Tasks",
  "Chercher un nom, un numéro…":
    "Search a name, a number…",
  "Chercher un satellite":
    "Search a satellite",
  "À cocher si le poste n'apparaît pas dans la liste":
    "Tick this if the radio does not appear in the list",
  "comme la réception":
    "same as receive",
  "Firmware et réglages des postes, depuis le navigateur":
    "Radio firmware and settings, from the browser",
  "Canaux":
    "Channels",
  "Photo SSTV":
    "SSTV photo",
  "Patch SSB":
    "SSB patch",
  "Aide":
    "Help",
  "1 · Le fichier":
    "1 · The file",
  "Fichier":
    "File",
  "Notes de cette version":
    "Release notes",
  "ou":
    "or",
  "Un fichier de cet ordinateur":
    "A file from this computer",
  "Revenir aux versions publiées":
    "Back to the published releases",
  "2 · Le poste en mode mise à jour":
    "2 · The radio in update mode",
  "Poste allumé normalement":
    "Radio switched on normally",
  "Mode de secours (le poste ne démarre plus)":
    "Rescue mode (the radio no longer starts)",
  "3 · Envoyer":
    "3 · Send",
  "Choisir le poste et flasher":
    "Choose the radio and flash",
  "Canaux mémoire":
    "Memory channels",
  "Lire le poste":
    "Read the radio",
  "Ajouter":
    "Add",
  "Importer un CSV":
    "Import a CSV",
  "Exporter en CSV":
    "Export as CSV",
  "Nom":
    "Name",
  "Réception":
    "Receive",
  "Émission":
    "Transmit",
  "Puiss.":
    "Power",
  "Largeur":
    "Width",
  "Connectez le poste (bandeau du bas), puis « Lire le poste ».":
    "Connect the radio (bottom bar), then “Read the radio”.",
  "La photo à émettre en SSTV":
    "The photo to transmit in SSTV",
  "Réglages":
    "Settings",
  "Définition":
    "Resolution",
  "640 × 496 (PD120 en pleine définition)":
    "640 × 496 (PD120 at full resolution)",
  "320 × 256 (transfert plus court)":
    "320 × 256 (shorter transfer)",
  "Agrandissement":
    "Zoom",
  "Qualité JPEG":
    "JPEG quality",
  "Envoyer au poste":
    "Send to the radio",
  "Annuler":
    "Cancel",
  "Choix d'office":
    "Default selection",
  "Tout décocher":
    "Untick all",
  "Envoyer la table au poste":
    "Send the table to the radio",
  "Émetteurs envoyés au poste":
    "Transmitters sent to the radio",
  "Éléments":
    "Elements",
  "Patch SSB du récepteur HF":
    "SSB patch of the HF receiver",
  "Fichier de mise à jour d'origine":
    "Original update file",
  "Envoi":
    "Sending",
  "Envoyer le patch au poste":
    "Send the patch to the radio",
  "Ce qu'il faut":
    "What you need",
  "Sous Linux":
    "On Linux",
  "Si quelque chose se passe mal":
    "If something goes wrong",
  "D'où viennent les fichiers":
    "Where the files come from",
  "Les firmwares proposés sont les fichiers des dernières publications de chaque dépôt, recopiés tels quels à côté de cette page (un navigateur ne peut pas les télécharger directement depuis GitHub) ; leur empreinte SHA-256 est affichée. Le catalogue des satellites réunit CelesTrak, l'AMSAT et la base SatNOGS.":
    "The firmwares offered are the files of the latest releases of each repository, copied as they are next to this page (a browser cannot download them directly from GitHub); their SHA-256 checksum is shown. The satellite catalogue combines CelesTrak, AMSAT and the SatNOGS database.",
  "Utilisation de cette page":
    "Use of this page",
  "Flashs réussis":
    "Successful flashes",
  "Flashs échoués":
    "Failed flashes",
  "Liaisons par câble":
    "Cable links",
  "par Bluetooth":
    "by Bluetooth",
  "Canaux lus":
    "Channels read",
  "Tables satellites":
    "Satellite tables",
  "Patchs SSB":
    "SSB patches",
  "La page compte les opérations réussies, par poste, tous utilisateurs confondus. Elle n'envoie rien d'autre : ni identifiant, ni contenu, ni date, et le compteur ne garde que ces nombres.":
    "The page counts successful operations, per radio, all users together. It sends nothing else: no identifier, no content, no date, and the counter only keeps these numbers.",
  "Bluetooth : poste non connecté":
    "Bluetooth: radio not connected",
  "tous les appareils":
    "all devices",
  "Câble":
    "Cable",
  "Connecter le poste":
    "Connect the radio",
  "Journal":
    "Log",
  "Continuer":
    "Continue",
  "Canal":
    "Channel",
  "Réception (MHz)":
    "Receive (MHz)",
  "Émission (MHz)":
    "Transmit (MHz)",
  "Puissance":
    "Power",
  "Basse":
    "Low",
  "Moyenne":
    "Medium",
  "Haute":
    "High",
  "12,5 kHz":
    "12.5 kHz",
  "Discriminateur":
    "Discriminator",
  "Écoute seule":
    "Receive only",
  "Dans la liste de scan":
    "In the scan list",
  "CTCSS réception":
    "Receive CTCSS",
  "CTCSS émission":
    "Transmit CTCSS",
  "Enregistrer dans le poste":
    "Save in the radio",
  "N°":
    "No.",
  "Appli Android":
    "Android app",
  "MultiRX Link, l'application Android":
    "MultiRX Link, the Android app",
  "Elle relie le téléphone au poste par Bluetooth : écran du poste et télécommande, carte des stations APRS et des radiosondes, messages, décodeurs, canaux et relais, satellites, photo SSTV. La même application sert à tous les postes.":
    "It links the phone to the radio over Bluetooth: radio screen and remote control, map of APRS stations and radiosondes, messages, decoders, channels and repeaters, satellites, SSTV picture. The same app serves every radio.",
  "Télécharger l'application (.apk)":
    "Download the app (.apk)",
  "La publication de l'application n'a pas pu être lue : la télécharger depuis <a href=\"https://github.com/f4dvk/MultiRX_Link/releases/latest\">sa page GitHub</a>.":
    "The app release could not be read: download it from <a href=\"https://github.com/f4dvk/MultiRX_Link/releases/latest\">its GitHub page</a>.",
  "Installer":
    "Installing",
  "Ouvrir cette page <strong>sur le téléphone</strong> et télécharger le fichier, ou le télécharger sur l'ordinateur et le copier sur le téléphone.":
    "Open this page <strong>on the phone</strong> and download the file, or download it on the computer and copy it to the phone.",
  "Ouvrir le fichier <code>.apk</code> : Android demande d'autoriser l'installation depuis cette source (le navigateur ou le gestionnaire de fichiers). L'application n'est pas sur le Play Store.":
    "Open the <code>.apk</code> file: Android asks to allow installing from this source (the browser or the file manager). The app is not on the Play Store.",
  "Une version déjà installée est mise à jour, ses réglages sont gardés.":
    "A version already installed is updated, its settings are kept.",
  "<strong>Bluetooth</strong> : une seule application à la fois peut être reliée au poste. Fermer cette page, ou sa liaison, avant de connecter le téléphone.":
    "<strong>Bluetooth</strong>: only one application at a time can be linked to the radio. Close this page, or its link, before connecting the phone.",
};

export const SAME = ["RT-950", "RD-55", "RM-08", "Image", "Firmware", "MultiRX Web", "FR", "EN", "Français", "English", "JN18EU", "Version", "Satellites", "Satellite", "NORAD", "Locator", "Mod.", "CTCSS RX", "CTCSS TX", "Photo", "Photos", "25 kHz", "Modulation", "FM", "AM"];
