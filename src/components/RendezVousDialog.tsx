import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CalendarPlus, AlertTriangle } from "lucide-react";

type SousMotif = "suivi" | "programmation" | "au_besoin";

type Props = {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel?: string;
  onSaved?: () => void;
  defaultMotif?: string | null;
  defaultType?: "consultation" | "hospitalisation" | "intervention" | "autre";
  enforceConsultationCap?: boolean;
  sousMotif?: SousMotif;
  /** Autorise la prise de RDV alors que le patient est encore hospitalisé (cas de l'exéat en cours). */
  allowDuringHospitalisation?: boolean;
};

const CAP = 30;

export function RendezVousDialog({ open, onClose, patientId, patientLabel, onSaved, defaultMotif, defaultType, enforceConsultationCap, sousMotif, allowDuringHospitalisation }: Props) {
  const [f, setF] = useState({
    date_rdv: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    heure_rdv: "09:00",
    type: (defaultType ?? "consultation") as "consultation" | "hospitalisation" | "intervention" | "autre",
    motif: defaultMotif ?? "",
    commentaire: "",
  });

  const [saving, setSaving] = useState(false);
  const [dayCount, setDayCount] = useState<number | null>(null);
  const [forceAdd, setForceAdd] = useState(false);
  const [hospiActive, setHospiActive] = useState<{ id: string; date_entree: string; service: string | null; lit: string | null } | null>(null);

  // Un patient encore hospitalisé ne peut pas recevoir de rendez-vous
  useEffect(() => {
    if (!open || !patientId || allowDuringHospitalisation) { setHospiActive(null); return; }
    let cancel = false;
    (async () => {
      const { data } = await supabase
        .from("hospitalisations")
        .select("id,date_entree,service,lit")
        .eq("patient_id", patientId)
        .is("date_sortie", null)
        .is("deleted_at", null)
        .neq("hospitalization_status", "cloturee")
        .eq("pending_admission", false)
        .order("date_entree", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancel) setHospiActive(data ?? null);
    })();
    return () => { cancel = true; };
  }, [open, patientId, allowDuringHospitalisation]);

  // Comptage RDV consultation le jour choisi
  useEffect(() => {
    if (!open) return;
    if (f.type !== "consultation" || !f.date_rdv) { setDayCount(null); return; }
    let cancel = false;
    (async () => {
      const { count } = await supabase
        .from("rendez_vous")
        .select("id", { count: "exact", head: true })
        .eq("date_rdv", f.date_rdv)
        .eq("type", "consultation")
        .neq("statut", "annule");
      if (!cancel) setDayCount(count ?? 0);
    })();
    return () => { cancel = true; };
  }, [open, f.date_rdv, f.type]);

  useEffect(() => { if (open) setForceAdd(false); }, [open]);

  const saturated = enforceConsultationCap && f.type === "consultation" && (dayCount ?? 0) >= CAP;
  const blocked = (saturated && !forceAdd) || !!hospiActive;

  const save = async () => {
    if (hospiActive) return toast.error("Patient encore hospitalisé : le rendez-vous ne peut être fixé qu'après son exéat.");
    if (!f.date_rdv) return toast.error("Date requise");
    if (blocked) return toast.error(`Limite de ${CAP} RDV atteinte pour ce jour`);
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const commentaire = saturated && forceAdd
        ? `[Forçage : jour saturé] ${f.commentaire}`.trim()
        : f.commentaire || null;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("rendez_vous") as any).insert({
        patient_id: patientId,
        date_rdv: f.date_rdv,
        heure_rdv: f.heure_rdv || null,
        type: f.type,
        motif: f.motif || null,
        commentaire,
        statut: "prevu",
        created_by: u.user?.id,
        sous_motif: sousMotif ?? null,
      });
      if (error) throw error;
      toast.success("Rendez-vous créé");
      if (sousMotif === "programmation") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: progErr } = await (supabase.from("programmation_interventions") as any).insert({
          patient_id: patientId,
          date_prevue: f.date_rdv,
          heure_prevue: f.heure_rdv || null,
          type_intervention: "À définir",
          statut: "programme",
          diagnostic: defaultMotif || null,
          commentaire: "Créé automatiquement depuis la consultation",
          created_by: u.user?.id,
        });
        if (progErr) toast.warning("RDV créé, mais ajout au programme opératoire échoué");
        else toast.success("Ajouté au programme opératoire");
      }
      onSaved?.();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nouveau rendez-vous{patientLabel ? ` — ${patientLabel}` : ""}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-2">
          {hospiActive && (
            <div className="md:col-span-2 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <b>Patient actuellement hospitalisé</b>
                {hospiActive.service ? ` en ${hospiActive.service}` : ""}
                {hospiActive.lit ? `, lit ${hospiActive.lit}` : ""} depuis le {new Date(hospiActive.date_entree).toLocaleDateString("fr-FR")}.
                {" "}Un rendez-vous ne peut être fixé qu'après son exéat.
              </span>
            </div>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Date</span>
            <input type="date" value={f.date_rdv} onChange={(e) => setF({ ...f, date_rdv: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Heure</span>
            <input type="time" value={f.heure_rdv} onChange={(e) => setF({ ...f, heure_rdv: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Type</span>
            <SearchableSelect value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as typeof f.type })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="consultation">Consultation de suivi</option>
              <option value="hospitalisation">Hospitalisation</option>
              <option value="intervention">Intervention</option>
              <option value="autre">Autre</option>
            </SearchableSelect>
          </label>
          {f.type === "consultation" && dayCount != null && (
            <div className={`md:col-span-2 rounded-md border p-2 text-xs ${saturated ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-primary/20 bg-primary/5 text-foreground"}`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span><b>Capacité :</b> {CAP}</span>
                <span><b>Pris :</b> {dayCount}</span>
                <span><b>Restants :</b> {Math.max(0, CAP - dayCount)}</span>
              </div>

              {saturated && (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> Jour saturé — l'ajout est bloqué.</span>
                  {!forceAdd ? (
                    <button type="button" onClick={() => setForceAdd(true)} className="rounded-md border border-destructive/40 bg-background px-2 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/10">
                      Forcer l'ajout
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium">Forçage activé</span>
                  )}
                </div>
              )}
            </div>
          )}
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Motif</span>
            <input value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Commentaire</span>
            <textarea value={f.commentaire} onChange={(e) => setF({ ...f, commentaire: e.target.value })} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={save} disabled={saving || blocked} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <CalendarPlus className="h-4 w-4" />{saving ? "…" : "Enregistrer"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
