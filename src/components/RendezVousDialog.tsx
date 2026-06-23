import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CalendarPlus } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel?: string;
  onSaved?: () => void;
  defaultMotif?: string | null;
};

export function RendezVousDialog({ open, onClose, patientId, patientLabel, onSaved, defaultMotif }: Props) {
  const [f, setF] = useState({
    date_rdv: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    heure_rdv: "09:00",
    type: "consultation" as "consultation" | "hospitalisation" | "intervention" | "autre",
    motif: defaultMotif ?? "",
    commentaire: "",
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!f.date_rdv) return toast.error("Date requise");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("rendez_vous").insert({
        patient_id: patientId,
        date_rdv: f.date_rdv,
        heure_rdv: f.heure_rdv || null,
        type: f.type,
        motif: f.motif || null,
        commentaire: f.commentaire || null,
        statut: "prevu",
        created_by: u.user?.id,
      });
      if (error) throw error;
      toast.success("Rendez-vous créé");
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
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as typeof f.type })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="consultation">Consultation de suivi</option>
              <option value="hospitalisation">Hospitalisation</option>
              <option value="intervention">Intervention</option>
              <option value="autre">Autre</option>
            </select>
          </label>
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
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <CalendarPlus className="h-4 w-4" />{saving ? "…" : "Enregistrer"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
