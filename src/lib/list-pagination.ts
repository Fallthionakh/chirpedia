export const LIST_PAGE_SIZE = 15;

export function paginateRows<T>(rows: readonly T[], requestedPage: number) {
  const pageCount = Math.max(1, Math.ceil(rows.length / LIST_PAGE_SIZE));
  const page = Math.min(pageCount, Math.max(1, Math.trunc(requestedPage) || 1));
  const start = (page - 1) * LIST_PAGE_SIZE;
  return { rows: rows.slice(start, start + LIST_PAGE_SIZE), page, pageCount, total: rows.length, first: rows.length ? start + 1 : 0, last: Math.min(start + LIST_PAGE_SIZE, rows.length) };
}

/** Stable sorting preserves encounter/time ordering when dates are identical. */
export function newestFirst<T>(rows: readonly T[], getDate: (row: T) => string | null | undefined): T[] {
  return [...rows].sort((a, b) => (getDate(b) ?? "").localeCompare(getDate(a) ?? ""));
}