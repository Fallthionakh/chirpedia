import { describe, expect, test } from "bun:test";
import { withVpaDefaults, canPrefillVpaField } from "../src/lib/vpa-defaults";

describe("VPA suggested antecedents", () => {
  for (const key of ["atcd_medicaux", "atcd_chirurgicaux", "atcd_anesthesiques", "atcd_transfusion", "atcd_phlebite", "atcd_affection_renale", "traitements_en_cours"]) {
    test(`${key} defaults to RAS`, () => expect(withVpaDefaults({})[key]).toBe("RAS"));
  }
  test("obstetric suggestion", () => expect(withVpaDefaults({}).atcd_grossesse).toBe("A : VB"));
  test("unknown allergies", () => expect(withVpaDefaults({}).allergies_precision).toBe("NC"));
  test("clinical exam suggestions", () => {
    const d = withVpaDefaults({});
    expect(d.muqueuses).toBe("Normocolorées anictériques");
    expect(d.appareil_respiratoire).toBe("CPL ; eupnéique");
    expect(d.appareil_circulatoire).toBe("BDC audibles sans BSA");
    expect(d.appareil_digestif).toBe("Abdomen souple");
    expect(d.appareil_urinaire).toBe("RAS");
    expect(d.endocrines).toBe("RAS");
    expect(d.veines).toBe("Visibles");
    expect(d.bouche).toBe("BOB");
    expect(d.prothese).toBe("Non");
    expect(d.colonne_vertebrale).toBe("Souple");
  });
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