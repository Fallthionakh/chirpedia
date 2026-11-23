import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAllRows } from "../src/lib/fetch-all-rows";

/** Mimics the shared, mutable query builder: range() mutates and returns the same object. */
function sharedBuilder(total: number, includeCount = false) {
  const requested: number[] = [];
  const builder = {
    requested,
    url: new URL("https://x.test/rest"),
    headers: new Headers(),
    range(from: number, to: number) {
      this.url.searchParams.set("offset", String(from));
      this.url.searchParams.set("limit", String(to - from + 1));
      return this;
    },
    then(resolve: (v: { data: number[]; error: null; count?: number }) => void) {
      const offset = Number(this.url.searchParams.get("offset"));
      requested.push(offset);
      const limit = Number(this.url.searchParams.get("limit"));
      const data = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) => offset + i);
      setTimeout(() => resolve({ data, error: null, ...(includeCount ? { count: total } : {}) }), 1);
    },
  };
  return builder;
}

describe("fetchAllRows", () => {
  afterEach(() => vi.unstubAllGlobals());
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
  it("does not fetch empty speculative pages when the permitted total is known", async () => {
    const req = sharedBuilder(2301, true);
    const { data } = await fetchAllRows<number>((from, to) => req.range(from, to));
    expect(data).toHaveLength(2301);
    expect(req.requested).toEqual([0, 1000, 2000]);
    expect(new Set(data).size).toBe(2301);
  });
  it("stops at an exact batch boundary without a trailing empty request", async () => {
    const req = sharedBuilder(2000, true);
    const { data } = await fetchAllRows<number>((from, to) => req.range(from, to));
    expect(data).toHaveLength(2000);
    expect(req.requested).toEqual([0, 1000]);
  });
  it("returns an error instead of presenting a partial dataset as complete", async () => {
    const result = await fetchAllRows<number>((from) => Promise.resolve(from === 0
      ? { data: Array.from({ length: 1000 }, (_, i) => i), error: null }
      : { data: null, error: { message: "Denied" } }));
    expect(result.data).toBeNull();
    expect(result.error?.message).toBe("Denied");
  });
  it("shares identical simultaneous browser reads but always rereads after completion", async () => {
    vi.stubGlobal("window", {});
    const req = sharedBuilder(15, true);
    req.headers.set("Authorization", "Bearer test-identity-one");
    const [a, b] = await Promise.all([
      fetchAllRows<number>((from, to) => req.range(from, to)),
      fetchAllRows<number>((from, to) => req.range(from, to)),
    ]);
    expect(a.data).toEqual(b.data);
    expect(req.requested).toEqual([0]);
    await fetchAllRows<number>((from, to) => req.range(from, to));
    expect(req.requested).toEqual([0, 0]);
  });
  it("never shares reads between different identities", async () => {
    vi.stubGlobal("window", {});
    const a = sharedBuilder(15, true);
    const b = sharedBuilder(16, true);
    a.headers.set("Authorization", "Bearer test-identity-one");
    b.headers.set("Authorization", "Bearer test-identity-two");
    const results = await Promise.all([
      fetchAllRows<number>((from, to) => a.range(from, to)),
      fetchAllRows<number>((from, to) => b.range(from, to)),
    ]);
    expect(results[0]?.data).toHaveLength(15);
    expect(results[1]?.data).toHaveLength(16);
    expect(a.requested).toEqual([0]);
    expect(b.requested).toEqual([0]);
  });
});
