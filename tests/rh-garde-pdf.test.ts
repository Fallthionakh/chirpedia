import { describe, expect, it } from "vitest";
import { monthDays } from "@/lib/rh";
import { buildCalendarWeeks, buildGardePdfBody } from "@/lib/rh-garde-pdf";

describe("export du calendrier de garde", () => {
  it("présente décembre 2026 en cinq semaines du lundi au dimanche", () => {
    const weeks = buildCalendarWeeks(monthDays(2026, 11));
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(weeks[4]).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
  });

  it("place les agents et les jours spéciaux dans les lignes jour et nuit", () => {
    const body = buildGardePdfBody(
      ["2026-12-01"],
      [
        { agent_id: "a", date_garde: "2026-12-01", creneau: "8H/16H", statut: "programmee" },
        { agent_id: "b", date_garde: "2026-12-01", creneau: "16H/8H", statut: "absent", motif: "Maladie" },
      ],
      { a: "CODOU", b: "BINTA" },
      [{ date_jour: "2026-12-01", type: "greve", libelle: "Mouvement social" }],
    );
    expect(body).toHaveLength(2);
    expect(body[0]?.[1]).toBe("1\nGrève : Mouvement social\nJOUR · 8H/16H\nCODOU");
    expect(body[1]?.[1]).toBe("NUIT · 16H/8H\nBINTA (ABSENT)");
    expect(body[0]?.[0]).toBe("");
    expect(body[1]?.[0]).toBe("");
  });

  it("place Adja dans la nuit du mercredi 2 décembre 2026 et non dans la journée", () => {
    const body = buildGardePdfBody(
      ["2026-12-02"],
      [
        { agent_id: "adja", date_garde: "2026-12-02", creneau: "16H/8H", statut: "programmee" },
        { agent_id: "codou", date_garde: "2026-12-02", creneau: "8H/16H", statut: "programmee" },
      ],
      { adja: "ADJA", codou: "CODOU" },
    );
    expect(body[0]?.[2]).toBe("2\nJOUR · 8H/16H\nCODOU");
    expect(body[1]?.[2]).toBe("NUIT · 16H/8H\nADJA");
  });
});
