import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Activity, AlertTriangle, CheckCircle2, CirclePause, Clock3, Play, RotateCcw } from "lucide-react";
import { buildTreatmentSchedule, formatTreatmentDate, shiftPendingSchedule, type FrequencyUnit } from "@/lib/treatment-schedule";
import { EXECUTION_SELECT, performerName, prescriberName, statusOf, treatmentLabel, type Exec, type Status, type Treatment } from "@/lib/treatment-status";
import { ExecutionDetailDialog, fetchStaffNames } from "@/components/TimelineTraitements";
import { getCurrentUserName } from "@/lib/current-user";

export function SurveillanceTraitements({ patientId, hospitalisationId }: { patientId: string; hospitalisationId?: string | null }) {
  const [items, setItems] = useState<Exec[]>([]);
  const [editing, setEditing] = useState<Exec | null>(null);
  const [viewing, setViewing] = useState<Exec | null>(null);
  const [staff, setStaff] = useState<Record<string, string>>({});
  const [suspending, setSuspending] = useState<Treatment | null>(null);
  const [relayTreatment, setRelayTreatment] = useState<Treatment | null>(null);
  const [filter, setFilter] = useState<"tous" | Status>("tous");
  const [, setTick] = useState(0);
  const load = useCallback(async () => {
    let query = supabase.from("traitements").select("id").eq("patient_id", patientId).is("deleted_at", null);
    query = hospitalisationId ? query.or(`hospitalisation_id.eq.${hospitalisationId},hospitalisation_id.is.null`) : query.is("hospitalisation_id", null);
    const { data: treatments } = await query;
    const ids = (treatments ?? []).map((item) => item.id);
    if (!ids.length) return setItems([]);
    const { data, error } = await supabase.from("traitement_executions").select(EXECUTION_SELECT).in("traitement_id", ids).order("scheduled_at");
    if (error) return toast.error(error.message);
    const rows = (data ?? []) as unknown as Exec[];
    setItems(rows);
    setStaff(await fetchStaffNames(rows.flatMap((row) => [row.done_by, row.regularise_par, row.traitement?.cree_par])));
  }, [patientId, hospitalisationId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const timer = window.setInterval(() => setTick((value) => value + 1), 60_000); return () => window.clearInterval(timer); }, []);

  const now = Date.now();
  const counts = useMemo(() => items.reduce((result, item) => { result[statusOf(item, now).status] += 1; return result; }, { fait: 0, a_faire: 0, en_retard: 0, suspendu: 0, non_administree: 0 } as Record<Status, number>), [items, now]);
  const visible = filter === "tous" ? items : items.filter((item) => statusOf(item, now).status === filter);
  // Une prise en retard non régularisée bloque les prises suivantes du même traitement.
  const blockedBy = useMemo(() => {
    const earliestLate = new Map<string, Exec>();
    for (const item of items) {
      const treatmentId = item.traitement?.id;
      if (!treatmentId) continue;
      if (statusOf(item, now).status !== "en_retard") continue;
      const current = earliestLate.get(treatmentId);
      if (!current || new Date(item.scheduled_at) < new Date(current.scheduled_at)) earliestLate.set(treatmentId, item);
    }
    const map = new Map<string, Exec>();
    for (const item of items) {
      const treatmentId = item.traitement?.id;
      if (!treatmentId || item.done_at) continue;
      const late = earliestLate.get(treatmentId);
      if (late && late.id !== item.id && new Date(item.scheduled_at) > new Date(late.scheduled_at)) map.set(item.id, late);
    }
    return map;
  }, [items, now]);


  const toggleSuspension = async (treatment: Treatment) => {
    if (treatment.suspended_at) {
      const { error } = await supabase.from("traitements").update({ suspended_at: null, suspended_by: null, suspension_reason: null }).eq("id", treatment.id);
      if (error) return toast.error(error.message);
      toast.success("Traitement repris"); void load(); return;
    }
    setSuspending(treatment);
  };
  const maybeOfferRelay = (item: Exec) => {
    const treatment = item.traitement;
    if (!treatment?.relais_oral || treatment.relais_statut !== "planifie") return;
    const pendingForTreatment = items.filter((other) => other.traitement?.id === treatment.id && !other.done_at && other.id !== item.id);
    if (pendingForTreatment.length === 0) setRelayTreatment(treatment);
  };

  if (!items.length) return <div className="rounded-md border border-dashed bg-secondary/30 p-5 text-center text-sm text-muted-foreground">Aucun traitement prescrit pour ce patient.</div>;
  return <div className="space-y-4">
    <div className="flex items-center gap-2 text-sm font-semibold text-primary"><Activity className="h-4 w-4" />Tableau de contrôle des traitements</div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      <FilterButton active={filter === "tous"} onClick={() => setFilter("tous")} label="Tous" count={items.length} />
      <FilterButton active={filter === "a_faire"} onClick={() => setFilter("a_faire")} label="À faire" count={counts.a_faire} tone="warning" />
      <FilterButton active={filter === "en_retard"} onClick={() => setFilter("en_retard")} label="En retard" count={counts.en_retard} tone="danger" />
      <FilterButton active={filter === "fait"} onClick={() => setFilter("fait")} label="Fait" count={counts.fait} tone="success" />
      <FilterButton active={filter === "non_administree"} onClick={() => setFilter("non_administree")} label="Non fait" count={counts.non_administree} tone="danger" />
      <FilterButton active={filter === "suspendu"} onClick={() => setFilter("suspendu")} label="Suspendu" count={counts.suspendu} />
    </div>
    {counts.en_retard > 0 && <div role="alert" className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"><AlertTriangle className="h-5 w-5" /><b>{counts.en_retard} administration{counts.en_retard > 1 ? "s" : ""} en retard</b> — régularisez-la avant la prise suivante.</div>}
    {/* Téléphone : une carte par prise */}
    <ul className="space-y-2 md:hidden">{visible.map((item) => { const info = statusOf(item, now); const treatment = item.traitement; const blocker = blockedBy.get(item.id); const fini = Boolean(item.done_at || item.statut === "non_administree"); return <li key={item.id} className={`rounded-lg border p-3 ${info.status === "en_retard" ? "border-destructive/40 bg-destructive/5" : info.status === "suspendu" ? "bg-muted/50" : "bg-card"}`}>
      <div className="flex items-start justify-between gap-2"><div className="text-sm font-semibold">{new Date(item.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div><StatusBadge status={info.status} /></div>
      <div className="mt-1 break-words text-sm font-medium">{treatmentLabel(treatment)}</div>
      {treatment?.instructions && <div className="mt-0.5 break-words text-xs text-muted-foreground">{treatment.instructions}</div>}
      <div className="mt-1 text-xs text-muted-foreground">{info.detail}</div>
      {blocker && <div className="mt-1 text-xs text-destructive">Régularisez d’abord la prise du {new Date(blocker.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>}
      <div className="mt-1 text-xs text-muted-foreground">Presc. : {prescriberName(treatment, staff)} · Exéc. : {performerName(item, staff)}</div>
      <div className="mt-2 flex gap-2"><Button size="sm" className="h-10 flex-1" variant={fini ? "outline" : "default"} disabled={Boolean(blocker)} onClick={() => (fini ? setViewing(item) : setEditing(item))}>{fini ? "Voir" : info.status === "en_retard" ? "Régulariser" : "Marquer"}</Button>{treatment && <Button size="icon" variant="outline" className="h-10 w-10" onClick={() => void toggleSuspension(treatment)} title={treatment.suspended_at ? "Reprendre" : "Suspendre"} aria-label={treatment.suspended_at ? "Reprendre" : "Suspendre"}>{treatment.suspended_at ? <Play /> : <CirclePause />}</Button>}</div>
    </li>; })}</ul>
    <div className="hidden overflow-x-auto rounded-md border md:block"><table className="w-full min-w-[760px] text-sm"><thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-3 py-2">Heure prévue</th><th className="px-3 py-2">Traitement</th><th className="px-3 py-2">État</th><th className="px-3 py-2">Auteurs</th><th className="px-3 py-2 text-right">Actions</th></tr></thead>
      <tbody className="divide-y">{visible.map((item) => { const info = statusOf(item, now); const treatment = item.traitement; const blocker = blockedBy.get(item.id); return <tr key={item.id} className={info.status === "en_retard" ? "bg-destructive/5" : info.status === "suspendu" ? "bg-muted/50" : ""}><td className="whitespace-nowrap px-3 py-3">{new Date(item.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td className="max-w-md px-3 py-3"><div className="font-medium">{treatmentLabel(treatment)}</div>{treatment?.instructions && <div className="mt-1 text-xs text-muted-foreground">{treatment.instructions}</div>}</td><td className="px-3 py-3"><StatusBadge status={info.status} /><div className="mt-1 text-xs text-muted-foreground">{info.detail}</div>{blocker && <div className="mt-1 text-xs text-destructive">Régularisez d’abord l’administration du {new Date(blocker.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</div>}</td><td className="px-3 py-3 text-xs text-muted-foreground"><div>Presc. : {prescriberName(treatment, staff)}</div><div>Exéc. : {performerName(item, staff)}</div></td><td className="px-3 py-3"><div className="flex justify-end gap-1"><Button size="sm" variant="outline" disabled={Boolean(blocker)} title={blocker ? `Régularisez d’abord l’administration du ${new Date(blocker.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : undefined} onClick={() => (item.done_at || item.statut === "non_administree" ? setViewing(item) : setEditing(item))}>{item.done_at || item.statut === "non_administree" ? "Voir" : info.status === "en_retard" ? "Régulariser" : "Marquer"}</Button>{treatment && <Button size="icon" variant="ghost" onClick={() => void toggleSuspension(treatment)} title={treatment.suspended_at ? "Reprendre" : "Suspendre"}>{treatment.suspended_at ? <Play /> : <CirclePause />}</Button>}</div></td></tr>; })}</tbody>

    </table></div>
    {editing && (statusOf(editing, now).status === "en_retard"
      ? <LateExecutionDialog item={editing} pending={items.filter((other) => other.traitement?.id === editing.traitement?.id && !other.done_at && other.statut !== "non_administree")} onClose={() => setEditing(null)} onSaved={() => { maybeOfferRelay(editing); setEditing(null); void load(); }} />
      : <ExecutionDialog item={editing} onClose={() => setEditing(null)} onSaved={() => { maybeOfferRelay(editing); setEditing(null); void load(); }} />)}

    {viewing && <ExecutionDetailDialog item={viewing} staff={staff} onClose={() => setViewing(null)} onEdit={() => { setEditing(viewing); setViewing(null); }} />}
    {suspending && <SuspensionDialog treatment={suspending} onClose={() => setSuspending(null)} onSaved={() => { setSuspending(null); void load(); }} />}
    {relayTreatment && <RelayDialog treatment={relayTreatment} onClose={() => setRelayTreatment(null)} onSaved={() => { setRelayTreatment(null); void load(); }} />}
  </div>;
}

function StatusBadge({ status }: { status: Status }) {
  const content = status === "fait" ? { icon: <CheckCircle2 />, label: "Fait", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" } : status === "en_retard" ? { icon: <AlertTriangle />, label: "En retard", cls: "bg-destructive/15 text-destructive" } : status === "non_administree" ? { icon: <AlertTriangle />, label: "Non fait", cls: "bg-destructive/15 text-destructive" } : status === "suspendu" ? { icon: <CirclePause />, label: "Suspendu", cls: "bg-muted text-muted-foreground" } : { icon: <Clock3 />, label: "À faire", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium [&_svg]:h-3 [&_svg]:w-3 ${content.cls}`}>{content.icon}{content.label}</span>;
}

// Régularisation d'une administration dépassée : confirmation, rattrapage ou non-administration.
function LateExecutionDialog({ item, pending, onClose, onSaved }: { item: Exec; pending: Exec[]; onClose: () => void; onSaved: () => void }) {
  const local = (value: Date) => { const copy = new Date(value); copy.setMinutes(copy.getMinutes() - copy.getTimezoneOffset()); return copy.toISOString().slice(0, 16); };
  const [choice, setChoice] = useState<"faite_en_retard" | "rattrapee" | "non_administree">("faite_en_retard");
  const [date, setDate] = useState(local(new Date()));
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [performer, setPerformer] = useState(item.executant_nom ?? "");
  useEffect(() => { let cancelled = false; void getCurrentUserName().then((name) => { if (!cancelled && name) setPerformer((current) => current || name); }); return () => { cancelled = true; }; }, []);
  const original = item.rattrapage_de ?? item.scheduled_at;
  const shifts = choice === "non_administree" ? [] : shiftPendingSchedule(pending.map((other) => ({ id: other.id, scheduled_at: other.scheduled_at })), original, new Date(date).toISOString());

  const save = async () => {
    if (!reason.trim()) return toast.error("Le motif est obligatoire");
    if (choice !== "non_administree" && !performer.trim()) return toast.error("Renseignez le nom de l’exécutant");
    setSaving(true);
    try {
      const { data: user } = await supabase.auth.getUser();
      const { error } = await supabase.from("traitement_executions").update({
        statut: choice,
        done_at: choice === "non_administree" ? null : new Date(date).toISOString(),
        done_by: choice === "non_administree" ? null : user.user?.id ?? null,
        executant_nom: choice === "non_administree" ? null : performer.trim(),
        motif_retard: reason.trim(),
        rattrapage_de: original,
        regularise_par: user.user?.id ?? null,
        regularise_le: new Date().toISOString(),
      } as never).eq("id", item.id);
      if (error) throw error;
      for (const shift of shifts) {
        const { error: shiftError } = await supabase.from("traitement_executions").update({ scheduled_at: shift.scheduled_at } as never).eq("id", shift.id);
        if (shiftError) throw shiftError;
      }
      toast.success(shifts.length ? `Administration régularisée · ${shifts.length} prise(s) décalée(s)` : "Administration régularisée");
      onSaved();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erreur"); }
    finally { setSaving(false); }
  };

  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Administration en retard</DialogTitle></DialogHeader>
    <p className="text-sm text-muted-foreground">{treatmentLabel(item.traitement)} · prévue le {formatTreatmentDate(original)}</p>
    <div className="space-y-2">
      <Choice checked={choice === "faite_en_retard"} onSelect={() => setChoice("faite_en_retard")} title="Oui, elle a bien été faite" description="Indiquez l’heure réelle d’administration." />
      <Choice checked={choice === "rattrapee"} onSelect={() => setChoice("rattrapee")} title="Non, je la rattrape maintenant" description="Indiquez la date et l’heure du rattrapage." />
      <Choice checked={choice === "non_administree"} onSelect={() => setChoice("non_administree")} title="Non administrée" description="La prise est manquée et ne sera pas rattrapée." />
    </div>
    {choice !== "non_administree" && <Field label={choice === "rattrapee" ? "Date et heure du rattrapage" : "Date et heure réelles"} type="datetime-local" value={date} onChange={setDate} />}
    {choice !== "non_administree" && <Field label="Exécutant *" type="text" value={performer} onChange={setPerformer} />}
    <label className="block"><span className="mb-1 block text-sm font-medium">Motif *</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
    {shifts.length > 0 && <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">Les {shifts.length} prochaine(s) administration(s) seront décalées, la suivante le {formatTreatmentDate(shifts[0].scheduled_at)}.</div>}
    <DialogFooter><Button variant="outline" onClick={onClose}>Annuler</Button><Button onClick={() => void save()} disabled={saving}>{saving ? "Enregistrement…" : "Valider la régularisation"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}

function Choice({ checked, onSelect, title, description }: { checked: boolean; onSelect: () => void; title: string; description: string }) {
  return <button type="button" onClick={onSelect} className={`w-full rounded-md border p-3 text-left text-sm transition ${checked ? "border-primary bg-primary/5" : "hover:bg-secondary/50"}`}><div className="font-medium">{title}</div><div className="text-xs text-muted-foreground">{description}</div></button>;
}

function FilterButton({ active, onClick, label, count, tone }: { active: boolean; onClick: () => void; label: string; count: number; tone?: "warning" | "danger" | "success" }) { const color = tone === "danger" ? "text-destructive" : tone === "success" ? "text-emerald-700 dark:text-emerald-400" : tone === "warning" ? "text-amber-700 dark:text-amber-400" : "text-foreground"; return <Button variant={active ? "secondary" : "outline"} onClick={onClick} className="h-auto justify-between px-3 py-2"><span>{label}</span><b className={color}>{count}</b></Button>; }

function ExecutionDialog({ item, onClose, onSaved }: { item: Exec; onClose: () => void; onSaved: () => void }) {
  const initial = item.done_at ? new Date(item.done_at) : new Date(); initial.setMinutes(initial.getMinutes() - initial.getTimezoneOffset());
  // Fait (heure réelle → à l'heure / en avance / en retard) ou Non fait (motif obligatoire)
  const [choix, setChoix] = useState<"fait" | "non_fait" | "a_faire">(item.done_at ? "fait" : "fait");
  const [date, setDate] = useState(initial.toISOString().slice(0, 16)); const [observation, setObservation] = useState(item.observation ?? ""); const [saving, setSaving] = useState(false);
  const [motif, setMotif] = useState(item.motif_retard ?? "");
  const [performer, setPerformer] = useState(item.executant_nom ?? "");
  useEffect(() => { let cancelled = false; void getCurrentUserName().then((name) => { if (!cancelled && name) setPerformer((current) => current || name); }); return () => { cancelled = true; }; }, []);
  const prevue = new Date(item.rattrapage_de ?? item.scheduled_at).getTime();
  const ecart = Number.isFinite(new Date(date).getTime()) ? new Date(date).getTime() - prevue : 0;
  const ecartTexte = Math.abs(ecart) < 60_000 ? "À l’heure" : ecart > 0 ? `En retard de ${formatDeltaCourt(ecart)}` : `En avance de ${formatDeltaCourt(-ecart)}`;
  const save = async () => {
    if (choix === "fait" && !performer.trim()) return toast.error("Renseignez le nom de l’exécutant");
    if (choix === "non_fait" && !motif.trim()) return toast.error("Le motif est obligatoire quand l’acte n’est pas fait");
    setSaving(true);
    const { data } = await supabase.auth.getUser();
    const maj = choix === "fait"
      ? { statut: "faite", done_at: new Date(date).toISOString(), done_by: data.user?.id ?? null, executant_nom: performer.trim(), observation: observation.trim() || null, motif_retard: motif.trim() || null }
      : choix === "non_fait"
        ? { statut: "non_administree", done_at: null, done_by: null, executant_nom: null, observation: observation.trim() || null, motif_retard: motif.trim(), regularise_par: data.user?.id ?? null, regularise_le: new Date().toISOString() }
        : { statut: "planifiee", done_at: null, done_by: null, executant_nom: null, observation: observation.trim() || null, motif_retard: null };
    const { error } = await supabase.from("traitement_executions").update(maj as never).eq("id", item.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(choix === "fait" ? `Fait — ${ecartTexte.toLowerCase()}` : choix === "non_fait" ? "Noté : non fait" : "Remis à faire");
    onSaved();
  };
  return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{treatmentLabel(item.traitement)}</DialogTitle></DialogHeader>
    <p className="text-sm text-muted-foreground">Prévu le {formatTreatmentDate(item.rattrapage_de ?? item.scheduled_at)}</p>
    <div className="space-y-2">
      <Choice checked={choix === "fait"} onSelect={() => setChoix("fait")} title="Fait" description="Indiquez l’heure réelle : CHIRPED calcule s’il est à l’heure, en avance ou en retard." />
      <Choice checked={choix === "non_fait"} onSelect={() => setChoix("non_fait")} title="Non fait" description="L’administration ou l’acte n’a pas été réalisé : le motif est obligatoire." />
      {item.done_at && <Choice checked={choix === "a_faire"} onSelect={() => setChoix("a_faire")} title="Remettre à faire" description="Annule l’enregistrement « fait » (erreur de saisie)." />}
    </div>
    <div className="space-y-3">
      {choix === "fait" && <><Field label="Date et heure réelles" type="datetime-local" value={date} onChange={setDate} />
        <div className={`rounded-md px-3 py-2 text-sm font-medium ${Math.abs(ecart) < 60_000 ? "bg-emerald-500/10 text-emerald-700" : ecart > 0 ? "bg-destructive/10 text-destructive" : "bg-sky-500/10 text-sky-700"}`}>{ecartTexte}</div>
        <Field label="Exécutant *" type="text" value={performer} onChange={setPerformer} /></>}
      {(choix === "non_fait" || (choix === "fait" && Math.abs(ecart) >= 60_000)) && <label className="block"><span className="mb-1 block text-sm font-medium">{choix === "non_fait" ? "Motif *" : "Motif de l’écart (facultatif)"}</span><textarea value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={500} rows={2} placeholder={choix === "non_fait" ? "Ex. : patient au bloc, refus, produit indisponible…" : ""} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>}
      <label className="block"><span className="mb-1 block text-sm font-medium">Observation</span><textarea maxLength={1000} value={observation} onChange={(e) => setObservation(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
    </div>
    <DialogFooter><Button variant="outline" onClick={onClose}>Annuler</Button><Button onClick={() => void save()} disabled={saving} variant={choix === "non_fait" ? "destructive" : "default"}>{saving ? "Enregistrement…" : "Enregistrer"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}

function formatDeltaCourt(ms: number) {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  if (h < 24) return `${h} h${m ? ` ${m} min` : ""}`;
  const j = Math.floor(h / 24), hr = h % 24;
  return `${j} j${hr ? ` ${hr} h` : ""}`;
}

function SuspensionDialog({ treatment, onClose, onSaved }: { treatment: Treatment; onClose: () => void; onSaved: () => void }) { const [reason, setReason] = useState(""); const [saving, setSaving] = useState(false); const save = async () => { if (!reason.trim()) return toast.error("Le motif est obligatoire"); setSaving(true); const { data } = await supabase.auth.getUser(); const { error } = await supabase.from("traitements").update({ suspended_at: new Date().toISOString(), suspended_by: data.user?.id ?? null, suspension_reason: reason.trim() }).eq("id", treatment.id); setSaving(false); if (error) return toast.error(error.message); toast.success("Traitement suspendu"); onSaved(); }; return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>Suspendre le traitement</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">{treatmentLabel(treatment)}</p><label className="block"><span className="mb-1 block text-sm font-medium">Motif de suspension *</span><textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label><DialogFooter><Button variant="outline" onClick={onClose}>Annuler</Button><Button variant="destructive" onClick={save} disabled={saving}><CirclePause />Suspendre</Button></DialogFooter></DialogContent></Dialog>; }
function RelayDialog({ treatment, onClose, onSaved }: { treatment: Treatment; onClose: () => void; onSaved: () => void }) { const relay = treatment.relais_oral; const [saving, setSaving] = useState(false); if (!relay) return null; const decide = async (confirm: boolean) => { setSaving(true); try { if (!confirm) { const { error } = await supabase.from("traitements").update({ relais_statut: "refuse" }).eq("id", treatment.id); if (error) throw error; toast.success("Relais oral refusé"); onSaved(); return; } const start = new Date(); const schedule = buildTreatmentSchedule(start.toISOString(), relay.frequencyValue, relay.frequencyUnit as FrequencyUnit, relay.frequencyUnit === "jour" ? relay.frequencyValue : 1, relay.durationDays); const { data: user } = await supabase.auth.getUser(); const { data: created, error } = await supabase.from("traitements").insert({ patient_id: treatment.patient_id, consultation_id: treatment.consultation_id, hospitalisation_id: treatment.hospitalisation_id, traitement_parent_id: treatment.id, type: "medicament", medicament: relay.medicine, posologie: relay.dosage, debut_at: start.toISOString(), frequence_valeur: relay.frequencyValue, frequence_unite: relay.frequencyUnit, frequence_heures: relay.frequencyUnit === "jour" ? 24 / relay.frequencyValue : relay.frequencyUnit === "heure" ? relay.frequencyValue : relay.frequencyValue / 60, nombre_prises: relay.frequencyUnit === "jour" ? relay.frequencyValue : 1, duree_jours: relay.durationDays, retard_valeur: 30, retard_unite: "minute", cree_par: user.user?.id }).select("id").single(); if (error) throw error; const { error: executionError } = await supabase.from("traitement_executions").insert(schedule.map((scheduled_at) => ({ traitement_id: created.id, scheduled_at }))); if (executionError) throw executionError; const { error: statusError } = await supabase.from("traitements").update({ relais_statut: "confirme" }).eq("id", treatment.id); if (statusError) throw statusError; toast.success("Relais oral démarré"); onSaved(); } catch (error) { toast.error(error instanceof Error ? error.message : "Erreur"); } finally { setSaving(false); } }; return <Dialog open onOpenChange={(open) => !open && onClose()}><DialogContent><DialogHeader><DialogTitle>Relais oral proposé</DialogTitle></DialogHeader><div className="rounded-md border bg-primary/5 p-4 text-sm"><b>{relay.medicine}</b><div>{relay.dosage}</div><div className="text-muted-foreground">{relay.frequencyUnit === "jour" ? `${relay.frequencyValue} fois par jour` : `toutes les ${relay.frequencyValue} ${relay.frequencyUnit}(s)`} pendant {relay.durationDays} jour(s)</div></div><DialogFooter><Button variant="outline" onClick={() => void decide(false)} disabled={saving}>Refuser</Button><Button onClick={() => void decide(true)} disabled={saving}><RotateCcw />Confirmer le relais</Button></DialogFooter></DialogContent></Dialog>; }
function Field({ label, type, value, onChange }: { label: string; type: string; value: string; onChange: (value: string) => void }) { return <label className="block"><span className="mb-1 block text-sm font-medium">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>; }