# Ligne de conduite collective

Ce projet est maintenu par plusieurs agents qui se relaient sans partager leur contexte. Ces règles sont obligatoires pour tous. Objectif : n'importe qui doit pouvoir reprendre le travail à tout moment.

## Avant d'agir
1. Lire ce fichier, JOURNAL.md, ARCHITECTURE.md, puis `git status` et `git diff`.
2. Écrire la roadmap précise dans JOURNAL.md et l'annoncer à l'utilisatrice : demande, ce que tu comptes faire, étapes, fichiers touchés, choix techniques et pourquoi.

## Pendant
- Mettre le Journal à jour après chaque étape : fait, en cours, reste à faire, problèmes.
- Si le plan change, l'écrire avant de continuer.

## En partant (même si le travail est inachevé)
- Noter l'état exact : ce qui marche, ce qui n'a pas été testé, la prochaine action, ce qui est commité ou poussé.

## Maintenabilité
- Code lisible, cohérent avec l'existant ; commenter le pourquoi des choix non évidents.
- Mettre à jour ARCHITECTURE.md si la structure change.
- Commits petits et explicites. Incrémenter CACHE dans sw.js quand l'application change.

## Rôles
- Utilisatrice : donne les demandes, teste sur iPad, valide.
- Claude (orchestrateur) : découpe en tickets dans JOURNAL.md, fixe l'ordre, relit les commits des tickets risqués. Ne code pas pendant que l'exécutant code.
- Gemini (exécutant) : code un ticket à la fois, commite, rend compte. Ne change pas l'ordre et ne saute aucun ticket.

## Tickets
- Relire JOURNAL.md avant CHAQUE ticket, des tickets ont pu être ajoutés. Prendre le premier non terminé.
- Format d'un nouveau ticket : problème, résultat attendu, fichiers probables, à ne pas toucher.
- États : [ ] à faire, [~] en cours, [r] codé, à tester, [x] validé par l'utilisatrice.
- Rapport après chaque ticket, trois lignes : fait, à tester sur iPad, blocage.
