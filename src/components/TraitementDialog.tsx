import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Activity, Calculator, Clock3, Droplets, FlaskConical, Plus, Stethoscope, Trash2 } from "lucide-react";
import {
  buildTreatmentSchedule,
  formatTreatmentDate,
  MAX_SCHEDULE_OCCURRENCES,
  type FrequencyUnit,
  type InfusionAdditive,
  type OralRelay,
} from "@/lib/treatment-schedule";

type Option = { id: string; libelle: string };
type Props = {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel?: string;
  consultationId?: string | null;
  hospitalisationId?: string | null;
  onSaved?: () => void;
};
type Unite = "minute" | "heure" | "jour";
type PrescriptionType = "medicament" | "perfusion" | "acte";

const MEDICINES = [
  { value: "Ceftriaxone", label: "Ceftriaxone injectable", dose: 50, min: 50, max: 200, doses: 1 },
  { value: "Amoxicilline–acide clavulanique", label: "Amoxicilline–acide clavulanique injectable", dose: 80, min: 80, max: 80, doses: 3 },
  { value: "Gentamicine", label: "Gentamicine injectable", dose: 3, min: 3, max: 5, doses: 1 },
  { value: "Paracétamol", label: "Paracétamol injectable", dose: null, min: null, max: null, doses: 1 },
] as const;

function nowLocal() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

export function TraitementDialog({ open, onClose, patientId, patientLabel, consultationId, hospitalisationId, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader><DialogTitle>Prescrire un traitement{patientLabel ? ` — ${patientLabel}` : ""}</DialogTitle></DialogHeader>
        <TraitementPrescriptionForm patientId={patientId} consultationId={consultationId} hospitalisationId={hospitalisationId} onSaved={() => { onSaved?.(); onClose(); }} onCancel={onClose} />
      </DialogContent>
    </Dialog>
  );
}

export function TraitementPrescriptionForm({ patientId, consultationId, hospitalisationId, onSaved, onCancel, submitLabel = "Prescrire", instructionsTag }: {
  patientId: string;
  consultationId?: string | null;
  hospitalisationId?: string | null;
  onSaved?: () => void;
  onCancel?: () => void;
  submitLabel?: string;
  instructionsTag?: string;
}) {
  const [tab, setTab] = useState<PrescriptionType>("medicament");
  const [formes, setFormes] = useState<Option[]>([]);
  const [voies, setVoies] = useState<Option[]>([]);
  const [actes, setActes] = useState<Option[]>([]);
  const [saving, setSaving] = useState(false);
  const [medicinePreset, setMedicinePreset] = useState("");
  const [medicine, setMedicine] = useState("");
  const [formId, setFormId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [weight, setWeight] = useState("");
  const [dosePerKg, setDosePerKg] = useState("");
  const [doseValue, setDoseValue] = useState("");
  const [doseUnit, setDoseUnit] = useState("mg");
  const [dailyDoses, setDailyDoses] = useState("1");
  const [frequencyValue, setFrequencyValue] = useState("1");
  const [frequencyUnit, setFrequencyUnit] = useState<FrequencyUnit>("jour");
  const [startAt, setStartAt] = useState(nowLocal());
  const [durationDays, setDurationDays] = useState("1");
  const [delayValue, setDelayValue] = useState("30");
  const [delayUnit, setDelayUnit] = useState<Unite>("minute");
  const [notes, setNotes] = useState("");
  const [relayEnabled, setRelayEnabled] = useState(false);
  const [relay, setRelay] = useState<OralRelay>({ medicine: "", dosage: "", frequencyValue: 1, frequencyUnit: "jour", durationDays: 1 });
  const [infusionType, setInfusionType] = useState("Sérum glucosé 5 %");
  const [infusionVolume, setInfusionVolume] = useState("500");
  const [infusionDuration, setInfusionDuration] = useState("360");
  const [infusionFlow, setInfusionFlow] = useState("");
  const [additives, setAdditives] = useState<InfusionAdditive[]>([]);
  const [newAdditive, setNewAdditive] = useState({ product: "", amount: "", unit: "g" });
  const [actId, setActId] = useState("");

  useEffect(() => {
    void (async () => {
      const [{ data: f }, { data: v }, { data: a }] = await Promise.all([
        supabase.from("formes_pharmaceutiques").select("id,libelle").order("libelle"),
        supabase.from("voies_administration").select("id,libelle").order("libelle"),
        supabase.from("actes_infirmiers").select("id,libelle").order("libelle"),
      ]);
      setFormes((f ?? []) as Option[]); setVoies((v ?? []) as Option[]); setActes((a ?? []) as Option[]);
    })();
  }, []);

  const selectedPreset = MEDICINES.find((item) => item.value === medicinePreset);
  const calculatedDose = Number(weight) > 0 && Number(dosePerKg) > 0 ? Number(weight) * Number(dosePerKg) : null;
  const effectiveDose = Number(doseValue) > 0 ? Number(doseValue) : calculatedDose;
  const schedule = useMemo(() => buildTreatmentSchedule(startAt, Number(frequencyValue), frequencyUnit, Number(dailyDoses), Number(durationDays)), [startAt, frequencyValue, frequencyUnit, dailyDoses, durationDays]);

  const choosePreset = (value: string) => {
    setMedicinePreset(value);
    const preset = MEDICINES.find((item) => item.value === value);
    if (!preset) return;
    setMedicine(preset.label); setDosePerKg(preset.dose ? String(preset.dose) : ""); setDoseValue(""); setDailyDoses(String(preset.doses));
    setFrequencyUnit("jour"); setFrequencyValue("1");
  };

  const addAdditive = () => {
    const amount = Number(newAdditive.amount);
    if (!newAdditive.product.trim() || amount <= 0) return toast.error("Renseignez le produit et une quantité valide");
    setAdditives((current) => [...current, { product: newAdditive.product.trim(), amount, unit: newAdditive.unit }]);
    setNewAdditive({ product: "", amount: "", unit: "g" });
  };

  const validate = () => {
    if (!startAt || Number(durationDays) <= 0) throw new Error("Renseignez le début et une durée valide");
    if (schedule.length === 0) throw new Error("La fréquence ne permet pas de créer les prises");
    if (schedule.length >= MAX_SCHEDULE_OCCURRENCES) throw new Error("Le calendrier dépasse 500 administrations. Réduisez la durée ou la fréquence.");
    if (tab === "acte" && !actId) throw new Error("Sélectionnez un acte");
    if (tab === "medicament") {
      if (!medicine.trim()) throw new Error("Renseignez le nom du médicament");
      if (!effectiveDose || effectiveDose <= 0) throw new Error("Renseignez un dosage valide");
      if (dosePerKg && Number(weight) <= 0) throw new Error("Renseignez le poids actuel du patient");
      if (selectedPreset && selectedPreset.min !== null && selectedPreset.max !== null && dosePerKg && (Number(dosePerKg) < selectedPreset.min || Number(dosePerKg) > selectedPreset.max)) throw new Error(`La dose doit être comprise entre ${selectedPreset.min} et ${selectedPreset.max} mg/kg`);
    }
    if (tab === "perfusion" && (!infusionType.trim() || Number(infusionVolume) <= 0 || Number(infusionDuration) <= 0 || Number(infusionFlow) <= 0)) throw new Error("Complétez le sérum, son volume, sa durée et son débit");
    if (relayEnabled && (!relay.medicine.trim() || !relay.dosage.trim() || relay.frequencyValue <= 0 || relay.durationDays <= 0)) throw new Error("Complétez toutes les informations du relais oral");
  };

  const save = async () => {
    setSaving(true);
    try {
      validate();
      const { data: userData } = await supabase.auth.getUser();
      const common = {
        patient_id: patientId, consultation_id: consultationId ?? null, hospitalisation_id: hospitalisationId ?? null,
        debut_at: new Date(startAt).toISOString(), duree_jours: Number(durationDays), retard_valeur: Number(delayValue) || 30,
        retard_unite: delayUnit, frequence_valeur: Number(frequencyValue), frequence_unite: frequencyUnit,
        frequence_heures: frequencyUnit === "heure" ? Number(frequencyValue) : frequencyUnit === "jour" ? 24 / Number(dailyDoses) : Number(frequencyValue) / 60,
        nombre_prises: Number(dailyDoses), instructions: [instructionsTag, notes.trim()].filter(Boolean).join(" — ") || null, cree_par: userData.user?.id,
      };
      const payload = tab === "acte" ? { ...common, type: "acte", acte_id: actId }
        : tab === "perfusion" ? { ...common, type: "perfusion", medicament: infusionType.trim(), dosage_valeur: Number(infusionVolume), dosage_unite: "ml", perfusion_volume_ml: Number(infusionVolume), perfusion_duree_minutes: Number(infusionDuration), perfusion_debit_gouttes_min: Number(infusionFlow), perfusion_ajouts: additives, posologie: `${infusionVolume} ml sur ${infusionDuration} min · ${infusionFlow} gouttes/min` }
        : { ...common, type: "medicament", medicament: medicine.trim(), forme_id: formId || null, voie_id: routeId || null, dosage_valeur: effectiveDose, dosage_unite: doseUnit, poids_prescription: weight ? Number(weight) : null, dose_par_kg: dosePerKg ? Number(dosePerKg) : null, dose_calculee: calculatedDose, posologie: `${effectiveDose} ${doseUnit} par prise · ${dailyDoses} prise(s)/jour`, relais_oral: relayEnabled ? relay : null, relais_statut: relayEnabled ? "planifie" : "aucun" };
      const { data: treatment, error } = await supabase.from("traitements").insert(payload as never).select("id").single();
      if (error) throw error;
      const { error: scheduleError } = await supabase.from("traitement_executions").insert(schedule.map((scheduledAt) => ({ traitement_id: treatment.id, scheduled_at: scheduledAt })));
      if (scheduleError) throw scheduleError;
      toast.success(`${schedule.length} administration${schedule.length > 1 ? "s" : ""} planifiée${schedule.length > 1 ? "s" : ""}`);
      onSaved?.();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erreur lors de la prescription"); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2 rounded-md border bg-secondary/40 p-1">
        <TypeButton active={tab === "medicament"} onClick={() => setTab("medicament")} icon={<Activity />} label="Médicament" />
        <TypeButton active={tab === "perfusion"} onClick={() => setTab("perfusion")} icon={<Droplets />} label="Perfusion" />
        <TypeButton active={tab === "acte"} onClick={() => setTab("acte")} icon={<Stethoscope />} label="Acte infirmier" />
      </div>

      {tab === "medicament" && <div className="space-y-4">
        <section className="space-y-3"><SectionTitle icon={<FlaskConical />} title="Médicament et dosage" />
          <div className="grid gap-3 md:grid-cols-2">
            <SelectField label="Molécule proposée" value={medicinePreset} onChange={choosePreset} options={MEDICINES.map((item) => ({ id: item.value, libelle: item.label }))} empty="Autre médicament" />
            <TextField label="Nom du médicament *" value={medicine} onChange={setMedicine} placeholder="Nom et présentation" />
            <TextField label="Poids actuel (kg)" value={weight} onChange={setWeight} type="number" step="0.1" placeholder="Obligatoire pour mg/kg" />
            <div className="grid grid-cols-2 gap-2"><TextField label="Dose (mg/kg)" value={dosePerKg} onChange={setDosePerKg} type="number" step="0.1" /><TextField label="Dose par prise" value={doseValue || (calculatedDose ? String(Math.round(calculatedDose * 100) / 100) : "")} onChange={setDoseValue} type="number" step="0.01" /></div>
            <SelectField label="Unité" value={doseUnit} onChange={setDoseUnit} options={["mg", "g", "ml", "UI", "comprimé"].map((v) => ({ id: v, libelle: v }))} />
            <div className="grid grid-cols-2 gap-2"><SelectField label="Forme" value={formId} onChange={setFormId} options={formes} /><SelectField label="Voie" value={routeId} onChange={setRouteId} options={voies} /></div>
          </div>
          {calculatedDose && <div className="flex items-center gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"><Calculator className="h-5 w-5 text-primary" /><div><b>Dose calculée : {Math.round(calculatedDose * 100) / 100} {doseUnit} par prise</b><div className="text-muted-foreground">À confirmer ou ajuster avant prescription.</div></div></div>}
        </section>
        <label className="flex items-center gap-2 rounded-md border p-3 text-sm"><input type="checkbox" checked={relayEnabled} onChange={(e) => setRelayEnabled(e.target.checked)} />Préparer un relais oral (per-os) en fin de traitement</label>
        {relayEnabled && <RelayFields value={relay} onChange={setRelay} />}
      </div>}

      {tab === "perfusion" && <section className="space-y-3"><SectionTitle icon={<Droplets />} title="Sérum glucosé et composition" />
        <div className="grid gap-3 md:grid-cols-2"><TextField label="Type de sérum *" value={infusionType} onChange={setInfusionType} /><TextField label="Volume (ml) *" value={infusionVolume} onChange={setInfusionVolume} type="number" /><TextField label="Durée (minutes) *" value={infusionDuration} onChange={setInfusionDuration} type="number" /><TextField label="Débit (gouttes/minute) *" value={infusionFlow} onChange={setInfusionFlow} type="number" step="0.1" /></div>
        <div className="rounded-md border p-3"><div className="mb-2 text-sm font-semibold">Produits ajoutés</div>{additives.map((item, index) => <div key={`${item.product}-${index}`} className="mb-2 flex items-center justify-between rounded bg-secondary/50 px-3 py-2 text-sm"><span>{item.product} · {item.amount} {item.unit}</span><Button type="button" variant="ghost" size="icon" onClick={() => setAdditives((current) => current.filter((_, i) => i !== index))} aria-label="Retirer"><Trash2 /></Button></div>)}
          <div className="grid gap-2 sm:grid-cols-[1fr_8rem_7rem_auto]"><TextField label="Produit" value={newAdditive.product} onChange={(value) => setNewAdditive({ ...newAdditive, product: value })} placeholder="NaCl, KCl, calcium…" /><TextField label="Quantité" value={newAdditive.amount} onChange={(value) => setNewAdditive({ ...newAdditive, amount: value })} type="number" step="0.01" /><SelectField label="Unité" value={newAdditive.unit} onChange={(value) => setNewAdditive({ ...newAdditive, unit: value })} options={["g", "mg", "ml", "cc"].map((v) => ({ id: v, libelle: v }))} /><Button type="button" variant="outline" className="self-end" onClick={addAdditive}><Plus />Ajouter</Button></div>
        </div>
      </section>}

      {tab === "acte" && <section className="space-y-3"><SectionTitle icon={<Stethoscope />} title="Acte infirmier" /><SelectField label="Acte *" value={actId} onChange={setActId} options={actes} /></section>}

      <section className="space-y-3 border-t pt-4"><SectionTitle icon={<Clock3 />} title="Rythme et calendrier" />
        <div className="grid gap-3 md:grid-cols-4"><TextField label="Nombre de prises" value={dailyDoses} onChange={setDailyDoses} type="number" /><TextField label="Fréquence" value={frequencyValue} onChange={setFrequencyValue} type="number" step="0.1" /><SelectField label="Unité de fréquence" value={frequencyUnit} onChange={(v) => setFrequencyUnit(v as FrequencyUnit)} options={[{ id: "jour", libelle: "par jour" }, { id: "heure", libelle: "toutes les heures" }, { id: "minute", libelle: "toutes les minutes" }]} /><TextField label="Durée (jours)" value={durationDays} onChange={setDurationDays} type="number" /></div>
        <div className="grid gap-3 md:grid-cols-2"><TextField label="Date et heure de début" value={startAt} onChange={setStartAt} type="datetime-local" /><div className="grid grid-cols-2 gap-2"><TextField label="Alerte après" value={delayValue} onChange={setDelayValue} type="number" /><SelectField label="Unité" value={delayUnit} onChange={(v) => setDelayUnit(v as Unite)} options={["minute", "heure", "jour"].map((v) => ({ id: v, libelle: v }))} /></div></div>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Instructions / observations</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <div className="rounded-md border bg-secondary/30 p-3"><div className="text-sm font-semibold">Aperçu · {schedule.length} administration{schedule.length > 1 ? "s" : ""}</div><div className="mt-2 flex flex-wrap gap-2">{schedule.slice(0, 8).map((date) => <span key={date} className="rounded-full border bg-background px-2.5 py-1 text-xs">{formatTreatmentDate(date)}</span>)}{schedule.length > 8 && <span className="px-2 py-1 text-xs text-muted-foreground">+ {schedule.length - 8} autres</span>}</div></div>
      </section>
      <DialogFooter>{onCancel && <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>}<Button type="button" onClick={save} disabled={saving}><Plus />{saving ? "Enregistrement…" : submitLabel}</Button></DialogFooter>
    </div>
  );
}

function RelayFields({ value, onChange }: { value: OralRelay; onChange: (value: OralRelay) => void }) {
  return <div className="grid gap-3 rounded-md border border-primary/25 bg-primary/5 p-3 md:grid-cols-2"><TextField label="Médicament per-os *" value={value.medicine} onChange={(medicine) => onChange({ ...value, medicine })} /><TextField label="Posologie *" value={value.dosage} onChange={(dosage) => onChange({ ...value, dosage })} placeholder="Ex. 250 mg par prise" /><TextField label="Fréquence" value={String(value.frequencyValue)} onChange={(v) => onChange({ ...value, frequencyValue: Number(v) })} type="number" /><SelectField label="Unité" value={value.frequencyUnit} onChange={(v) => onChange({ ...value, frequencyUnit: v as FrequencyUnit })} options={[{ id: "jour", libelle: "fois par jour" }, { id: "heure", libelle: "toutes les heures" }, { id: "minute", libelle: "toutes les minutes" }]} /><TextField label="Durée (jours)" value={String(value.durationDays)} onChange={(v) => onChange({ ...value, durationDays: Number(v) })} type="number" /></div>;
}
function TypeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) { return <Button type="button" variant={active ? "default" : "ghost"} onClick={onClick} className="w-full">{icon}{label}</Button>; }
function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) { return <h3 className="flex items-center gap-2 text-sm font-semibold text-primary">{icon}{title}</h3>; }
function TextField({ label, value, onChange, type = "text", step, placeholder }: { label: string; value: string; onChange: (value: string) => void; type?: string; step?: string; placeholder?: string }) { return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} min={type === "number" ? 0 : undefined} step={step} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>; }
function SelectField({ label, value, onChange, options, empty }: { label: string; value: string; onChange: (value: string) => void; options: Option[]; empty?: string }) { return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm"><option value="">{empty ?? "—"}</option>{options.map((option) => <option key={option.id} value={option.id}>{option.libelle}</option>)}</select></label>; }