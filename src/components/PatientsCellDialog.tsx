import { Link } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/medical";
import { Users } from "lucide-react";

export type CellPatient = {
  id: string;
  prenom: string;
  nom: string;
  numero_dossier: string;
  date?: string | null;
};

export function PatientsCellDialog({
  open,
  onOpenChange,
  title,
  patients,
  loading,
  footer,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  patients: CellPatient[];
  loading?: boolean;
  footer?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            {title}
            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">{patients.length}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {loading ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Chargement…</p>
          ) : patients.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Aucun patient.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Patient</th>
                  <th className="px-3 py-2">N° dossier</th>
                  <th className="px-3 py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {patients.map((p, i) => (
                  <tr key={`${p.id}-${i}`} className="hover:bg-accent/40">
                    <td className="px-3 py-2">
                      <Link to="/patients/$id" params={{ id: p.id }} className="font-medium text-primary hover:underline" onClick={() => onOpenChange(false)}>
                        {p.prenom} {p.nom}
                      </Link>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{p.numero_dossier}</td>
                    <td className="px-3 py-2 text-muted-foreground">{p.date ? formatDate(p.date) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {footer ? <div className="border-t pt-3 text-sm">{footer}</div> : null}
      </DialogContent>
    </Dialog>
  );
}
