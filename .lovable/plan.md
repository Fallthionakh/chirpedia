
# Ajout du Plan anesthésique + Antibiothérapie + Chimiothérapie dans la Fiche VPA

## 1. Migration SQL — nouvelles colonnes `vpa_requests`

**Plan anesthésique**
- `plan_types` (text[]) — sélection principale : `generale`, `loco_regionale`, `rachianesthesie`, `peridurale`, `sedation`, `mixte`. Si `mixte` coché, on autorise plusieurs valeurs simultanément parmi les autres.
- `plan_generale_details` (text[]) — sous-choix quand `generale` sélectionné : `AG+IOT`, `AG+ML`, `AG+MS` (multi).
- `plan_locoregionale_details` (text[]) — sous-choix quand `loco_regionale` sélectionné : `RA`, `Bloc membre supérieur`, `Bloc membre inférieur`, `Blocs pariétaux`, … (multi, extensible).
- `technique_ventilation` (text) — déjà pas présent, ajouter.
- `monitoring_prevu` (text) — ajouter.
- `premedication` (text) — ajouter.
- `antibioprophylaxie` (text) — ajouter.
- `antibiotherapie` (text) — ajouter (distinct de la prophylaxie).
- `besoin_produits_sanguins` (boolean).
- `reanimation_postop` (boolean).
- `admission_soins_intensifs` (boolean).

**Antécédents**
- `atcd_chimiotherapie` (text) — saisie libre.

**Tables de référence extensibles** (pour "possibilité d'ajouter dans la liste")
- `vpa_plan_generale_options` (value text PK, label text) — seed : AG+IOT, AG+ML, AG+MS.
- `vpa_plan_locoregionale_options` (value text PK, label text) — seed : RA, Bloc membre supérieur, Bloc membre inférieur, Blocs pariétaux.
- GRANT SELECT/INSERT à `authenticated`, ALL à `service_role`. RLS ON + policies (select/insert par `authenticated`).

## 2. UI — onglet "Fiche VPA" (`src/routes/_authenticated/vpa/$id.tsx`)

Nouveau bloc **"Plan anesthésique"** (dernier bloc avant Décision), reproduisant la capture :

- Rangée de chips multi-select : Générale / Loco-régionale / Rachianesthésie / Péridurale / Sédation / Mixte.
  - Règle : si "Mixte" coché → on autorise la sélection combinée. Sinon on peut aussi cocher plusieurs (permissif), mais les sous-blocs n'apparaissent que si le type parent est actif.
- Si "Générale" active → sous-liste multi (chips) : AG+IOT, AG+ML, AG+MS + bouton "Ajouter" (dialog rapide, écrit dans `vpa_plan_generale_options`).
- Si "Loco-régionale" active → sous-liste multi (chips) : RA, Bloc membre supérieur, Bloc membre inférieur, Blocs pariétaux + bouton "Ajouter".
- Champs texte : Technique de ventilation, Monitoring prévu, Prémédication, Antibioprophylaxie, Antibiothérapie.
- Cases à cocher : Besoin produits sanguins, Réanimation postop, Admission soins intensifs.

Bloc **"Antécédents"** — ajouter le champ **Chimiothérapie** (textarea, saisie libre) à côté de Diabète/Asthme.

Composant réutilisable interne `ExtensibleChipsMulti` (liste + ajout à la volée via Supabase) pour les 2 sous-listes.

## 3. Pré-remplissage depuis la dernière consultation

Étendre la fonction `preRemplir` existante :
- Lit la dernière `consultations` du patient.
- Copie vers la fiche VPA (seulement si champ VPA vide, avec toast "Pré-rempli") :
  - `atcd_medicaux`, `atcd_chirurgicaux`, `atcd_anesthesiques`, `atcd_transfusion`, `atcd_grossesse`, `atcd_phlebite`, `atcd_affection_renale`, `atcd_chimiotherapie` (nouveau), `traitements_en_cours`, `allergies`, `allergies_precision`, `diabete`, `asthme`.
  - `diagnostic`, `service`.
- Idem pour `hospitalisations` active → `service`, `date_entree_hospitalisation`.
- Ajouter un bouton "Recharger depuis la dernière consultation" déjà présent : étendre pour couvrir les nouveaux champs.
- Si la colonne `atcd_chimiotherapie` n'existe pas sur `consultations`, on la lit quand même via `select("*")` (le champ sera juste undefined et ignoré). Aucune migration côté `consultations`.

## 4. Export PDF (`src/lib/anesthesie-fiche-pdf.ts`)

Ajouter dans le PDF :
- Section "Plan anesthésique" (tableau clé/valeur) : Types (joint), Détails AG, Détails LR, Technique ventilation, Monitoring, Prémédication, Antibioprophylaxie, Antibiothérapie, Besoin PSL (Oui/Non), Réa postop, Soins intensifs.
- Ligne "Chimiothérapie" dans la section Antécédents.

## 5. Fichiers touchés

- Migration SQL (nouvelle) — colonnes `vpa_requests` + 2 tables de référence.
- `src/routes/_authenticated/vpa/$id.tsx` — nouveau bloc UI, champ chimiothérapie, extension pré-remplissage.
- `src/lib/anesthesie-fiche-pdf.ts` — nouvelles lignes PDF.
- `src/lib/medical.ts` — constantes `PLAN_ANESTH_TYPES`, seeds AG/LR (fallback si tables vides).

## Notes

- Aucune modification des policies RLS existantes sur `vpa_requests` (les nouvelles colonnes héritent).
- Les listes extensibles suivent le même patron que `MotifCategorieSelect` déjà en place.
- Pré-remplissage : on n'écrase jamais une valeur déjà saisie par l'anesthésiste (merge non destructif).
