
# Refonte VPA — Fiche d'anesthésie complète + Export PDF

## 1. Migration SQL — nouveaux champs `vpa_requests`

Ajout des colonnes manquantes (les autres existent déjà) :

**Identité / contexte**
- `date_fiche` (date, défaut `CURRENT_DATE`)
- `profession` (text) — saisie libre
- `service` (text) — pré-rempli depuis la dernière consultation/hospitalisation
- `date_entree_hospitalisation` (date) — si hospitalisé
- `diagnostic_intervention` (text) — remplace/complète `intervention_prevue`, liste déroulante des diagnostics
- `urgence` (boolean) — oui/non

**Antécédents étendus**
- `atcd_transfusion` (text)
- `atcd_grossesse` (text)
- `atcd_phlebite` (text)
- `atcd_affection_renale` (text)
- `allergies_precision` (text)

**Examen — état général** (extension de `etat_general`)
- On garde `etat_general` (text) et on transforme le champ en multi-sélection côté UI, stocké en tableau via nouvelle colonne `etat_general_tags` (text[]) : bon, moyen, médiocre, carence, amaigrissement, obésité, collapsus, coma, fumeur, éthylique, femme enceinte, toxicomanie.

**Examen — appareils** (nouvelles colonnes text)
- `muqueuses`, `pouls` (int), `appareil_respiratoire`, `appareil_circulatoire`, `veines`, `appareil_digestif`, `bouche`, `malle` (Mallampati déjà présent en int → on garde ; ajout `malle_observation` text si besoin), `appareil_urinaire`, `dents`, `prothese`, `endocrines`, `colonne_vertebrale`, `systeme_nerveux`, `psychisme`, `groupe_sanguin` (text — valeurs A+/A-/B+/B-/AB+/AB-/O+/O-)

**ASA** — déjà présent en text ('I'..'V') ; on étend le CHECK à 'VI' :
```sql
ALTER TABLE public.vpa_requests DROP CONSTRAINT vpa_requests_asa_check;
ALTER TABLE public.vpa_requests ADD CONSTRAINT vpa_requests_asa_check
  CHECK (asa IS NULL OR asa IN ('I','II','III','IV','V','VI'));
```

**Examens de laboratoire** — 22 colonnes text (résultat libre) :
`lab_tp, lab_tck, lab_fibrinogene, lab_plaquettes, lab_test_emmel, lab_k, lab_uree, lab_glycemie, lab_hematocrite, lab_protides, lab_creatinine, lab_na, lab_sucre, lab_gr, lab_gb, lab_hb, lab_vgm, lab_urine, lab_albumine, lab_cl, lab_scanner, lab_rx_poumons`

Toutes nullable, aucun changement de policy nécessaire (RLS et GRANT déjà en place sur la table).

## 2. UI — refonte de l'onglet "Fiche VPA" dans `src/routes/_authenticated/vpa/$id.tsx`

Découpage en accordéons :

1. **En-tête** : N° VPA (auto, lecture seule) + champ libre `numero_vpa_libre` optionnel, Date fiche, Médecin anesthésiste (préselectionné depuis session), Nom/Prénom/Âge/Sexe (readonly patient), Service, Date d'entrée (si hosp.), Diagnostic (readonly, depuis consultation), Profession, Diagnostic d'intervention (`<select>` alimenté par `pathologies`/derniers diagnostics du patient), Urgence (Oui/Non).
2. **Antécédents** : cases + textareas pré-remplies depuis la dernière consultation (`atcd_medicaux`, `atcd_chirurgicaux`, `atcd_anesthesiques`, transfusion, grossesse, diabète, asthme, allergie (préciser), phlébite, affection rénale, traitement en cours). Bouton "Recharger depuis la dernière consultation".
3. **Examen clinique** : Poids, Taille, Température, État général (multi-select chips), ASA (1..6), Muqueuses, Appareil respiratoire, Pouls, TA diastolique, TA systolique, Appareil circulatoire, Veines, Appareil digestif, Bouche, Mallampati, Appareil urinaire, Dents, Prothèse, Endocrines, Colonne vertébrale, Système nerveux, Psychisme, Groupe sanguin (`<select>` AB0 × Rh).
4. **Examens de laboratoire** : grille de 22 champs texte (TP, TCK, fibrinogène, plaquettes, test emmel, K, urée, glycémie, hématocrite, protides, créatinine, Na, sucre, GR, GB, Hb, VGM, urine, albumine, Cl, scanner, Rx poumons).
5. **Décision** (inchangé) — Apte / Inapte / Reporté / Annulé + motif.

Chargement initial :
- lit la dernière `consultations` du patient (`.order('date_consultation', desc).limit(1)`) et pré-remplit antécédents, diagnostic, service.
- lit dernière `hospitalisations` non clôturée pour `service` + `date_entree_hospitalisation`.

## 3. Export PDF — Fiche d'anesthésie

Nouveau fichier `src/lib/anesthesie-fiche-pdf.ts` basé sur jsPDF + jspdf-autotable :
- En-tête institution + titre "FICHE D'ANESTHÉSIE" + N° VPA + date.
- Bloc identité patient (tableau 2 colonnes).
- Bloc Antécédents (tableau clé/valeur).
- Bloc Examen clinique (tableau).
- Bloc Biologie & imagerie (tableau 4 colonnes : paramètre / résultat / paramètre / résultat).
- Bloc Conclusion / Décision / ASA / Groupe sanguin en cartouche.
- Pied de page : signature anesthésiste + date.

Bouton "Fiche d'anesthésie (PDF)" ajouté à côté du bouton "Résumé VPA (PDF)" existant dans `$id.tsx`.

## 4. Fichiers touchés

- `supabase migration` (nouvelles colonnes + CHECK ASA)
- `src/routes/_authenticated/vpa/$id.tsx` — refonte du formulaire fiche
- `src/lib/vpa-pdf.ts` — inchangé (résumé conservé)
- `src/lib/anesthesie-fiche-pdf.ts` — NEW
- éventuellement `src/lib/medical.ts` pour les constantes (`GROUPES_SANGUINS`, `ETAT_GENERAL_TAGS`, `ASA_VALUES`)

## Notes techniques

- Le trigger `vpa_assign_numero_on_validation` continue de fournir `numero_vpa` à la validation ; le champ libre est juste additif.
- Les champs cliniques déjà présents (mallampati, asa, ta_*, poids, taille, temperature, atcd_*) sont réutilisés — pas de duplication.
- `etat_general` reste (texte libre) pour rétro-compat ; l'UI privilégie `etat_general_tags` (nouveau).
- Aucune modif RLS : les policies actuelles couvrent les nouvelles colonnes.

Souhaitez-vous que je procède ?
