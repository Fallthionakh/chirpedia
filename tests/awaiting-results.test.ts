import { describe, expect, it } from "vitest";
import { splitAwaitingResults } from "../src/lib/awaiting-results";

describe("awaiting results", () => {
  it("keeps only the five oldest visible and all others in the remainder", () => {
    const rows = [8, 2, 6, 1, 7, 3, 5, 4].map((id) => ({ id, date_consultation: `2026-10-0${id}` }));
    const result = splitAwaitingResults(rows);
    expect(result.visible.map((row) => row.id)).toEqual([1, 2, 3, 4, 5]);
    expect(result.remaining.map((row) => row.id)).toEqual([6, 7, 8]);
    expect(rows[0].id).toBe(8);
  });
  it("does not create remaining rows when there are five or fewer", () => {
    expect(splitAwaitingResults([{ date_consultation: "2026-10-01" }]).remaining).toEqual([]);
    expect(splitAwaitingResults([])).toEqual({ visible: [], remaining: [] });
  });
});