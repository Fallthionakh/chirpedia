import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Plus, Search, Stethoscope } from "lucide-react";

export const Route = createFileRoute("/_authenticated/consultations/")({
  head: () => ({ meta: [{ title: "Consultations — CHIRPED" }] }),
  component: ConsultationsList,
});

type Row = {
  id: string;
  date_consultation: string;
  motif: string | null;
  diagnostic_principal: string | null;
  statut: string;
  modifie_le: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null } | null;
};

function ConsultationsList() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [filtreStatut, setFiltreStatut] = useState<"tous" | "en_cours" | "termine">("tous");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [motif, setMotif] = useState("");
  const [diag, setDiag] = useState("");

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("consultations")
        .select("id,date_consultation,motif,diagnostic_principal,statut,modifie_le,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .order("date_consultation", { ascending: false })
        .limit(500);
      if (filtreStatut !== "tous") req = req.eq("statut", filtreStatut);
      if (debut) req = req.gte("date_consultation", debut);
      if (fin) req = req.lte("date_consultation", fin);
      if (motif.trim()) req = req.ilike("motif", `%${motif.trim()}%`);
      if (diag.trim()) req = req.ilike("diagnostic_principal", `%${diag.trim()}%`);
      const { data } = await req;
      let list = (data ?? []) as unknown as Row[];
      const term = q.trim().toLowerCase();
      if (term) {
        list = list.filter((c) => {
          if (!c.patient) return false;
          const p = c.patient;
          return [p.prenom, p.nom, p.numero_dossier, p.ancien_numero_dossier, p.telephone_parent]
            .filter(Boolean).some((v) => v!.toLowerCase().includes(term));
        });
      }
      setItems(list);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q, filtreStatut, debut, fin, motif, diag]);

  const reset = () => { setDebut(""); setFin(""); setMotif(""); setDiag(""); setFiltreStatut("tous"); };
  const hasF = !!debut || !!fin || !!motif || !!diag || filtreStatut !== "tous";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Consultations</h1>
          <p className="text-sm text-muted-foreground">Dernières consultations enregistrées.</p>
        </div>
        <Link to="/consultations/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle consultation</Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[260px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher patient (nom, prénom, n° dossier, téléphone)…" className="w-full rounded-md border bg-card py-2.5 pl-9 pr-3 text-sm" />
        </div>
        <div className="flex items-center gap-1 rounded-md border bg-card p-1 text-xs">
          {([["tous", "Tous"], ["en_cours", "En cours"], ["termine", "Terminées"]] as const).map(([v, l]) => (
            <button key={v} onClick={() => setFiltreStatut(v)} className={`rounded px-3 py-1.5 font-medium transition ${filtreStatut === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Motif contient</span><input value={motif} onChange={(e) => setMotif(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Diagnostic contient</span><input value={diag} onChange={(e) => setDiag(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        {hasF && <button onClick={reset} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
      </div>


      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Motif</th><th className="px-4 py-3">Diagnostic principal</th></tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-muted-foreground"><Stethoscope className="mx-auto mb-2 h-6 w-6" />Aucune consultation.</td></tr>}
            {items.map((c) => (
              <tr key={c.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 whitespace-nowrap">
                  <Link to="/consultations/$id" params={{ id: c.id }} className="font-medium text-primary hover:underline">{formatDate(c.date_consultation)}</Link>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="flex flex-wrap gap-1.5"><StatutBadge statut={c.statut} />{c.modifie_le && <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifiée</span>}</div>
                </td>
                <td className="px-4 py-3">
                  {c.patient ? (
                    <Link to="/patients/$id" params={{ id: c.patient.id }} className="font-medium hover:underline">{c.patient.prenom} {c.patient.nom}</Link>
                  ) : "—"}
                  {c.patient && <div className="text-xs font-mono text-muted-foreground">{c.patient.numero_dossier}</div>}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{c.motif ?? "—"}</td>
                <td className="px-4 py-3">
                  <Link to="/consultations/$id" params={{ id: c.id }} className="hover:underline">{c.diagnostic_principal ?? "—"}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatutBadge({ statut }: { statut: string }) {
  if (statut === "termine") return <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">Terminée</span>;
  return <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">En cours</span>;
}
