import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Pill, ClipboardList, FileText, CalendarClock } from "lucide-react";
import { TraitementPrescriptionForm } from "@/components/TraitementDialog";
import { SurveillanceTraitements } from "@/components/SurveillanceTraitements";
import { TimelineTraitements } from "@/components/TimelineTraitements";
import { FicheTraitement } from "@/components/FicheTraitement";
import { PrescriptionList } from "@/components/PrescriptionList";

type Props = {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel?: string;
  hospitalisationId: string;
  onSaved?: () => void;
};

export function TraitementHospitalisationDialog({ open, onClose, patientId, patientLabel, hospitalisationId, onSaved }: Props) {
  const [tab, setTab] = useState<"executer" | "chronologie" | "prescrire" | "fiche">("executer");
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Traitements{patientLabel ? ` — ${patientLabel}` : ""}</DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "executer" | "chronologie" | "prescrire" | "fiche")} className="mt-2">
          <TabsList>
            <TabsTrigger value="executer" className="inline-flex items-center gap-1.5">
              <ClipboardList className="h-4 w-4" />Exécuter
            </TabsTrigger>
            <TabsTrigger value="chronologie" className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4" />Chronologie
            </TabsTrigger>
            <TabsTrigger value="prescrire" className="inline-flex items-center gap-1.5">
              <Pill className="h-4 w-4" />Prescrire
            </TabsTrigger>
            <TabsTrigger value="fiche" className="inline-flex items-center gap-1.5">
              <FileText className="h-4 w-4" />Fiche de traitement
            </TabsTrigger>
          </TabsList>

          <TabsContent value="executer" className="mt-4">
            <SurveillanceTraitements key={reloadKey} patientId={patientId} hospitalisationId={hospitalisationId} />
          </TabsContent>

          <TabsContent value="chronologie" className="mt-4">
            <TimelineTraitements key={`timeline-${reloadKey}`} patientId={patientId} hospitalisationId={hospitalisationId} />
          </TabsContent>

          <TabsContent value="fiche" className="mt-4">
            <PrescriptionList patientId={patientId} hospitalisationId={hospitalisationId} refreshKey={reloadKey} />
            <FicheTraitement key={`fiche-${reloadKey}`} patientId={patientId} hospitalisationId={hospitalisationId} />
          </TabsContent>

          <TabsContent value="prescrire" className="mt-4">
            <TraitementPrescriptionForm
              patientId={patientId}
              hospitalisationId={hospitalisationId}
              onSaved={() => {
                onSaved?.();
                setReloadKey((k) => k + 1);
                setTab("executer");
              }}
              onCancel={onClose}
            />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
