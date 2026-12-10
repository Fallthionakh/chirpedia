import { SearchableSelect } from "@/components/SearchableSelect";
import { CreatableSelect } from "@/components/CreatableSelect";
import { ExamensAutresFields, type ExamenAutre } from "@/components/ExamensAutresFields";
import { LabValueInput, useLabReferences } from "@/components/LabValueInput";
import { NfsFields } from "@/components/NfsFields";
import { parseNfs, LEGACY_NFS_KEYS } from "@/lib/nfs";
import { ageJours } from "@/lib/lab-references";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, ageDisplay } from "@/lib/medical";
import { PatientAgeFix, PatientInfoEditor, DelaiPastille } from "@/components/PatientAgeFix";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pencil, Save, FlaskConical, Stethoscope, ClipboardCheck, ListChecks, History as HistoryIcon, AlertTriangle, CheckCircle2, XCircle, FileText, Download, Printer, Plus, ClipboardList, BedDouble, Pill, CalendarClock } from "lucide-react";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { PrescriptionList } from "@/components/PrescriptionList";
import { TraitementVpaDialog } from "@/components/TraitementVpaDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { StatutBadge } from "./-components";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { generateVpaSummaryPdf } from "@/lib/vpa-pdf";
import { generateFicheAnesthesiePdf } from "@/lib/anesthesie-fiche-pdf";
import { PathologieCombobox } from "@/components/PathologieCombobox";
import { BackButton } from "@/components/BackButton";
import { GROUPES_SANGUINS, ASA_VALUES, ETAT_GENERAL_TAGS, LAB_FIELDS, PLAN_ANESTH_TYPES } from "@/lib/medical";
import { useServerFn } from "@tanstack/react-start";
import { fixerRdvVpa } from "@/lib/vpa.functions";
import { withVpaDefaults, canPrefillVpaField } from "@/lib/vpa-defaults";

function RdvEditDialog({ vpa, onClose, onSaved }: { vpa: { id: string; patient_id: string; rdv_date?: string | null; rdv_heure?: string | null; rdv_lieu?: string | null; anesthesiste_nom?: string | null; intervention_prevue?: string | null }; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const fixer = useServerFn(fixerRdvVpa);
  const [date, setDate] = useState(vpa.rdv_date ?? "");
  const [heure, setHeure] = useState((vpa.rdv_heure ?? "").slice(0, 5));
  const [lieu, setLieu] = useState(vpa.rdv_lieu ?? "");
  const [anes, setAnes] = useState(vpa.anesthesiste_nom ?? "");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!date) { toast.error("Date requise"); return; }
    setBusy(true);
    try {
      await fixer({ data: { vpa_id: vpa.id, patient_id: vpa.patient_id, rdv_date: date, previous_rdv_date: vpa.rdv_date ?? null, rdv_heure: heure || null, rdv_lieu: lieu || null, anesthesiste_nom: anes || null, intervention_prevue: vpa.intervention_prevue ?? null } });
      toast.success("Rendez-vous enregistré");
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setBusy(false); }
  };
  const inp = "w-full rounded-md border bg-background px-3 py-2 text-sm";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Rendez-vous VPA</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <label className="text-sm">Date *<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inp} /></label>
          <label className="text-sm">Heure<input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className={inp} /></label>
          <label className="text-sm">Lieu<input value={lieu} onChange={(e) => setLieu(e.target.value)} className={inp} /></label>
          <label className="text-sm">Anesthésiste<input value={anes} onChange={(e) => setAnes(e.target.value)} className={inp} /></label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border px-3 py-1.5 text-sm">Annuler</button>
          <button disabled={busy} onClick={submit} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-60">{busy ? "Enregistrement…" : "Enregistrer"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const TABS = ["demande", "exams", "vpa", "resume", "prescriptions", "decision", "fiche"] as const;
type TabKey = typeof TABS[number];

export const Route = createFileRoute("/_authenticated/vpa/$id")({
  head: () => ({ meta: [{ title: "Visite pré-anesthésique et prescriptions — CHIRPEDIA" }, { name: "description", content: "Fiche de visite pré-anesthésique, examens et prescriptions du patient." }, { property: "og:title", content: "Visite pré-anesthésique — CHIRPEDIA" }, { property: "og:description", content: "Suivi de la visite pré-anesthésique et des prescriptions." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: (s: Record<string, unknown>): { tab?: TabKey; from?: string; patientId?: string } => ({
    tab: (TABS as readonly string[]).includes(s.tab as string) ? (s.tab as TabKey) : undefined,
    from: typeof s.from === "string" ? (s.from as string) : undefined,
    patientId: typeof s.patientId === "string" ? (s.patientId as string) : undefined,
  }),
  component: VpaDetail,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Vpa = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ExamItem = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Hist = any;

type MotifCat = { value: string; label: string };

function slugify(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60);
}

function MotifCategorieSelect({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [items, setItems] = useState<MotifCat[]>([]);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from("vpa_motif_categories").select("value,label").order("label");
    setItems((data as MotifCat[] | null) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  const add = async () => {
    const lbl = label.trim();
    if (!lbl) return toast.error("Libellé requis");
    const v = slugify(lbl);
    if (!v) return toast.error("Libellé invalide");
    setSaving(true);
    const { error } = await supabase.from("vpa_motif_categories").insert({ value: v, label: lbl });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Catégorie ajoutée");
    setLabel(""); setAdding(false);
    await load();
    onChange(v);
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1"><CreatableSelect disabled={disabled} value={value} onChange={onChange} options={items.map(m => ({ id: m.value, libelle: m.label }))} onCreate={async label => {
          const v = slugify(label);
          if (!v) throw new Error("Libellé invalide");
          const { error } = await supabase.from("vpa_motif_categories").insert({ value: v, label: label.trim() });
          if (error) throw error;
          await load();
          return v;
        }} /></div>
        {!disabled && (
          <button type="button" onClick={() => setAdding((s) => !s)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent">
            <Plus className="h-3.5 w-3.5" />Ajouter
          </button>
        )}
      </div>
      {adding && (
        <div className="flex gap-2">
          <input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nouvelle catégorie (ex. Hypertension non contrôlée)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          <button type="button" disabled={saving} onClick={add} className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground hover:bg-primary/90 disabled:opacity-50">Enregistrer</button>
          <button type="button" onClick={() => { setAdding(false); setLabel(""); }} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Annuler</button>
        </div>
      )}
    </div>
  );
}

function VpaDetail() {
  const { id } = Route.useParams();
  const { tab, from, patientId: fromPatientId } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { can } = useRoles(user?.id);

  const canManage = can("vpa.manage");
  const canExams = can("vpa.exams") || canManage;

  const [vpa, setVpa] = useState<Vpa | null>(null);
  const [patient, setPatient] = useState<{ id: string; prenom: string; nom: string; numero_dossier: string; sexe: string | null; date_naissance: string | null; tranche_age?: string | null; telephone_parent?: string | null; adresse?: string | null } | null>(null);
  const [items, setItems] = useState<ExamItem[]>([]);
  const [history, setHistory] = useState<Hist[]>([]);
  const [activeHospi, setActiveHospi] = useState<{ id: string; date_entree: string; service: string | null; lit: string | null } | null>(null);

  const [saving, setSaving] = useState(false);
  const [rdvOpen, setRdvOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const load = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: v } = await (supabase.from("vpa_requests") as any).select("*").eq("id", id).maybeSingle();
    if (!v) { toast.error("Demande VPA introuvable"); return; }

    // Backfill silencieux des champs manquants depuis consultation / prescription
    const { data: p } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,sexe,date_naissance,tranche_age,telephone_parent,adresse").eq("id", v.patient_id).maybeSingle();
    setPatient(p as never);

    const patch: Record<string, unknown> = {};
    if (!v.diagnostic && v.consultation_id) {
      const { data: c } = await supabase.from("consultations").select("diagnostic_principal,plaintes").eq("id", v.consultation_id).maybeSingle();
      if (c?.diagnostic_principal) patch.diagnostic = c.diagnostic_principal;
      if (!v.observations_chirurgien && c?.plaintes) patch.observations_chirurgien = c.plaintes;
    }
    if (!v.observations_chirurgien && v.prescription_id) {
      const { data: pr } = await supabase.from("prescriptions").select("notes").eq("id", v.prescription_id).maybeSingle();
      if (pr?.notes) patch.observations_chirurgien = pr.notes;
    }
    if (Object.keys(patch).length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (supabase.from("vpa_requests") as any).update(patch).eq("id", id);
      Object.assign(v, patch);
    }
    setVpa(v);

    // Hospitalisation active liée au patient (pour afficher un lien persistant)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: hosp } = await (supabase.from("hospitalisations") as any)
      .select("id,date_entree,service,lit")
      .eq("patient_id", v.patient_id)
      .is("date_sortie", null).is("deleted_at", null)
      .neq("hospitalization_status", "cloturee")
      .order("date_entree", { ascending: false })
      .limit(1)
      .maybeSingle();
    setActiveHospi((hosp ?? null) as { id: string; date_entree: string; service: string | null; lit: string | null } | null);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: it } = await (supabase.from("vpa_exam_items") as any).select("*").eq("vpa_id", id).order("created_at");
    setItems((it ?? []) as ExamItem[]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: h } = await (supabase.from("vpa_history") as any).select("*").eq("vpa_id", id).order("created_at", { ascending: false });
    setHistory((h ?? []) as Hist[]);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const save = async (patch: Partial<Vpa>, msg = "Modifications enregistrées") => {
    setSaving(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from("vpa_requests") as any).update(patch).eq("id", id);
      if (error) throw error;
      toast.success(msg);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  const saveItem = async (itemId: string, patch: Partial<ExamItem>) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("vpa_exam_items") as any).update(patch).eq("id", itemId);
    if (error) { toast.error(error.message); return; }
    await load();
  };


  const annuler = async () => {
    if (!confirm("Annuler définitivement cette demande VPA ?")) return;
    await save({ statut: "annulee" }, "Demande annulée");
  };

  if (!vpa) {
    return <div className="text-sm text-muted-foreground">Chargement…</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-start gap-3">
          <BackButton fallback="/vpa" variant="pill" />
          {from === "intervention-nouveau" && (
            <button
              type="button"
              onClick={() => navigate({ to: "/interventions/nouveau", search: fromPatientId ? { patient_id: fromPatientId } : {} })}
              className="inline-flex items-center gap-1 rounded-full border bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20"
            >
              ← Retour à la nouvelle intervention
            </button>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-semibold">Visite pré-anesthésique</h1>
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground">Date de la VPA
                <input type="date" value={vpa.date_fiche ?? new Date().toISOString().slice(0, 10)} disabled={!canManage || saving}
                  onChange={(e) => { if (e.target.value) void save({ date_fiche: e.target.value }, "Date de la VPA enregistrée"); }}
                  className="rounded-md border bg-background px-2 py-1 text-sm text-foreground" />
              </label>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {patient ? <>
                <Badge variant="softInfo">Patient : <b>{patient.prenom} {patient.nom}</b></Badge>
                <Badge variant="softNeutral">N° dossier : <span className="font-mono">{patient.numero_dossier}</span></Badge>
                <Badge variant="softInfo">Âge : <b>{ageDisplay(patient)}</b></Badge>
                <Badge variant="softSuccess">Sexe : <b>{patient.sexe ?? "—"}</b></Badge>
                {patient.telephone_parent && <Badge variant="softNeutral">Tél : <b>{patient.telephone_parent}</b></Badge>}
                {patient.adresse && <Badge variant="softNeutral">Adresse : <b>{patient.adresse}</b></Badge>}
                <Button type="button" variant="outline" size="sm" onClick={() => setInfoOpen((o) => !o)} className="h-7 gap-1 rounded-full px-3 text-xs"><Pencil className="h-3 w-3" />Modifier</Button>
              </> : "…"}
            </div>
            {patient && infoOpen && <PatientInfoEditor patient={patient} onSaved={(x) => setPatient((p) => (p ? { ...p, ...x } : p))} onClose={() => setInfoOpen(false)} />}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {vpa.decision === "hospitaliser" && activeHospi ? (
            <Link to="/hospitalisations/$id" params={{ id: activeHospi.id }} className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-medium text-white hover:bg-emerald-700" title={`Hospitalisé depuis le ${formatDate(activeHospi.date_entree)}${activeHospi.service ? ` — ${activeHospi.service}` : ""}${activeHospi.lit ? ` / Lit ${activeHospi.lit}` : ""}`}>
              <BedDouble className="h-3 w-3" /> Hospitalisé
            </Link>
          ) : (
            <StatutBadge statut={vpa.statut} />
          )}
          <button onClick={() => setRdvOpen(true)} className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-3 py-1.5 text-xs text-primary hover:bg-primary/10">
            <CalendarClock className="h-3.5 w-3.5" /> {vpa.rdv_date ? "Modifier le rendez-vous" : "Fixer le rendez-vous"}
          </button>
          {rdvOpen && (
            <RdvEditDialog
              vpa={vpa}
              onClose={() => setRdvOpen(false)}
              onSaved={async () => { setRdvOpen(false); await load(); }}
            />
          )}
          {canManage && vpa.statut !== "annulee" && vpa.decision !== "validee" && (
            <button onClick={annuler} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-destructive/10 hover:text-destructive">Annuler la demande</button>
          )}
        </div>
      </div>

      <Tabs defaultValue={tab ?? "demande"} className="w-full">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="demande"><ClipboardCheck className="mr-1 h-3.5 w-3.5" />Demande</TabsTrigger>
          <TabsTrigger value="exams"><FlaskConical className="mr-1 h-3.5 w-3.5" />Examens</TabsTrigger>
          <TabsTrigger value="vpa"><Stethoscope className="mr-1 h-3.5 w-3.5" />Réalisation</TabsTrigger>
          <TabsTrigger value="resume"><ClipboardList className="mr-1 h-3.5 w-3.5" />Fiche</TabsTrigger>
          <TabsTrigger value="prescriptions"><Pill className="mr-1 h-3.5 w-3.5" />Prescriptions</TabsTrigger>
          <TabsTrigger value="decision"><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Décision</TabsTrigger>
          <TabsTrigger value="fiche"><FileText className="mr-1 h-3.5 w-3.5" />Résumé</TabsTrigger>
        </TabsList>

        <TabsContent value="demande"><DemandeTab vpa={vpa} patient={patient} /></TabsContent>
        <TabsContent value="exams"><ExamsTab items={items} canExams={canExams} saveItem={saveItem} reload={load} /></TabsContent>
        <TabsContent value="vpa"><RealisationTab vpa={vpa} canManage={canManage} saving={saving} save={save} onPatientChange={(x) => setPatient((p) => (p ? { ...p, ...x } : p))} /></TabsContent>
        <TabsContent value="resume"><ResumeTab vpa={vpa} patient={patient} items={items} canManage={canManage} saving={saving} save={save} /></TabsContent>
        <TabsContent value="prescriptions"><PrescriptionList patientId={vpa.patient_id} vpaId={vpa.id} patientLabel={`${patient?.prenom ?? ""} ${patient?.nom ?? ""}`} /></TabsContent>
        <TabsContent value="decision"><DecisionTab vpa={vpa} canManage={canManage} saving={saving} save={save} navigate={navigate} activeHospi={activeHospi} /></TabsContent>
        <TabsContent value="fiche"><FicheTab vpa={vpa} patient={patient} canManage={canManage} saving={saving} save={save} onPatientChange={(x) => setPatient((p) => (p ? { ...p, ...x } : p))} /></TabsContent>
      </Tabs>

      <section className="rounded-md border bg-card">
        <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium"><HistoryIcon className="h-4 w-4" />Historique</div>
        <ul className="divide-y text-sm">
          {history.length === 0 && <li className="px-3 py-3 text-muted-foreground">Aucun événement.</li>}
          {history.map((h) => (
            <li key={h.id} className="px-3 py-2">
              <span className="font-mono text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString("fr-FR")}</span>
              {" — "}
              <b>{ACTION_LABELS[h.action] ?? h.action}</b>
              {h.details && <span className="ml-2 text-xs text-muted-foreground">{JSON.stringify(h.details)}</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  created: "Demande créée",
  rdv_fixe: "Rendez-vous fixé",
  rdv_modifie: "Rendez-vous modifié",
  vpa_realisee: "VPA réalisée",
  decision: "Décision enregistrée",
  consultee_chirurgien: "Consultée par le chirurgien",
  annulee: "Demande annulée",
};

// ---- Tabs ----

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function ReadOnly({ value }: { value: React.ReactNode }) {
  return <div className="min-h-9 rounded-md border bg-muted/30 px-3 py-2 text-sm">{value || <span className="text-muted-foreground">—</span>}</div>;
}

function DemandeTab({ vpa, patient }: { vpa: Vpa; patient: { numero_dossier: string; prenom: string; nom: string; sexe: string | null; date_naissance: string | null } | null }) {
  return (
    <div className="grid gap-3 rounded-md border bg-card p-4 sm:grid-cols-3">
      <Field label="N° dossier"><ReadOnly value={patient?.numero_dossier} /></Field>
      <Field label="Patient"><ReadOnly value={patient ? `${patient.prenom} ${patient.nom}` : null} /></Field>
      <Field label="Âge"><ReadOnly value={ageDisplay({ date_naissance: patient?.date_naissance ?? null })} /></Field>
      <Field label="Sexe"><ReadOnly value={patient?.sexe} /></Field>
      <Field label="Poids (kg)"><ReadOnly value={vpa.poids_demande} /></Field>
      <Field label="Diagnostic"><ReadOnly value={vpa.diagnostic} /></Field>
      <Field label="Intervention prévue" className="sm:col-span-2"><ReadOnly value={vpa.intervention_prevue} /></Field>
      <Field label="Niveau d'urgence"><ReadOnly value={vpa.niveau_urgence} /></Field>
      <Field label="Date de la demande"><ReadOnly value={formatDate(vpa.created_at)} /></Field>
      
      <Field label="Observations du chirurgien" className="sm:col-span-3"><ReadOnly value={vpa.observations_chirurgien} /></Field>
    </div>
  );
}


function ResumeTab({ vpa, patient, items, canManage, saving, save }: { vpa: Vpa; patient: { numero_dossier: string; prenom: string; nom: string; sexe: string | null; date_naissance: string | null } | null; items: ExamItem[]; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void>; onPatientChange?: (p: Record<string, unknown>) => void }) {
  const [edit, setEdit] = useState(false);
  const [recommandations, setReco] = useState<string>(vpa.recommandations ?? "");
  const [observations, setObs] = useState<string>(vpa.observations_cliniques ?? "");
  const [motif, setMotif] = useState<string>(vpa.motif ?? "");

  const telecharger = () => {
    const doc = generateVpaSummaryPdf(vpa, patient, items);
    const nom = patient ? `${patient.nom}_${patient.prenom}` : "vpa";
    doc.save(`VPA_${nom}_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const imprimer = () => {
    const doc = generateVpaSummaryPdf(vpa, patient, items);
    doc.autoPrint();
    const url = doc.output("bloburl");
    window.open(url, "_blank");
  };

  const enregistrer = async () => {
    await save({ recommandations: recommandations || null, observations_cliniques: observations || null, motif: motif || null }, "Résumé modifié");
    setEdit(false);
  };

  const R = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="grid grid-cols-3 gap-2 border-b py-1.5 last:border-0">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="col-span-2 text-sm">{value || <span className="text-muted-foreground">—</span>}</div>
    </div>
  );

  if (!vpa.decision) {
    return (
      <div className="rounded-md border bg-card p-6 text-sm text-muted-foreground">
        La fiche sera disponible une fois la décision enregistrée dans l'onglet « Décision ».
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {canManage && !edit && <button onClick={() => setEdit(true)} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Modifier</button>}
        {canManage && edit && (
          <>
            <button onClick={() => { setEdit(false); setReco(vpa.recommandations ?? ""); setObs(vpa.observations_cliniques ?? ""); setMotif(vpa.motif ?? ""); }} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Annuler</button>
            <button onClick={enregistrer} disabled={saving} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground hover:bg-primary/90"><Save className="h-3.5 w-3.5" />Enregistrer</button>
          </>
        )}
        <button onClick={telecharger} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent"><Download className="h-3.5 w-3.5" />Télécharger PDF</button>
        <button onClick={imprimer} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent"><Printer className="h-3.5 w-3.5" />Imprimer</button>
      </div>

      <Section title="Patient">
        <R label="N° dossier" value={patient?.numero_dossier} />
        <R label="Nom & prénom" value={patient ? `${patient.prenom} ${patient.nom}` : null} />
        <R label="Âge" value={ageDisplay({ date_naissance: patient?.date_naissance ?? null })} />
        <R label="Sexe" value={patient?.sexe} />
      </Section>

      <Section title="Demande chirurgicale">
        <R label="Diagnostic" value={vpa.diagnostic} />
        <R label="Intervention prévue" value={vpa.intervention_prevue} />
        <R label="Niveau d'urgence" value={vpa.niveau_urgence} />
        <R label="Date demande" value={formatDate(vpa.created_at)} />
        
        <R label="Observations chirurgien" value={vpa.observations_chirurgien} />
      </Section>

      <Section title="Rendez-vous">
        <R label="Date RDV" value={vpa.rdv_date ? `${formatDate(vpa.rdv_date)} ${vpa.rdv_heure ? String(vpa.rdv_heure).slice(0, 5) : ""}` : null} />
        <R label="Lieu" value={vpa.rdv_lieu} />
        <R label="Médecin anesthésiste" value={vpa.anesthesiste_nom} />
        <R label="Statut RDV" value={vpa.rdv_statut} />
      </Section>

      <Section title="Examens complémentaires">
        {items.length === 0 && <div className="text-xs text-muted-foreground">Aucun examen.</div>}
        {items.map((it) => (
          <R key={it.id} label={it.libelle} value={`${it.demande ? "Demandé" : "—"} · ${it.resultat_disponible ? "Résultat dispo" : "En attente"}${it.observation ? " · " + it.observation : ""}`} />
        ))}
      </Section>

      <Section title="Réalisation VPA">
        <R label="Date réalisation" value={vpa.date_realisation_vpa ? formatDate(vpa.date_realisation_vpa) : null} />
        <R label="ASA" value={vpa.asa} />
        <R label="Risque anesthésique" value={vpa.risque_anesthesique} />
        <R label="Mallampati" value={vpa.mallampati} />
        <R label="Type anesthésie" value={Array.isArray(vpa.type_anesthesie) ? vpa.type_anesthesie.join(", ") : null} />
        <R label="Allergies" value={vpa.allergies} />
        <R label="Observations cliniques" value={edit ? <textarea value={observations} onChange={(e) => setObs(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-2 py-1 text-sm" /> : vpa.observations_cliniques} />
      </Section>

      <Section title="Décision finale">
        <R label="Décision" value={vpa.decision} />
        <R label="Motif (catégorie)" value={vpa.motif_categorie} />
        <R label="Motif détaillé" value={edit ? <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-2 py-1 text-sm" /> : vpa.motif} />
        <R label="Nouvelle date proposée" value={vpa.nouvelle_date_proposee ? formatDate(vpa.nouvelle_date_proposee) : null} />
        <R label="Recommandations" value={edit ? <textarea value={recommandations} onChange={(e) => setReco(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-2 py-1 text-sm" /> : vpa.recommandations} />
      </Section>
    </div>
  );
}


function ExamsTab({ items, canExams, saveItem, reload }: { items: ExamItem[]; canExams: boolean; saveItem: (id: string, patch: Partial<ExamItem>) => Promise<void>; reload: () => Promise<void> }) {
  const { id: vpaId } = Route.useParams();
  const [catalogue, setCatalogue] = useState<{ id: string; nom: string; categorie: "laboratoire" | "imagerie" }[]>([]);
  const [catTab, setCatTab] = useState<"laboratoire" | "imagerie">("laboratoire");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [custom, setCustom] = useState("");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("catalogue_examens").select("id,nom,categorie").eq("actif", true).order("nom");
      setCatalogue((data ?? []) as { id: string; nom: string; categorie: "laboratoire" | "imagerie" }[]);
    })();
  }, []);

  const upload = async (it: ExamItem, file: File) => {
    const path = `vpa/${it.vpa_id}/${it.code}/${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from("examens").upload(path, file, { upsert: false });
    if (error) return toast.error(error.message);
    await saveItem(it.id, { fichier_url: path, resultat_disponible: true });
    toast.success("Fichier joint");
    await reload();
  };

  const supprimer = async (it: ExamItem) => {
    if (!confirm(`Supprimer « ${it.libelle} » ?`)) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("vpa_exam_items") as any).delete().eq("id", it.id);
    if (error) return toast.error(error.message);
    toast.success("Examen retiré");
    await reload();
  };

  const codeFromLabel = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || `ex_${Date.now()}`;

  const ajouter = async () => {
    const chosen = catalogue.filter((e) => picked.has(e.id) && e.categorie === catTab).map((e) => e.nom);
    const extra = custom.trim() ? [custom.trim()] : [];
    const all = [...chosen, ...extra];
    if (all.length === 0) return toast.error("Sélectionnez ou saisissez un examen");
    setAdding(true);
    try {
      const existing = new Set(items.map((it) => it.libelle.toLowerCase()));
      const rows = all.filter((l) => !existing.has(l.toLowerCase())).map((l) => ({
        vpa_id: vpaId, code: codeFromLabel(l), libelle: l, demande: true,
      }));
      if (rows.length === 0) { toast.info("Ces examens sont déjà présents"); }
      else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await (supabase.from("vpa_exam_items") as any).insert(rows);
        if (error) throw error;
        toast.success(`${rows.length} examen(s) ajouté(s)`);
      }
      setPicked(new Set()); setCustom("");
      await reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setAdding(false); }
  };

  const list = catalogue.filter((e) => e.categorie === catTab);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="space-y-4">
      {canExams && (
        <div className="rounded-md border bg-card p-3 space-y-3">
          <div className="flex items-center gap-2 border-b">
            {(["laboratoire", "imagerie"] as const).map((t) => (
              <button key={t} onClick={() => { setCatTab(t); setPicked(new Set()); }} className={`border-b-2 px-3 py-2 text-sm font-medium capitalize ${catTab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t}</button>
            ))}
            <div className="ml-auto text-xs text-muted-foreground">Prescrire des examens complémentaires</div>
          </div>
          <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto rounded-md border p-3 sm:grid-cols-3">
            {list.map((e) => (
              <label key={e.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.has(e.id)} onChange={() => toggle(e.id)} />
                {e.nom}
              </label>
            ))}
            {list.length === 0 && <div className="col-span-full text-center text-sm text-muted-foreground">Catalogue vide.</div>}
          </div>
          <div className="flex gap-2">
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Ajouter un examen non listé…" className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
            <button onClick={ajouter} disabled={adding} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Plus className="h-4 w-4" />Ajouter</button>
          </div>
        </div>
      )}

      <div className="rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">Examen</th>
              <th className="px-3 py-2">Demandé</th>
              <th className="px-3 py-2">Résultat dispo</th>
              <th className="px-3 py-2 text-left">Date réalisation</th>
              <th className="px-3 py-2 text-left">Fichier</th>
              <th className="px-3 py-2 text-left">Observation</th>
              {canExams && <th className="px-3 py-2"></th>}
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={canExams ? 7 : 6} className="px-3 py-6 text-center text-muted-foreground">Aucun examen. Utilisez « Prescrire des examens » ci-dessus.</td></tr>}
            {items.map((it) => (
              <tr key={it.id} className="border-t">
                <td className="px-3 py-2 font-medium">{it.libelle}</td>
                <td className="px-3 py-2 text-center"><input disabled={!canExams} type="checkbox" checked={!!it.demande} onChange={(e) => saveItem(it.id, { demande: e.target.checked })} /></td>
                <td className="px-3 py-2 text-center"><input disabled={!canExams} type="checkbox" checked={!!it.resultat_disponible} onChange={(e) => saveItem(it.id, { resultat_disponible: e.target.checked })} /></td>
                <td className="px-3 py-2"><input disabled={!canExams} type="date" value={it.date_realisation ?? ""} onChange={(e) => saveItem(it.id, { date_realisation: e.target.value || null })} className="rounded-md border bg-background px-2 py-1 text-xs" /></td>
                <td className="px-3 py-2">
                  {it.fichier_url ? <span className="text-xs text-emerald-600">Joint</span> : "—"}
                  {canExams && <input type="file" onChange={(e) => e.target.files?.[0] && upload(it, e.target.files[0])} className="block w-40 text-xs" />}
                </td>
                <td className="px-3 py-2"><input disabled={!canExams} defaultValue={it.observation ?? ""} onBlur={(e) => saveItem(it.id, { observation: e.target.value || null })} className="w-full rounded-md border bg-background px-2 py-1 text-xs" /></td>
                {canExams && <td className="px-3 py-2 text-right"><button onClick={() => supprimer(it)} className="rounded-md border bg-card px-2 py-1 text-xs hover:bg-destructive/10 hover:text-destructive">Retirer</button></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RealisationTab({ vpa, canManage, saving, save }: { vpa: Vpa; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void>; onPatientChange?: (p: Record<string, unknown>) => void }) {
  const [f, setF] = useState<Vpa>(vpa);
  useEffect(() => { setF(vpa); }, [vpa]);
  const upd = (k: string, v: unknown) => setF((s: Vpa) => ({ ...s, [k]: v }));

  const submit = () => save({
    atcd_medicaux: f.atcd_medicaux, atcd_chirurgicaux: f.atcd_chirurgicaux, atcd_anesthesiques: f.atcd_anesthesiques,
    allergies: f.allergies, asthme: f.asthme, cardiopathie: f.cardiopathie, epilepsie: f.epilepsie, drepanocytose: f.drepanocytose, diabete: f.diabete,
    traitements_en_cours: f.traitements_en_cours, autres_pathologies: f.autres_pathologies,
    poids: f.poids, taille: f.taille, temperature: f.temperature,
    ta_systolique: f.ta_systolique, ta_diastolique: f.ta_diastolique, frequence_cardiaque: f.frequence_cardiaque,
    frequence_respiratoire: f.frequence_respiratoire, spo2: f.spo2,
    etat_general: f.etat_general, exam_cardio: f.exam_cardio, exam_respi: f.exam_respi, exam_neuro: f.exam_neuro, observations_cliniques: f.observations_cliniques,
    mallampati: f.mallampati, ouverture_buccale: f.ouverture_buccale, mobilite_cervicale: f.mobilite_cervicale, dentition: f.dentition,
    intubation_difficile: f.intubation_difficile, voies_aeriennes_observation: f.voies_aeriennes_observation,
    asa: f.asa, risque_anesthesique: f.risque_anesthesique, jeune_conforme: f.jeune_conforme,
    heure_dernier_solide: f.heure_dernier_solide, heure_dernier_liquide: f.heure_dernier_liquide,
    type_anesthesie: f.type_anesthesie, technique_ventilation: f.technique_ventilation, monitoring: f.monitoring,
    premedication: f.premedication, antibioprophylaxie: f.antibioprophylaxie,
    besoin_produits_sanguins: f.besoin_produits_sanguins, besoin_reanimation_postop: f.besoin_reanimation_postop, admission_soins_intensifs: f.admission_soins_intensifs,
    date_realisation_vpa: f.date_realisation_vpa ?? new Date().toISOString().slice(0, 10),
  }, "VPA enregistrée");

  const cls = "w-full rounded-md border bg-background px-3 py-2 text-sm";
  const dis = !canManage;
  const bool = (k: string) => <label className="flex items-center gap-2 text-xs"><input disabled={dis} type="checkbox" checked={!!f[k]} onChange={(e) => upd(k, e.target.checked)} /> Oui</label>;

  const toggleType = (t: string) => {
    const cur: string[] = Array.isArray(f.type_anesthesie) ? f.type_anesthesie : [];
    upd("type_anesthesie", cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]);
  };

  return (
    <div className="space-y-4 rounded-md border bg-card p-4">
      <Section title="Antécédents">
        <Field label="Médicaux"><textarea disabled={dis} value={f.atcd_medicaux ?? ""} onChange={(e) => upd("atcd_medicaux", e.target.value)} rows={2} className={cls} /></Field>
        <Field label="Chirurgicaux"><textarea disabled={dis} value={f.atcd_chirurgicaux ?? ""} onChange={(e) => upd("atcd_chirurgicaux", e.target.value)} rows={2} className={cls} /></Field>
        <Field label="Anesthésiques"><textarea disabled={dis} value={f.atcd_anesthesiques ?? ""} onChange={(e) => upd("atcd_anesthesiques", e.target.value)} rows={2} className={cls} /></Field>
        <Field label="Allergies connues"><input disabled={dis} value={f.allergies ?? ""} onChange={(e) => upd("allergies", e.target.value)} className={cls} /></Field>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Field label="Asthme">{bool("asthme")}</Field>
          <Field label="Cardiopathie">{bool("cardiopathie")}</Field>
          <Field label="Épilepsie">{bool("epilepsie")}</Field>
          <Field label="Drépanocytose">{bool("drepanocytose")}</Field>
          <Field label="Diabète">{bool("diabete")}</Field>
        </div>
        <Field label="Traitements en cours"><textarea disabled={dis} value={f.traitements_en_cours ?? ""} onChange={(e) => upd("traitements_en_cours", e.target.value)} rows={2} className={cls} /></Field>
        <Field label="Autres pathologies"><textarea disabled={dis} value={f.autres_pathologies ?? ""} onChange={(e) => upd("autres_pathologies", e.target.value)} rows={2} className={cls} /></Field>
      </Section>

      <Section title="Constantes">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Poids (kg)"><input disabled={dis} type="number" step="0.1" value={f.poids ?? ""} onChange={(e) => upd("poids", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="Taille (cm)"><input disabled={dis} type="number" step="0.1" value={f.taille ?? ""} onChange={(e) => upd("taille", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="Température (°C)"><input disabled={dis} type="number" step="0.1" value={f.temperature ?? ""} onChange={(e) => upd("temperature", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="SpO₂ (%)"><input disabled={dis} type="number" value={f.spo2 ?? ""} onChange={(e) => upd("spo2", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="TA systolique"><input disabled={dis} type="number" value={f.ta_systolique ?? ""} onChange={(e) => upd("ta_systolique", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="TA diastolique"><input disabled={dis} type="number" value={f.ta_diastolique ?? ""} onChange={(e) => upd("ta_diastolique", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="FC (bpm)"><input disabled={dis} type="number" value={f.frequence_cardiaque ?? ""} onChange={(e) => upd("frequence_cardiaque", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="FR (/min)"><input disabled={dis} type="number" value={f.frequence_respiratoire ?? ""} onChange={(e) => upd("frequence_respiratoire", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
        </div>
      </Section>

      <Section title="Examen clinique">
        <Field label="État général"><input disabled={dis} value={f.etat_general ?? ""} onChange={(e) => upd("etat_general", e.target.value)} className={cls} /></Field>
        <Field label="Cardiovasculaire"><input disabled={dis} value={f.exam_cardio ?? ""} onChange={(e) => upd("exam_cardio", e.target.value)} className={cls} /></Field>
        <Field label="Respiratoire"><input disabled={dis} value={f.exam_respi ?? ""} onChange={(e) => upd("exam_respi", e.target.value)} className={cls} /></Field>
        <Field label="Neurologique"><input disabled={dis} value={f.exam_neuro ?? ""} onChange={(e) => upd("exam_neuro", e.target.value)} className={cls} /></Field>
        <Field label="Observations générales"><textarea disabled={dis} value={f.observations_cliniques ?? ""} onChange={(e) => upd("observations_cliniques", e.target.value)} rows={2} className={cls} /></Field>
      </Section>

      <Section title="Voies aériennes">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Mallampati">
            <SearchableSelect disabled={dis} value={f.mallampati ?? ""} onChange={(e) => upd("mallampati", e.target.value ? Number(e.target.value) : null)} className={cls}>
              <option value="">—</option>
              <option value="1">I</option><option value="2">II</option><option value="3">III</option><option value="4">IV</option>
            </SearchableSelect>
          </Field>
          <Field label="Ouverture buccale"><input disabled={dis} value={f.ouverture_buccale ?? ""} onChange={(e) => upd("ouverture_buccale", e.target.value)} className={cls} /></Field>
          <Field label="Mobilité cervicale"><input disabled={dis} value={f.mobilite_cervicale ?? ""} onChange={(e) => upd("mobilite_cervicale", e.target.value)} className={cls} /></Field>
          <Field label="Dentition"><input disabled={dis} value={f.dentition ?? ""} onChange={(e) => upd("dentition", e.target.value)} className={cls} /></Field>
          <Field label="Difficulté d'intubation prévisible">
            <SearchableSelect disabled={dis} value={f.intubation_difficile === null || f.intubation_difficile === undefined ? "" : String(f.intubation_difficile)} onChange={(e) => upd("intubation_difficile", e.target.value === "" ? null : e.target.value === "true")} className={cls}>
              <option value="">—</option><option value="true">Oui</option><option value="false">Non</option>
            </SearchableSelect>
          </Field>
          <Field label="Observation"><input disabled={dis} value={f.voies_aeriennes_observation ?? ""} onChange={(e) => upd("voies_aeriennes_observation", e.target.value)} className={cls} /></Field>
        </div>
      </Section>

      <Section title="Évaluation anesthésique">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Classification ASA">
            <SearchableSelect disabled={dis} value={f.asa ?? ""} onChange={(e) => upd("asa", e.target.value || null)} className={cls}>
              <option value="">—</option><option>I</option><option>II</option><option>III</option><option>IV</option><option>V</option>
            </SearchableSelect>
          </Field>
          <Field label="Risque anesthésique">
            <SearchableSelect disabled={dis} value={f.risque_anesthesique ?? ""} onChange={(e) => upd("risque_anesthesique", e.target.value || null)} className={cls}>
              <option value="">—</option><option value="faible">Faible</option><option value="modere">Modéré</option><option value="eleve">Élevé</option>
            </SearchableSelect>
          </Field>
          <Field label="Jeûne préopératoire conforme">
            <SearchableSelect disabled={dis} value={f.jeune_conforme === null || f.jeune_conforme === undefined ? "" : String(f.jeune_conforme)} onChange={(e) => upd("jeune_conforme", e.target.value === "" ? null : e.target.value === "true")} className={cls}>
              <option value="">—</option><option value="true">Oui</option><option value="false">Non</option>
            </SearchableSelect>
          </Field>
          <Field label="Heure dernier solide"><input disabled={dis} type="time" value={f.heure_dernier_solide ?? ""} onChange={(e) => upd("heure_dernier_solide", e.target.value || null)} className={cls} /></Field>
          <Field label="Heure dernier liquide clair"><input disabled={dis} type="time" value={f.heure_dernier_liquide ?? ""} onChange={(e) => upd("heure_dernier_liquide", e.target.value || null)} className={cls} /></Field>
        </div>
      </Section>

      <Section title="Plan anesthésique">
        <Field label="Type d'anesthésie prévue">
          <div className="flex flex-wrap gap-2">
            {["generale","loco_regionale","rachianesthesie","peridurale","sedation","mixte"].map((t) => {
              const cur: string[] = Array.isArray(f.type_anesthesie) ? f.type_anesthesie : [];
              const on = cur.includes(t);
              return <button key={t} disabled={dis} type="button" onClick={() => toggleType(t)} className={`rounded-full border px-3 py-1 text-xs ${on ? "bg-primary text-primary-foreground" : "bg-card"}`}>{t.replace("_", " ")}</button>;
            })}
          </div>
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Technique de ventilation"><input disabled={dis} value={f.technique_ventilation ?? ""} onChange={(e) => upd("technique_ventilation", e.target.value)} className={cls} /></Field>
          <Field label="Monitoring prévu"><input disabled={dis} value={f.monitoring ?? ""} onChange={(e) => upd("monitoring", e.target.value)} className={cls} /></Field>
          <Field label="Prémédication"><input disabled={dis} value={f.premedication ?? ""} onChange={(e) => upd("premedication", e.target.value)} className={cls} /></Field>
          <Field label="Antibioprophylaxie"><input disabled={dis} value={f.antibioprophylaxie ?? ""} onChange={(e) => upd("antibioprophylaxie", e.target.value)} className={cls} /></Field>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Besoin produits sanguins">{bool("besoin_produits_sanguins")}</Field>
          <Field label="Réanimation postop">{bool("besoin_reanimation_postop")}</Field>
          <Field label="Admission soins intensifs">{bool("admission_soins_intensifs")}</Field>
        </div>
      </Section>

      {canManage && (
        <div className="flex justify-end">
          <button onClick={submit} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer la VPA</button>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(title.startsWith("Identité"));
  return (
    <div className="rounded-md border bg-muted/20">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-semibold hover:bg-accent/40">
        <span><ListChecks className="mr-1 inline h-4 w-4" />{title}</span>
        <span className={`text-xs transition ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      {open && <div className="space-y-3 border-t p-3">{children}</div>}
    </div>
  );
}

function DecisionTab({ vpa, canManage, saving, save, navigate, activeHospi }: { vpa: Vpa; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void>; navigate: ReturnType<typeof useNavigate>; activeHospi: { id: string; date_entree: string; service: string | null; lit: string | null } | null }) {
  const [decision, setDecision] = useState<string>(vpa.decision ?? "");
  const [motifCat, setMotifCat] = useState<string>(vpa.motif_categorie ?? "");
  const [motif, setMotif] = useState<string>(vpa.motif ?? "");
  const [reco, setReco] = useState<string>(vpa.recommandations ?? "");
  const [newDate, setNewDate] = useState<string>(vpa.nouvelle_date_proposee ?? "");
  const [newHeure, setNewHeure] = useState<string>(vpa.rdv_heure ?? "");
  const [traitOpen, setTraitOpen] = useState(false);
  const [rdvOpen, setRdvOpen] = useState(false);

  const needsMotif = decision === "non_validee" || decision === "reportee" || decision === "hospitaliser";
  const needsCat = decision === "non_validee" || decision === "reportee";
  const canSubmit = !!decision && (!needsMotif || (motif.trim() && (!needsCat || motifCat) && (decision !== "reportee" || newDate)));

  const submit = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const patch: any = {
      decision,
      motif_categorie: needsCat ? motifCat : null,
      motif: needsMotif ? motif : null,
      recommandations: reco || null,
      nouvelle_date_proposee: decision === "reportee" ? newDate : null,
      date_realisation_vpa: vpa.date_realisation_vpa ?? new Date().toISOString().slice(0, 10),
    };
    if (decision === "reportee" && newDate) {
      patch.rdv_date = newDate;
      if (newHeure) patch.rdv_heure = newHeure;
      patch.rdv_statut = "reporte";
    }
    save(patch, "Décision enregistrée");
  };

  return (
    <div className="space-y-4 rounded-md border bg-card p-4">
      <div className="flex flex-wrap gap-2">
        {[
          { v: "validee", label: "Apte", icon: CheckCircle2, cls: "border-emerald-300 hover:bg-emerald-50" },
          { v: "non_validee", label: "Inapte", icon: XCircle, cls: "border-rose-300 hover:bg-rose-50" },
          { v: "hospitaliser", label: "Hospitaliser", icon: BedDouble, cls: "border-indigo-300 hover:bg-indigo-50" },
          { v: "reportee", label: "Reporter", icon: AlertTriangle, cls: "border-amber-300 hover:bg-amber-50" },
        ].map((o) => {
          const on = decision === o.v;
          return (
            <button key={o.v} disabled={!canManage} onClick={() => setDecision(o.v)} className={`inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm ${on ? "bg-primary text-primary-foreground border-primary" : o.cls}`}>
              <o.icon className="h-4 w-4" />{o.label}
            </button>
          );
        })}
      </div>

      {needsMotif && (
        <div className="grid gap-3 sm:grid-cols-2">
          {needsCat && (
            <Field label="Catégorie du motif *">
              <MotifCategorieSelect value={motifCat} onChange={setMotifCat} disabled={!canManage} />
            </Field>
          )}
          {decision === "reportee" && (
            <>
              <Field label="Nouvelle date RDV VPA *">
                <input disabled={!canManage} type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </Field>
              <Field label="Heure du RDV">
                <input disabled={!canManage} type="time" value={newHeure} onChange={(e) => setNewHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </Field>
            </>
          )}
          <Field label={decision === "hospitaliser" ? "Motif d'hospitalisation *" : "Motif détaillé *"} className="sm:col-span-2">
            <textarea disabled={!canManage} value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </Field>
        </div>
      )}

      <Field label="Recommandations du médecin anesthésiste-réanimateur">
        <textarea disabled={!canManage} value={reco} onChange={(e) => setReco(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      </Field>

      {canManage && (
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => setTraitOpen(true)}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"
          >
            <Pill className="h-4 w-4" />Traitement
          </button>
          <button onClick={submit} disabled={saving || !canSubmit} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"><Save className="h-4 w-4" />Enregistrer la décision</button>
        </div>
      )}

      {vpa.decision === "validee" && (
        <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <span><CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-600" />Apte — vous pouvez programmer l'intervention.</span>
          <button onClick={async () => {
            await save({ consulte_par_chirurgien_le: new Date().toISOString() }, "Programmation lancée");
            navigate({ to: "/interventions", search: { tab: "programme", q: "", debut: "", fin: "", statut: "tous", type: "", chir: "", evo: "tous", openProgrammer: 1, patientId: vpa.patient_id, vpaId: vpa.id, diagnostic: vpa.diagnostic ?? "", indication: vpa.intervention_prevue ?? "" } as never });
          }} className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700">Programmer l'intervention</button>
        </div>
      )}

      {vpa.decision === "non_validee" && canManage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm">
          <span><XCircle className="mr-1 inline h-4 w-4 text-rose-600" />Inapte — clôturez la demande ou fixez un nouveau RDV pour continuer la VPA.</span>
          <div className="flex gap-2">
            <button
              onClick={async () => {
                if (!confirm("Clôturer définitivement cette demande VPA ?")) return;
                await save({ statut: "annulee" }, "Demande clôturée");
                navigate({ to: "/vpa", search: {} as never });
              }}
              className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-100"
            >
              Clôturer la demande
            </button>
            <button
              onClick={() => setRdvOpen(true)}
              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-3 py-1.5 text-xs text-white hover:bg-rose-700"
            >
              <CalendarClock className="h-3.5 w-3.5" /> Fixer un nouveau RDV
            </button>
          </div>
        </div>
      )}

      {vpa.decision === "hospitaliser" && activeHospi && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <span>
            <BedDouble className="mr-1 inline h-4 w-4 text-emerald-600" />
            Hospitalisé depuis le <b>{formatDate(activeHospi.date_entree)}</b>
            {activeHospi.service && <> — {activeHospi.service}</>}
            {activeHospi.lit && <> / Lit {activeHospi.lit}</>}
          </span>
          <Link to="/hospitalisations/$id" params={{ id: activeHospi.id }} className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700">Ouvrir l'hospitalisation</Link>
        </div>
      )}

      {vpa.decision === "hospitaliser" && !activeHospi && (
        <div className="flex items-center justify-between rounded-md border border-indigo-200 bg-indigo-50 p-3 text-sm">
          <span><BedDouble className="mr-1 inline h-4 w-4 text-indigo-600" />À hospitaliser — retrouvez ce patient en haut de la liste des hospitalisations.</span>
          <button onClick={() => navigate({ to: "/hospitalisations/nouveau", search: { patient_id: vpa.patient_id, diagnostic: vpa.diagnostic ?? "", motif: vpa.motif ?? "" } as never })} className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700">Hospitaliser</button>
        </div>
      )}

      <TraitementVpaDialog
        open={traitOpen}
        vpaId={vpa.id}
        onClose={() => setTraitOpen(false)}
        patientId={vpa.patient_id}
        patientLabel={vpa.patient ? `${vpa.patient.prenom} ${vpa.patient.nom}` : undefined}
      />

      <ReprogrammerVpaDialog
        open={rdvOpen}
        onClose={() => setRdvOpen(false)}
        onConfirm={async (d, h) => {
          await save({
            decision: null,
            motif: null,
            motif_categorie: null,
            nouvelle_date_proposee: null,
            date_realisation_vpa: null,
            rdv_date: d,
            rdv_heure: h || null,
            rdv_statut: "fixe",
          }, "Nouveau RDV VPA fixé");
          setRdvOpen(false);
        }}
      />
    </div>
  );
}

function ReprogrammerVpaDialog({ open, onClose, onConfirm }: { open: boolean; onClose: () => void; onConfirm: (date: string, heure: string) => Promise<void> | void }) {
  const [date, setDate] = useState<string>(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  const [heure, setHeure] = useState<string>("09:00");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nouveau RDV pour poursuivre la VPA</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Heure</span>
            <input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button
            disabled={!date || busy}
            onClick={async () => { setBusy(true); try { await onConfirm(date, heure); } finally { setBusy(false); } }}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            <CalendarClock className="h-4 w-4" />{busy ? "…" : "Fixer le RDV"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Fiche d'anesthésie (nouveaux champs) ----------
type OptItem = { value: string; label: string };

function ExtensibleChipsMulti({ table, disabled, values, onChange, seed }: {
  table: "vpa_plan_generale_options" | "vpa_plan_locoregionale_options";
  disabled?: boolean;
  values: string[];
  onChange: (v: string[]) => void;
  seed: OptItem[];
}) {
  const [items, setItems] = useState<OptItem[]>(seed);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const load = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase.from(table) as any).select("value,label").order("label");
    if (Array.isArray(data) && data.length) setItems(data as OptItem[]);
  }, [table]);
  useEffect(() => { load(); }, [load]);
  const toggle = (v: string) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  const add = async () => {
    const lbl = label.trim();
    if (!lbl) return toast.error("Libellé requis");
    const val = slugify(lbl);
    if (!val) return toast.error("Libellé invalide");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from(table) as any).insert({ value: val, label: lbl });
    if (error) { toast.error(error.message); return; }
    toast.success("Ajouté");
    setLabel(""); setAdding(false);
    await load();
    onChange([...values, val]);
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {items.map((o) => (
          <button key={o.value} type="button" disabled={disabled} onClick={() => toggle(o.value)}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${values.includes(o.value) ? "bg-primary text-primary-foreground" : "bg-card"}`}>
            {o.label}
          </button>
        ))}
        {!disabled && (
          <button type="button" onClick={() => setAdding((s) => !s)} className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-xs hover:bg-accent">
            <Plus className="h-3 w-3" />Ajouter
          </button>
        )}
      </div>
      {adding && !disabled && (
        <div className="flex gap-2">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nouveau libellé" className="flex-1 rounded-md border bg-background px-2 py-1 text-xs" />
          <button type="button" onClick={add} className="rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground">OK</button>
        </div>
      )}
    </div>
  );
}

function FicheTab({ vpa, patient, canManage, saving, save, onPatientChange }: { vpa: Vpa; patient: { id: string; prenom: string; nom: string; numero_dossier: string; sexe: string | null; date_naissance: string | null; tranche_age?: string | null } | null; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void>; onPatientChange?: (p: Record<string, unknown>) => void }) {
  const [f, setF] = useState<Vpa>(() => withVpaDefaults(vpa));
  useEffect(() => { setF((x: Vpa) => ({ ...x, date_fiche: vpa.date_fiche })); }, [vpa.date_fiche]);
  useEffect(() => { setF(withVpaDefaults(vpa)); }, [vpa]);
  const [mode, setMode] = useState<"edit" | "view">(vpa.date_realisation_vpa ? "view" : "edit");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (mode !== "view") return;
    let cancelled = false;
    let u: string | null = null;
    generateFicheAnesthesiePdf(vpa, patient).then((doc) => {
      if (cancelled) return;
      u = URL.createObjectURL(doc.output("blob"));
      setPreviewUrl(u);
    });
    return () => { cancelled = true; if (u) URL.revokeObjectURL(u); };
  }, [mode, vpa, patient]);
  const upd = (k: string, v: unknown) => setF((s: Vpa) => ({ ...s, [k]: v }));
  const labRefs = useLabReferences();
  const [prescOpen, setPrescOpen] = useState(false);
  const cls = "w-full rounded-md border bg-background px-3 py-2 text-sm";
  const dis = !canManage;

  // Pré-remplir depuis la dernière consultation + hospitalisation active + antécédents patient
  const prefill = async () => {
    if (!patient) return;
    const patch: Record<string, unknown> = {};
    // Antécédents patient
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: p } = await (supabase.from("patients") as any).select("*").eq("id", patient.id).maybeSingle();
    if (p) {
      const map: Array<[string, string]> = [
        ["atcd_medicaux","atcd_medicaux"],
        ["atcd_chirurgicaux","atcd_chirurgicaux"],
        ["atcd_allergiques","allergies_precision"],
        ["atcd_medicamenteux","traitements_en_cours"],
        ["atcd_anesthesiques","atcd_anesthesiques"],
        ["atcd_transfusion","atcd_transfusion"],
        ["atcd_grossesse","atcd_grossesse"],
        ["atcd_phlebite","atcd_phlebite"],
        ["atcd_affection_renale","atcd_affection_renale"],
        ["atcd_chimiotherapie","atcd_chimiotherapie"],
      ];
      for (const [src, dst] of map) {
        if (canPrefillVpaField(f, vpa, dst) && p[src]) patch[dst] = p[src];
      }
    }
    // Dernière consultation → diagnostic + antécédents éventuels
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: c } = await (supabase.from("consultations") as any).select("*").eq("patient_id", patient.id).is("deleted_at", null).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
    if (c) {
      if (c.diagnostic_principal && !f.diagnostic) patch.diagnostic = c.diagnostic_principal;
      if (c.diagnostic_principal && !f.diagnostic_intervention) patch.diagnostic_intervention = c.diagnostic_principal;
      const map2: Array<[string, string]> = [
        ["atcd_medicaux","atcd_medicaux"],
        ["atcd_chirurgicaux","atcd_chirurgicaux"],
        ["atcd_anesthesiques","atcd_anesthesiques"],
        ["atcd_transfusion","atcd_transfusion"],
        ["atcd_grossesse","atcd_grossesse"],
        ["atcd_phlebite","atcd_phlebite"],
        ["atcd_affection_renale","atcd_affection_renale"],
        ["atcd_chimiotherapie","atcd_chimiotherapie"],
        ["traitements_en_cours","traitements_en_cours"],
        ["allergies_precision","allergies_precision"],
      ];
      for (const [src, dst] of map2) {
        if (!patch[dst] && canPrefillVpaField(f, vpa, dst) && c[src]) patch[dst] = c[src];
      }
      if (c.diabete === true && !f.diabete) patch.diabete = true;
      if (c.asthme === true && !f.asthme) patch.asthme = true;
    }
    // Hospitalisation en cours → service + date d'entrée
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: h } = await (supabase.from("hospitalisations") as any).select("service,date_entree,statut").eq("patient_id", patient.id).is("deleted_at", null).order("date_entree", { ascending: false }).limit(1).maybeSingle();
    if (h?.service && !f.service) patch.service = h.service;
    if (h?.date_entree && !f.date_entree_hospitalisation) patch.date_entree_hospitalisation = h.date_entree;
    if (Object.keys(patch).length === 0) { toast.info("Rien à pré-remplir."); return; }
    setF((s: Vpa) => ({ ...s, ...patch }));
    toast.success("Champs pré-remplis (non enregistrés)");
  };

  const submit = async () => { await save({
    date_fiche: f.date_fiche || new Date().toISOString().slice(0, 10),
    date_realisation_vpa: f.date_realisation_vpa || new Date().toISOString().slice(0, 10),
    numero_vpa_libre: f.numero_vpa_libre || null,
    anesthesiste_nom: f.anesthesiste_nom?.trim() || null,
    profession: f.profession || null,
    service: f.service || null,
    date_entree_hospitalisation: f.date_entree_hospitalisation || null,
    diagnostic_intervention: f.diagnostic_intervention || null,
    urgence: typeof f.urgence === "boolean" ? f.urgence : null,
    // Antécédents étendus
    atcd_medicaux: f.atcd_medicaux, atcd_chirurgicaux: f.atcd_chirurgicaux, atcd_anesthesiques: f.atcd_anesthesiques,
    atcd_transfusion: f.atcd_transfusion || null,
    atcd_grossesse: f.atcd_grossesse || null,
    atcd_phlebite: f.atcd_phlebite || null,
    atcd_affection_renale: f.atcd_affection_renale || null,
    atcd_chimiotherapie: f.atcd_chimiotherapie || null,
    atcd_autres: f.atcd_autres || null,
    allergies_precision: f.allergies_precision || null,
    diabete: f.diabete, asthme: f.asthme, allergies: f.allergies,
    traitements_en_cours: f.traitements_en_cours,
    // Plan anesthésique
    plan_types: Array.isArray(f.plan_types) ? f.plan_types : [],
    plan_generale_details: Array.isArray(f.plan_generale_details) ? f.plan_generale_details : [],
    plan_locoregionale_details: Array.isArray(f.plan_locoregionale_details) ? f.plan_locoregionale_details : [],
    technique_ventilation: f.technique_ventilation || null,
    monitoring_prevu: f.monitoring_prevu || null,
    premedication: f.premedication || null,
    antibioprophylaxie: f.antibioprophylaxie || null,
    antibiotherapie: f.antibiotherapie || null,
    besoin_produits_sanguins: !!f.besoin_produits_sanguins,
    reanimation_postop: !!f.reanimation_postop,
    admission_soins_intensifs: !!f.admission_soins_intensifs,
    // Examen
    poids: f.poids, taille: f.taille, temperature: f.temperature,
    etat_general_tags: Array.isArray(f.etat_general_tags) ? f.etat_general_tags : null,
    asa: f.asa || null,
    muqueuses: f.muqueuses || null,
    pouls: f.pouls ?? null,
    ta_systolique: f.ta_systolique ?? null, ta_diastolique: f.ta_diastolique ?? null,
    appareil_respiratoire: f.appareil_respiratoire || null,
    appareil_circulatoire: f.appareil_circulatoire || null,
    veines: f.veines || null,
    appareil_digestif: f.appareil_digestif || null,
    bouche: f.bouche || null,
    mallampati: f.mallampati ?? null,
    appareil_urinaire: f.appareil_urinaire || null,
    date_demande_examens: f.date_demande_examens || null,
    date_resultats_examens: f.date_resultats_examens || null,
    dents: f.dents || null,
    prothese: f.prothese || null,
    endocrines: f.endocrines || null,
    colonne_vertebrale: f.colonne_vertebrale || null,
    systeme_nerveux: f.systeme_nerveux || null,
    psychisme: f.psychisme || null,
    groupe_sanguin: f.groupe_sanguin || null,
    // Laboratoire
    ...Object.fromEntries(LAB_FIELDS.map((L) => [L.key, (f[L.key] as string | null) || null])),
    lab_autres: (Array.isArray(f.lab_autres) ? f.lab_autres : []).filter((x: ExamenAutre) => x?.libelle),
    lab_unites: f.lab_unites && typeof f.lab_unites === "object" ? f.lab_unites : {},
    lab_nfs: parseNfs(f.lab_nfs),
  }, "Fiche d'anesthésie enregistrée — VPA réalisée"); setMode("view"); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const telecharger = async () => {
    const doc = await generateFicheAnesthesiePdf(f, patient);
    const nom = patient ? `${patient.nom}_${patient.prenom}` : "vpa";
    doc.save(`Fiche_anesthesie_${nom}_${new Date().toISOString().slice(0, 10)}.pdf`);
  };
  const imprimer = async () => {
    const doc = await generateFicheAnesthesiePdf(f, patient);
    doc.autoPrint();
    window.open(doc.output("bloburl"), "_blank");
  };

  const tags: string[] = Array.isArray(f.etat_general_tags) ? f.etat_general_tags : [];
  const toggleTag = (t: string) => upd("etat_general_tags", tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]);

  if (mode === "view") {
    const url = previewUrl;
    return (
      <div className="space-y-3 rounded-md border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm"><span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">Réalisée</span> <span className="ml-2 text-muted-foreground">Fiche du {formatDate(vpa.date_realisation_vpa || vpa.date_fiche)}</span></div>
          <div className="flex flex-wrap gap-2">
            {canManage && <button onClick={() => setMode("edit")} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent"><Pencil className="h-3.5 w-3.5" />Modifier la fiche</button>}
            <button onClick={telecharger} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent"><Download className="h-3.5 w-3.5" />Télécharger PDF</button>
            <button onClick={imprimer} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground hover:bg-primary/90"><Printer className="h-3.5 w-3.5" />Imprimer</button>
          </div>
        </div>
        {url ? <iframe title="Fiche d'anesthésie" src={url} className="h-[80vh] w-full rounded-md border" /> : <div className="text-sm text-muted-foreground">Préparation de l'aperçu…</div>}
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-md border bg-card p-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {vpa.date_realisation_vpa && <button onClick={() => { setF(vpa); setMode("view"); }} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Annuler la modification</button>}
        {canManage && <button onClick={prefill} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Pré-remplir</button>}
        <button onClick={telecharger} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent"><Download className="h-3.5 w-3.5" />Fiche PDF</button>
        <button onClick={imprimer} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent"><Printer className="h-3.5 w-3.5" />Imprimer</button>
        {canManage && <button onClick={submit} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-3.5 w-3.5" />Enregistrer</button>}
      </div>


      <Section title="Identité & contexte">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="N° VPA (auto)"><ReadOnly value={f.numero_vpa ?? "—"} /></Field>
          <Field label="N° VPA (libre)"><input disabled={dis} value={f.numero_vpa_libre ?? ""} onChange={(e) => upd("numero_vpa_libre", e.target.value)} className={cls} /></Field>
          <Field label="Date de la fiche"><input disabled={dis} type="date" value={f.date_fiche ?? ""} onChange={(e) => upd("date_fiche", e.target.value)} className={cls} /></Field>
          <Field label="Médecin anesthésiste"><input disabled={dis} value={f.anesthesiste_nom ?? ""} onChange={(e) => upd("anesthesiste_nom", e.target.value)} className={cls} /></Field>
          <Field label="Patient"><ReadOnly value={patient ? `${patient.prenom} ${patient.nom}` : "—"} /></Field>
          <Field label="Sexe / Âge"><ReadOnly value={`${patient?.sexe ?? "—"} · ${ageDisplay({ date_naissance: patient?.date_naissance ?? null })}`} /></Field>
          <Field label="Service"><input disabled={dis} value={f.service ?? ""} onChange={(e) => upd("service", e.target.value)} className={cls} /></Field>
          <Field label="Date d'entrée"><input disabled={dis} type="date" value={f.date_entree_hospitalisation ?? ""} onChange={(e) => upd("date_entree_hospitalisation", e.target.value)} className={cls} /></Field>
          <Field label="Urgence">
            <SearchableSelect disabled={dis} value={f.urgence === null || f.urgence === undefined ? "" : String(f.urgence)} onChange={(e) => upd("urgence", e.target.value === "" ? null : e.target.value === "true")} className={cls}>
              <option value="">—</option><option value="true">Oui</option><option value="false">Non</option>
            </SearchableSelect>
          </Field>
          <Field label="Profession"><input disabled={dis} value={f.profession ?? ""} onChange={(e) => upd("profession", e.target.value)} className={cls} /></Field>
          <Field label="Diagnostic" className="sm:col-span-2"><input disabled={dis} value={f.diagnostic ?? ""} onChange={(e) => upd("diagnostic", e.target.value)} className={cls} /></Field>
          <div className="sm:col-span-3"><PathologieCombobox label="Diagnostic d'intervention" value={f.diagnostic_intervention ?? ""} onChange={(v) => upd("diagnostic_intervention", v)} placeholder="Choisir dans la liste ou saisir une nouvelle pathologie…" /></div>
        </div>
      </Section>

      <Section title="Antécédents">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Médicaux"><textarea disabled={dis} value={f.atcd_medicaux ?? ""} onChange={(e) => upd("atcd_medicaux", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Chirurgicaux"><textarea disabled={dis} value={f.atcd_chirurgicaux ?? ""} onChange={(e) => upd("atcd_chirurgicaux", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Anesthésiques"><textarea disabled={dis} value={f.atcd_anesthesiques ?? ""} onChange={(e) => upd("atcd_anesthesiques", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Transfusion"><textarea disabled={dis} value={f.atcd_transfusion ?? ""} onChange={(e) => upd("atcd_transfusion", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Obstétricaux"><textarea disabled={dis} value={f.atcd_grossesse ?? ""} onChange={(e) => upd("atcd_grossesse", e.target.value)} rows={2} className={cls} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Diabète"><label className="flex items-center gap-2 text-xs"><input disabled={dis} type="checkbox" checked={!!f.diabete} onChange={(e) => upd("diabete", e.target.checked)} /> {f.diabete ? "Oui" : "RAS"}</label></Field>
            <Field label="Asthme"><label className="flex items-center gap-2 text-xs"><input disabled={dis} type="checkbox" checked={!!f.asthme} onChange={(e) => upd("asthme", e.target.checked)} /> Oui</label></Field>
          </div>
          <Field label="Allergies (préciser)"><textarea disabled={dis} value={f.allergies_precision ?? ""} onChange={(e) => upd("allergies_precision", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Phlébite"><textarea disabled={dis} value={f.atcd_phlebite ?? ""} onChange={(e) => upd("atcd_phlebite", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Affection rénale"><textarea disabled={dis} value={f.atcd_affection_renale ?? ""} onChange={(e) => upd("atcd_affection_renale", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Traitement en cours"><textarea disabled={dis} value={f.traitements_en_cours ?? ""} onChange={(e) => upd("traitements_en_cours", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Chimiothérapie" className="sm:col-span-2"><textarea disabled={dis} value={f.atcd_chimiotherapie ?? ""} onChange={(e) => upd("atcd_chimiotherapie", e.target.value)} rows={2} className={cls} /></Field>
          <Field label="Autre" className="sm:col-span-2"><textarea disabled={dis} value={f.atcd_autres ?? ""} onChange={(e) => upd("atcd_autres", e.target.value)} rows={2} placeholder="Autres antécédents (saisie libre)" className={cls} /></Field>
        </div>
      </Section>

      <Section title="Examen clinique">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Poids (kg)"><input disabled={dis} type="number" step="0.1" value={f.poids ?? ""} onChange={(e) => upd("poids", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="Taille (cm)"><input disabled={dis} type="number" step="0.1" value={f.taille ?? ""} onChange={(e) => upd("taille", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="Température (°C)"><input disabled={dis} type="number" step="0.1" value={f.temperature ?? ""} onChange={(e) => upd("temperature", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="ASA">
            <SearchableSelect disabled={dis} value={f.asa ?? ""} onChange={(e) => upd("asa", e.target.value || null)} className={cls}>
              <option value="">—</option>{ASA_VALUES.map((v) => <option key={v} value={v}>{v}</option>)}
            </SearchableSelect>
          </Field>
        </div>
        <Field label="État général">
          <div className="flex flex-wrap gap-1.5">
            {ETAT_GENERAL_TAGS.map((t) => (
              <button key={t} type="button" disabled={dis} onClick={() => toggleTag(t)} className={`rounded-full border px-2.5 py-0.5 text-xs capitalize ${tags.includes(t) ? "bg-primary text-primary-foreground" : "bg-card"}`}>{t}</button>
            ))}
          </div>
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Muqueuses"><input disabled={dis} value={f.muqueuses ?? ""} onChange={(e) => upd("muqueuses", e.target.value)} className={cls} /></Field>
          <Field label="Pouls (bpm)"><input disabled={dis} type="number" value={f.pouls ?? ""} onChange={(e) => upd("pouls", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="Groupe sanguin">
            <SearchableSelect disabled={dis} value={f.groupe_sanguin ?? ""} onChange={(e) => upd("groupe_sanguin", e.target.value || null)} className={cls}>
              <option value="">—</option>{GROUPES_SANGUINS.map((v) => <option key={v} value={v}>{v}</option>)}
            </SearchableSelect>
          </Field>
          <Field label="TA systolique"><input disabled={dis} type="number" value={f.ta_systolique ?? ""} onChange={(e) => upd("ta_systolique", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="TA diastolique"><input disabled={dis} type="number" value={f.ta_diastolique ?? ""} onChange={(e) => upd("ta_diastolique", e.target.value ? Number(e.target.value) : null)} className={cls} /></Field>
          <Field label="Mallampati">
            <SearchableSelect disabled={dis} value={f.mallampati ?? ""} onChange={(e) => upd("mallampati", e.target.value ? Number(e.target.value) : null)} className={cls}>
              <option value="">—</option><option value="1">I</option><option value="2">II</option><option value="3">III</option><option value="4">IV</option>
            </SearchableSelect>
          </Field>
          <Field label="Appareil respiratoire"><input disabled={dis} value={f.appareil_respiratoire ?? ""} onChange={(e) => upd("appareil_respiratoire", e.target.value)} className={cls} /></Field>
          <Field label="Appareil circulatoire"><input disabled={dis} value={f.appareil_circulatoire ?? ""} onChange={(e) => upd("appareil_circulatoire", e.target.value)} className={cls} /></Field>
          <Field label="Veines"><input disabled={dis} value={f.veines ?? ""} onChange={(e) => upd("veines", e.target.value)} className={cls} /></Field>
          <Field label="Appareil digestif"><input disabled={dis} value={f.appareil_digestif ?? ""} onChange={(e) => upd("appareil_digestif", e.target.value)} className={cls} /></Field>
          <Field label="Bouche"><input disabled={dis} value={f.bouche ?? ""} onChange={(e) => upd("bouche", e.target.value)} className={cls} /></Field>
          <Field label="Appareil urinaire"><input disabled={dis} value={f.appareil_urinaire ?? ""} onChange={(e) => upd("appareil_urinaire", e.target.value)} className={cls} /></Field>
          <Field label="Dents"><input disabled={dis} value={f.dents ?? ""} onChange={(e) => upd("dents", e.target.value)} className={cls} /></Field>
          <Field label="Prothèse"><input disabled={dis} value={f.prothese ?? ""} onChange={(e) => upd("prothese", e.target.value)} className={cls} /></Field>
          <Field label="Endocrines"><input disabled={dis} value={f.endocrines ?? ""} onChange={(e) => upd("endocrines", e.target.value)} className={cls} /></Field>
          <Field label="Colonne vertébrale"><input disabled={dis} value={f.colonne_vertebrale ?? ""} onChange={(e) => upd("colonne_vertebrale", e.target.value)} className={cls} /></Field>
          <Field label="Système nerveux" className="sm:col-span-3"><NeuroScoreField disabled={dis} value={f.systeme_nerveux ?? ""} onChange={(v) => upd("systeme_nerveux", v)} isChild={isChildPatient(patient)} cls={cls} /></Field>
          <Field label="Psychisme"><input disabled={dis} value={f.psychisme ?? ""} onChange={(e) => upd("psychisme", e.target.value)} className={cls} /></Field>
        </div>
      </Section>

      <Section title="Examens de laboratoire & imagerie">
        {patient && <PatientAgeFix patient={patient} onSaved={(x) => onPatientChange?.(x)} />}
        <div className="mb-3 flex flex-wrap items-end gap-3 text-xs">
          <label>Date de la demande<br /><input type="date" disabled={dis} value={f.date_demande_examens ?? ""} onChange={(e) => upd("date_demande_examens", e.target.value || null)} className={cls} /></label>
          <label>Date des résultats<br /><input type="date" disabled={dis} value={f.date_resultats_examens ?? ""} onChange={(e) => upd("date_resultats_examens", e.target.value || null)} className={cls} /></label>
          <div className="flex flex-wrap gap-2 pb-1">
            <DelaiPastille label="Demande → résultats" from={f.date_demande_examens} to={f.date_resultats_examens} />
            <DelaiPastille label="Résultats → VPA" from={f.date_resultats_examens} to={f.date_fiche || new Date().toISOString().slice(0, 10)} />
          </div>
        </div>
        <NfsFields value={parseNfs(f.lab_nfs)} onChange={(v) => upd("lab_nfs", v)} disabled={dis} />
        <div className="grid gap-3 sm:grid-cols-4">
          {LAB_FIELDS.filter((L) => !LEGACY_NFS_KEYS.includes(L.key) || f[L.key]).map((L) => (
            <Field key={L.key} label={L.label}>
              <LabValueInput examen={L.label} refs={labRefs} sexe={patient?.sexe} ageJours={ageJours(patient?.date_naissance, patient?.tranche_age)} disabled={dis} value={(f[L.key] as string | null) ?? ""} onChange={(v) => upd(L.key, v)} className={cls}
                unite={(f.lab_unites ?? {})[L.key] ?? null} onUniteChange={(u) => upd("lab_unites", { ...(f.lab_unites ?? {}), [L.key]: u })} />
            </Field>
          ))}
        </div>
        <ExamensAutresFields value={Array.isArray(f.lab_autres) ? f.lab_autres : []} onChange={(v: ExamenAutre[]) => upd("lab_autres", v)} disabled={dis} exclude={LAB_FIELDS.map((L) => L.label)} inputClass={cls}
          refs={labRefs} sexe={patient?.sexe} ageJours={ageJours(patient?.date_naissance, patient?.tranche_age)} />
      </Section>

      <Section title="Plan anesthésique">
        {(() => {
          const planTypes: string[] = Array.isArray(f.plan_types) ? f.plan_types : [];
          const togglePlan = (v: string) => upd("plan_types", planTypes.includes(v) ? planTypes.filter((x) => x !== v) : [...planTypes, v]);
          const generaleDetails: string[] = Array.isArray(f.plan_generale_details) ? f.plan_generale_details : [];
          const lrDetails: string[] = Array.isArray(f.plan_locoregionale_details) ? f.plan_locoregionale_details : [];
          const showGen = planTypes.includes("generale") || planTypes.includes("mixte");
          const showLr = planTypes.includes("loco_regionale") || planTypes.includes("mixte");
          return (
            <div className="space-y-4">
              <Field label="Type d'anesthésie prévue">
                <div className="flex flex-wrap gap-1.5">
                  {PLAN_ANESTH_TYPES.map((t) => (
                    <button key={t.value} type="button" disabled={dis} onClick={() => togglePlan(t.value)}
                      className={`rounded-full border px-2.5 py-0.5 text-xs ${planTypes.includes(t.value) ? "bg-primary text-primary-foreground" : "bg-card"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </Field>
              {showGen && (
                <Field label="Détails Anesthésie générale">
                  <ExtensibleChipsMulti table="vpa_plan_generale_options" disabled={dis} values={generaleDetails}
                    onChange={(v) => upd("plan_generale_details", v)}
                    seed={[{ value: "AG+IOT", label: "AG+IOT" }, { value: "AG+ML", label: "AG+ML" }, { value: "AG+MS", label: "AG+MS" }]} />
                </Field>
              )}
              {showLr && (
                <Field label="Détails Loco-régionale">
                  <ExtensibleChipsMulti table="vpa_plan_locoregionale_options" disabled={dis} values={lrDetails}
                    onChange={(v) => upd("plan_locoregionale_details", v)}
                    seed={[
                      { value: "RA", label: "RA" },
                      { value: "bloc_membre_superieur", label: "Bloc membre supérieur" },
                      { value: "bloc_membre_inferieur", label: "Bloc membre inférieur" },
                      { value: "blocs_parietaux", label: "Blocs pariétaux" },
                    ]} />
                </Field>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Technique de ventilation"><input disabled={dis} value={f.technique_ventilation ?? ""} onChange={(e) => upd("technique_ventilation", e.target.value)} className={cls} /></Field>
                <Field label="Monitoring prévu"><input disabled={dis} value={f.monitoring_prevu ?? ""} onChange={(e) => upd("monitoring_prevu", e.target.value)} className={cls} /></Field>
                <Field label="Prémédication"><input disabled={dis} value={f.premedication ?? ""} onChange={(e) => upd("premedication", e.target.value)} className={cls} /></Field>
                <Field label="Antibioprophylaxie"><input disabled={dis} value={f.antibioprophylaxie ?? ""} onChange={(e) => upd("antibioprophylaxie", e.target.value)} className={cls} /></Field>
                <Field label="Antibiothérapie" className="sm:col-span-2"><input disabled={dis} value={f.antibiotherapie ?? ""} onChange={(e) => upd("antibiotherapie", e.target.value)} className={cls} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Besoin produits sanguins"><label className="flex items-center gap-2 text-xs"><input disabled={dis} type="checkbox" checked={!!f.besoin_produits_sanguins} onChange={(e) => upd("besoin_produits_sanguins", e.target.checked)} /> Oui</label></Field>
                <Field label="Réanimation postop"><label className="flex items-center gap-2 text-xs"><input disabled={dis} type="checkbox" checked={!!f.reanimation_postop} onChange={(e) => upd("reanimation_postop", e.target.checked)} /> Oui</label></Field>
                <Field label="Admission soins intensifs"><label className="flex items-center gap-2 text-xs"><input disabled={dis} type="checkbox" checked={!!f.admission_soins_intensifs} onChange={(e) => upd("admission_soins_intensifs", e.target.checked)} /> Oui</label></Field>
              </div>
            </div>
          );
        })()}
      </Section>


      {prescOpen && patient && (
        <PrescriptionDialog open onClose={() => setPrescOpen(false)} patientId={patient.id} patientLabel={`${patient.prenom ?? ""} ${patient.nom ?? ""}`.trim()} diagnosticPrincipal={f.diagnostic ?? null} consultationId={f.consultation_id ?? undefined} vpaId={vpa.id} defaultTab="laboratoire" />
      )}
      {canManage && (
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setPrescOpen(true)} disabled={!patient} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Pill className="h-4 w-4" />Prescrire</button>
          <button onClick={submit} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer la fiche</button>
        </div>
      )}
    </div>
  );
}


function isChildPatient(p: { date_naissance: string | null; tranche_age?: string | null } | null): boolean {
  if (p?.date_naissance) {
    const d = new Date(p.date_naissance);
    if (!isNaN(d.getTime())) return (Date.now() - d.getTime()) / (365.25 * 864e5) < 5;
  }
  return /nourris|nouveau|0\s*-\s*[1-4]\s*an|< ?5/i.test(p?.tranche_age ?? "");
}

function parseNeuro(v: string) {
  const g = v.match(/Glasgow\s*(\d+)\/15(?:\s*\(E(\d)\s*V(\d)\s*M(\d)\))?/i);
  if (g) return { mode: "glasgow" as const, e: Number(g[2] ?? 4), vv: Number(g[3] ?? 5), m: Number(g[4] ?? 6), b: 5, extra: v.replace(g[0], "").replace(/^\s*[;,-]\s*/, "") };
  const b = v.match(/Blantyre\s*(\d)\/5/i);
  if (b) return { mode: "blantyre" as const, e: 4, vv: 5, m: 6, b: Number(b[1]), extra: v.replace(b[0], "").replace(/^\s*[;,-]\s*/, "") };
  return null;
}

function NeuroScoreField({ value, onChange, isChild, disabled, cls }: { value: string; onChange: (v: string) => void; isChild: boolean; disabled?: boolean; cls: string }) {
  const parsed = parseNeuro(value);
  const st = parsed ?? { mode: isChild ? "blantyre" as const : "glasgow" as const, e: 4, vv: 5, m: 6, b: 5, extra: value };
  const build = (n: typeof st) => {
    const core = n.mode === "glasgow" ? `Glasgow ${n.e + n.vv + n.m}/15 (E${n.e} V${n.vv} M${n.m})` : `Blantyre ${n.b}/5`;
    return n.extra.trim() ? `${core} ; ${n.extra.trim()}` : core;
  };
  useEffect(() => { if (!value && !disabled) onChange(build(st)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (patch: Partial<typeof st>) => onChange(build({ ...st, ...patch }));
  const sel = (label: string, k: "e" | "vv" | "m", max: number) => (
    <label className="flex items-center gap-1 text-xs">{label}
      <SearchableSelect disabled={disabled} value={st[k]} onChange={(e) => set({ [k]: Number(e.target.value) } as Partial<typeof st>)} className="rounded border bg-background px-1 py-1">
        {Array.from({ length: max }, (_, i) => max - i).map((n) => <option key={n} value={n}>{n}</option>)}
      </SearchableSelect></label>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border text-xs">
          {(["glasgow", "blantyre"] as const).map((m) => (
            <button key={m} type="button" disabled={disabled} onClick={() => set({ mode: m, e: 4, vv: 5, m: 6, b: 5 })} className={`px-3 py-1 ${st.mode === m ? "bg-primary text-primary-foreground" : "bg-background"}`}>{m === "glasgow" ? "Glasgow (≥ 5 ans)" : "Blantyre (< 5 ans)"}</button>
          ))}
        </div>
        {st.mode === "glasgow" ? (<>{sel("E", "e", 4)}{sel("V", "vv", 5)}{sel("M", "m", 6)}<span className="text-sm font-semibold">= {st.e + st.vv + st.m}/15</span></>) : (
          <label className="flex items-center gap-1 text-xs">Score
            <SearchableSelect disabled={disabled} value={st.b} onChange={(e) => set({ b: Number(e.target.value) })} className="rounded border bg-background px-1 py-1">
              {[5, 4, 3, 2, 1, 0].map((n) => <option key={n} value={n}>{n}</option>)}
            </SearchableSelect><span className="text-sm font-semibold">/5</span></label>
        )}
      </div>
      <input disabled={disabled} placeholder="Remarque (déficit, épilepsie…)" value={st.extra} onChange={(e) => set({ extra: e.target.value })} className={cls} />
    </div>
  );
}
