# Vision & Architecture — Point de Fuite (WebApp Dessin / Manga)

## 1. Contexte & Déploiement (Contraintes non négociables)
- **Zéro build, zéro dépendance** : HTML/CSS/JS pur (modules ES natifs `<script type="module">` sans bundler, framework ni npm). L'app doit rester légère, portable et tournable en local comme hors ligne.
- **Pipeline de prod** : GitHub → **GitHub Pages** → utilisée en **webapp (PWA) sur iPad** (stylet + tactile), tout en restant fluide à la souris.
- **Chemins strictement relatifs** (`./js/...`, `./css/...`, jamais de `/` en début de chemin) pour fonctionner dans un sous-dossier GitHub Pages.
- **Service Worker (`sw.js`) critique** : pas de `Ctrl+Shift+R` sur une webapp iPadOS, et risque de désynchronisation entre fichiers en multi-modules. Le cache doit être versionné, **nettoyé à l'`activate`** et servir les fichiers code/HTML en **network-first** (réseau prioritaire, cache en secours hors ligne), sans casser la persistance **IndexedDB** des dessins.

## 2. Philosophie & Exigences
- **UI/UX de très haut niveau** : l'interface doit être sobre, lisible, élégante et irréprochable au doigt/stylet (zones de clic adaptées, retours visuels immédiats, gestes naturels, zéro surcharge ou comportement ambigu, cohérence de thème via variables CSS). Ne jamais sacrifier la finition ni l'ergonomie pour aller plus vite.
- **Modularité par registres** : pas de `if` éparpillés ni de variables globales mutées partout. Chaque nouvelle fonctionnalité s'ajoute comme une fiche/module isolé, sans obliger à retoucher tout le reste du code.
- **Performance & sobriété mémoire (cible iPad)** : éviter les boucles pixel par pixel coûteuses, les duplications de canvas plein format et le recompositing complet à chaque frame. L'app doit rester fluide même sur des toiles lourdes ou des projets longs.

## 3. Architecture cible
Découpage en modules ES natifs (`css/app.css` + `js/` : `state`, `history`, `render`, `tools`, `perspective`, `ui-layers`, `io`, `timelapse`, `app`) autour de 4 principes :
1. **Schéma de nœud unique** (`LAYER_DEFAULTS`, fonctions centralisées `cloneNode` / `snapshot` / `restore`) : tout nouveau champ (`blend`, masque, tramage, etc.) est automatiquement pris en compte dans l'historique undo/redo, la duplication, la fusion, l'export PNG et le JSON.
2. **Cache haut/bas pendant le dessin** : au début d'un trait, aplatir une fois ce qui est sous le calque actif (1 canvas) et au-dessus (1 canvas). Pendant le trait, recomposer uniquement 3 couches au lieu de toute la pile.
3. **Brushs par tampons (`stamp`)** : remplacer les calculs pixel (`Math.hypot`) à chaque point par de petits canvas tampons pré-calculés et collés via `drawImage`.
4. **Undo/redo par `dirty rect`** : n'enregistrer que le rectangle réellement modifié (pinceau, gomme, remplissage, courbes), pas des `ImageData` plein format qui saturent la RAM.

## 4. État actuel (acquis & points à corriger)
- **Acquis** : guides/points de fuite avec snapping, sélection/lasso, outils de base + courbes + transformation, groupes imbriquables (3 niveaux max, repliables, couleurs + rails verticaux), masques N&B/alpha rattachés sous leur calque/groupe parent, édition directe dans les masques via `getEditTarget()`, multi-sélection par swipe + `#mselBar`, drag & drop tactile/souris (`.lgrip` + appui long), opacité en tiroir compact, sauvegarde JSON v2 + IndexedDB.
- **Dettes à régler au passage** : `sw.js` encore en `pdf-v1` (stale-while-revalidate sans purge), duplication de groupe (`lDup`) qui ne duplique pas encore récursivement ses enfants, et fonction morte `effectiveColor()` à nettoyer.

## 5. Ordre des futurs chantiers
1. **Socle** : `sw.js` *network-first* + purge cache + découpage en modules ES + schéma de calque unique + cache haut/bas + undo `dirty rect`.
2. **Modes de fusion** : champ `blend` mappé directement sur `ctx.globalCompositeOperation` (coût GPU quasi nul).
3. **Système de brush** : fiches paramétrables en JSON (taille, espacement, grain, pression, inclinaison, texture) rendues via tampons pré-calculés (`stamp`).
4. **Tramage (manga)** : **non destructif** — masque alpha + paramètres procéduraux (`LPI`, angle, forme, densité) générés via `CanvasPattern` répétitif (aucune texture plein format stockée).
5. **Gestion de BD** : cases en vecteurs (polygones JSON utilisés via `clip()`) + multi-pages paresseux (**1 seule page active en RAM**, les autres dorment dans IndexedDB avec juste une vignette).

## 6. Règle de travail pour toute IA intervenant sur le projet
- Rester pragmatique, direct et économe (pas de sur-ingénierie, pas de réécriture inutile).
- Vérifier systématiquement les impacts sur le tactile/stylet iPad, la mémoire, l'historique undo/redo, les masques/groupes, la sauvegarde JSON/IndexedDB et l'export PNG.
- À chaque ajout ou renommage de fichier, mettre à jour `sw.js` (liste de cache et numéro de version).
- Valider le code proprement (syntaxe, absence d'erreurs cachées) et signaler clairement ce qui n'a pas pu être testé en condition réelle sur iPad.
