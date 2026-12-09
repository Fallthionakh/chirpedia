import { describe, expect, it } from "vitest";
import { isDecesConsultation, isDecesHospitalisation } from "../src/lib/deces";

describe("reconnaissance des décès", () => {
  it("distingue les deux décès de consultation des autres issues", () => {
    expect(isDecesConsultation("arrive_decede")).toBe(true);
    expect(isDecesConsultation("deces_consultation")).toBe(true);
    for (const s of ["termine", "en_cours", "hospitalise", "attente_resultat", "", null, undefined]) expect(isDecesConsultation(s)).toBe(false);
  });
  it("compte un décès en hospitalisation avec ou sans circonstances", () => {
    expect(isDecesHospitalisation("Décès")).toBe(true);
    expect(isDecesHospitalisation("Décès — Brûlures 2eme degrés")).toBe(true);
    expect(isDecesHospitalisation("deces")).toBe(true);
  });
  it("ne compte pas les autres motifs de sortie", () => {
    for (const r of ["Guérison", "Transfert — vers décès évité", "Autres — décès du père", "Exéat", "", null, undefined]) expect(isDecesHospitalisation(r)).toBe(false);
  });
});
