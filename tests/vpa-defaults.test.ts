import { describe, expect, test } from "bun:test";
import { withVpaDefaults, canPrefillVpaField } from "../src/lib/vpa-defaults";

describe("VPA suggested antecedents", () => {
  for (const key of ["atcd_medicaux", "atcd_chirurgicaux", "atcd_anesthesiques", "atcd_transfusion", "atcd_phlebite", "atcd_affection_renale", "traitements_en_cours"]) {
    test(`${key} defaults to RAS`, () => expect(withVpaDefaults({})[key]).toBe("RAS"));
  }
  test("obstetric suggestion", () => expect(withVpaDefaults({}).atcd_grossesse).toBe("A : VB (accouchement par voie basse)"));
  test("unknown allergies", () => expect(withVpaDefaults({}).allergies_precision).toBe("NC (non connues)"));
  test("diabetes defaults to absent", () => expect(withVpaDefaults({}).diabete).toBe(false));
  test("known information remains unchanged", () => {
    const original = { atcd_medicaux: "HTA", diabete: true, allergies_precision: "Pénicilline" };
    expect(withVpaDefaults(original)).toMatchObject(original);
    expect(original).not.toHaveProperty("atcd_grossesse");
  });
  test("known allergy never becomes unknown", () => expect(withVpaDefaults({ allergies: true }).allergies_precision).toBeUndefined());
  test("patient data may replace a suggestion, not an edited history", () => {
    expect(canPrefillVpaField({ atcd_medicaux: "RAS" }, {}, "atcd_medicaux")).toBe(true);
    expect(canPrefillVpaField({ atcd_medicaux: "HTA" }, {}, "atcd_medicaux")).toBe(false);
    expect(canPrefillVpaField({ atcd_medicaux: "RAS" }, { atcd_medicaux: "RAS" }, "atcd_medicaux")).toBe(false);
  });
});