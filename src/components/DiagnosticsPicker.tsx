import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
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
  const [pendingNom, setPendingNom] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = async () => {
      const [p, g] = await Promise.all([
        fetchAllRows((from, to) => supabase.from("pathologies").select("id,nom,groupe_id").order("nom").order("id").range(from, to)),
        fetchAllRows((from, to) => supabase.from("groupes_diagnostiques").select("id,nom").order("nom").order("id").range(from, to)),
      ]);
      setPathos(p.data ?? []);
      setGroupes(g.data ?? []);
    };
    void load();
    window.addEventListener("diagnostic-reference-changed", load);
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("diagnostic-reference-changed", load);
      window.removeEventListener("focus", load);
    };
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

  const handleAdded = (p: Pathologie, newGroup?: Groupe) => {
    if (newGroup) setGroupes((s) => (s.some((x) => x.id === newGroup.id) ? s : [...s, newGroup].sort((a, b) => a.nom.localeCompare(b.nom))));
    setPathos((s) => (s.some((x) => x.id === p.id) ? s : [...s, p].sort((a, b) => a.nom.localeCompare(b.nom))));
    if (!selectedIds.has(p.id)) onChange([...value, p]);
    setQ("");
    setOpen(false);
    setPendingNom(null);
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
              <button type="button" onClick={() => setPendingNom(q.trim())} className="flex w-full items-center gap-2 border-t bg-secondary/40 px-3 py-2 text-left text-sm hover:bg-accent">
                <Plus className="h-3.5 w-3.5" /> Ajouter « {q.trim()} »
              </button>
            )}
            {filtered.length === 0 && !q.trim() && <div className="px-3 py-2 text-sm text-muted-foreground">Aucune pathologie.</div>}
          </div>
        )}
      </div>
      {pendingNom && (
        <AddPathologieDialog
          nom={pendingNom}
          groupes={groupes}
          onCancel={() => setPendingNom(null)}
          onAdded={handleAdded}
        />
      )}
    </div>
  );
}

export function AddPathologieDialog({
  nom,
  groupes,
  onCancel,
  onAdded,
}: {
  nom: string;
  groupes: Groupe[];
  onCancel: () => void;
  onAdded: (p: Pathologie, newGroup?: Groupe) => void;
}) {
  const NEW = "__new__";
  const [groupeId, setGroupeId] = useState<string>("");
  const [newGroupeNom, setNewGroupeNom] = useState("");
  const [saving, setSaving] = useState(false);

  const canSave = groupeId && (groupeId !== NEW || newGroupeNom.trim().length > 0);

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      let finalGroupeId = groupeId;
      let createdGroupe: Groupe | undefined;
      if (groupeId === NEW) {
        const nomG = newGroupeNom.trim();
        const { data: g, error: eg } = await supabase.from("groupes_diagnostiques").insert({ nom: nomG }).select("id,nom").single();
        if (eg) {
          const { data: ex } = await supabase.from("groupes_diagnostiques").select("id,nom").ilike("nom", nomG).limit(1).maybeSingle();
          if (!ex) throw eg;
          finalGroupeId = ex.id;
          createdGroupe = ex;
        } else if (g) {
          finalGroupeId = g.id;
          createdGroupe = g;
        }
      }
      const { data, error } = await supabase.from("pathologies").insert({ nom, groupe_id: finalGroupeId }).select("id,nom,groupe_id").single();
      if (error) {
        const { data: ex } = await supabase.from("pathologies").select("id,nom,groupe_id").ilike("nom", nom).limit(1).maybeSingle();
        if (!ex) throw error;
        // met à jour son groupe si absent
        if (!ex.groupe_id) {
          await supabase.from("pathologies").update({ groupe_id: finalGroupeId }).eq("id", ex.id);
          ex.groupe_id = finalGroupeId;
        }
        onAdded(ex, createdGroupe);
      } else if (data) {
        onAdded(data, createdGroupe);
      }
      toast.success("Pathologie ajoutée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
      <div className="w-full max-w-md rounded-lg border bg-background p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="mb-1 text-base font-semibold">Ajouter la pathologie</h3>
        <p className="mb-4 text-sm text-muted-foreground">« {nom} »</p>
        <p className="mb-4 rounded-md bg-warning/10 px-3 py-2 text-xs text-foreground">Vérifiez d'abord que la pathologie n'existe pas déjà. Le côté (droit / gauche) est inutile pour les rapports : « Contusion du coude droit » et « Contusion du coude gauche » sont comptées ensemble.</p>
        <label className="mb-3 block">
          <span className="mb-1.5 block text-sm font-medium">Groupe de pathologie *</span>
          <SearchableSelect
            value={groupeId}
            onChange={(e) => setGroupeId(e.target.value)}
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          >
            <option value="">— Choisir un groupe —</option>
            {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}
            <option value={NEW}>➕ Nouveau groupe…</option>
          </SearchableSelect>
        </label>
        {groupeId === NEW && (
          <label className="mb-3 block">
            <span className="mb-1.5 block text-sm font-medium">Nom du nouveau groupe *</span>
            <input
              autoFocus
              value={newGroupeNom}
              onChange={(e) => setNewGroupeNom(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              placeholder="Ex : Pathologies digestives"
            />
          </label>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Annuler</button>
          <button
            type="button"
            disabled={!canSave || saving}
            onClick={submit}
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {saving ? "Ajout…" : "Ajouter"}
          </button>
        </div>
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
