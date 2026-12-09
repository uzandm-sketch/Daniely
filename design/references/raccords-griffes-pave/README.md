# Raccords de griffe et de fin de pavé

Étude de profil sur les montures du catalogue Daniely, préparée pour validation visuelle avant publication. Les deux essais sont indépendants.

## Solitaire rond n° 1, 4 ct

Le script redessine le fût des quatre griffes dans le maillage complet du 360°. La jonction avec le corps de bague, le pont, l'assise et l'extrémité ogivale sont conservés. Il faut Python, NumPy et SciPy.

```sh
python design/references/raccords-griffes-pave/griffe-ronde-4ct.py public/models/solitaire-ogive-v1/round/400.ogv /tmp/solitaire-rond-4ct.ogv
```

Aux mêmes trois stations du 360° du rond de 4 ct, les largeurs transversales du fût sous le pont, au milieu du pont et juste au-dessus passent de 1,58 / 1,07 / 1,08 mm à 1,28 / 1,18 / 1,12 mm. Ces relevés décrivent cette géométrie. Les autres tailles et formes ont leurs propres sections.

### Reprise du coude de la pointe

L’essai suivant reprend les quatre extrémités à partir du premier aperçu de 4 ct. La courbure de la face extérieure et les normales du poli sont recalculées, avec un maillage plus fin dans le coude. Sous 15,80 mm, la géométrie reste celle du premier aperçu. Comparer le côté gauche au lacet de 0,67655 rad et au tangage de 0,07908 rad dans la visionneuse.

```sh
python design/references/raccords-griffes-pave/pointe-ronde-4ct.py design/references/griffes-ogive-4ct-apercu.npz /tmp/solitaire-rond-4ct.ogv /tmp/solitaire-rond-4ct-pointe.ogv
```

Le correctif complémentaire `poli-pointe-rond-4ct.patch` intègre le reflet sur la surface de chaque pixel de l’extrémité. Il s’active sur le rond n° 1 de 4 ct. Pour reproduire la comparaison animée, utiliser le rendu du rond en or jaune et une rotation de ±0,155 rad autour du lacet indiqué, au même grossissement dans les deux cas.

## Épaules pavées n° 11 à 20

Le fichier raccord-pave.patch contient la modification proposée du modèle paramétrique, du rendu de galerie et du 360°. Elle maintient les dix-huit pierres de 1,40 mm et raccorde chaque dernier siège à la section du corps lisse. Pour tester l'essai dans une copie de travail à partir de la révision 44f2b9c94, appliquer le patch puis régénérer les vues avec les outils habituels du catalogue.
