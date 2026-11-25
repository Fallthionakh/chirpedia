import { describe, it, expect } from "vitest";
import { unavailableOn, monthDays, dayLabel, countDays } from "@/lib/rh";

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
  it("durée inclusive", () => expect(countDays({ date_debut: "2026-12-01", date_fin: "2026-12-10" })).toBe(10));
});
