# Profils de bracelets et de colliers

Chaque plaque est calculée depuis le maillage de présentation de la variante.
Le modèle à griffes du bracelet associe le chaton du pendentif correspondant
à deux attaches de la chaîne Forza de 1,8 mm. L’archive contient les dix
modèles à 1 ct pour la rotation libre. La galerie conserve sa photo au poignet.
Sur la marquise du bracelet, le rail inférieur descend de 0,10 mm pour dégager
la culasse. Les maillages servent à la présentation du bijou.

Depuis la racine du projet, avec Embree 4, g++, Python, NumPy, SciPy et Pillow
avec le codec AVIF, exécuter les commandes suivantes.

```sh
tmp=$(mktemp -d)
tool=scripts/profile-studio
g++ -O3 -fopenmp "$tool/trace.cpp" -l:libembree4.so.4 -o "$tmp/trace"
node --import tsx "$tool/heads.mjs" "$tmp"
python "$tool/prongs.py" "$tmp"
node --import tsx "$tool/export.mjs" "$tmp"
python "$tool/encode.py" "$tmp" public/images/profiles-studio "$tmp/trace" 'halo|solitaire|pendant-marquise-[0-9]|chain'
node "$tool/index.mjs"
node --import tsx "$tool/verify.mjs"
node --import tsx "$tool/bezel-check.mjs"
```

Le troisième argument facultatif de la commande d’export est un filtre sur
le nom du maillage. Le dernier argument de la commande de rendu sélectionne
les plaques à recalculer. Relancer l’indexation après tout remplacement.
Une plaque propre à une forme, un carat et un entourage fournit les trois
finitions métalliques. Le vérificateur contrôle les chemins, l’empreinte des
fichiers et les pixels des pierres dans les trois finitions.
