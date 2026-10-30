import { describe, expect, it } from "vitest";
import { fetchAllRows } from "../src/lib/fetch-all-rows";

/** Mimics the shared, mutable query builder: range() mutates and returns the same object. */
function sharedBuilder(total: number) {
  const builder = {
    url: new URL("https://x.test/rest"),
    headers: new Headers(),
    range(from: number, to: number) {
      this.url.searchParams.set("offset", String(from));
      this.url.searchParams.set("limit", String(to - from + 1));
      return this;
    },
    then(resolve: (v: { data: number[]; error: null }) => void) {
      const offset = Number(this.url.searchParams.get("offset"));
      const limit = Number(this.url.searchParams.get("limit"));
      const data = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) => offset + i);
      setTimeout(() => resolve({ data, error: null }), 1);
    },
  };
  return builder;
}

describe("fetchAllRows", () => {
  it("returns every row exactly once when pages run in parallel on a shared builder", async () => {
    const req = sharedBuilder(7988);
    const { data } = await fetchAllRows((from, to) => req.range(from, to) as never);
    expect(data).toHaveLength(7988);
    expect(new Set(data).size).toBe(7988);
    expect((data as number[])[7987]).toBe(7987);
  });

  it("stops after a single short page", async () => {
    const req = sharedBuilder(15);
    const { data } = await fetchAllRows((from, to) => req.range(from, to) as never);
    expect(data).toHaveLength(15);
  });
});
