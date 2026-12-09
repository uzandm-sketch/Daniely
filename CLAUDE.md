# Reprise du projet Daniely

## Commencer ici

Lire [README.md](README.md), puis **[AGENTS.md](AGENTS.md)**. Ce dernier contient les consignes détaillées de Daniel sur les matériaux, les griffes, les proportions, les cadrages, les vues portées, les sertis clos et le 360°. Les instructions actuelles de Daniel priment sur la documentation du dépôt.

Référence d’origine : **ChatGPT Sites v258**, commit `b03c4e3f9e3e6c08c9102be20764a68c21631809`, arbre `751cb2f526aac38d1342610f31c04348c95ecc1f`. Cet arbre précède les documents de reprise. [README-SITES.md](README-SITES.md) conserve le README technique initial sans modification.

## Exécution

- Node.js **≥ 22.13.0** et npm ; conserver `package-lock.json`.
- `npm run install:ci` : installation avec le verrou de dépendances.
- `npm run dev` : développement Vinext/Vite, port 5173 par défaut en profil portable.
- `npm run build` : compilation, préparation des médias et assemblage du Worker.
- `npm start` : aperçu local du Worker compilé avec Wrangler ; aucune publication.
- `npm run db:generate` : génération de migrations après évolution du schéma.

Utiliser ces scripts plutôt que substituer des commandes Next : le projet possède des étapes de préparation spécifiques. Choisir des vérifications proportionnées aux fichiers et comportements modifiés, puis préciser ce qui a été effectivement vérifié.

## Repères de code

- `app/page.tsx` porte la navigation par fragments, le catalogue, les fiches, la recherche et le panier. Préserver les liens existants et `/modele/<numero>`.
- `lib/catalog.ts` définit les configurations, les prix, leur validation et les modèles visibles. `lib/model-numbers.ts` porte les références numériques.
- `lib/gallery.ts` sélectionne les médias ; `lib/orbit/` et les composants de visionneuse assurent le 360°.
- `app/personal-creator.tsx`, `lib/personal-creator.ts` et `lib/ring-studio/` composent le créateur de bague.
- `app/api/demandes/route.ts` valide la demande, recalcule les prix et gère les réessais sans duplication. Préserver ces contrôles lors d’un changement de configuration.
- `app/api/atelier/route.ts` protège la lecture des demandes ; `db/schema.ts` et `drizzle/` décrivent leur persistance.

Conserver les trois langues, l’hébreu en RTL, les configurations enregistrées et les numéros de modèles. Les clés locales historiques `avel-lang`, `avel-bag`, `avel-favorites` et `daniely-personal-creator-v1` ont une fonction de compatibilité : prévoir leur migration si elles changent.

## Bijoux et médias

Appliquer les références validées dans `AGENTS.md`, notamment le solitaire rond n° 1 pour les ors et les références propres à chaque famille pour les diamants et griffes. Vérifier les vues concernées dans les trois ors et aux calibres pertinents après une modification visuelle.

Les modèles réservés restent nécessaires à la reprise : ne pas les supprimer parce qu’ils sont absents du catalogue public. La sélection visible est pilotée par `shopCategories` et `reservedDesigns`.

Conserver `public/`, `scripts/assets/` et `design/references/`. `scripts/catalogue-delivery.mjs` calcule des empreintes à partir de `public/`, `lib/`, `scripts/`, `vite.config.ts` et `package-lock.json`. Une modification de ces entrées peut déclencher la préparation complète des médias au build. Examiner ce pipeline avant de lancer une régénération ; ne pas remplacer les caches ou les visuels validés sans besoin lié à la demande. Le budget de l’archive de déploiement Sites est **256 Mio**.

## Données et publication

La base D1 de production et ses demandes clients ne sont pas présentes dans le dépôt. La liaison actuelle est `DB` ; la migration initiale est `drizzle/0000_awesome_eternity.sql`. Suivre [README-SITES.md](README-SITES.md) pour la base locale et ne pas rejouer une migration déjà appliquée.

L’identité utilisée pour l’atelier provient de ChatGPT Sites. Sur un nouvel hébergement, remplacer ce mécanisme par une authentification serveur vérifiée ; ne pas faire confiance à des en-têtes d’identité fournis directement par un visiteur.

L’accès GitHub permet de travailler sur les sources. La publication sur Sites, la configuration de l’hébergement et l’accès aux données sont des opérations distinctes. Préserver `.openai/hosting.json` lors d’une simple modification du site et traiter une migration d’hébergement comme un changement explicite de périmètre. Ne pas inclure de secrets, de fichiers `.env`, d’état local ou d’exports clients dans les commits.

Pour la remise du travail, indiquer les changements, leur effet visible, les vérifications réalisées et les limites restantes. Un push GitHub ne constitue pas une preuve de déploiement ni de connexion d’un autre service.
