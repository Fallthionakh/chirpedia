# Architecture decisions

- All hospital, consultation, VPA, and discharge medication prescriptions reuse `TraitementPrescriptionForm` so text and guided entry remain consistent.
- Peroperative anesthetic surveillance uses an independent monitoring record linked to one programme or intervention, with role-restricted RLS and patient-source validation, to preserve existing surgical data and prevent duplicate sheets.
- Anesthetic monitoring forms and PDF exports share field definitions and balance calculations, with interval rather than cumulative loss volumes, to keep displayed and printed results consistent.