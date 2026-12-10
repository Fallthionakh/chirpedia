type Named = { prenom?: string | null; nom?: string | null } | null | undefined;

const key = (p: Named) => `${p?.prenom ?? ""} ${p?.nom ?? ""}`.replace(/\s+/g, " ").trim();

/**
 * Alphabetical order on the name as displayed (prénom nom), ignoring case, accents and stray spaces.
 * Records of the same name go from newest to oldest when a date is given.
 */
export function sortByPatientName<T>(
  rows: readonly T[],
  getPatient: (row: T) => Named,
  getDate?: (row: T) => string | null | undefined,
): T[] {
  return [...rows].sort((a, b) =>
    key(getPatient(a)).localeCompare(key(getPatient(b)), "fr", { sensitivity: "base" }) ||
    (getDate ? (getDate(b) ?? "").localeCompare(getDate(a) ?? "") : 0),
  );
}
