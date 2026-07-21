
## 1. Inventaire des barres de recherche existantes

Toutes utilisent déjà le composant `SearchField` (validation Entrée / blur). Filtrage effectué **côté client** après chargement de la liste (souple, tokens accents-insensibles via `src/lib/search.ts` pour la plupart ; strict pour Patients/Hospitalisations).

| Page | Champs actuellement recherchés | Mode actuel |
|---|---|---|
| `patients/index.tsx` | nom, prénom, n° dossier, ancien n°, tél parent/urgence, adresse | client, strict SQL `ilike` |
| `consultations/index.tsx` | patient, n° dossier, diagnostic, motif, médecin | client tokens |
| `hospitalisations/index.tsx` | patient, n° dossier, motif, service | client strict |
| `observations/index.tsx` | patient, n° dossier, motif | client tokens |
| `interventions/index.tsx` | patient, diagnostic, type, chirurgien | client tokens |
| `vpa/index.tsx` | patient, n° VPA, n° dossier, tél | client tokens |
| `dashboard.tsx` (RDV) | patient, motif, n° dossier | client tokens |
| `lits/index.tsx` | n° lit, service, patient | client tokens |
| `admin/utilisateurs.tsx` | email, nom, prénom | client tokens |
| Pickers (`PatientPicker`, `SpecialtyPrescriptionDialog`, `PatientForm` doublons) | recherche interne serveur `ilike` | serveur `ilike` |

**Constat** : le comportement varie (strict vs tokens), aucun scoring/classement, pas de mise en évidence, pas de debouncing (validation manuelle), pas de séparation identifiant/texte, pas d'accents-insensibilité SQL.

## 2. Approche retenue

Créer un **composant commun `SmartSearch`** et un **utilitaire de scoring `smart-search.ts`** qui centralisent :

- normalisation (minuscules, accents, ponctuation, espaces) ;
- mode `text` (tokens, tolérance légère) vs mode `identifier` (suite continue préservée, zéros/`/`/`bis`) ;
- scoring (exact > prefix > substring continu > tous les tokens > partiel/fuzzy léger) ;
- debounce 300 ms, seuil 2 caractères texte / 1 caractère identifiant ;
- surlignage des correspondances ;
- indicateur de chargement discret, compteur de résultats, message vide standardisé ;
- persistance de la saisie via search params URL (`?q=…`) pour conserver au retour de fiche ;
- combinaison avec filtres additionnels (période, statut, sexe, service…) via search params.

### Fichiers nouveaux

- `src/lib/smart-search.ts` — normalisation, `matchIdentifier`, `matchText`, `scoreRow`, `highlight`.
- `src/components/SmartSearch.tsx` — remplace progressivement `SearchField` ; API rétrocompatible + props `mode`, `fields`, `minChars`, `debounceMs`, `resultsCount`, `filtersActive`, `onReset`.
- `src/components/Highlight.tsx` — surligne une chaîne selon la requête.
- `src/hooks/use-smart-search.tsx` — hook pilotant la valeur (URL search params), le debounce, le tri par score.

### Fichiers modifiés (incrémental)

Étape 1 — pilote : `patients/index.tsx` (recherche stricte → identifiant sur n° dossier/tél, texte sur nom/prénom/adresse ; classement par score).

Étape 2 — extension progressive après validation utilisateur : consultations, hospitalisations, observations, interventions, vpa, dashboard RDV, lits, admin utilisateurs, plus les pickers (`PatientPicker`, `PatientForm` doublons, `SpecialtyPrescriptionDialog`).

## 3. Recherches uniquement côté interface

Toutes les listes ci-dessus filtrent en mémoire après un `select` chargeant la page. Les pickers font déjà un `ilike` serveur. Aucune n'utilise `pg_trgm`.

## 4. Index base de données proposés

Migration ajoutant, sur les colonnes fréquemment cherchées, des index accents-insensibles et `pg_trgm` :

```
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Patients
CREATE INDEX IF NOT EXISTS idx_patients_nom_trgm      ON public.patients USING gin (lower(unaccent(nom)) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_prenom_trgm   ON public.patients USING gin (lower(unaccent(prenom)) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_numero_trgm   ON public.patients USING gin (numero_dossier gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_ancien_trgm   ON public.patients USING gin (ancien_numero_dossier gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_tel_trgm      ON public.patients USING gin (telephone_parent gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_patients_urg_trgm      ON public.patients USING gin (telephone_urgence gin_trgm_ops);

-- Consultations / Hospitalisations / Interventions / VPA
-- index trgm sur motif, diagnostic, type_intervention, numero_vpa, numero_dossier_hosp, etc.
```

Les recherches côté client restent utilisées pour les listes déjà chargées ; les index préparent la migration future des pickers serveur.

## 5. Règles techniques

- **Mode identifiant** : chaîne conservée telle quelle, `includes` sur la valeur brute (préserve `0`, `/`, `bis`). Aucun tokenisage, aucune tolérance de frappe.
- **Mode texte** : normalisation NFD + minuscules + collapse espaces ; recherche sur tokens (AND) ; fuzzy 1 caractère uniquement si le token fait ≥ 4 caractères.
- **Mode mixte (défaut listes patient)** : détecte automatiquement — si la saisie contient un chiffre ou un `/`, applique le mode identifiant sur les champs `identifierFields`, sinon le mode texte sur les `textFields`. Les deux peuvent se combiner (une requête « ndiaye 367 » lance identifiant sur `367` et texte sur `ndiaye`).
- **Scoring** : 1000 exact, 500 prefix, 250 substring continu, 100 tous tokens, 25 fuzzy ; bonus 5 si actif/récent (tri secondaire décroissant sur `created_at`).
- **UX** : debounce 300 ms, `Entrée` force immédiate, bouton effacer, compteur `X résultats`, message « Aucun résultat… », highlight `<mark>` sur les substrings correspondants, spinner discret pendant le tri si liste > 500 lignes.
- **Persistance** : valeur et filtres stockés dans les search params (`q`, `from`, `to`, `statut`…), donc conservés au retour depuis une fiche et partageables.
- **Sécurité** : recherche exécutée dans le contexte RLS existant, aucune donnée hors périmètre exposée ; requêtes `ilike` construites via paramètres Supabase (pas de concat SQL).
- **Performance** : les listes qui dépassent 500 lignes basculeront ensuite sur recherche serveur paginée (hors périmètre étape 1).

## 6. Plan d'exécution progressif

1. **Étape 1 — Fondation + pilote Patients** (livrable immédiat)
   - Créer `smart-search.ts`, `SmartSearch.tsx`, `Highlight.tsx`, `use-smart-search.tsx`.
   - Migration index BD (`unaccent` + `pg_trgm`).
   - Adapter `patients/index.tsx` : recherche mixte, classement, compteur, highlight, persistance URL, combinaison avec les filtres existants.
   - Vérifier tous les cas de test listés (majuscules, accents, `367` continu, `bis`, ordre des mots…).

2. **Étape 2 — Extension** (après validation) : consultations → hospitalisations → observations → interventions → vpa → dashboard RDV → lits → utilisateurs → pickers.

3. **Étape 3 — Bascule serveur** pour les listes volumineuses (patients, consultations) : remplacer le `select` global par un `select` paginé + `ilike` sur les colonnes indexées.

## 7. Ce qui ne change pas

Architecture des routes, RLS, rôles, permissions, exports, PDF, flux métier (consultation → VPA → intervention…), soft delete, agenda, rapports.

## Question

Veux-tu que je :
- **A.** commence directement l'étape 1 (fondation + patients) et attends ta validation avant d'étendre ;
- **B.** applique la fondation aux 9 listes en un seul lot ;
- **C.** inclue dès maintenant la bascule serveur paginée sur `patients` et `consultations` (étape 3) ?
