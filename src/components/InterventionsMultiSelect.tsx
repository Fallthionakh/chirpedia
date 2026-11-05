import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { findSimilar } from "@/lib/similarity";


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
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("types_interventions").select("nom").order("nom");
      const db = (data ?? []).map((d: { nom: string }) => d.nom);
      const extra = (extraOptions ?? []).filter((e) => !db.some((n: string) => n.toLowerCase() === e.toLowerCase()));
      setItems([...db, ...extra].sort((a, b) => a.localeCompare(b, "fr")));
    })();
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const selected = new Set(value.map((v) => v.toLowerCase()));
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;
    return items.filter((n) => n.toLowerCase().includes(term));
  }, [items, q]);
  const exact = useMemo(
    () => items.find((n) => n.toLowerCase() === q.trim().toLowerCase()),
    [items, q],
  );

  const toggle = (n: string) => {
    if (selected.has(n.toLowerCase())) onChange(value.filter((x) => x.toLowerCase() !== n.toLowerCase()));
    else onChange([...value, n]);
    setQ("");
  };

  const addNew = async () => {
    const nom = q.trim();
    if (!nom) return;
    const similar = findSimilar(items, (n) => n, nom);
    if (similar?.identical) { toggle(similar.item); return; }
    if (similar && confirm(`Un libellé proche existe déjà : « ${similar.item} ». Utiliser l'existant ?`)) {
      toggle(similar.item);
      return;
    }
    setAdding(true);
    try {


      const { error } = await supabase.from("types_interventions").insert({ nom });
      if (error && !/duplicate|unique/i.test(error.message)) throw error;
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
                <button type="button" onClick={() => toggle(n)} className="hover:text-destructive">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder={placeholder}
            className="w-full bg-transparent py-2 pl-8 pr-3 text-sm outline-none"
          />
        </div>
        {open && (
          <div className="max-h-60 overflow-y-auto border-t">
            {filtered.slice(0, 100).map((n) => {
              const sel = selected.has(n.toLowerCase());
              return (
                <button
                  type="button"
                  key={n}
                  onClick={() => toggle(n)}
                  className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-accent ${sel ? "bg-accent/60" : ""}`}
                >
                  <span>{n}</span>
                  {sel && <span className="text-xs text-primary">✓</span>}
                </button>
              );
            })}
            {q.trim() && !exact && (
              <button
                type="button"
                disabled={adding}
                onClick={addNew}
                className="flex w-full items-center gap-2 border-t bg-secondary/40 px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" /> Ajouter « {q.trim()} »
              </button>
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
