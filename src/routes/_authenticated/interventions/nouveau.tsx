import { SearchableSelect } from "@/components/SearchableSelect";
import { loadVpaNumbers } from "@/lib/load-vpa-numbers";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { hasVpaNumber, resolveVpaNumber } from "@/lib/vpa-number";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileText, Save, Upload, X, ScanText, Loader2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { extraireContenuDocument } from "@/lib/document-extract.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { PathologieCombobox } from "@/components/PathologieCombobox";
import { BackButton } from "@/components/BackButton";
import { SHORTCUTS } from "@/components/OperativeReportDialog";
import { Plus, Trash2, FileDown } from "lucide-react";
import { InterventionsMultiSelect, parseInterventions, serializeInterventions } from "@/components/InterventionsMultiSelect";
import { CRO_TEMPLATES } from "@/lib/cro-templates";
import { useQueryClient } from "@tanstack/react-query";
import { type CroReference, normalizeCro } from "@/lib/cro-reference";
import { downloadCroWord, downloadCroPdf } from "@/lib/cro-export";
import { CroReferenceSuggestions } from "@/components/CroReferenceSuggestions";
import { Button } from "@/components/ui/button";
import { croReferenceOptions } from "@/lib/cro-reference";
import { croTypeDefaults, fillEmptyCroFields } from "@/lib/cro-type-defaults";

const schema = z.object({ patient_id: z.string().optional(), id: z.string().optional(), prog_id: z.string().optional(), from_patient: z.coerce.number().optional(), urgence: z.coerce.number().optional() });

export const Route = createFileRoute("/_authenticated/interventions/nouveau")({
  head: () => ({ meta: [{ title: "Nouvelle intervention et compte rendu — CHIRPEDIA" }, { name: "description", content: "Choisir les types d'intervention et remplir les comptes rendus opératoires par temps." }, { property: "og:title", content: "Intervention et compte rendu — CHIRPEDIA" }, { property: "og:description", content: "Saisie des interventions et des comptes rendus opératoires multi-temps." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: zodValidator(schema),
  loader: ({ context }) => context.queryClient.ensureQueryData(croReferenceOptions),
  component: Page,
});

type VpaInfo = { id: string; numero_vpa: number | null; numero_affiche?: string | null; date_realisation_vpa: string | null; date_validation_vpa: string | null; anesthesiste_nom: string | null };

type Evo = "" | "favorable" | "defavorable";
type Temps = {
  date_operatoire: string; type_intervention: string; diagnostic_preop: string; diagnostic_postop: string;
  chirurgien: string; aide_operatoire: string; anesthesiste: string; type_anesthesie: string; indication: string;
  installation: string; abord: string; exploration: string; gestes: string; spo: string;
  incidents: string; complications: string; conclusion: string; compte_rendu: string;
  prelevement_bacterio: boolean; prelevement_bacterio_details: string;
  prelevement_anapath: boolean; prelevement_anapath_details: string;
  evolution: Evo; observation_postop: string;
};
const emptyTemps = (): Temps => ({
  date_operatoire: new Date().toISOString().slice(0, 10), type_intervention: "", diagnostic_preop: "", diagnostic_postop: "",
  chirurgien: "", aide_operatoire: "", anesthesiste: "", type_anesthesie: "", indication: "",
  installation: "", abord: "", exploration: "", gestes: "", spo: "", incidents: "", complications: "", conclusion: "", compte_rendu: "",
  prelevement_bacterio: false, prelevement_bacterio_details: "", prelevement_anapath: false, prelevement_anapath_details: "",
  evolution: "", observation_postop: "",
});
const ordinal = (n: number) => (n === 1 ? "1er temps" : `${n}ème temps`);

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const editId = search.id ?? null;
  // Bloc urgence : tout patient peut être opéré, sans programmation ni N° VPA préalable.
  const isUrgence = !editId && search.urgence === 1;
  const queryClient = useQueryClient();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [patientInfo, setPatientInfo] = useState<{ date_naissance: string | null; tranche_age: string | null; sexe: string | null; atcd: string } | null>(null);
  const [programmeIds, setProgrammeIds] = useState<string[] | null>(null);
  const [vpaInfo, setVpaInfo] = useState<VpaInfo | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [askExtract, setAskExtract] = useState<File[] | null>(null);
  const [extracting, setExtracting] = useState<string[]>([]);
  const extraire = useServerFn(extraireContenuDocument);
  const [temps, setTemps] = useState<Temps[]>([emptyTemps()]);
  const [active, setActive] = useState(0);
  const [editTempsNo, setEditTempsNo] = useState(1);
  const [reportId, setReportId] = useState<string | null>(null);
  const [prefillSrc, setPrefillSrc] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(!!editId);
  const [confirmedCro, setConfirmedCro] = useState(false);
  useEffect(() => { setConfirmedCro(false); }, [temps, patient]);

  const goBack = (pid: string) => {
    if (search.from_patient) navigate({ to: "/patients/$id", params: { id: pid }, search: { tab: "interventions" } as never });
    else navigate({ to: "/interventions" });
  };
  const t = temps[Math.min(active, temps.length - 1)];
  const setT = (patch: Partial<Temps>) => setTemps((all) => all.map((x, i) => (i === active ? { ...x, ...patch } : x)));

  // Chargement de l'intervention existante (mode modification)
  useEffect(() => {
    if (!editId) return;
    setLoadingEdit(true);
    (async () => {
      const [{ data, error }, { data: rep }] = await Promise.all([
        supabase.from("interventions").select("*, patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)").eq("id", editId).maybeSingle(),
        supabase.from("operative_reports").select("*").eq("intervention_id", editId).is("deleted_at", null).maybeSingle(),
      ]);
      if (error || !data) { toast.error(error?.message ?? "Intervention introuvable"); setLoadingEdit(false); return; }
      const s = (v: string | null | undefined) => v ?? "";
      setReportId(rep?.id ?? null);
      setEditTempsNo(data.temps_numero ?? 1);
      setTemps([{
        ...emptyTemps(),
        date_operatoire: data.date_operatoire,
        diagnostic_preop: s(data.diagnostic_preop), diagnostic_postop: s(data.diagnostic_postop),
        type_intervention: s(data.type_intervention), chirurgien: s(data.chirurgien), aide_operatoire: s(data.aide_operatoire),
        anesthesiste: s(data.anesthesiste), type_anesthesie: s(data.type_anesthesie),
        compte_rendu: rep ? s(rep.operative_description) : s(data.compte_rendu),
        evolution: (data.evolution ?? "") as Evo, complications: s(data.complications), observation_postop: s(data.observation_postop),
        ...(rep ? {
          date_operatoire: rep.report_date || data.date_operatoire,
          type_intervention: s(rep.procedure_type || data.type_intervention), chirurgien: s(rep.surgeon || data.chirurgien),
          aide_operatoire: s(rep.assistants || data.aide_operatoire), anesthesiste: s(rep.anesthetist || data.anesthesiste),
          diagnostic_preop: s(rep.preoperative_diagnosis || data.diagnostic_preop), diagnostic_postop: s(rep.postoperative_diagnosis || data.diagnostic_postop),
          complications: s(rep.complications || data.complications),
          indication: s(rep.indication), installation: s(rep.installation), abord: s(rep.abord), exploration: s(rep.exploration),
          gestes: s(rep.gestes), spo: s(rep.spo || rep.postoperative_instructions), incidents: s(rep.incidents), conclusion: s(rep.conclusion),
          prelevement_bacterio: !!rep.prelevement_bacterio, prelevement_bacterio_details: s(rep.prelevement_bacterio_details),
          prelevement_anapath: !!rep.prelevement_anapath, prelevement_anapath_details: s(rep.prelevement_anapath_details),
        } : {}),
      }]);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p = (data as any).patient;
      if (p) setPatient(p as PickedPatient);
      setLoadingEdit(false);
    })();
  }, [editId]);

  useEffect(() => {
    if (editId) return;
    (async () => {
      // Seuls les patients programmés (programme actif) disposant d'un N° VPA peuvent être opérés.
      const { data, error } = await fetchAllRows((from, to) => supabase.from("programmation_interventions").select("patient_id").in("statut", ["programme", "reporte"]).is("deleted_at", null).order("id").range(from, to));
      if (error) { toast.error("Impossible de charger les patients programmés"); setProgrammeIds([]); return; }
      const ids = Array.from(new Set(((data ?? []) as { patient_id: string }[]).map((r) => r.patient_id)));
      try {
        const numbers = await loadVpaNumbers(ids);
        setProgrammeIds(ids.filter((id) => hasVpaNumber(resolveVpaNumber({}, id, "", null, numbers.programmes, numbers.vpas))));
      } catch {
        toast.error("Impossible de vérifier les numéros de VPA"); setProgrammeIds([]);
      }
    })();
  }, [editId]);

  useEffect(() => {
    if (editId || !search.patient_id) return;
    (async () => {
      const { data } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent").eq("id", search.patient_id!).maybeSingle();
      if (data) setPatient(data as PickedPatient);
    })();
  }, [search.patient_id, editId]);

  // Informations patient (communes à tous les temps)
  useEffect(() => {
    if (!patient) { setPatientInfo(null); return; }
    (async () => {
      const { data } = await supabase.from("patients").select("date_naissance,tranche_age,sexe,atcd_medicaux,atcd_chirurgicaux,atcd_allergiques").eq("id", patient.id).maybeSingle();
      if (!data) return;
      const atcd = [data.atcd_medicaux && `Médicaux : ${data.atcd_medicaux}`, data.atcd_chirurgicaux && `Chirurgicaux : ${data.atcd_chirurgicaux}`, data.atcd_allergiques && `Allergies : ${data.atcd_allergiques}`].filter(Boolean).join(" · ");
      setPatientInfo({ date_naissance: data.date_naissance, tranche_age: data.tranche_age, sexe: data.sexe, atcd });
    })();
  }, [patient]);

  // Pré-remplissage depuis consultation, VPA, programmation et rendez-vous
  useEffect(() => {
    if (editId || !patient) return;
    (async () => {
      const [{ data: vpa }, { data: prog }, { data: cs }, { data: rdv }] = await Promise.all([
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from("vpa_requests") as any)
          .select("id,numero_vpa,diagnostic,diagnostic_intervention,intervention_prevue,anesthesiste_nom,type_anesthesie,plan_types,plan_generale_details,plan_locoregionale_details,date_realisation_vpa,date_validation_vpa,observations_chirurgien")
          .eq("patient_id", patient.id).eq("decision", "validee").is("deleted_at", null)
          .order("date_realisation_vpa", { ascending: false, nullsFirst: false }).limit(1).maybeSingle(),
        search.prog_id
          ? supabase.from("programmation_interventions").select("type_intervention,chirurgien,date_prevue,diagnostic,indication").eq("id", search.prog_id).maybeSingle()
          : supabase.from("programmation_interventions").select("type_intervention,chirurgien,date_prevue,diagnostic,indication")
          .eq("patient_id", patient.id).in("statut", ["programme", "reporte"]).is("deleted_at", null)
          .order("date_prevue", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("consultations").select("diagnostic_principal,examen_clinique,conduite_a_tenir").eq("patient_id", patient.id).is("deleted_at", null)
          .order("date_consultation", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("rendez_vous").select("motif,sous_motif,date_rdv").eq("patient_id", patient.id).eq("type", "intervention").is("deleted_at", null)
          .order("date_rdv", { ascending: false }).limit(1).maybeSingle(),
      ]);
      let numeroAffiche: string | null = null;
      try {
        const numbers = await loadVpaNumbers([patient.id]);
        const resolved = resolveVpaNumber({}, patient.id, "", null, numbers.programmes, numbers.vpas);
        numeroAffiche = resolved.numero_vpa_texte || (resolved.numero_vpa != null ? String(resolved.numero_vpa) : null);
      } catch { /* repli sur le numéro de la VPA */ }
      setVpaInfo(vpa?.id ? { id: vpa.id, numero_affiche: numeroAffiche, numero_vpa: vpa.numero_vpa ?? null, date_realisation_vpa: vpa.date_realisation_vpa ?? null, date_validation_vpa: vpa.date_validation_vpa ?? null, anesthesiste_nom: vpa.anesthesiste_nom ?? null } : null);
      const src: string[] = [];
      if (cs) src.push("consultation"); if (vpa) src.push("VPA"); if (prog) src.push("programme opératoire"); if (rdv) src.push("rendez-vous");
      setPrefillSrc(src);
      const typeAnest = vpa?.type_anesthesie || composeTypeAnesthesie(vpa?.plan_types, vpa?.plan_generale_details, vpa?.plan_locoregionale_details);
      setTemps((all) => all.map((prev, i) => {
        if (i !== 0) return prev;
        const type = prev.type_intervention || prog?.type_intervention || (vpa?.intervention_prevue ?? "").split(/\s*;\s*/)[0] || rdv?.motif || "";
        const refs = ((queryClient.getQueryData(croReferenceOptions.queryKey) as { rows?: CroReference[] } | undefined)?.rows ?? []);
        const key = normalizeCro(type);
        const refDiag = key ? refs.find((r) => r.status !== "retire" && r.diagnostic.trim() && normalizeCro(r.indication) === key)?.diagnostic ?? "" : "";
        const filled = type ? fillEmptyCroFields(prev, croTypeDefaults(type, refs)) : prev;
        return {
        ...filled,
        type_intervention: type,
        chirurgien: prev.chirurgien || prog?.chirurgien || "",
        date_operatoire: prog?.date_prevue || rdv?.date_rdv || prev.date_operatoire,
        diagnostic_preop: prev.diagnostic_preop || prog?.diagnostic || vpa?.diagnostic_intervention || vpa?.diagnostic || cs?.diagnostic_principal || refDiag || "",
        anesthesiste: prev.anesthesiste || vpa?.anesthesiste_nom || "",
        type_anesthesie: prev.type_anesthesie || typeAnest || "",
        indication: prev.indication || prog?.indication || vpa?.observations_chirurgien || cs?.conduite_a_tenir || "",
        };
      }));
    })();
  }, [patient, editId, search.prog_id]);

  const addTemps = () => {
    const prev = temps[temps.length - 1];
    setTemps((all) => [...all, { ...emptyTemps(), date_operatoire: prev.date_operatoire, chirurgien: prev.chirurgien, aide_operatoire: prev.aide_operatoire, anesthesiste: prev.anesthesiste, type_anesthesie: prev.type_anesthesie, diagnostic_preop: prev.diagnostic_postop || prev.diagnostic_preop }]);
    setActive(temps.length);
  };
  // Un temps par type d'intervention choisi, pré-rempli avec le modèle de CRO correspondant
  const selectedTypes = temps.map((x) => x.type_intervention).filter(Boolean);
  const autoFill = (type: string) => {
    const refs = ((queryClient.getQueryData(croReferenceOptions.queryKey) as { rows?: CroReference[] } | undefined)?.rows ?? []);
    return croTypeDefaults(type, refs);
  };
  const applyTypes = (types: string[]) => {
    const addedIndex = types.findIndex(type => !selectedTypes.includes(type));
    setTemps((all) => {
      const base = all[0] ?? emptyTemps();
      const next = types.map((type) => {
        const existing = all.find((x) => x.type_intervention === type);
        if (existing) return fillEmptyCroFields(existing, autoFill(type));
        return {
          ...emptyTemps(), date_operatoire: base.date_operatoire, chirurgien: base.chirurgien, aide_operatoire: base.aide_operatoire,
          anesthesiste: base.anesthesiste, type_anesthesie: base.type_anesthesie, diagnostic_preop: base.diagnostic_preop,
          type_intervention: type,
          indication: type,
          ...Object.fromEntries(Object.entries(autoFill(type)).filter(([k]) => k in emptyTemps())),
        };
      });
      return next.length ? next : [{ ...base, type_intervention: "" }];
    });
    setActive(addedIndex >= 0 ? addedIndex : 0);
  };
  const exportData = () => ({
    p: { prenom: patient?.prenom ?? "", nom: patient?.nom ?? "", numero_dossier: patient?.numero_dossier ?? "", age: patientInfo ? ageOf(patientInfo.date_naissance, patientInfo.tranche_age) : "" },
    t: temps,
  });
  const removeTemps = (i: number) => { setTemps((all) => all.filter((_, k) => k !== i)); setActive(0); };

  const uploadFiles = async (interventionId: string, patientId: string, userId?: string) => {
    for (const file of pendingFiles) {
      const path = `interventions/${interventionId}/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from("examens").upload(path, file);
      if (upErr) { toast.error(`Fichier ${file.name} : ${upErr.message}`); continue; }
      await supabase.from("intervention_files").insert({
        intervention_id: interventionId, patient_id: patientId, file_name: file.name,
        file_type: file.type || null, file_path: path, uploaded_by: userId,
      });
    }
    setPendingFiles([]);
  };

  const n = (v: string) => v.trim() || null;
  const ivPayload = (x: Temps) => ({
    date_operatoire: x.date_operatoire, type_intervention: n(x.type_intervention), diagnostic_preop: n(x.diagnostic_preop), diagnostic_postop: n(x.diagnostic_postop),
    chirurgien: n(x.chirurgien), aide_operatoire: n(x.aide_operatoire), anesthesiste: n(x.anesthesiste), type_anesthesie: n(x.type_anesthesie),
    compte_rendu: n(x.gestes) ?? n(x.compte_rendu), evolution: (x.evolution || null) as "favorable" | "defavorable" | null,
    complications: n(x.complications), observation_postop: n(x.observation_postop),
  });
  const croPayload = (x: Temps) => ({
    report_date: x.date_operatoire, surgeon: n(x.chirurgien), assistants: n(x.aide_operatoire), anesthetist: n(x.anesthesiste),
    preoperative_diagnosis: n(x.diagnostic_preop), postoperative_diagnosis: n(x.diagnostic_postop), indication: n(x.indication),
    procedure_type: n(x.type_intervention), operative_description: n(x.compte_rendu), installation: n(x.installation), abord: n(x.abord),
    exploration: n(x.exploration), gestes: n(x.gestes), spo: n(x.spo), incidents: n(x.incidents), complications: n(x.complications),
    conclusion: n(x.conclusion), signature: n(x.chirurgien),
    prelevement_bacterio: x.prelevement_bacterio, prelevement_bacterio_details: n(x.prelevement_bacterio_details),
    prelevement_anapath: x.prelevement_anapath, prelevement_anapath_details: n(x.prelevement_anapath_details),
  });
  const hasCro = (x: Temps) => [x.installation, x.abord, x.exploration, x.gestes, x.spo, x.indication, x.conclusion, x.incidents].some((v) => v.trim()) || x.prelevement_bacterio || x.prelevement_anapath;

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    if (!editId && !isUrgence && !search.prog_id && programmeIds && !programmeIds.includes(patient.id)) return toast.error("Ce patient doit être programmé et disposer d'un N° VPA avant l'intervention.");
    if (!confirmedCro) return toast.error("Confirmez les informations du compte rendu avant l’enregistrement.");
    const bad = temps.findIndex((x) => !x.date_operatoire);
    if (bad >= 0) { setActive(bad); return toast.error(`Date opératoire manquante (${ordinal(bad + 1)})`); }
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      if (editId) {
        const x = temps[0];
        const { error } = await supabase.from("interventions").update({ ...ivPayload(x), patient_id: patient.id }).eq("id", editId);
        if (error) throw error;
        if (reportId) {
          const { error: e2 } = await supabase.from("operative_reports").update(croPayload(x)).eq("id", reportId);
          if (e2) throw e2;
        } else if (hasCro(x)) {
          const { error: e2 } = await supabase.from("operative_reports").insert({ ...croPayload(x), intervention_id: editId, patient_id: patient.id, created_by: u.user?.id });
          if (e2) throw e2;
        }
        await uploadFiles(editId, patient.id, u.user?.id);
        toast.success("Intervention mise à jour");
        goBack(patient.id);
        return;
      }
      const groupe = temps.length > 1 ? crypto.randomUUID() : null;
      let firstId: string | null = null;
      for (let i = 0; i < temps.length; i++) {
        const x = temps[i];
        // Éviter le doublon si une intervention existe déjà ce jour-là : numéro de temps suivant
        const { data: ex } = await supabase.from("interventions").select("temps_numero").eq("patient_id", patient.id).eq("date_operatoire", x.date_operatoire).is("deleted_at", null).order("temps_numero", { ascending: false }).limit(1).maybeSingle();
        const num = Math.max(i + 1, (ex?.temps_numero ?? 0) + 1);
        const { data: inserted, error } = await supabase.from("interventions").insert({
          ...ivPayload(x), ...(isUrgence ? { urgence: true } : {}), patient_id: patient.id, created_by: u.user?.id, temps_numero: num, temps_groupe_id: groupe,
        }).select("id").maybeSingle();
        if (error) throw new Error(`${ordinal(i + 1)} : ${error.message}`);
        if (!inserted?.id) continue;
        firstId ??= inserted.id;
        if (hasCro(x)) {
          const { error: e2 } = await supabase.from("operative_reports").insert({ ...croPayload(x), intervention_id: inserted.id, patient_id: patient.id, created_by: u.user?.id });
          if (e2) toast.error(`CRO ${ordinal(i + 1)} : ${e2.message}`);
        }
      }
      if (firstId) {
        await supabase.from("programmation_interventions").update({ statut: "realise", intervention_id: firstId })
          .eq("patient_id", patient.id).in("statut", ["programme", "reporte"]);
        await uploadFiles(firstId, patient.id, u.user?.id);
      }
      toast.success(temps.length > 1 ? `${temps.length} temps opératoires enregistrés` : "Intervention ajoutée");
      goBack(patient.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setSaving(false); }
  };


  const extractable = (file: File) => file.type === "application/pdf" || file.type.startsWith("image/");
  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const arr = Array.from(list);
    setPendingFiles((prev) => [...prev, ...arr]);
    const ex = arr.filter(extractable);
    if (ex.length) setAskExtract(ex);
  };
  const removeFile = (idx: number) => setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  const extractFiles = async (files: File[]) => {
    setAskExtract(null);
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) { toast.error(`${file.name} : trop volumineux pour l'extraction (10 Mo max)`); continue; }
      setExtracting((s) => [...s, file.name]);
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        const { text } = await extraire({ data: { filename: file.name, mime: file.type, base64: btoa(bin) } });
        const base = file.name.replace(/\.[^.]+$/, "");
        const out = new File([`Contenu extrait de « ${file.name} »\n\n${text}\n`], `${base} - contenu extrait.txt`, { type: "text/plain" });
        setPendingFiles((prev) => [...prev, out]);
        toast.success(`Contenu de ${file.name} extrait et ajouté en pièce jointe`);
      } catch (e) {
        toast.error(`${file.name} : ${e instanceof Error ? e.message : "extraction impossible"}`);
      } finally {
        setExtracting((s) => s.filter((n) => n !== file.name));
      }
    }
  };

  const fmt = (d?: string | null) => d ? new Date(d).toLocaleDateString("fr-FR") : "—";

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <BackButton fallback="/interventions" />
        <h1 className="text-2xl font-semibold tracking-tight">{editId ? "Modifier l'intervention" : isUrgence ? "Bloc urgence" : "Nouvelle intervention"}</h1>
        {isUrgence && <span className="rounded-full bg-destructive px-2.5 py-0.5 text-xs font-semibold text-destructive-foreground">Urgence</span>}
      </div>
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        {editId ? (
          <div>
            <span className="mb-1.5 block text-sm font-medium">Patient</span>
            {loadingEdit ? <p className="text-sm text-muted-foreground">Chargement…</p> : patient ? (
              <div className="rounded-md border bg-background px-3 py-2 text-sm">
                <span className="font-medium">{patient.prenom} {patient.nom}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{patient.numero_dossier}</span>
              </div>
            ) : <p className="text-sm text-muted-foreground">—</p>}
          </div>
        ) : (
          isUrgence ? (
            <>
              <p className="mb-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">Opération en urgence : tous les patients sont proposés, sans programmation ni N° VPA préalable. Rédigez ensuite le compte rendu opératoire comme d'habitude.</p>
              <PatientPicker value={patient} onChange={setPatient} />
            </>
          ) : <>
            <p className="mb-2 text-xs text-muted-foreground">Seuls les patients programmés disposant d'un N° VPA sont proposés.</p>
            {programmeIds === null ? <p className="text-sm text-muted-foreground">Chargement des patients programmés…</p> : programmeIds.length === 0 && !patient ? (
              <p className="rounded-md bg-warning/15 px-3 py-2 text-sm">Aucun patient programmé avec N° VPA. Programmez d'abord le patient et renseignez son N° VPA dans Bloc → Programmés.</p>
            ) : <PatientPicker value={patient} onChange={setPatient} includeIds={programmeIds} />}
            {patient && programmeIds && !search.prog_id && !programmeIds.includes(patient.id) && <p className="mt-2 rounded-md bg-warning/15 px-3 py-2 text-sm">Ce patient ne peut pas être opéré : il doit être programmé et disposer d'un N° VPA.</p>}
          </>
        )}
      </div>
      {patient && vpaInfo && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              <FileText className="h-4 w-4 text-primary" />
              <span className="font-medium">Contexte VPA</span>
              <span className="text-muted-foreground">·</span>
              <button
                type="button"
                onClick={() => navigate({ to: "/vpa/$id", params: { id: vpaInfo.id }, search: { from: "intervention-nouveau", patientId: patient.id } })}
                className="font-mono text-primary hover:underline"
              >
                N° VPA {vpaInfo.numero_affiche || vpaInfo.numero_vpa || "—"}
              </button>
              <span className="text-muted-foreground">·</span>
              <span>Date : {fmt(vpaInfo.date_realisation_vpa ?? vpaInfo.date_validation_vpa)}</span>
              <span className="text-muted-foreground">·</span>
              <span>Anesthésiste : {vpaInfo.anesthesiste_nom ?? "—"}</span>
            </div>
          </div>
        </div>
      )}
      {patient && patientInfo && (
        <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-4">
          <div><div className="text-xs text-muted-foreground">Patient</div><div className="font-medium">{patient.prenom} {patient.nom}</div></div>
          <div><div className="text-xs text-muted-foreground">N° dossier</div><div className="font-mono text-xs">{patient.numero_dossier}</div></div>
          <div><div className="text-xs text-muted-foreground">Âge / sexe</div><div className="font-medium">{ageOf(patientInfo.date_naissance, patientInfo.tranche_age)} · {patientInfo.sexe ?? "—"}</div></div>
          <div><div className="text-xs text-muted-foreground">Antécédents</div><div className="text-xs">{patientInfo.atcd || "—"}</div></div>
        </div>
      )}
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        {patient && !editId && (
          <div className="mb-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
            <span className="mb-1.5 block text-sm font-medium">Interventions réalisées (choix multiple — un temps opératoire par intervention)</span>
            <InterventionsMultiSelect value={selectedTypes} onChange={applyTypes} extraOptions={CRO_TEMPLATES.map((x) => x.nom)} />
          </div>
        )}
        {patient && !editId && prefillSrc.length > 0 && <p className="mb-3 text-xs text-muted-foreground">Pré-rempli depuis : {prefillSrc.join(", ")} (modifiable).</p>}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {editId ? (
            <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">{ordinal(editTempsNo)}</span>
          ) : temps.map((_, i) => (
            <span key={i} className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${i === active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
              <button type="button" onClick={() => setActive(i)}>{ordinal(i + 1)}</button>
              {temps.length > 1 && <button type="button" onClick={() => removeTemps(i)} title="Retirer ce temps"><Trash2 className="h-3 w-3" /></button>}
            </span>
          ))}
          {!editId && (
            <button type="button" onClick={addTemps} className="inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-xs text-primary hover:bg-accent"><Plus className="h-3 w-3" />Ajouter un temps opératoire</button>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Date opératoire *" type="date" value={t.date_operatoire} onChange={(v) => setT({ date_operatoire: v })} />
          <div>
            <span className="mb-1.5 block text-sm font-medium">Type d'intervention du temps</span>
            <InterventionsMultiSelect value={parseInterventions(t.type_intervention)} onChange={(types) => {
              const type = serializeInterventions(types);
              setT({ ...fillEmptyCroFields(t, autoFill(type)), type_intervention: type });
            }} extraOptions={CRO_TEMPLATES.map((x) => x.nom)} />
          </div>
          <PathologieCombobox label="Diagnostic préopératoire" value={t.diagnostic_preop} onChange={(v) => setT({ diagnostic_preop: v })} />
          <PathologieCombobox label="Diagnostic postopératoire" value={t.diagnostic_postop} onChange={(v) => setT({ diagnostic_postop: v })} />
          <Input label="Opérateur(s)" value={t.chirurgien} onChange={(v) => setT({ chirurgien: v })} />
          <Input label="Aide(s) opératoire(s)" value={t.aide_operatoire} onChange={(v) => setT({ aide_operatoire: v })} />
          <Input label="Anesthésiste" value={t.anesthesiste} onChange={(v) => setT({ anesthesiste: v })} />
          <Input label="Type d'anesthésie" value={t.type_anesthesie} onChange={(v) => setT({ type_anesthesie: v })} />
          <Textarea label="Indication opératoire" value={t.indication} onChange={(v) => setT({ indication: v })} className="md:col-span-2" />
          <CroReferenceSuggestions key={`${active}-${t.diagnostic_preop}`} diagnostic={t.diagnostic_preop} exploration={t.exploration} gestes={t.gestes} onApply={setT} />
          {([["installation", "Installation"], ["abord", "Voie d'abord"], ["exploration", "Exploration peropératoire"], ["gestes", "Gestes opératoires"], ["spo", "Suites post-opératoires (SPO)"]] as const).map(([k, label], idx) => (
            <div key={k} className="md:col-span-2 rounded-lg border bg-muted/30 p-3">
              <div className="mb-2 text-sm font-semibold uppercase tracking-wide text-primary">{idx + 1}. {label}</div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {SHORTCUTS[k].map((s) => (
                  <button key={s} type="button" onClick={() => { const cur = t[k].trim(); setT({ [k]: cur ? `${cur}${/[.;,]$/.test(cur) ? "" : ","} ${s}` : s } as Partial<Temps>); }} className="rounded-full border bg-card px-2.5 py-0.5 text-xs hover:bg-accent">+ {s}</button>
                ))}
              </div>
              <textarea aria-label={label} placeholder={t.type_intervention && (k === "exploration" || k === "gestes") ? "Modèle non trouvé, veuillez saisir directement." : undefined} value={t[k]} onChange={(e) => setT({ [k]: e.target.value } as Partial<Temps>)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </div>
          ))}
          <div className="md:col-span-2 grid gap-3 rounded-lg border-2 border-primary/30 p-3 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={t.prelevement_bacterio} onChange={(e) => setT({ prelevement_bacterio: e.target.checked })} />Pus / liquide en bactériologie</label>
              {t.prelevement_bacterio && <input placeholder="Précisions" value={t.prelevement_bacterio_details} onChange={(e) => setT({ prelevement_bacterio_details: e.target.value })} className="mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm" />}
            </div>
            <div>
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4" checked={t.prelevement_anapath} onChange={(e) => setT({ prelevement_anapath: e.target.checked })} />Pièce en anatomopathologie</label>
              {t.prelevement_anapath && <input placeholder="Précisions" value={t.prelevement_anapath_details} onChange={(e) => setT({ prelevement_anapath_details: e.target.value })} className="mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm" />}
            </div>
          </div>
          <Input label="Incidents peropératoires" value={t.incidents} onChange={(v) => setT({ incidents: v })} />
          <Input label="Complications" value={t.complications} onChange={(v) => setT({ complications: v })} />
          {t.compte_rendu && <Textarea label="Description opératoire (ancien format)" value={t.compte_rendu} onChange={(v) => setT({ compte_rendu: v })} className="md:col-span-2" />}
          <Textarea label="Conclusion" value={t.conclusion} onChange={(v) => setT({ conclusion: v })} className="md:col-span-2" />
          <div className="md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Documents / photos (joints au CRO du 1er temps)</span>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed bg-background px-3 py-2 text-sm hover:bg-accent">
              <Upload className="h-4 w-4" />
              <span className="text-muted-foreground">Ajouter des fichiers (images, PDF…)</span>
              <input type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => { addFiles(e.target.files); e.currentTarget.value = ""; }} />
            </label>
            {pendingFiles.length > 0 && (
              <ul className="mt-2 space-y-1">
                {pendingFiles.map((file, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-md border bg-background px-3 py-1.5 text-xs">
                    <span className="truncate">{file.name} <span className="text-muted-foreground">({Math.round(file.size / 1024)} Ko)</span></span>
                    <span className="flex shrink-0 items-center gap-2">
                      {extracting.includes(file.name) ? (
                        <span className="inline-flex items-center gap-1 text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Extraction…</span>
                      ) : extractable(file) && (
                        <button type="button" onClick={() => extractFiles([file])} className="inline-flex items-center gap-1 text-primary hover:underline" title="Extraire le contenu en pièce jointe"><ScanText className="h-3.5 w-3.5" />Extraire</button>
                      )}
                      <button type="button" onClick={() => removeFile(i)} className="text-muted-foreground hover:text-destructive"><X className="h-3.5 w-3.5" /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Dialog open={!!askExtract} onOpenChange={(o) => !o && setAskExtract(null)}>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Extraire le contenu ?</DialogTitle>
                  <DialogDescription>
                    Voulez-vous extraire en même temps le texte de {askExtract?.length === 1 ? "ce document" : `ces ${askExtract?.length} documents`} ? Le contenu sera ajouté en fichier joint séparé, sans être inséré dans le compte rendu.
                  </DialogDescription>
                </DialogHeader>
                <ul className="space-y-1 text-xs text-muted-foreground">{askExtract?.map((f) => <li key={f.name} className="truncate">• {f.name}</li>)}</ul>
                <DialogFooter className="gap-2">
                  <button type="button" onClick={() => setAskExtract(null)} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Non, joindre seulement</button>
                  <button type="button" onClick={() => askExtract && extractFiles(askExtract)} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><ScanText className="h-4 w-4" />Oui, extraire</button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Évolution post-opératoire</span>
            <SearchableSelect value={t.evolution} onChange={(e) => setT({ evolution: e.target.value as Evo })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">—</option><option value="favorable">Favorable</option><option value="defavorable">Défavorable</option>
            </SearchableSelect>
          </label>
          <Textarea label="Observation post-opératoire" value={t.observation_postop} onChange={(v) => setT({ observation_postop: v })} />
        </div>
        <label className="mt-5 flex items-start gap-2 rounded-md border bg-secondary/40 p-3 text-sm font-semibold"><input type="checkbox" className="mt-1" checked={confirmedCro} onChange={e => setConfirmedCro(e.target.checked)} />Je confirme que les constatations, gestes et informations de tous les temps correspondent à cette intervention.</label>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={!patient || !confirmedCro} onClick={() => { const d = exportData(); downloadCroWord(d.p, d.t).catch(() => toast.error("Export Word impossible")); }}><FileDown />Word</Button>
          <Button type="button" variant="outline" disabled={!patient || !confirmedCro} onClick={() => { const d = exportData(); downloadCroPdf(d.p, d.t); }}><FileDown />PDF</Button>
          <Link to="/interventions" className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</Link>
          <Button onClick={save} disabled={saving || !patient || loadingEdit || !confirmedCro}><Save />{saving ? "…" : editId ? "Mettre à jour" : "Enregistrer"}</Button>
        </div>
      </div>
    </div>
  );
}

const PLAN_LABELS: Record<string, string> = {
  generale: "Générale", loco_regionale: "Loco-régionale", rachianesthesie: "Rachianesthésie",
  peridurale: "Péridurale", sedation: "Sédation", mixte: "Mixte",
  ag_iot: "AG+IOT", ag_ml: "AG+ML", ag_ms: "AG+MS",
  ra: "RA", bloc_membre_superieur: "Bloc membre supérieur", bloc_membre_inferieur: "Bloc membre inférieur", bloc_parietaux: "Blocs pariétaux",
};
function labelOf(v: string): string { return PLAN_LABELS[v] ?? v.replace(/_/g, " "); }
function composeTypeAnesthesie(types?: string[] | null, gen?: string[] | null, loco?: string[] | null): string {
  const parts: string[] = [];
  for (const t of types ?? []) {
    if (t === "generale" && gen && gen.length) parts.push(`Générale (${gen.map(labelOf).join(", ")})`);
    else if (t === "loco_regionale" && loco && loco.length) parts.push(`Loco-régionale (${loco.map(labelOf).join(", ")})`);
    else parts.push(labelOf(t));
  }
  return parts.join(" + ");
}

function Input({ label, value, onChange, type = "text", className }: { label: string; value: string; onChange: (v: string) => void; type?: string; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
function Textarea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}

function ageOf(dn: string | null, tranche: string | null) {
  if (!dn) return tranche || "—";
  const d = new Date(dn), now = new Date();
  const mois = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
  return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
}
