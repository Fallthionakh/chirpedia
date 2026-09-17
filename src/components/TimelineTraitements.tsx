import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CalendarClock, CheckCircle2, CirclePause, Clock3 } from "lucide-react";
import {
  EXECUTION_SELECT,
  fmtDateTime,
  formatDelta,
  statusOf,
  treatmentDosageLabel,
  treatmentLabel,
  treatmentRhythmLabel,
  type Exec,
  type Status,
} from "@/lib/treatment-status";

export function StatusBadge({ status }: { status: Status }) {
  const content = status === "fait" ? { icon: <CheckCircle2 />, label: "Fait", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" }
    : status === "en_retard" ? { icon: <AlertTriangle />, label: "En retard", cls: "bg-destructive/15 text-destructive" }
    : status === "non_administree" ? { icon: <AlertTriangle />, label: "Non administrée", cls: "bg-destructive/15 text-destructive" }
    : status === "suspendu" ? { icon: <CirclePause />, label: "Suspendu", cls: "bg-muted text-muted-foreground" }
    : { icon: <Clock3 />, label: "À faire", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium [&_svg]:h-3 [&_svg]:w-3 ${content.cls}`}>{content.icon}{content.label}</span>;
}

type StaffMap = Record<string, string>;

export async function fetchStaffNames(ids: (string | null | undefined)[]): Promise<StaffMap> {
  const unique = Array.from(new Set(ids.filter((value): value is string => Boolean(value))));
  if (!unique.length) return {};
  const { data, error } = await (supabase.rpc as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: { id: string; prenom: string | null; nom: string | null }[] | null; error: { message: string } | null }>)("staff_names", { _ids: unique });
  if (error || !data) return {};
  const map: StaffMap = {};
  for (const row of data) map[row.id] = [row.prenom, row.nom].filter(Boolean).join(" ") || "—";
  return map;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2 py-1 text-sm"><span className="w-44 shrink-0 text-muted-foreground">{label}</span><span className="font-medium">{value || "—"}</span></div>;
}

export function ExecutionDetailDialog({ item, staff, onClose, onEdit }: { item: Exec; staff: StaffMap; onClose: () => void; onEdit?: () => void }) {
  const info = statusOf(item, Date.now());
  const treatment = item.traitement;
  const scheduled = item.rattrapage_de ?? item.scheduled_at;
  const gap = item.done_at ? new Date(item.done_at).getTime() - new Date(scheduled).getTime() : null;
  const gapLabel = gap === null ? "—" : Math.abs(gap) < 60_000 ? "À l’heure" : gap > 0 ? `Retard de ${formatDelta(gap)}` : `Avance de ${formatDelta(gap)}`;

  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
    <DialogHeader><DialogTitle className="pr-6">{treatmentLabel(treatment)}</DialogTitle></DialogHeader>
    <div className="flex items-center gap-2"><StatusBadge status={info.status} /><span className="text-sm text-muted-foreground">{info.detail}</span></div>

    <section className="rounded-md border p-3">
      <h3 className="mb-1 text-sm font-semibold text-primary">Traitement</h3>
      <Row label="Dosage" value={treatmentDosageLabel(treatment)} />
      <Row label="Forme / voie" value={[treatment?.forme?.libelle, treatment?.voie?.libelle].filter(Boolean).join(" · ")} />
      <Row label="Rythme et durée" value={treatmentRhythmLabel(treatment)} />
      <Row label="Début du traitement" value={fmtDateTime(treatment?.debut_at)} />
      {treatment?.instructions && <Row label="Instructions" value={treatment.instructions} />}
      {treatment?.perfusion_ajouts?.length ? <Row label="Ajouts" value={treatment.perfusion_ajouts.map((a) => `${a.product} ${a.amount} ${a.unit}`).join(", ")} /> : null}
      {treatment?.suspended_at && <Row label="Suspendu" value={`${fmtDateTime(treatment.suspended_at)} — ${treatment.suspension_reason ?? ""}`} />}
    </section>

    <section className="rounded-md border p-3">
      <h3 className="mb-1 text-sm font-semibold text-primary">Prescription</h3>
      <Row label="Prescripteur" value={treatment?.cree_par ? staff[treatment.cree_par] ?? "—" : "—"} />
      <Row label="Prescrit le" value={fmtDateTime(treatment?.created_at)} />
    </section>

    <section className="rounded-md border p-3">
      <h3 className="mb-1 text-sm font-semibold text-primary">Administration</h3>
      <Row label="Heure prévue" value={fmtDateTime(item.scheduled_at)} />
      {item.rattrapage_de && <Row label="Heure initialement prévue" value={fmtDateTime(item.rattrapage_de)} />}
      <Row label="Heure réelle" value={fmtDateTime(item.done_at)} />
      <Row label="Écart" value={gapLabel} />
      <Row label="Administré par" value={item.done_by ? staff[item.done_by] ?? "—" : "—"} />
      {item.motif_retard && <Row label="Motif" value={item.motif_retard} />}
      {item.regularise_par && <Row label="Régularisé par" value={`${staff[item.regularise_par] ?? "—"} le ${fmtDateTime(item.regularise_le)}`} />}
      <Row label="Observation" value={item.observation || "Aucune observation"} />
    </section>

    <DialogFooter>
      <Button variant="outline" onClick={onClose}>Fermer</Button>
      {onEdit && <Button onClick={onEdit}>Modifier</Button>}
    </DialogFooter>
  </DialogContent></Dialog>;
}

function dayKey(value: string) {
  return new Date(value).toLocaleDateString("fr-FR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
}

export function TimelineTraitements({ patientId, hospitalisationId }: { patientId: string; hospitalisationId?: string | null }) {
  const [items, setItems] = useState<Exec[]>([]);
  const [staff, setStaff] = useState<StaffMap>({});
  const [selected, setSelected] = useState<Exec | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase.from("traitements").select("id").eq("patient_id", patientId).is("deleted_at", null);
      query = hospitalisationId ? query.or(`hospitalisation_id.eq.${hospitalisationId},hospitalisation_id.is.null`) : query.is("hospitalisation_id", null);
      const { data: treatments, error: treatmentsError } = await query;
      if (treatmentsError) throw treatmentsError;
      const ids = (treatments ?? []).map((row) => row.id);
      if (!ids.length) { setItems([]); setStaff({}); return; }
      const { data, error } = await supabase.from("traitement_executions").select(EXECUTION_SELECT).in("traitement_id", ids).order("scheduled_at");
      if (error) throw error;
      const rows = (data ?? []) as unknown as Exec[];
      setItems(rows);
      setStaff(await fetchStaffNames(rows.flatMap((row) => [row.done_by, row.regularise_par, row.traitement?.cree_par])));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erreur de chargement");
    } finally {
      setLoading(false);
    }
  }, [patientId, hospitalisationId]);

  useEffect(() => { void load(); }, [load]);

  const now = Date.now();
  const groups = useMemo(() => {
    const map = new Map<string, Exec[]>();
    for (const item of items) {
      const key = dayKey(item.scheduled_at);
      const list = map.get(key);
      if (list) list.push(item); else map.set(key, [item]);
    }
    return Array.from(map.entries());
  }, [items]);
  const nextIndex = items.findIndex((item) => !item.done_at && item.statut !== "non_administree" && new Date(item.scheduled_at).getTime() >= now);
  const nextId = nextIndex >= 0 ? items[nextIndex].id : null;

  if (loading) return <p className="p-4 text-sm text-muted-foreground">Chargement…</p>;
  if (!items.length) return <div className="rounded-md border border-dashed bg-secondary/30 p-5 text-center text-sm text-muted-foreground">Aucune administration planifiée pour ce patient.</div>;

  return <div className="space-y-4">
    <div className="flex items-center gap-2 text-sm font-semibold text-primary"><CalendarClock className="h-4 w-4" />Chronologie des administrations ({items.length})</div>
    {groups.map(([day, rows]) => (
      <div key={day} className="space-y-2">
        <div className="sticky top-0 z-10 bg-background/90 py-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">{day}</div>
        <ol className="relative space-y-2 border-l pl-4">
          {rows.map((item) => {
            const info = statusOf(item, now);
            const isNext = item.id === nextId;
            return <li key={item.id} className="relative">
              <span className={`absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full ring-2 ring-background ${info.status === "fait" ? "bg-emerald-500" : info.status === "en_retard" || info.status === "non_administree" ? "bg-destructive" : info.status === "suspendu" ? "bg-muted-foreground" : "bg-amber-500"}`} />
              <button type="button" onClick={() => setSelected(item)} className={`w-full rounded-md border p-3 text-left transition hover:bg-accent/50 ${isNext ? "border-primary bg-primary/5" : ""}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">{new Date(item.scheduled_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>
                  <StatusBadge status={info.status} />
                  {isNext && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">Prochaine prise</span>}
                </div>
                <div className="mt-1 text-sm font-medium">{treatmentLabel(item.traitement)}</div>
                <div className="text-xs text-muted-foreground">{info.detail}</div>
                {item.observation && <div className="mt-1 line-clamp-2 text-xs italic text-muted-foreground">{item.observation}</div>}
              </button>
            </li>;
          })}
        </ol>
      </div>
    ))}
    {selected && <ExecutionDetailDialog item={selected} staff={staff} onClose={() => setSelected(null)} />}
  </div>;
}
