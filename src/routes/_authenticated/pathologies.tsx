import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";

export const Route = createFileRoute("/_authenticated/pathologies")({
  head: () => ({
    meta: [
      { title: "Pathologies & groupes — CHIRPEDIA" },
      { name: "description", content: "Référentiel des pathologies et groupes diagnostiques utilisés dans les consultations et rapports." },
      { property: "og:title", content: "Pathologies & groupes — CHIRPEDIA" },
      { property: "og:description", content: "Référentiel des pathologies et groupes diagnostiques." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PathologiesPage,
});

type Groupe = { id: string; nom: string };
type Patho = { id: string; nom: string; groupe_id: string | null };

const inputCls = "w-full rounded-md border bg-background px-2 py-1.5 text-sm";

function PathologiesPage() {
  const [groupes, setGroupes] = useState<Groupe[]>([]);
  const [pathos, setPathos] = useState<Patho[]>([]);
  const [q, setQ] = useState("");
  const [newGroupe, setNewGroupe] = useState("");
  const [newPathoNom, setNewPathoNom] = useState("");
  const [newPathoGroupe, setNewPathoGroupe] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editNom, setEditNom] = useState("");
  const [editGroupe, setEditGroupe] = useState("");
  const [editGroupeId, setEditGroupeId] = useState<string | null>(null);
  const [editGroupeNom, setEditGroupeNom] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkGroupe, setBulkGroupe] = useState("");
  const [selGroupe, setSelGroupe] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [g, p] = await Promise.all([
      supabase.from("groupes_diagnostiques").select("id,nom").order("nom"),
      supabase.from("pathologies").select("id,nom,groupe_id").order("nom"),
    ]);
    setGroupes(g.data ?? []);
    setPathos(p.data ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const groupeNom = (id: string | null) => groupes.find((x) => x.id === id)?.nom ?? "";

  const rows = useMemo(
    () => pathos
      .filter((p) => !selGroupe || p.groupe_id === selGroupe)
      .filter((p) => matchesQuery([p.nom, groupeNom(p.groupe_id)], q))
      .sort((a, b) => (groupeNom(a.groupe_id) || "~").localeCompare(groupeNom(b.groupe_id) || "~") || a.nom.localeCompare(b.nom)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pathos, groupes, q, selGroupe],
  );
  const pg = useListPagination(rows, q + "|" + (selGroupe ?? ""));

  const addGroupe = async () => {
    if (!newGroupe.trim()) return;
    const { error } = await supabase.from("groupes_diagnostiques").insert({ nom: newGroupe.trim() });
    if (error) return toast.error(error.message);
    setNewGroupe(""); toast.success("Groupe ajouté"); load();
  };
  const delGroupe = async (id: string) => {
    const n = pathos.filter((p) => p.groupe_id === id).length;
    if (n > 0) return toast.error(`Ce groupe contient ${n} pathologie(s) : réaffectez-les avant de le supprimer.`);
    if (!confirm("Supprimer ce groupe ?")) return;
    const { error } = await supabase.from("groupes_diagnostiques").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };
  const saveGroupe = async () => {
    if (!editGroupeId || !editGroupeNom.trim()) return;
    const { error } = await supabase.from("groupes_diagnostiques").update({ nom: editGroupeNom.trim() }).eq("id", editGroupeId);
    if (error) return toast.error(error.message);
    setEditGroupeId(null); toast.success("Groupe renommé — pris en compte dans les rapports"); load();
  };
  const addPatho = async () => {
    if (!newPathoNom.trim()) return;
    if (!newPathoGroupe) return toast.error("Choisissez un groupe.");
    const { error } = await supabase.from("pathologies").insert({ nom: newPathoNom.trim(), groupe_id: newPathoGroupe });
    if (error) return toast.error(error.message);
    setNewPathoNom(""); toast.success("Pathologie ajoutée"); load();
  };
  const toggleCheck = (id: string) => setChecked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allPageChecked = pg.rows.length > 0 && pg.rows.every((p) => checked.has(p.id));
  const togglePage = () => setChecked((s) => { const n = new Set(s); for (const p of pg.rows) { if (allPageChecked) n.delete(p.id); else n.add(p.id); } return n; });
  const applyBulk = async () => {
    if (!checked.size) return;
    if (!bulkGroupe) return toast.error("Choisissez le groupe de destination.");
    if (!confirm(`Déplacer ${checked.size} pathologie(s) vers « ${groupeNom(bulkGroupe)} » ?`)) return;
    const ids = [...checked];
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from("pathologies").update({ groupe_id: bulkGroupe }).in("id", ids.slice(i, i + 200));
      if (error) return toast.error(error.message);
    }
    toast.success(`${ids.length} pathologie(s) déplacée(s) — pris en compte dans les rapports`);
    setChecked(new Set()); setBulkGroupe(""); load();
  };
  const startEdit = (p: Patho) => { setEditId(p.id); setEditNom(p.nom); setEditGroupe(p.groupe_id ?? ""); };
  const savePatho = async (p: Patho) => {
    const nom = editNom.trim();
    if (!nom) return toast.error("Le nom est obligatoire.");
    const { error } = await supabase.from("pathologies").update({ nom, groupe_id: editGroupe || null }).eq("id", p.id);
    if (error) return toast.error(error.message);
    // L'ancien libellé reste reconnu dans les rapports (les dossiers déjà saisis ne sont pas réécrits).
    if (nom !== p.nom) {
      const { error: sErr } = await supabase.from("diagnostic_synonymes").insert({
        terme: p.nom, libelle_normalise: nom, groupe_id: editGroupe || null, note: "Renommage depuis le référentiel",
      });
      if (sErr) toast.warning("Pathologie renommée, mais l'ancien libellé n'a pas pu être relié : " + sErr.message);
    }
    setEditId(null); toast.success("Modification enregistrée — prise en compte dans les rapports"); load();
  };
  const delPatho = async (id: string) => {
    if (!confirm("Supprimer cette pathologie du référentiel ?")) return;
    const { error } = await supabase.from("pathologies").delete().eq("id", id);
    if (error) return toast.error(error.message.includes("foreign key") ? "Pathologie utilisée dans des consultations : modifiez-la plutôt que de la supprimer." : error.message);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Pathologies & groupes diagnostiques</h1>
        <p className="text-sm text-muted-foreground">Les modifications s'appliquent aux saisies, aux dossiers et aux rapports, sans réécrire les dossiers patients.</p>
      </div>

      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher une pathologie ou un groupe diagnostique…" includeArchives={false} />

      <div className="grid gap-5 xl:grid-cols-[320px_1fr]">
        <div className="rounded-lg border bg-card p-4 shadow-sm">
          <h2 className="mb-3 font-semibold">Groupes</h2>
          <div className="mb-3 flex gap-2">
            <input value={newGroupe} onChange={(e) => setNewGroupe(e.target.value)} placeholder="Nouveau groupe…" className={inputCls} />
            <Button size="sm" onClick={addGroupe}><Plus className="h-4 w-4" /></Button>
          </div>
          <ul className="max-h-[560px] divide-y overflow-y-auto">
            {groupes.filter((g) => matchesQuery([g.nom], q)).map((g) => (
              <li key={g.id} className="flex items-center gap-2 py-1.5 text-sm">
                {editGroupeId === g.id ? (
                  <>
                    <input autoFocus value={editGroupeNom} onChange={(e) => setEditGroupeNom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && saveGroupe()} className={inputCls} />
                    <Button size="icon" variant="ghost" onClick={saveGroupe}><Check className="h-4 w-4 text-primary" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => setEditGroupeId(null)}><X className="h-4 w-4" /></Button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => { const next = selGroupe === g.id ? null : g.id; setSelGroupe(next); setNewPathoGroupe(next ?? ""); }} className={`flex-1 rounded px-1.5 py-1 text-left hover:bg-accent ${selGroupe === g.id ? "bg-primary/10 font-medium text-primary" : ""}`}>{g.nom} <span className="text-xs text-muted-foreground">({pathos.filter((p) => p.groupe_id === g.id).length})</span></button>
                    <Button size="icon" variant="ghost" onClick={() => { setEditGroupeId(g.id); setEditGroupeNom(g.nom); }}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => delGroupe(g.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border bg-card p-4 shadow-sm">
          {selGroupe && (
            <div className="mb-3 flex items-center justify-between rounded-md bg-primary/10 px-3 py-2 text-sm">
              <span>Pathologies du groupe <b>{groupeNom(selGroupe)}</b> ({rows.length})</span>
              <Button size="sm" variant="ghost" onClick={() => { setSelGroupe(null); setNewPathoGroupe(""); }}><X className="h-4 w-4" />Tous les groupes</Button>
            </div>
          )}
          <div className="mb-3 grid gap-2 md:grid-cols-[1fr_1fr_auto]">
            <select value={newPathoGroupe} onChange={(e) => setNewPathoGroupe(e.target.value)} className={inputCls}>
              <option value="">— Groupe —</option>
              {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}
            </select>
            <input value={newPathoNom} onChange={(e) => setNewPathoNom(e.target.value)} placeholder="Nouvelle pathologie (sans le côté)…" className={inputCls} />
            <Button onClick={addPatho}><Plus className="h-4 w-4" />Ajouter</Button>
          </div>
          {checked.size > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm">
              <span className="font-medium">{checked.size} sélectionnée(s)</span>
              <Button size="sm" variant="ghost" onClick={() => setChecked(new Set(rows.map((p) => p.id)))}>Tout sélectionner ({rows.length})</Button>
              <select value={bulkGroupe} onChange={(e) => setBulkGroupe(e.target.value)} className="rounded-md border bg-background px-2 py-1.5 text-sm">
                <option value="">— Déplacer vers le groupe —</option>
                {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}
              </select>
              <Button size="sm" onClick={applyBulk}>Appliquer</Button>
              <Button size="sm" variant="ghost" onClick={() => setChecked(new Set())}><X className="h-4 w-4" />Annuler</Button>
            </div>
          )}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"><input type="checkbox" aria-label="Sélectionner la page" checked={allPageChecked} onChange={togglePage} /></TableHead>
                <TableHead className="w-[32%]">Groupe</TableHead>
                <TableHead>Pathologie</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pg.rows.map((p) => editId === p.id ? (
                <TableRow key={p.id} className="bg-accent/40">
                  <TableCell />
                  <TableCell>
                    <select value={editGroupe} onChange={(e) => setEditGroupe(e.target.value)} className={inputCls}>
                      <option value="">— Sans groupe —</option>
                      {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}
                    </select>
                  </TableCell>
                  <TableCell>
                    <input autoFocus value={editNom} onChange={(e) => setEditNom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && savePatho(p)} className={inputCls} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => savePatho(p)}><Check className="h-4 w-4 text-primary" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => setEditId(null)}><X className="h-4 w-4" /></Button>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={p.id} className={checked.has(p.id) ? "bg-primary/5" : ""}>
                  <TableCell><input type="checkbox" aria-label={`Sélectionner ${p.nom}`} checked={checked.has(p.id)} onChange={() => toggleCheck(p.id)} /></TableCell>
                  <TableCell className="text-muted-foreground">{groupeNom(p.groupe_id) || <span className="text-destructive">Sans groupe</span>}</TableCell>
                  <TableCell>{p.nom}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => startEdit(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => delPatho(p.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow><TableCell colSpan={4} className="py-6 text-center text-muted-foreground">Aucune pathologie.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
          <ListPagination {...pg} />
        </div>
      </div>
    </div>
  );
}
