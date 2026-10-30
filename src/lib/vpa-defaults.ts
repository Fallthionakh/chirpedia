// Suggested form values only: never backfill persisted medical records on read.
export const VPA_ANTECEDENT_DEFAULTS: Record<string, string | boolean> = {
  atcd_medicaux: "RAS",
  atcd_chirurgicaux: "RAS",
  atcd_anesthesiques: "RAS",
  atcd_transfusion: "RAS",
  atcd_grossesse: "A : VB",
  diabete: false,
  atcd_phlebite: "RAS",
  atcd_affection_renale: "RAS",
  traitements_en_cours: "RAS",
  allergies_precision: "NC",
  // Examen clinique
  muqueuses: "Normocolorées anictériques",
  appareil_respiratoire: "CPL ; eupnéique",
  appareil_circulatoire: "BDC audibles sans BSA",
  appareil_digestif: "Abdomen souple",
  appareil_urinaire: "RAS",
  endocrines: "RAS",
  veines: "Visibles",
  bouche: "BOB",
  prothese: "Non",
  colonne_vertebrale: "Souple",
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