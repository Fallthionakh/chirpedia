import { SearchableSelect } from "@/components/SearchableSelect";
import { SharedLabelSelect } from "@/components/SharedLabelSelect";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TherapeuticGuardPanel } from "@/components/TherapeuticGuardPanel";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Activity, Calculator, Clock3, Droplets, FileText, FlaskConical, ListPlus, Plus, Printer, Share2, Stethoscope, Trash2, UserRound } from "lucide-react";
import { CreatableSelect } from "@/components/CreatableSelect";
import { findSimilar } from "@/lib/similarity";
import { describeWeight, getLatestWeight } from "@/lib/patient-weight";
import { getCurrentUserName } from "@/lib/current-user";
import { fetchTreatmentsByIds, generateOrdonnancePdf } from "@/lib/ordonnance-pdf";
import { openPdf, printPdf, sharePdf } from "@/lib/ordonnance-sortie-pdf";

import {
  buildDailyTimeSchedule,
  formatTreatmentDate,
  MAX_SCHEDULE_OCCURRENCES,
  type FrequencyUnit,
  type InfusionAdditive,
  type OralRelay,
} from "@/lib/treatment-schedule";

import { buildGuidedSchedule, guidedDurationDays, guidedRhythmLabel, guidedRhythmSchema, rhythmUnitSchema, type RhythmUnit } from "@/lib/guided-rhythm";

const RHYTHM_UNITS = ["jour", "heure", "minute", "mois"].map((id) => ({ id, libelle: id }));

type Option = { id: string; libelle: string };
type Medicine = { id: string; nom: string; dose_min: number | null; dose_max: number | null; dose_norme: number | null; unite: string | null; prestation: string | null; prises_par_jour: number };
const MED_COLS = "id,nom,dose_min,dose_max,dose_norme,unite,prestation,prises_par_jour";
const PRESTATIONS = ["Injectable", "Per os", "Perfusion", "Topique", "Inhalation", "Rectale", "Acte infirmier"];
const DOSE_UNITS = ["mg/kg", "µg/kg", "g/kg", "ml/kg", "UI/kg", "mg", "g", "ml", "UI", "comprimé"];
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
type QueuedPrescription = { payload: Record<string, unknown>; schedule: string[]; summary: string; lines: string[] };
type EntryMode = "texte" | "guide";

function nowLocal() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function todayLocal() { return nowLocal().slice(0, 10); }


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

export function TraitementPrescriptionForm({ patientId, consultationId, hospitalisationId, vpaId, onSaved, onCancel, submitLabel = "Prescrire", instructionsTag, ordonnance = false }: {
  patientId: string;
  consultationId?: string | null;
  hospitalisationId?: string | null;
  vpaId?: string;
  onSaved?: () => void;
  onCancel?: () => void;
  submitLabel?: string;
  instructionsTag?: string;
  ordonnance?: boolean;
}) {
  const [tab, setTab] = useState<PrescriptionType>("medicament");
  const [entryMode, setEntryMode] = useState<EntryMode>("texte");
  const [formes, setFormes] = useState<Option[]>([]);
  const [voies, setVoies] = useState<Option[]>([]);
  const [actes, setActes] = useState<Option[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [saving, setSaving] = useState(false);
  const [queue, setQueue] = useState<QueuedPrescription[]>([]);
  const [prescriber, setPrescriber] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [medicinePreset, setMedicinePreset] = useState("");
  const [medicine, setMedicine] = useState("");
  const [formId, setFormId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [weight, setWeight] = useState("");
  const [weightHint, setWeightHint] = useState<string | null>(null);

  const [dosePerKg, setDosePerKg] = useState("");
  const [doseValue, setDoseValue] = useState("");
  const [doseUnit, setDoseUnit] = useState("mg");
  const [presentation, setPresentation] = useState("");
  const [quantiteAchat, setQuantiteAchat] = useState("");
  const [dailyDoses, setDailyDoses] = useState("1");
  const [frequencyValue, setFrequencyValue] = useState("1");
  const [frequencyUnit, setFrequencyUnit] = useState<RhythmUnit>("jour");
  const [startAt, setStartAt] = useState(nowLocal());
  const [durationDays, setDurationDays] = useState("1");
  const [durationUnit, setDurationUnit] = useState<RhythmUnit>("jour");
  const [delayValue, setDelayValue] = useState("30");
  const [delayUnit, setDelayUnit] = useState<Unite>("minute");
  const [notes, setNotes] = useState("");
  const [relayEnabled, setRelayEnabled] = useState(false);
  const [relay, setRelay] = useState<OralRelay>({ medicine: "", dosage: "", frequencyValue: 1, frequencyUnit: "jour", durationDays: 1 });
  const [infusionType, setInfusionType] = useState("Sérum glucosé 5 %");
  const [infusionVolume, setInfusionVolume] = useState("500");
  const [infusionDuration, setInfusionDuration] = useState("360");
  const [infusionFlow, setInfusionFlow] = useState("");
  // Durée saisie en heures ou en minutes ; stockée en minutes
  const [dureeValeur, setDureeValeur] = useState("6");
  const [dureeUnite, setDureeUnite] = useState<"h" | "min">("h");
  // Perfuseur : 20 gouttes/ml (standard) ou 60 microgouttes/ml (pédiatrique)
  const [facteurGouttes, setFacteurGouttes] = useState<20 | 60>(20);
  const [debitManuel, setDebitManuel] = useState(false);
  useEffect(() => {
    const v = Number(String(dureeValeur).replace(",", "."));
    setInfusionDuration(v > 0 ? String(Math.round(dureeUnite === "h" ? v * 60 : v)) : "");
  }, [dureeValeur, dureeUnite]);
  const debitCalcule = (() => {
    const vol = Number(infusionVolume), min = Number(infusionDuration);
    if (!(vol > 0) || !(min > 0)) return null;
    return Math.round((vol * facteurGouttes / min) * 10) / 10; // gouttes/min = volume (ml) × facteur ÷ durée (min)
  })();
  const debitMlH = Number(infusionVolume) > 0 && Number(infusionDuration) > 0 ? Math.round((Number(infusionVolume) / Number(infusionDuration)) * 600) / 10 : null;
  useEffect(() => {
    if (!debitManuel) setInfusionFlow(debitCalcule != null ? String(debitCalcule) : "");
  }, [debitCalcule, debitManuel]);
  const [additives, setAdditives] = useState<InfusionAdditive[]>([]);
  const [newAdditive, setNewAdditive] = useState({ product: "", amount: "", unit: "g" });
  const [actIds, setActIds] = useState<string[]>([]);
  const [textPrescription, setTextPrescription] = useState("");
  const [textStartDate, setTextStartDate] = useState(todayLocal());
  const [textDurationDays, setTextDurationDays] = useState("1");
  const [textTimes, setTextTimes] = useState<string[]>(["08:00"]);
  const [customTime, setCustomTime] = useState("");
  const [savedLines, setSavedLines] = useState<string[][]>([]);
  const [paramOpen, setParamOpen] = useState(false);
  const [param, setParam] = useState({ prestation: "", unite: "mg/kg", dose_min: "", dose_max: "", dose_norme: "", prises_par_jour: "1" });

  const loadReferences = useCallback(async () => {
    const [{ data: f }, { data: v }, { data: a }, { data: m }] = await Promise.all([
      supabase.from("formes_pharmaceutiques").select("id,libelle").order("libelle"),
      supabase.from("voies_administration").select("id,libelle").order("libelle"),
      supabase.from("actes_infirmiers").select("id,libelle").order("libelle"),
      supabase.from("medicaments_catalogue").select(MED_COLS).order("nom"),
    ]);
    setFormes((f ?? []) as Option[]); setVoies((v ?? []) as Option[]); setActes((a ?? []) as Option[]);
    setMedicines((m ?? []) as Medicine[]);
  }, []);

  useEffect(() => { void loadReferences(); }, [loadReferences]);

  // Report automatique du poids le plus récent du patient.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!patientId) return;
      const latest = await getLatestWeight(patientId);
      if (cancelled || !latest) return;
      setWeightHint(describeWeight(latest));
      setWeight((current) => (current ? current : String(latest.value)));
    })();
    return () => { cancelled = true; };
  }, [patientId]);

  // Pré-remplissage du prescripteur avec l'utilisateur connecté.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const name = await getCurrentUserName();
      if (!cancelled && name) setPrescriber((current) => current || name);
    })();
    return () => { cancelled = true; };
  }, []);


  // Création d'un élément de référence avec contrôle de ressemblance côté base.
  const createReference = async (table: "formes_pharmaceutiques" | "voies_administration" | "actes_infirmiers", libelle: string): Promise<string | null> => {
    const { data, error } = await supabase.from(table).insert({ libelle } as never).select("id,libelle").single();
    if (error) { toast.error(error.message); return null; }
    const created = data as unknown as Option;
    const setter = table === "formes_pharmaceutiques" ? setFormes : table === "voies_administration" ? setVoies : setActes;
    setter((current) => [...current, created].sort((x, y) => x.libelle.localeCompare(y.libelle)));
    toast.success("Ajouté à la liste");
    return created.id;
  };

  const createMedicine = async (nom: string): Promise<string | null> => {
    const { data, error } = await supabase.from("medicaments_catalogue").insert({ nom } as never).select(MED_COLS).single();
    if (error) { toast.error(error.message); return null; }
    const created = data as unknown as Medicine;
    setMedicines((current) => [...current, created].sort((x, y) => x.nom.localeCompare(y.nom)));
    setMedicine(created.nom);
    toast.success("Médicament ajouté à la liste");
    return created.id;
  };

  const selectedPreset = medicines.find((item) => item.id === medicinePreset);
  const calculatedDose = Number(weight) > 0 && Number(dosePerKg) > 0 ? Number(weight) * Number(dosePerKg) : null;
  const effectiveDose = Number(doseValue) > 0 ? Number(doseValue) : calculatedDose;
  const guidedRhythm = useMemo(() => ({ doses: Number(dailyDoses), interval: Number(frequencyValue), intervalUnit: frequencyUnit, duration: Number(durationDays), durationUnit }), [dailyDoses, frequencyValue, frequencyUnit, durationDays, durationUnit]);
  const schedule = useMemo(() => buildGuidedSchedule(startAt, guidedRhythm), [startAt, guidedRhythm]);
  // Les heures déjà passées du premier jour ne sont pas planifiées (sinon la prise serait immédiatement en retard).
  const textSchedule = useMemo(() => { const now = Date.now(); return buildDailyTimeSchedule(textStartDate, Number(textDurationDays), textTimes).filter((iso) => new Date(iso).getTime() >= now - 60_000); }, [textStartDate, textDurationDays, textTimes]);

  const toggleQuickTime = (time: string) => setTextTimes((current) => current.includes(time) ? current.filter((item) => item !== time) : [...current, time].sort());
  const addCustomTime = () => {
    if (!customTime) return;
    setTextTimes((current) => Array.from(new Set([...current, customTime])).sort());
    setCustomTime("");
  };

  const choosePreset = (value: string) => {
    setMedicinePreset(value);
    const preset = medicines.find((item) => item.id === value);
    if (!preset) return;
    setParam({ prestation: preset.prestation ?? "", unite: preset.unite ?? "mg/kg", dose_min: preset.dose_min != null ? String(preset.dose_min) : "", dose_max: preset.dose_max != null ? String(preset.dose_max) : "", dose_norme: preset.dose_norme != null ? String(preset.dose_norme) : "", prises_par_jour: String(preset.prises_par_jour || 1) });
    const def = preset.dose_norme ?? preset.dose_min;
    setMedicine(preset.nom); setDosePerKg(def != null ? String(def) : ""); setDoseValue(""); setDailyDoses(String(preset.prises_par_jour || 1));
    setFrequencyUnit("jour"); setFrequencyValue("1");
  };

  const saveParam = async () => {
    if (!medicinePreset) return;
    const num = (v: string) => (v.trim() === "" ? null : Number(v));
    const lo = num(param.dose_min), hi = num(param.dose_max), no = num(param.dose_norme);
    if (lo != null && hi != null && lo > hi) return toast.error("La valeur minimale dépasse la valeur maximale");
    if (no != null && ((lo != null && no < lo) || (hi != null && no > hi))) return toast.error("La norme doit être comprise entre le minimum et le maximum");
    const patch = { prestation: param.prestation.trim() || null, unite: param.unite || null, dose_min: lo, dose_max: hi, dose_norme: no, prises_par_jour: Math.max(1, Number(param.prises_par_jour) || 1) };
    const { data, error } = await supabase.from("medicaments_catalogue").update(patch as never).eq("id", medicinePreset).select(MED_COLS).single();
    if (error) return toast.error(error.message);
    const updated = data as unknown as Medicine;
    setMedicines((current) => current.map((m) => (m.id === updated.id ? updated : m)));
    if (no != null) setDosePerKg(String(no));
    setDailyDoses(String(updated.prises_par_jour));
    toast.success("Paramétrage de la spécialité enregistré");
    setParamOpen(false);
  };

  const addAdditive = () => {
    const amount = Number(newAdditive.amount);
    const product = newAdditive.product.trim();
    if (!product || amount <= 0) return toast.error("Renseignez le produit et une quantité valide");
    const similar = findSimilar(additives, (item) => item.product, product);
    setAdditives((current) => [...current, { product: similar ? similar.item.product : product, amount, unit: newAdditive.unit }]);
    setNewAdditive({ product: "", amount: "", unit: "g" });
  };

  const validate = () => {
    if (!prescriber.trim()) throw new Error("Renseignez le nom du prescripteur");
    if (!guidedRhythmSchema.safeParse(guidedRhythm).success) throw new Error("Renseignez 1 à 24 prises, un intervalle et une durée strictement positifs avec leurs unités");
    if (!startAt || !Number.isFinite(new Date(startAt).getTime())) throw new Error("Renseignez une date de début valide");
    if (guidedDurationDays(startAt, guidedRhythm) > 365) throw new Error("La durée ne doit pas dépasser 365 jours");
    if (schedule.length === 0) throw new Error("La fréquence ne permet pas de créer les prises");
    if (schedule.length >= MAX_SCHEDULE_OCCURRENCES) throw new Error("Le calendrier dépasse 500 administrations. Réduisez la durée ou la fréquence.");
    if (tab === "acte" && actIds.length === 0) throw new Error("Sélectionnez au moins un acte");
    if (tab === "medicament") {
      if (!medicine.trim()) throw new Error("Renseignez le nom du médicament");
      if (!effectiveDose || effectiveDose <= 0) throw new Error("Renseignez un dosage valide");
      if (dosePerKg && Number(weight) <= 0) throw new Error("Renseignez le poids actuel du patient");
      if (selectedPreset && selectedPreset.dose_min !== null && selectedPreset.dose_max !== null && dosePerKg && (Number(dosePerKg) < selectedPreset.dose_min || Number(dosePerKg) > selectedPreset.dose_max)) throw new Error(`La dose doit être comprise entre ${selectedPreset.dose_min} et ${selectedPreset.dose_max} ${selectedPreset.unite || "mg/kg"}`);
    }
    if (tab === "perfusion" && (!infusionType.trim() || Number(infusionVolume) <= 0 || Number(infusionDuration) <= 0 || Number(infusionFlow) <= 0)) throw new Error("Complétez le sérum, son volume, sa durée et son débit");
    if (relayEnabled && (!relay.medicine.trim() || !relay.dosage.trim() || relay.frequencyValue <= 0 || relay.durationDays <= 0)) throw new Error("Complétez toutes les informations du relais oral");
  };

  const buildPrescription = async (acteChoisi?: string): Promise<QueuedPrescription> => {
    const actId = acteChoisi ?? actIds[0] ?? "";
    if (entryMode === "texte") {
      const text = textPrescription.trim();
      if (!text) throw new Error("Écrivez le traitement à administrer");
      if (!prescriber.trim()) throw new Error("Renseignez le nom du prescripteur");
      if (!textStartDate || Number(textDurationDays) <= 0 || (!ordonnance && textSchedule.length === 0)) throw new Error(ordonnance ? "Choisissez une date et une durée" : "Choisissez une date, une durée et au moins une heure");
      const textLines = [text, `Durée : ${textDurationDays} jour${Number(textDurationDays) > 1 ? "s" : ""} — à partir du ${new Date(`${textStartDate}T12:00`).toLocaleDateString("fr-FR")}`];
      const { data: userData } = await supabase.auth.getUser();
      const firstLine = text.split("\n").find(Boolean)?.slice(0, 180) || "Prescription texte";
      return { payload: { patient_id: patientId, consultation_id: consultationId ?? null, hospitalisation_id: hospitalisationId ?? null, type: "medicament", medicament: firstLine, posologie: text, instructions: [instructionsTag, text].filter(Boolean).join(" — "), debut_at: ordonnance ? new Date(`${textStartDate}T08:00`).toISOString() : textSchedule[0], duree_jours: Number(textDurationDays), retard_valeur: 30, retard_unite: "minute", frequence_valeur: ordonnance ? null : textTimes.length, frequence_unite: "jour", frequence_heures: ordonnance ? null : 24 / textTimes.length, nombre_prises: ordonnance ? null : textTimes.length, cree_par: userData.user?.id, prescripteur_nom: prescriber.trim() }, schedule: ordonnance ? [] : textSchedule, summary: ordonnance ? `${firstLine} · ${textDurationDays} j` : `${firstLine} · ${textTimes.join(", ")} · ${textDurationDays} j`, lines: textLines };
    }
    validate();
    const { data: userData } = await supabase.auth.getUser();
    const common = {
      patient_id: patientId, consultation_id: consultationId ?? null, hospitalisation_id: hospitalisationId ?? null,
      debut_at: new Date(startAt).toISOString(), duree_jours: Math.ceil(guidedDurationDays(startAt, guidedRhythm)), rythme_prescription: guidedRhythm, retard_valeur: Number(delayValue) || 30,
      retard_unite: delayUnit, frequence_valeur: Number(frequencyValue), frequence_unite: frequencyUnit === "mois" ? "jour" : frequencyUnit,
      frequence_heures: Math.max(1, Math.round((schedule.length > 1 ? (new Date(schedule[1]).getTime() - new Date(schedule[0]).getTime()) / 3600000 : 24))),
      nombre_prises: Number(dailyDoses), instructions: [instructionsTag, notes.trim()].filter(Boolean).join(" — ") || null, cree_par: userData.user?.id,
      prescripteur_nom: prescriber.trim(),
    };
    const payload = tab === "acte" ? { ...common, type: "acte", acte_id: actId }
      : tab === "perfusion" ? { ...common, type: "perfusion", medicament: infusionType.trim(), dosage_valeur: Number(infusionVolume), dosage_unite: "ml", perfusion_volume_ml: Number(infusionVolume), perfusion_duree_minutes: Number(infusionDuration), perfusion_debit_gouttes_min: Number(infusionFlow), perfusion_ajouts: additives, posologie: `${infusionVolume} ml sur ${dureeTexte(Number(infusionDuration))} · ${infusionFlow} gouttes/min${debitMlH ? ` (${debitMlH} ml/h)` : ""}` }
      : { ...common, type: "medicament", medicament: medicine.trim(), forme_id: formId || null, voie_id: routeId || null, dosage_valeur: effectiveDose, dosage_unite: doseUnit, poids_prescription: weight ? Number(weight) : null, dose_par_kg: dosePerKg ? Number(dosePerKg) : null, dose_calculee: calculatedDose, presentation: presentation.trim() || null, quantite_achat: Number(quantiteAchat) > 0 ? Number(quantiteAchat) : null, posologie: `${effectiveDose} ${doseUnit} par prise · ${guidedRhythmLabel(guidedRhythm)}`, relais_oral: relayEnabled ? relay : null, relais_statut: relayEnabled ? "planifie" : "aucun" };
    const summary = tab === "acte" ? `Acte : ${actes.find((item) => item.id === actId)?.libelle ?? "—"} · ${schedule.length} passage(s)`
      : tab === "perfusion" ? `${infusionType.trim()} · ${infusionVolume} ml / ${dureeTexte(Number(infusionDuration))} · ${infusionFlow} gttes/min`
      : `${medicine.trim()} · ${effectiveDose} ${doseUnit} · ${guidedRhythmLabel(guidedRhythm)}`;
    const forme = formes.find((f) => f.id === formId)?.libelle; const voie = voies.find((v) => v.id === routeId)?.libelle;
    const startLabel = new Date(startAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
    const rhythm = `${guidedRhythmLabel(guidedRhythm)}, début le ${startLabel}`;
    const lines = tab === "acte" ? [`Acte : ${actes.find((item) => item.id === actId)?.libelle ?? "—"}`, rhythm]
      : tab === "perfusion" ? [`${infusionType.trim()} — ${infusionVolume} ml sur ${dureeTexte(Number(infusionDuration))} — ${infusionFlow} gouttes/min${debitMlH ? ` (${debitMlH} ml/h)` : ""}`, ...(additives.length ? [`Ajouts : ${additives.map((a) => `${a.product} ${a.amount} ${a.unit}`).join(", ")}`] : []), rhythm]
      : [[medicine.trim(), forme, voie].filter(Boolean).join(" — "), `${effectiveDose} ${doseUnit} par prise${dosePerKg ? ` (${dosePerKg} ${selectedPreset?.unite || "mg/kg"}${weight ? ` × ${weight} kg` : ""})` : ""}`, rhythm, ...(presentation.trim() ? [`À acheter : ${Number(quantiteAchat) > 0 ? `${Number(quantiteAchat)} ` : ""}${presentation.trim()}${Number(quantiteAchat) > 1 && !/s$|x$/i.test(presentation.trim()) ? "s" : ""}`] : []), ...(relayEnabled ? [`Relais per os : ${relay.medicine} ${relay.dosage}, ${relay.frequencyValue} ${relay.frequencyUnit === "jour" ? "fois/jour" : relay.frequencyUnit}, ${relay.durationDays} j`] : [])];
    if (notes.trim()) lines.push(`Instructions : ${notes.trim()}`);
    return { payload: payload as Record<string, unknown>, schedule, summary, lines };
  };

  const resetForm = () => {
    setTextPrescription(""); setTextDurationDays("1"); setTextTimes(["08:00"]); setCustomTime("");
    setMedicinePreset(""); setMedicine(""); setFormId(""); setRouteId(""); setDosePerKg(""); setDoseValue(""); setPresentation(""); setQuantiteAchat("");
    setDailyDoses("1"); setFrequencyValue("1"); setFrequencyUnit("jour"); setDurationDays("1"); setDurationUnit("jour"); setNotes("");
    setRelayEnabled(false); setRelay({ medicine: "", dosage: "", frequencyValue: 1, frequencyUnit: "jour", durationDays: 1 });
    setInfusionFlow(""); setAdditives([]); setNewAdditive({ product: "", amount: "", unit: "g" }); setActIds([]); setDebitManuel(false);
  };

  const persist = async (items: QueuedPrescription[]) => {
    let total = 0;
    const ids: string[] = [];
    const ordonnanceId = crypto.randomUUID();
    for (const item of items) {
      const { data: treatment, error } = await supabase.from("traitements").insert({ ...item.payload, vpa_id: vpaId ?? null, ordonnance_id: ordonnanceId, prescription_lines: item.lines } as never).select("id").single();
      if (error) throw error;
      ids.push(treatment.id);
      if (item.schedule.length === 0) continue;
      const { error: scheduleError } = await supabase.from("traitement_executions").insert(item.schedule.map((scheduledAt) => ({ traitement_id: treatment.id, scheduled_at: scheduledAt })));
      if (scheduleError) throw scheduleError;
      total += item.schedule.length;
    }
    return { total, ids };
  };

  // Plusieurs actes choisis : une prescription par acte, avec le même rythme
  const buildAll = async (): Promise<QueuedPrescription[]> => {
    if (entryMode !== "texte" && tab === "acte" && actIds.length > 1) {
      const out: QueuedPrescription[] = [];
      for (const id of actIds) out.push(await buildPrescription(id));
      return out;
    }
    return [await buildPrescription()];
  };

  const addToQueue = async () => {
    try {
      const nouveaux = await buildAll();
      setQueue((current) => [...current, ...nouveaux]);
      resetForm();
      toast.success(nouveaux.length > 1 ? `${nouveaux.length} actes ajoutés à l'ordonnance` : "Prescription ajoutée à l'ordonnance");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erreur"); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const items = [...queue];
      if (items.length === 0) items.push(...(await buildAll()));
      const { total, ids } = await persist(items);
      toast.success(ordonnance && total === 0 ? `${items.length} prescription${items.length > 1 ? "s" : ""} enregistrée${items.length > 1 ? "s" : ""}` : `${items.length} traitement${items.length > 1 ? "s" : ""} · ${total} administration${total > 1 ? "s" : ""} planifiée${total > 1 ? "s" : ""}`);
      setQueue([]);
      resetForm();
      setSavedLines(items.map((i) => i.lines));
      setSavedIds(ids);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erreur lors de la prescription"); }
    finally { setSaving(false); }
  };


  return (
    <div className="space-y-5">
      <TherapeuticGuardPanel patientId={patientId} weight={weight} pending={[...queue.map((q) => String(q.payload.medicament ?? "")), entryMode === "texte" ? textPrescription.split("\n")[0] ?? "" : medicine]} />
      <section className="rounded-md border bg-card p-3">
        <SectionTitle icon={<UserRound />} title="Prescripteur" />
        <div className="mt-2 grid gap-3 md:grid-cols-2">
          <TextField label="Nom du prescripteur *" value={prescriber} onChange={setPrescriber} placeholder="Dr Prénom Nom" />
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2 rounded-md border bg-secondary/40 p-1">
        <TypeButton active={entryMode === "texte"} onClick={() => setEntryMode("texte")} icon={<FileText />} label="Texte rapide" />
        <TypeButton active={entryMode === "guide"} onClick={() => setEntryMode("guide")} icon={<Calculator />} label="Mode guidé" />
      </div>

      {entryMode === "texte" && (
        <section className="space-y-4 rounded-md border border-primary/25 bg-primary/5 p-4">
          <SectionTitle icon={<FileText />} title="Traitement à administrer" />
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Prescription en texte</span><textarea value={textPrescription} onChange={(event) => setTextPrescription(event.target.value)} rows={5} maxLength={2000} placeholder="Ex. Ceftriaxone 1 g IVD lente. Diluer selon protocole du service." className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <div className="grid gap-3 sm:grid-cols-2"><TextField label="Date de début" value={textStartDate} onChange={setTextStartDate} type="date" /><div><TextField label="Durée (jours)" value={textDurationDays} onChange={setTextDurationDays} type="number" /><div className="mt-2 flex flex-wrap gap-1.5">{[1, 3, 5, 7].map((days) => <Button key={days} type="button" size="sm" variant={Number(textDurationDays) === days ? "secondary" : "outline"} onClick={() => setTextDurationDays(String(days))}>{days} j</Button>)}</div></div></div>
          {!ordonnance && <><div><div className="mb-2 text-sm font-medium">Heures d'administration</div><div className="flex flex-wrap gap-2">{["06:00", "08:00", "12:00", "14:00", "18:00", "20:00", "22:00"].map((time) => <Button key={time} type="button" size="sm" variant={textTimes.includes(time) ? "default" : "outline"} onClick={() => toggleQuickTime(time)}>{time.replace(":00", "h")}</Button>)}</div><div className="mt-2 flex max-w-xs gap-2"><input aria-label="Heure personnalisée" type="time" value={customTime} onChange={(event) => setCustomTime(event.target.value)} className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2 text-sm" /><Button type="button" variant="outline" onClick={addCustomTime}><Plus />Ajouter</Button></div></div>
          <div className="rounded-md border bg-background p-3 text-sm"><b>{textSchedule.length} administration{textSchedule.length > 1 ? "s" : ""} prévue{textSchedule.length > 1 ? "s" : ""}</b>{textSchedule.length > 0 && <p className="mt-1 text-muted-foreground">Du {formatTreatmentDate(textSchedule[0])} au {formatTreatmentDate(textSchedule[textSchedule.length - 1])}</p>}</div></>}
        </section>
      )}

      {entryMode === "guide" && <>
      <div className="grid grid-cols-3 gap-2 rounded-md border bg-secondary/40 p-1">
        <TypeButton active={tab === "medicament"} onClick={() => setTab("medicament")} icon={<Activity />} label="Médicament" />
        <TypeButton active={tab === "perfusion"} onClick={() => setTab("perfusion")} icon={<Droplets />} label="Perfusion" />
        <TypeButton active={tab === "acte"} onClick={() => setTab("acte")} icon={<Stethoscope />} label="Acte infirmier" />
      </div>

      {tab === "medicament" && <div className="space-y-4">
        <section className="space-y-3"><SectionTitle icon={<FlaskConical />} title="Médicament et dosage" />
          <div className="grid gap-3 md:grid-cols-2">
            <CreatableSelect label="Molécule proposée" value={medicinePreset} onChange={choosePreset} options={medicines.map((item) => ({ id: item.id, libelle: item.nom }))} empty="Autre médicament" onCreate={createMedicine} placeholder="Rechercher ou ajouter une molécule…" />
            <TextField label="Nom du médicament *" value={medicine} onChange={setMedicine} placeholder="Nom et présentation" />
            <div><TextField label="Poids actuel (kg)" value={weight} onChange={setWeight} type="number" step="0.1" placeholder="Obligatoire pour mg/kg" />{weightHint && <p className="mt-1 text-xs text-muted-foreground">{weightHint}</p>}</div>
            <div className="grid grid-cols-2 gap-2"><TextField label={`Dose (${selectedPreset?.unite || "mg/kg"})`} value={dosePerKg} onChange={setDosePerKg} type="number" step="0.1" /><TextField label="Dose par prise" value={doseValue || (calculatedDose ? String(Math.round(calculatedDose * 100) / 100) : "")} onChange={setDoseValue} type="number" step="0.01" /></div>
            <SelectField label="Unité" value={doseUnit} onChange={setDoseUnit} options={["mg", "g", "ml", "UI", "comprimé"].map((v) => ({ id: v, libelle: v }))} />
            <div className="grid grid-cols-2 gap-2"><CreatableSelect label="Forme" value={formId} onChange={setFormId} options={formes} onCreate={(libelle) => createReference("formes_pharmaceutiques", libelle)} /><CreatableSelect label="Voie" value={routeId} onChange={setRouteId} options={voies} onCreate={(libelle) => createReference("voies_administration", libelle)} /></div>
            <div className="grid grid-cols-2 gap-2"><SharedLabelSelect scope="prescription_presentation" label="Présentation (conditionnement)" value={presentation} onChange={setPresentation} options={["boîte", "flacon", "ampoule", "sachet", "tube"].map(v => ({ id: v, libelle: v }))} /><TextField label="Nombre à acheter" value={quantiteAchat} onChange={setQuantiteAchat} type="number" step="1" placeholder="Ex. 3" /></div>
          </div>
          {selectedPreset && (
            <div className="rounded-md border bg-secondary/30 p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><b>Spécialité :</b> {selectedPreset.prestation || "prestation non définie"} · valeurs usuelles {selectedPreset.dose_min ?? "?"} – {selectedPreset.dose_max ?? "?"} {selectedPreset.unite || "mg/kg"}{selectedPreset.dose_norme != null && <> · norme <b>{selectedPreset.dose_norme} {selectedPreset.unite || "mg/kg"}</b></>} · {selectedPreset.prises_par_jour} prise(s)/j</span>
                <Button type="button" size="sm" variant="outline" onClick={() => setParamOpen((o) => !o)}>{paramOpen ? "Fermer" : "Paramétrer"}</Button>
              </div>
              {paramOpen && (
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <label className="block"><span className="mb-1.5 block text-sm font-medium">Prestation</span><input list="prestations-list" value={param.prestation} onChange={(e) => setParam({ ...param, prestation: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /><datalist id="prestations-list">{PRESTATIONS.map((p) => <option key={p} value={p} />)}</datalist></label>
                  <SelectField label="Unité" value={param.unite} onChange={(v) => setParam({ ...param, unite: v })} options={DOSE_UNITS.map((v) => ({ id: v, libelle: v }))} />
                  <TextField label="Prises par jour" value={param.prises_par_jour} onChange={(v) => setParam({ ...param, prises_par_jour: v })} type="number" />
                  <TextField label={`Valeur minimale (${param.unite})`} value={param.dose_min} onChange={(v) => setParam({ ...param, dose_min: v })} type="number" step="0.01" />
                  <TextField label={`Valeur maximale (${param.unite})`} value={param.dose_max} onChange={(v) => setParam({ ...param, dose_max: v })} type="number" step="0.01" />
                  <TextField label={`Norme (${param.unite})`} value={param.dose_norme} onChange={(v) => setParam({ ...param, dose_norme: v })} type="number" step="0.01" />
                  <div className="sm:col-span-3 flex justify-end"><Button type="button" size="sm" onClick={() => void saveParam()}>Enregistrer le paramétrage</Button></div>
                </div>
              )}
            </div>
          )}
          {calculatedDose && <div className="flex items-center gap-3 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm"><Calculator className="h-5 w-5 text-primary" /><div><b>Dose calculée : {Math.round(calculatedDose * 100) / 100} {doseUnit} par prise</b><div className="text-muted-foreground">À confirmer ou ajuster avant prescription.</div></div></div>}
        </section>
        <label className="flex items-center gap-2 rounded-md border p-3 text-sm"><input type="checkbox" checked={relayEnabled} onChange={(e) => setRelayEnabled(e.target.checked)} />Préparer un relais oral (per-os) en fin de traitement</label>
        {relayEnabled && <RelayFields value={relay} onChange={setRelay} />}
      </div>}

      {tab === "perfusion" && <section className="space-y-3"><SectionTitle icon={<Droplets />} title="Sérum glucosé et composition" />
        <div className="grid gap-3 md:grid-cols-2"><SharedLabelSelect scope="infusion_solution" label="Type de sérum *" value={infusionType} onChange={setInfusionType} options={["Sérum glucosé 5 %", "Sérum glucosé 10 %", "NaCl 0,9 %", "Ringer lactate"].map(v => ({ id: v, libelle: v }))} /><TextField label="Volume (ml) *" value={infusionVolume} onChange={setInfusionVolume} type="number" /><div><span className="mb-1.5 block text-sm font-medium">Durée *</span><div className="flex gap-2"><input type="number" min="0" step="0.5" value={dureeValeur} onChange={(e) => setDureeValeur(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" aria-label="Durée de la perfusion" /><select value={dureeUnite} onChange={(e) => { const u = e.target.value as "h" | "min"; const v = Number(dureeValeur); if (v > 0) setDureeValeur(String(u === "min" ? Math.round(v * 60) : Math.round((v / 60) * 100) / 100)); setDureeUnite(u); }} className="rounded-md border bg-background px-2 py-2 text-sm" aria-label="Unité de durée"><option value="h">heures</option><option value="min">minutes</option></select></div></div>
          <div><span className="mb-1.5 block text-sm font-medium">Débit (gouttes/minute) *</span><input type="number" step="0.1" value={infusionFlow} onChange={(e) => { setDebitManuel(true); setInfusionFlow(e.target.value); }} className="w-full rounded-md border bg-background px-3 py-2 text-sm font-semibold" aria-label="Débit en gouttes par minute" />
            <p className="mt-1 text-xs text-muted-foreground">{debitManuel ? <>Saisi à la main. <button type="button" className="text-primary underline" onClick={() => setDebitManuel(false)}>Recalculer ({debitCalcule ?? "—"})</button></> : debitCalcule != null ? <>Calculé : {infusionVolume} ml × {facteurGouttes} ÷ {infusionDuration} min{debitMlH ? ` · soit ${debitMlH} ml/h` : ""}</> : "Renseignez le volume et la durée"}</p></div>
          <div className="md:col-span-2 flex flex-wrap items-center gap-3 text-sm"><span className="font-medium">Perfuseur :</span>
            <label className="inline-flex items-center gap-1.5"><input type="radio" checked={facteurGouttes === 20} onChange={() => setFacteurGouttes(20)} />Standard (20 gouttes/ml)</label>
            <label className="inline-flex items-center gap-1.5"><input type="radio" checked={facteurGouttes === 60} onChange={() => setFacteurGouttes(60)} />Pédiatrique / microgouttes (60 gouttes/ml)</label></div></div>
        <div className="rounded-md border p-3"><div className="mb-2 text-sm font-semibold">Produits ajoutés</div>{additives.map((item, index) => <div key={`${item.product}-${index}`} className="mb-2 flex items-center justify-between rounded bg-secondary/50 px-3 py-2 text-sm"><span>{item.product} · {item.amount} {item.unit}</span><Button type="button" variant="ghost" size="icon" onClick={() => setAdditives((current) => current.filter((_, i) => i !== index))} aria-label="Retirer"><Trash2 /></Button></div>)}
          <div className="grid gap-2 sm:grid-cols-[1fr_8rem_7rem_auto]"><SharedLabelSelect scope="infusion_product" label="Produit" value={newAdditive.product} onChange={(value) => setNewAdditive({ ...newAdditive, product: value })} options={["NaCl", "KCl", "Calcium"].map(v => ({ id: v, libelle: v }))} /><TextField label="Quantité" value={newAdditive.amount} onChange={(value) => setNewAdditive({ ...newAdditive, amount: value })} type="number" step="0.01" /><SelectField label="Unité" value={newAdditive.unit} onChange={(value) => setNewAdditive({ ...newAdditive, unit: value })} options={["g", "mg", "ml", "cc"].map((v) => ({ id: v, libelle: v }))} /><Button type="button" variant="outline" className="self-end" onClick={addAdditive}><Plus />Ajouter</Button></div>
        </div>
      </section>}

      {tab === "acte" && <section className="space-y-3"><SectionTitle icon={<Stethoscope />} title="Acte infirmier" /><CreatableSelect label={actIds.length ? "Ajouter un autre acte" : "Acte *"} value="" empty="Choisir un acte…" onChange={(id) => { if (id) setActIds((l) => l.includes(id) ? l : [...l, id]); }} options={actes.filter((a) => !actIds.includes(a.id))} onCreate={(libelle) => createReference("actes_infirmiers", libelle)} placeholder="Rechercher, ou taper un nouvel acte pour l'ajouter…" />
        {actIds.length > 0 && <ul className="flex flex-wrap gap-2">{actIds.map((id) => <li key={id} className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 py-1 pl-3 pr-1 text-sm">{actes.find((a) => a.id === id)?.libelle ?? "Acte"}<button type="button" onClick={() => setActIds((l) => l.filter((x) => x !== id))} aria-label="Retirer cet acte" className="rounded-full px-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">×</button></li>)}</ul>}
        {actIds.length > 1 && <p className="text-xs text-muted-foreground">{actIds.length} actes : chacun aura son propre suivi avec le rythme choisi ci-dessous.</p>}</section>}

      <section className="space-y-3 border-t pt-4"><SectionTitle icon={<Clock3 />} title="Rythme et calendrier" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><TextField label="Nombre de prises (fois)" value={dailyDoses} onChange={setDailyDoses} type="number" step="1" /><TextField label="Intervalle (par)" value={frequencyValue} onChange={setFrequencyValue} type="number" step="0.1" /><SelectField label="Unité de fréquence" value={frequencyUnit} onChange={(v) => { const parsed = rhythmUnitSchema.safeParse(v); if (parsed.success) setFrequencyUnit(parsed.data); }} options={RHYTHM_UNITS} /><TextField label="Durée (pendant)" value={durationDays} onChange={setDurationDays} type="number" step="0.1" /><SelectField label="Unité de durée" value={durationUnit} onChange={(v) => { const parsed = rhythmUnitSchema.safeParse(v); if (parsed.success) setDurationUnit(parsed.data); }} options={RHYTHM_UNITS} /></div>
        {guidedRhythmSchema.safeParse(guidedRhythm).success && <p className="text-sm font-medium text-primary">{medicine || (tab === "perfusion" ? infusionType : "Posologie")} · {guidedRhythmLabel(guidedRhythm)}</p>}
        <div className="grid gap-3 md:grid-cols-2"><TextField label="Date et heure de début" value={startAt} onChange={setStartAt} type="datetime-local" /><div className="grid grid-cols-2 gap-2"><TextField label="Alerte après" value={delayValue} onChange={setDelayValue} type="number" /><SelectField label="Unité" value={delayUnit} onChange={(v) => setDelayUnit(v as Unite)} options={["minute", "heure", "jour"].map((v) => ({ id: v, libelle: v }))} /></div></div>
        <label className="block"><span className="mb-1.5 block text-sm font-medium">Instructions / observations</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <div className="rounded-md border bg-secondary/30 p-3"><div className="text-sm font-semibold">Aperçu · {schedule.length} administration{schedule.length > 1 ? "s" : ""}</div><div className="mt-2 flex flex-wrap gap-2">{schedule.slice(0, 8).map((date) => <span key={date} className="rounded-full border bg-background px-2.5 py-1 text-xs">{formatTreatmentDate(date)}</span>)}{schedule.length > 8 && <span className="px-2 py-1 text-xs text-muted-foreground">+ {schedule.length - 8} autres</span>}</div></div>
      </section>
      </>}
      {queue.length > 0 && (
        <section className="rounded-md border border-primary/30 bg-primary/5 p-3">
          <div className="mb-2 text-sm font-semibold text-primary">Ordonnance en préparation · {queue.length} prescription{queue.length > 1 ? "s" : ""}</div>
          <ul className="space-y-2">
            {queue.map((item, index) => (
              <li key={`${item.summary}-${index}`} className="flex items-center justify-between rounded bg-background px-3 py-2 text-sm">
                <span className="flex min-w-0 gap-3"><b>{index + 1}.</b><span className="whitespace-pre-line break-words">{item.lines.join("\n")}</span></span>
                <Button type="button" variant="ghost" size="icon" aria-label="Retirer" onClick={() => setQueue((current) => current.filter((_, i) => i !== index))}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DialogFooter>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>}
        <Button type="button" variant="outline" onClick={() => void addToQueue()} disabled={saving}><ListPlus />Ajouter à l'ordonnance</Button>
        <Button type="button" onClick={save} disabled={saving}><Plus />{saving ? "Enregistrement…" : queue.length > 0 ? `${submitLabel} (${queue.length})` : submitLabel}</Button>
      </DialogFooter>

      {savedIds.length > 0 && (
        <OrdonnanceDialog patientId={patientId} treatmentIds={savedIds} entries={savedLines} prescripteur={prescriber} onClose={() => { setSavedIds([]); setSavedLines([]); onSaved?.(); }} />
      )}

    </div>
  );
}

function RelayFields({ value, onChange }: { value: OralRelay; onChange: (value: OralRelay) => void }) {
  return <div className="grid gap-3 rounded-md border border-primary/25 bg-primary/5 p-3 md:grid-cols-2"><TextField label="Médicament per-os *" value={value.medicine} onChange={(medicine) => onChange({ ...value, medicine })} /><TextField label="Posologie *" value={value.dosage} onChange={(dosage) => onChange({ ...value, dosage })} placeholder="Ex. 250 mg par prise" /><TextField label="Fréquence" value={String(value.frequencyValue)} onChange={(v) => onChange({ ...value, frequencyValue: Number(v) })} type="number" /><SelectField label="Unité" value={value.frequencyUnit} onChange={(v) => onChange({ ...value, frequencyUnit: v as FrequencyUnit })} options={[{ id: "jour", libelle: "fois par jour" }, { id: "heure", libelle: "toutes les heures" }, { id: "minute", libelle: "toutes les minutes" }]} /><TextField label="Durée (jours)" value={String(value.durationDays)} onChange={(v) => onChange({ ...value, durationDays: Number(v) })} type="number" /></div>;
}
function TypeButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) { return <Button type="button" variant={active ? "default" : "ghost"} onClick={onClick} className="w-full">{icon}{label}</Button>; }
function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) { return <h3 className="flex items-center gap-2 text-sm font-semibold text-primary">{icon}{title}</h3>; }
function TextField({ label, value, onChange, type = "text", step, placeholder }: { label: string; value: string; onChange: (value: string) => void; type?: string; step?: string; placeholder?: string }) { return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} min={type === "number" ? 0 : undefined} step={step} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>; }
function dureeTexte(min: number) {
  if (!(min > 0)) return "—";
  if (min % 60 === 0) return `${min / 60} h`;
  return min > 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
}

function SelectField({ label, value, onChange, options, empty }: { label: string; value: string; onChange: (value: string) => void; options: Option[]; empty?: string }) { return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><SearchableSelect value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm"><option value="">{empty ?? "—"}</option>{options.map((option) => <option key={option.id} value={option.id}>{option.libelle}</option>)}</SearchableSelect></label>; }
function OrdonnanceDialog({ patientId, treatmentIds, entries, prescripteur, onClose }: { patientId: string; treatmentIds: string[]; entries?: string[][]; prescripteur: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);

  const build = async () => {
    const treatments = await fetchTreatmentsByIds(treatmentIds);
    return generateOrdonnancePdf({ patientId, treatments, prescripteur, entries });
  };

  const run = async (mode: "open" | "print" | "share") => {
    setBusy(true);
    try {
      const doc = await build();
      if (mode === "print") printPdf(doc);
      else if (mode === "share") { const shared = await sharePdf(doc, `ordonnance-${new Date().toISOString().slice(0, 10)}.pdf`); toast.success(shared ? "Ordonnance prête à être partagée" : "Partage indisponible : ordonnance téléchargée"); }
      else openPdf(doc);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Impossible de générer l'ordonnance"); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Prescription enregistrée</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {treatmentIds.length} traitement{treatmentIds.length > 1 ? "s" : ""} enregistré{treatmentIds.length > 1 ? "s" : ""}. Vous pouvez éditer l'ordonnance correspondante.
        </p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Fermer</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run("open")}><FileText />Télécharger l'ordonnance</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void run("share")}><Share2 />Partager</Button>
          <Button type="button" disabled={busy} onClick={() => void run("print")}><Printer />Imprimer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
