## Reconfiguration du module VPA

### 1. Onglet « Demande » — préremplissage des champs

**Problème** : les champs (N° dossier, Patient, Âge, Sexe, Observations chirurgien, Diagnostic, Intervention, Poids…) s'affichent vides pour les anciennes demandes créées avant l'enrichissement.

**Solution** dans `src/routes/_authenticated/vpa/$id.tsx` :
- Au chargement de la VPA, si certains champs (`diagnostic`, `intervention_prevue`, `observations_chirurgien`, `poids_demande`, `niveau_urgence`) sont `null`, exécuter un *backfill* automatique :
  - Lire la `consultation` liée (`consultation_id`) pour récupérer diagnostic principal et observations.
  - Lire la `prescription` liée (`prescription_id`) pour récupérer `notes`, `numero_vpa`, `date_vpa`.
  - Lire le `patient` pour `poids`, `sexe`, `date_naissance`, `numero_dossier`.
  - Mettre à jour `vpa_requests` avec les valeurs trouvées puis recharger.
- Toujours afficher les valeurs *patient* depuis la table `patients` (déjà fait) — vérifier que `patient` est bien chargé avant le rendu (état de chargement explicite).

### 2. Résumé VPA (consultation, modification, téléchargement)

**Nouvel onglet « Résumé »** dans la page détail :
- Vue synthétique de toutes les rubriques (Demande + RDV + Examens cochés + Réalisation + Décision) dans un format imprimable.
- Bouton **Modifier** : ouvre un mode édition inline des champs clés (motif, conclusions, décision, observations).
- Bouton **Télécharger PDF** : génère un PDF via `jspdf` (nouvelle fonction `generateVpaSummaryPdf` dans `src/lib/vpa-pdf.ts`) contenant : entête patient, demande chirurgien, RDV, anesthésiste, examens, examen clinique/voies aériennes, ASA, décision finale, signature.
- Bouton **Imprimer** (réutilise le PDF avec `autoPrint`).

### 3. Médecin anesthésiste-réanimateur en saisie libre

**Onglet « Rendez-vous »** :
- Remplacer le `<select>` des anesthésistes par un `<input type="text">` libre lié à un nouveau champ `anesthesiste_nom` (texte) dans `vpa_requests`.
- Conserver `anesthesiste_id` optionnel (auto-rempli si l'utilisateur connecté est anesthésiste, sinon laissé vide).
- Migration : ajouter `anesthesiste_nom TEXT` à `vpa_requests`.

### 4. Clic patient dans la liste → page Rendez-vous

**Liste `/vpa`** (`index.tsx`) :
- Cliquer sur une ligne (au lieu du bouton « Ouvrir ») redirige vers `/vpa/$id?tab=rdv` (paramètre de recherche `tab`).
- Dans `$id.tsx`, lire le param `tab` et l'utiliser comme `defaultValue` du `<Tabs>`.

**Onglet Rendez-vous enrichi** :
- En haut de l'onglet, afficher la **liste de tous les rendez-vous VPA fixés** (toutes demandes confondues, regroupées par date) avec : patient, heure, lieu, anesthésiste, statut RDV.
- Chaque ligne a un bouton **« Démarrer la VPA »** qui :
  - Met `rdv_statut = 'venu'` sur la VPA correspondante.
  - Navigue vers l'onglet « Réalisation VPA » de cette VPA.
- En dessous, le formulaire actuel de fixation/modification du RDV de la VPA courante.

### 5. Page principale « Visites pré-anesthésiques » — demandes + statuts

`src/routes/_authenticated/vpa/index.tsx` :
- Ajouter un bandeau de **compteurs par statut** en haut (Nouvelle, RDV non fixé, RDV fixé, VPA en cours, Validée, Non validée, Reportée, Annulée) — cliquables pour filtrer.
- Garder la table existante, ajouter colonne **Anesthésiste affecté** et **Décision**.
- La colonne **Statut** utilise déjà `StatutBadge` — OK.

### Détails techniques

- **Migration SQL** : `ALTER TABLE public.vpa_requests ADD COLUMN anesthesiste_nom TEXT;`
- **Nouveau fichier** : `src/lib/vpa-pdf.ts` (exporte `generateVpaSummaryPdf(vpa, patient, items)`).
- **Routing** : `tab` en `validateSearch` Zod sur la route `/_authenticated/vpa/$id` (valeurs : `demande | rdv | exams | vpa | decision | resume`).
- **Backfill** : exécuté une seule fois par chargement, conditionné par `vpa.diagnostic == null && consultation_id != null` etc. — silencieux (pas de toast).
- Aucun changement à la création de la demande dans `PrescriptionDialog` (déjà correcte).

### Fichiers modifiés/créés

- `supabase/migrations/<new>.sql` (ajout colonne)
- `src/routes/_authenticated/vpa/index.tsx` (compteurs, clic ligne, colonnes)
- `src/routes/_authenticated/vpa/$id.tsx` (backfill, onglet Résumé, RDV liste, saisie libre anesthésiste, param `tab`)
- `src/routes/_authenticated/vpa/_components.tsx` (helpers résumé)
- `src/lib/vpa-pdf.ts` (nouveau)
