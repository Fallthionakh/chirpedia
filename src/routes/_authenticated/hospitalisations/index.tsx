import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { BedDouble, Plus, Search } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hospitalisations/")({
  head: () => ({ meta: [{ title: "Hospitalisations — CHIRPED" }] }),
  component: List,
});

type Row = { id: string; date_entree: string; date_sortie: string | null; service: string | null; lit: string | null; diagnostic_entree: string | null; hospitalization_status: string | null; discharge_reason: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null } | null };

function badgeFor(h: Row) {
  if (h.hospitalization_status === "cloturee") {
    if (h.discharge_reason === "Décès") return { label: "Décédé", cls: "bg-destructive/15 text-destructive" };
    if (h.discharge_reason === "Référence" || h.discharge_reason === "Transfert") return { label: "Référé/Transféré", cls: "bg-orange-500/15 text-orange-600" };
    return { label: "Exéat réalisé", cls: "bg-muted text-muted-foreground" };
  }
  return { label: "Hospitalisé", cls: "bg-success/15 text-success" };
}

function List() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      const { data } = await supabase.from("hospitalisations").select("id,date_entree,date_sortie,service,lit,diagnostic_entree,hospitalization_status,discharge_reason,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)").order("date_entree", { ascending: false }).limit(300);
      let list = (data ?? []) as unknown as Row[];
      const term = q.trim().toLowerCase();
      if (term) list = list.filter((h) => h.patient && [h.patient.prenom, h.patient.nom, h.patient.numero_dossier, h.patient.ancien_numero_dossier, h.patient.telephone_parent].filter(Boolean).some((v) => v!.toLowerCase().includes(term)));
      setItems(list);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hospitalisations</h1>
          <p className="text-sm text-muted-foreground">Séjours en cours et passés.</p>
        </div>
        <Link to="/hospitalisations/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle hospitalisation</Link>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher patient (nom, prénom, n° dossier, téléphone)…" className="w-full rounded-md border bg-card py-2.5 pl-9 pr-3 text-sm" />
      </div>
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Salle</th><th className="px-4 py-3">Lit</th><th className="px-4 py-3">Diagnostic d'entrée</th><th className="px-4 py-3">Statut</th></tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={7} className="p-10 text-center text-muted-foreground"><BedDouble className="mx-auto mb-2 h-6 w-6" />Aucune hospitalisation.</td></tr>}
            {items.map((h) => {
              const b = badgeFor(h);
              return (
              <tr key={h.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 whitespace-nowrap"><Link to="/hospitalisations/$id" params={{ id: h.id }} className="text-primary hover:underline">{formatDate(h.date_entree)}</Link></td>
                <td className="px-4 py-3 whitespace-nowrap">{h.date_sortie ? formatDate(h.date_sortie) : <span className="text-success">En cours</span>}</td>
                <td className="px-4 py-3">
                  {h.patient ? <Link to="/patients/$id" params={{ id: h.patient.id }} className="font-medium text-primary hover:underline">{h.patient.prenom} {h.patient.nom}</Link> : "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{h.service ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{h.lit ?? "—"}</td>
                <td className="px-4 py-3"><Link to="/hospitalisations/$id" params={{ id: h.id }} className="hover:underline">{h.diagnostic_entree ?? "—"}</Link></td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span></td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
