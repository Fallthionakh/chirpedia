type ReadError = { message: string };
type PageResult<T> = { data: T[] | null; error: ReadError | null };

const BATCH_SIZE = 1000;
const CONCURRENCY = 4;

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
  return new Promise((resolve, reject) => page.then(resolve, reject));
}

/** Read all permitted rows in bounded pages, fetching several pages at once when safe. */
export async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
) {
  const rows: T[] = [];
  const first = await run(fetchPage(0, BATCH_SIZE - 1));
  if (first.error) return { data: null, error: first.error };
  rows.push(...(first.data ?? []));
  if ((first.data ?? []).length < BATCH_SIZE) return { data: rows, error: null };

  for (let from = BATCH_SIZE; ; from += BATCH_SIZE * CONCURRENCY) {
    const wave: Promise<PageResult<T>>[] = [];
    let parallel = true;
    for (let i = 0; i < CONCURRENCY && parallel; i++) {
      const start = from + i * BATCH_SIZE;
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
    if (!parallel) from -= BATCH_SIZE * (CONCURRENCY - results.length);
  }
}
