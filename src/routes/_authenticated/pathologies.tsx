import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/pathologies")({
  head: () => ({ meta: [{ title: "Pathologies — CHIRPED" }] }),
  component: PathologiesPage,
});

type Groupe = { id: string; nom: string };
type Patho = { id: string; nom: string; groupe_id: string | null };

function PathologiesPage() {
  const [groupes, setGroupes] = useState<Groupe[]>([]);
  const [pathos, setPathos] = useState<Patho[]>([]);
  const [q, setQ] = useState("");
  const [newGroupe, setNewGroupe] = useState("");
  const [newPathoNom, setNewPathoNom] = useState("");
  const [newPathoGroupe, setNewPathoGroupe] = useState("");

  const load = useCallback(async () => {
    const [g, p] = await Promise.all([
      supabase.from("groupes_diagnostiques").select("id,nom").order("nom"),
      supabase.from("pathologies").select("id,nom,groupe_id").order("nom"),
    ]);
    setGroupes(g.data ?? []);
    setPathos(p.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const addGroupe = async () => {
    if (!newGroupe.trim()) return;
    const { error } = await supabase.from("groupes_diagnostiques").insert({ nom: newGroupe.trim() });
    if (error) return toast.error(error.message);
    setNewGroupe(""); toast.success("Groupe ajouté"); load();
  };
  const delGroupe = async (id: string) => {
    if (!confirm("Supprimer ce groupe ?")) return;
    const { error } = await supabase.from("groupes_diagnostiques").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };
  const addPatho = async () => {
    if (!newPathoNom.trim()) return;
    const { error } = await supabase.from("pathologies").insert({ nom: newPathoNom.trim(), groupe_id: newPathoGroupe || null });
    if (error) return toast.error(error.message);
    setNewPathoNom(""); toast.success("Pathologie ajoutée"); load();
  };
  const delPatho = async (id: string) => {
    const { error } = await supabase.from("pathologies").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pathologies & groupes diagnostiques</h1>
        <p className="text-sm text-muted-foreground">Gérez la liste référentielle utilisée dans les consultations.</p>
      </div>

      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher une pathologie ou un groupe diagnostique…" />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">Groupes diagnostiques</h2>
          <div className="mb-4 flex gap-2">
            <input value={newGroupe} onChange={(e) => setNewGroupe(e.target.value)} placeholder="Nouveau groupe…" className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
            <button onClick={addGroupe} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Ajouter</button>
          </div>
          <ul className="divide-y">
            {groupes.filter((g) => matchesQuery([g.nom], q)).map((g) => (
              <li key={g.id} className="flex items-center justify-between py-2 text-sm">
                <span>{g.nom}</span>
                <button onClick={() => delGroupe(g.id)} className="text-destructive hover:underline"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
            {groupes.length === 0 && <li className="py-4 text-center text-sm text-muted-foreground">Aucun groupe.</li>}
          </ul>
        </div>

        <div className="rounded-lg border bg-card p-5 shadow-sm">
          <h2 className="mb-3 font-semibold">Pathologies</h2>
          <div className="mb-4 grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <input value={newPathoNom} onChange={(e) => setNewPathoNom(e.target.value)} placeholder="Nouvelle pathologie…" className="rounded-md border bg-background px-3 py-2 text-sm" />
            <select value={newPathoGroupe} onChange={(e) => setNewPathoGroupe(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">— Groupe —</option>
              {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}
            </select>
            <button onClick={addPatho} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Ajouter</button>
          </div>
          <div className="max-h-[480px] overflow-y-auto">
            <ul className="divide-y">
              {pathos.filter((p) => matchesQuery([p.nom, groupes.find((x) => x.id === p.groupe_id)?.nom], q)).map((p) => {
                const g = groupes.find((x) => x.id === p.groupe_id);
                return (
                  <li key={p.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <div>{p.nom}</div>
                      {g && <div className="text-xs text-muted-foreground">{g.nom}</div>}
                    </div>
                    <button onClick={() => delPatho(p.id)} className="text-destructive hover:underline"><Trash2 className="h-4 w-4" /></button>
                  </li>
                );
              })}
              {pathos.length === 0 && <li className="py-4 text-center text-sm text-muted-foreground">Aucune pathologie.</li>}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
