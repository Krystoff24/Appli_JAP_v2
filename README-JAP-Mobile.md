# JAP Mobile — mise en service de l'espace joueurs

L'espace joueurs est en lecture seule. Les téléphones ne reçoivent que les noms des équipes, les horaires, les terrains, les scores, les classements et les annonces. Les numéros de téléphone, licences, données de paiement et informations privées ne sont pas publiés.

## Hébergement de la synchronisation

JAP étant publié sur GitHub Pages (site statique), le QR code ne peut pas à lui seul transmettre les changements du PC aux téléphones. Le petit service fourni (`cloudflare-worker.js`) assure le relais.

1. Créer un compte Cloudflare et un Worker nommé par exemple `jap-sync`.
2. Créer ou conserver l’espace KV existant et le lier au Worker avec le nom de variable `JAP_TOURNOIS` (respecter exactement cette orthographe).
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


## Synchronisation privée organisateur — préparation technique

La synchronisation privée est séparée de l'espace joueurs :
- `/api/room/:room` reste le canal public de consultation, stocké dans KV.
- `/api/private/:room` est le canal organisateur, protégé par `ADMIN_SECRET` et stocké dans un Durable Object SQLite.
- Le stockage privé conserve l'état complet du tournoi. Il n'est jamais lu par la route publique.
- Chaque écriture privée doit fournir la révision précédemment lue. Le serveur compare et incrémente cette révision dans une transaction atomique. Une écriture concurrente ou obsolète reçoit HTTP 409 (`revision_conflict`) au lieu d'écraser les données récentes.
- La taille maximale de l'état privé est de 5 Mo. Il est découpé en blocs avant stockage.

### Configuration Cloudflare à prévoir

Le code Worker de développement attend une liaison Durable Object nommée `JAP_PRIVATE_ROOMS`, associée à la classe `JAPPrivateRoom`, avec stockage SQLite. Le fichier `wrangler.example.toml` donne un exemple de configuration ; son identifiant KV est volontairement un marqueur à remplacer par l'ID réel de l'espace `JAP_TOURNOIS`.

**Important :** cette préparation est uniquement sur la branche de développement. Elle n'est pas encore déployée et la synchronisation privée n'est pas encore activée dans l'interface JAP. Ne déploie pas le Worker de cette branche avant d'avoir configuré la liaison Durable Object et vérifié la configuration KV existante. Dans cette branche de développement, l'interface JAP comporte maintenant deux commandes manuelles dans **Espace joueurs** : **Envoyer le tournoi** et **Récupérer le tournoi**. L'envoi utilise la dernière révision connue ; si elle est absente, JAP vérifie d'abord que le cloud est vide. En cas de conflit (HTTP 409), l'envoi est refusé. La récupération demande confirmation et télécharge une sauvegarde JSON locale avant de remplacer le tournoi ouvert. La synchronisation privée n'est pas automatique à chaque modification : ce premier palier volontairement manuel permet de valider les transferts et les conflits avant d'activer une synchronisation en arrière-plan.


### Premier transfert entre téléphone et PC

1. Sur l'appareil qui contient le tournoi à conserver, ouvre **Espace joueurs**, vérifie l'adresse du Worker, la clé et le code du tournoi, puis clique **Envoyer le tournoi**. Si le cloud est vide, JAP te demandera de confirmer la création de la première sauvegarde.
2. Sur le second appareil, ouvre **Espace joueurs** et saisis exactement la même adresse, la même clé et le même code de tournoi. Enregistre la configuration.
3. Clique **Récupérer le tournoi** et confirme. JAP télécharge d'abord une sauvegarde JSON de ce qui était ouvert sur ce second appareil, puis charge le tournoi distant.
4. Pour passer la main à l'autre appareil, récupère d'abord la dernière version, effectue tes modifications, puis clique **Envoyer le tournoi**. Une réponse de conflit signifie qu'une autre version a été enregistrée entre-temps : l'envoi est bloqué et JAP télécharge automatiquement une copie de la version locale.

Cette première version fonctionne volontairement par transfert manuel. Elle ne fusionne pas deux modifications simultanées et ne synchronise pas automatiquement chaque saisie. Ne travaille pas en parallèle sur les deux appareils sans récupérer la dernière version avant de commencer.


### Déploiement de test — environnement isolé

La configuration `wrangler.example.toml` vise volontairement un Worker séparé nommé `jap-tournoi-api-dev`. Elle ne doit pas être utilisée pour déployer le Worker de production `jap-tournoi-api`.

Avant tout déploiement de test :
1. Créer un nouveau namespace KV de test dans Cloudflare, distinct de `JAP_TOURNOIS` en production.
2. Copier son ID dans `wrangler.example.toml`, puis renommer la copie locale en `wrangler.toml` (ne pas publier de secret dans GitHub).
3. Déployer ce Worker de test avec Wrangler ; le premier déploiement provisionne automatiquement le namespace SQLite `JAPPrivateRoom` grâce à la déclaration `exports`.
4. Définir un secret administrateur de test avec `npx wrangler secret put ADMIN_SECRET`.
5. Tester uniquement avec un code de tournoi de test et l'URL `jap-tournoi-api-dev`.

Le Worker de production, son KV joueurs et son secret ne doivent pas être modifiés pendant cette phase. Le fichier d'exemple n'est pas un fichier de déploiement prêt à l'emploi tant que l'ID du KV de test n'a pas été renseigné.

Vérification du déploiement Cloudflare de développement.
