type Named = { prenom?: string | null; nom?: string | null } | null | undefined;

const key = (p: Named) => `${p?.prenom ?? ""} ${p?.nom ?? ""}`.replace(/\s+/g, " ").trim();

/** Alphabetical order on the name as displayed (prénom nom), ignoring case and accents. */
export function sortByPatientName<T>(rows: readonly T[], getPatient: (row: T) => Named): T[] {
  return [...rows].sort((a, b) =>
    key(getPatient(a)).localeCompare(key(getPatient(b)), "fr", { sensitivity: "base" }),
  );
}
