## Diagnostic

Pour le patient SARR TEST, les données existent (7 consultations, 5 hospitalisations, 3 interventions) mais la plupart des champs sont vides en base. La version actuelle du PDF masque les lignes vides → l'utilisateur voit "Aucune donnée" et le dossier paraît vide.

De plus, la mise en page actuelle (une mini-table KV par consultation) est verbeuse alors que vous attendez un **résumé condensé regroupé par rubrique**, avec une synthèse globale à la fin.

## Refonte du PDF "Dossier complet"

### 1. Identité & antécédents (inchangé)
- En-tête bleu + identité patient
- Toutes les rubriques affichées (même vides → "—"), pour montrer que la rubrique a été parcourue.

### 2. Rubrique Consultations
Une **seule table compacte** listant toutes les consultations (1 ligne par consultation) :

```
Date       | Motif        | Diagnostic principal      | Conduite à tenir
2026-06-21 | —            | Adénolymphite mésent.     | —
2026-06-22 | chute        | Anus anté posé            | —
...
```

### 3. Rubrique Hospitalisations
Une table compacte : `Entrée | Sortie | Service | Motif | Diag. entrée | Diag. sortie | Devenir`

### 4. Rubrique Interventions
Une table compacte : `Date | Type | Diag. préop | Diag. postop | Chirurgien`

### 5. Rubrique Examens complémentaires
Une table compacte : `Date | Type | Titre | Description`

### 6. Synthèse globale (en bas)
Nouvelle section récapitulative portant sur l'ensemble du parcours :
- **Total** : X consultations, Y hospitalisations, Z interventions, N examens
- **Période suivie** : 1ʳᵉ → dernière consultation
- **Diagnostics rencontrés** (dédupliqués) : liste à puces
- **Motifs récurrents** : liste à puces
- **Interventions réalisées** : liste des types
- **Devenir global du patient** : statut + date + commentaire

### 7. Détails techniques
- Fond bleu clair conservé sur toutes les pages.
- Les champs vides affichent "—" (au lieu d'être filtrés) pour que toutes les rubriques restent visibles.
- Tables avec retour à la ligne automatique (`cellWidth: 'wrap'` pour les colonnes longues).
- En-têtes de table bleu foncé, fond cellules blanc, alternance possible bleu très clair.

### Fichier modifié
- `src/lib/dossier-complet-pdf.ts` : remplacer la boucle `consultations.forEach(kvTable)` par une seule `autoTable` compacte par rubrique + ajouter la section "Synthèse globale".