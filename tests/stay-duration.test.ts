import { describe, expect, it } from "vitest";
import { formatStayDuration, stayExitDate } from "../src/lib/stay-duration";
describe("stay duration", () => {
  it.each([
    ["2026-10-01T10:00:00Z", "2026-10-01T10:30:00Z", "30 minutes"],
    ["2026-10-01T10:00:00Z", "2026-10-01T12:00:00Z", "2 heures"],
    ["2026-10-01", "2026-10-04", "3 jours"],
    ["2026-10-01", "2026-10-15", "2 semaines"],
    ["2026-09-01", "2026-10-01", "1 mois"],
  ])("chooses elapsed units for %s to %s", (date_entree, date_sortie, expected) => {
    expect(formatStayDuration({ date_entree, date_sortie })).toBe(expected);
  });
  it("does not invent admission hours", () => {
    expect(formatStayDuration({ date_entree: "2026-10-01", date_sortie: "2026-10-01", discharge_time: "12:00:00" })).toBe("< 1 jour");
  });
  it("uses saved discharge dates and does not count closed undated stays to today", () => {
    expect(stayExitDate({ date_entree: "2026-10-01", date_sortie: null, discharge_date: "2026-10-03" })).toBe("2026-10-03");
    expect(formatStayDuration({ date_entree: "2026-10-01", date_sortie: null, hospitalization_status: "cloturee" })).toBe("—");
  });
  it("calculates ongoing stays and flags reversed dates", () => {
    expect(formatStayDuration({ date_entree: "2026-10-01", date_sortie: null }, new Date("2026-10-04T12:00:00Z"))).toBe("3 jours");
    expect(formatStayDuration({ date_entree: "2026-10-04", date_sortie: "2026-10-01" })).toBe("Dates à vérifier");
  });
});