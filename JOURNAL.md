# Journal (entrée la plus récente en haut)

## ROADMAP (à faire dans cet ordre, du plus simple au plus dur)
Règles : une étape = un commit = un push, CACHE incrémenté dans sw.js, puis case cochée et note ici. Ne jamais mélanger deux étapes. Vérifier si la fonction existe déjà avant de coder. Pas de tests coûteux (node --check suffit), indiquer ce qui reste à tester sur iPad. S arrêter proprement : jamais de code à moitié écrit dans un commit.

- [x] 0. Vérifié : aucun fichier de code modifié dans git status (seuls AGENTS.md, CLAUDE.md, GEMINI.md, JOURNAL.md sont non suivis). Les modes/réglages Liquify sont déjà dans b4c855c (cache pdf-v23), détails ci-dessous.
- [x] 1. Renommer les calques (cache pdf-v24).
- [x] 1b. BUG : dupliquer un calque avec une sélection active duplique tout le calque. Attendu : le nouveau calque ne contient que la zone sélectionnée (sans sélection, comportement actuel). Commit à part (cache pdf-v27).
- [x] 2. Préréglages de dimensions à la création d un nouveau fichier (cache pdf-v25).
- [x] 3. Variante de gomme : la pression règle uniquement la taille (opacité fixe). Garder la gomme actuelle (cache pdf-v26).
- [r] 4. Option d anticrénelage pour les pinceaux et la gomme (existe déjà pour Encre seulement) (cache pdf-v28).
- [r] 5. Historique plafonné en mémoire (environ 200 Mo, au moins quelques retours gardés) au lieu de 30 entrées fixes. js/history.js. Libérer aussi les canvas temporaires (cache pdf-v29).
- [ ] 6. Outil Ligne (droite), compatible avec l aimantation aux points de fuite.
- [ ] 7. Onglet Paramètres, puis ligne par maintien façon Procreate (tracer, maintenir le stylet immobile, le trait devient droit), désactivable dans cet onglet.
- [ ] 8. Transformation : la rotation manque, notamment sur une sélection. Ajouter une poignée de rotation, au plus proche voisin, avec undo correct.
- [ ] 9. Fluidité avec une vingtaine de calques : mettre en cache les calques sous et au-dessus du calque actif (js/render.js). Attention aux modes de fusion, groupes, masques, trames, invalidation. Le plus délicat.
- [r] Hors roadmap — Timelapse (module autonome `js/timelapse.js`, IndexedDB dédiée `pdf-timelapse`, lecteur/timeline et export `MediaRecorder`, cache `pdf-v30`).

Pas de passage à WebGL.


## Hors roadmap : Timelapse
- Fait : ajout du module autonome `js/timelapse.js` (zéro dépendance) : captures événementielles compressées (WebP avec vérification réelle de `blob.type`, repli JPEG) dans une base IndexedDB dédiée (`pdf-timelapse`), décimation adaptative bornant le stockage à `MAX_FRAMES = 1000` (stride × 2 en gardant 1re et dernière frame), lecteur/timeline dans le modal `#dTl`, options persistées (`localStorage` `pdf-tl-opts` : activation auto, inclusion undo/redo, résolution 720/1080/1440p, 15/24/30/60 fps), double confirmation sur **Effacer**, export vidéo `MediaRecorder` MP4/WebM via `#tlPreview.captureStream()` et `save()` (`navigator.share`). Branchements : icône `timelapse` + `tlCanvas`/`tlCtx`/`tlBusy` + callbacks `tlMark`/`tlPause`/`tlReset` et protection dans `freeTempCanvases()` (`js/state.js`), déclencheurs dans `js/history.js`, export `composed()` (`js/render.js`), export `save()` avec MIME `video/mp4`/`video/webm` et `tlReset` sur nouveau document (`js/io.js`), entrée menu + modal `#dTl` (`index.html`), styles (`css/app.css`). Correctifs d'intégration : appel `initTimelapse()` au démarrage et `S.cb.tlPause?.()` sur `visibilitychange` (`js/app.js`), garde `if (opts.enabled)` sur `S.cb.tlReset` lors de l'activation depuis le modal (`js/timelapse.js`), ajout de `./js/timelapse.js` et cache `pdf-v30` (`sw.js`).
- Fichiers : `js/timelapse.js`, `js/app.js`, `js/state.js`, `js/history.js`, `js/render.js`, `js/io.js`, `index.html`, `css/app.css`, `sw.js`, `ARCHITECTURE.md`, `JOURNAL.md`.
- À tester sur iPad : passage effectif au cache `pdf-v30` et ouverture du modal hors ligne ; activation auto, dessin, fermeture/reprise de la PWA et reprise des captures dès le premier trait sans rouvrir le modal ; désactivation puis création d'un nouveau document (les frames existantes doivent rester intactes) ; lecture (`▶`/`❚❚`), scrub de la timeline, annulation et export vidéo MP4/WebM via la feuille de partage ; double tap sur **Effacer** et absence de zoom clavier sur les `<select>`.

## Étape 5 : Historique plafonné en mémoire et libération des canvas temporaires
- Fait : remplacement du plafond fixe `MAX_UNDO = 30` dans `js/history.js` par un plafond mémoire `MAX_UNDO_BYTES = 200 Mo` avec `MIN_UNDO = 5` (au moins 5 retours gardés même sur très grande toile) et `MAX_UNDO = 200` (garde-fou pour les instantanés d'état). Ajout de `freeTempCanvases()` dans `js/state.js` pour libérer `pickCanvas`, `liveMaskCanvas`, `layerWorkCanvas` et `grpPool` (`width = height = 0`) lors d'un `setSize()` et du passage en arrière-plan (`visibilitychange` dans `js/app.js`). Libération de `pickCanvas` en fin de pipette (`endPick`) et de remplissage (`floodFillAt`) dans `js/tools.js`. Cache `pdf-v29`.
- Fichiers : `js/history.js`, `js/state.js`, `js/tools.js`, `js/app.js`, `sw.js`, `JOURNAL.md`.
- À tester sur iPad : enchaîner de nombreux traits / remplissages / transformations sur une grande toile et vérifier que l'undo/redo reste fluide sans crash Safari, que les 5 derniers retours sont toujours disponibles même après des opérations lourdes, que la pipette et le pot de peinture refonctionnent correctement après libération de `pickCanvas`, et que la reprise après mise en arrière-plan de la PWA est propre.

## Étape 4 : Anticrénelage pour les pinceaux et la gomme
- Fait : généralisation de l'option `aa` (défaut `true`, persistée dans `localStorage` `pdf-tool-opts`) à `fin`, `gras` et `gomme` en plus d'`encre`. Dans `dab()` (`js/tools.js`), `hard = S.toolOpts[cur.t]?.aa === false` coupe strictement sur `dist > r` (`cv = 1`, rayon min `0.72 px`) y compris pour `gras` dont `soft(r)` est plus large. Boutons `fin` et `gras` passés en `has-props`, ouverture du panneau `#toolProps` au re-clic dans `js/app.js`, helper `aaBtn()` partagé entre `encre`, `fin`, `gras` et `gomme`. Cache `pdf-v28`.
- Fichiers : `index.html`, `js/state.js`, `js/app.js`, `js/tools.js`, `sw.js`, `JOURNAL.md`.
- À tester sur iPad : re-taper sur Crayon fin, Crayon gras et Gomme pour vérifier l'ouverture du panneau et le toggle Anticrénelage, tracer/effacer zoomé à fond avec AA activé vs désactivé (y compris à petite taille 1–2 px et en diagonale), vérifier la persistance après rechargement.

## Étape 1b : Duplication d'un calque avec sélection active
- Fait : dans `$('lDup').onclick` (`js/ui-layers.js`), si `hasSel()` est vrai sur un calque normal, application de `S.selMask` via `destination-in` sur le canvas du nouveau calque (puis retour en `source-over`) et message de confirmation. Sans sélection (et pour les groupes), comportement inchangé. La sélection reste active après duplication (même logique que `lMask`). Cache `pdf-v27`.
- Fichiers : `js/ui-layers.js`, `sw.js`, `JOURNAL.md`.
- À tester sur iPad : tracer une sélection (lasso), dupliquer un calque dessiné et vérifier que le nouveau calque ne contient que la zone sélectionnée (bords nets/anti-crénelés conservés), vérifier l'undo/redo, tester sur un calque avec masque et sans sélection, et vérifier la persistance après rechargement.

## Étape 3 : Variante de gomme (pression sur la taille, opacité fixe)
- Fait : panneau de réglages au re-clic sur l'outil Gomme (`has-props`, `#toolProps`), persistance dans `localStorage` (`pdf-tool-opts` -> `gomme: { mode: 'opacity' | 'size', min: 15 }`). Mode `Opacité` inchangé par défaut (taille fixe, opacité selon pression). Mode `Taille` : opacité strictement fixe selon le curseur latéral, taille modulée par la pression avec curseur `Taille minimale` (0–100 %, défaut 15 %) et espacement dynamique dans `paintTo` pour garder des traits continus même fins. Double-tap affiche le mode actif (`Gomme (opacité)` / `Gomme (taille)`). Cache `pdf-v26`.
- Fichiers : `index.html`, `js/state.js`, `js/tools.js`, `js/app.js`, `sw.js`, `JOURNAL.md`.
- À tester sur iPad : re-cliquer/re-taper sur Gomme pour ouvrir le panneau, basculer entre Opacité et Taille, vérifier que la pression change uniquement la taille en mode Taille (et qu'à opacité < 100 % la transparence reste uniforme sans accumulation dans un même trait), régler Taille minimale (0 % à 100 %), vérifier le double-tap rapide et la persistance après rechargement, ainsi que le fonctionnement sur un masque et avec une sélection.

## Étape 2 : Préréglages de dimensions
- Fait : registre `PRESET_GROUPS` dans `js/io.js` (17 formats répartis en 3 groupes : Impression & Manga dont A5/A4/A3 200 DPI/B5/B4 200 & 300 DPI/US Comic, Écran & Vidéo dont FHD/QHD/4K/iPad, Web & Réseaux dont Carré/4:5/9:16/Webtoon ; A3 300 DPI omis car 17,4 Mpx > limite 16,7 Mpx). Correction du DPI figé sur les préréglages mm/cm (chaque préréglage physique impose son DPI), synchronisation automatique vers « Sur mesure » quand les champs changent, bouton Portrait/Paysage (⇄), formats personnalisés sauvegardés/supprimables dans `localStorage` (`pdf-presets`, sans `prompt()`), estimation mémoire par calque dans `#nInfo`, boutons Créer/Sauver désactivés si taille invalide, police 16px anti-zoom iOS. Cache `pdf-v25`.
- Fichiers : `index.html`, `js/io.js`, `css/app.css`, `sw.js`, `JOURNAL.md`.
- À tester sur iPad : ouvrir Nouveau, parcourir les groupes de formats, vérifier A3/B4/B5/4K/iPad et l'absence de zoom clavier sur L/H/DPI/nom, inverser Portrait/Paysage, enregistrer puis supprimer un format personnalisé (et sa persistance après rechargement), vérifier la désactivation de Créer sur une taille hors limite (ex. 9000 px ou 5 px).

## Étape 1 : Renommer les calques
- Fait : champ `Nom` dans le tiroir d'options du calque/groupe (bouton %) + bouton valider ; double-clic sur le nom ouvre et sélectionne le champ (desktop). Undo/redo géré dans `snapshotState`/`restoreState` (`js/state.js`), sauvegarde JSON/IndexedDB inchangée (`name` déjà sérialisé). Taille police 16px pour éviter le zoom iOS. Cache `pdf-v24`.
- Fichiers : `js/state.js`, `js/ui-layers.js`, `css/app.css`, `sw.js`, `JOURNAL.md`.
- À tester sur iPad : ouvrir tiroir % d'un calque et d'un groupe, éditer le nom au clavier virtuel, valider par Entrée et par le bouton coche, vérifier l'absence de zoom automatique, la mise à jour du sous-titre du masque, undo/redo, persistance après rechargement.

## Audit fluidité (en cours)
Demande : après une longue session, seul le canevas saccade (interface fluide), puis ça revient. Trouver méthodiquement les failles d optimisation, sans modifier le code.
Étapes : 1. boucle de rendu (js/render.js) 2. gestes et tracé (app.js, tools.js) 3. mémoire (historique, canvas, sauvegarde) 4. questions sur l environnement, puis propositions.
Fait (lecture du code, rien mesuré, aucun code modifié) :
- Historique : 30 entrées avant/après sans limite mémoire (history.js).
- getImageData plein canevas : remplissage, sélection, transformation, courbes, liquify (tools.js).
- Hachures de sélection : redessin toutes les 50 ms (render.js).
- Sauvegarde auto : réencodage PNG des calques modifiés 4 s après (io.js).
- Canvas temporaires de transformation non libérés explicitement.
Reste : réponses de l utilisatrice sur l environnement, mesure, puis correctifs après accord.

## Liquify : ajouter des options
Demande : l'outil est trop limité, il faut pouvoir bien modifier et ajuster un dessin.
Fait : version « pousser » (commit 623867b, cache pdf-v21), fonctionne. Code : section liquify de js/tools.js.
État vérifié dans git log (b4c855c, cache pdf-v23, poussé sur origin/main) et js/tools.js / js/state.js :
- Fait : 6 modes (Pousser, Tourbillon +, Tourbillon -, Pincer, Gonfler, Reconstruire ; actifs aussi stylet immobile sauf Pousser), panneau mode au re-clic sauvegardé dans localStorage (pdf-tool-opts), respect sélection, undo/redo pixels par zone (pushPixelRect), rendu plus proche voisin. node --check OK (tools.js, state.js, app.js, sw.js).
- Non fait (absent de b4c855c) : mode Lisser ; réglages dureté, calque/tous visibles, rendu net/lissé, Tout restaurer ; champ de déformation conservé entre gestes et undo/redo du champ ; prise en compte explicite de alpha verrouillé (à vérifier).
- À tester sur iPad : les 6 modes au stylet (glissé et immobile), panneau de réglages et persistance, sélection, masques, undo/redo, mémoire sur grande toile.
- Note CACHE : pas d incrément de sw.js (pdf-v23) à l étape 0 car aucun fichier applicatif n a changé.
Roadmap :
1. Modes Pousser, Gonfler, Pincer, Tourner (2 sens), Lisser, Restaurer (actifs aussi stylet immobile, sauf Pousser).
2. Panneau de réglages : mode, dureté, calque actif ou tous les visibles, rendu net ou lissé, Tout restaurer.
3. Champ de déformation conservé entre les gestes, rééchantillonnage depuis l'image d'origine (pas de dégradation).
4. Undo/redo restaurant pixels et champ ; réglages sauvegardés ; cache pdf-v22.
Attention : sélection, alpha verrouillé, masques, mémoire sur iPad.
