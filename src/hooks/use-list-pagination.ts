import { startTransition, useState } from "react";
import { paginateRows } from "@/lib/list-pagination";

export function useListPagination<T>(rows: readonly T[], filterKey = "") {
  const [state, setState] = useState({ key: filterKey, page: 1 });
  const result = paginateRows(rows, state.key === filterKey ? state.page : 1);
  return { ...result, setPage: (page: number) => startTransition(() => setState({ key: filterKey, page })) };
}