import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search } from "lucide-react";
import { findSimilar, normalizeLabel } from "@/lib/similarity";

export type CreatableOption = { id: string; libelle: string };

type Props = {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: CreatableOption[];
  empty?: string;
  placeholder?: string;
  /** Crée l'élément et retourne son identifiant (ou null en cas d'échec). */
  onCreate?: (libelle: string) => Promise<string | null>;
  disabled?: boolean;
};

export function CreatableSelect({ label, value, onChange, options, empty = "—", placeholder = "Rechercher ou ajouter…", onCreate, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<{ suggestion: CreatableOption; input: string } | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) { setOpen(false); setConfirm(null); }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const selected = options.find((option) => option.id === value);
  const filtered = useMemo(() => {
    const needle = normalizeLabel(query);
    if (!needle) return options;
    return options.filter((option) => normalizeLabel(option.libelle).includes(needle));
  }, [options, query]);

  const exact = options.find((option) => normalizeLabel(option.libelle) === normalizeLabel(query));

  const create = async (force: boolean) => {
    const libelle = query.trim();
    if (!libelle || !onCreate) return;
    if (!force) {
      const match = findSimilar(options, (option) => option.libelle, libelle);
      if (match?.identical) { onChange(match.item.id); setOpen(false); setQuery(""); return; }
      if (match) { setConfirm({ suggestion: match.item, input: libelle }); return; }
    }
    setCreating(true);
    try {
      const id = await onCreate(libelle);
      if (id) { onChange(id); setOpen(false); setQuery(""); setConfirm(null); }
    } finally { setCreating(false); }
  };

  return (
    <div className="block" ref={ref}>
      {label && <span className="mb-1.5 block text-sm font-medium">{label}</span>}
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
          className="flex w-full items-center justify-between rounded-md border bg-background px-3 py-2 text-left text-sm disabled:opacity-60"
        >
          <span className={selected ? "" : "text-muted-foreground"}>{selected?.libelle ?? empty}</span>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </button>

        {open && (
          <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-lg">
            <div className="relative flex items-center border-b">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(event) => { setQuery(event.target.value); setConfirm(null); }}
                placeholder={placeholder}
                className="w-full bg-transparent py-2 pl-8 pr-3 text-sm outline-none"
              />
            </div>
            <div className="max-h-56 overflow-y-auto">
              <button type="button" onClick={() => { onChange(""); setOpen(false); setQuery(""); }} className="flex w-full items-center px-3 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent">{empty}</button>
              {filtered.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => { onChange(option.id); setOpen(false); setQuery(""); }}
                  className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-accent ${option.id === value ? "bg-accent/60" : ""}`}
                >
                  <span>{option.libelle}</span>
                  {option.id === value && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              ))}
              {filtered.length === 0 && !query.trim() && <div className="px-3 py-2 text-sm text-muted-foreground">Aucun élément.</div>}
            </div>

            {onCreate && query.trim() && !exact && (
              <div className="border-t bg-secondary/40">
                {confirm ? (
                  <div className="space-y-2 p-3 text-sm">
                    <div>Vouliez-vous dire <b>{confirm.suggestion.libelle}</b> ?</div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => { onChange(confirm.suggestion.id); setOpen(false); setQuery(""); setConfirm(null); }} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">Utiliser l'existant</button>
                      <button type="button" disabled={creating} onClick={() => void create(true)} className="rounded-md border px-3 py-1.5 text-xs font-medium">Créer quand même</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" disabled={creating} onClick={() => void create(false)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-60">
                    <Plus className="h-3.5 w-3.5" /> Ajouter « {query.trim()} »
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
