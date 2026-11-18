import { describe, expect, it } from "vitest";
import { buildGuidedSchedule, guidedRhythmSchema, periodEnd } from "../src/lib/guided-rhythm";

describe("guided prescription rhythm", () => {
  const start = "2026-11-18T08:00:00Z";
  it("plans molecule A three times per one day for two days", () => {
    const rows = buildGuidedSchedule(start, { doses: 3, interval: 1, intervalUnit: "jour", duration: 2, durationUnit: "jour" });
    expect(rows).toHaveLength(6);
    expect(rows[1]).toBe("2026-11-18T16:00:00.000Z");
    expect(rows[5]).toBe("2026-11-20T00:00:00.000Z");
  });
  it("plans molecule B once per three hours for five days", () => {
    const rows = buildGuidedSchedule(start, { doses: 1, interval: 3, intervalUnit: "heure", duration: 5, durationUnit: "jour" });
    expect(rows).toHaveLength(40);
    expect(rows[1]).toBe("2026-11-18T11:00:00.000Z");
    expect(rows[39]).toBe("2026-11-23T05:00:00.000Z");
  });
  it("supports minutes and respects the requested number of doses per interval", () => {
    expect(buildGuidedSchedule(start, { doses: 2, interval: 60, intervalUnit: "minute", duration: 2, durationUnit: "heure" })).toHaveLength(4);
  });
  it("uses calendar months, including short months", () => {
    expect(new Date(periodEnd(new Date("2026-01-31T08:00:00Z"), 1, "mois")).toISOString()).toBe("2026-02-28T08:00:00.000Z");
    expect(buildGuidedSchedule(start, { doses: 1, interval: 1, intervalUnit: "mois", duration: 2, durationUnit: "mois" })).toHaveLength(2);
  });
  it("rejects invalid and excessive values", () => {
    const r = { doses: 1, interval: 3, intervalUnit: "heure", duration: 5, durationUnit: "jour" };
    for (const patch of [{ doses: 0 }, { doses: 1.5 }, { interval: Infinity }, { intervalUnit: "an" }, { duration: -1 }]) expect(guidedRhythmSchema.safeParse({ ...r, ...patch }).success).toBe(false);
    expect(buildGuidedSchedule(start, { ...r, duration: 366 })).toEqual([]);
  });
});