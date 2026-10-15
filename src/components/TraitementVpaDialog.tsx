import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Pill, ClipboardList } from "lucide-react";
import { TraitementPrescriptionForm } from "@/components/TraitementDialog";
import { SurveillanceTraitements } from "@/components/SurveillanceTraitements";
import { PrescriptionList } from "@/components/PrescriptionList";

type Props = {
  open: boolean;
  onClose: () => void;
  patientId: string;
  vpaId?: string;
  patientLabel?: string;
  onSaved?: () => void;
};

export function TraitementVpaDialog({ open, onClose, patientId, patientLabel, vpaId, onSaved }: Props) {
  const [tab, setTab] = useState<"executer" | "prescrire">("executer");
  const [reloadKey, setReloadKey] = useState(0);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Traitements{patientLabel ? ` — ${patientLabel}` : ""} (VPA)</DialogTitle>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as "executer" | "prescrire")} className="mt-2">
          <TabsList>
            <TabsTrigger value="executer" className="inline-flex items-center gap-1.5">
              <ClipboardList className="h-4 w-4" />Exécuter
            </TabsTrigger>
            <TabsTrigger value="prescrire" className="inline-flex items-center gap-1.5">
              <Pill className="h-4 w-4" />Prescrire
            </TabsTrigger>
          </TabsList>

          <TabsContent value="executer" className="mt-4">
            <PrescriptionList patientId={patientId} vpaId={vpaId} refreshKey={reloadKey} />
            <SurveillanceTraitements key={reloadKey} patientId={patientId} hospitalisationId={null} />
          </TabsContent>

          <TabsContent value="prescrire" className="mt-4">
            <TraitementPrescriptionForm
              patientId={patientId}
              vpaId={vpaId}
              hospitalisationId={null}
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
