import { describe, expect, it } from "vitest";
import { fetchAllRows } from "../src/lib/fetch-all-rows";

describe("complete record reads", () => {
  it("searches beyond the first 1000 records", async () => {
    const source = Array.from({ length: 1234 }, (_, id) => ({ id }));
    const result = await fetchAllRows(async (from, to) => ({ data: source.slice(from, to + 1), error: null }));
    expect(result.data).toHaveLength(1234);
    expect(result.data?.[1233].id).toBe(1233);
  });
  it("does not silently return incomplete results on a failed page", async () => {
    const result = await fetchAllRows(async (from) => from === 0
      ? { data: Array.from({ length: 500 }, (_, id) => ({ id })), error: null }
      : { data: null, error: { message: "Denied" } });
    expect(result).toEqual({ data: null, error: { message: "Denied" } });
  });
});