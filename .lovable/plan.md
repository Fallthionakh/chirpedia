# Recherche : déclenchement sur expression complète

## Objectif
Aujourd'hui, chaque frappe déclenche une requête/filtre (souvent avec tokenisation caractère par caractère ou par mot). L'utilisateur veut que la recherche se lance **sur la chaîne complète saisie**, en une seule fois, et que la correspondance porte sur l'expression entière — pas sur chacun de ses caractères ou tokens.

## Comportement cible (uniforme sur toute l'app)
- L'utilisateur tape sa requête ; **rien ne se passe** tant qu'il n'a pas validé.
- La recherche se déclenche par :
  - `Entrée` dans le champ, **ou**
  - clic sur un bouton loupe/`Rechercher` accolé au champ, **ou**
  - `blur` du champ (perte de focus).
- La correspondance se fait sur **la chaîne complète** en tant que sous-chaîne unique (`ILIKE %expression%` côté base, `includes(expression normalisée)` côté client), sans découpage en tokens.
- Un bouton `✕` réinitialise la recherche instantanément (retour à la liste complète).
- Espaces de début/fin ignorés ; la casse et les accents restent ignorés (normalisation existante conservée).

## Périmètre — tous les champs de recherche
Écrans concernés (liste des fichiers à modifier) :
- `src/routes/_authenticated/patients/index.tsx` — recherche patients (nom, prénom, n° dossier, ancien n°, téléphone, adresse, contact, antécédents…).
- `src/routes/_authenticated/hospitalisations/index.tsx` — n° dossier hospi, patient, diagnostic.
- `src/routes/_authenticated/consultations/index.tsx` — n° registre, patient, diagnostic.
- `src/routes/_authenticated/vpa/index.tsx` — n° VPA, patient, intervention.
- `src/routes/_authenticated/interventions/index.tsx` + `programme-operatoire/index.tsx` — recherche patient/intervention.
- `src/routes/_authenticated/lits/index.tsx`, `pathologies.tsx`, `admin/utilisateurs.tsx`, `admin/audit.tsx`, `suppressions/index.tsx`.
- `src/components/PatientPicker.tsx` — sélecteur patient (utilisé dans RDV, VPA, prescriptions, etc.).
- `src/components/DiagnosticsPicker.tsx`, `PathologieCombobox.tsx`, `InterventionsMultiSelect.tsx`, `BedPicker.tsx` — recherches internes des combobox.

## Implémentation

### 1. Petit hook partagé `useSubmittedSearch`
Nouveau fichier `src/hooks/use-submitted-search.tsx` exposant :
- `value` (texte affiché, contrôlé),
- `submitted` (valeur figée utilisée pour filtrer),
- `onChange`, `onKeyDown` (Enter → submit), `onBlur` (submit), `submit()`, `clear()`.

### 2. Composant `SearchField` (présentation)
Nouveau `src/components/SearchField.tsx` : input + icône loupe + bouton `✕`, câblé sur `useSubmittedSearch`. Remplace les `<input>` de recherche actuels pour garantir un comportement identique partout.

### 3. Adaptation des listes
Dans chaque route listée ci-dessus :
- Remplacer l'état `q` + effet de filtrage instantané par `SearchField` + `submitted`.
- Le `useEffect`/`useQuery` de fetch ou de filtre dépend de `submitted` (plus de `q`), donc plus aucune requête tant que l'utilisateur n'a pas validé.
- Supprimer le debounce `setTimeout(200 ms)` devenu inutile.
- Côté serveur : garder `ILIKE %submitted%` (sous-chaîne entière) sur tous les champs OR-és.
- Côté client (filtres locaux) : `String(champ).toLowerCase().includes(submitted.toLowerCase())` sur l'**expression complète** ; supprimer tout `tokenize/matchesAllTokens` sur ces écrans.

### 4. Combobox / pickers (`PatientPicker`, `DiagnosticsPicker`, `PathologieCombobox`, `BedPicker`, `InterventionsMultiSelect`)
Même règle : la recherche interne ne se déclenche que sur `Enter` / blur / bouton loupe intégré au picker. L'affichage de la liste reste ouvert, mais la requête `supabase` n'est envoyée qu'après validation. Le `✕` intégré efface la saisie et rétablit la liste par défaut.

### 5. `src/lib/search.ts`
Conserver `normalize()` (utilisé pour l'insensibilité accents/casse) ; `tokenize` / `matchesAllTokens` ne seront plus appelés par les écrans de liste (on peut les laisser en place pour compat mais ils ne servent plus la recherche utilisateur).

## Détails techniques
- Chaîne vide après `clear()` → liste complète (comportement actuel préservé).
- La touche `Escape` dans le champ appelle `clear()`.
- Aucun changement de schéma SQL ni de politique RLS.
- Aucun changement fonctionnel hors recherche (filtres sexe, tranche, dates, statuts VPA/hospi… restent instantanés comme aujourd'hui).

## Vérification
- Patients : taper `dupo` puis `Entrée` → liste filtrée ; effacer avec `✕` → liste complète.
- VPA / Hospi / Consultations : recherche par n° dossier partiel ne se déclenche qu'après `Entrée`.
- `PatientPicker` dans RDV : la requête réseau n'est envoyée qu'après validation.
- Combinaison recherche + filtres (sexe, tranche, dates) inchangée.
