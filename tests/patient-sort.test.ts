import { describe, expect, it } from "vitest";
import { sortByPatientName } from "../src/lib/patient-sort";

describe("alphabetical patient lists", () => {
  it("orders by displayed name, ignoring case and accents", () => {
    const rows = [
      { patient: { prenom: "MOUHAMED", nom: "MBAYE" } },
      { patient: { prenom: "Mamadou", nom: "DIALLO" } },
      { patient: { prenom: "Élise", nom: "Sarr" } },
      { patient: { prenom: "DAOUDA", nom: "GUEYE" } },
      { patient: { prenom: "ABOU", nom: "BA" } },
      { patient: { prenom: "MAMADOU ", nom: " TINE" } },
    ];
    const names = sortByPatientName(rows, (r) => r.patient).map((r) => `${r.patient.prenom.trim()} ${r.patient.nom.trim()}`);
    expect(names).toEqual(["ABOU BA", "DAOUDA GUEYE", "Élise Sarr", "Mamadou DIALLO", "MAMADOU TINE", "MOUHAMED MBAYE"]);
  });
  it("puts the newest record first for the same patient", () => {
    const rows = [
      { id: 1, patient: { prenom: "Awa", nom: "Fall" }, date: "2026-10-01" },
      { id: 2, patient: { prenom: "ABOU", nom: "BA" }, date: "2026-09-01" },
      { id: 3, patient: { prenom: "awa", nom: "FALL" }, date: "2026-12-01" },
    ];
    expect(sortByPatientName(rows, (r) => r.patient, (r) => r.date).map((r) => r.id)).toEqual([2, 3, 1]);
  });
});
