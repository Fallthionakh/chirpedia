import { SearchableSelect } from "@/components/SearchableSelect";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getCurrentUserName } from "@/lib/current-user";
import { Button } from "@/components/ui/button";
import { ConsigneActionList } from "@/components/ConsigneActionList";
import { actionIsDone, consigneIsComplete, readConsigneActions, setConsigneCompletion, splitConsigneActions } from "@/lib/consigne-actions";
import { fetchPatientActivity, ACTIVITY_LABEL, type ActivityEvent, type ActivityKind } from "@/lib/patient-activity";
import {
  AlertTriangle,
  Check,
  ClipboardList,
  Clock,
  Loader2,
  Plus,
  Trash2,
  Undo2,
  X,
} from "lucide-react";

export type Consigne = {
  id: string;
  patient_id: string;
  hospitalisation_id: string | null;
  service: string | null;
  lit: string | null;
  type: string;
  priorite: string;
  contenu: string;
  echeance: string | null;
  statut: string;
  done_at: string | null;
  done_nom: string | null;
  auteur_nom: string | null;
  created_at: string;
  updated_at: string;
  actions: unknown;
};

export const CONSIGNE_TYPES: { value: string; label: string }[] = [
  { value: "soin", label: "Soin infirmier" },
  { value: "surveillance", label: "Surveillance particulière" },
  { value: "bloc", label: "Préparation bloc / À jeun" },
  { value: "bilan", label: "Bilan / Prélèvement" },
  { value: "medicale", label: "Consigne médicale" },
  { value: "autre", label: "Autre" },
];

export const PRIORITES: { value: string; label: string; cls: string }[] = [
  { value: "normale", label: "Normale", cls: "bg-muted text-muted-foreground" },
  { value: "importante", label: "Importante", cls: "bg-warning/15 text-warning" },
  { value: "urgente", label: "Urgente", cls: "bg-destructive/15 text-destructive" },
];

const KIND_CLS: Record<ActivityKind, string> = {
  consultation: "bg-primary/15 text-primary",
  traitement: "bg-info/15 text-info",
  constantes: "bg-warning/15 text-warning",
  examen: "bg-secondary text-secondary-foreground",
  prescription: "bg-accent text-accent-foreground",
  consigne: "bg-success/15 text-success",
};

const typeLabel = (v: string) => CONSIGNE_TYPES.find((t) => t.value === v)?.label ?? v;
const prioriteOf = (v: string) => PRIORITES.find((p) => p.value === v) ?? PRIORITES[0];

const SELECT =
  "id,patient_id,hospitalisation_id,service,lit,type,priorite,contenu,echeance,statut,done_at,done_nom,auteur_nom,created_at,updated_at,actions";

/** Résumé des consignes, par hospitalisation. */
export type ConsigneSummary = { total: number; urgentes: number; enRetard: number; faites: number };

export async function fetchConsigneSummaries(hospIds: string[]): Promise<Map<string, ConsigneSummary>> {
  const map = new Map<string, ConsigneSummary>();
  if (hospIds.length === 0) return map;
  const { data } = await supabase
    .from("patient_consignes")
    .select("hospitalisation_id,priorite,echeance,statut")
    .in("hospitalisation_id", hospIds)
    .is("deleted_at", null);
  const now = Date.now();
  (data ?? []).forEach((c) => {
    const key = c.hospitalisation_id;
    if (!key) return;
    const cur = map.get(key) ?? { total: 0, urgentes: 0, enRetard: 0, faites: 0 };
    if (c.statut === "faite") {
      cur.faites += 1;
    } else if (c.statut === "a_faire") {
      cur.total += 1;
      if (c.priorite === "urgente") cur.urgentes += 1;
      if (c.echeance && new Date(c.echeance).getTime() < now) cur.enRetard += 1;
    }
    map.set(key, cur);
  });
  return map;
}

function formatEcheance(iso: string | null): string {
  if (!iso) return "Sans échéance";
  const d = new Date(iso);
  return d.toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function ConsignesDialog({
  patientId,
  hospitalisationId,
  patientLabel,
  bedLabel,
  service,
  initialTab,
  locked,
  lockedReason,
  onClose,
  onChanged,
}: {
  patientId: string;
  hospitalisationId: string | null;
  patientLabel: string;
  bedLabel?: string | null;
  service?: string | null;
  initialTab?: "actives" | "historique";
  /** Patient déjà sorti : consultation seule, aucune nouvelle consigne. */
  locked?: boolean;
  lockedReason?: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Consigne[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"actives" | "historique">(initialTab ?? "actives");
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [contenu, setContenu] = useState("");
  const [type, setType] = useState("soin");
  const [priorite, setPriorite] = useState("normale");
  const [echeance, setEcheance] = useState("");
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [kindFilter, setKindFilter] = useState<ActivityKind | "">("");
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (tab !== "historique") return;
    void fetchPatientActivity(patientId, hospitalisationId).then(setEvents);
  }, [tab, patientId, hospitalisationId]);

  const load = useCallback(async () => {
    setLoading(true);
    let q = supabase.from("patient_consignes").select(SELECT).is("deleted_at", null);
    q = hospitalisationId ? q.eq("hospitalisation_id", hospitalisationId) : q.eq("patient_id", patientId);
    const { data, error } = await q.order("created_at", { ascending: false });
    if (error) toast.error("Impossible de charger les consignes");
    setRows((data ?? []) as Consigne[]);
    setLoading(false);
  }, [patientId, hospitalisationId]);

  useEffect(() => {
    void load();
  }, [load]);

  const actives = useMemo(() => rows.filter((r) => r.statut === "a_faire"), [rows]);
  const historique = useMemo(() => rows.filter((r) => r.statut !== "a_faire"), [rows]);

  const add = async () => {
    if (locked) return toast.error(lockedReason ?? "Patient déjà sorti : aucune nouvelle consigne possible");
    if (!contenu.trim()) return toast.error("Décrivez la consigne à réaliser");
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const auteur = await getCurrentUserName();
    const { error } = await supabase.from("patient_consignes").insert({
      patient_id: patientId,
      hospitalisation_id: hospitalisationId,
      service: service ?? null,
      lit: bedLabel ?? null,
      type,
      priorite,
      contenu: contenu.trim(),
      actions: splitConsigneActions(contenu),
      echeance: echeance ? new Date(echeance).toISOString() : null,
      auteur_nom: auteur || null,
      created_by: u.user?.id ?? null,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Consigne ajoutée");
    setContenu("");
    setEcheance("");
    setPriorite("normale");
    setShowForm(false);
    await load();
    onChanged?.();
  };

  const completeActions = async (c: Consigne, indices: number[], done: boolean) => {
    if (updating || locked) return;
    setUpdating(true);
    try {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return toast.error("Reconnectez-vous pour valider les actions");
    const nom = await getCurrentUserName();
    const at = new Date().toISOString();
    const actions = setConsigneCompletion(readConsigneActions(c), indices, done, { at, id: u.user.id, name: nom || null });
    const complete = consigneIsComplete(actions);
    const { data, error } = await supabase
      .from("patient_consignes")
      .update({ actions, statut: complete ? "faite" : "a_faire", done_at: complete ? at : null, done_by: complete ? u.user.id : null, done_nom: complete ? nom || null : null })
      .eq("id", c.id).eq("updated_at", c.updated_at).is("deleted_at", null).select("id");
    if (error) return toast.error(error.message);
    if (!data?.length) {
      toast.error("Cette consigne a été modifiée. Vérifiez les actions puis réessayez.");
      await load();
      return;
    }
    toast.success(done ? "Actions validées" : "Action remise à faire");
    await load();
    if (tab === "historique") setEvents(await fetchPatientActivity(patientId, hospitalisationId));
    onChanged?.();
    } catch {
      toast.error("Impossible d’enregistrer la validation");
    } finally {
      setUpdating(false);
    }
  };

  const markDone = (c: Consigne) => completeActions(c, readConsigneActions(c).map((_, i) => i), true);
  const reopen = (c: Consigne) => completeActions(c, readConsigneActions(c).map((_, i) => i), false);

  const remove = async (c: Consigne) => {
    if (!confirm("Retirer cette consigne ?")) return;
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("patient_consignes")
      .update({ deleted_at: new Date().toISOString(), deleted_by: u.user?.id ?? null, deletion_reason: "Retirée" })
      .eq("id", c.id);
    if (error) return toast.error(error.message);
    await load();
    onChanged?.();
  };

  const list = tab === "actives" ? actives : historique;
  const shownEvents = kindFilter ? events.filter((e) => e.kind === kindFilter) : events;
  const openEvent = (e: ActivityEvent) => {
    if (!e.to) return;
    onClose();
    void navigate({ to: e.to, params: e.params as never });
  };
  const groups = shownEvents.reduce<Record<string, ActivityEvent[]>>((acc, e) => {
    const day = new Date(e.at).toLocaleDateString("fr-FR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
    (acc[day] ||= []).push(e);
    return acc;
  }, {});

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b bg-primary/5 px-5 py-4">
          <div className="min-w-0">
            <h3 className="inline-flex items-center gap-2 font-semibold">
              <ClipboardList className="h-4 w-4 text-primary" />
              Consignes &amp; actions à faire
            </h3>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {patientLabel}
              {bedLabel ? ` · Lit ${bedLabel}` : ""}
              {service ? ` · ${service}` : ""}
            </p>
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 hover:bg-accent" aria-label="Fermer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b px-5 py-2.5">
          <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs font-medium">
            <button
              onClick={() => setTab("actives")}
              className={`rounded-md px-3 py-1.5 transition ${tab === "actives" ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              À faire ({actives.length})
            </button>
            <button
              onClick={() => setTab("historique")}
              className={`rounded-md px-3 py-1.5 transition ${tab === "historique" ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              Historique des soins
            </button>
          </div>
          {locked ? (
            <span className="rounded-full bg-muted px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
              {lockedReason ?? "Patient sorti — consignes clôturées"}
            </span>
          ) : (
            <button
              onClick={() => setShowForm((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouvelle consigne
            </button>
          )}
        </div>

        {showForm && !locked && (
          <div className="space-y-3 border-b bg-muted/30 px-5 py-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Consigne *</span>
              <textarea
                value={contenu}
                onChange={(e) => setContenu(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !saving) void add();
                }}
                rows={4}
                autoFocus
                placeholder={"Laisser à jeun à partir de minuit\nPrévoir le bilan préopératoire\nPoser une sonde nasogastrique"}
                className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Type</span>
                <SearchableSelect value={type} onChange={(e) => setType(e.target.value)} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
                  {CONSIGNE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </SearchableSelect>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Priorité</span>
                <SearchableSelect value={priorite} onChange={(e) => setPriorite(e.target.value)} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
                  {PRIORITES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </SearchableSelect>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Échéance</span>
                <input
                  type="datetime-local"
                  value={echeance}
                  onChange={(e) => setEcheance(e.target.value)}
                  className="w-full rounded-lg border bg-background px-3 py-2 text-sm"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">Raccourcis :</span>
              {([
                { label: "Immédiat", at: () => new Date() },
                { label: "Ce soir 20h", at: () => { const d = new Date(); d.setHours(20, 0, 0, 0); if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1); return d; } },
                { label: "Demain 08h", at: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d; } },
              ] as { label: string; at: () => Date }[]).map((r) => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => {
                    const d = r.at();
                    const pad = (n: number) => String(n).padStart(2, "0");
                    setEcheance(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                >
                  <Clock className="h-3 w-3" />
                  {r.label}
                </button>
              ))}
            </div>
            <div className="sticky bottom-0 -mx-5 -mb-4 flex items-center justify-between gap-2 border-t bg-card px-5 py-3">
              <p className="text-[11px] text-muted-foreground">Ctrl + Entrée pour valider</p>
              <div className="flex gap-2">
                <button onClick={() => setShowForm(false)} className="rounded-lg border px-3 py-1.5 text-xs">
                  Annuler
                </button>
                <button
                  onClick={add}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Valider la consigne
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "historique" ? (
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {historique.filter(c => c.statut === "faite").map(c => <div key={c.id} className="mb-3 rounded-lg border border-success/40 bg-success/10 p-3">
              <p className="text-xs font-semibold text-success">Consigne effectuée</p>
              <ConsigneActionList actions={readConsigneActions(c)} disabled={updating || locked} onToggle={(index, done) => void completeActions(c, [index], done)} />
              <Button variant="ghost" size="sm" disabled={updating || locked} onClick={() => void reopen(c)}><Undo2 />Tout remettre à faire</Button>
            </div>)}
            <div className="mb-3 flex flex-wrap gap-1.5">
              {([["", "Tout"], ...(Object.entries(ACTIVITY_LABEL) as [ActivityKind, string][])] as [ActivityKind | "", string][]).map(([k, label]) => (
                <button
                  key={k || "all"}
                  onClick={() => setKindFilter(k)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${kindFilter === k ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {shownEvents.length === 0 && (
              <div className="rounded-xl border border-dashed p-8 text-center">
                <ClipboardList className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Aucun soin enregistré pour l'instant.</p>
              </div>
            )}
            <div className="space-y-4">
              {Object.entries(groups).map(([day, items]) => (
                <div key={day}>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{day}</p>
                  <ul className="space-y-1.5">
                    {items.map((e) => (
                      <li key={e.id}>
                        <button
                          onClick={() => openEvent(e)}
                          disabled={!e.to}
                          className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${e.to ? "hover:border-primary/40 hover:bg-accent" : "cursor-default"}`}
                        >
                          <span className="w-11 shrink-0 pt-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                            {new Date(e.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${KIND_CLS[e.kind]}`}>{ACTIVITY_LABEL[e.kind]}</span>
                              {e.status === "ok" && <span className="rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold text-success">À l'heure</span>}
                              {e.status === "retard" && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning">En retard</span>}
                              {e.status === "manque" && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-semibold text-destructive">Non administrée</span>}
                              {e.status === "attente" && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">À faire</span>}
                            </span>
                            <span className="mt-1 block truncate text-sm font-medium">{e.title}</span>
                            {e.detail && <span className="mt-0.5 block line-clamp-2 text-[11px] text-muted-foreground">{e.detail}</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
          {!loading && list.length === 0 && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <ClipboardList className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Aucune action en attente pour ce patient.</p>
            </div>
          )}
          <ul className="space-y-2.5">
            {list.map((c) => {
              const actions = readConsigneActions(c);
              const doneCount = actions.filter(actionIsDone).length;
              const p = prioriteOf(c.priorite);
              const late = c.statut === "a_faire" && c.echeance && new Date(c.echeance).getTime() < Date.now();
              return (
                <li
                  key={c.id}
                  className={`rounded-xl border p-3 transition ${
                    c.statut === "faite"
                      ? "border-success/40 bg-success/10"
                      : late
                        ? "border-destructive/50 bg-destructive/10"
                        : "border-warning/50 bg-warning/10"
                  }`}
                >
                  <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                            c.statut === "faite"
                              ? "bg-success text-success-foreground"
                              : late
                                ? "bg-destructive text-destructive-foreground animate-pulse"
                                : "bg-warning text-warning-foreground"
                          }`}
                        >
                          {c.statut === "faite" ? "Effectué" : late ? "En retard" : "À faire"}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.cls}`}>{p.label}</span>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium">{typeLabel(c.type)}</span>
                        <span className={`inline-flex items-center gap-1 text-[10px] ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                          {late ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {formatEcheance(c.echeance)}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-medium text-muted-foreground">{doneCount}/{actions.length} actions effectuées</p>
                      <ConsigneActionList actions={actions} disabled={updating || locked} onToggle={(index, done) => void completeActions(c, [index], done)} />
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {c.auteur_nom ? `Consigne de ${c.auteur_nom}` : "Consigne enregistrée"}
                        {c.statut === "faite" && c.done_at
                          ? ` · Faite le ${new Date(c.done_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}${c.done_nom ? ` par ${c.done_nom}` : ""}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {c.statut === "a_faire" ? (
                        <Button variant="ghost" size="sm"
                          onClick={() => markDone(c)}
                          disabled={updating || locked}
                          className="inline-flex items-center gap-1 rounded-lg bg-success/15 px-2.5 py-1.5 text-[11px] font-medium text-success hover:bg-success/25"
                          title="Marquer toutes les actions comme faites"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Tout fait
                        </Button>
                      ) : (
                        <button onClick={() => reopen(c)} className="rounded-lg border px-2 py-1.5 text-[11px] hover:bg-accent" title="Rouvrir">
                          <Undo2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => remove(c)}
                        className="rounded-lg border px-2 py-1.5 text-[11px] text-destructive hover:bg-destructive/10"
                        title="Retirer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        )}
      </div>
    </div>
  );
}
