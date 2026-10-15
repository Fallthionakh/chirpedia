import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Download, Printer, Save, X } from "lucide-react";
import { toast } from "sonner";
import {
  downloadSpecialtyPrescription,
  printSpecialtyPrescription,
  type SpecialtyKind,
  type SpecialtyPrescription,
  KIND_TITLES,
} from "@/lib/specialty-prescription-pdf";

export const PLATRE_SEGMENTS = ["Membre supérieur", "Membre inférieur"];
export const PLATRE_TYPES_SUP = [
  "Mayo clinic",
  "Blount",
  "Attelle BABP",
  "Attelle manchette",
  "BABP circulaire",
  "Manchette circulaire",
  "Gantelet plâtrée",
  "Syndactylie",
];
export const PLATRE_TYPES_INF = [
  "Attelle cruro-pédieuse",
  "Attelle botte",
  "Plâtre cruro-pédieux circulaire",
  "Plâtre pelvi-pédieux 90/90",
  "Botte plâtrée",
  "Syndactylie",
  "Plâtre pelvi-pédieux en semi-flexion",
];
// kept for backward compatibility
export const PLATRE_TYPES = [...PLATRE_TYPES_SUP, ...PLATRE_TYPES_INF];
export const PLATRE_INTERV_TYPES = ["Réalisation", "Réfection", "Ablation", "Renforcement", "Libération"];
export const KINE_TYPES = [
  "Mobilisation passive",
  "Mobilisation active",
  "Rééducation post-opératoire",
  "Renforcement musculaire",
  "Rééducation respiratoire",
  "Massothérapie",
];
export const DILATATION_TYPES = ["Œsophagienne", "Anale", "Urétrale", "Autre"];

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  patientId: string;
  patientLabel: string;
  diagnostic?: string | null;
  indication?: string | null;
  kind: SpecialtyKind;
  prescriptionId?: string;
  consultationId?: string;
  hospitalisationId?: string;
  vpaId?: string;
};

const blank = (kind: SpecialtyKind, patientId: string, diagnostic?: string | null, indication?: string | null): SpecialtyPrescription => ({
  patient_id: patientId,
  kind,
  diagnostic: diagnostic ?? null,
  indication: indication ?? null,
  segment: null,
  type_prescription: null,
  intervention_type: null,
  sessions_count: null,
  frequency: null,
  site: null,
  instructions: null,
  observations: null,
  prescription_date: new Date().toISOString().slice(0, 10),
  realization_date: null,
  prescribing_doctor: null,
});

export function SpecialtyPrescriptionDialog({
  open, onClose, onSaved, patientId, patientLabel, diagnostic, indication,
  kind, prescriptionId, consultationId, hospitalisationId, vpaId,
}: Props) {
  const [p, setP] = useState<SpecialtyPrescription>(() => blank(kind, patientId, diagnostic, indication));
  const [saving, setSaving] = useState(false);

  const [diagnosticPrefilled, setDiagnosticPrefilled] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (prescriptionId) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.from("specialty_prescriptions") as any).select("*").eq("id", prescriptionId).maybeSingle().then(({ data }: { data: SpecialtyPrescription | null }) => {
        if (data) setP(data);
      });
    } else {
      setP(blank(kind, patientId, diagnostic, indication));
      setDiagnosticPrefilled(false);
      // Fallback : dernier diagnostic principal du patient si non fourni
      if (!diagnostic) {
        (async () => {
          const { data: lastC } = await supabase
            .from("consultations")
            .select("diagnostic_principal")
            .eq("patient_id", patientId)
            .is("deleted_at", null)
            .not("diagnostic_principal", "is", null)
            .order("date_consultation", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (lastC?.diagnostic_principal) {
            setP((prev) => (prev.diagnostic ? prev : { ...prev, diagnostic: lastC.diagnostic_principal }));
            setDiagnosticPrefilled(true);
          }
        })();
      }
    }
  }, [open, prescriptionId, kind, patientId, diagnostic, indication]);


  const [extraPlatreTypes, setExtraPlatreTypes] = useState<string[]>([]);
  const [newPlatreType, setNewPlatreType] = useState("");

  // Régions anatomiques (kine)
  const [regions, setRegions] = useState<string[]>([]);
  const [regionQ, setRegionQ] = useState("");
  const [regionOpen, setRegionOpen] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || kind !== "kine") return;
    (async () => {
      const { data } = await supabase.from("regions_anatomiques").select("nom").order("nom");
      setRegions((data ?? []).map((d: { nom: string }) => d.nom));
    })();
  }, [open, kind]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (regionRef.current && !regionRef.current.contains(e.target as Node)) setRegionOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const selectedRegions = useMemo(
    () => (p.segment ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    [p.segment],
  );
  const filteredRegions = useMemo(() => {
    const q = regionQ.trim().toLowerCase();
    const base = q ? regions.filter((r) => r.toLowerCase().includes(q)) : regions;
    return base.filter((r) => !selectedRegions.includes(r));
  }, [regions, regionQ, selectedRegions]);
  const canAddRegion = !!regionQ.trim() && !regions.some((r) => r.toLowerCase() === regionQ.trim().toLowerCase());

  const toggleRegion = (nom: string) => {
    const next = selectedRegions.includes(nom)
      ? selectedRegions.filter((r) => r !== nom)
      : [...selectedRegions, nom];
    set("segment", next.join(", ") || null);
  };
  const removeRegion = (nom: string) => set("segment", selectedRegions.filter((r) => r !== nom).join(", ") || null);
  const addRegion = async () => {
    const nom = regionQ.trim();
    if (!nom) return;
    if (!regions.some((r) => r.toLowerCase() === nom.toLowerCase())) {
      const { error } = await supabase.from("regions_anatomiques").insert({ nom });
      if (error && !error.message.includes("duplicate")) return toast.error(error.message);
      setRegions((rs) => [...rs, nom].sort((a, b) => a.localeCompare(b)));
    }
    if (!selectedRegions.includes(nom)) set("segment", [...selectedRegions, nom].join(", "));
    setRegionQ("");
    setRegionOpen(false);
  };

  const set = <K extends keyof SpecialtyPrescription>(k: K, v: SpecialtyPrescription[K]) => setP((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const payload = {
        ...p,
        consultation_id: consultationId ?? p.consultation_id ?? null,
        hospitalisation_id: hospitalisationId ?? p.hospitalisation_id ?? null,
        ...(vpaId ? { vpa_id: vpaId } : {}),
        created_by: u.user?.id,
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const table = supabase.from("specialty_prescriptions") as any;
      const { data, error } = prescriptionId
        ? await table.update(payload).eq("id", prescriptionId).select().single()
        : await table.insert(payload).select().single();
      if (error) throw error;
      setP(data as SpecialtyPrescription);
      toast.success("Prescription enregistrée");
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const platreTypeOptions = (p.segment === "Membre supérieur" ? PLATRE_TYPES_SUP : PLATRE_TYPES_INF);
  const typeOptions = kind === "platre"
    ? [...platreTypeOptions, ...extraPlatreTypes]
    : kind === "kine" ? KINE_TYPES : DILATATION_TYPES;
  const typeLabel = kind === "platre" ? "Type de plâtre" : kind === "kine" ? "Type de kinésithérapie" : "Type de dilatation";

  const addPlatreType = () => {
    const t = newPlatreType.trim();
    if (!t) return;
    if (!extraPlatreTypes.includes(t) && !platreTypeOptions.includes(t)) {
      setExtraPlatreTypes((x) => [...x, t]);
    }
    set("type_prescription", t);
    setNewPlatreType("");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{KIND_TITLES[kind]} — {patientLabel}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          {kind === "kine" && (
            <Field label="Date de prescription" full>
              <input type="date" value={p.prescription_date} onChange={(e) => set("prescription_date", e.target.value)} className={INPUT} />
            </Field>
          )}

          <Field label="Diagnostic">
            <input value={p.diagnostic ?? ""} onChange={(e) => { set("diagnostic", e.target.value); setDiagnosticPrefilled(false); }} className={INPUT} />
            {diagnosticPrefilled && <span className="mt-1 block text-xs text-muted-foreground">Pré-rempli depuis la dernière consultation</span>}
          </Field>

          <Field label="Médecin prescripteur"><input value={p.prescribing_doctor ?? ""} onChange={(e) => set("prescribing_doctor", e.target.value)} className={INPUT} /></Field>

          {kind !== "kine" && (
            <Field label="Indication" full><textarea rows={2} value={p.indication ?? ""} onChange={(e) => set("indication", e.target.value)} className={INPUT} /></Field>
          )}

          {kind === "platre" && (
            <>
              <Field label="Segment concerné">
                <select value={p.segment ?? ""} onChange={(e) => set("segment", e.target.value || null)} className={INPUT}>
                  <option value="">—</option>{PLATRE_SEGMENTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label={typeLabel}>
                <select value={p.type_prescription ?? ""} onChange={(e) => set("type_prescription", e.target.value || null)} className={INPUT}>
                  <option value="">—</option>{typeOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Ajouter un nouveau type de plâtre" full>
                <div className="flex gap-2">
                  <input
                    value={newPlatreType}
                    onChange={(e) => setNewPlatreType(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addPlatreType(); } }}
                    placeholder="Nom du nouveau type de plâtre…"
                    className={INPUT}
                  />
                  <button type="button" onClick={addPlatreType} className="shrink-0 rounded-md border bg-card px-3 text-sm hover:bg-accent">Ajouter</button>
                </div>
              </Field>
              <Field label="Type d'intervention">
                <select value={p.intervention_type ?? ""} onChange={(e) => set("intervention_type", e.target.value || null)} className={INPUT}>
                  <option value="">—</option>{PLATRE_INTERV_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
            </>
          )}

          {kind === "kine" && (
            <>
              <Field label={typeLabel}>
                <select value={p.type_prescription ?? ""} onChange={(e) => set("type_prescription", e.target.value || null)} className={INPUT}>
                  <option value="">—</option>{typeOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Région anatomique" full>
                <div ref={regionRef}>
                  {selectedRegions.length > 0 && (
                    <div className="mb-1.5 flex flex-wrap gap-1">
                      {selectedRegions.map((r) => (
                        <span key={r} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                          {r}
                          <button type="button" onClick={() => removeRegion(r)} className="hover:text-destructive"><X className="h-3 w-3" /></button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="rounded-md border bg-background">
                    <input
                      value={regionQ}
                      onChange={(e) => { setRegionQ(e.target.value); setRegionOpen(true); }}
                      onFocus={() => setRegionOpen(true)}
                      onKeyDown={(e) => { if (e.key === "Enter" && canAddRegion) { e.preventDefault(); void addRegion(); } }}
                      placeholder="Rechercher ou ajouter une région…"
                      className="w-full bg-transparent px-3 py-2 text-sm outline-none"
                    />
                    {regionOpen && (
                      <div className="max-h-48 overflow-y-auto border-t">
                        {filteredRegions.map((r) => (
                          <button type="button" key={r} onClick={() => { toggleRegion(r); setRegionQ(""); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-accent">{r}</button>
                        ))}
                        {filteredRegions.length === 0 && !canAddRegion && <div className="px-3 py-2 text-xs text-muted-foreground">Aucun résultat.</div>}
                        {canAddRegion && <button type="button" onClick={() => void addRegion()} className="block w-full px-3 py-2 text-left text-sm text-primary hover:bg-accent">+ Ajouter « {regionQ.trim()} »</button>}
                      </div>
                    )}
                  </div>
                </div>
              </Field>
              <Field label="Nombre de séances"><input type="number" min={0} value={p.sessions_count ?? ""} onChange={(e) => set("sessions_count", e.target.value ? Number(e.target.value) : null)} className={INPUT} /></Field>
              <Field label="Fréquence"><input value={p.frequency ?? ""} onChange={(e) => set("frequency", e.target.value)} placeholder="ex : 3 séances / semaine" className={INPUT} /></Field>
            </>
          )}

          {kind === "dilatation" && (
            <>
              <Field label={typeLabel}>
                <select value={p.type_prescription ?? ""} onChange={(e) => set("type_prescription", e.target.value || null)} className={INPUT}>
                  <option value="">—</option>{typeOptions.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Site"><input value={p.site ?? ""} onChange={(e) => set("site", e.target.value)} className={INPUT} /></Field>
              <Field label="Nombre de séances"><input type="number" min={0} value={p.sessions_count ?? ""} onChange={(e) => set("sessions_count", e.target.value ? Number(e.target.value) : null)} className={INPUT} /></Field>
              <Field label="Fréquence"><input value={p.frequency ?? ""} onChange={(e) => set("frequency", e.target.value)} className={INPUT} /></Field>
            </>
          )}

          {kind !== "kine" && (
            <>
              <Field label="Date de prescription"><input type="date" value={p.prescription_date} onChange={(e) => set("prescription_date", e.target.value)} className={INPUT} /></Field>
              <Field label="Date de réalisation"><input type="date" value={p.realization_date ?? ""} onChange={(e) => set("realization_date", e.target.value || null)} className={INPUT} /></Field>
            </>
          )}

          <Field label="Consignes" full><textarea rows={3} value={p.instructions ?? ""} onChange={(e) => set("instructions", e.target.value)} className={INPUT} /></Field>
          {kind !== "kine" && (
            <Field label="Observations" full><textarea rows={2} value={p.observations ?? ""} onChange={(e) => set("observations", e.target.value)} className={INPUT} /></Field>
          )}
        </div>


        <DialogFooter className="flex-wrap gap-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer</button>
          <button onClick={() => printSpecialtyPrescription(p)} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={() => downloadSpecialtyPrescription(p)} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger PDF</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const INPUT = "w-full rounded-md border bg-background px-3 py-2 text-sm";
function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium">{label}</span>
      {children}
    </label>
  );
}
