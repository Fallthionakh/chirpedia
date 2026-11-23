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
  it("extracts every field once even with several criteria", () => {
    let reads = 0;
    const field = { get: () => { reads++; return "Mame Fall polakiurie"; } };
    expect(searchAndScore(rows, "Fall Mame polakiurie", [field])).toHaveLength(1);
    expect(reads).toBe(1);
  });
  it("keeps spelling tolerance, accents and order-independent criteria", () => {
    const patients = [{ nom: "Isma Sow", diagnostic: "Hernie étranglée" }];
    const fields = [{ get: (p: typeof patients[number]) => p.nom }, { get: (p: typeof patients[number]) => p.diagnostic }];
    expect(searchAndScore(patients, "etranglee ; Isma ; hernie", fields)).toHaveLength(1);
    expect(searchAndScore(patients, "hernie ; Isma ; etrangle", fields)).toHaveLength(1);
    expect(searchAndScore(patients, "hernie ; autre", fields)).toHaveLength(0);
  });
});