import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, FileText, Pencil } from "lucide-react";
import { toast } from "sonner";
import { loadGroupedCro, groupedCroPdfBlob, downloadCroPdf, downloadCroWord, type CroExportPatient, type CroExportTemps } from "@/lib/cro-export";

type Props = { interventionIds: string[]; patientId: string; onClose: () => void; onOpenTemps: (id: string) => void };

/** Compte rendu opératoire regroupant tous les temps d'une même intervention. */
export function GroupedCroDialog({ interventionIds, patientId, onClose, onOpenTemps }: Props) {
  const [data, setData] = useState<{ patient: CroExportPatient; temps: CroExportTemps[]; numeros: number[] } | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const key = interventionIds.join(",");
  useEffect(() => {
    let u: string | null = null; let cancelled = false;
    loadGroupedCro(interventionIds, patientId).then((d) => {
      if (cancelled) return;
      setData(d); u = URL.createObjectURL(groupedCroPdfBlob(d.patient, d.temps)); setUrl(u);
    }).catch(() => toast.error("Impossible de charger le compte rendu groupé"));
    return () => { cancelled = true; if (u) URL.revokeObjectURL(u); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, patientId]);
  const ordered = data ? interventionIds.slice().sort((a, b) => 0 * a.length * b.length) : [];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader><DialogTitle>Compte rendu opératoire — tous les temps</DialogTitle></DialogHeader>
        <div className="h-[70vh] overflow-hidden rounded-md border bg-muted/30">
          {url ? <iframe title="Aperçu CRO groupé" src={url} className="h-full w-full" /> : <div className="p-8 text-center text-sm text-muted-foreground">Chargement…</div>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {data && ordered.length > 0 && data.numeros.map((n, i) => (
              <Button key={i} variant="outline" size="sm" onClick={() => onOpenTemps(idsByNumero[i] ?? ordered[i])}><Pencil className="mr-1 h-3.5 w-3.5" />{n === 1 ? "1er" : `${n}ème`} temps</Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Fermer</Button>
            <Button variant="outline" disabled={!data} onClick={() => data && downloadCroWord(data.patient, data.temps)}><FileText className="mr-1 h-4 w-4" />Word</Button>
            <Button disabled={!data} onClick={() => data && downloadCroPdf(data.patient, data.temps)}><Download className="mr-1 h-4 w-4" />PDF</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
