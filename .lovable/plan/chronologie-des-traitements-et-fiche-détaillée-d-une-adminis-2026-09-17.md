# Chronologie des traitements et fiche détaillée d'une administration

## Ce que verra le soignant

Dans l'onglet Traitements de l'hospitalisation, un nouvel onglet **Chronologie** affiche toutes les administrations du séjour dans l'ordre du temps, groupées par jour :

```text
Mercredi 17/09/2026
  07:35  Amoxicilline-acide clavulanique IV · 960 mg      [Rattrapée]  oubli
  09:41  Sérum glucosé 5% 500 ml                          [Fait]       bien toléré
  15:11  Amoxicilline-acide clavulanique IV · 960 mg       [En retard]
```

Chaque ligne indique l'heure prévue, le traitement, une pastille d'état et le début de l'observation. Les états repris sont : **À l'heure**, **En retard**, **Rattrapée**, **Non administrée**, **À faire**, **Suspendu**. Un repère visuel sépare le passé du futur (prochaine prise mise en avant).

## Fiche détaillée sur « Voir »

Cliquer sur une ligne (chronologie) ou sur « Voir » dans le tableau de contrôle ouvre une fiche de lecture qui regroupe :

- **Traitement** : nom, dosage, forme et voie, rythme, durée, instructions, éventuels ajouts de perfusion.
- **Prescripteur** : nom du soignant qui a prescrit, avec la date de prescription.
- **Administration** : heure prévue, heure réelle, écart (« à l'heure », « retard de 2 h 15 »), état, motif de régularisation s'il y en a un, et nom de la personne qui a administré ainsi que celle qui a régularisé.
- **Observation** : le texte saisi lors de l'administration.
- Un bouton **Modifier** rouvre la saisie habituelle pour les personnes autorisées ; sinon la fiche reste en lecture seule.

Aujourd'hui « Voir » ouvre directement le formulaire de saisie ; il ouvrira désormais la fiche détaillée, la saisie restant accessible depuis le bouton Modifier.

## Point à régler : les noms

Les noms des soignants ne sont actuellement lisibles que par l'intéressé et les administrateurs, donc « Prescripteur » et « Administré par » s'afficheraient vides. Une petite évolution de la base permettra à tout utilisateur connecté de lire uniquement le prénom et le nom du personnel (jamais l'e-mail ni les autres informations de compte).

## Détails techniques

- Migration : fonction `public.staff_names(_ids uuid[]) returns table(id uuid, prenom text, nom text)` en `security definer`, `set search_path = public`, `grant execute to authenticated`. Aucune modification des politiques existantes de `profiles`.
- Nouveau `src/components/TimelineTraitements.tsx` : charge les mêmes exécutions que `SurveillanceTraitements` (mêmes filtres patient / hospitalisation, `deleted_at is null`), y ajoute `traitements.cree_par`, `traitement_executions.done_by`, `regularise_par`, `regularise_le`, résout les noms via `staff_names`, et rend la liste groupée par jour avec un séparateur « maintenant ».
- Nouveau composant partagé `ExecutionDetailDialog` (dans le même fichier, exporté) réutilisant `statusOf`/`treatmentLabel` ; pour éviter la duplication, ces deux helpers et les types `Exec`/`Status` sont extraits de `SurveillanceTraitements.tsx` vers `src/lib/treatment-status.ts`, les deux composants les important.
- `SurveillanceTraitements.tsx` : le bouton « Voir » ouvre `ExecutionDetailDialog` ; « Modifier » depuis la fiche ouvre l'`ExecutionDialog` existant. Les boutons « Marquer » et « Régulariser » gardent leur comportement actuel.
- `TraitementHospitalisationDialog.tsx` : ajout de l'onglet « Chronologie » entre « Exécuter » et « Fiche de traitement », avec la même clé de rechargement.

## Vérifications

- Typecheck `bunx tsgo --noEmit`.
- Contrôle au navigateur sur une hospitalisation réelle : chronologie ordonnée et groupée, pastilles correctes pour une prise faite, une rattrapée, une non administrée et une à venir ; fiche détaillée affichant prescripteur, exécutant, motif et observation ; bouton Modifier fonctionnel.
