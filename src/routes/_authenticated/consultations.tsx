import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Stethoscope } from "lucide-react";

export const Route = createFileRoute("/_authenticated/consultations")({
  head: () => ({ meta: [{ title: "Consultations — CHIRPED" }] }),
  component: ConsultationsList,
});

type Row = { id: string; date_consultation: string; motif: string | null; diagnostic_principal: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null };

function ConsultationsList() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("consultations").select("id,date_consultation,motif,diagnostic_principal,patient:patients(id,prenom,nom,numero_dossier)").order("date_consultation", { ascending: false }).limit(200);
      setItems((data ?? []) as unknown as Row[]);
      setLoading(false);
    })();
  }, []);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Consultations</h1>
        <p className="text-sm text-muted-foreground">Dernières consultations enregistrées.</p>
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
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(c.date_consultation)}</td>
                <td className="px-4 py-3">
                  {c.patient ? (
                    <Link to="/patients/$id" params={{ id: c.patient.id }} className="font-medium text-primary hover:underline">{c.patient.prenom} {c.patient.nom}</Link>
                  ) : "—"}
                  {c.patient && <div className="text-xs font-mono text-muted-foreground">{c.patient.numero_dossier}</div>}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{c.motif ?? "—"}</td>
                <td className="px-4 py-3">{c.diagnostic_principal ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
