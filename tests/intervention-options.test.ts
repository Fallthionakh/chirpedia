import { describe, expect, it } from "vitest";
import { INTERVENTION_OPTIONS, mergeInterventionOptions } from "../src/lib/intervention-options";

describe("intervention choices", () => {
  it("includes the supplied types without dropping the end of the list", () => {
    const options = mergeInterventionOptions(INTERVENTION_OPTIONS);
    expect(options).toContain("ABCES APPENDICULAIRE");
    expect(options).toContain("VOLVULUS");
    expect(options).toContain("PCPV + HO");
  });
  it("merges stored, supplied and selected types without spelling-identical duplicates", () => {
    expect(mergeInterventionOptions(["Hydrocèle", "HI"], ["HYDROCELE", "HI "], ["Type personnalisé"]))
      .toEqual(["HI", "Hydrocèle", "Type personnalisé"]);
  });
  it("retains distinct abbreviations instead of guessing their meaning", () => {
    expect(mergeInterventionOptions(["HO", "H0", "HERNIE INGUINALE", "HI"])).toHaveLength(4);
  });
});