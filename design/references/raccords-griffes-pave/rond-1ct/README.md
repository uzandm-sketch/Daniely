# Solitaire rond n° 1, 1 ct

Étude des quatre fûts de la monture d’atelier 9434. Le contrôle de profil utilise la vue Exocad transmise par Daniel et le STL avant sertissage de l’atelier dans `scripts/assets/workshop-9434-round-1ct.stl.gz`. La référence présente un fût rond dont la largeur décroît progressivement en remontant vers le pont. Les extrémités rabattues suivent la pierre du modèle serti.

Le script d’export utilise la même source de 1 ct, la même ogive et la même condition de profil de panier que la visionneuse du catalogue. À lancer depuis la racine du site avec les dépendances habituelles.

```sh
node --import tsx design/references/raccords-griffes-pave/rond-1ct/exporter-monture.mjs /tmp/rond-1ct-avant.ogv 100
python design/references/raccords-griffes-pave/rond-1ct/fut-rond.py /tmp/rond-1ct-avant.ogv /tmp/rond-1ct-apres.ogv
```

Vérification de la silhouette de la griffe de devant sur le modèle complet en or jaune : lacet 0,81043 rad, tangage 0,063715 rad. La capture d’origine correspond à 75,323 pixels par millimètre du plan projeté. Contrôler la continuité des flancs au départ de l’anneau, au bas, au milieu et au haut du pont, puis sur les angles adjacents. Vérifier également le métal seul. Les fichiers de ce répertoire sont un essai de dessin préalable à la publication.
