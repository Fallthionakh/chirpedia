import { describe, expect, it } from "vitest";
import { exactSelectOption, suggestSelectOptions } from "../src/lib/select-options";

const options = [{ id: "a", libelle: "Amoxicilline" }, { id: "b", libelle: "Sérum glucosé 5 %" }, { id: "c", libelle: "Lit occupé", disabled: true }];
describe("dropdown suggestions", () => {
  it("suggests existing labels when typing, regardless of accents and word order", () => {
    expect(suggestSelectOptions(options, "glucose serum").map(o => o.id)).toEqual(["b"]);
  });
  it("suggests an existing near spelling before adding a duplicate", () => {
    expect(suggestSelectOptions(options, "Amoxiciline").map(o => o.id)).toEqual(["a"]);
  });
  it("recognizes an exact existing spelling and never reuses a disabled option", () => {
    expect(exactSelectOption(options, "  SERUM GLUCOSÉ 5% ")?.id).toBe("b");
    expect(exactSelectOption(options, "Lit occupé")).toBeUndefined();
  });
});