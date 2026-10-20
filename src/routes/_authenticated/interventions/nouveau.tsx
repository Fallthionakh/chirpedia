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

const schema = z.object({ patient_id: z.string().optional(), id: z.string().optional() });

export const Route = createFileRoute("/_authenticated/interventions/nouveau")({
  head: () => ({ meta: [{ title: "Intervention — CHIRPED" }] }),
  validateSearch: zodValidator(schema),
  component: Page,
});

type VpaInfo = { id: string; numero_vpa: number | null; date_realisation_vpa: string | null; date_validation_vpa: string | null; anesthesiste_nom: string | null };

function Page() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const editId = search.id ?? null;
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [programmeIds, setProgrammeIds] = useState<string[] | null>(null);
  const [vpaInfo, setVpaInfo] = useState<VpaInfo | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [askExtract, setAskExtract] = useState<File[] | null>(null);
  const [extracting, setExtracting] = useState<string[]>([]);
  const extraire = useServerFn(extraireContenuDocument);
  const [f, setF] = useState({ date_operatoire: new Date().toISOString().slice(0, 10), diagnostic_preop: "", diagnostic_postop: "", type_intervention: "", chirurgien: "", aide_operatoire: "", anesthesiste: "", type_anesthesie: "", compte_rendu: "", evolution: "" as "" | "favorable" | "defavorable", complications: "", observation_postop: "" });
  const [saving, setSaving] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(!!editId);

  // Chargement de l'intervention existante (mode modification)
  useEffect(() => {
    if (!editId) return;
    setLoadingEdit(true);
    (async () => {
      const { data, error } = await supabase
        .from("interventions")
        .select("*, patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .eq("id", editId)
        .maybeSingle();
      if (error || !data) { toast.error(error?.message ?? "Intervention introuvable"); setLoadingEdit(false); return; }
      setF({
        date_operatoire: data.date_operatoire,
        diagnostic_preop: data.diagnostic_preop ?? "",
        diagnostic_postop: data.diagnostic_postop ?? "",
        type_intervention: data.type_intervention ?? "",
        chirurgien: data.chirurgien ?? "",
        aide_operatoire: data.aide_operatoire ?? "",
        anesthesiste: data.anesthesiste ?? "",
        type_anesthesie: data.type_anesthesie ?? "",
        compte_rendu: data.compte_rendu ?? "",
        evolution: (data.evolution ?? "") as "" | "favorable" | "defavorable",
        complications: data.complications ?? "",
        observation_postop: data.observation_postop ?? "",
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p = (data as any).patient;
      if (p) setPatient(p as PickedPatient);
      setLoadingEdit(false);
    })();
  }, [editId]);

  useEffect(() => {
    if (editId) return;
    (async () => {
      const { data } = await supabase.from("programmation_interventions").select("patient_id").in("statut", ["programme", "reporte"]).is("deleted_at", null).limit(1000);
      const ids = Array.from(new Set(((data ?? []) as { patient_id: string }[]).map((r) => r.patient_id)));
      setProgrammeIds(ids);
    })();
  }, [editId]);

  useEffect(() => {
    if (editId || !search.patient_id) return;
    (async () => {
      const { data } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent").eq("id", search.patient_id!).maybeSingle();
      if (data) setPatient(data as PickedPatient);
    })();
  }, [search.patient_id, editId]);

  useEffect(() => {
    if (editId || !patient) return;
    (async () => {
      // Pré-remplissage depuis la VPA validée la plus récente
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: vpa } = await (supabase.from("vpa_requests") as any)
        .select("id,numero_vpa,diagnostic,intervention_prevue,anesthesiste_nom,type_anesthesie,plan_types,plan_generale_details,plan_locoregionale_details,date_realisation_vpa,date_validation_vpa,rdv_date")
        .eq("patient_id", patient.id)
        .eq("decision", "validee")
        .order("date_realisation_vpa", { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      const { data: prog } = await supabase
        .from("programmation_interventions")
        .select("type_intervention,chirurgien,date_prevue")
        .eq("patient_id", patient.id)
        .in("statut", ["programme", "reporte"])
        .order("date_prevue", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { data } = await supabase.from("consultations").select("diagnostic_principal,examen_clinique").eq("patient_id", patient.id).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
      if (vpa?.id) {
        setVpaInfo({
          id: vpa.id,
          numero_vpa: vpa.numero_vpa ?? null,
          date_realisation_vpa: vpa.date_realisation_vpa ?? null,
          date_validation_vpa: vpa.date_validation_vpa ?? null,
          anesthesiste_nom: vpa.anesthesiste_nom ?? null,
        });
      } else {
        setVpaInfo(null);
      }
      setF((prev) => ({
        ...prev,
        type_intervention: prev.type_intervention || prog?.type_intervention || (vpa?.intervention_prevue ?? "").split(/\s*;\s*/)[0] || "",
        chirurgien: prev.chirurgien || prog?.chirurgien || "",
        date_operatoire: prog?.date_prevue || prev.date_operatoire,
        diagnostic_preop: prev.diagnostic_preop || vpa?.diagnostic || data?.diagnostic_principal || "",
        anesthesiste: prev.anesthesiste || vpa?.anesthesiste_nom || "",
        type_anesthesie: prev.type_anesthesie || vpa?.type_anesthesie || composeTypeAnesthesie(vpa?.plan_types, vpa?.plan_generale_details, vpa?.plan_locoregionale_details),
        compte_rendu: prev.compte_rendu || (data?.examen_clinique ? `Examen clinique préopératoire :\n${data.examen_clinique}` : ""),
      }));
    })();
  }, [patient, editId]);

  const uploadFiles = async (interventionId: string, patientId: string, userId?: string) => {
    for (const file of pendingFiles) {
      const path = `interventions/${interventionId}/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from("examens").upload(path, file);
      if (upErr) { toast.error(`Fichier ${file.name} : ${upErr.message}`); continue; }
      await supabase.from("intervention_files").insert({
        intervention_id: interventionId,
        patient_id: patientId,
        file_name: file.name,
        file_type: file.type || null,
        file_path: path,
        uploaded_by: userId,
      });
    }
    setPendingFiles([]);
  };

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const payload = {
        ...f,
        evolution: (f.evolution || null) as "favorable" | "defavorable" | null,
        patient_id: patient.id,
      };

      if (editId) {
        const { error } = await supabase.from("interventions").update(payload).eq("id", editId);
        if (error) throw error;
        await uploadFiles(editId, patient.id, u.user?.id);
        toast.success("Intervention mise à jour");
        navigate({ to: "/interventions" });
        return;
      }

      const { data: inserted, error } = await supabase.from("interventions").insert({
        ...payload,
        created_by: u.user?.id,
      }).select("id").maybeSingle();
      if (error) throw error;
      // Marquer la programmation correspondante comme réalisée (retirée du programme)
      if (inserted?.id) {
        await supabase
          .from("programmation_interventions")
          .update({ statut: "realise", intervention_id: inserted.id })
          .eq("patient_id", patient.id)
          .in("statut", ["programme", "reporte"]);

        await uploadFiles(inserted.id, patient.id, u.user?.id);
      }
      toast.success("Intervention ajoutée");
      navigate({ to: "/interventions" });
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
        <h1 className="text-2xl font-semibold tracking-tight">{editId ? "Modifier l'intervention" : "Nouvelle intervention"}</h1>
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
          <>
            <p className="mb-2 text-xs text-muted-foreground">Tous les patients sont recherchables ; ceux du programme opératoire apparaissent en premier.</p>
            <PatientPicker value={patient} onChange={setPatient} priorityIds={programmeIds ?? []} />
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
                N° VPA {vpaInfo.numero_vpa ?? "—"}
              </button>
              <span className="text-muted-foreground">·</span>
              <span>Date : {fmt(vpaInfo.date_realisation_vpa ?? vpaInfo.date_validation_vpa)}</span>
              <span className="text-muted-foreground">·</span>
              <span>Anesthésiste : {vpaInfo.anesthesiste_nom ?? "—"}</span>
            </div>
          </div>
        </div>
      )}
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        {patient && !editId && <p className="mb-3 text-xs text-muted-foreground">Pré-remplissage depuis la dernière consultation (modifiable).</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Date opératoire *" type="date" value={f.date_operatoire} onChange={(v) => setF({ ...f, date_operatoire: v })} />
          <Input label="Type d'intervention" value={f.type_intervention} onChange={(v) => setF({ ...f, type_intervention: v })} />
          <PathologieCombobox label="Diagnostic préopératoire" value={f.diagnostic_preop} onChange={(v) => setF({ ...f, diagnostic_preop: v })} />
          <PathologieCombobox label="Diagnostic postopératoire" value={f.diagnostic_postop} onChange={(v) => setF({ ...f, diagnostic_postop: v })} />
          <Input label="Chirurgien" value={f.chirurgien} onChange={(v) => setF({ ...f, chirurgien: v })} />
          <Input label="Aide opératoire" value={f.aide_operatoire} onChange={(v) => setF({ ...f, aide_operatoire: v })} />
          <Input label="Anesthésiste" value={f.anesthesiste} onChange={(v) => setF({ ...f, anesthesiste: v })} />
          <Input label="Type d'anesthésie" value={f.type_anesthesie} onChange={(v) => setF({ ...f, type_anesthesie: v })} />
          <Textarea label="Compte rendu opératoire" value={f.compte_rendu} onChange={(v) => setF({ ...f, compte_rendu: v })} className="md:col-span-2" />
          <div className="md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Documents / photos (joints au CRO)</span>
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
            <select value={f.evolution} onChange={(e) => setF({ ...f, evolution: e.target.value as "" | "favorable" | "defavorable" })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">—</option><option value="favorable">Favorable</option><option value="defavorable">Défavorable</option>
            </select>
          </label>
          <Input label="Complications" value={f.complications} onChange={(v) => setF({ ...f, complications: v })} />
          <Textarea label="Observation post-opératoire" value={f.observation_postop} onChange={(v) => setF({ ...f, observation_postop: v })} className="md:col-span-2" />
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Link to="/interventions" className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</Link>
          <button onClick={save} disabled={saving || !patient || loadingEdit} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-4 w-4" />{saving ? "…" : editId ? "Mettre à jour" : "Enregistrer"}</button>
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
