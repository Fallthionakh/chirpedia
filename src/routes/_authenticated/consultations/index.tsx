import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Plus, Search, Stethoscope } from "lucide-react";

export const Route = createFileRoute("/_authenticated/consultations/")({
  head: () => ({ meta: [{ title: "Consultations — CHIRPED" }] }),
  component: ConsultationsList,
});

type Row = { id: string; date_consultation: string; motif: string | null; diagnostic_principal: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null } | null };

function ConsultationsList() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      const { data } = await supabase.from("consultations")
        .select("id,date_consultation,motif,diagnostic_principal,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .order("date_consultation", { ascending: false })
        .limit(300);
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
  }, [q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Consultations</h1>
          <p className="text-sm text-muted-foreground">Dernières consultations enregistrées.</p>
        </div>
        <Link to="/consultations/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle consultation</Link>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher patient (nom, prénom, n° dossier, téléphone)…" className="w-full rounded-md border bg-card py-2.5 pl-9 pr-3 text-sm" />
      </div>

      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Motif</th><th className="px-4 py-3">Diagnostic principal</th></tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={4} className="p-10 text-center text-muted-foreground"><Stethoscope className="mx-auto mb-2 h-6 w-6" />Aucune consultation.</td></tr>}
            {items.map((c) => (
              <tr key={c.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 whitespace-nowrap">
                  <Link to="/consultations/$id" params={{ id: c.id }} className="font-medium text-primary hover:underline">{formatDate(c.date_consultation)}</Link>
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
