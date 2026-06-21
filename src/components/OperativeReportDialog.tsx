import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Save, Download, Printer, Trash2 } from "lucide-react";
import { downloadOperativeReport, printOperativeReport, type OperativeReport } from "@/lib/operative-report-pdf";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";

type Props = {
  open: boolean;
  onClose: (changed?: boolean) => void;
  interventionId: string;
  patientId: string;
  defaults?: {
    procedure_type?: string | null;
    surgeon?: string | null;
    assistants?: string | null;
    anesthetist?: string | null;
    preoperative_diagnosis?: string | null;
    postoperative_diagnosis?: string | null;
    date_operatoire?: string | null;
    operative_description?: string | null;
    complications?: string | null;
    postoperative_instructions?: string | null;
    indication?: string | null;
  };
};

const empty = {
  report_date: new Date().toISOString().slice(0, 10),
  surgeon: "", assistants: "", anesthetist: "",
  preoperative_diagnosis: "", postoperative_diagnosis: "",
  indication: "", procedure_type: "",
  operative_description: "", incidents: "", complications: "",
  specimens: "", drains: "",
  postoperative_instructions: "", conclusion: "", signature: "",
};

export function OperativeReportDialog({ open, onClose, interventionId, patientId, defaults }: Props) {
  const ask = useSoftDeleteCtx();
  const [existingId, setExistingId] = useState<string | null>(null);
  const [f, setF] = useState({ ...empty });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    (async () => {
      const { data } = await supabase
        .from("operative_reports")
        .select("*")
        .eq("intervention_id", interventionId)
        .maybeSingle();
      if (data) {
        setExistingId(data.id);
        setF({
          report_date: data.report_date,
          surgeon: data.surgeon ?? "",
          assistants: data.assistants ?? "",
          anesthetist: data.anesthetist ?? "",
          preoperative_diagnosis: data.preoperative_diagnosis ?? "",
          postoperative_diagnosis: data.postoperative_diagnosis ?? "",
          indication: data.indication ?? "",
          procedure_type: data.procedure_type ?? "",
          operative_description: data.operative_description ?? "",
          incidents: data.incidents ?? "",
          complications: data.complications ?? "",
          specimens: data.specimens ?? "",
          drains: data.drains ?? "",
          postoperative_instructions: data.postoperative_instructions ?? "",
          conclusion: data.conclusion ?? "",
          signature: data.signature ?? "",
        });
      } else {
        setExistingId(null);
        setF({
          ...empty,
          report_date: defaults?.date_operatoire || empty.report_date,
          procedure_type: defaults?.procedure_type ?? "",
          surgeon: defaults?.surgeon ?? "",
          assistants: defaults?.assistants ?? "",
          anesthetist: defaults?.anesthetist ?? "",
          preoperative_diagnosis: defaults?.preoperative_diagnosis ?? "",
          postoperative_diagnosis: defaults?.postoperative_diagnosis ?? "",
          indication: defaults?.indication ?? "",
          operative_description: defaults?.operative_description ?? "",
          complications: defaults?.complications ?? "",
          postoperative_instructions: defaults?.postoperative_instructions ?? "",
        });
      }
      setLoading(false);
    })();
  }, [open, interventionId, defaults]);

  const buildReport = (): OperativeReport => ({
    id: existingId ?? "draft",
    intervention_id: interventionId,
    patient_id: patientId,
    ...f,
  });

  const save = async (): Promise<string | null> => {
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const payload = {
      intervention_id: interventionId,
      patient_id: patientId,
      report_date: f.report_date,
      surgeon: f.surgeon || null,
      assistants: f.assistants || null,
      anesthetist: f.anesthetist || null,
      preoperative_diagnosis: f.preoperative_diagnosis || null,
      postoperative_diagnosis: f.postoperative_diagnosis || null,
      indication: f.indication || null,
      procedure_type: f.procedure_type || null,
      operative_description: f.operative_description || null,
      incidents: f.incidents || null,
      complications: f.complications || null,
      specimens: f.specimens || null,
      drains: f.drains || null,
      postoperative_instructions: f.postoperative_instructions || null,
      conclusion: f.conclusion || null,
      signature: f.signature || null,
    };
    let id = existingId;
    let error;
    if (existingId) {
      ({ error } = await supabase.from("operative_reports").update(payload).eq("id", existingId));
    } else {
      const res = await supabase.from("operative_reports").insert({ ...payload, created_by: u.user?.id }).select("id").single();
      error = res.error;
      if (res.data) { id = res.data.id; setExistingId(id); }
    }
    setSaving(false);
    if (error) { toast.error(error.message); return null; }
    toast.success("Compte rendu opératoire enregistré");
    return id;
  };

  const onSave = async () => { const id = await save(); if (id) onClose(true); };
  const onPrint = async () => { await save(); await printOperativeReport(buildReport()); };
  const onDownload = async () => { await save(); await downloadOperativeReport(buildReport()); };
  const onDelete = async () => {
    if (!existingId) return;
    if (!confirm("Supprimer ce compte rendu opératoire ?")) return;
    const { error } = await supabase.from("operative_reports").delete().eq("id", existingId);
    if (error) return toast.error(error.message);
    toast.success("CRO supprimé"); onClose(true);
  };

  const T = ({ label, value, onChange, rows = 2, full = false }: { label: string; value: string; onChange: (v: string) => void; rows?: number; full?: boolean }) => (
    <label className={`block ${full ? "md:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium">{label}</span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
    </label>
  );
  const I = ({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
    </label>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{existingId ? "Modifier le compte rendu opératoire" : "Nouveau compte rendu opératoire"}</DialogTitle>
        </DialogHeader>
        {loading ? <div className="py-10 text-center text-sm text-muted-foreground">Chargement…</div> : (
          <div className="grid gap-3 md:grid-cols-2">
            <I label="Date du CRO" type="date" value={f.report_date} onChange={(v) => setF({ ...f, report_date: v })} />
            <I label="Type d'intervention" value={f.procedure_type} onChange={(v) => setF({ ...f, procedure_type: v })} />
            <I label="Chirurgien" value={f.surgeon} onChange={(v) => setF({ ...f, surgeon: v })} />
            <I label="Aides opératoires" value={f.assistants} onChange={(v) => setF({ ...f, assistants: v })} />
            <I label="Anesthésiste" value={f.anesthetist} onChange={(v) => setF({ ...f, anesthetist: v })} />
            <I label="Signature (nom)" value={f.signature} onChange={(v) => setF({ ...f, signature: v })} />
            <T label="Diagnostic préopératoire" value={f.preoperative_diagnosis} onChange={(v) => setF({ ...f, preoperative_diagnosis: v })} />
            <T label="Diagnostic postopératoire" value={f.postoperative_diagnosis} onChange={(v) => setF({ ...f, postoperative_diagnosis: v })} />
            <T label="Indication opératoire" value={f.indication} onChange={(v) => setF({ ...f, indication: v })} full />
            <T label="Description opératoire détaillée" value={f.operative_description} onChange={(v) => setF({ ...f, operative_description: v })} rows={6} full />
            <T label="Incidents peropératoires" value={f.incidents} onChange={(v) => setF({ ...f, incidents: v })} />
            <T label="Complications" value={f.complications} onChange={(v) => setF({ ...f, complications: v })} />
            <T label="Prélèvements" value={f.specimens} onChange={(v) => setF({ ...f, specimens: v })} />
            <T label="Drainages" value={f.drains} onChange={(v) => setF({ ...f, drains: v })} />
            <T label="Consignes post-opératoires" value={f.postoperative_instructions} onChange={(v) => setF({ ...f, postoperative_instructions: v })} rows={3} full />
            <T label="Conclusion" value={f.conclusion} onChange={(v) => setF({ ...f, conclusion: v })} rows={2} full />
          </div>
        )}
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div>
            {existingId && (
              <button onClick={onDelete} className="inline-flex items-center gap-2 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />Supprimer</button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => onClose(false)} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Fermer</button>
            <button onClick={onSave} disabled={saving} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer</button>
            <button onClick={onPrint} disabled={saving} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
            <button onClick={onDownload} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger PDF</button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
