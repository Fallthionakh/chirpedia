import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { findSimilar, normalizeLabel } from "@/lib/similarity";
import { INTERVENTION_OPTIONS, mergeInterventionOptions } from "@/lib/intervention-options";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { Button } from "@/components/ui/button";


export function parseInterventions(text: string | null | undefined): string[] {
  if (!text) return [];
  return text.split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean);
}

export function serializeInterventions(list: string[]): string {
  return list.map((s) => s.trim()).filter(Boolean).join("; ");
}

export function InterventionsMultiSelect({
  value,
  onChange,
  placeholder = "Rechercher ou ajouter une intervention…",
  extraOptions,
}: {
  extraOptions?: string[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
}) {
  const [items, setItems] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await fetchAllRows<{ nom: string }>((from, to) => supabase.from("types_interventions").select("nom").order("nom").order("id").range(from, to));
      const db = (data ?? []).map((d: { nom: string }) => d.nom);
      setItems(db);
      setLoadError(!!error);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const options = useMemo(() => mergeInterventionOptions(items, INTERVENTION_OPTIONS, extraOptions ?? [], value), [items, extraOptions, value]);
  const selected = new Set(value.map(normalizeLabel));
  const filtered = useMemo(() => {
    const terms = normalizeLabel(q).split(" ").filter(Boolean);
    return options.filter((n) => terms.every((term) => normalizeLabel(n).includes(term)));
  }, [options, q]);
  const exact = useMemo(
    () => options.find((n) => normalizeLabel(n) === normalizeLabel(q)),
    [options, q],
  );

  const toggle = (n: string) => {
    if (selected.has(normalizeLabel(n))) onChange(value.filter((x) => normalizeLabel(x) !== normalizeLabel(n)));
    else onChange([...value, n]);
    setQ("");
  };

  const addNew = async () => {
    const nom = q.trim();
    if (!nom) return;
    const similar = findSimilar(options, (n) => n, nom);
    if (similar?.identical) { toggle(similar.item); return; }
    if (similar && confirm(`Un libellé proche existe déjà : « ${similar.item} ». Utiliser l'existant ?`)) {
      toggle(similar.item);
      return;
    }
    setAdding(true);
    try {


      const { data, error } = await supabase.from("types_interventions").insert({ nom }).select("nom").single();
      if (error) throw new Error(/row-level|permission/i.test(error.message) ? "Votre compte n'est pas autorisé à ajouter ce type d'intervention." : error.message);
      if (!data) throw new Error("Le type d'intervention n'a pas été enregistré.");
      setItems((s) => (s.some((n) => n.toLowerCase() === nom.toLowerCase()) ? s : [...s, nom].sort()));
      if (!selected.has(nom.toLowerCase())) onChange([...value, nom]);
      setQ("");
      toast.success("Intervention ajoutée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="block" ref={ref}>
      <div className="rounded-md border bg-background">
        {value.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-b p-2">
            {value.map((n) => (
              <span key={n} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                {n}
                <Button type="button" variant="ghost" size="icon" aria-label={`Retirer ${n}`} title={`Retirer ${n}`} onClick={() => toggle(n)} className="h-5 w-5 hover:text-destructive">
                  <X className="h-3 w-3" />
                </Button>
              </span>
            ))}
          </div>
        )}
        <Button type="button" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full justify-between whitespace-normal text-left">
          <span>{value.length ? `${value.length} type${value.length > 1 ? "s" : ""} sélectionné${value.length > 1 ? "s" : ""}` : "Choisir les types d'intervention"}</span><ChevronDown />
        </Button>
        {open && <div className="relative flex items-center border-t">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            aria-label="Rechercher un type d'intervention"
            onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
            className="w-full bg-transparent py-2 pl-8 pr-3 text-sm outline-none"
          />
        </div>}
        {open && (
          <div className="max-h-60 overflow-y-auto border-t">
            {loading && <p className="px-3 py-2 text-xs text-muted-foreground">Chargement de la liste enregistrée…</p>}
            {loadError && <p className="px-3 py-2 text-xs text-destructive">Liste enregistrée indisponible ; les types fournis restent accessibles.</p>}
            {filtered.map((n) => {
              const sel = selected.has(normalizeLabel(n));
              return (
                <Button variant="ghost" aria-pressed={sel}
                  type="button"
                  key={n}
                  onClick={() => toggle(n)}
                  className={`h-auto min-h-9 w-full justify-start whitespace-normal rounded-none px-3 py-1.5 text-left text-sm ${sel ? "bg-accent/60" : ""}`}
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-input">{sel && <Check className="text-primary" />}</span>
                  <span>{n}</span>
                </Button>
              );
            })}
            {q.trim() && !exact && (
              <Button variant="secondary"
                type="button"
                disabled={adding}
                onClick={addNew}
                className="h-auto min-h-9 w-full justify-start whitespace-normal rounded-none border-t px-3 py-2 text-left"
              >
                <Plus className="h-3.5 w-3.5" /> Ajouter « {q.trim()} »
              </Button>
            )}
            {filtered.length === 0 && !q.trim() && (
              <div className="px-3 py-2 text-sm text-muted-foreground">Aucune intervention.</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
