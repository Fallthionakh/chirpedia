type ReadError = { message: string };

/** Read all permitted rows in bounded requests instead of relying on API limits. */
export async function fetchAllRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: ReadError | null }>,
) {
  const rows: T[] = [];
  const batchSize = 500;
  for (let from = 0; ; from += batchSize) {
    const { data, error } = await fetchPage(from, from + batchSize - 1);
    if (error) return { data: null, error };
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < batchSize) return { data: rows, error: null };
  }
}