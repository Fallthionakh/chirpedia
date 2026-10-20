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
  installation: "", abord: "", exploration: "", gestes: "", spo: "",
  prelevement_bacterio: false, prelevement_bacterio_details: "",
  prelevement_anapath: false, prelevement_anapath_details: "",
};
type Form = typeof empty;

type SectionKey = "installation" | "abord" | "exploration" | "gestes" | "spo";
export const SHORTCUTS: Record<SectionKey, string[]> = {
  installation: ["Décubitus dorsal (DD)", "Table ordinaire (TO)", "AG + IOT", "Sonde urinaire (SU)", "Asepsie et mise en place des champs stériles"],
  abord: ["Incision de Mac Burney", "Incision transversale PAM", "Laparotomie médiane", "Open-cœlioscopie"],
  exploration: ["Épanchement péritonéal", "Pas de diverticule de Meckel"],
  gestes: ["Hémostase soigneuse", "Toilette péritonéale au SSI", "Drainage", "Fermeture plan par plan"],
  spo: ["ATG", "ATB", "À jeun", "Besoins de base", "Surveillance des constantes"],
};

export function OperativeReportDialog({ open, onClose, interventionId, patientId, defaults }: Props) {
  const ask = useSoftDeleteCtx();
  const [existingId, setExistingId] = useState<string | null>(null);
  const [f, setF] = useState<Form>({ ...empty });
  const [patient, setPatient] = useState<{ prenom: string; nom: string; numero_dossier: string; date_naissance: string | null; tranche_age: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    (async () => {
      const [{ data }, { data: p }, { data: iv }] = await Promise.all([
        supabase.from("operative_reports").select("*").eq("intervention_id", interventionId).is("deleted_at", null).maybeSingle(),
        supabase.from("patients").select("prenom,nom,numero_dossier,date_naissance,tranche_age").eq("id", patientId).maybeSingle(),
        supabase.from("interventions").select("date_operatoire,type_intervention,chirurgien,aide_operatoire,anesthesiste,diagnostic_preop,diagnostic_postop,compte_rendu,complications,observation_postop").eq("id", interventionId).maybeSingle(),
      ]);
      setPatient(p ?? null);
      const d = { ...defaults };
      if (iv) {
        d.date_operatoire ??= iv.date_operatoire; d.procedure_type ??= iv.type_intervention; d.surgeon ??= iv.chirurgien;
        d.assistants ??= iv.aide_operatoire; d.anesthetist ??= iv.anesthesiste; d.preoperative_diagnosis ??= iv.diagnostic_preop;
        d.postoperative_diagnosis ??= iv.diagnostic_postop; d.operative_description ??= iv.compte_rendu;
        d.complications ??= iv.complications; d.postoperative_instructions ??= iv.observation_postop;
      }
      if (data) {
        setExistingId(data.id);
        const s = (v: string | null | undefined) => v ?? "";
        setF({
          report_date: data.report_date,
          surgeon: s(data.surgeon || d.surgeon), assistants: s(data.assistants || d.assistants), anesthetist: s(data.anesthetist || d.anesthetist),
          preoperative_diagnosis: s(data.preoperative_diagnosis || d.preoperative_diagnosis), postoperative_diagnosis: s(data.postoperative_diagnosis || d.postoperative_diagnosis),
          indication: s(data.indication), procedure_type: s(data.procedure_type || d.procedure_type),
          operative_description: s(data.operative_description), incidents: s(data.incidents), complications: s(data.complications || d.complications),
          specimens: s(data.specimens), drains: s(data.drains),
          postoperative_instructions: s(data.postoperative_instructions), conclusion: s(data.conclusion), signature: s(data.signature || data.surgeon || d.surgeon),
          installation: s(data.installation), abord: s(data.abord), exploration: s(data.exploration), gestes: s(data.gestes), spo: s(data.spo || data.postoperative_instructions),
          prelevement_bacterio: !!data.prelevement_bacterio, prelevement_bacterio_details: s(data.prelevement_bacterio_details),
          prelevement_anapath: !!data.prelevement_anapath, prelevement_anapath_details: s(data.prelevement_anapath_details),
        });
      } else {
        setExistingId(null);
        setF({
          ...empty,
          report_date: d.date_operatoire || empty.report_date,
          procedure_type: d.procedure_type ?? "", surgeon: d.surgeon ?? "", assistants: d.assistants ?? "",
          anesthetist: d.anesthetist ?? "", preoperative_diagnosis: d.preoperative_diagnosis ?? "",
          postoperative_diagnosis: d.postoperative_diagnosis ?? "", indication: d.indication ?? "",
          gestes: d.operative_description ?? "", complications: d.complications ?? "",
          spo: d.postoperative_instructions ?? "", signature: d.surgeon ?? "",
        });
      }
      setLoading(false);
    })();
  }, [open, interventionId, patientId, defaults]);

  const buildReport = (id?: string | null): OperativeReport => ({ id: id ?? existingId ?? "draft", intervention_id: interventionId, patient_id: patientId, ...f });

  const save = async (): Promise<string | null> => {
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const n = (v: string) => v.trim() || null;
    const payload = {
      intervention_id: interventionId, patient_id: patientId, report_date: f.report_date,
      surgeon: n(f.surgeon), assistants: n(f.assistants), anesthetist: n(f.anesthetist),
      preoperative_diagnosis: n(f.preoperative_diagnosis), postoperative_diagnosis: n(f.postoperative_diagnosis),
      indication: n(f.indication), procedure_type: n(f.procedure_type),
      operative_description: n(f.operative_description), incidents: n(f.incidents), complications: n(f.complications),
      specimens: n(f.specimens), drains: n(f.drains),
      postoperative_instructions: n(f.postoperative_instructions), conclusion: n(f.conclusion), signature: n(f.signature),
      installation: n(f.installation), abord: n(f.abord), exploration: n(f.exploration), gestes: n(f.gestes), spo: n(f.spo),
      prelevement_bacterio: f.prelevement_bacterio, prelevement_bacterio_details: n(f.prelevement_bacterio_details),
      prelevement_anapath: f.prelevement_anapath, prelevement_anapath_details: n(f.prelevement_anapath_details),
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
    if (!error) {
      // Garder l'intervention synchronisée avec le CRO (même affichage partout)
      await supabase.from("interventions").update({
        date_operatoire: f.report_date, type_intervention: n(f.procedure_type), chirurgien: n(f.surgeon),
        aide_operatoire: n(f.assistants), anesthesiste: n(f.anesthetist), diagnostic_preop: n(f.preoperative_diagnosis),
        diagnostic_postop: n(f.postoperative_diagnosis), complications: n(f.complications),
      }).eq("id", interventionId);
    }
    setSaving(false);
    if (error) { toast.error(error.message); return null; }
    toast.success("Compte rendu opératoire enregistré");
    return id;
  };

  const onSave = async () => { const id = await save(); if (id) onClose(true); };
  const onPrint = async () => { const id = await save(); if (id) await printOperativeReport(buildReport(id)); };
  const onDownload = async () => { const id = await save(); if (id) await downloadOperativeReport(buildReport(id)); };
  const onDelete = () => {
    if (!existingId) return;
    ask("operative_reports", existingId, { label: "Compte rendu opératoire", onDone: () => onClose(true) });
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const addShortcut = (k: keyof typeof SHORTCUTS, txt: string) =>
    setF((p) => { const cur = (p[k] as string).trim(); return { ...p, [k]: cur ? `${cur}${/[.;,]$/.test(cur) ? "" : ","} ${txt}` : txt }; });

  const inputCls = "w-full rounded-md border bg-background px-3 py-2 text-sm";
  const field = (label: string, k: keyof Form, type = "text") => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium">{label}</span>
      <input type={type} value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} className={inputCls} />
    </label>
  );
  const area = (label: string, k: keyof Form, rows = 2, full = false) => (
    <label className={`block ${full ? "md:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium">{label}</span>
      <textarea value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} rows={rows} className={inputCls} />
    </label>
  );
  const section = (n: number, title: string, k: keyof typeof SHORTCUTS) => (
    <div className="md:col-span-2 rounded-lg border bg-muted/30 p-3">
      <div className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary">{n}. {title}</div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {SHORTCUTS[k].map((s) => (
          <button key={s} type="button" onClick={() => addShortcut(k, s)} className="rounded-full border bg-card px-2.5 py-0.5 text-xs hover:bg-accent">+ {s}</button>
        ))}
      </div>
      <textarea value={f[k] as string} onChange={(e) => set(k, e.target.value as never)} rows={4} className={inputCls} />
    </div>
  );
  const age = (() => {
    if (!patient?.date_naissance) return patient?.tranche_age ?? "—";
    const d = new Date(patient.date_naissance), now = new Date();
    const mois = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
    return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
  })();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{existingId ? "Modifier le compte rendu opératoire" : "Nouveau compte rendu opératoire"}</DialogTitle>
        </DialogHeader>
        {loading ? <div className="py-10 text-center text-sm text-muted-foreground">Chargement…</div> : (
          <div className="grid gap-3 md:grid-cols-2">
            {patient && (
              <div className="md:col-span-2 grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 text-sm sm:grid-cols-4">
                <div><div className="text-xs text-muted-foreground">Nom</div><div className="font-medium">{patient.nom}</div></div>
                <div><div className="text-xs text-muted-foreground">Prénoms</div><div className="font-medium">{patient.prenom}</div></div>
                <div><div className="text-xs text-muted-foreground">Âge</div><div className="font-medium">{age}</div></div>
                <div><div className="text-xs text-muted-foreground">N° dossier</div><div className="font-medium">{patient.numero_dossier}</div></div>
              </div>
            )}
            {field("Date opératoire", "report_date", "date")}
            {field("Type d'intervention", "procedure_type")}
            {field("Opérateur(s)", "surgeon")}
            {field("Aides opératoires", "assistants")}
            {field("Anesthésiste", "anesthetist")}
            {field("Signature de l'opérateur", "signature")}
            {area("Diagnostic", "preoperative_diagnosis")}
            {area("Diagnostic postopératoire", "postoperative_diagnosis")}
            {area("Indication opératoire", "indication", 2, true)}
            {section(1, "Installation", "installation")}
            {section(2, "Voie d'abord", "abord")}
            {section(3, "Exploration peropératoire", "exploration")}
            {section(4, "Gestes opératoires", "gestes")}
            {section(5, "Suites post-opératoires (SPO)", "spo")}
            <div className="md:col-span-2 grid gap-3 rounded-lg border-2 border-primary/30 p-3 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="h-4 w-4" checked={f.prelevement_bacterio} onChange={(e) => set("prelevement_bacterio", e.target.checked)} />
                  Pus / liquide en bactériologie
                </label>
                {f.prelevement_bacterio && <input placeholder="Précisions" value={f.prelevement_bacterio_details} onChange={(e) => set("prelevement_bacterio_details", e.target.value)} className={`${inputCls} mt-2`} />}
              </div>
              <div>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="h-4 w-4" checked={f.prelevement_anapath} onChange={(e) => set("prelevement_anapath", e.target.checked)} />
                  Pièce en anatomopathologie
                </label>
                {f.prelevement_anapath && <input placeholder="Précisions" value={f.prelevement_anapath_details} onChange={(e) => set("prelevement_anapath_details", e.target.value)} className={`${inputCls} mt-2`} />}
              </div>
            </div>
            {area("Incidents peropératoires", "incidents")}
            {area("Complications", "complications")}
            {f.operative_description && area("Description opératoire (ancien format)", "operative_description", 4, true)}
            {area("Conclusion", "conclusion", 2, true)}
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
