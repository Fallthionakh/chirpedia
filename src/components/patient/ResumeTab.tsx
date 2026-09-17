import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Activity, BedDouble, Download, FileText, Scissors, Stethoscope } from "lucide-react";
import { downloadDossierCompletPdf } from "@/lib/dossier-complet-pdf";

type Event = {
  id: string;
  date: string;
  kind: "consultation" | "hospitalisation" | "intervention" | "examen";
  title: string;
  detail: string | null;
};

const KIND_LABEL: Record<Event["kind"], string> = {
  consultation: "Consultation",
  hospitalisation: "Hospitalisation",
  intervention: "Intervention",
  examen: "Examen",
};

function icon(kind: Event["kind"]) {
  if (kind === "consultation") return <Stethoscope className="h-4 w-4" />;
  if (kind === "hospitalisation") return <BedDouble className="h-4 w-4" />;
  if (kind === "intervention") return <Scissors className="h-4 w-4" />;
  return <Activity className="h-4 w-4" />;
}

const fmt = (value: string) => new Date(value).toLocaleDateString("fr-FR");
const monthLabel = (value: string) => new Date(value).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

export function ResumeTab({ patientId }: { patientId: string }) {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"tous" | Event["kind"]>("tous");
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [c, h, i, e] = await Promise.all([
      supabase.from("consultations").select("id,date_consultation,motif,diagnostic_principal").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("hospitalisations").select("id,date_entree,date_sortie,service,diagnostic_entree").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("interventions").select("id,date_operatoire,type_intervention,diagnostic_postop").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("examens").select("id,date_examen,type,titre").eq("patient_id", patientId).is("deleted_at", null),
    ]);
    const list: Event[] = [
      ...(c.data ?? []).map((row) => ({ id: `c-${row.id}`, date: row.date_consultation, kind: "consultation" as const, title: row.diagnostic_principal || row.motif || "Consultation", detail: row.motif })),
      ...(h.data ?? []).map((row) => ({ id: `h-${row.id}`, date: row.date_entree, kind: "hospitalisation" as const, title: row.diagnostic_entree || "Hospitalisation", detail: `${row.service ?? "—"} · ${row.date_sortie ? `sortie le ${fmt(row.date_sortie)}` : "en cours"}` })),
      ...(i.data ?? []).map((row) => ({ id: `i-${row.id}`, date: row.date_operatoire, kind: "intervention" as const, title: row.type_intervention || "Intervention", detail: row.diagnostic_postop })),
      ...(e.data ?? []).map((row) => ({ id: `e-${row.id}`, date: row.date_examen, kind: "examen" as const, title: row.titre || "Examen", detail: row.type })),
    ].filter((item) => Boolean(item.date));
    list.sort((a, b) => (a.date < b.date ? 1 : -1));
    setEvents(list);
    setLoading(false);
  }, [patientId]);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => ({
    consultation: events.filter((item) => item.kind === "consultation").length,
    hospitalisation: events.filter((item) => item.kind === "hospitalisation").length,
    intervention: events.filter((item) => item.kind === "intervention").length,
    examen: events.filter((item) => item.kind === "examen").length,
  }), [events]);

  const visible = filter === "tous" ? events : events.filter((item) => item.kind === filter);

  const groups = useMemo(() => {
    const map = new Map<string, Event[]>();
    for (const item of visible) {
      const key = monthLabel(item.date);
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    return Array.from(map.entries());
  }, [visible]);

  const exportPdf = async () => {
    setExporting(true);
    try { await downloadDossierCompletPdf(patientId); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Export impossible"); }
    finally { setExporting(false); }
  };

  const first = events[events.length - 1]?.date;
  const last = events[0]?.date;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <div>
          <div className="text-sm font-semibold">Parcours de soins</div>
          <div className="text-xs text-muted-foreground">{first && last ? `${fmt(first)} → ${fmt(last)}` : "Aucun événement enregistré"}</div>
        </div>
        <Button variant="outline" onClick={() => void exportPdf()} disabled={exporting}><Download />{exporting ? "Préparation…" : "Dossier complet (PDF)"}</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["consultation", "hospitalisation", "intervention", "examen"] as const).map((kind) => (
          <button key={kind} type="button" onClick={() => setFilter(filter === kind ? "tous" : kind)} className={`rounded-lg border p-4 text-left transition ${filter === kind ? "border-primary bg-primary/5" : "bg-card hover:bg-secondary/40"}`}>
            <div className="flex items-center gap-2 text-xs uppercase text-muted-foreground">{icon(kind)}{KIND_LABEL[kind]}s</div>
            <div className="mt-1 text-2xl font-semibold">{counts[kind]}</div>
          </button>
        ))}
      </div>

      {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {!loading && groups.length === 0 && (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground"><FileText className="mx-auto mb-2 h-6 w-6" />Aucun événement à afficher.</div>
      )}

      <div className="space-y-6">
        {groups.map(([month, items]) => (
          <section key={month}>
            <h3 className="mb-2 text-sm font-semibold capitalize text-primary">{month}</h3>
            <ol className="space-y-2 border-l pl-4">
              {items.map((item) => (
                <li key={item.id} className="relative rounded-md border bg-card p-3">
                  <span className="absolute -left-[22px] top-4 flex h-4 w-4 items-center justify-center rounded-full border bg-background text-primary">{icon(item.kind)}</span>
                  <div className="flex flex-wrap items-center gap-2 text-sm font-medium">{item.title}<span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-normal text-muted-foreground">{KIND_LABEL[item.kind]}</span></div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{fmt(item.date)}{item.detail ? ` · ${item.detail}` : ""}</div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
