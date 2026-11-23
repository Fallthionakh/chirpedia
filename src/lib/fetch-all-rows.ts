type ReadError = { message: string };
type PageResult<T> = { data: T[] | null; error: ReadError | null; count?: number | null };

const BATCH_SIZE = 1000;
const CONCURRENCY = 4;
const pendingReads = new Map<string, Promise<PageResult<unknown>>>();

/**
 * Query builders are mutable and shared by callers (`req.range(...)` returns the same
 * object). Snapshot URL and headers so several pages can run in parallel, retries included.
 */
function snapshot<T>(page: PromiseLike<PageResult<T>>): PromiseLike<PageResult<T>> | null {
  const b = page as unknown as { url?: unknown; headers?: unknown };
  if (!(b.url instanceof URL) || !(b.headers instanceof Headers)) return null;
  const clone = Object.assign(Object.create(Object.getPrototypeOf(b)), b) as typeof b;
  clone.url = new URL(b.url.toString());
  clone.headers = new Headers(b.headers);
  return clone as unknown as PromiseLike<PageResult<T>>;
}

function run<T>(page: PromiseLike<PageResult<T>>): Promise<PageResult<T>> {
  const builder = page as unknown as { url?: unknown; headers?: unknown; signal?: unknown; method?: unknown };
  // Share only simultaneous, authenticated browser reads. Never retain medical data
  // after completion or share requests with different credentials / cancellation.
  const key = typeof window !== "undefined" && builder.url instanceof URL && builder.headers instanceof Headers && builder.headers.has("Authorization") && !builder.signal && (!builder.method || builder.method === "GET")
    ? JSON.stringify([builder.url.toString(), [...builder.headers.entries()]]) : null;
  const existing = key ? pendingReads.get(key) : null;
  if (existing) return existing as Promise<PageResult<T>>;
  const promise = new Promise<PageResult<T>>((resolve, reject) => page.then(resolve, reject));
  if (key) {
    pendingReads.set(key, promise as Promise<PageResult<unknown>>);
    const clear = () => { if (pendingReads.get(key) === promise) pendingReads.delete(key); };
    void promise.then(clear, clear);
  }
  return promise;
}

/** Read all permitted rows in bounded pages, fetching several pages at once when safe. */
export async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
) {
  const rows: T[] = [];
  const original = fetchPage(0, BATCH_SIZE - 1);
  const firstPage = snapshot(original);
  if (firstPage) {
    const b = firstPage as unknown as { headers: Headers };
    const prefer = (b.headers.get("Prefer") ?? "").split(",").filter((p) => p && !p.trim().startsWith("count="));
    b.headers.set("Prefer", [...prefer, "count=exact"].join(","));
  }
  const first = await run(firstPage ?? original);
  if (first.error) return { data: null, error: first.error };
  rows.push(...(first.data ?? []));
  if ((first.data ?? []).length < BATCH_SIZE || first.count === rows.length) return { data: rows, error: null };

  for (let from = BATCH_SIZE; ; from += BATCH_SIZE * CONCURRENCY) {
    const wave: Promise<PageResult<T>>[] = [];
    let parallel = true;
    for (let i = 0; i < CONCURRENCY && parallel; i++) {
      const start = from + i * BATCH_SIZE;
      if (first.count != null && start >= first.count) break;
      const page = fetchPage(start, start + BATCH_SIZE - 1);
      const safe = snapshot(page);
      if (safe) wave.push(run(safe));
      else { wave.push(run(page)); parallel = false; }
    }
    const results = await Promise.all(wave);
    for (const res of results) {
      if (res.error) return { data: null, error: res.error };
      const batch = res.data ?? [];
      rows.push(...batch);
      if (batch.length < BATCH_SIZE) return { data: rows, error: null };
    }
    if (first.count != null && rows.length >= first.count) return { data: rows, error: null };
    if (!parallel) from -= BATCH_SIZE * (CONCURRENCY - results.length);
  }
}
