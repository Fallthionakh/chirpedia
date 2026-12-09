# Architecture decisions
- Successful password replacements close all older pending requests for that account through a shared server helper; failed replacements and newer requests remain pending to prevent stale banners without hiding genuine requests.
- Password recovery offers a Cloud Auth email link independently of staff approval; the reset page requires a recovery callback and validated user, so locked-out administrators can recover without exposing or bypassing credentials.
- CRO references live in additive, versioned, role-protected tables; both type selectors share tested defaults and fill only empty clinical fields from service templates or exact imported matches; missing-model notices remain placeholders so they never become patient facts, and final confirmation remains required.
- Reference editing and CRO medical validation use separate capabilities mirrored by RLS; expanding editing never implicitly grants deletion or validation.
- Intervention selectors merge the supplied catalogue with all permitted reference rows and current values using spelling-only deduplication; additions persist through existing RLS without rewriting clinical records.
- Consigne actions store per-line completion author/time in additive JSON alongside unchanged legacy content; shared helpers interpret historic groups and optimistic timestamp checks prevent concurrent completion overwrites.
- Reference deletion uses an in-app confirmation, live dependency checks and returned deleted IDs; linked clinical records stay protected and denied deletes cannot appear successful.
- Stay duration in observation and hospitalisation lists uses shared date-only-safe calculations; record creation timestamps never substitute for missing admission times.
- List searches read permitted datasets in bounded 1000-row pages through fetchAllRows, which snapshots each shared query builder so pages load in parallel without duplicates, and SmartSearch supplements matches with independently identified archive rows under existing archive access; historic records never masquerade as current encounters.
- The awaiting-results panel splits consultations through a dedicated oldest-first helper; its collapsed remainder preserves the same row actions and full count.
- Primary record lists paginate filtered results through shared list-pagination helpers and ListPagination; counts and exports retain the complete filtered data, independent of the displayed page.
- Search result lists highlight the single best-scoring row via bestScoreIndex and BEST_MATCH_ROW_CLASS from smart-search; ties and empty queries highlight nothing.
- VPA patient information and exam delays use shared semantic soft Badge variants to keep their presentation consistent with the application theme.
- VPA antecedent suggestions use a shared form-only default helper; saved history and explicit patient prefill take precedence, so opening a record never writes medical defaults.

- All hospital, consultation, VPA, and discharge medication prescriptions reuse `TraitementPrescriptionForm` so text and guided entry remain consistent.
- Prescription records retain explicit encounter origins, an ordonnance group and printed lines; `PrescriptionList` reads those origins without guessing from dates to keep reopening and PDF numbering consistent.
- Peroperative anesthetic surveillance uses an independent monitoring record linked to one programme or intervention, with role-restricted RLS and patient-source validation, to preserve existing surgical data and prevent duplicate sheets.
- Anesthetic monitoring forms and PDF exports share field definitions and balance calculations, with interval rather than cumulative loss volumes, to keep displayed and printed results consistent.
- Report diagnosis grouping normalises text only at read time and prioritizes current reference assignments over historical synonym groups or inference; complete reference reads and mutation cache invalidation keep reports, statistics and diagnostic choices aligned without rewriting clinical records.
- The in-app Help guide content lives in one shared catalogue grouped like the sidebar; every functional change must update its guide in the same turn so users always read current steps.

- Guided prescriptions store exact doses-per-period and duration units in additive rhythm metadata; dedicated validated scheduling and labels preserve legacy prescriptions without reinterpreting them.
- Shared list reads count permitted rows on the first bounded page to avoid speculative empty requests, deduplicate only concurrent reads with identical credentials, and never retain results globally; shared search prepares each field once per row to preserve full multicriteria scoring with less work.
- Patient lists prime a user-keyed 15-row preview in their client-only route loader and fetch the complete dataset in the background; URL filters, complete-only search/export, explicit refresh and error states prevent partial lists from masquerading as complete results.
- Dropdowns reuse a portaled searchable control with native select change events and preserved values; creation is opt-in through each reference's existing access rules, while closed clinical vocabularies and foreign keys never accept arbitrary labels.
- Shared free-text dropdown labels use an allowlisted, staff-protected additive catalogue separate from clinical records; duplicate normalized labels reuse the existing entry and selection never implies medical validation.
- Poste and RH fonction permission templates live in an admin-editable table and only add access on top of role defaults (highest access wins), so applying a template never silently removes rights; RH agent records link optionally to one user account.

- Access derives from configurable postes (table postes, many per account via user_postes): has_role/has_any_role union direct user_roles with active poste roles and RH/password duties come from poste flags, so rights follow the post rather than the person and RLS needs no per-table change.
- The surgical waiting list (attente_programmation) allows one active entry per patient via a partial unique index; any programmation save closes it, so duplicates and stale entries cannot appear.
- Standard programming suggestions use a tested consultation-minus-active-programme set from complete permitted reads; cancelled, completed and deleted programmes do not block a new selection.
- VPA number displays share one resolver over bounded permitted programme, VPA and prescription reads sorted by record update time; source clinical records are never rewritten during display.
- The bloc follows one circuit (À programmer → Programmés → Au bloc → Opérés) shown by CircuitOperatoire above its lists; Express creation is removed while historic Express rows stay readable, so every operation traces back to a programme.
- New interventions accept only patients with an active programme and a VPA number (guarded in picker and save); a row's own VPA number always wins over the patient's latest via vpaDisplay, other distinct numbers appear behind a discreet +N badge, so entered numbers are never replaced.
- Programming candidates are consulted, hospitalised or waiting-list patients without an active programme.
- Smart search favours rows where criteria appear in the typed order and weights earlier criteria more, without dropping order-independent matches.
- Emergency surgery uses the standard intervention form with ?urgence=1 and an additive interventions.urgence flag; it bypasses only the programme/VPA requirement so CRO entry stays identical.
- Deaths are recognised only through `src/lib/deces.ts` (consultation death statuses, discharge reason starting with Décès) so lists, reports and statistics count the same records; `syncPatientDeces` mirrors them onto the patient outcome best-effort and never blocks the clinical save.
