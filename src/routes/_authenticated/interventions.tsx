import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Scissors } from "lucide-react";

export const Route = createFileRoute("/_authenticated/interventions")({
  head: () => ({ meta: [{ title: "Interventions — CHIRPED" }] }),
  component: List,
});

type Row = { id: string; date_operatoire: string; type_intervention: string | null; chirurgien: string | null; evolution: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null };

function List() {
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("interventions").select("id,date_operatoire,type_intervention,chirurgien,evolution,patient:patients(id,prenom,nom,numero_dossier)").order("date_operatoire", { ascending: false }).limit(200);
      setItems((data ?? []) as unknown as Row[]);
      setLoading(false);
    })();
  }, []);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Interventions chirurgicales</h1>
        <p className="text-sm text-muted-foreground">Programme opératoire et historique.</p>
      </div>
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Chirurgien</th><th className="px-4 py-3">Évolution</th></tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-muted-foreground"><Scissors className="mx-auto mb-2 h-6 w-6" />Aucune intervention.</td></tr>}
            {items.map((i) => (
              <tr key={i.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(i.date_operatoire)}</td>
                <td className="px-4 py-3">
                  {i.patient ? <Link to="/patients/$id" params={{ id: i.patient.id }} className="font-medium text-primary hover:underline">{i.patient.prenom} {i.patient.nom}</Link> : "—"}
                </td>
                <td className="px-4 py-3">{i.type_intervention ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{i.chirurgien ?? "—"}</td>
                <td className="px-4 py-3">
                  {i.evolution === "favorable" && <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Favorable</span>}
                  {i.evolution === "defavorable" && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">Défavorable</span>}
                  {!i.evolution && "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
