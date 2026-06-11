import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { BedDouble } from "lucide-react";

export const Route = createFileRoute("/_authenticated/hospitalisations")({
  head: () => ({ meta: [{ title: "Hospitalisations — CHIRPED" }] }),
  component: List,
});

type Row = { id: string; date_entree: string; date_sortie: string | null; service: string | null; diagnostic_entree: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null };

function List() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("hospitalisations").select("id,date_entree,date_sortie,service,diagnostic_entree,patient:patients(id,prenom,nom,numero_dossier)").order("date_entree", { ascending: false }).limit(200);
      setItems((data ?? []) as unknown as Row[]);
      setLoading(false);
    })();
  }, []);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Hospitalisations</h1>
        <p className="text-sm text-muted-foreground">Séjours en cours et passés.</p>
      </div>
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Service</th><th className="px-4 py-3">Diagnostic d'entrée</th></tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-muted-foreground"><BedDouble className="mx-auto mb-2 h-6 w-6" />Aucune hospitalisation.</td></tr>}
            {items.map((h) => (
              <tr key={h.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(h.date_entree)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{h.date_sortie ? formatDate(h.date_sortie) : <span className="text-success">En cours</span>}</td>
                <td className="px-4 py-3">
                  {h.patient ? <Link to="/patients/$id" params={{ id: h.patient.id }} className="font-medium text-primary hover:underline">{h.patient.prenom} {h.patient.nom}</Link> : "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{h.service ?? "—"}</td>
                <td className="px-4 py-3">{h.diagnostic_entree ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
