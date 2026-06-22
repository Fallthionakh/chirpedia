import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Download, Printer, Save, Plus } from "lucide-react";
import { toast } from "sonner";
import { generatePrescriptionPdf } from "@/lib/prescriptions-pdf";
import { downloadOperativeReport, printOperativeReport, type OperativeReport } from "@/lib/operative-report-pdf";
import { SpecialtyPrescriptionDialog } from "@/components/SpecialtyPrescriptionDialog";
import type { SpecialtyKind } from "@/lib/specialty-prescription-pdf";

type Examen = { id: string; nom: string; categorie: "laboratoire" | "imagerie" };
type Tab = "laboratoire" | "imagerie" | "vpa";
type CroRow = OperativeReport & { intervention?: { date_operatoire: string; type_intervention: string | null; chirurgien: string | null } | null };

export function PrescriptionDialog({
  open,
  onClose,
  patientId,
  patientLabel,
  diagnosticPrincipal,
  motif,
  consultationId,
  hospitalisationId,
}: {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel: string;
  diagnosticPrincipal: string | null;
  motif?: string | null;
  consultationId?: string;
  hospitalisationId?: string;
}) {
  const [type, setType] = useState<Tab>("laboratoire");
  const [catalogue, setCatalogue] = useState<Examen[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [custom, setCustom] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  // VPA fields
  const [numeroVpa, setNumeroVpa] = useState("");
  const [dateVpa, setDateVpa] = useState(new Date().toISOString().slice(0, 10));
  const [decisionVpa, setDecisionVpa] = useState<"apte" | "non_apte" | "encours">("encours");
  const [anesthesisteVpa, setAnesthesisteVpa] = useState("");

  const [specialty, setSpecialty] = useState<SpecialtyKind | null>(null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data } = await supabase.from("catalogue_examens").select("id,nom,categorie").eq("actif", true).order("nom");
      setCatalogue((data ?? []) as Examen[]);
      const { data: croData } = await supabase
        .from("operative_reports")
        .select("*, intervention:interventions(date_operatoire,type_intervention,chirurgien)")
        .eq("patient_id", patientId)
        .order("report_date", { ascending: false });
      setCros((croData ?? []) as unknown as CroRow[]);
    })();
  }, [open, patientId]);

  const list = useMemo(
    () => catalogue.filter((e) => type !== "vpa" && e.categorie === type),
    [catalogue, type]
  );
  const examensFinals = useMemo(() => {
    const names = list.filter((e) => selected.has(e.id)).map((e) => e.nom);
    return [...names, ...extras];
  }, [list, selected, extras]);

  const toggle = (id: string) => {
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const ajouterCustom = async () => {
    const nom = custom.trim();
    if (!nom || type === "vpa") return;
    const { data, error } = await supabase.from("catalogue_examens").insert({ nom, categorie: type }).select("id,nom,categorie").single();
    if (error && !error.message.includes("duplicate")) {
      setExtras((x) => [...x, nom]); setCustom(""); return;
    }
    if (data) {
      setCatalogue((c) => [...c, data as Examen]);
      setSelected((s) => { const n = new Set(s); n.add(data.id); return n; });
    } else {
      setExtras((x) => [...x, nom]);
    }
    setCustom("");
  };

  const reset = () => { setSelected(new Set()); setExtras([]); setCustom(""); setNotes(""); };

  const buildPdf = () => generatePrescriptionPdf({
    patientId,
    type,
    examens: examensFinals,
    diagnosticPrincipal,
    notes: notes || null,
    date: type === "vpa" ? dateVpa : date,
    vpa: type === "vpa" ? { numero: numeroVpa || null, date: dateVpa || null, decision: decisionVpa } : null,
  });

  const enregistrer = async () => {
    if (type !== "vpa" && examensFinals.length === 0) return toast.error("Sélectionnez au moins un examen");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("prescriptions").insert({
        patient_id: patientId,
        consultation_id: consultationId ?? null,
        hospitalisation_id: hospitalisationId ?? null,
        type,
        date_prescription: type === "vpa" ? dateVpa : date,
        diagnostic_principal: diagnosticPrincipal,
        examens: type === "vpa" ? [] : examensFinals,
        notes: notes || null,
        numero_vpa: type === "vpa" ? (numeroVpa.trim() || null) : null,
        date_vpa: type === "vpa" ? (dateVpa || null) : null,
        decision_vpa: type === "vpa" ? decisionVpa : null,
        created_by: u.user?.id,
      });
      if (error) throw error;
      toast.success(type === "vpa" ? "VPA enregistrée" : "Prescription enregistrée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setSaving(false); }
  };

  const telecharger = async () => {
    const doc = await buildPdf();
    doc.save(`${type}_${type === "vpa" ? dateVpa : date}.pdf`);
  };

  const imprimer = async () => {
    const doc = await buildPdf();
    doc.autoPrint();
    const url = doc.output("bloburl");
    window.open(url, "_blank");
  };

  const tabs: { v: Tab; label: string }[] = [
    { v: "laboratoire", label: "Laboratoire" },
    { v: "imagerie", label: "Imagerie" },
    { v: "vpa", label: "VPA" },
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {type === "vpa" ? `Visite pré-anesthésique — ${patientLabel}` : `Prescrire des examens — ${patientLabel}`}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b">
            {tabs.map((t) => (
              <button key={t.v} onClick={() => { setType(t.v); reset(); }} className={`border-b-2 px-3 py-2 text-sm font-medium ${type === t.v ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t.label}</button>
            ))}
            {type !== "vpa" && (
              <div className="ml-auto">
                <label className="flex items-center gap-2 text-xs">
                  Date : <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
                </label>
              </div>
            )}
          </div>

          {diagnosticPrincipal && type !== "vpa" && (
            <div className="rounded-md bg-secondary/40 px-3 py-2 text-sm"><b>Diagnostic principal :</b> {diagnosticPrincipal}</div>
          )}

          {type === "vpa" ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-1">
                <span className="mb-1 block text-xs font-medium">N° VPA</span>
                <input value={numeroVpa} onChange={(e) => setNumeroVpa(e.target.value)} placeholder="ex : VPA-2026-001" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Date VPA</span>
                <input type="date" value={dateVpa} onChange={(e) => setDateVpa(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Décision</span>
                <select value={decisionVpa} onChange={(e) => setDecisionVpa(e.target.value as "apte" | "non_apte")} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  <option value="apte">Apte</option>
                  <option value="non_apte">Non apte</option>
                </select>
              </label>
              <div className="sm:col-span-3">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Comptes rendus opératoires du patient</div>
                {cros.length === 0 ? (
                  <div className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">Aucun CRO enregistré pour ce patient.</div>
                ) : (
                  <ul className="space-y-1.5 rounded-md border bg-background/50 p-2">
                    {cros.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-card px-2 py-1.5 text-xs">
                        <div>
                          <span className="font-medium">{c.intervention ? new Date(c.intervention.date_operatoire).toLocaleDateString("fr-FR") : new Date(c.report_date).toLocaleDateString("fr-FR")}</span>
                          {" — "}{c.procedure_type || c.intervention?.type_intervention || "Intervention"}
                          {c.surgeon || c.intervention?.chirurgien ? <span className="text-muted-foreground"> · {c.surgeon || c.intervention?.chirurgien}</span> : null}
                        </div>
                        <div className="flex gap-1">
                          <button onClick={() => printOperativeReport(c)} className="inline-flex items-center gap-1 rounded border bg-card px-2 py-0.5 hover:bg-accent"><Printer className="h-3 w-3" />Imprimer</button>
                          <button onClick={() => downloadOperativeReport(c)} className="inline-flex items-center gap-1 rounded border bg-card px-2 py-0.5 hover:bg-accent"><Download className="h-3 w-3" />PDF</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto rounded-md border p-3">
                {list.map((e) => (
                  <label key={e.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} />
                    {e.nom}
                  </label>
                ))}
                {list.length === 0 && <div className="col-span-2 text-center text-sm text-muted-foreground">Catalogue vide.</div>}
              </div>

              {extras.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {extras.map((x) => (
                    <span key={x} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">+ {x}</span>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Ajouter un examen non listé…" className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
                <button onClick={ajouterCustom} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Plus className="h-4 w-4" />Ajouter</button>
              </div>
            </>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-medium">{type === "vpa" ? "Observations / Conclusion" : "Renseignements cliniques / Notes"}</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>

          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-secondary/30 px-3 py-2 text-xs">
            <span className="font-medium">Autres prescriptions :</span>
            <button onClick={() => setSpecialty("platre")} className="rounded border bg-card px-2 py-1 hover:bg-accent">+ Plâtre</button>
            <button onClick={() => setSpecialty("kine")} className="rounded border bg-card px-2 py-1 hover:bg-accent">+ Kinésithérapie</button>
            <button onClick={() => setSpecialty("dilatation")} className="rounded border bg-card px-2 py-1 hover:bg-accent">+ Dilatations</button>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          <button onClick={enregistrer} disabled={saving} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer</button>
          <button onClick={imprimer} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={telecharger} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger PDF</button>
        </DialogFooter>
      </DialogContent>
      {specialty && (
        <SpecialtyPrescriptionDialog
          open={true}
          onClose={() => setSpecialty(null)}
          patientId={patientId}
          patientLabel={patientLabel}
          diagnostic={diagnosticPrincipal}
          indication={motif ?? null}
          kind={specialty}
          consultationId={consultationId}
          hospitalisationId={hospitalisationId}
        />
      )}
    </Dialog>
  );
}
