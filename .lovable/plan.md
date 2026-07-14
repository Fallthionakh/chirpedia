## Objectif
Afficher immédiatement la fenêtre « Nouveau rendez-vous » dès que l'utilisateur choisit « Rendez-vous de suivi » dans « Issue de la consultation », sans attendre le clic sur Enregistrer/Mettre à jour.

## Changement
Fichier : `src/routes/_authenticated/consultations/nouveau.tsx`

1. Dans le `<select>` de l'issue, ajouter un `onChange` qui, quand la valeur passe à `rdv_suivi`, ouvre immédiatement `RendezVousDialog` (`setRdvOpen(true)`), en plus de mettre à jour `f.statut`.
2. Retirer le déclenchement de `setRdvOpen(true)` dans `doSave` (après la sauvegarde) pour l'issue `rdv_suivi` — le RDV est désormais créé avant l'enregistrement de la consultation.
3. Ajuster le `onClose` du `RendezVousDialog` : ne plus rediriger automatiquement vers le dossier patient (l'utilisateur doit revenir sur le formulaire pour cliquer Enregistrer/Mettre à jour). Simplement fermer le dialogue.
4. Conserver le mapping DB `rdv_suivi → termine` dans le payload de sauvegarde (contrainte SQL inchangée).

## Comportement final
- Choix « Rendez-vous de suivi » → dialogue RDV s'ouvre tout de suite.
- L'utilisateur saisit et enregistre le RDV → dialogue se ferme, formulaire consultation reste ouvert.
- L'utilisateur clique Enregistrer/Mettre à jour pour finaliser la consultation.
- Si l'utilisateur ferme le dialogue sans créer le RDV, il peut le rouvrir en re-sélectionnant l'issue (ou on garde la sélection telle quelle).

## Vérification
Test navigateur : ouvrir `/consultations/nouveau`, sélectionner un patient, changer l'issue en « Rendez-vous de suivi » → confirmer que le dialogue s'ouvre immédiatement.