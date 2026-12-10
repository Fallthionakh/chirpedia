import { describe, expect, it } from "vitest";
import { bedWriteApplied } from "../src/lib/bed-access";

describe("bedWriteApplied", () => {
  it("refuse d'annoncer un succès quand aucune ligne n'a été modifiée", () => {
    expect(bedWriteApplied([])).toBe(false);
    expect(bedWriteApplied(null)).toBe(false);
    expect(bedWriteApplied(undefined)).toBe(false);
  });
  it("confirme le succès quand le lit a réellement été modifié", () => {
    expect(bedWriteApplied([{ id: "L1" }])).toBe(true);
  });
});
