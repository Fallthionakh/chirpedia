import { describe, expect, it } from "vitest";
import { bestScoreIndex, searchAndScore } from "../src/lib/smart-search";

type Row = { nom: string };
const fields = [{ get: (r: Row) => r.nom }];

describe("bestScoreIndex", () => {
  it("retourne -1 sans résultat", () => {
    expect(bestScoreIndex(searchAndScore([] as Row[], "isma", fields))).toBe(-1);
  });

  it("retourne -1 quand la recherche est vide", () => {
    expect(bestScoreIndex(searchAndScore([{ nom: "Sow" }], "", fields))).toBe(-1);
  });

  it("désigne la ligne au score strictement le plus élevé", () => {
    const rows: Row[] = [{ nom: "Aboubakary Sow" }, { nom: "Soulrymane Sow" }, { nom: "Isma Sow" }];
    const scored = searchAndScore(rows, "isma sow", fields);
    const idx = bestScoreIndex(scored);
    expect(idx).toBe(0);
    expect(scored[idx].row.nom).toBe("Isma Sow");
  });

  it("retourne -1 en cas d'égalité parfaite", () => {
    const rows: Row[] = [{ nom: "Isma Sow" }, { nom: "Isma Sow" }];
    expect(bestScoreIndex(searchAndScore(rows, "isma sow", fields))).toBe(-1);
  });
});
