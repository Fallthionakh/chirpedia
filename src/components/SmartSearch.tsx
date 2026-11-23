import { startTransition, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Search, X, Loader2 } from "lucide-react";
import { ArchiveSearchResults } from "@/components/ArchiveSearchResults";

// Barre de recherche unifiée : debounce, seuil de caractères, indicateur de
// chargement, compteur de résultats, bouton réinitialisation des filtres.
// Compatible avec la même API que l'ancien SearchField (value/onSubmit).
export function SmartSearch({
  value,
  onSubmit,
  placeholder,
  minChars = 1,
  debounceMs = 300,
  loading = false,
  resultsCount,
  totalCount,
  filtersActive = 0,
  onResetFilters,
  className = "w-full rounded-md border bg-card py-2.5 pl-9 pr-9 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring",
  containerClassName = "space-y-1.5",
  autoFocus,
  includeArchives = true,
}: {
  value: string;
  onSubmit: (v: string) => void;
  placeholder?: string;
  minChars?: number;
  debounceMs?: number;
  loading?: boolean;
  resultsCount?: number;
  totalCount?: number;
  filtersActive?: number;
  onResetFilters?: () => void;
  className?: string;
  containerClassName?: string;
  autoFocus?: boolean;
  includeArchives?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = (v: string) => {
    const trimmed = v.trim();
    if (trimmed.length > 0 && trimmed.length < minChars) return;
    if (trimmed !== value) startTransition(() => onSubmit(trimmed));
  };
  const schedule = (v: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(v), debounceMs);
  };
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    setDraft("");
    if (value !== "") startTransition(() => onSubmit(""));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); if (timer.current) clearTimeout(timer.current); commit(draft); }
    else if (e.key === "Escape") { e.preventDefault(); clear(); }
  };

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const showTooShort = draft.trim().length > 0 && draft.trim().length < minChars;

  return (
    <div className={containerClassName}>
      <div className="relative">
        <button
          type="button"
          onClick={() => { if (timer.current) clearTimeout(timer.current); commit(draft); }}
          aria-label="Lancer la recherche"
          className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <Search className="h-4 w-4" />
        </button>
        <input
          value={draft}
          onChange={(e) => { setDraft(e.target.value); schedule(e.target.value); }}
          onKeyDown={onKeyDown}
          onBlur={() => { if (timer.current) clearTimeout(timer.current); commit(draft); }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={className}
        />
        <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
          {draft && (
            <button
              type="button"
              onClick={clear}
              aria-label="Effacer la recherche"
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
      {(showTooShort || resultsCount !== undefined || filtersActive > 0) && (
        <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted-foreground">
          {showTooShort && <span>Saisissez au moins {minChars} caractère{minChars > 1 ? "s" : ""}.</span>}
          {!showTooShort && resultsCount !== undefined && (
            <span>
              {resultsCount} résultat{resultsCount > 1 ? "s" : ""}
              {totalCount !== undefined && totalCount !== resultsCount ? ` sur ${totalCount}` : ""}
            </span>
          )}
          {filtersActive > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-medium text-primary">
              {filtersActive} filtre{filtersActive > 1 ? "s" : ""} actif{filtersActive > 1 ? "s" : ""}
              {onResetFilters && (
                <button type="button" onClick={onResetFilters} className="ml-1 rounded hover:bg-primary/20">
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )}
        </div>
      )}
      {includeArchives && <ArchiveSearchResults query={value} />}
    </div>
  );
}

const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Recherche multicritère : chaque mot (séparé par espace ou ;) doit figurer dans l'un des champs. */
export function matchesQuery(fields: unknown[], q: string): boolean {
  const terms = norm(q).split(/[\s;]+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = norm(fields.map((f) => (f == null ? "" : typeof f === "object" ? JSON.stringify(f) : String(f))).join(" "));
  return terms.every((t) => hay.includes(t));
}
