import { describe, expect, it } from "vitest";
import { newestFirst, paginateRows } from "../src/lib/list-pagination";

describe("list pagination", () => {
  it("shows exactly 15 records per full page without gaps", () => {
    const rows = Array.from({ length: 32 }, (_, i) => i + 1);
    expect(paginateRows(rows, 1).rows).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(paginateRows(rows, 2).rows).toEqual(Array.from({ length: 15 }, (_, i) => i + 16));
    expect(paginateRows(rows, 3).rows).toEqual([31, 32]);
  });
  it("orders records from newest to oldest without mutating source", () => {
    const rows = [{ date: "2026-10-20", id: 1 }, { date: "2026-10-30", id: 2 }, { date: "2026-10-25", id: 3 }];
    expect(newestFirst(rows, (r) => r.date).map((r) => r.id)).toEqual([2, 3, 1]);
    expect(rows.map((r) => r.id)).toEqual([1, 2, 3]);
  });
  it("clamps the last page when results shrink and handles empty results", () => {
    expect(paginateRows([1, 2], 9)).toMatchObject({ page: 1, rows: [1, 2], first: 1, last: 2 });
    expect(paginateRows([], 2)).toMatchObject({ page: 1, rows: [], first: 0, last: 0 });
  });
});