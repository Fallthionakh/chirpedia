import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronRight, FileText, Printer } from "lucide-react";
import {
  fetchTreatments,
  generateFicheTraitementPdf,
  openPdf,
  printPdf,
  treatmentDosage,
  treatmentName,
  treatmentRhythm,
  treatmentRoute,
  type ExecutionRow,
  type TreatmentRow,
} from "@/lib/ordonnance-sortie-pdf";

function fmtDateTime(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function FicheTraitement({ patientId, hospitalisationId }: { patientId: string; hospitalisationId?: string | null }) {
  const [treatments, setTreatments] = useState<TreatmentRow[]>([]);
  const [executions, setExecutions] = useState<ExecutionRow[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchTreatments({ patientId, hospitalisationId });
      setTreatments(rows);
      if (rows.length) {
        const { data, error } = await supabase
          .from("traitement_executions")
          .select("id,traitement_id,scheduled_at,done_at,observation,statut,motif_retard,executant_nom")
          .in("traitement_id", rows.map((r) => r.id))
          .order("scheduled_at");
        if (error) throw error;
        setExecutions((data ?? []) as ExecutionRow[]);
      } else setExecutions([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, [patientId, hospitalisationId]);

  useEffect(() => { void load(); }, [load]);

  const exportPdf = async (print: boolean) => {
    const doc = await generateFicheTraitementPdf({ patientId, treatments, executions });
    print ? printPdf(doc) : openPdf(doc);
  };

  if (loading) return <p className="p-4 text-sm text-muted-foreground">Chargement…</p>;
  if (!treatments.length) return <div className="rounded-md border border-dashed bg-secondary/30 p-5 text-center text-sm text-muted-foreground">Aucun traitement reçu pour ce séjour.</div>;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-primary">Traitements reçus par le patient ({treatments.length})</div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void exportPdf(false)}><FileText />Voir en PDF</Button>
          <Button size="sm" variant="outline" onClick={() => void exportPdf(true)}><Printer />Imprimer</Button>
        </div>
      </div>

      <div className="space-y-2">
        {treatments.map((t) => {
          const execs = executions.filter((e) => e.traitement_id === t.id);
          const done = execs.filter((e) => e.done_at).length;
          const expanded = open === t.id;
          const state = t.suspended_at ? { label: "Suspendu", cls: "bg-muted text-muted-foreground" }
            : done >= execs.length && execs.length > 0 ? { label: "Terminé", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" }
            : { label: "En cours", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
          return (
            <div key={t.id} className="rounded-md border bg-card">
              <button type="button" onClick={() => setOpen(expanded ? null : t.id)} className="flex w-full items-start justify-between gap-3 p-3 text-left hover:bg-accent/50">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    {treatmentName(t)}
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${state.cls}`}>{state.label}</span>
                  </div>
                  <div className="mt-1 pl-6 text-xs text-muted-foreground">
                    {treatmentDosage(t)} · {treatmentRoute(t)} · {treatmentRhythm(t)}
                  </div>
                  <div className="mt-1 pl-6 text-xs text-muted-foreground">Prescripteur : {t.prescripteur_nom || "—"} · le {fmtDateTime(t.created_at)}</div>
                  {t.instructions && <div className="mt-1 pl-6 text-xs italic text-muted-foreground">{t.instructions}</div>}
                  {t.suspended_at && <div className="mt-1 pl-6 text-xs text-muted-foreground">Suspendu le {fmtDateTime(t.suspended_at)} — {t.suspension_reason}</div>}
                  {t.relais_oral && <div className="mt-1 pl-6 text-xs text-primary">Relais oral ({t.relais_statut}) : {t.relais_oral.medicine} · {t.relais_oral.dosage}</div>}
                </div>
                <div className="whitespace-nowrap text-xs text-muted-foreground">{done}/{execs.length} administré(s)</div>
              </button>

              {expanded && (
                <div className="overflow-x-auto border-t">
                  <table className="w-full min-w-[520px] text-xs">
                    <thead className="bg-secondary/60 text-left uppercase text-muted-foreground">
                      <tr><th className="px-3 py-2">Prévue le</th><th className="px-3 py-2">Faite le</th><th className="px-3 py-2">État</th><th className="px-3 py-2">Exécutant</th><th className="px-3 py-2">Observation</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {execs.map((e) => (
                        <tr key={e.id} className={e.done_at ? "" : "bg-amber-500/5"}>
                          <td className="whitespace-nowrap px-3 py-2">{fmtDateTime(e.scheduled_at)}</td>
                          <td className="whitespace-nowrap px-3 py-2">{e.done_at ? fmtDateTime(e.done_at) : "—"}</td>
                          <td className="px-3 py-2">{e.statut === "rattrapee" ? "Rattrapée" : e.statut === "faite_en_retard" ? "Faite en retard" : e.statut === "non_administree" ? "Non administrée" : e.done_at ? "Faite" : "Planifiée"}{e.motif_retard ? ` — ${e.motif_retard}` : ""}</td>
                          <td className="px-3 py-2">{e.executant_nom || "—"}</td>
                          <td className="px-3 py-2">{e.observation || "—"}</td>
                        </tr>
                      ))}

                      {!execs.length && <tr><td colSpan={5} className="px-3 py-3 text-muted-foreground">Aucune administration planifiée.</td></tr>}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
