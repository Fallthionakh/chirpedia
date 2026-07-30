import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { CalendarClock, CheckCircle2, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export type RdvActionRow = {
  id: string;
  date_rdv: string;
  heure_rdv: string | null;
  type: string;
  statut: string;
  motif: string | null;
  commentaire?: string | null;
  patient: { prenom: string; nom: string; numero_dossier?: string } | null;
};

type Action = "valider" | "annuler" | "reporter" | "supprimer";

const ACTIONS: { key: Action; label: string; icon: typeof CheckCircle2; classe: string }[] = [
  { key: "valider", label: "Valider", icon: CheckCircle2, classe: "text-emerald-700 border-emerald-600/40 hover:bg-emerald-50 dark:hover:bg-emerald-900/20" },
  { key: "reporter", label: "Reporter", icon: CalendarClock, classe: "text-amber-700 border-amber-600/40 hover:bg-amber-50 dark:hover:bg-amber-900/20" },
  { key: "annuler", label: "Annuler", icon: XCircle, classe: "text-orange-700 border-orange-600/40 hover:bg-orange-50 dark:hover:bg-orange-900/20" },
  { key: "supprimer", label: "Supprimer", icon: Trash2, classe: "text-destructive border-destructive/40 hover:bg-destructive/10" },
];

export function RdvActionsDialog({
  rdv,
  onClose,
  onChange,
}: {
  rdv: RdvActionRow | null;
  onClose: () => void;
  onChange: () => void;
}) {
  const [action, setAction] = useState<Action | null>(null);
  const [motif, setMotif] = useState("");
  const [nouvelleDate, setNouvelleDate] = useState("");
  const [nouvelleHeure, setNouvelleHeure] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (rdv) {
      setAction(null);
      setMotif("");
      setNouvelleDate(rdv.date_rdv);
      setNouvelleHeure(rdv.heure_rdv?.slice(0, 5) ?? "");
    }
  }, [rdv]);

  if (!rdv) return null;

  const horodatage = () => `[${new Date().toLocaleString("fr-FR")}]`;
  const ajouterCommentaire = (prefixe: string) =>
    [rdv.commentaire?.trim(), `${horodatage()} ${prefixe} : ${motif.trim()}`].filter(Boolean).join("\n");

  const valider = async () => {
    if (!action) return;
    if (!motif.trim()) return toast.error("Veuillez renseigner un motif");
    if (action === "reporter" && !nouvelleDate) return toast.error("Choisissez la nouvelle date");
    setSaving(true);
    try {
      if (action === "supprimer") {
        const { data: u } = await supabase.auth.getUser();
        const { error } = await supabase
          .from("rendez_vous")
          .update({
            deleted_at: new Date().toISOString(),
            deletion_reason: motif.trim(),
            deleted_by: u.user?.id ?? null,
          })
          .eq("id", rdv.id);
        if (error) throw error;
        toast.success("Rendez-vous supprimé");
      } else if (action === "reporter") {
        const { error } = await supabase
          .from("rendez_vous")
          .update({
            date_rdv: nouvelleDate,
            heure_rdv: nouvelleHeure || null,
            statut: "reporte",
            commentaire: ajouterCommentaire("Reporté"),
          })
          .eq("id", rdv.id);
        if (error) throw error;
        toast.success("Rendez-vous reporté");
      } else {
        const statut = action === "valider" ? "honore" : "annule";
        const { error } = await supabase
          .from("rendez_vous")
          .update({
            statut,
            commentaire: ajouterCommentaire(action === "valider" ? "Validé" : "Annulé"),
          })
          .eq("id", rdv.id);
        if (error) throw error;
        toast.success(action === "valider" ? "Rendez-vous validé" : "Rendez-vous annulé");
      }
      onChange();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const courant = ACTIONS.find((a) => a.key === action);

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Modifier le rendez-vous</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="rounded-md bg-secondary/50 px-3 py-2">
            <p className="font-semibold">{rdv.patient ? `${rdv.patient.prenom} ${rdv.patient.nom}` : "—"}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(rdv.date_rdv).toLocaleDateString("fr-FR")} {rdv.heure_rdv?.slice(0, 5) ?? ""} · {rdv.type} · {rdv.statut}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {ACTIONS.map((a) => (
              <button
                key={a.key}
                type="button"
                onClick={() => setAction(a.key)}
                className={`inline-flex items-center justify-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold transition ${a.classe} ${action === a.key ? "ring-2 ring-ring" : ""}`}
              >
                <a.icon className="h-4 w-4" strokeWidth={2.5} /> {a.label}
              </button>
            ))}
          </div>

          {action === "reporter" && (
            <div className="flex gap-2">
              <div className="flex-1 space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Nouvelle date</label>
                <input type="date" value={nouvelleDate} onChange={(e) => setNouvelleDate(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" />
              </div>
              <div className="w-28 space-y-1">
                <label className="text-xs font-medium text-muted-foreground">Heure</label>
                <input type="time" value={nouvelleHeure} onChange={(e) => setNouvelleHeure(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" />
              </div>
            </div>
          )}

          {action && (
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Motif <span className="text-destructive">*</span></label>
              <textarea
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                rows={3}
                placeholder={`Motif de l'action « ${courant?.label} »…`}
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring"
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <button type="button" onClick={onClose} disabled={saving} className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent">
            Fermer
          </button>
          <button
            type="button"
            onClick={valider}
            disabled={!action || saving}
            className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {saving ? "Enregistrement…" : "Confirmer"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
