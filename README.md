# Daniely Fine Jewelry

Site de joaillerie sur commande : catalogue configurable, photographies studio et portées, visionneuses 360°, créateur de bague et demandes de devis. L’interface propose le français, l’hébreu avec affichage de droite à gauche et l’anglais.

## Référence du projet

Les sources de référence correspondent à la **version 258 de ChatGPT Sites** :

- Commit source : `b03c4e3f9e3e6c08c9102be20764a68c21631809`.
- Arbre Git source : `751cb2f526aac38d1342610f31c04348c95ecc1f`.
- Cet arbre désigne les fichiers d’origine, avant l’ajout de la documentation de reprise.

Lire [AGENTS.md](AGENTS.md) avant de modifier les bijoux ou leurs visuels. [CLAUDE.md](CLAUDE.md) indique les points de reprise pour Claude Code. Le README technique d’origine est conservé intégralement dans [README-SITES.md](README-SITES.md).

## Démarrage local

Prérequis : **Node.js ≥ 22.13.0**, npm et Git. Utiliser le fichier `package-lock.json` fourni.

```sh
npm run install:ci
npm run dev
```

Sur un clone propre, le profil portable démarre Vinext sur `http://localhost:5173`. Utiliser les scripts du projet : ils configurent le moteur, les ressources et les liaisons locales.

Pour compiler, puis prévisualiser le Worker produit :

```sh
npm run build
npm start
```

`npm start` lance Wrangler en local et affiche son adresse ; cette commande ne déploie pas le site. **Le build comprend aussi la préparation des médias** : il réutilise les caches vérifiés lorsque les empreintes correspondent et peut relancer leur traitement après une modification des entrées. Les détails des profils d’exécution et des migrations locales sont dans [README-SITES.md](README-SITES.md).

## Architecture

L’application utilise **React 19, TypeScript, Vinext/Vite et Tailwind CSS**. Les routes suivent les conventions Next ; le serveur de production est un Cloudflare Worker.

| Emplacement | Rôle |
| --- | --- |
| `app/page.tsx` | Navigation principale, catalogue, fiches, recherche, panier et demande de devis |
| `app/maison-home.tsx`, `app/globals.css`, `public/brand/` | Accueil et identité graphique |
| `lib/catalog.ts`, `lib/model-numbers.ts` | Modèles, références, options, prix et validation des configurations |
| `lib/gallery.ts`, `app/product-gallery.tsx` | Sélection et présentation des photographies |
| `lib/orbit/`, `app/orbit-stage.tsx`, `app/solitaire-spin.tsx` | Modèles et rendu 360° |
| `app/personal-creator.tsx`, `lib/personal-creator.ts`, `lib/ring-studio/` | Créateur de bague et composition de sa géométrie |
| `app/api/demandes/route.ts`, `app/api/atelier/route.ts` | Enregistrement des demandes et lecture par l’atelier |
| `db/`, `drizzle/` | Schéma et migration de la base D1 |
| `worker/index.ts`, `vite.config.ts`, `.openai/hosting.json` | Exécution et configuration de l’hébergement Sites |

La navigation utilise principalement les fragments `#accueil`, `#collection`, `#collection/<catégorie>`, `#piece/<id>`, `#personal-creator`, `#favoris`, `#panier` et `#guide`. `/modele/<numero>` redirige vers une fiche ; `/atelier` présente les demandes au propriétaire autorisé.

## Catalogue et médias

Les configurations dépendent du modèle : trois couleurs d’or, titre, taille ou longueur, poids de la pierre centrale, calibre et sertissage. Les montants sont affichés en shekels ; les modèles sans prix renseigné passent par une demande de devis.

Les médias et leurs sources se trouvent dans `public/images/`, `public/models/`, `public/material-masks/`, `scripts/assets/` et `design/references/`. **Conserver les modèles en réserve et les caches de livraison** : `shopCategories` et `reservedDesigns`, dans `lib/catalog.ts`, pilotent la sélection visible. La compilation retire de la livraison certains médias non publiés tout en conservant leurs sources.

`scripts/catalogue-delivery.mjs` prépare et vérifie la livraison. Le pipeline ajuste l’archive Sites à son budget de **256 Mio** ; ce budget ne désigne pas la taille totale des sources.

## Données et hébergement

Le catalogue est défini dans le code et les fichiers JSON. La langue, le panier, les favoris et le brouillon du créateur sont conservés dans le navigateur avec `localStorage`.

Les demandes de devis sont enregistrées côté serveur dans **Cloudflare D1**, via la liaison `DB`, table `jewelry_requests`. Le dépôt fournit le schéma et la migration, **sans données clients de production**. Une base locale doit recevoir la migration pour traiter les demandes.

L’accès à `/api/atelier` dépend de l’identité injectée par ChatGPT Sites et du contrôle du propriétaire. Un autre hébergement nécessite d’adapter cette authentification et la base. La configuration actuelle ne déclare aucun bucket R2.

**Accéder au code sur GitHub ne donne pas automatiquement accès à la base, aux comptes d’hébergement ni au déploiement.** Un commit ou une modification par Claude ne publie pas, à lui seul, une nouvelle version du site.
