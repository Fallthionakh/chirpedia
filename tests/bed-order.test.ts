import { describe, expect, it } from "vitest";
import { bedOccupancyRank, sortBedsByOccupancy } from "../src/lib/bed-order";

type Bed = { id: string; status: string };

const beds: Bed[] = [
  { id: "L1", status: "actif" },
  { id: "L2", status: "actif" },
  { id: "L3", status: "hors_service" },
  { id: "L4", status: "actif" },
  { id: "L5", status: "actif" },
];

const occupied = new Set(["L2", "L5"]);

describe("sortBedsByOccupancy", () => {
  it("place les lits occupés en premier", () => {
    const sorted = sortBedsByOccupancy(beds, (b) => occupied.has(b.id));
    expect(sorted.map((b) => b.id)).toEqual(["L2", "L5", "L1", "L4", "L3"]);
  });

  it("ne modifie pas le tableau d'origine", () => {
    sortBedsByOccupancy(beds, (b) => occupied.has(b.id));
    expect(beds.map((b) => b.id)).toEqual(["L1", "L2", "L3", "L4", "L5"]);
  });

  it("conserve l'ordre d'origine quand rien n'est occupé", () => {
    const sorted = sortBedsByOccupancy(beds, () => false);
    expect(sorted.map((b) => b.id)).toEqual(["L1", "L2", "L4", "L5", "L3"]);
  });

  it("classe un lit hors service même s'il porte encore un patient", () => {
    expect(bedOccupancyRank({ status: "hors_service" }, true)).toBe(2);
    expect(bedOccupancyRank({ status: "actif" }, true)).toBe(0);
    expect(bedOccupancyRank({ status: "actif" }, false)).toBe(1);
  });
});
