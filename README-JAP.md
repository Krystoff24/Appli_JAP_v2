# JAP Padel Pro — version de travail intégrée

Application de gestion de tournois de padel. Code et application : Christophe Coustillas. Tous droits réservés.

## Contenu de l'archive

- `index.html` : application principale PC / tablette / téléphone.
- `extensions.js` : fonctions complémentaires conservées (rétro-planning, tableaux multiples, progression, contrôles du match).
- `pro-features.js` : pointage des équipes et disposition PC avec deux zones de défilement indépendantes.
- `jap-enhancements.js` : tableau de bord, assistant opérationnel (matchs restants, alertes et estimation du prochain match par équipe), sauvegarde locale de sécurité et mode TV.
- `jap-mobile-sync.js` : publication de l'instantané public et génération du QR joueurs.
- `joueurs.html` : portail mobile des participants, en lecture seule.
- `cloudflare-worker.js` : relais de synchronisation pour GitHub Pages.
- `README-JAP-Mobile.md` : procédure de mise en service du relais.
- `manifest*.json`, `sw.js`, `qrcode.min.js`, `qr.js`, `icon.png` et `assets/` : PWA, QR code et visuels.

## Évolutions intégrées

- Identité visuelle bleu ardoise claire, contrastée et lisible.
- Assistant organisateur sur l’accueil : matchs à terminer, matchs en cours, rencontres prêtes ou en attente de qualifiés, détection des matchs qui dépassent leur durée prévue.
- Recherche d’une équipe depuis l’accueil : prochain match estimé, terrain, enjeu/places disputées et indication de pause (marge confortable, rester à proximité ou retour au terrain). Les estimations évoluent avec l’état des matchs et ne constituent pas une heure garantie.
- Sur grand écran : navigation latérale, colonne de terrains séparée et deux ascenseurs indépendants (contenu principal / terrains).
- Sur téléphone et fenêtre réduite : interface compacte ; la colonne photo des terrains est masquée pour éviter les doublons.
- Saisie des scores qui s'adapte aux formats A1, A2, B1, B2, C1, C2, D1, D2, E et F ; proposition automatique du vainqueur quand le score est complet.
- Pointage et convocations replacés après les équipes engagées et les remplaçants.
- Espace joueurs accessible par QR : équipes, programme prévisionnel, prochain match, résultats, classements, places disputées et annonces.
- Les téléphones ne peuvent pas modifier le tournoi.
- Les données personnelles (téléphones, licences, paiements) ne sont pas envoyées au portail joueurs.

## Publication sur GitHub Pages

1. Décompresser l'archive.
2. Remplacer les fichiers du dépôt par ceux de l'archive, en conservant le dossier `assets`.
3. Vérifier que `index.html` est à la racine du dépôt.
4. Publier le commit sur la branche configurée pour GitHub Pages.
5. Recharger JAP. Le Service Worker utilise un nouveau numéro de cache pour éviter de conserver les anciens fichiers.

## Espace joueurs — synchronisation

GitHub Pages héberge des fichiers statiques. Le QR code seul ne peut donc pas transporter les changements du PC vers les téléphones. Pour activer les mises à jour, déployer le relais Cloudflare fourni dans `cloudflare-worker.js`, puis saisir son URL et sa clé d'administration dans **Accueil > Espace joueurs**. La procédure complète est dans `README-JAP-Mobile.md`.

Sans ce relais configuré, le reste de JAP fonctionne localement comme auparavant ; le portail joueurs ne peut simplement pas recevoir les mises à jour du PC.

Les alertes de convocation s'affichent dans le portail et peuvent utiliser les notifications du navigateur lorsque la page est ouverte et que le joueur les a autorisées. Les notifications push lorsque le téléphone est verrouillé ne sont pas incluses dans cette version.

## Données et sauvegardes

Les données principales restent enregistrées dans le stockage local du navigateur. Les exports JSON et les archives existantes sont conservés. Le relais joueurs ne remplace pas les sauvegardes JSON.

## Vérifications effectuées sur cette archive

- Intégrité ZIP d'origine et de la nouvelle archive contrôlées.
- Syntaxe JavaScript vérifiée avec `node --check` sur les scripts principaux.
- Scripts intégrés à `index.html` et `joueurs.html` extraits puis vérifiés syntaxiquement.
- Identifiants HTML contrôlés : aucun doublon détecté.
- Relais Cloudflare testé localement : GET sans données, refus d'une écriture sans clé, écriture autorisée avec clé et relecture.

Les tests complets sur navigateur réel, plusieurs téléphones et un Worker Cloudflare déployé restent à effectuer avant utilisation en tournoi.
