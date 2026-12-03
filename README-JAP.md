# JAP Padel Pro — Transformation complète

Cette archive est construite à partir du ZIP source `Appli_JAP.zip`.

## Contenu
- `index.html` : application et interface responsive.
- `extensions.js` et `pro-features.js` : extensions et fonctions métier d'origine, conservées.
- `jap-enhancements.js` : tableau de bord, indicateurs, sauvegarde locale de sécurité et enrichissements transversaux.
- `sw.js` : cache PWA étendu pour les ressources nécessaires au fonctionnement hors connexion.
- `manifest.json`, `icon.png`, les scripts QR et les quatre visuels de terrains.

## Publication sur GitHub Pages
1. Décompresser cette archive.
2. Remplacer dans le dépôt GitHub les fichiers existants par ceux de cette archive, en conservant le dossier `assets`.
3. Vérifier que `index.html` se trouve à la racine du dépôt.
4. Valider les changements (Commit changes).
5. Recharger JAP après publication. Si une ancienne version reste affichée, fermer l'application puis recharger le site ; le Service Worker met à jour son cache.

## Données
Les données du tournoi restent stockées localement dans le navigateur, comme dans la version source. La sauvegarde JSON et les archives intégrées restent disponibles. La nouvelle copie de sécurité locale complète le mécanisme existant ; elle ne remplace pas l'export JSON.

## Contrôles effectués
- Intégrité de l'archive ZIP vérifiée.
- Syntaxe JavaScript vérifiée avec `node --check` pour `extensions.js`, `pro-features.js` et `jap-enhancements.js`.
- Identifiants HTML vérifiés : aucun doublon détecté.

Le test fonctionnel complet sur appareils réels (PC, Android et affichage TV) reste à effectuer après déploiement.


## Correctif ergonomie PC — panneau terrains
- La navigation latérale dispose maintenant de sa propre marge : le contenu ne passe plus dessous.
- Le contenu principal et la colonne des terrains occupent deux zones distinctes.
- Le panneau terrains est dans le flux vertical de la page (position absolue dans le document), sans ascenseur interne.
- Le défilement vertical est donc celui de la page entière.
- Le panneau photo reste réservé aux grands écrans et reste masqué sur téléphone / fenêtre réduite.
