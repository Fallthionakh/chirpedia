import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth, useRoles } from "@/hooks/use-auth";

/** Rôles autorisés à modifier ou supprimer une hospitalisation (le serveur applique la même règle pour la suppression). */
export const HOSPI_MANAGER_ROLES = ["administrateur", "infirmier", "chirurgien"] as const;

export function useCanManageHospitalisations(): boolean {
  const { user } = useAuth();
  const { roles } = useRoles(user?.id);
  return roles.some((r) => (HOSPI_MANAGER_ROLES as readonly string[]).includes(r));
}

/** Demande le motif de modification puis ouvre le formulaire d'hospitalisation en mode édition. */
export function ModifierHospitalisationDialog({
  hospitalisationId, label, motifActuel, onClose,
}: { hospitalisationId: string; label: string; motifActuel?: string | null; onClose: () => void }) {
  const navigate = useNavigate();
  const [motif, setMotif] = useState(motifActuel ?? "");
  const go = () => {
    if (!motif.trim()) return toast.error("Le motif de modification est obligatoire");
    onClose();
    navigate({ to: "/hospitalisations/nouveau", search: { hospitalisation_id: hospitalisationId, motif_modification: motif.trim() } as never });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Pencil className="h-5 w-5" />Modifier l'hospitalisation</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="rounded-md bg-secondary/50 px-3 py-2">{label}</div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium">Motif de la modification *</span>
            <textarea
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Ex. : erreur sur la date d'entrée, mauvais lit…"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
          </label>
          <p className="text-xs text-muted-foreground">Le formulaire de l'hospitalisation va s'ouvrir avec les informations actuelles. La fiche sera marquée « Modifiée ».</p>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
          <button onClick={go} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Continuer</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
