import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Check, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

export type Pathologie = { id: string; nom: string; groupe_id: string | null };
export type Groupe = { id: string; nom: string };

export function DiagnosticsPicker({
  label,
  value,
  onChange,
  placeholder = "Rechercher ou ajouter une pathologie…",
}: {
  label: string;
  value: Pathologie[];
  onChange: (next: Pathologie[]) => void;
  placeholder?: string;
}) {
  const [pathos, setPathos] = useState<Pathologie[]>([]);
  const [groupes, setGroupes] = useState<Groupe[]>([]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const [p, g] = await Promise.all([
        supabase.from("pathologies").select("id,nom,groupe_id").order("nom"),
        supabase.from("groupes_diagnostiques").select("id,nom").order("nom"),
      ]);
      setPathos(p.data ?? []);
      setGroupes(g.data ?? []);
    })();
  }, []);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const selectedIds = new Set(value.map((v) => v.id));
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return pathos;
    return pathos.filter((p) => p.nom.toLowerCase().includes(term));
  }, [pathos, q]);

  const exact = useMemo(() => pathos.find((p) => p.nom.toLowerCase() === q.trim().toLowerCase()), [pathos, q]);

  const toggle = (p: Pathologie) => {
    if (selectedIds.has(p.id)) onChange(value.filter((x) => x.id !== p.id));
    else onChange([...value, p]);
    setQ("");
    setOpen(false);
  };

  const addNew = async () => {
    const nom = q.trim();
    if (!nom) return;
    setAdding(true);
    try {
      const { data, error } = await supabase.from("pathologies").insert({ nom }).select("id,nom,groupe_id").single();
      if (error) {
        // si conflit, on récupère l'existant
        const { data: ex } = await supabase.from("pathologies").select("id,nom,groupe_id").ilike("nom", nom).limit(1).maybeSingle();
        if (!ex) throw error;
        setPathos((s) => (s.some((p) => p.id === ex.id) ? s : [...s, ex]));
        if (!selectedIds.has(ex.id)) onChange([...value, ex]);
      } else if (data) {
        setPathos((s) => [...s, data]);
        onChange([...value, data]);
      }
      setQ("");
      setOpen(false);
      toast.success("Pathologie ajoutée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="block" ref={ref}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <div className="rounded-md border bg-background">
        {value.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-b p-2">
            {value.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                {p.nom}
                <button type="button" onClick={() => toggle(p)} className="hover:text-destructive"><X className="h-3 w-3" /></button>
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
            {filtered.slice(0, 80).map((p) => {
              const g = groupes.find((x) => x.id === p.groupe_id);
              const sel = selectedIds.has(p.id);
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => toggle(p)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-accent ${sel ? "bg-accent/60" : ""}`}
                >
                  <span>
                    {p.nom}
                    {g && <span className="ml-2 text-xs text-muted-foreground">{g.nom}</span>}
                  </span>
                  {sel && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              );
            })}
            {q.trim() && !exact && (
              <button type="button" disabled={adding} onClick={addNew} className="flex w-full items-center gap-2 border-t bg-secondary/40 px-3 py-2 text-left text-sm hover:bg-accent disabled:opacity-60">
                <Plus className="h-3.5 w-3.5" /> Ajouter « {q.trim()} »
              </button>
            )}
            {filtered.length === 0 && !q.trim() && <div className="px-3 py-2 text-sm text-muted-foreground">Aucune pathologie.</div>}
          </div>
        )}
      </div>
    </div>
  );
}

export async function loadConsultDiagnostics(consultationId: string): Promise<{ principal: Pathologie[]; secondaire: Pathologie[] }> {
  const { data } = await supabase
    .from("consultation_diagnostics")
    .select("type,pathologie:pathologies(id,nom,groupe_id)")
    .eq("consultation_id", consultationId);
  const principal: Pathologie[] = [];
  const secondaire: Pathologie[] = [];
  for (const r of (data ?? []) as Array<{ type: string; pathologie: Pathologie | null }>) {
    if (!r.pathologie) continue;
    if (r.type === "secondaire") secondaire.push(r.pathologie);
    else principal.push(r.pathologie);
  }
  return { principal, secondaire };
}

export async function saveConsultDiagnostics(consultationId: string, principal: Pathologie[], secondaire: Pathologie[]) {
  await supabase.from("consultation_diagnostics").delete().eq("consultation_id", consultationId);
  const rows = [
    ...principal.map((p) => ({ consultation_id: consultationId, pathologie_id: p.id, type: "principal" as const })),
    ...secondaire.map((p) => ({ consultation_id: consultationId, pathologie_id: p.id, type: "secondaire" as const })),
  ];
  if (rows.length) await supabase.from("consultation_diagnostics").insert(rows);
}
