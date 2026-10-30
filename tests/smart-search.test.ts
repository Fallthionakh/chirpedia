import { describe, expect, it } from "vitest";
import { searchAndScore } from "../src/lib/smart-search";

const rows = [{ nom: "Mame Fall", dossier: "CHP-001951", telephone: "775247056", diagnostic: "Polakiurie" }];
const fields = Object.keys(rows[0]).map((key) => ({ get: (row: typeof rows[number]) => row[key as keyof typeof row] }));
describe("multicriteria search", () => {
  it("matches separate criteria across name, dossier, phone and diagnosis", () => {
    expect(searchAndScore(rows, "Mame ; 001951 ; 775247056 ; polakiurie", fields)).toHaveLength(1);
    expect(searchAndScore(rows, "Mame 001951 999999999", fields)).toHaveLength(0);
  });
  it("requires every text criterion, including short ones", () => {
    expect(searchAndScore(rows, "Mame ZZ", fields)).toHaveLength(0);
  });
});