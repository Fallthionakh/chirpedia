import { describe, expect, it } from "vitest";
import { ageInMonths, exactIdentityMatches, normalizePhone, type PatientIdentityRow } from "@/lib/patient-identity";

const patient: PatientIdentityRow = {
  prenom: "Mamadou",
  nom: "Ndiaye",
  date_naissance: "2026-03-15",
  tranche_age: "29j_35m",
  telephone_parent: "77 123 45 67",
  telephone_urgence: "78 000 00 00",
};
const asOf = new Date("2026-12-01T12:00:00");

describe("correspondances exactes des patients", () => {
  it("accepte le nom exact sans tenir compte des majuscules et accents", () => {
    expect(exactIdentityMatches({ ...patient, nom: "Ndiàye" }, { nom: " ndiaye " }, asOf)).toEqual(["nom"]);
  });

  it("refuse un nom ou prénom seulement similaire", () => {
    expect(exactIdentityMatches(patient, { nom: "Ndiay", prenom: "Mamadoue" }, asOf)).toEqual([]);
  });

  it("reconnaît la date de naissance et l'âge exact en mois", () => {
    expect(ageInMonths("2026-03-15", asOf)).toBe(8);
    expect(exactIdentityMatches(patient, { dateNaissance: "2026-03-15" }, asOf)).toEqual(["age"]);
    expect(exactIdentityMatches(patient, { ageMois: 8 }, asOf)).toEqual(["age"]);
    expect(exactIdentityMatches(patient, { ageMois: 9 }, asOf)).toEqual([]);
  });

  it("compare la tranche d'âge lorsque la date est inconnue", () => {
    const row = { ...patient, date_naissance: null };
    expect(exactIdentityMatches(row, { trancheAge: "29j_35m" }, asOf)).toEqual(["age"]);
  });

  it("accepte un téléphone identique malgré les espaces, mais pas un numéro partiel", () => {
    expect(normalizePhone("+221 77 123-45-67")).toBe("221771234567");
    expect(exactIdentityMatches(patient, { telephones: ["771234567"] }, asOf)).toEqual(["telephone"]);
    expect(exactIdentityMatches(patient, { telephones: ["1234"] }, asOf)).toEqual([]);
  });

  it("n'affiche rien lorsque tous les critères saisis sont vides", () => {
    expect(exactIdentityMatches(patient, { nom: "", prenom: "", telephones: [] }, asOf)).toEqual([]);
  });
});
