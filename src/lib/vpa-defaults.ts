// Suggested form values only: never backfill persisted medical records on read.
export const VPA_ANTECEDENT_DEFAULTS: Record<string, string | boolean> = {
  atcd_medicaux: "RAS",
  atcd_chirurgicaux: "RAS",
  atcd_anesthesiques: "RAS",
  atcd_transfusion: "RAS",
  atcd_grossesse: "A : VB (accouchement par voie basse)",
  diabete: false,
  atcd_phlebite: "RAS",
  atcd_affection_renale: "RAS",
  traitements_en_cours: "RAS",
  allergies_precision: "NC (non connues)",
};

export function withVpaDefaults<T extends Record<string, unknown>>(vpa: T): T {
  const form: Record<string, unknown> = { ...vpa };
  for (const [key, value] of Object.entries(VPA_ANTECEDENT_DEFAULTS)) {
    if (key === "allergies_precision" && vpa.allergies) continue;
    if (form[key] == null || form[key] === "") form[key] = value;
  }
  return form as T;
}

export function canPrefillVpaField(form: Record<string, unknown>, original: Record<string, unknown>, key: string) {
  return !form[key] || (!original[key] && form[key] === VPA_ANTECEDENT_DEFAULTS[key]);
}