import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { page: number; pageCount: number; total: number; first: number; last: number; setPage: (page: number) => void };

export function ListPagination({ page, pageCount, total, first, last, setPage }: Props) {
  const pages = Array.from(new Set([1, ...[page - 1, page, page + 1].filter((n) => n > 1 && n < pageCount), pageCount])).sort((a, b) => a - b);
  return (
    <nav aria-label="Pagination de la liste" className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-secondary/30 px-4 py-3">
      <p className="text-xs text-muted-foreground" aria-live="polite"><span className="font-semibold text-foreground">{first}–{last}</span> sur {total}</p>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={page === 1} onClick={() => setPage(1)} title="Première page" aria-label="Première page"><ChevronsLeft /></Button>
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={page === 1} onClick={() => setPage(page - 1)} title="Page précédente" aria-label="Page précédente"><ChevronLeft /></Button>
        {pages.map((n, i) => <span key={n} className="flex items-center gap-1">
          {i > 0 && n - pages[i - 1] > 1 && <span className="px-1 text-xs text-muted-foreground">…</span>}
          <Button variant="ghost" size="icon" aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} onClick={() => setPage(n)} className={`h-8 w-8 text-xs ${n === page ? "bg-primary/10 text-primary ring-1 ring-primary/20" : "text-muted-foreground"}`}>{n}</Button>
        </span>)}
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={page === pageCount} onClick={() => setPage(page + 1)} title="Page suivante" aria-label="Page suivante"><ChevronRight /></Button>
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={page === pageCount} onClick={() => setPage(pageCount)} title="Dernière page" aria-label="Dernière page"><ChevronsRight /></Button>
      </div>
    </nav>
  );
}