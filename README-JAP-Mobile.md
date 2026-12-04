# JAP Mobile — mise en service de l'espace joueurs

L'espace joueurs est en lecture seule. Les téléphones ne reçoivent que les noms des équipes, les horaires, les terrains, les scores, les classements et les annonces. Les numéros de téléphone, licences, données de paiement et informations privées ne sont pas publiés.

## Hébergement de la synchronisation

JAP étant publié sur GitHub Pages (site statique), le QR code ne peut pas à lui seul transmettre les changements du PC aux téléphones. Le petit service fourni (`cloudflare-worker.js`) assure le relais.

1. Créer un compte Cloudflare et un Worker nommé par exemple `jap-sync`.
2. Créer un espace KV nommé `JAP_TOURNAMENTS`, puis le lier au Worker sous le même nom (`JAP_TOURNAMENTS`).
3. Coller le contenu de `cloudflare-worker.js` dans l'éditeur du Worker et déployer.
4. Dans les paramètres du Worker, ajouter une variable secrète `ADMIN_SECRET` avec une longue clé aléatoire.
5. Copier l'adresse du Worker (ex. `https://jap-sync.<ton-compte>.workers.dev`).
6. Dans JAP sur le PC, ouvrir **Espace joueurs**, saisir l'adresse du Worker et la clé secrète. Le code de tournoi est généré automatiquement.
7. Enregistrer et afficher le QR code à l'accueil du tournoi. Les joueurs le scannent et choisissent leur équipe.

## Fonctionnement

- L’appareil qui administre le tournoi publie un instantané public après les modifications et périodiquement.
- Les téléphones consultent les mises à jour toutes les 20 secondes environ.
- Le QR code ne contient ni clé administrateur ni donnée personnelle.
- Les données du tournoi expirent automatiquement après 10 jours sans mise à jour.
- Les alertes apparaissent dans l'espace joueurs lorsque la page est ouverte. Les notifications push sur téléphone verrouillé constituent une évolution séparée et ne sont pas promises dans cette version.

## Limites importantes

- Le service nécessite une connexion Internet sur l’appareil administrateur et les téléphones des joueurs. Le fonctionnement local/hors ligne de la gestion JAP reste distinct et continue à utiliser le stockage local du navigateur.
- Le service est un relais de consultation, pas une sauvegarde officielle. Continuer à exporter régulièrement les sauvegardes JSON.
- La clé administrateur est saisie et conservée localement sur le PC. Ne pas la partager.


## Importer les équipes préparées sur ordinateur

Tu peux préparer les 16 paires sur PC avec le modèle CSV fourni par JAP, puis transférer ce fichier sur ton téléphone (câble USB, Drive, OneDrive, e-mail, etc.). Sur le téléphone, ouvre JAP, va dans **Équipes** puis **Importer Paires** et sélectionne le fichier CSV dans le sélecteur de fichiers Android. Il n’est pas nécessaire d’exécuter JAP sur le PC.

Pour l’instant, l’import direct attend un fichier CSV UTF-8 (séparateur point-virgule recommandé), pas un classeur `.xlsx` ou `.ods` natif. Depuis Excel ou LibreOffice Calc, utilise **Enregistrer sous / Exporter** puis choisis CSV (texte séparé par des points-virgules). Le modèle de colonnes fourni par JAP doit être conservé.


## Assistant organisateur

L’accueil JAP affiche aussi le nombre de rencontres restant à terminer, les matchs en cours, les matchs prêts et ceux qui attendent des qualifiés. Il signale les rencontres qui dépassent sensiblement la durée paramétrée. Le sélecteur d’équipe indique la prochaine rencontre estimée, le terrain, l’enjeu de classement et une indication de pause. Ces horaires sont indicatifs et sont recalculés à partir des durées et repos paramétrés ainsi que des matchs enregistrés.
