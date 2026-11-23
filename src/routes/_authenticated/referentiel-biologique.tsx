import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Info, Plus, Save, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { invalidateLabReferences, loadLabReferences, type LabReference } from "@/lib/lab-references";
import { SmartSearch, matchesQuery } from "@/components/SmartSearch";

export const Route = createFileRoute("/_authenticated/referentiel-biologique")({
  head: () => ({ meta: [
    { title: "Référentiel biologique — CHIRPEDIA" },
    { name: "description", content: "Valeurs normales et seuils critiques des examens de laboratoire par âge et sexe." },
    { property: "og:title", content: "Référentiel biologique — CHIRPEDIA" },
    { property: "og:description", content: "Paramétrage des fourchettes biologiques." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: Page,
});

type Row = Omit<LabReference, "id" | "synonymes"> & { id?: string; synonymes: string; _dirty?: boolean };
const toRow = (r: LabReference): Row => ({ ...r, synonymes: r.synonymes.join(", ") });

function Page() {
  const { user } = useAuth();
  const { can, loading } = useRoles(user?.id);
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const load = async () => {
    const { data } = await supabase.from("lab_references").select("*").order("examen").order("age_min_jours");
    setRows(((data ?? []) as LabReference[]).map(toRow));
  };
  useEffect(() => { void load(); }, []);
  if (loading) return null;
  if (!can("biologie.manage")) return <p className="p-6 text-sm text-muted-foreground">Accès réservé aux administrateurs, médecins et anesthésistes.</p>;

  const upd = (i: number, k: keyof Row, v: unknown) => setRows((s) => s.map((r, j) => (j === i ? { ...r, [k]: v, _dirty: true } : r)));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
  const save = async (r: Row) => {
    if (!r.examen.trim()) return toast.error("Nom de l'examen requis");
    const { _dirty, id, ...rest } = r; void _dirty;
    const payload = { ...rest, synonymes: r.synonymes.split(/[,;]/).map((s) => s.trim()).filter(Boolean), updated_by: user?.id, updated_at: new Date().toISOString() };
    const { error } = id ? await supabase.from("lab_references").update(payload).eq("id", id) : await supabase.from("lab_references").insert(payload);
    if (error) return toast.error(error.message);
    invalidateLabReferences(); void loadLabReferences(true); toast.success("Référence enregistrée"); void load();
  };
  const del = async (r: Row) => {
    if (!r.id) return setRows((s) => s.filter((x) => x !== r));
    if (!confirm(`Supprimer la référence « ${r.examen} » ?`)) return;
    const { error } = await supabase.from("lab_references").delete().eq("id", r.id);
    if (error) return toast.error(error.message);
    invalidateLabReferences(); void load();
  };
  const add = () => setRows((s) => [{ examen: "", synonymes: "", unite: "", sexe: "tous", age_min_jours: 0, age_max_jours: 99999, borne_basse: null, borne_haute: null, critique_basse: null, critique_haute: null, explication_basse: "", explication_haute: "", actif: true, _dirty: true }, ...s]);
  const c = "w-full rounded border bg-background px-2 py-1 text-xs";
  const shown = rows.map((r, i) => ({ r, i })).filter(({ r }) => !r.id || matchesQuery([r.examen, r.synonymes, r.unite], q));

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Référentiel biologique</h1>
          <p className="text-sm text-muted-foreground">Fourchettes normales et seuils critiques par âge (en jours) et sexe. À valider par votre laboratoire de référence.</p>
        </div>
        <button onClick={add} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" />Ajouter</button>
      </div>
      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher un examen…" />
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50"><tr>{[
            <span key="examen">Examen</span>,
            <span key="syn">Synonymes</span>,
            <span key="unite">Unité</span>,
            <span key="sexe">Sexe</span>,
            <span key="agemin">Âge min (j)</span>,
            <span key="agemax">Âge max (j)</span>,
            <span key="min">Valeur min</span>,
            <span key="max">Valeur max</span>,
            <span key="cb" className="inline-flex items-center gap-1" title="Seuil en deçà duquel le résultat représente une urgence médicale nécessitant une prise en charge immédiate (facultatif). Laisser vide si non applicable.">Seuil d'urgence bas <Info className="h-3 w-3 text-muted-foreground" /></span>,
            <span key="ch" className="inline-flex items-center gap-1" title="Seuil au-delà duquel le résultat représente une urgence médicale nécessitant une prise en charge immédiate (facultatif). Laisser vide si non applicable.">Seuil d'urgence haut <Info className="h-3 w-3 text-muted-foreground" /></span>,
            <span key="eb">Explication si bas</span>,
            <span key="eh">Explication si haut</span>,
            <span key="actif">Actif</span>,
            <span key="actions"></span>,
          ].map((h, i) => <th key={i} className="px-2 py-2 text-left font-semibold">{h}</th>)}</tr></thead>
          <tbody>
            {shown.map(({ r, i }) => (
              <tr key={r.id ?? `new-${i}`} className="border-t align-top">
                <td className="p-1"><input className={c} value={r.examen} onChange={(e) => upd(i, "examen", e.target.value)} /></td>
                <td className="p-1"><input className={c} value={r.synonymes} onChange={(e) => upd(i, "synonymes", e.target.value)} /></td>
                <td className="p-1 w-16"><input className={c} value={r.unite ?? ""} onChange={(e) => upd(i, "unite", e.target.value)} /></td>
                <td className="p-1"><SearchableSelect className={c} value={r.sexe} onChange={(e) => upd(i, "sexe", e.target.value)}><option value="tous">Tous</option><option value="M">M</option><option value="F">F</option></SearchableSelect></td>
                {(["age_min_jours","age_max_jours","borne_basse","borne_haute","critique_basse","critique_haute"] as const).map((k) => (
                  <td key={k} className="p-1 w-20"><input className={c} inputMode="decimal" value={r[k] ?? ""} onChange={(e) => upd(i, k, k.startsWith("age") ? Number(e.target.value || 0) : num(e.target.value))} /></td>
                ))}
                <td className="p-1"><textarea rows={1} className={c} value={r.explication_basse ?? ""} onChange={(e) => upd(i, "explication_basse", e.target.value)} /></td>
                <td className="p-1"><textarea rows={1} className={c} value={r.explication_haute ?? ""} onChange={(e) => upd(i, "explication_haute", e.target.value)} /></td>
                <td className="p-1 text-center"><input type="checkbox" checked={r.actif} onChange={(e) => upd(i, "actif", e.target.checked)} /></td>
                <td className="p-1 whitespace-nowrap">
                  <button onClick={() => void save(r)} disabled={!r._dirty} className="rounded p-1 text-primary disabled:opacity-30" aria-label="Enregistrer"><Save className="h-4 w-4" /></button>
                  <button onClick={() => void del(r)} className="rounded p-1 text-destructive" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Repères d'âge : 28 j = nouveau-né, 365 j = 1 an, 4380 j = 12 ans. Les alertes sont une aide à la décision, pas un diagnostic.</p>
    </div>
  );
}
