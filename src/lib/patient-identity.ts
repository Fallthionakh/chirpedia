import { normalizeLabel } from "@/lib/similarity";

export type PatientIdentityRow = {
  prenom: string;
  nom: string;
  date_naissance: string | null;
  tranche_age: string | null;
  telephone_parent: string | null;
  telephone_urgence?: string | null;
};

export type PatientIdentityInput = {
  prenom?: string;
  nom?: string;
  dateNaissance?: string;
  ageMois?: number | null;
  trancheAge?: string;
  telephones?: string[];
};

export type IdentityField = "nom" | "prenom" | "age" | "telephone";

export function normalizePhone(value: unknown): string {
  return String(value ?? "").replace(/\D/g, "");
}

export function ageInMonths(dateNaissance: string, asOf = new Date()): number | null {
  if (!dateNaissance) return null;
  const birth = new Date(`${dateNaissance}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  let months = (asOf.getFullYear() - birth.getFullYear()) * 12 + asOf.getMonth() - birth.getMonth();
  if (asOf.getDate() < birth.getDate()) months -= 1;
  return months >= 0 ? months : null;
}

function sameText(a: unknown, b: unknown): boolean {
  const left = normalizeLabel(a);
  return left.length > 0 && left === normalizeLabel(b);
}

/** Retourne uniquement les critères non vides qui correspondent exactement. */
export function exactIdentityMatches(
  patient: PatientIdentityRow,
  input: PatientIdentityInput,
  asOf = new Date(),
): IdentityField[] {
  const matches: IdentityField[] = [];
  if (sameText(patient.nom, input.nom)) matches.push("nom");
  if (sameText(patient.prenom, input.prenom)) matches.push("prenom");

  const ageMatches = input.dateNaissance
    ? patient.date_naissance === input.dateNaissance
    : input.ageMois != null && Number.isFinite(input.ageMois)
      ? patient.date_naissance != null && ageInMonths(patient.date_naissance, asOf) === input.ageMois
      : !!input.trancheAge && patient.tranche_age === input.trancheAge;
  if (ageMatches) matches.push("age");

  const candidatePhones = (input.telephones ?? []).map(normalizePhone).filter(Boolean);
  const patientPhones = [patient.telephone_parent, patient.telephone_urgence].map(normalizePhone).filter(Boolean);
  if (candidatePhones.some((phone) => patientPhones.includes(phone))) matches.push("telephone");
  return matches;
}
