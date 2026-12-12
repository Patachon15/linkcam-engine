# LinkCam engine

Moteur caméra **gratuit et open source** pour [DartLink](https://dartlink.be) : un téléphone posé devant une cible en acier compte les fléchettes et envoie les scores à l'écran DartLink.

**Page en ligne :** https://patachon15.github.io/linkcam-engine/

## D'où vient ce moteur

Toute la partie vision (modèle de détection, repérage automatique de la cible, correction de l'objectif, suivi des fléchettes) vient d'**[InstaDarts](https://github.com/Instadarts/instadarts)**, un projet open source sous licence **GNU AGPL-3.0**. Merci à ses auteurs.

- Version reprise : InstaDarts v1.2.7, commit `a455d7f8c5c7df2b37f7d08fefac970ec9e74ea0` (voir `UPSTREAM_COMMIT.txt`).
- Les modèles `public/models/s_960.tflite` et `s_1280.tflite` sont ceux d'InstaDarts, sous la même licence.

Ce dépôt est donc lui aussi sous **AGPL-3.0-only** (fichier `LICENSE`). Toute personne qui utilise la page peut en obtenir le code source complet ici.

## Comment ça marche

1. Sur l'écran DartLink, choisir la caméra téléphone : un code et un QR code s'affichent.
2. Le QR code ouvre cette page sur le téléphone avec `?cam=CODE`.
3. Le téléphone filme la cible, détecte chaque fléchette et envoie à DartLink, par une liaison directe (PeerJS) :
   - `{ "t": "dart", "label": "T20" }` pour chaque fléchette (`S`, `D`, `T` + numéro, `SB`, `DB`, `miss`) ;
   - `{ "t": "takeout" }` quand les fléchettes sont retirées.

**Aucune image ne quitte le téléphone.** Seuls ces petits messages sont envoyés.

DartLink est une application distincte : elle reçoit seulement ces messages et ne contient aucun code de ce dépôt.

## Ce qui a été modifié par rapport à InstaDarts

| Fichier | Changement |
|---|---|
| `src/client/vision/model.ts` | Chemin du runtime WASM relatif à la base Vite (hébergement dans un sous-dossier). |
| `src/client/vision/visionRuntime.ts` | Chemins des modèles relatifs à la base Vite. |
| `src/client/lib/appConfig.ts` | Remplacé : sans serveur ni React, renvoie les valeurs par défaut d'InstaDarts. |
| `src/engine/*`, `index.html` | Nouveaux : page caméra en français, comptage avec une caméra, liaison PeerJS vers DartLink. |
| `vite.config.ts`, `package.json`, `.github/workflows/pages.yml` | Nouveaux : construction et publication sur GitHub Pages. |

Les autres fichiers repris sont inchangés. Les fichiers non utilisés par le moteur (serveur de match, interface React, modes de jeu) n'ont pas été repris.

## Construire soi-même

```
npm install
npm run dev      # développement
npm run build    # produit dist/
```

## Licence

Copyright © InstaDarts contributors (code et modèles d'origine).
Copyright © 2026 Patrick Indeherberg (modifications et page caméra).

Ce programme est un logiciel libre : vous pouvez le redistribuer et/ou le modifier selon les termes de la GNU Affero General Public License version 3, publiée par la Free Software Foundation. Il est distribué sans aucune garantie. Voir `LICENSE`.

DartLink n'est pas affilié à InstaDarts ni à Gran Darts.
