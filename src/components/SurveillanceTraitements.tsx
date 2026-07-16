import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { CheckCircle2, Clock, AlertTriangle, Activity } from "lucide-react";

type Exec = {
  id: string;
  scheduled_at: string;
  done_at: string | null;
  observation: string | null;
  traitement: {
    id: string;
    type: string;
    medicament: string | null;
    posologie: string | null;
    instructions: string | null;
    retard_valeur: number;
    retard_unite: "minute" | "heure" | "jour";
    forme: { libelle: string } | null;
    voie: { libelle: string } | null;
    acte: { libelle: string } | null;
  } | null;
};

function formatDelta(ms: number): string {
  const abs = Math.abs(ms);
  const min = Math.floor(abs / 60_000);
  if (min < 1) return "moins d'1 mn";
  if (min < 60) return `${min} mn`;
  const h = Math.floor(min / 60);
  const restM = min % 60;
  if (h < 24) return restM ? `${h} h ${restM} mn` : `${h} h`;
  const j = Math.floor(h / 24);
  const restH = h % 24;
  return restH ? `${j} j ${restH} h` : `${j} j`;
}

type StatusInfo = { status: "fait" | "a_faire" | "en_retard"; deltaMs: number };

function deriveStatus(e: Exec, now: number, seuilMinOverride: number | null, forceGlobal: boolean): StatusInfo {
  const sched = new Date(e.scheduled_at).getTime();
  if (e.done_at) {
    return { status: "fait", deltaMs: new Date(e.done_at).getTime() - sched };
  }
  let toleranceMs: number;
  if (forceGlobal && seuilMinOverride !== null) {
    toleranceMs = seuilMinOverride * 60_000;
  } else {
    const t = e.traitement;
    const mult = t ? (t.retard_unite === "minute" ? 60_000 : t.retard_unite === "heure" ? 3_600_000 : 86_400_000) : 60_000;
    const perTrait = (t?.retard_valeur ?? 0) * mult;
    toleranceMs = perTrait > 0 || seuilMinOverride === null ? perTrait : seuilMinOverride * 60_000;
  }
  const limite = sched + toleranceMs;
  if (now > limite) return { status: "en_retard", deltaMs: now - sched };
  if (sched > now) return { status: "a_faire", deltaMs: sched - now };
  return { status: "a_faire", deltaMs: 0 };
}

const SEUIL_KEY = "surveillance.seuil_retard_min";
const FORCE_KEY = "surveillance.seuil_force_global";

function labelExec(t: Exec["traitement"]): string {
  if (!t) return "—";
  if (t.type === "medicament") {
    const parts = [t.medicament, t.forme?.libelle, t.voie?.libelle, t.posologie].filter(Boolean);
    return parts.join(" · ") || "Médicament";
  }
  return [t.acte?.libelle, t.instructions].filter(Boolean).join(" · ") || "Acte";
}

export function SurveillanceTraitements({ patientId, hospitalisationId }: { patientId: string; hospitalisationId?: string | null }) {
  const [items, setItems] = useState<Exec[]>([]);
  const [editing, setEditing] = useState<Exec | null>(null);
  const [, setTick] = useState(0);
  const [seuilMin, setSeuilMin] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(SEUIL_KEY);
    if (raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : null;
  });

  const updateSeuil = (val: string) => {
    if (val === "") {
      setSeuilMin(null);
      window.localStorage.removeItem(SEUIL_KEY);
    } else {
      const n = Math.max(0, Math.floor(Number(val)));
      if (Number.isFinite(n)) {
        setSeuilMin(n);
        window.localStorage.setItem(SEUIL_KEY, String(n));
      }
    }
  };

  const [forceGlobal, setForceGlobal] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(FORCE_KEY) === "1";
  });
  const updateForce = (v: boolean) => {
    setForceGlobal(v);
    window.localStorage.setItem(FORCE_KEY, v ? "1" : "0");
  };

  const load = useCallback(async () => {
    let q = supabase
      .from("traitements")
      .select("id")
      .eq("patient_id", patientId)
      .is("deleted_at", null);
    if (hospitalisationId) {
      q = q.or(`hospitalisation_id.eq.${hospitalisationId},hospitalisation_id.is.null`);
    } else {
      q = q.is("hospitalisation_id", null);
    }
    const { data: trts } = await q;
    const ids = (trts ?? []).map((t: { id: string }) => t.id);
    if (ids.length === 0) { setItems([]); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase.from("traitement_executions") as any)
      .select("id,scheduled_at,done_at,observation,traitement:traitements!inner(id,type,medicament,posologie,instructions,retard_valeur,retard_unite,forme:formes_pharmaceutiques(libelle),voie:voies_administration(libelle),acte:actes_infirmiers(libelle))")
      .in("traitement_id", ids)
      .order("scheduled_at");
    setItems((data ?? []) as Exec[]);
  }, [patientId, hospitalisationId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed bg-secondary/30 p-4 text-center text-sm text-muted-foreground">
        Aucun traitement prescrit pour ce patient.
      </div>
    );
  }

  const now = Date.now();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Activity className="h-4 w-4" />Traitements à exécuter
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Seuil « En retard »
            <input
              type="number"
              min={0}
              step={1}
              value={seuilMin ?? ""}
              onChange={(ev) => updateSeuil(ev.target.value)}
              placeholder="par traitement"
              className="w-24 rounded-md border bg-background px-2 py-1 text-xs"
            />
            mn
          </label>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={forceGlobal}
              disabled={seuilMin === null}
              onChange={(ev) => updateForce(ev.target.checked)}
            />
            Forcer pour tous les traitements
          </label>
        </div>
      </div>
      <div className="overflow-hidden rounded-md border">
        <table className="w-full text-xs">
          <thead className="bg-secondary/60 text-left uppercase text-muted-foreground">

            <tr>
              <th className="px-2 py-2">Heure prévue</th>
              <th className="px-2 py-2">Traitement</th>
              <th className="px-2 py-2">Statut</th>
              <th className="px-2 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((e) => {
              const info = deriveStatus(e, now, seuilMin, forceGlobal);
              const st = info.status;
              const badge = st === "fait"
                ? { cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400", icon: <CheckCircle2 className="h-3 w-3" />, label: "Fait" }
                : st === "en_retard"
                ? { cls: "bg-destructive/15 text-destructive", icon: <AlertTriangle className="h-3 w-3" />, label: "En retard" }
                : { cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400", icon: <Clock className="h-3 w-3" />, label: "À faire" };
              const sub = st === "fait"
                ? (Math.abs(info.deltaMs) < 60_000 ? "à l'heure" : info.deltaMs >= 0 ? `retard ${formatDelta(info.deltaMs)}` : `avance ${formatDelta(info.deltaMs)}`)
                : st === "en_retard"
                ? `dépassement : ${formatDelta(info.deltaMs)}`
                : (info.deltaMs <= 0 ? "maintenant" : `dans ${formatDelta(info.deltaMs)}`);
              const subCls = st === "en_retard" ? "text-destructive" : "text-muted-foreground";
              return (
                <tr key={e.id} className={e.done_at ? "opacity-70" : ""}>
                  <td className="px-2 py-2 whitespace-nowrap">{new Date(e.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="px-2 py-2">{labelExec(e.traitement)}</td>
                  <td className="px-2 py-2">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${badge.cls}`}>{badge.icon}{badge.label}</span>
                    <div className={`mt-0.5 text-[11px] ${subCls}`}>{sub}</div>
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button onClick={() => setEditing(e)} className="rounded border px-2 py-1 hover:bg-accent">
                      {e.done_at ? "Voir" : "Marquer"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editing && <ExecDialog exec={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}

function ExecDialog({ exec, onClose, onSaved }: { exec: Exec; onClose: () => void; onSaved: () => void }) {
  const initial = exec.done_at ? new Date(exec.done_at) : new Date();
  initial.setMinutes(initial.getMinutes() - initial.getTimezoneOffset());
  const [done, setDone] = useState(!!exec.done_at);
  const [dt, setDt] = useState(initial.toISOString().slice(0, 16));
  const [obs, setObs] = useState(exec.observation ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const payload = done
        ? { done_at: new Date(dt).toISOString(), done_by: u.user?.id ?? null, observation: obs || null }
        : { done_at: null, done_by: null, observation: obs || null };
      const { error } = await supabase.from("traitement_executions").update(payload).eq("id", exec.id);
      if (error) throw error;
      toast.success(done ? "Exécution enregistrée" : "Exécution annulée");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{labelExec(exec.traitement)}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="text-sm text-muted-foreground">Heure prévue : {new Date(exec.scheduled_at).toLocaleString("fr-FR")}</div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
            Effectué
          </label>
          {done && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Date et heure d'exécution</span>
              <input type="datetime-local" value={dt} onChange={(e) => setDt(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Observation</span>
            <textarea value={obs} onChange={(e) => setObs(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
