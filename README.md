# COMPOSITE

Outil citoyen statique consacré au non-recours aux droits en Belgique : radar des frictions, simulateur de falaise, dossier local de preuves, explorateur, graphe et générateur d’interpellation.

## Principes

- pur HTML, CSS et JavaScript ;
- aucun build, framework, CDN ou service tiers ;
- aucun compte, cookie publicitaire ou traceur ;
- contenu visible par défaut, même si un module JavaScript échoue ;
- stockage local avec import/export JSON ;
- GitHub Pages et PWA hors ligne ;
- paramètres sensibles datés et limites affichées.

## Déployer

Le dépôt contient un workflow GitHub Pages. Dans **Settings → Pages**, choisir **GitHub Actions** comme source si ce n’est pas déjà fait. Toute mise à jour de `main` publiera ensuite le site.

Pour une publication depuis une branche sans Actions, sélectionner **Deploy from a branch**, branche `main`, dossier `/ (root)`.

## Vérifications rapides

1. Ouvrir `index.html` via un petit serveur local ou GitHub Pages.
2. Répondre à plusieurs questions du radar.
3. Modifier ménage, région, salaire et droits dans le simulateur.
4. Ajouter une étape au dossier puis exporter le JSON.
5. Recharger la page et vérifier que le journal est conservé.
6. Tester le graphe au clic, au toucher et avec les flèches du clavier.
7. Générer un courrier et vérifier qu’aucun envoi ne part automatiquement.

## Architecture

- `index.html` : contenu sémantique et interfaces.
- `assets/css/styles.css` : thèmes sombre, clair, contraste et impression.
- `assets/js/data.js` : sources, indicateurs, droits et graphe ; aucune requête réseau.
- `assets/js/app.js` : modules isolés, calculs locaux et portabilité.
- `sw.js` : cache hors ligne versionné.
- `llms.txt`, `sitemap.xml`, `robots.txt` : découvrabilité.

## Sources et prudence

Le registre intégré crédite les sources officielles, scientifiques et les deux prototypes reliés. COMPOSITE ne fournit ni conseil juridique, ni décision d’éligibilité, ni calcul financier officiel. Les montants sociaux sont indexés : ils doivent être revérifiés.

## Licence

Contenu et code sous [CC BY-SA 4.0](LICENSE), afin de préserver la compatibilité avec les projets sources.

