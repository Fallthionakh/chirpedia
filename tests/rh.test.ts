import { describe, it, expect } from "vitest";
import { unavailableOn, monthDays, dayLabel, countDays, preferredGardeMonth } from "@/lib/rh";

describe("rh", () => {
  const abs = [
    { agent_id: "a", type: "conge", date_debut: "2026-12-01", date_fin: "2026-12-10" },
    { agent_id: "b", type: "retard", date_debut: "2026-12-05", date_fin: "2026-12-05" },
    { agent_id: "c", type: "permission", date_debut: "2026-12-05", date_fin: "2026-12-05" },
  ];
  it("congé couvre ses bornes", () => {
    expect(unavailableOn("2026-12-10", abs).get("a")).toBe("conge");
    expect(unavailableOn("2026-12-11", abs).has("a")).toBe(false);
  });
  it("un retard ne rend pas indisponible", () => {
    expect(unavailableOn("2026-12-05", abs).has("b")).toBe(false);
    expect(unavailableOn("2026-12-05", abs).get("c")).toBe("permission");
  });
  it("décembre 2026 : 31 jours, mardi 1", () => {
    expect(monthDays(2026, 11)).toHaveLength(31);
    expect(dayLabel("2026-12-01")).toBe("MARDI 1");
  });
  it("ouvre décembre quand novembre est vide et conserve un mois déjà rempli", () => {
    expect(preferredGardeMonth({ y: 2026, m: 10 }, 0, "2026-12-31")).toEqual({ y: 2026, m: 11 });
    expect(preferredGardeMonth({ y: 2026, m: 10 }, 3, "2026-12-31")).toEqual({ y: 2026, m: 10 });
  });
  it("durée inclusive", () => expect(countDays({ date_debut: "2026-12-01", date_fin: "2026-12-10" })).toBe(10));
});

import { agentDisplayName, senegalHolidays, periodRange, gardeStats } from "@/lib/rh";
describe("gardes", () => {
  it("nom tel qu'écrit", () => {
    expect(agentDisplayName({ prenom: "Ndeye", nom: "Bouya" })).toBe("NDEYE BOUYA");
    expect(agentDisplayName({ prenom: "Codou", nom: "" })).toBe("CODOU");
  });
  it("fériés 2026 incluent Noël et Lundi de Pâques", () => {
    const h = senegalHolidays(2026).map((x) => x.date);
    expect(h).toContain("2026-12-25");
    expect(h).toContain("2026-04-06");
  });
  it("semaine du lundi au dimanche", () => {
    expect(periodRange("semaine", "2026-12-03")).toEqual(["2026-11-30", "2026-12-06"]);
  });
  it("8H/16H = 8 h, 16H/8H = 16 h, absent non compté", () => {
    const s = gardeStats([
      { agent_id: "a", date_garde: "2026-12-01", creneau: "8H/16H" },
      { agent_id: "a", date_garde: "2026-12-02", creneau: "16H/8H" },
      { agent_id: "a", date_garde: "2026-12-03", creneau: "16H/8H", statut: "absent" },
    ], "2026-12-01", "2026-12-31").get("a")!;
    expect(s.heures).toBe(24); expect(s.gardes).toBe(3); expect(s.nonEffectuees).toBe(1);
    expect(s.permanences).toBe(2); expect(s.permanencesNonEffectuees).toBe(1);
  });
});
