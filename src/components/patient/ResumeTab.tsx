import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Activity, BedDouble, Download, FileText, Pill, Scissors, Stethoscope } from "lucide-react";
import { downloadDossierCompletPdf } from "@/lib/dossier-complet-pdf";
import { treatmentDosage, treatmentName, treatmentRhythm, treatmentRoute, type TreatmentRow } from "@/lib/ordonnance-sortie-pdf";

type Event = {
  id: string;
  date: string;
  kind: "consultation" | "hospitalisation" | "intervention" | "examen" | "traitement";
  title: string;
  detail: string | null;
};

const KIND_LABEL: Record<Event["kind"], string> = {
  consultation: "Consultation",
  hospitalisation: "Hospitalisation",
  intervention: "Intervention",
  examen: "Examen",
  traitement: "Traitement",
};

const KIND_PLURAL: Record<Event["kind"], string> = {
  consultation: "Consultations",
  hospitalisation: "Hospitalisations",
  intervention: "Interventions",
  examen: "Examens",
  traitement: "Traitements",
};

function icon(kind: Event["kind"]) {
  if (kind === "consultation") return <Stethoscope className="h-4 w-4" />;
  if (kind === "hospitalisation") return <BedDouble className="h-4 w-4" />;
  if (kind === "intervention") return <Scissors className="h-4 w-4" />;
  if (kind === "traitement") return <Pill className="h-4 w-4" />;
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
    const [c, h, i, e, t] = await Promise.all([
      supabase.from("consultations").select("id,date_consultation,motif,diagnostic_principal").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("hospitalisations").select("id,date_entree,date_sortie,service,diagnostic_entree").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("interventions").select("id,date_operatoire,type_intervention,diagnostic_postop").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("examens").select("id,date_examen,type,titre").eq("patient_id", patientId).is("deleted_at", null),
      supabase.from("traitements").select("id,type,medicament,posologie,instructions,debut_at,duree_jours,nombre_prises,frequence_valeur,frequence_unite,dosage_valeur,dosage_unite,poids_prescription,dose_par_kg,perfusion_volume_ml,perfusion_duree_minutes,perfusion_debit_gouttes_min,perfusion_ajouts,relais_oral,relais_statut,suspended_at,suspension_reason,created_at,prescripteur_nom,forme:formes_pharmaceutiques(libelle),voie:voies_administration(libelle),acte:actes_infirmiers(libelle)").eq("patient_id", patientId).is("deleted_at", null),
    ]);
    const treatments = (t.data ?? []) as unknown as TreatmentRow[];
    const list: Event[] = [
      ...(c.data ?? []).map((row) => ({ id: `c-${row.id}`, date: row.date_consultation, kind: "consultation" as const, title: row.diagnostic_principal || row.motif || "Consultation", detail: row.motif })),
      ...(h.data ?? []).map((row) => ({ id: `h-${row.id}`, date: row.date_entree, kind: "hospitalisation" as const, title: row.diagnostic_entree || "Hospitalisation", detail: [row.service, row.date_sortie ? `Sortie le ${fmt(row.date_sortie)}` : "En cours"].filter(Boolean).join(" · ") })),
      ...(i.data ?? []).map((row) => ({ id: `i-${row.id}`, date: row.date_operatoire, kind: "intervention" as const, title: row.type_intervention || "Intervention", detail: row.diagnostic_postop })),
      ...(e.data ?? []).map((row) => ({ id: `e-${row.id}`, date: row.date_examen, kind: "examen" as const, title: row.titre || "Examen", detail: row.type })),
      ...treatments.map((row) => ({
        id: `t-${row.id}`,
        date: row.debut_at || row.created_at,
        kind: "traitement" as const,
        title: treatmentName(row),
        detail: [treatmentDosage(row), treatmentRoute(row), treatmentRhythm(row), row.prescripteur_nom ? `Prescripteur : ${row.prescripteur_nom}` : null, row.suspended_at ? "Suspendu" : null].filter((value) => value && value !== "—").join(" · "),
      })),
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
    traitement: events.filter((item) => item.kind === "traitement").length,
  }), [events]);

  const populatedKinds = (["consultation", "hospitalisation", "intervention", "examen", "traitement"] as const).filter((kind) => counts[kind] > 0);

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

      {populatedKinds.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {populatedKinds.map((kind) => (
          <Button key={kind} type="button" variant="outline" onClick={() => setFilter(filter === kind ? "tous" : kind)} className={`h-auto justify-start rounded-lg p-4 text-left ${filter === kind ? "border-primary bg-primary/5" : "bg-card"}`}>
            <span>
            <span className="flex items-center gap-2 text-xs uppercase text-muted-foreground">{icon(kind)}{KIND_PLURAL[kind]}</span>
            <div className="mt-1 text-2xl font-semibold">{counts[kind]}</div>
            </span>
          </Button>
        ))}
      </div>}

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
