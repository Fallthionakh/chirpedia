import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { bedWriteApplied } from "../src/lib/bed-access";

describe("bed management role defaults", () => {
  it("grants every surgeon access without requiring an editor grant", () => {
    const sql = readFileSync(new URL("../drizzle/migrations/0041_beds_manage_all_surgeons.sql", import.meta.url), "utf8");
    const defaultRoles = sql.match(/has_any_role\(auth\.uid\(\), ARRAY\[([^\]]+)\]\)/)?.[1] ?? "";
    const roles = [...defaultRoles.matchAll(/'([^']+)'::public\.app_role/g)].map((match) => match[1]);
    expect(roles.includes("chirurgien")).toBe(true);
    expect(roles).toContain("administrateur");
    expect(roles).toContain("infirmier");
  });
});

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
