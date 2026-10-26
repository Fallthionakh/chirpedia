import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, Check, Download, Eye, Pencil, Plus, Printer, Save, Trash2 } from "lucide-react";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import type { Json, Tables } from "@/integrations/supabase/types";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { useFormDraft } from "@/hooks/use-form-draft";
import { Button } from "@/components/ui/button";
import { SmartSearch } from "@/components/SmartSearch";
import { CONTEXT_FIELDS, CLOSURE_FIELDS, MONITOR_FIELDS, chartPoints, dateTimeLabel, durationMinutes, emptyMonitoring, monitoringTotals, parseMonitoring, type MonitorPoint, type MonitorEvent, type MonitoringData, type MonitoringSource } from "@/lib/anesthetic-monitoring";
import { generateMonitoringPdf } from "@/lib/anesthetic-monitoring-pdf";
import { ageDisplay, formatDate } from "@/lib/medical";
import { toast } from "sonner";
import { AnestheticMonitoringFiles } from "@/components/AnestheticMonitoringFiles";

type MonitoringRow = Tables<"anesthetic_monitoring">;
const control = "min-w-0 w-full rounded-md border bg-background px-3 py-2 text-sm";
const localNow = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
async function allRows<T>(fetch: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 500) { const { data, error } = await fetch(start, start + 499); if (error) throw new Error(error.message); rows.push(...(data ?? [])); if (!data || data.length < 500) return rows; }
}
export type MonitoringStatus = "a_creer" | "en_cours" | "terminee";
export const STATUS_LABEL: Record<MonitoringStatus, string> = { a_creer: "À créer", en_cours: "En cours", terminee: "Terminée" };
/** Change le statut d'une fiche (la crée si besoin) et, si terminée, propose de marquer la programmation comme réalisée. */
async function applyStatus(source: MonitoringSource, report: MonitoringRow | undefined, status: MonitoringStatus, userId: string): Promise<MonitoringRow | null> {
  let row: MonitoringRow | null = null;
  if (report) {
    const { data, error } = await supabase.from("anesthetic_monitoring").update({ status, updated_by: userId }).eq("id", report.id).select().single();
    if (error) throw error; row = data;
  } else {
    if (status === "a_creer") return null;
    const { data, error } = await supabase.from("anesthetic_monitoring").insert({ patient_id: source.patientId, programmation_id: source.kind === "programme" ? source.id : null, intervention_id: source.kind === "intervention" ? source.id : null, status, data: emptyMonitoring() as unknown as Json, created_by: userId, updated_by: userId }).select().single();
    if (error) throw error; row = data;
  }
  if (status === "terminee" && source.kind === "programme") {
    const { data: prog } = await supabase.from("programmation_interventions").select("statut,note").eq("id", source.id).maybeSingle();
    if (prog && ["programme", "reporte"].includes(prog.statut) && window.confirm("Surveillance terminée : marquer aussi l'intervention comme « Réalisée » dans le programme opératoire ?")) {
      const { error } = await supabase.from("programmation_interventions").update({ statut: "realise", note: `[Effectué] Surveillance anesthésique terminée${prog.note ? `\n${prog.note}` : ""}` }).eq("id", source.id);
      if (error) toast.error("Programme opératoire non mis à jour : " + error.message); else toast.success("Programme opératoire : intervention réalisée");
    }
  }
  return row;
}
function StatusSelect({ value, disabled, onChange }: { value: MonitoringStatus; disabled?: boolean; onChange: (s: MonitoringStatus) => void }) {
  const tone = value === "terminee" ? "bg-success/15 text-success" : value === "en_cours" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground";
  return <select aria-label="Statut de la surveillance" disabled={disabled} value={value} onChange={e => onChange(e.target.value as MonitoringStatus)} className={`rounded border-0 px-2 py-1 text-xs font-medium ${tone} ${disabled ? "" : "cursor-pointer"}`}>{(Object.keys(STATUS_LABEL) as MonitoringStatus[]).map(k => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}</select>;
}
export function AnestheticMonitoringSection() {
  const { user } = useAuth(); const { roles } = useRoles(user?.id);
  const canWrite = roles.some(r => ["administrateur", "chirurgien", "medecin_anesthesiste", "infirmier"].includes(r));
  const [sources, setSources] = useState<MonitoringSource[]>([]);
  const [reports, setReports] = useState<MonitoringRow[]>([]);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [q, setQ] = useState(""); const [filter, setFilter] = useState("tous");
  const [selected, setSelected] = useState<MonitoringSource | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError("");
    (async () => {
      try {
        const [programmes, interventions, fiches] = await Promise.all([
          allRows((start, end) => supabase.from("programmation_interventions").select("id,patient_id,date_prevue,type_intervention,chirurgien,intervention_id,statut,patient:patients!inner(prenom,nom,numero_dossier,date_naissance)").is("deleted_at", null).is("patient.deleted_at", null).order("id").range(start, end)),
          allRows((start, end) => supabase.from("interventions").select("id,patient_id,date_operatoire,type_intervention,chirurgien,anesthesiste,type_anesthesie,patient:patients!inner(prenom,nom,numero_dossier,date_naissance)").is("deleted_at", null).is("patient.deleted_at", null).order("id").range(start, end)),
          allRows((start, end) => supabase.from("anesthetic_monitoring").select("*").order("id").range(start, end)),
        ]);
        const linked = new Set(programmes.map(p => p.intervention_id).filter(Boolean));
        const list: MonitoringSource[] = [
          ...programmes.filter(p => !["annule", "refuse"].includes(p.statut) || fiches.some(f => f.programmation_id === p.id)).map(p => ({ key: `p-${p.id}`, id: p.id, kind: "programme" as const, patientId: p.patient_id, patientName: `${p.patient.prenom} ${p.patient.nom}`, dossier: p.patient.numero_dossier, birthDate: p.patient.date_naissance, date: p.date_prevue, procedure: p.type_intervention || "", surgeon: p.chirurgien || "", anesthetist: "", technique: "" })),
          ...interventions.filter(i => !linked.has(i.id)).map(i => ({ key: `i-${i.id}`, id: i.id, kind: "intervention" as const, patientId: i.patient_id, patientName: `${i.patient.prenom} ${i.patient.nom}`, dossier: i.patient.numero_dossier, birthDate: i.patient.date_naissance, date: i.date_operatoire, procedure: i.type_intervention || "", surgeon: i.chirurgien || "", anesthetist: i.anesthesiste || "", technique: i.type_anesthesie || "" })),
        ].sort((a,b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
        if (active) { setSources(list); setReports(fiches); }
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "Chargement impossible"); }
      finally { if (active) setLoading(false); }
    })(); return () => { active = false; };
  }, [reload]);
  const reportFor = (s: MonitoringSource) => reports.find(r => s.kind === "programme" ? r.programmation_id === s.id : r.intervention_id === s.id);
  const normalized = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const filtered = sources.filter(s => {
    const report = reportFor(s); const status = report?.status ?? "a_creer";
    const text = normalized(`${s.patientName} ${s.dossier} ${s.procedure} ${s.surgeon} ${s.date} ${formatDate(s.date)}`);
    return (filter === "tous" || filter === status) && normalized(q).split(/[\s;]+/).every(term => text.includes(term));
  });
  const changeStatus = async (s: MonitoringSource, r: MonitoringRow | undefined, st: MonitoringStatus) => {
    if (!user) return;
    try { const row = await applyStatus(s, r, st, user.id); if (row) setReports(prev => [...prev.filter(x => x.id !== row.id), row]); toast.success(`Statut : ${STATUS_LABEL[st]}`); }
    catch (e) { toast.error((e as { message?: string }).message || "Changement de statut impossible"); }
  };
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [q, filter]);
  if (selected) return <MonitoringEditor key={selected.key} source={selected} report={reportFor(selected)} userId={user?.id} canWrite={canWrite} onBack={() => setSelected(null)} onSaved={row => setReports(previous => [...previous.filter(r => r.id !== row.id), row])} />;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><Activity className="h-5 w-5 text-primary" />Surveillance anesthésique</h2><label className="flex items-center gap-2 text-sm">Statut<select className={control} value={filter} onChange={e => setFilter(e.target.value)}><option value="tous">Tous</option><option value="a_creer">À créer</option><option value="en_cours">En cours</option><option value="terminee">Terminée</option></select></label></div>
    <SmartSearch value={q} onSubmit={setQ} placeholder="Patient, numéro de dossier, intervention, chirurgien, date…" resultsCount={filtered.length} loading={loading} />
    {error ? <div role="alert" className="space-y-2 text-destructive">{error}<div><Button variant="outline" onClick={() => setReload(r => r + 1)}>Réessayer</Button></div></div> : <>
      <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><thead className="bg-secondary text-left"><tr>{["Date", "Patient", "Intervention", "Statut", "Fiche"].map(h => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody className="divide-y">
        {loading ? <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Chargement…</td></tr> : filtered.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Aucune intervention correspondante.</td></tr> : filtered.slice((page - 1) * 30, page * 30).map(s => {
          const r = reportFor(s); return <tr key={s.key} className="hover:bg-accent/40"><td className="whitespace-nowrap px-4 py-3">{formatDate(s.date)}</td><td className="px-4 py-3"><div className="font-medium">{s.patientName}</div><div className="text-xs text-muted-foreground">{s.dossier}</div></td><td className="px-4 py-3">{s.procedure || "—"}</td><td className="px-4 py-3"><StatusSelect value={(r?.status as MonitoringStatus) ?? "a_creer"} disabled={!canWrite || !user} onChange={st => changeStatus(s, r, st)} /></td><td className="px-4 py-3">{(r || canWrite) && <Button size="sm" variant="outline" onClick={() => setSelected(s)}>{r && r.status !== "a_creer" ? <Eye /> : <Plus />}{r && r.status !== "a_creer" ? "Voir la fiche" : "Créer la fiche"}</Button>}</td></tr>;
        })}</tbody></table></div>
      {!loading && filtered.length > 30 && <div className="flex items-center justify-end gap-3 text-sm"><Button variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Précédent</Button><span>{page} / {Math.ceil(filtered.length / 30)}</span><Button variant="outline" disabled={page * 30 >= filtered.length} onClick={() => setPage(p => p + 1)}>Suivant</Button></div>}
    </>}
  </div>;
}

function Field({ label, value, type = "text", onChange, disabled }: { label: string; value: string; type?: string; onChange: (v: string) => void; disabled: boolean }) {
  return <label className="block min-w-0"><span className="mb-1 block text-xs font-medium">{label}</span>{type === "textarea" ? <textarea className={control} rows={3} value={value} onChange={e => onChange(e.target.value)} disabled={disabled} /> : <input className={control} type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} value={value} onChange={e => onChange(e.target.value)} disabled={disabled} />}</label>;
}
function MonitoringEditor({ source, report, userId, canWrite, onBack, onSaved }: { source: MonitoringSource; report?: MonitoringRow; userId?: string; canWrite: boolean; onBack: () => void; onSaved: (row: MonitoringRow) => void }) {
  const [data, setData] = useState<MonitoringData>(report ? parseMonitoring(report.data) : emptyMonitoring());
  const [editing, setEditing] = useState(!report && canWrite); const [loading, setLoading] = useState(!report);
  const [saving, setSaving] = useState(false); const [savedReport, setSavedReport] = useState(report);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (report) return;
    let active = true;
    (async () => {
      try {
        const { data: vpa, error } = await supabase.from("vpa_requests").select("poids,taille,groupe_sanguin,anesthesiste_nom,plan_types,type_anesthesie,technique_ventilation,service,asa").eq("patient_id", source.patientId).is("deleted_at", null).lte("date_realisation_vpa", source.date).order("date_realisation_vpa", { ascending: false }).order("id").limit(1).maybeSingle();
        if (error) toast.error("Préremplissage VPA indisponible : " + error.message);
        if (active) setData({ ...emptyMonitoring(), context: { date: source.date, procedure: source.procedure, surgeon: source.surgeon, anesthetist: source.anesthetist || vpa?.anesthesiste_nom || "", technique: source.technique || vpa?.plan_types?.join(", ") || vpa?.type_anesthesie?.join(", ") || "", weight: vpa?.poids?.toString() || "", height: vpa?.taille?.toString() || "", bloodGroup: vpa?.groupe_sanguin || "", service: vpa?.service || "", ventilation: vpa?.technique_ventilation || "", asa: vpa?.asa || "" } });
      } catch { toast.error("Préremplissage indisponible"); } finally { if (active) setLoading(false); }
    })(); return () => { active = false; };
  }, []);
  const draft = useFormDraft(`anesthetic:${userId}:${source.key}`, data, d => { setData(parseMonitoring(d)); setDirty(true); }, { enabled: !loading && editing && !!userId, isEmpty: () => !dirty, label: "Fiche de surveillance restaurée" });
  const update = (next: MonitoringData) => { setData(next); setDirty(true); };
  const disabled = !editing || saving;
  const totals = monitoringTotals(data); const curve = useMemo(() => chartPoints(data), [data.points]);
  const [point, setPoint] = useState<MonitorPoint>({ id: "", time: localNow() });
  const [event, setEvent] = useState<MonitorEvent>({ id: "", time: localNow(), kind: "agent", name: "", dose: "", route: "", volume: "", note: "" });
  const pointPending = MONITOR_FIELDS.some(([key]) => !!point[key]);
  const eventPending = !!(event.name || event.dose || event.volume || event.note || event.route);
  const back = () => { if ((dirty || pointPending || eventPending) && !window.confirm("Quitter la fiche sans enregistrer les dernières modifications ?")) return; onBack(); };
  const save = async (status: "en_cours" | "terminee") => {
    if (!userId || !canWrite || saving) return;
    if (pointPending || eventPending) { toast.error("Ajoutez la mesure ou l’événement saisi avant d’enregistrer."); return; }
    for (const [start, end] of [["anesthesiaStart", "anesthesiaEnd"], ["surgeryStart", "surgeryEnd"]]) {
      if (data.closure[start] && data.closure[end] && durationMinutes(data.closure[start], data.closure[end]) === null) { toast.error("La fin doit être postérieure au début."); return; }
    }
    setSaving(true);
    try {
      const payload = { patient_id: source.patientId, programmation_id: source.kind === "programme" ? source.id : null, intervention_id: source.kind === "intervention" ? source.id : null, status, data: data as unknown as Json, updated_by: userId };
      const result = savedReport ? await supabase.from("anesthetic_monitoring").update(payload).eq("id", savedReport.id).eq("updated_at", savedReport.updated_at).select().maybeSingle() : await supabase.from("anesthetic_monitoring").insert({ ...payload, created_by: userId }).select().single();
      if (result.error) throw result.error;
      if (!result.data) throw new Error("Cette fiche a été modifiée ailleurs. Rouvrez-la avant de réessayer.");
      setSavedReport(result.data); onSaved(result.data); setDirty(false); draft.clear(); setEditing(false); toast.success(status === "terminee" ? "Surveillance terminée et enregistrée" : "Fiche de surveillance enregistrée");
    } catch (e) { toast.error(e instanceof Error ? e.message : (e as { message?: string }).message || "Enregistrement impossible"); } finally { setSaving(false); }
  };
  const exportPdf = (print: boolean) => {
    try { const doc = generateMonitoringPdf(data, source, savedReport?.status || "en_cours"); if (print) { doc.autoPrint(); const url = doc.output("bloburl"); const win = window.open(url, "_blank"); if (!win) toast.error("Autorisez l’ouverture de la fenêtre d’impression."); setTimeout(() => URL.revokeObjectURL(String(url)), 60000); } else doc.save(`Surveillance_anesthesique_${source.dossier}_${data.context.date || source.date}.pdf`); } catch { toast.error("Export de la fiche impossible"); }
  };
  const addPoint = () => {
    if (!point.time || !pointPending) { toast.error("Renseignez l’heure et au moins une mesure."); return; }
    if (data.points.some(p => p.time === point.time)) { toast.error("Une mesure existe déjà à cette date et heure : modifiez-la."); return; }
    for (const [key] of MONITOR_FIELDS) { const value = point[key]; if (value && (!Number.isFinite(Number(value)) || Number(value) < 0 || (["fio2", "spo2", "n2o"].includes(key) && Number(value) > 100))) { toast.error("Valeur invalide : " + MONITOR_FIELDS.find(f => f[0] === key)?.[1]); return; } }
    update({ ...data, points: [...data.points, { ...point, id: crypto.randomUUID() }] }); setPoint({ id: "", time: localNow() });
  };
  const addEvent = () => { if (!event.time || !event.name.trim()) { toast.error("Renseignez l’heure et le nom de l’agent ou de l’événement."); return; } if (event.volume && (!Number.isFinite(Number(event.volume)) || Number(event.volume) < 0)) { toast.error("Volume invalide"); return; } update({ ...data, events: [...data.events, { ...event, id: crypto.randomUUID() }] }); setEvent({ id: "", time: localNow(), kind: event.kind, name: "", dose: "", volume: "", route: "", note: "" }); };
  if (loading) return <div className="py-10 text-center text-muted-foreground">Préparation de la fiche…</div>;
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><Button variant="ghost" onClick={back}><ArrowLeft />Retour à la liste</Button><label className="flex items-center gap-2 text-sm">Statut<StatusSelect value={(savedReport?.status as MonitoringStatus) ?? "a_creer"} disabled={!canWrite || !userId || saving || dirty} onChange={async st => { if (!userId) return; try { const row = await applyStatus(source, savedReport, st, userId); if (row) { setSavedReport(row); onSaved(row); } toast.success(`Statut : ${STATUS_LABEL[st]}`); } catch (e) { toast.error((e as { message?: string }).message || "Changement de statut impossible"); } }} /></label></div>
    <header className="border-b pb-4"><h2 className="text-xl font-semibold">{source.patientName}</h2><p className="text-sm text-muted-foreground">Dossier {source.dossier} · {source.birthDate ? ageDisplay({ date_naissance: source.birthDate }) : "Âge non renseigné"} · {source.procedure}</p>{savedReport && <p className="mt-1 text-xs text-muted-foreground">Dernier enregistrement : {dateTimeLabel(savedReport.updated_at)}</p>}</header>
    <details open className="border-b pb-4"><summary className="cursor-pointer py-2 font-semibold">Patient, équipe et anesthésie</summary><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{CONTEXT_FIELDS.map(([key,label,type]) => <Field key={key} label={label} type={type} value={data.context[key] || ""} disabled={disabled} onChange={v => update({ ...data, context: { ...data.context, [key]: v } })} />)}</div></details>
    <details open className="border-b pb-4"><summary className="cursor-pointer py-2 font-semibold">Constantes et ventilation</summary>
      {curve.length ? <div className="my-4 h-64 w-full" aria-label="Courbe du pouls et des pressions artérielles"><ResponsiveContainer width="100%" height="100%"><LineChart data={curve} margin={{ top: 10, right: 20, bottom: 5, left: 0 }}><CartesianGrid stroke="var(--border)" strokeDasharray="3 3" /><XAxis dataKey="time" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} /><YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} /><Tooltip /><Legend /><Line type="linear" dataKey="pulse" name="Pouls (bpm)" stroke="var(--chart-1)" isAnimationActive={false} /><Line type="linear" dataKey="systolic" name="TA systolique (mmHg)" stroke="var(--chart-5)" isAnimationActive={false} /><Line type="linear" dataKey="diastolic" name="TA diastolique (mmHg)" stroke="var(--chart-2)" isAnimationActive={false} /></LineChart></ResponsiveContainer></div> : <p className="py-5 text-sm text-muted-foreground">Aucune mesure enregistrée.</p>}
      {editing && <div className="space-y-3 py-3"><Field label="Date et heure de la mesure" type="datetime-local" value={point.time} disabled={saving} onChange={v => setPoint({ ...point, time: v })} /><div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">{MONITOR_FIELDS.map(([key,label,unit]) => <Field key={key} label={`${label} (${unit})`} type="number" value={point[key] || ""} disabled={saving} onChange={v => setPoint({ ...point, [key]: v })} />)}</div><p className="text-xs font-medium text-muted-foreground">Pertes sanguines et diurèse : volumes de l’intervalle (ml), non cumulés.</p><Button variant="outline" disabled={saving} onClick={addPoint}><Plus />Ajouter la mesure</Button></div>}
      {data.points.length > 0 && <div className="overflow-x-auto"><table className="w-full text-xs"><thead className="bg-secondary"><tr><th className="p-2 text-left">Date / heure</th>{MONITOR_FIELDS.map(f => <th className="p-2" key={f[0]}>{f[1]} ({f[2]})</th>)}{editing && <th className="p-2">Actions</th>}</tr></thead><tbody className="divide-y">{[...data.points].sort((a,b) => a.time.localeCompare(b.time)).map(p => <tr key={p.id}><td className="whitespace-nowrap p-2">{dateTimeLabel(p.time)}</td>{MONITOR_FIELDS.map(f => <td className="p-2 text-center" key={f[0]}>{p[f[0]] || "—"}</td>)}{editing && <td className="p-2"><div className="flex"><Button title="Modifier la mesure" aria-label="Modifier la mesure" size="icon" variant="ghost" disabled={saving || pointPending} onClick={() => { setPoint(p); update({ ...data, points: data.points.filter(x => x.id !== p.id) }); }}><Pencil /></Button><Button title="Retirer la mesure" aria-label="Retirer la mesure" size="icon" variant="ghost" disabled={saving} onClick={() => { if (window.confirm("Retirer cette mesure ?")) update({ ...data, points: data.points.filter(x => x.id !== p.id) }); }}><Trash2 /></Button></div></td>}</tr>)}</tbody></table></div>}
    </details>
    <details open className="border-b pb-4"><summary className="cursor-pointer py-2 font-semibold">Agents, perfusions et observations horodatées</summary>
      {editing && <div className="space-y-3 py-3"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><Field label="Date et heure" type="datetime-local" value={event.time} disabled={saving} onChange={v => setEvent({ ...event, time: v })} /><label className="block text-xs font-medium">Type<select className={`${control} mt-1`} value={event.kind} disabled={saving} onChange={e => setEvent({ ...event, kind: e.target.value as MonitorEvent["kind"] })}><option value="agent">Agent anesthésique</option><option value="perfusion">Perfusion / produit sanguin</option><option value="observation">Observation / événement</option></select></label><Field label="Agent / soluté / événement" value={event.name} disabled={saving} onChange={v => setEvent({ ...event, name: v })} /><Field label="Dose et unité" value={event.dose} disabled={saving} onChange={v => setEvent({ ...event, dose: v })} /><Field label="Voie d’administration" value={event.route} disabled={saving} onChange={v => setEvent({ ...event, route: v })} />{event.kind === "perfusion" && <Field label="Volume administré (ml)" type="number" value={event.volume} disabled={saving} onChange={v => setEvent({ ...event, volume: v })} />}</div><Field label="Observations" type="textarea" value={event.note} disabled={saving} onChange={v => setEvent({ ...event, note: v })} /><Button variant="outline" disabled={saving} onClick={addEvent}><Plus />Ajouter l’événement</Button></div>}
      <div className="divide-y">{[...data.events].sort((a,b) => a.time.localeCompare(b.time)).map(e => <div key={e.id} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><div className="text-xs text-muted-foreground">{dateTimeLabel(e.time)} · {{ agent: "Agent", perfusion: "Perfusion", observation: "Observation" }[e.kind]}</div><div className="break-words text-sm font-medium">{e.name} {e.dose} {e.route} {e.kind === "perfusion" && e.volume ? `· ${e.volume} ml` : ""}</div>{e.note && <p className="whitespace-pre-wrap break-words text-sm">{e.note}</p>}</div>{editing && <div className="flex shrink-0"><Button size="icon" variant="ghost" title="Modifier l’événement" aria-label="Modifier l’événement" disabled={saving || eventPending} onClick={() => { setEvent(e); update({ ...data, events: data.events.filter(x => x.id !== e.id) }); }}><Pencil /></Button><Button size="icon" variant="ghost" title="Retirer l’événement" aria-label="Retirer l’événement" disabled={saving} onClick={() => { if (window.confirm("Retirer cet événement ?")) update({ ...data, events: data.events.filter(x => x.id !== e.id) }); }}><Trash2 /></Button></div>}</div>)}{!data.events.length && <p className="py-4 text-sm text-muted-foreground">Aucun événement enregistré.</p>}</div>
    </details>
    <details open className="border-b pb-4"><summary className="cursor-pointer py-2 font-semibold">Bilan et clôture</summary><dl className="my-3 grid grid-cols-2 gap-4 sm:grid-cols-4">{[["Apports", totals.intake], ["Pertes sanguines", totals.blood], ["Diurèse", totals.urine], ["Balance", totals.balance]].map(([label,v]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-lg font-semibold">{v} ml</dd></div>)}</dl><div className="grid gap-3 sm:grid-cols-2">{CLOSURE_FIELDS.map(([key,label,type]) => <Field key={key} label={label} type={type} value={data.closure[key] || ""} disabled={disabled} onChange={v => update({ ...data, closure: { ...data.closure, [key]: v } })} />)}</div><div className="mt-3 flex flex-wrap gap-5 text-sm"><span>Durée anesthésie : {durationMinutes(data.closure.anesthesiaStart, data.closure.anesthesiaEnd) ?? "—"} min</span><span>Durée intervention : {durationMinutes(data.closure.surgeryStart, data.closure.surgeryEnd) ?? "—"} min</span></div></details>
    <AnestheticMonitoringFiles patientId={source.patientId} sourceKey={source.key} canWrite={canWrite} userId={userId} />
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t bg-background py-3">
      {!editing && canWrite && <Button variant="outline" onClick={() => setEditing(true)}><Pencil />Modifier</Button>}
      <Button variant="outline" disabled={saving || dirty || pointPending || eventPending} onClick={() => exportPdf(false)}><Download />Télécharger PDF</Button><Button variant="outline" disabled={saving || dirty || pointPending || eventPending} onClick={() => exportPdf(true)}><Printer />Imprimer</Button>
      {editing && <><Button disabled={saving} onClick={() => save(savedReport?.status === "terminee" ? "terminee" : "en_cours")}><Save />{saving ? "Enregistrement…" : "Enregistrer"}</Button>{savedReport?.status !== "terminee" && <Button variant="secondary" disabled={saving} onClick={() => { if (window.confirm("Terminer et enregistrer la surveillance anesthésique ?")) void save("terminee"); }}><Check />Terminer la surveillance</Button>}</>}
    </div>
  </div>;
}