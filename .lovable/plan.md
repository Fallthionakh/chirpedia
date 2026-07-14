## Objectif

Renforcer le champ « Statut / Issue de la consultation » dans `consultations/nouveau.tsx` pour qu'il déclenche les actions correspondantes à l'enregistrement, et gérer une limite de 30 rendez-vous de consultation par jour.

## Modifications

### 1. Ajouter l'option « Rendez-vous de suivi » dans l'issue de la consultation
Dans `src/routes/_authenticated/consultations/nouveau.tsx` :
- Ajouter `"rdv_suivi"` à l'union de types du champ `statut` local (UI uniquement — en base la consultation sera enregistrée avec `statut = "termine"` pour rester compatible avec la contrainte SQL existante, et l'action déclenchera l'ouverture du dialog RDV).
- Nouvelle option dans le `<select>` : « Rendez-vous de suivi ».

### 2. Actions automatiques au clic sur Enregistrer / Mettre à jour
Dans la fonction `doSave` :
- Après enregistrement réussi de la consultation :
  - Si l'issue = **Hospitalisé** → rediriger vers `/hospitalisations/nouveau?patient_id=…&consultation_id=…` (pré-remplissage déjà en place) pour créer l'hospitalisation.
  - Si l'issue = **Rendez-vous de suivi** → vérifier la limite (voir §3), puis ouvrir `RendezVousDialog` (état `rdvOpen`) avec le patient courant et `defaultMotif` = diagnostic principal. Après création, rediriger vers le dossier patient.
  - Autres statuts : comportement actuel inchangé.

### 3. Limite de 30 rendez-vous par jour
Avant d'ouvrir le `RendezVousDialog` (déclenchement depuis l'issue « Rendez-vous de suivi ») :
- Compter dans `rendez_vous` les RDV du jour cible avec `type = 'consultation'` et `statut != 'annule'`.
- Le comptage se fait dans le dialog lui-même à chaque changement de date : afficher un compteur `X / 30 RDV ce jour`.
- Si `count >= 30` :
  - Désactiver le bouton « Enregistrer » et afficher une bannière d'avertissement.
  - Afficher un bouton secondaire « Forcer l'ajout » qui débloque l'enregistrement (le RDV est alors créé malgré la saturation, avec `commentaire` préfixé « [Forçage : jour saturé] »).

Extension du composant `RendezVousDialog` :
- Nouvelle prop optionnelle `enforceConsultationCap?: boolean` (activée depuis la consultation).
- Requête légère `count` sur `rendez_vous` filtrée par `date_rdv` et `type='consultation'` (avec `head: true, count: 'exact'`).
- État local `forceAdd` pour la surcharge manuelle.

## Détails techniques

- Ordre de sauvegarde : consultation d'abord (pour lier via `consultation_id` si nécessaire), puis action complémentaire (hospitalisation ou RDV).
- Le statut UI `rdv_suivi` est mappé à `termine` avant l'INSERT/UPDATE Supabase pour ne pas violer la contrainte `consultations_statut_check`.
- Aucune migration nécessaire : la table `rendez_vous` possède déjà `type`, `date_rdv`, `statut`.
- Aucune modification des autres modules (VPA, hospitalisations, programme opératoire).
