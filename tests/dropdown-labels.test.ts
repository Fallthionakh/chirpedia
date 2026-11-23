import { describe, expect, it } from "vitest";
import { dropdownLabelSchema, dropdownScopeSchema } from "../src/lib/dropdown-labels";

describe("extensible dropdown boundaries", () => {
  it("allows specialty prescription and presentation labels", () => {
    expect(dropdownScopeSchema.parse("kine_type")).toBe("kine_type");
    expect(dropdownScopeSchema.parse("prescription_presentation")).toBe("prescription_presentation");
    expect(dropdownLabelSchema.parse("  Flacon  ")).toBe("Flacon");
  });
  it("does not allow custom statuses, blood groups, scores, roles or beds", () => {
    for (const scope of ["statut", "groupe_sanguin", "asa", "glasgow", "role", "lit", "frequency_unit"]) expect(dropdownScopeSchema.safeParse(scope).success).toBe(false);
  });
  it("rejects empty and oversized labels", () => {
    expect(dropdownLabelSchema.safeParse(" ").success).toBe(false);
    expect(dropdownLabelSchema.safeParse("---").success).toBe(false);
    expect(dropdownLabelSchema.safeParse("a".repeat(161)).success).toBe(false);
  });
});