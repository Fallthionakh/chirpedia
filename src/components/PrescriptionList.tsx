import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { SpecialtyPrescriptionDialog } from "@/components/SpecialtyPrescriptionDialog";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { TREATMENT_PDF_SELECT, type TreatmentRow, printPdf } from "@/lib/ordonnance-sortie-pdf";
import { generateOrdonnancePdf } from "@/lib/ordonnance-pdf";
import { prescriptionLines } from "@/lib/prescription-lines";
import { generatePrescriptionPdf, type PrescriptionPdfInput } from "@/lib/prescriptions-pdf";
import { generateSpecialtyPrescriptionPdf, KIND_TITLES, type SpecialtyPrescription } from "@/lib/specialty-prescription-pdf";
import { FileText, Pencil, Printer, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Exam = { id: string; type: string; date_prescription: string; examens: string[]; notes: string | null; diagnostic_principal: string | null; prescripteur_nom: string | null };
type Item = { id: string; table: "traitements" | "prescriptions" | "specialty_prescriptions"; date: string; label: string; lines: string[]; treatment?: TreatmentRow; exam?: Exam; specialty?: SpecialtyPrescription };
type Props = { patientId: string; patientLabel?: string; consultationId?: string; hospitalisationId?: string; vpaId?: string; refreshKey?: number; readOnly?: boolean };

export function PrescriptionList({ patientId, patientLabel = "", consultationId, hospitalisationId, vpaId, refreshKey, readOnly = false }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Item | null>(null);
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const ask = useSoftDeleteCtx();
  const { user } = useAuth();
  const { can } = useRoles(user?.id);
  const writable = !readOnly && can("prescriptions.write");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      let tq = supabase.from("traitements").select(TREATMENT_PDF_SELECT).eq("patient_id", patientId).is("deleted_at", null);
      let eq = supabase.from("prescriptions").select("id,type,date_prescription,examens,notes,diagnostic_principal,prescripteur_nom").eq("patient_id", patientId).is("deleted_at", null);
      let sq = supabase.from("specialty_prescriptions").select("*").eq("patient_id", patientId).is("deleted_at", null);
      // Explicit origins only: do not infer a VPA from the patient or date.
      if (vpaId) { tq = tq.eq("vpa_id", vpaId); eq = eq.eq("vpa_id", vpaId); sq = sq.eq("vpa_id", vpaId); }
      else if (consultationId) { tq = tq.eq("consultation_id", consultationId); eq = eq.eq("consultation_id", consultationId); sq = sq.eq("consultation_id", consultationId); }
      else if (hospitalisationId) { tq = tq.eq("hospitalisation_id", hospitalisationId); eq = eq.eq("hospitalisation_id", hospitalisationId); sq = sq.eq("hospitalisation_id", hospitalisationId); }
      const [t, e, s] = await Promise.all([tq.order("created_at"), eq.order("date_prescription"), sq.order("prescription_date")]);
      if (t.error || e.error || s.error) throw t.error || e.error || s.error;
      const treatments = (t.data ?? []) as unknown as TreatmentRow[];
      setItems([
        ...treatments.map((r): Item => ({ id: r.id, table: "traitements", date: r.created_at, label: "Ordonnance", lines: prescriptionLines(r), treatment: r })),
        ...(e.data ?? []).map((r): Item => ({ id: r.id, table: "prescriptions", date: r.date_prescription, label: r.type === "vpa" ? "Demande VPA" : r.type === "imagerie" ? "Imagerie" : "Laboratoire", lines: [...r.examens, ...(r.notes ? [r.notes] : [])], exam: r })),
        ...(s.data ?? []).map((r): Item => ({ id: r.id, table: "specialty_prescriptions", date: r.prescription_date, label: KIND_TITLES[r.kind as SpecialtyPrescription["kind"]] || r.kind, lines: [r.type_prescription, r.segment, r.instructions].filter((x): x is string => !!x), specialty: r as SpecialtyPrescription })),
      ].sort((a, b) => b.date.localeCompare(a.date)));
    } catch (e) { setError(e instanceof Error ? e.message : "Impossible de charger les prescriptions"); }
    finally { setLoading(false); }
  }, [patientId, consultationId, hospitalisationId, vpaId]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const open = (item: Item) => { setSelected(item); setLines(item.lines); setEditing(false); };
  const save = async () => {
    if (!selected || !writable) return;
    setBusy(true);
    try {
      if (selected.treatment) {
        const patch = { prescription_lines: lines, medicament: lines[0]?.split("\n")[0] || selected.treatment.medicament };
        const { error } = await supabase.from("traitements").update(patch).eq("id", selected.id).is("deleted_at", null).select("id").single();
        if (error) throw error;
      } else if (selected.exam && selected.exam.type !== "vpa") {
        const { error } = await supabase.from("prescriptions").update({ examens: (lines[0] ?? "").split("\n").map((x) => x.trim()).filter(Boolean), notes: lines[1] || null }).eq("id", selected.id).is("deleted_at", null).select("id").single();
        if (error) throw error;
      }
      toast.success("Prescription modifiée"); setSelected(null); await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Modification impossible"); }
    finally { setBusy(false); }
  };
  const pdf = async (item: Item, mode: "print" | "download") => {
    try {
      const group = item.treatment?.ordonnance_id;
      const treatments = group ? items.filter((x) => x.treatment?.ordonnance_id === group).map((x) => x.treatment).filter((x): x is TreatmentRow => !!x).sort((a,b) => a.created_at.localeCompare(b.created_at)) : item.treatment ? [item.treatment] : [];
      const doc = item.treatment ? await generateOrdonnancePdf({ patientId, treatments, prescripteur: item.treatment.prescripteur_nom, date: item.date })
        : item.specialty ? await generateSpecialtyPrescriptionPdf(item.specialty)
        : item.exam ? await generatePrescriptionPdf({ patientId, type: item.exam.type as PrescriptionPdfInput["type"], examens: item.exam.examens, notes: item.exam.notes, diagnosticPrincipal: item.exam.diagnostic_principal, date: item.date }) : null;
      if (!doc) return;
      if (mode === "print") printPdf(doc); else doc.save("prescription.pdf");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Export impossible"); }
  };
  const filtered = items.filter((r) => search.toLocaleLowerCase().split(/[;\s]+/).filter(Boolean).every((term) => `${r.label} ${r.lines.join(" ")} ${r.date}`.toLocaleLowerCase().includes(term)));
  return <section className="space-y-3 border-t py-5">
    <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 font-semibold"><FileText className="h-4 w-4 text-primary" />Prescriptions enregistrées</h3>{writable && <Button variant="outline" onClick={() => setCreating(true)}><FileText />Prescrire</Button>}</div>
    <input aria-label="Rechercher une prescription" placeholder="Rechercher une prescription…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
    {loading ? <p className="text-sm text-muted-foreground">Chargement…</p> : error ? <div role="alert" className="text-sm text-destructive">{error}<Button variant="outline" onClick={() => void load()}>Réessayer</Button></div> : <div className="divide-y">
      {filtered.length === 0 && <p className="py-4 text-sm text-muted-foreground">Aucune prescription.</p>}
      {filtered.map((item) => <Button key={`${item.table}-${item.id}`} variant="ghost" className="h-auto w-full justify-start gap-4 rounded-none py-3 text-left" onClick={() => open(item)}><span className="shrink-0 text-xs text-muted-foreground">{new Date(item.date).toLocaleDateString("fr-FR")}</span><span className="min-w-0 whitespace-normal"><span className="block text-xs text-primary">{item.label}</span>{item.lines[0] || "Prescription"}</span></Button>)}
    </div>}
    {selected && !(editing && selected.specialty) && <Dialog open onOpenChange={(o) => !o && setSelected(null)}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>{selected.label}</DialogTitle></DialogHeader>
      {editing ? <div className="space-y-3">{lines.map((line, index) => <label key={index} className="block text-sm">{selected.exam ? index === 0 ? "Examens (un par ligne)" : "Notes" : `Texte de l’ordonnance · ligne ${index + 1}`}<textarea value={line} onChange={(e) => setLines((current) => current.map((x, i) => i === index ? e.target.value : x))} rows={3} className="mt-1 w-full rounded-md border bg-background p-2" /></label>)}</div> : <div className="space-y-3 whitespace-pre-wrap text-sm">{selected.lines.map((line,i) => <p key={i} className={i === 0 ? "font-semibold" : ""}>{line}</p>)}</div>}
      <DialogFooter className="flex-wrap gap-2"><Button variant="outline" onClick={() => setSelected(null)}>Fermer</Button>{editing ? <Button disabled={busy} onClick={() => void save()}>Enregistrer</Button> : <>
        {writable && selected.exam?.type !== "vpa" && <Button variant="outline" onClick={() => { setEditing(true); if (selected.exam) setLines([selected.exam.examens.join("\n"), selected.exam.notes ?? ""]); }}><Pencil />Modifier</Button>}
        {writable && <Button variant="outline" onClick={() => ask(selected.table, selected.id, { label: selected.lines[0] || selected.label, onDone: () => { setSelected(null); void load(); } })}><Trash2 />Supprimer</Button>}
        <Button variant="outline" onClick={() => void pdf(selected, "download")}><Download />Télécharger PDF</Button><Button onClick={() => void pdf(selected, "print")}><Printer />Imprimer</Button>
      </>}</DialogFooter></DialogContent></Dialog>}
    {selected?.specialty && editing && <SpecialtyPrescriptionDialog open patientId={patientId} patientLabel={patientLabel} prescriptionId={selected.id} kind={selected.specialty.kind} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); void load(); }} />}
    {creating && <PrescriptionDialog open patientId={patientId} patientLabel={patientLabel} diagnosticPrincipal={null} consultationId={consultationId} hospitalisationId={hospitalisationId} vpaId={vpaId} defaultTab="ordonnance" onClose={() => { setCreating(false); void load(); }} />}
  </section>;
}