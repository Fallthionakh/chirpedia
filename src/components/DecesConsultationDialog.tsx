import { useEffect, useState } from "react";
import { toast } from "sonner";
import { HeartCrack } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DECES_CONSULTATION_LABELS, DECES_CONSULTATION_STATUTS, isDecesConsultation, type DecesConsultationStatut } from "@/lib/deces";
import { syncPatientDeces } from "@/lib/deces-patient";

type Props = {
  open: boolean;
  onClose: () => void;
  consultationId: string;
  patientId: string;
  dateConsultation: string;
  initial: { statut: string; date: string | null; heure: string | null; motif: string | null };
  onSaved: () => void;
};

const HINTS: Record<DecesConsultationStatut, string> = {
  arrive_decede: "Le patient était déjà décédé à son arrivée.",
  deces_consultation: "Le décès est survenu pendant la consultation ou les soins.",
};

/** Déclare ou corrige un décès sur une consultation, même déjà terminée. */
export function DecesConsultationDialog({ open, onClose, consultationId, patientId, dateConsultation, initial, onSaved }: Props) {
  const [type, setType] = useState<DecesConsultationStatut | "">("");
  const [date, setDate] = useState("");
  const [heure, setHeure] = useState("");
  const [motif, setMotif] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType(isDecesConsultation(initial.statut) ? initial.statut : "");
    setDate(initial.date ?? dateConsultation.slice(0, 10));
    setHeure((initial.heure ?? "").slice(0, 5));
    setMotif(initial.motif ?? "");
  }, [open, initial.statut, initial.date, initial.heure, initial.motif, dateConsultation]);

  const save = async () => {
    if (!type) return toast.error("Choisissez le type de décès.");
    if (!date || !heure || !motif.trim()) return toast.error("Date, heure et motif du décès sont obligatoires.");
    setSaving(true);
    try {
      const { data, error } = await supabase
        .from("consultations")
        .update({ statut: type, date_deces: date, heure_deces: heure, motif_deces: motif.trim(), motif_modification: `Décès déclaré : ${DECES_CONSULTATION_LABELS[type]}` })
        .eq("id", consultationId)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("Votre compte n'est pas autorisé à modifier cette consultation.");
      await syncPatientDeces(patientId);
      toast.success("Décès enregistré");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><HeartCrack className="h-5 w-5 text-destructive" />Déclarer un décès</DialogTitle>
          <DialogDescription>Le décès sera compté dans le rapport des consultations à la date de cette consultation.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-2">
            <span className="text-sm font-medium">Type de décès *</span>
            {DECES_CONSULTATION_STATUTS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setType(s)}
                aria-pressed={type === s}
                className={`rounded-md border px-3 py-2 text-left text-sm transition ${type === s ? "border-destructive/50 bg-destructive/10" : "bg-card hover:bg-accent"}`}
              >
                <span className="block font-medium">{DECES_CONSULTATION_LABELS[s]}</span>
                <span className="block text-xs text-muted-foreground">{HINTS[s]}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Date du décès *</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Heure du décès *</span>
              <input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Motif du décès *</span>
            <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <DialogFooter>
          <button type="button" onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button type="button" onClick={save} disabled={saving} className="rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60">{saving ? "…" : "Enregistrer le décès"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
