import { WhatsAppBouton } from "@/components/WhatsAppEnvoi";
import { upperName } from "@/lib/patient-name";
import { SearchableSelect } from "@/components/SearchableSelect";
import { loadVpaNumbers } from "@/lib/load-vpa-numbers";
import { resolveVpaNumber } from "@/lib/vpa-number";
import { PrescriptionList } from "@/components/PrescriptionList";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, DEVENIRS, STRUCTURES_REFERENCE, ageDisplay, typeAgeFor, trancheLabel, TRANCHES_AGE, sexeLabel } from "@/lib/medical";
import { ArrowLeft, Plus, Stethoscope, BedDouble, Scissors, Trash2, FileImage, FileText, Download, Pencil, Eye, Upload, Printer, CheckCircle2, Clock, ExternalLink, ArrowUpRight, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { DiagnosticsPicker, type Pathologie, loadConsultDiagnostics, saveConsultDiagnostics } from "@/components/DiagnosticsPicker";
import { OperativeReportDialog } from "@/components/OperativeReportDialog";
import { downloadOperativeReport, printOperativeReport, type OperativeReport } from "@/lib/operative-report-pdf";
import { SpecialtyPrescriptionDialog } from "@/components/SpecialtyPrescriptionDialog";
import { downloadSpecialtyPrescription, printSpecialtyPrescription, type SpecialtyKind, type SpecialtyPrescription, KIND_TITLES } from "@/lib/specialty-prescription-pdf";
import { downloadPrescriptionRecord, printPrescriptionRecord, viewPrescriptionRecord } from "@/lib/prescriptions-pdf";
import { downloadDossierCompletPdf } from "@/lib/dossier-complet-pdf";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { BackButton } from "@/components/BackButton";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { RendezVousDialog } from "@/components/RendezVousDialog";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { useIsSecretaire } from "@/hooks/use-role";
import { CalendarPlus } from "lucide-react";
import DocumentsTab from "@/components/patient/DocumentsTab";
import { ResumeTab } from "@/components/patient/ResumeTab";
import { ModifierHospitalisationDialog, useCanManageHospitalisations } from "@/components/HospitalisationActions";

function diffJours(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const d = (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;
  return Number.isFinite(d) ? Math.round(d) : null;
}
function joursLabel(n: number | null) {
  if (n == null) return "—";
  return `${n} j`;
}


const patientSearch = z.object({
  tab: fallback(z.enum(["infos", "resume", "consultations", "hospitalisations", "vpa", "programme", "interventions", "examens", "prescriptions", "documents"]), "infos").default("infos"),
  intervention_id: fallback(z.string().optional(), undefined).optional(),
  back: fallback(z.string().optional(), undefined).optional(),
});

export const Route = createFileRoute("/_authenticated/patients/$id")({
  head: () => ({ meta: [{ title: "Dossier patient — CHIRPEDIA" }, { name: "description", content: "Parcours de soins, consultations, interventions et documents du patient." }, { property: "og:title", content: "Dossier patient — CHIRPEDIA" }, { property: "og:description", content: "Consulter le parcours et les informations médicales du patient." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: zodValidator(patientSearch),
  component: PatientDetail,
});

type Patient = {
  id: string; numero_dossier: string; ancien_numero_dossier: string | null; prenom: string; nom: string;
  sexe: string; date_naissance: string | null; tranche_age: string | null; date_enregistrement: string;
  adresse: string | null; telephone_parent: string | null; personne_a_contacter: string | null;
  telephone_urgence: string | null; couverture_medicale: string | null;
  structure_reference: string | null;
  atcd_medicaux: string | null; atcd_chirurgicaux: string | null; atcd_allergiques: string | null;
  atcd_medicamenteux: string | null;
  atcd_familiaux_malformations: string | null; atcd_familiaux_hereditaires: string | null; atcd_familiaux_autres: string | null;
  devenir: string | null; devenir_date: string | null; devenir_commentaire: string | null;
};

type Tab = "infos" | "resume" | "consultations" | "hospitalisations" | "vpa" | "programme" | "interventions" | "examens" | "prescriptions" | "documents";

const EXAMEN_TYPES = [
  { value: "radiographie", label: "Radiographie" },
  { value: "scanner", label: "Scanner" },
  { value: "irm", label: "IRM" },
  { value: "echographie", label: "Échographie" },
  { value: "laboratoire", label: "Laboratoire" },
  { value: "ecg", label: "ECG" },
  { value: "autre", label: "Autre" },
] as const;

function PatientDetail() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const ask = useSoftDeleteCtx();
  const isSecretaire = useIsSecretaire();
  const [openRdv, setOpenRdv] = useState(false);
  const [patient, setPatient] = useState<Patient | null>(null);
  const tab: Tab = search.tab;
  const setTab = (t: Tab) => navigate({ to: "/patients/$id", params: { id }, search: (s: typeof search) => ({ ...s, tab: t, intervention_id: t === "interventions" ? s.intervention_id : undefined }) });
  const [counts, setCounts] = useState({ c: 0, h: 0, v: 0, p: 0, i: 0, e: 0, d: 0 });

  const reload = useCallback(async () => {
    const { data } = await supabase.from("patients").select("*").eq("id", id).single();
    setPatient(data as Patient | null);
    const [c, h, v, p, i, e, pr, dq] = await Promise.all([
      supabase.from("consultations").select("id", { count: "exact", head: true }).eq("patient_id", id).is("deleted_at", null),
      supabase.from("hospitalisations").select("id", { count: "exact", head: true }).eq("patient_id", id).is("deleted_at", null),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.from("vpa_requests") as any).select("id", { count: "exact", head: true }).eq("patient_id", id),
      supabase.from("programmation_interventions").select("id", { count: "exact", head: true }).eq("patient_id", id),
      supabase.from("interventions").select("id", { count: "exact", head: true }).eq("patient_id", id).is("deleted_at", null),
      supabase.from("examens").select("id", { count: "exact", head: true }).eq("patient_id", id).is("deleted_at", null),
      supabase.from("prescriptions").select("id", { count: "exact", head: true }).eq("patient_id", id).neq("type", "vpa").is("deleted_at", null),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.from("patient_documents") as any).select("id", { count: "exact", head: true }).eq("patient_id", id).is("deleted_at", null),
    ]);
    setCounts({ c: c.count ?? 0, h: h.count ?? 0, v: v.count ?? 0, p: p.count ?? 0, i: i.count ?? 0, e: (e.count ?? 0) + (pr.count ?? 0), d: dq.count ?? 0 });
  }, [id]);

  useEffect(() => { reload(); }, [reload]);

  const onDelete = () => {
    if (!patient) return;
    ask("patients", id, {
      label: `${patient.prenom} ${patient.nom} (N° ${patient.numero_dossier})`,
      onDone: () => navigate({ to: "/patients" }),
    });
  };

  if (!patient) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;

  const structure = STRUCTURES_REFERENCE.find((s) => s.value === patient.structure_reference)?.label ?? "—";
  const devenirLabel = DEVENIRS.find((d) => d.value === patient.devenir)?.label;

  return (
    <div className="space-y-6">
      {search.back && (
        <a href={search.back} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-1.5 text-sm hover:bg-accent">
          <ArrowLeft className="h-4 w-4" /> Retour à la liste des interventions réalisées
        </a>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <BackButton fallback="/patients" />
          <div>
            <div className="text-xs font-mono text-muted-foreground">N° {patient.numero_dossier}{patient.ancien_numero_dossier ? ` · ancien ${patient.ancien_numero_dossier}` : ""}</div>
            <h1 className="text-2xl font-semibold tracking-tight">{patient.prenom} {patient.nom}</h1>
            <div className="mt-1 flex flex-wrap gap-2 text-xs">
              <Badge>{sexeLabel(patient.sexe)}</Badge>
              <Badge>{ageDisplay(patient)}</Badge>
              {patient.date_naissance && <Badge>Né(e) le {formatDate(patient.date_naissance)}</Badge>}
              {!patient.date_naissance && patient.tranche_age && <Badge>Tranche : {trancheLabel(patient.tranche_age)}</Badge>}
              {typeAgeFor(patient) && <Badge>{typeAgeFor(patient)}</Badge>}
              {devenirLabel && <Badge tone="success">{devenirLabel}</Badge>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <WhatsAppBouton candidats={[{ patientId: id }]} direct titre="Envoyer un message WhatsApp à la famille" />
          <button
            onClick={() => setOpenRdv(true)}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <CalendarPlus className="h-4 w-4" /> Nouveau rendez-vous
          </button>
          <button
            onClick={async () => {
              try {
                toast.loading("Génération du dossier complet…", { id: "dossier-pdf" });
                await downloadDossierCompletPdf(id);
                toast.success("Dossier complet téléchargé", { id: "dossier-pdf" });
              } catch (e) {
                toast.error("Erreur lors de la génération", { id: "dossier-pdf", description: (e as Error).message });
              }
            }}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"
          >
            <Printer className="h-4 w-4" /> Dossier complet
          </button>
          {!isSecretaire && (
            <button onClick={onDelete} className="inline-flex items-center gap-2 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/10">
              <Trash2 className="h-4 w-4" /> Supprimer
            </button>
          )}
        </div>
      </div>

      <RendezVousDialog
        open={openRdv}
        onClose={() => setOpenRdv(false)}
        patientId={id}
        patientLabel={`${patient.prenom} ${patient.nom}`}
      />

      <div className="flex gap-1 overflow-x-auto border-b">
        {([
          ["infos", "Informations"],
          ["resume", "Résumé"],
          ["consultations", `Consultations (${counts.c})`],
          ["hospitalisations", `Hospitalisations (${counts.h})`],
          ["vpa", `VPA (${counts.v})`],
          ["programme", `Programme opératoire (${counts.p})`],
          ["interventions", `Interventions (${counts.i})`],
          ["examens", `Examens (${counts.e})`],
          ["documents", `Documents (${counts.d})`],
          ["prescriptions", "Prescrire"],
        ] as [Tab, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)} className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{label}</button>
        ))}
      </div>

      {tab === "resume" && <ResumeTab patientId={id} />}
      {tab === "infos" && <InfosTab patient={patient} structureLabel={structure} onDevenirSaved={reload} />}
      {tab === "consultations" && <ConsultationsTab patientId={id} onChange={reload} />}
      {tab === "hospitalisations" && <HospitalisationsTab patientId={id} onChange={reload} />}
      {tab === "vpa" && <VpaTab patientId={id} />}
      {tab === "programme" && <ProgrammeTab patientId={id} onChange={reload} />}
      {tab === "interventions" && <InterventionsTab patientId={id} onChange={reload} initialInterventionId={search.intervention_id} />}
      {tab === "examens" && <ExamensTab patientId={id} onChange={reload} />}
      {tab === "documents" && <DocumentsTab patientId={id} onChange={reload} />}
      {tab === "prescriptions" && <PrescriptionList patientId={id} patientLabel={`${patient.prenom} ${patient.nom}`} />}
    </div>
  );
}

function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: "default" | "success" }) {
  const cls = tone === "success" ? "bg-success/15 text-success border-success/30" : "bg-secondary text-secondary-foreground border-transparent";
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{title}</h3>{action}</div>
      {children}
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-3 py-1.5 text-sm">
      <div className="text-muted-foreground">{k}</div>
      <div className="col-span-2">{v || <span className="text-muted-foreground">—</span>}</div>
    </div>
  );
}

function HistoriqueCard({ patientId }: { patientId: string }) {
  type Item = { kind: "consultation" | "hospitalisation"; id: string; date: string; label: string; statut?: string | null };
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    (async () => {
      const [c, h] = await Promise.all([
        supabase.from("consultations").select("id,date_consultation,motif,diagnostic_principal,statut").eq("patient_id", patientId).is("deleted_at", null).order("date_consultation", { ascending: false }).limit(20),
        supabase.from("hospitalisations").select("id,date_entree,service,diagnostic_entree,hospitalization_status").eq("patient_id", patientId).is("deleted_at", null).order("date_entree", { ascending: false }).limit(20),
      ]);
      const all: Item[] = [];
      (c.data ?? []).forEach((x) => all.push({ kind: "consultation", id: x.id as string, date: x.date_consultation as string, label: (x.diagnostic_principal as string) || (x.motif as string) || "Consultation", statut: x.statut as string }));
      (h.data ?? []).forEach((x) => all.push({ kind: "hospitalisation", id: x.id as string, date: x.date_entree as string, label: (x.diagnostic_entree as string) || (x.service as string) || "Hospitalisation", statut: x.hospitalization_status as string }));
      all.sort((a, b) => (a.date < b.date ? 1 : -1));
      setItems(all.slice(0, 15));
    })();
  }, [patientId]);
  return (
    <Card title="Historique du patient">
      {items.length === 0 ? <div className="text-sm italic text-muted-foreground">Aucun antécédent enregistré.</div> : (
        <ul className="space-y-1.5">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`}>
              <Link
                to={it.kind === "consultation" ? "/consultations/$id" : "/hospitalisations/$id"}
                params={{ id: it.id }}
                className="group flex items-center justify-between gap-3 rounded-md border bg-background/50 px-3 py-2 text-sm transition hover:border-primary/50 hover:bg-accent/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {it.kind === "consultation" ? <Stethoscope className="h-4 w-4 shrink-0 text-primary" /> : <BedDouble className="h-4 w-4 shrink-0 text-primary" />}
                  <div className="min-w-0">
                    <div className="font-medium">{formatDate(it.date)} · <span className="font-normal text-muted-foreground">{it.kind === "consultation" ? "Consultation" : "Hospitalisation"}</span></div>
                    <div className="truncate text-xs text-muted-foreground">{it.label}</div>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DernierCROCard({ patientId }: { patientId: string }) {
  const [cro, setCro] = useState<OperativeReport | null>(null);
  const [intervDate, setIntervDate] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("operative_reports")
        .select("*, intervention:interventions(date_operatoire)")
        .eq("patient_id", patientId)
        .order("report_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        const { intervention, ...rest } = data as OperativeReport & { intervention?: { date_operatoire: string } | null };
        setCro(rest as OperativeReport);
        setIntervDate(intervention?.date_operatoire ?? null);
      }
    })();
  }, [patientId]);
  if (!cro) return null;
  return (
    <Card title="Dernier compte rendu opératoire" action={
      <div className="flex gap-1">
        <button onClick={() => printOperativeReport(cro)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Printer className="h-3 w-3" />Imprimer</button>
        <button onClick={() => downloadOperativeReport(cro)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Download className="h-3 w-3" />PDF</button>
      </div>
    }>
      <Row k="Date d'intervention" v={intervDate ? formatDate(intervDate) : "—"} />
      <Row k="Type d'intervention" v={cro.procedure_type} />
      <Row k="Diagnostic postopératoire" v={cro.postoperative_diagnosis} />
      <Row k="Chirurgien" v={cro.surgeon} />
      <Row k="Conclusion" v={cro.conclusion} />
    </Card>
  );
}

function InfosTab({ patient, structureLabel, onDevenirSaved }: { patient: Patient; structureLabel: string; onDevenirSaved: () => void }) {
  const [devenir, setDevenir] = useState(patient.devenir ?? "");
  const [date, setDate] = useState(patient.devenir_date ?? "");
  const [com, setCom] = useState(patient.devenir_commentaire ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await supabase.from("patients").update({
      devenir: (devenir || null) as any,
      devenir_date: date || null,
      devenir_commentaire: com || null,
    } as any).eq("id", patient.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Devenir mis à jour");
    onDevenirSaved();
    if (devenir === "hospitalise") {
      // Redirection vers la fiche hospitalisation pré-remplie
      const { data: c } = await supabase.from("consultations").select("motif,diagnostic_principal").eq("patient_id", patient.id).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
      const params = new URLSearchParams({ patient_id: patient.id });
      if (c?.diagnostic_principal) params.set("diagnostic", c.diagnostic_principal);
      if (c?.motif) params.set("motif", c.motif);
      window.location.href = `/hospitalisations/nouveau?${params.toString()}`;
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="lg:col-span-2"><HistoriqueCard patientId={patient.id} /></div>
      <div className="lg:col-span-2"><DernierCROCard patientId={patient.id} /></div>

      <IdentityCard patient={patient} onSaved={onDevenirSaved} />

      <EditableInfoCard
        title="Identité & contact"
        patientId={patient.id}
        onSaved={onDevenirSaved}
        readOnly={[{ k: "Référence", v: structureLabel }, { k: "Enregistré le", v: formatDate(patient.date_enregistrement) }]}
        fields={[
          { key: "adresse", label: "Adresse", value: patient.adresse, type: "textarea" },
          { key: "telephone_parent", label: "Téléphone parent", value: patient.telephone_parent },
          { key: "personne_a_contacter", label: "Personne à contacter", value: patient.personne_a_contacter },
          { key: "telephone_urgence", label: "Téléphone urgence", value: patient.telephone_urgence },
          { key: "couverture_medicale", label: "Couverture médicale", value: patient.couverture_medicale },
        ]}
      />

      <EditableInfoCard
        title="Antécédents personnels"
        patientId={patient.id}
        onSaved={onDevenirSaved}
        fields={[
          { key: "atcd_medicaux", label: "Médicaux", value: patient.atcd_medicaux, type: "textarea" },
          { key: "atcd_chirurgicaux", label: "Chirurgicaux", value: patient.atcd_chirurgicaux, type: "textarea" },
          { key: "atcd_allergiques", label: "Allergiques", value: patient.atcd_allergiques, type: "textarea" },
          { key: "atcd_medicamenteux", label: "Médicamenteux", value: patient.atcd_medicamenteux, type: "textarea" },
        ]}
      />

      <EditableInfoCard
        title="Antécédents familiaux"
        patientId={patient.id}
        onSaved={onDevenirSaved}
        fields={[
          { key: "atcd_familiaux_malformations", label: "Malformations", value: patient.atcd_familiaux_malformations, type: "textarea" },
          { key: "atcd_familiaux_hereditaires", label: "Pathologies héréditaires", value: patient.atcd_familiaux_hereditaires, type: "textarea" },
          { key: "atcd_familiaux_autres", label: "Autres", value: patient.atcd_familiaux_autres, type: "textarea" },
        ]}
      />

      <Card title="Devenir du patient">
        <div className="grid gap-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Statut</span>
            <SearchableSelect value={devenir} onChange={(e) => setDevenir(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">— Non renseigné —</option>
              {DEVENIRS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </SearchableSelect>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Date</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Commentaire</span>
            <textarea value={com} onChange={(e) => setCom(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "Enregistrement…" : "Enregistrer"}</button>
        </div>
      </Card>
    </div>
  );
}

function IdentityCard({ patient, onSaved }: { patient: Patient; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [v, setV] = useState({
    prenom: patient.prenom,
    nom: patient.nom,
    sexe: patient.sexe as "M" | "F" | "I",
    ancien_numero_dossier: patient.ancien_numero_dossier ?? "",
    date_naissance: patient.date_naissance ?? "",
    tranche_age: patient.tranche_age ?? "",
  });
  const start = () => {
    setV({
      prenom: patient.prenom,
      nom: patient.nom,
      sexe: patient.sexe as "M" | "F" | "I",
      ancien_numero_dossier: patient.ancien_numero_dossier ?? "",
      date_naissance: patient.date_naissance ?? "",
      tranche_age: patient.tranche_age ?? "",
    });
    setEditing(true);
  };
  const save = async () => {
    if (!v.prenom.trim() || !v.nom.trim()) return toast.error("Prénom et nom requis");
    if (!v.date_naissance && !v.tranche_age) return toast.error("Date de naissance ou tranche d'âge requise");
    setSaving(true);
    const payload = {
      prenom: v.prenom.trim(),
      nom: v.nom.trim(),
      sexe: v.sexe,
      ancien_numero_dossier: v.ancien_numero_dossier.trim() || null,
      date_naissance: v.date_naissance || null,
      tranche_age: v.date_naissance ? null : (v.tranche_age || null),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await supabase.from("patients").update(payload as any).eq("id", patient.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Identité mise à jour");
    setEditing(false);
    onSaved();
  };
  return (
    <Card title="Identité" action={editing ? null : (
      <button onClick={start} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Pencil className="h-3 w-3" /> Modifier</button>
    )}>
      {editing ? (
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Prénom</span><input value={v.prenom} onChange={(e) => setV({ ...v, prenom: upperName(e.target.value) })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Nom</span><input value={v.nom} onChange={(e) => setV({ ...v, nom: upperName(e.target.value) })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Sexe</span>
            <SearchableSelect value={v.sexe} onChange={(e) => setV({ ...v, sexe: e.target.value as "M" | "F" | "I" })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="M">Garçon</option><option value="F">Fille</option><option value="I">Indéterminé</option>
            </SearchableSelect>
          </label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Ancien n° dossier</span><input value={v.ancien_numero_dossier} onChange={(e) => setV({ ...v, ancien_numero_dossier: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Date de naissance</span><input type="date" value={v.date_naissance} onChange={(e) => setV({ ...v, date_naissance: e.target.value, tranche_age: e.target.value ? "" : v.tranche_age })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Tranche d'âge (si DDN inconnue)</span>
            <SearchableSelect value={v.tranche_age} onChange={(e) => setV({ ...v, tranche_age: e.target.value })} disabled={!!v.date_naissance} className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-50">
              <option value="">—</option>
              {TRANCHES_AGE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </SearchableSelect>
          </label>
          <div className="md:col-span-2 flex justify-end gap-2 pt-1">
            <button onClick={() => setEditing(false)} disabled={saving} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Annuler</button>
            <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>
          </div>
        </div>
      ) : (
        <>
          <Row k="Prénom" v={patient.prenom} />
          <Row k="Nom" v={patient.nom} />
          <Row k="Sexe" v={sexeLabel(patient.sexe)} />
          <Row k="Ancien n° dossier" v={patient.ancien_numero_dossier ?? "—"} />
          <Row k="Date de naissance" v={patient.date_naissance ? formatDate(patient.date_naissance) : "—"} />
          <Row k="Tranche d'âge" v={trancheLabel(patient.tranche_age) ?? "—"} />
        </>
      )}
    </Card>
  );
}

type EditableField = { key: string; label: string; value: string | null; type?: "text" | "textarea" };

function EditableInfoCard({ title, patientId, fields, readOnly, onSaved }: { title: string; patientId: string; fields: EditableField[]; readOnly?: { k: string; v: React.ReactNode }[]; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])));

  const startEdit = () => {
    setValues(Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])));
    setEditing(true);
  };

  const cancel = () => {
    setValues(Object.fromEntries(fields.map((f) => [f.key, f.value ?? ""])));
    setEditing(false);
  };

  const save = async () => {
    setSaving(true);
    const payload: Record<string, string | null> = {};
    for (const f of fields) {
      const v = (values[f.key] ?? "").trim();
      payload[f.key] = v === "" ? null : v;
    }
    const { error } = await supabase.from("patients").update(payload as never).eq("id", patientId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`${title} mis à jour`);
    setEditing(false);
    onSaved();
  };

  return (
    <Card
      title={title}
      action={
        editing ? null : (
          <button onClick={startEdit} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent">
            <Pencil className="h-3 w-3" /> Modifier
          </button>
        )
      }
    >
      {editing ? (
        <div className="grid gap-3">
          {fields.map((f) => (
            <label key={f.key} className="block">
              <span className="mb-1.5 block text-sm font-medium">{f.label}</span>
              {f.type === "textarea" ? (
                <textarea
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  rows={3}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              ) : (
                <input
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                />
              )}
            </label>
          ))}
          <div className="flex justify-end gap-2 pt-1">
            <button onClick={cancel} disabled={saving} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent disabled:opacity-60">Annuler</button>
            <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "Enregistrement…" : "Enregistrer"}</button>
          </div>
        </div>
      ) : (
        <>
          {fields.map((f) => <Row key={f.key} k={f.label} v={f.value} />)}
          {readOnly?.map((r) => <Row key={r.k} k={r.k} v={r.v} />)}
        </>
      )}
    </Card>
  );
}

// ============ CONSULTATIONS ============
type Consult = { id: string; date_consultation: string; date_premiere_consultation: string | null; date_survenue: string | null; date_premier_soin: string | null; motif: string | null; plaintes: string | null; examen_clinique: string | null; diagnostic_principal: string | null; conduite_a_tenir: string | null; statut: string; modifie_le: string | null; deleted_at?: string | null; deletion_reason?: string | null };

function ConsultationsTab({ patientId }: { patientId: string; onChange: () => void }) {
  const isSecretaire = useIsSecretaire();
  const [items, setItems] = useState<Consult[]>([]);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("consultations")
      .select("id,date_consultation,date_premiere_consultation,date_survenue,date_premier_soin,motif,diagnostic_principal,statut,modifie_le,deleted_at,deletion_reason")
      .eq("patient_id", patientId)
      .order("date_consultation", { ascending: false });
    setItems((data ?? []) as Consult[]);
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Historique complet des consultations. Cliquer sur la date pour ouvrir.</p>
        {!isSecretaire && <Link to="/consultations/nouveau" search={{ patient_id: patientId }} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle consultation</Link>}
      </div>
      {items.length === 0 ? (
        <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground"><Stethoscope className="mx-auto mb-2 h-6 w-6" />Aucune consultation.</div>
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Diagnostic / motif</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Délai consult.</th>
                <th className="px-4 py-2.5 whitespace-nowrap">Délai PEC</th>
                <th className="px-4 py-2.5">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((c) => {
                const dc = diffJours(c.date_survenue, c.date_premiere_consultation);
                const dp = diffJours(c.date_premiere_consultation, c.date_premier_soin);
                const termine = c.statut === "termine";
                const ds = !!c.deleted_at;
                return (
                  <tr key={c.id} className={`hover:bg-accent/40 ${ds ? "opacity-60" : ""}`}>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {ds
                        ? <span className="font-medium text-muted-foreground">{formatDate(c.date_consultation)}</span>
                        : <Link to="/consultations/$id" params={{ id: c.id }} className="font-medium text-primary hover:underline">{formatDate(c.date_consultation)}</Link>}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {c.diagnostic_principal ?? c.motif ?? "—"}
                      {ds && <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={c.deletion_reason ?? ""}>Supprimée</span>}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{joursLabel(dc)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground">{joursLabel(dp)}</td>
                    <td className="px-4 py-2.5">
                      {termine
                        ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" />Terminée</span>
                        : <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"><Clock className="h-3 w-3" />En cours</span>}
                      {c.modifie_le && <span className="ml-1 inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifiée</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


function ConsultationForm({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const [f, setF] = useState({ date_consultation: new Date().toISOString().slice(0, 10), motif: "", plaintes: "", examen_clinique: "", conduite_a_tenir: "" });
  const [principal, setPrincipal] = useState<Pathologie[]>([]);
  const [secondaire, setSecondaire] = useState<Pathologie[]>([]);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("consultations").insert({
      ...f,
      patient_id: patientId,
      created_by: u.user?.id,
      diagnostic_principal: principal.map((p) => p.nom).join(", ") || null,
      diagnostic_principal_pathologie_id: principal[0]?.id ?? null,
    }).select("id").single();
    if (!error && data) await saveConsultDiagnostics(data.id, principal, secondaire);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Consultation ajoutée");
    onClose();
  };
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <h3 className="mb-3 font-semibold">Nouvelle consultation</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="Date *" type="date" value={f.date_consultation} onChange={(v) => setF({ ...f, date_consultation: v })} />
        <Input label="Motif" value={f.motif} onChange={(v) => setF({ ...f, motif: v })} />
        <Textarea label="Plaintes et symptômes" value={f.plaintes} onChange={(v) => setF({ ...f, plaintes: v })} />
        <Textarea label="Examen clinique" value={f.examen_clinique} onChange={(v) => setF({ ...f, examen_clinique: v })} />
        <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic principal" value={principal} onChange={setPrincipal} /></div>
        <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic(s) secondaire(s)" value={secondaire} onChange={setSecondaire} /></div>
        <Textarea label="Conduite à tenir" value={f.conduite_a_tenir} onChange={(v) => setF({ ...f, conduite_a_tenir: v })} className="md:col-span-2" />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
        <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>
      </div>
    </div>
  );
}


function ConsultationEditDialog({ consult, onClose }: { consult: Consult; onClose: (changed: boolean) => void }) {
  const ask = useSoftDeleteCtx();
  const [f, setF] = useState({
    date_consultation: consult.date_consultation,
    motif: consult.motif ?? "",
    plaintes: consult.plaintes ?? "",
    examen_clinique: consult.examen_clinique ?? "",
    diagnostic_principal: consult.diagnostic_principal ?? "",
    conduite_a_tenir: consult.conduite_a_tenir ?? "",
  });
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [principal, setPrincipal] = useState<Pathologie[]>([]);
  const [secondaire, setSecondaire] = useState<Pathologie[]>([]);

  useEffect(() => {
    loadConsultDiagnostics(consult.id).then(({ principal, secondaire }) => { setPrincipal(principal); setSecondaire(secondaire); });
  }, [consult.id]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("consultations").update({
      date_consultation: f.date_consultation,
      motif: f.motif || null,
      plaintes: f.plaintes || null,
      examen_clinique: f.examen_clinique || null,
      diagnostic_principal: principal.map((p) => p.nom).join(", ") || f.diagnostic_principal || null,
      diagnostic_principal_pathologie_id: principal[0]?.id ?? null,
      conduite_a_tenir: f.conduite_a_tenir || null,
    }).eq("id", consult.id);
    if (!error) await saveConsultDiagnostics(consult.id, principal, secondaire);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Consultation mise à jour");
    onClose(true);
  };

  const remove = () => {
    ask("consultations", consult.id, {
      label: `Consultation du ${formatDate(consult.date_consultation)}`,
      onDone: () => onClose(true),
    });
  };

  const principalLabels = principal.map((p) => p.nom).join(", ") || f.diagnostic_principal;
  const secondaireLabels = secondaire.map((p) => p.nom).join(", ");

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Consultation du {formatDate(f.date_consultation)}</span>
            {!editMode && (
              <button onClick={() => setEditMode(true)} className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-xs font-normal hover:bg-accent">
                <Pencil className="h-3.5 w-3.5" /> Modifier
              </button>
            )}
          </DialogTitle>
        </DialogHeader>

        {!editMode ? (
          <div className="space-y-3 text-sm">
            <Row k="Date" v={formatDate(f.date_consultation)} />
            <Row k="Motif" v={f.motif} />
            <Row k="Plaintes" v={f.plaintes} />
            <Row k="Examen clinique" v={f.examen_clinique} />
            <Row k="Diagnostic principal" v={principalLabels} />
            <Row k="Diagnostic(s) secondaire(s)" v={secondaireLabels} />
            <Row k="Conduite à tenir" v={f.conduite_a_tenir} />
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <Input label="Date *" type="date" value={f.date_consultation} onChange={(v) => setF({ ...f, date_consultation: v })} />
            <Input label="Motif" value={f.motif} onChange={(v) => setF({ ...f, motif: v })} />
            <Textarea label="Plaintes et symptômes" value={f.plaintes} onChange={(v) => setF({ ...f, plaintes: v })} className="md:col-span-2" />
            <Textarea label="Examen clinique" value={f.examen_clinique} onChange={(v) => setF({ ...f, examen_clinique: v })} className="md:col-span-2" />
            <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic principal" value={principal} onChange={setPrincipal} /></div>
            <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic(s) secondaire(s)" value={secondaire} onChange={setSecondaire} /></div>
            <Textarea label="Conduite à tenir" value={f.conduite_a_tenir} onChange={(v) => setF({ ...f, conduite_a_tenir: v })} className="md:col-span-2" />
          </div>
        )}


        <DialogFooter className="gap-2 sm:justify-between">
          <button onClick={remove} className="inline-flex items-center gap-2 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />Supprimer</button>
          <div className="flex gap-2">
            <button onClick={() => onClose(false)} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Fermer</button>
            {editMode && <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============ HOSPITALISATIONS ============
type Hospi = { id: string; date_entree: string; date_sortie: string | null; service: string | null; lit: string | null; motif: string | null; diagnostic_entree: string | null; diagnostic_sortie: string | null; observations: string | null; devenir: string | null; devenir_commentaire: string | null; hospitalization_status: string | null; discharge_date: string | null; discharge_reason: string | null; discharge_summary: string | null; discharge_treatment: string | null; modifie_le: string | null; motif_modification?: string | null };

function HospitalisationsTab({ patientId, onChange }: { patientId: string; onChange: () => void }) {
  const isSecretaire = useIsSecretaire();
  const canManage = useCanManageHospitalisations();
  const ask = useSoftDeleteCtx();
  const [items, setItems] = useState<Hospi[]>([]);
  const [reporting, setReporting] = useState<Hospi | null>(null);
  const [editing, setEditing] = useState<Hospi | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("hospitalisations").select("*").eq("patient_id", patientId).is("deleted_at", null).order("date_entree", { ascending: false });
    setItems((data ?? []) as unknown as Hospi[]);
  }, [patientId]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Cliquez : en cours → fiche d'hospitalisation, terminée → reporting PDF.</p>
        {!isSecretaire && <Link to="/hospitalisations/nouveau" search={{ patient_id: patientId }} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Hospitaliser</Link>}
      </div>
      {items.length === 0 && <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground"><BedDouble className="mx-auto mb-2 h-6 w-6" />Aucune hospitalisation.</div>}

      <div className="space-y-2">
        {items.map((h) => {
          const cloturee = h.hospitalization_status === "cloturee";
          const inner = (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-medium">{formatDate(h.date_entree)} → {h.discharge_date ? formatDate(h.discharge_date) : (h.date_sortie ? formatDate(h.date_sortie) : <span className="text-success">En cours</span>)}</div>
              <div className="flex items-center gap-2">
                {cloturee
                  ? <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"><FileText className="h-3 w-3" />Reporting</span>
                  : <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-medium text-success"><ExternalLink className="h-3 w-3" />En cours</span>}
                {h.modifie_le && <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifiée</span>}
                <span className="text-xs text-muted-foreground">{h.service ?? "Service —"}</span>
              </div>
            </div>
          );
          const subtitle = h.diagnostic_entree && <div className="mt-1 text-sm text-muted-foreground"><span className="font-medium text-foreground">Diag. entrée : </span>{h.diagnostic_entree}</div>;
          const label = `Hospitalisation du ${formatDate(h.date_entree)}${h.diagnostic_entree ? " — " + h.diagnostic_entree : ""}`;
          const main = cloturee ? (
            <button type="button" onClick={() => setReporting(h)} className="min-w-0 flex-1 p-4 text-left">
              {inner}{subtitle}
            </button>
          ) : (
            <Link to="/hospitalisations/$id" params={{ id: h.id }} className="block min-w-0 flex-1 p-4 text-left">
              {inner}{subtitle}
            </Link>
          );
          return (
            <div key={h.id} className="flex items-stretch rounded-lg border bg-card shadow-sm transition hover:border-primary/50 hover:bg-accent/30">
              {main}
              {canManage && (
                <div className="flex items-center gap-1 border-l px-2">
                  <button type="button" onClick={() => setEditing(h)} title="Modifier cette hospitalisation" aria-label="Modifier cette hospitalisation" className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-accent"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => ask("hospitalisations", h.id, { label, onDone: () => { load(); onChange(); } })} title="Supprimer cette hospitalisation" aria-label="Supprimer cette hospitalisation" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {reporting && <HospiReportingDialog hospi={reporting} onClose={() => setReporting(null)} />}
      {editing && <ModifierHospitalisationDialog hospitalisationId={editing.id} label={`Hospitalisation du ${formatDate(editing.date_entree)}${editing.diagnostic_entree ? " — " + editing.diagnostic_entree : ""}`} motifActuel={editing.motif_modification} onClose={() => setEditing(null)} />}
    </div>
  );
}

function HospiReportingDialog({ hospi, onClose }: { hospi: Hospi; onClose: () => void }) {
  const dev = DEVENIRS.find((d) => d.value === hospi.devenir)?.label;
  const printReport = () => {
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return;
    const esc = (s: string | null | undefined) =>
      (s ?? "—").toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Reporting hospitalisation</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111;max-width:780px;margin:auto;}h1{font-size:20px;margin:0 0 4px;}h2{font-size:14px;color:#555;margin:0 0 16px;font-weight:500;}h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#666;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:20px;}.grid{display:grid;grid-template-columns:160px 1fr;gap:6px 12px;font-size:13px;}dt{color:#666;}dd{margin:0;white-space:pre-wrap;}</style></head>
      <body>
        <h1>Reporting d'hospitalisation</h1>
        <h2>Édité le ${esc(formatDate(new Date()))}</h2>
        <h3>Séjour</h3>
        <dl class="grid">
          <dt>Entrée</dt><dd>${esc(formatDate(hospi.date_entree))}</dd>
          <dt>Sortie</dt><dd>${esc(hospi.discharge_date ? formatDate(hospi.discharge_date) : (hospi.date_sortie ? formatDate(hospi.date_sortie) : "—"))}</dd>
          <dt>Service / lit</dt><dd>${esc(hospi.service)}${hospi.lit ? " · lit " + esc(hospi.lit) : ""}</dd>
          <dt>Motif</dt><dd>${esc(hospi.motif)}</dd>
          <dt>Diagnostic d'entrée</dt><dd>${esc(hospi.diagnostic_entree)}</dd>
          <dt>Diagnostic de sortie</dt><dd>${esc(hospi.diagnostic_sortie)}</dd>
        </dl>
        <h3>Exéat</h3>
        <dl class="grid">
          <dt>Motif</dt><dd>${esc(hospi.discharge_reason)}</dd>
          <dt>Résumé de sortie</dt><dd>${esc(hospi.discharge_summary)}</dd>
          <dt>Traitement de sortie</dt><dd>${esc(hospi.discharge_treatment)}</dd>
          <dt>Devenir</dt><dd>${esc(dev)}</dd>
          <dt>Commentaire</dt><dd>${esc(hospi.devenir_commentaire)}</dd>
        </dl>
        <h3>Observations</h3>
        <div style="font-size:13px;white-space:pre-wrap;">${esc(hospi.observations)}</div>
        <script>window.onload=()=>window.print();</script>
      </body></html>`;
    w.document.write(html); w.document.close();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Reporting — Hospitalisation du {formatDate(hospi.date_entree)}</DialogTitle></DialogHeader>
        <div className="space-y-1 text-sm">
          <Row k="Entrée" v={formatDate(hospi.date_entree)} />
          <Row k="Sortie" v={hospi.discharge_date ? formatDate(hospi.discharge_date) : (hospi.date_sortie ? formatDate(hospi.date_sortie) : "—")} />
          <Row k="Service / lit" v={`${hospi.service ?? "—"}${hospi.lit ? " · lit " + hospi.lit : ""}`} />
          <Row k="Motif" v={hospi.motif} />
          <Row k="Diagnostic d'entrée" v={hospi.diagnostic_entree} />
          <Row k="Diagnostic de sortie" v={hospi.diagnostic_sortie} />
          <Row k="Motif d'exéat" v={hospi.discharge_reason} />
          <Row k="Résumé de sortie" v={hospi.discharge_summary} />
          <Row k="Traitement de sortie" v={hospi.discharge_treatment} />
          <Row k="Devenir" v={dev} />
          <Row k="Commentaire devenir" v={hospi.devenir_commentaire} />
          <Row k="Observations" v={hospi.observations} />
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Link to="/hospitalisations/$id" params={{ id: hospi.id }} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Eye className="h-4 w-4" />Ouvrir la fiche</Link>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Fermer</button>
            <button onClick={printReport} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger / Imprimer PDF</button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}



function HospiEditDialog({ hospi, onClose }: { hospi: Hospi; onClose: (changed: boolean) => void }) {
  const ask = useSoftDeleteCtx();
  const [f, setF] = useState({
    date_entree: hospi.date_entree,
    date_sortie: hospi.date_sortie ?? "",
    motif: hospi.motif ?? "",
    diagnostic_entree: hospi.diagnostic_entree ?? "",
    diagnostic_sortie: hospi.diagnostic_sortie ?? "",
    service: hospi.service ?? "",
    lit: hospi.lit ?? "",
    observations: hospi.observations ?? "",
    devenir: hospi.devenir ?? "",
    devenir_commentaire: hospi.devenir_commentaire ?? "",
  });
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from("hospitalisations").update({
      date_entree: f.date_entree,
      date_sortie: f.date_sortie || null,
      motif: f.motif || null,
      diagnostic_entree: f.diagnostic_entree || null,
      diagnostic_sortie: f.diagnostic_sortie || null,
      service: f.service || null,
      lit: f.lit || null,
      observations: f.observations || null,
      devenir: (f.devenir || null) as "gueri" | "ameliore" | "stable" | "refere" | "transfere" | "decede" | "perdu_de_vue" | null,
      devenir_commentaire: f.devenir_commentaire || null,
    }).eq("id", hospi.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Hospitalisation mise à jour");
    onClose(true);
  };

  const remove = () => {
    ask("hospitalisations", hospi.id, {
      label: `Hospitalisation du ${formatDate(hospi.date_entree)}`,
      onDone: () => onClose(true),
    });
  };

  const devLabel = DEVENIRS.find((d) => d.value === f.devenir)?.label ?? "—";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>Hospitalisation du {formatDate(f.date_entree)}</span>
            {!editMode && <button onClick={() => setEditMode(true)} className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-xs font-normal hover:bg-accent"><Pencil className="h-3.5 w-3.5" /> Modifier</button>}
          </DialogTitle>
        </DialogHeader>
        {!editMode ? (
          <div className="space-y-1 text-sm">
            <Row k="Entrée" v={formatDate(f.date_entree)} />
            <Row k="Sortie" v={f.date_sortie ? formatDate(f.date_sortie) : "En cours"} />
            <Row k="Service" v={f.service} />
            <Row k="Lit" v={f.lit} />
            <Row k="Motif" v={f.motif} />
            <Row k="Diagnostic d'entrée" v={f.diagnostic_entree} />
            <Row k="Diagnostic de sortie" v={f.diagnostic_sortie} />
            <Row k="Devenir" v={devLabel} />
            <Row k="Commentaire devenir" v={f.devenir_commentaire} />
            <Row k="Observations" v={f.observations} />
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <Input label="Date d'entrée *" type="date" value={f.date_entree} onChange={(v) => setF({ ...f, date_entree: v })} />
            <Input label="Date de sortie" type="date" value={f.date_sortie} onChange={(v) => setF({ ...f, date_sortie: v })} />
            <Input label="Service" value={f.service} onChange={(v) => setF({ ...f, service: v })} />
            <Input label="Lit" value={f.lit} onChange={(v) => setF({ ...f, lit: v })} />
            <Input label="Motif" value={f.motif} onChange={(v) => setF({ ...f, motif: v })} className="md:col-span-2" />
            <Input label="Diagnostic d'entrée" value={f.diagnostic_entree} onChange={(v) => setF({ ...f, diagnostic_entree: v })} />
            <Input label="Diagnostic de sortie" value={f.diagnostic_sortie} onChange={(v) => setF({ ...f, diagnostic_sortie: v })} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Devenir du patient</span>
              <SearchableSelect value={f.devenir} onChange={(e) => setF({ ...f, devenir: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                <option value="">—</option>
                {DEVENIRS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </SearchableSelect>
            </label>
            <Input label="Commentaire devenir" value={f.devenir_commentaire} onChange={(v) => setF({ ...f, devenir_commentaire: v })} />
            <Textarea label="Observations" value={f.observations} onChange={(v) => setF({ ...f, observations: v })} className="md:col-span-2" />
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <button onClick={remove} className="inline-flex items-center gap-2 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />Supprimer</button>
          <div className="flex gap-2">
            <button onClick={() => onClose(false)} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Fermer</button>
            {editMode && <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============ INTERVENTIONS ============
type Interv = { id: string; date_operatoire: string; type_intervention: string | null; diagnostic_preop: string | null; diagnostic_postop: string | null; chirurgien: string | null; aide_operatoire: string | null; anesthesiste: string | null; type_anesthesie: string | null; compte_rendu: string | null; evolution: string | null; complications: string | null; observation_postop: string | null };

type InterventionFile = { id: string; intervention_id: string; file_name: string; file_type: string | null; file_path: string; uploaded_at: string };

function InterventionsTab({ patientId, onChange, initialInterventionId }: { patientId: string; onChange: () => void; initialInterventionId?: string }) {
  const isSecretaire = useIsSecretaire();
  const [items, setItems] = useState<Interv[]>([]);
  const [cros, setCros] = useState<Record<string, OperativeReport>>({});
  const [files, setFiles] = useState<Record<string, InterventionFile[]>>({});
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<Interv | null>(null);
  const [croDialog, setCroDialog] = useState<Interv | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("interventions").select("*").eq("patient_id", patientId).is("deleted_at", null).order("date_operatoire", { ascending: false }).order("temps_numero", { ascending: true });
    const list = (data ?? []) as Interv[];
    setItems(list);
    if (list.length) {
      const ids = list.map((x) => x.id);
      const [croRes, fileRes] = await Promise.all([
        supabase.from("operative_reports").select("*").in("intervention_id", ids),
        supabase.from("intervention_files").select("*").in("intervention_id", ids).order("uploaded_at", { ascending: false }),
      ]);
      const c: Record<string, OperativeReport> = {};
      (croRes.data ?? []).forEach((r) => { c[r.intervention_id] = r as OperativeReport; });
      setCros(c);
      const f: Record<string, InterventionFile[]> = {};
      (fileRes.data ?? []).forEach((x) => { (f[x.intervention_id] ||= []).push(x as InterventionFile); });
      setFiles(f);
    } else { setCros({}); setFiles({}); }
  }, [patientId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (initialInterventionId && items.length) {
      const found = items.find((x) => x.id === initialInterventionId);
      if (found) setViewing(found);
    }
  }, [initialInterventionId, items]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Historique des interventions. Cliquer sur la date pour voir le détail, le compte rendu opératoire et les documents.</p>
        {!isSecretaire && <Link to="/interventions/nouveau" search={{ patient_id: patientId, from_patient: 1 }} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle intervention</Link>}
      </div>
      {adding && <NouvelleInterv patientId={patientId} onClose={() => { setAdding(false); load(); onChange(); }} />}
      {items.length === 0 && !adding && <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground"><Scissors className="mx-auto mb-2 h-6 w-6" />Aucune intervention.</div>}
      <div className="space-y-2">
        {items.map((i) => {
          const cro = cros[i.id];
          const fl = files[i.id] ?? [];
          return (
            <div key={i.id} className="rounded-lg border bg-card p-4 shadow-sm transition hover:border-primary/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" onClick={() => setViewing(i)} className="text-left text-sm font-medium text-primary hover:underline">
                  {formatDate(i.date_operatoire)} — {i.type_intervention ?? "Type —"}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {cro && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">CRO ✓</span>}
                  {fl.length > 0 && <span className="rounded-full bg-secondary px-2 py-0.5 text-xs">{fl.length} fichier{fl.length > 1 ? "s" : ""}</span>}
                  {i.evolution && <Badge tone={i.evolution === "favorable" ? "success" : "default"}>Évolution {i.evolution}</Badge>}
                  {!isSecretaire && (
                    <Link to="/interventions/nouveau" search={{ id: i.id }} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent" title="Modifier l'intervention"><Pencil className="h-3.5 w-3.5" />Modifier</Link>
                  )}
                  <button onClick={() => setCroDialog(i)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent" title={cro ? "Modifier le CRO" : "Créer un compte rendu opératoire"}><ClipboardList className="h-3.5 w-3.5" />{cro ? "Modifier CRO" : "+ CRO"}</button>
                  {cro && (
                    <>
                      <button onClick={() => printOperativeReport(cro)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Printer className="h-3.5 w-3.5" />Imprimer</button>
                      <button onClick={() => downloadOperativeReport(cro)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Download className="h-3.5 w-3.5" />PDF</button>
                    </>
                  )}
                </div>
              </div>
              {i.chirurgien && <div className="mt-1 text-sm text-muted-foreground">Chirurgien : {i.chirurgien}</div>}
              {fl.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {fl.map((f) => (
                    <InterventionFileChip key={f.id} file={f} onDeleted={load} />
                  ))}
                </div>
              )}
              <div className="mt-2">
                <InterventionFileUpload interventionId={i.id} patientId={patientId} onUploaded={load} />
              </div>
            </div>
          );
        })}
      </div>
      {viewing && <IntervReportingDialog interv={viewing} cro={cros[viewing.id] ?? null} onClose={() => setViewing(null)} />}
      {croDialog && (
        <OperativeReportDialog
          open
          onClose={(changed) => { setCroDialog(null); if (changed) load(); }}
          interventionId={croDialog.id}
          patientId={patientId}
          defaults={{
            procedure_type: croDialog.type_intervention,
            surgeon: croDialog.chirurgien,
            assistants: croDialog.aide_operatoire,
            anesthetist: croDialog.anesthesiste,
            preoperative_diagnosis: croDialog.diagnostic_preop,
            postoperative_diagnosis: croDialog.diagnostic_postop,
            date_operatoire: croDialog.date_operatoire,
            operative_description: croDialog.compte_rendu,
            complications: croDialog.complications,
            postoperative_instructions: croDialog.observation_postop,
          }}
        />
      )}
    </div>
  );
}

function InterventionFileChip({ file, onDeleted }: { file: InterventionFile; onDeleted: () => void }) {
  const ask = useSoftDeleteCtx();
  const open = async () => {
    const { data } = await supabase.storage.from("examens").createSignedUrl(file.file_path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };
  const remove = (e: React.MouseEvent) => {
    e.stopPropagation();
    ask("intervention_files", file.id, { label: file.file_name, onDone: onDeleted });
  };
  return (
    <button type="button" onClick={open} className="group inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs hover:bg-accent">
      <FileImage className="h-3.5 w-3.5" />
      <span className="max-w-[160px] truncate">{file.file_name}</span>
      <Trash2 onClick={remove} className="h-3 w-3 text-destructive opacity-0 transition group-hover:opacity-100" />
    </button>
  );
}

function InterventionFileUpload({ interventionId, patientId, onUploaded }: { interventionId: string; patientId: string; onUploaded: () => void }) {
  const [busy, setBusy] = useState(false);
  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files; if (!list || !list.length) return;
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    for (const f of Array.from(list)) {
      const path = `interventions/${interventionId}/${Date.now()}-${f.name}`;
      const { error: upErr } = await supabase.storage.from("examens").upload(path, f);
      if (upErr) { toast.error(upErr.message); continue; }
      const { error } = await supabase.from("intervention_files").insert({
        intervention_id: interventionId, patient_id: patientId,
        file_name: f.name, file_type: f.type || null, file_path: path,
        uploaded_by: u.user?.id,
      });
      if (error) toast.error(error.message);
    }
    setBusy(false); e.target.value = ""; toast.success("Fichier(s) ajouté(s)"); onUploaded();
  };
  return (
    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-dashed bg-background px-2 py-1 text-xs text-muted-foreground hover:bg-accent">
      <Upload className="h-3.5 w-3.5" />{busy ? "Envoi…" : "Ajouter document(s)"}
      <input type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={onChange} disabled={busy} />
    </label>
  );
}

function IntervReportingDialog({ interv, cro, onClose }: { interv: Interv; cro?: OperativeReport | null; onClose: () => void }) {
  const printReport = () => {
    const w = window.open("", "_blank", "width=900,height=700");
    if (!w) return;
    const esc = (s: string | null | undefined) =>
      (s ?? "—").toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const row = (k: string, v: string | null | undefined) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Compte-rendu opératoire</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111;max-width:780px;margin:auto;}h1{font-size:20px;margin:0 0 4px;}h2{font-size:14px;color:#555;margin:0 0 16px;font-weight:500;}h3{font-size:13px;text-transform:uppercase;letter-spacing:.05em;color:#666;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:20px;}.grid{display:grid;grid-template-columns:180px 1fr;gap:6px 12px;font-size:13px;}dt{color:#666;}dd{margin:0;white-space:pre-wrap;}</style></head>
      <body>
        <h1>Compte-rendu opératoire</h1>
        <h2>Édité le ${esc(formatDate(new Date()))}</h2>
        <h3>Intervention</h3>
        <dl class="grid">
          ${row("Date opératoire", formatDate(interv.date_operatoire))}
          ${row("Type", interv.type_intervention)}
          ${row("Diagnostic préop.", interv.diagnostic_preop)}
          ${row("Diagnostic postop.", interv.diagnostic_postop)}
          ${row("Chirurgien", interv.chirurgien)}
          ${row("Aide opératoire", interv.aide_operatoire)}
          ${row("Anesthésiste", interv.anesthesiste)}
          ${row("Type d'anesthésie", interv.type_anesthesie)}
          ${row("Évolution", interv.evolution)}
          ${row("Complications", interv.complications)}
        </dl>
        <h3>Compte rendu</h3>
        <div style="font-size:13px;white-space:pre-wrap;">${esc(interv.compte_rendu)}</div>
        <h3>Observation post-opératoire</h3>
        <div style="font-size:13px;white-space:pre-wrap;">${esc(interv.observation_postop)}</div>
        <script>window.onload=()=>window.print();</script>
      </body></html>`;
    w.document.write(html); w.document.close();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Intervention du {formatDate(interv.date_operatoire)}</DialogTitle></DialogHeader>
        <div className="space-y-1 text-sm">
          <Row k="Type" v={interv.type_intervention} />
          <Row k="Diagnostic préop." v={interv.diagnostic_preop} />
          <Row k="Diagnostic postop." v={interv.diagnostic_postop} />
          <Row k="Chirurgien" v={interv.chirurgien} />
          <Row k="Aide" v={interv.aide_operatoire} />
          <Row k="Anesthésiste" v={interv.anesthesiste} />
          <Row k="Type d'anesthésie" v={interv.type_anesthesie} />
          <Row k="Évolution" v={interv.evolution} />
          <Row k="Complications" v={interv.complications} />
          <Row k="Compte rendu" v={interv.compte_rendu} />
          <Row k="Observation postop." v={interv.observation_postop} />
        </div>
        {cro && (
          <div className="mt-4 space-y-1 rounded-md border bg-secondary/20 p-3 text-sm">
            <div className="mb-2 flex items-center justify-between">
              <div className="font-semibold">Compte rendu opératoire structuré · {formatDate(cro.report_date)}</div>
              <div className="flex gap-1">
                <button onClick={() => printOperativeReport(cro)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Printer className="h-3 w-3" />Imprimer</button>
                <button onClick={() => downloadOperativeReport(cro)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Download className="h-3 w-3" />PDF</button>
              </div>
            </div>
            <Row k="Indication" v={cro.indication} />
            <Row k="Description opératoire" v={cro.operative_description} />
            <Row k="Incidents" v={cro.incidents} />
            <Row k="Prélèvements" v={cro.specimens} />
            <Row k="Drainages" v={cro.drains} />
            <Row k="Consignes post-op." v={cro.postoperative_instructions} />
            <Row k="Conclusion" v={cro.conclusion} />
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-end">
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Fermer</button>
          <button onClick={printReport} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger / Imprimer (résumé)</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function NouvelleInterv({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const [f, setF] = useState({ date_operatoire: new Date().toISOString().slice(0, 10), diagnostic_preop: "", diagnostic_postop: "", type_intervention: "", chirurgien: "", aide_operatoire: "", anesthesiste: "", type_anesthesie: "", compte_rendu: "", evolution: "" as "" | "favorable" | "defavorable", complications: "", observation_postop: "" });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("interventions").insert({ ...f, evolution: (f.evolution || null) as "favorable" | "defavorable" | null, patient_id: patientId, created_by: u.user?.id });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Intervention ajoutée");
    onClose();
  };
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <h3 className="mb-3 font-semibold">Nouvelle intervention</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="Date opératoire *" type="date" value={f.date_operatoire} onChange={(v) => setF({ ...f, date_operatoire: v })} />
        <Input label="Type d'intervention" value={f.type_intervention} onChange={(v) => setF({ ...f, type_intervention: v })} />
        <Input label="Diagnostic préopératoire" value={f.diagnostic_preop} onChange={(v) => setF({ ...f, diagnostic_preop: v })} />
        <Input label="Diagnostic postopératoire" value={f.diagnostic_postop} onChange={(v) => setF({ ...f, diagnostic_postop: v })} />
        <Input label="Chirurgien" value={f.chirurgien} onChange={(v) => setF({ ...f, chirurgien: v })} />
        <Input label="Aide opératoire" value={f.aide_operatoire} onChange={(v) => setF({ ...f, aide_operatoire: v })} />
        <Input label="Anesthésiste" value={f.anesthesiste} onChange={(v) => setF({ ...f, anesthesiste: v })} />
        <Input label="Type d'anesthésie" value={f.type_anesthesie} onChange={(v) => setF({ ...f, type_anesthesie: v })} />
        <Textarea label="Compte rendu opératoire" value={f.compte_rendu} onChange={(v) => setF({ ...f, compte_rendu: v })} className="md:col-span-2" />
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Évolution post-opératoire</span>
          <SearchableSelect value={f.evolution} onChange={(e) => setF({ ...f, evolution: e.target.value as "" | "favorable" | "defavorable" })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
            <option value="">—</option>
            <option value="favorable">Favorable</option>
            <option value="defavorable">Défavorable</option>
          </SearchableSelect>
        </label>
        <Input label="Complications" value={f.complications} onChange={(v) => setF({ ...f, complications: v })} />
        <Textarea label="Observation post-opératoire" value={f.observation_postop} onChange={(v) => setF({ ...f, observation_postop: v })} className="md:col-span-2" />
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
        <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>
      </div>
    </div>
  );
}

// ============ EXAMENS ============
type Examen = { id: string; date_examen: string; type: string; titre: string; description: string | null; fichier_path: string | null; fichier_nom: string | null; fichier_mime: string | null; deleted_at?: string | null; deletion_reason?: string | null };
type ExamFile = { id: string; exam_id: string; file_name: string; file_type: string | null; file_path: string; uploaded_at: string; deleted_at?: string | null };
type PrescribedExam = { id: string; date_prescription: string; type: string; examens: string[]; notes: string | null; consultation_id: string | null; hospitalisation_id: string | null; numero_vpa: string | null; date_vpa: string | null; decision_vpa: string | null; deleted_at: string | null; deletion_reason: string | null };

function ExamensTab({ patientId, onChange }: { patientId: string; onChange: () => void }) {
  const isSecretaire = useIsSecretaire();
  const ask = useSoftDeleteCtx();
  const [items, setItems] = useState<Examen[]>([]);
  const [files, setFiles] = useState<Record<string, ExamFile[]>>({});
  const [adding, setAdding] = useState(false);
  const [prescribed, setPrescribed] = useState<PrescribedExam[]>([]);
  const [openPrescribed, setOpenPrescribed] = useState(true);
  const [openDocs, setOpenDocs] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase.from("examens" as never).select("*").eq("patient_id", patientId).order("date_examen", { ascending: false });
    const list = ((data ?? []) as unknown) as Examen[];
    setItems(list);
    if (list.length) {
      const ids = list.map((e) => e.id);
      const { data: fdata } = await supabase.from("exam_files").select("*").in("exam_id", ids).order("uploaded_at", { ascending: false });
      const grouped: Record<string, ExamFile[]> = {};
      (fdata ?? []).forEach((f) => { (grouped[f.exam_id] ||= []).push(f as ExamFile); });
      setFiles(grouped);
    } else setFiles({});
    const { data: p } = await supabase
      .from("prescriptions")
      .select("id,date_prescription,type,examens,notes,consultation_id,hospitalisation_id,numero_vpa,date_vpa,decision_vpa,deleted_at,deletion_reason")
      .eq("patient_id", patientId)
      .order("date_prescription", { ascending: false });
    setPrescribed((p ?? []) as PrescribedExam[]);
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  const openFile = async (path: string) => {
    const { data, error } = await supabase.storage.from("examens").createSignedUrl(path, 300);
    if (error || !data) return toast.error("Impossible d'ouvrir le fichier");
    window.open(data.signedUrl, "_blank");
  };

  const downloadFile = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from("examens").createSignedUrl(path, 300, { download: name });
    if (error || !data) return toast.error("Impossible de télécharger");
    window.open(data.signedUrl, "_blank");
  };

  const navigate = useNavigate();
  const editPrescription = (p: PrescribedExam) => {
    if (p.consultation_id) navigate({ to: "/consultations/$id", params: { id: p.consultation_id } });
    else if (p.hospitalisation_id) navigate({ to: "/hospitalisations/$id", params: { id: p.hospitalisation_id } });
    else toast.info("Prescription non liée à une consultation/hospitalisation.");
  };

  const dCls = "inline-flex h-7 w-7 items-center justify-center rounded border bg-card hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-card";

  return (
    <div className="space-y-6">
      {/* Examens prescrits */}
      <section className="rounded-lg border bg-card p-4 shadow-sm">
        <button type="button" onClick={() => setOpenPrescribed((o) => !o)} className="flex w-full items-center gap-2 text-left">
          <FileText className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Examens prescrits</h3>
          <span className="ml-auto text-xs text-muted-foreground">{prescribed.filter((p) => !p.deleted_at).length} prescription(s)</span>
          <span className="text-xs text-muted-foreground">{openPrescribed ? "▲" : "▼"}</span>
        </button>
        {openPrescribed && (prescribed.length === 0 ? (
          <p className="mt-3 rounded-md border border-dashed bg-secondary/30 p-4 text-center text-xs text-muted-foreground">Aucune prescription enregistrée pour ce patient.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-xs uppercase">
                <tr><th className="px-3 py-2 text-left">Date</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Contenu</th><th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {prescribed.map((p) => {
                  const ds = !!p.deleted_at;
                  return (
                    <tr key={p.id} className={ds ? "opacity-60" : ""}>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDate(p.date_prescription)}</td>
                      <td className="px-3 py-2">
                        {p.type === "vpa" ? <span className="inline-flex rounded-full bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-400">VPA</span>
                          : <span className="capitalize">{p.type}</span>}
                        {ds && <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={p.deletion_reason ?? ""}>Supprimée</span>}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {p.type === "vpa"
                          ? `N° ${p.numero_vpa ?? "—"} · ${p.decision_vpa === "non_apte" ? "NON APTE" : p.decision_vpa === "apte" ? "APTE" : "—"}`
                          : `${p.examens.slice(0, 4).join(", ")}${p.examens.length > 4 ? `, +${p.examens.length - 4}` : ""}`}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => viewPrescriptionRecord(p.id)} disabled={ds} title={ds ? "Supprimée" : "Visualiser"} className={dCls}><Eye className="h-3.5 w-3.5" /></button>
                          <button onClick={() => editPrescription(p)} disabled={ds} title={ds ? "Supprimée" : "Modifier (ouvrir la consultation)"} className={dCls}><Pencil className="h-3.5 w-3.5" /></button>
                          <button onClick={() => printPrescriptionRecord(p.id)} disabled={ds} title={ds ? "Supprimée" : "Imprimer"} className={dCls}><Printer className="h-3.5 w-3.5" /></button>
                          <button onClick={() => downloadPrescriptionRecord(p.id)} disabled={ds} title={ds ? "Supprimée" : "Télécharger"} className={dCls}><Download className="h-3.5 w-3.5" /></button>
                          <button onClick={() => ask("prescriptions", p.id, { label: `${p.type} du ${formatDate(p.date_prescription)}`, onDone: load })} disabled={ds} title={ds ? "Déjà supprimée" : "Supprimer"} className={`${dCls} text-destructive hover:bg-destructive/10`}><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {/* Ajouter document(s) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => setOpenDocs((o) => !o)} className="flex flex-1 items-center gap-2 text-left">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Ajouter document(s)</h3>
            <span className="ml-2 text-xs text-muted-foreground">{items.filter((x) => !x.deleted_at).length} document(s)</span>
            <span className="text-xs text-muted-foreground">{openDocs ? "▲" : "▼"}</span>
          </button>
          {openDocs && !isSecretaire && <button onClick={() => setAdding(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouveau document</button>}
        </div>
        {openDocs && adding && <ExamenForm patientId={patientId} onClose={() => { setAdding(false); load(); onChange(); }} />}
        {openDocs && items.length === 0 && !adding && <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground"><FileImage className="mx-auto mb-2 h-6 w-6" />Aucun document.</div>}
        {openDocs && (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((ex) => {
            const typeLabel = EXAMEN_TYPES.find((t) => t.value === ex.type)?.label ?? ex.type;
            const exFiles = files[ex.id] ?? [];
            const legacyFile = ex.fichier_path ? [{ id: `legacy-${ex.id}`, exam_id: ex.id, file_name: ex.fichier_nom ?? "fichier", file_type: ex.fichier_mime, file_path: ex.fichier_path, uploaded_at: ex.date_examen } as ExamFile] : [];
            const allFiles = [...exFiles, ...legacyFile];
            const dsE = !!ex.deleted_at;
            return (
              <div key={ex.id} className={`rounded-lg border bg-card p-4 shadow-sm ${dsE ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{typeLabel}</Badge>
                      <span className="text-xs text-muted-foreground">{formatDate(ex.date_examen)}</span>
                      {allFiles.length > 0 && <span className="text-xs text-muted-foreground">· {allFiles.length} fichier{allFiles.length > 1 ? "s" : ""}</span>}
                      {dsE && <span className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={ex.deletion_reason ?? ""}>Supprimé</span>}
                    </div>
                    <div className="mt-1.5 font-medium truncate">{ex.titre}</div>
                    {ex.description && <div className="mt-1 text-sm text-muted-foreground">{ex.description}</div>}
                  </div>
                  <button
                    onClick={() => ask("examens", ex.id, { label: ex.titre, onDone: () => { load(); onChange(); } })}
                    disabled={dsE}
                    className="rounded-md p-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  ><Trash2 className="h-4 w-4" /></button>
                </div>
                {allFiles.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {allFiles.map((f) => {
                      const isImg = (f.file_type ?? "").startsWith("image/");
                      const dsF = dsE || !!f.deleted_at;
                      return (
                        <li key={f.id} className={`flex items-center justify-between gap-2 rounded-md border bg-secondary/40 p-2 text-xs ${dsF ? "opacity-60" : ""}`}>
                          <div className="flex min-w-0 items-center gap-2">
                            {isImg ? <FileImage className="h-3.5 w-3.5 shrink-0" /> : <FileText className="h-3.5 w-3.5 shrink-0" />}
                            <span className="truncate">{f.file_name}</span>
                            <span className="text-muted-foreground">· {formatDate(f.uploaded_at)}</span>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => openFile(f.file_path)} disabled={dsF} className="inline-flex items-center gap-1 rounded border bg-card px-2 py-1 hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed" title={dsF ? "Supprimé" : "Visualiser"}><Eye className="h-3 w-3" /></button>
                            <button onClick={() => downloadFile(f.file_path, f.file_name)} disabled={dsF} className="inline-flex items-center gap-1 rounded border bg-card px-2 py-1 hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed" title={dsF ? "Supprimé" : "Télécharger"}><Download className="h-3 w-3" /></button>
                            {!f.id.startsWith("legacy-") && <button onClick={() => ask("exam_files", f.id, { label: f.file_name, onDone: load })} disabled={dsF} className="inline-flex items-center gap-1 rounded border bg-card px-2 py-1 text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:cursor-not-allowed" title={dsF ? "Déjà supprimé" : "Supprimer"}><Trash2 className="h-3 w-3" /></button>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        )}
      </section>
    </div>
  );
}

function ExamenForm({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const [f, setF] = useState({ date_examen: new Date().toISOString().slice(0, 10), type: "radiographie", titre: "", description: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!f.titre.trim()) return toast.error("Le titre est requis");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data: examInserted, error } = await supabase
        .from("examens" as never)
        .insert({
          patient_id: patientId,
          date_examen: f.date_examen,
          type: f.type,
          titre: f.titre,
          description: f.description || null,
          created_by: u.user?.id,
        } as never)
        .select("id")
        .single();
      if (error || !examInserted) throw error ?? new Error("Erreur création examen");
      const examId = (examInserted as unknown as { id: string }).id;
      for (const file of files) {
        const ext = file.name.split(".").pop() ?? "bin";
        const file_path = `${patientId}/${examId}/${crypto.randomUUID()}.${ext}`;
        const file_type = file.type || (ext.toLowerCase() === "dcm" ? "application/dicom" : "application/octet-stream");
        const { error: upErr } = await supabase.storage.from("examens").upload(file_path, file, { contentType: file_type });
        if (upErr) throw upErr;
        const { error: rowErr } = await supabase.from("exam_files").insert({
          exam_id: examId, patient_id: patientId,
          file_name: file.name, file_type, file_path,
          uploaded_by: u.user?.id,
        });
        if (rowErr) throw rowErr;
      }
      toast.success(files.length > 0 ? `Examen ajouté (${files.length} fichier${files.length > 1 ? "s" : ""})` : "Examen ajouté");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <h3 className="mb-3 font-semibold">Nouvel examen</h3>
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="Date *" type="date" value={f.date_examen} onChange={(v) => setF({ ...f, date_examen: v })} />
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Type *</span>
          <SearchableSelect value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
            {EXAMEN_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </SearchableSelect>
        </label>
        <Input label="Titre *" value={f.titre} onChange={(v) => setF({ ...f, titre: v })} className="md:col-span-2" />
        <Textarea label="Description / résultat" value={f.description} onChange={(v) => setF({ ...f, description: v })} className="md:col-span-2" />
        <label className="block md:col-span-2">
          <span className="mb-1.5 block text-sm font-medium">Fichiers (JPG, PNG, JPEG, PDF, DICOM) — sélection multiple</span>
          <div className="flex items-center gap-3 rounded-md border bg-background p-3">
            <Upload className="h-4 w-4 text-muted-foreground" />
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,application/pdf,.dcm,application/dicom"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              className="text-sm"
            />
            {files.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {files.length} fichier{files.length > 1 ? "s" : ""} ·{" "}
                {(files.reduce((s, f) => s + f.size, 0) / 1024).toFixed(0)} Ko
              </span>
            )}
          </div>
          {files.length > 0 && (
            <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
              {files.map((file, i) => (
                <li key={i} className="truncate">• {file.name}</li>
              ))}
            </ul>
          )}
        </label>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
        <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "Téléversement…" : "Enregistrer"}</button>
      </div>
    </div>
  );
}

function Input({ label, value, onChange, type = "text", className }: { label: string; value: string; onChange: (v: string) => void; type?: string; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring" />
    </label>
  );
}
function Textarea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring" />
    </label>
  );
}

const KIND_LABELS: Record<SpecialtyKind, string> = { platre: "Plâtre", kine: "Kinésithérapie", dilatation: "Dilatation" };

function SpecialtyPrescriptionsTab({ patientId, patientLabel }: { patientId: string; patientLabel: string }) {
  const isSecretaire = useIsSecretaire();
  const ask = useSoftDeleteCtx();
  type SpRow = SpecialtyPrescription & { deleted_at?: string | null; deletion_reason?: string | null };
  const [rows, setRows] = useState<SpRow[]>([]);
  const [filterKind, setFilterKind] = useState<SpecialtyKind | "all">("all");
  const [filterDate, setFilterDate] = useState("");
  const [filterDoctor, setFilterDoctor] = useState("");
  const [dialog, setDialog] = useState<{ kind: SpecialtyKind; id?: string } | null>(null);

  const reload = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q = (supabase.from("specialty_prescriptions") as any).select("*").eq("patient_id", patientId).order("prescription_date", { ascending: false });
    const { data } = await q;
    setRows((data ?? []) as SpRow[]);
  }, [patientId]);
  useEffect(() => { reload(); }, [reload]);

  const filtered = rows.filter((r) =>
    (filterKind === "all" || r.kind === filterKind) &&
    (!filterDate || r.prescription_date === filterDate) &&
    (!filterDoctor || (r.prescribing_doctor ?? "").toLowerCase().includes(filterDoctor.toLowerCase()))
  );

  const remove = (id: string, label: string) => {
    ask("specialty_prescriptions", id, { label, onDone: reload });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {!isSecretaire && (["platre", "kine", "dilatation"] as SpecialtyKind[]).map((k) => (
          <button key={k} onClick={() => setDialog({ kind: k })} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" /> {KIND_TITLES[k]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 rounded-md border bg-card p-3">
        <SearchableSelect value={filterKind} onChange={(e) => setFilterKind(e.target.value as SpecialtyKind | "all")} className="rounded-md border bg-background px-2 py-1 text-sm">
          <option value="all">Tous types</option>
          <option value="platre">Plâtre</option>
          <option value="kine">Kinésithérapie</option>
          <option value="dilatation">Dilatation</option>
        </SearchableSelect>
        <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
        <input placeholder="Médecin prescripteur" value={filterDoctor} onChange={(e) => setFilterDoctor(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">Aucune prescription enregistrée.</div>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-xs uppercase">
              <tr><th className="px-3 py-2 text-left">Date</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Détail</th><th className="px-3 py-2 text-left">Médecin</th><th className="px-3 py-2 text-left">Réalisation</th><th className="px-3 py-2 text-right">Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const ds = !!r.deleted_at;
                const dCls = "rounded border bg-card px-2 py-1 text-xs hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-card";
                return (
                <tr key={r.id} className={`border-t ${ds ? "opacity-60" : ""}`}>
                  <td className="px-3 py-2">{formatDate(r.prescription_date)}</td>
                  <td className="px-3 py-2"><Badge>{KIND_LABELS[r.kind]}</Badge>{ds && <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={r.deletion_reason ?? ""}>Supprimée</span>}</td>
                  <td className="px-3 py-2">{[r.type_prescription, r.segment, r.site].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-3 py-2">{r.prescribing_doctor || "—"}</td>
                  <td className="px-3 py-2">{r.realization_date ? formatDate(r.realization_date) : "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => setDialog({ kind: r.kind, id: r.id })} disabled={ds} className={dCls} title={ds ? "Supprimée" : "Modifier"}><Pencil className="h-3 w-3" /></button>
                      <button onClick={() => printSpecialtyPrescription(r)} disabled={ds} className={dCls} title={ds ? "Supprimée" : "Imprimer"}><Printer className="h-3 w-3" /></button>
                      <button onClick={() => downloadSpecialtyPrescription(r)} disabled={ds} className={dCls} title={ds ? "Supprimée" : "PDF"}><Download className="h-3 w-3" /></button>
                      <button onClick={() => r.id && remove(r.id, `${KIND_LABELS[r.kind]} du ${formatDate(r.prescription_date)}`)} disabled={ds} className={`${dCls} border-destructive/30 text-destructive hover:bg-destructive/10`} title={ds ? "Déjà supprimée" : "Supprimer"}><Trash2 className="h-3 w-3" /></button>
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <SpecialtyPrescriptionDialog
          open={true}
          onClose={() => setDialog(null)}
          onSaved={reload}
          patientId={patientId}
          patientLabel={patientLabel}
          kind={dialog.kind}
          prescriptionId={dialog.id}
        />
      )}
    </div>
  );
}

// ----- Onglet VPA -----
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type VpaRow = any;

function VpaTab({ patientId }: { patientId: string }) {
  const [rows, setRows] = useState<VpaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dlgOpen, setDlgOpen] = useState(false);
  const [patientLabel, setPatientLabel] = useState("");
  const [diagPrincipal, setDiagPrincipal] = useState<string | null>(null);
  const [consultationId, setConsultationId] = useState<string | undefined>(undefined);
  const navigate = useNavigate();
  const load = useCallback(async () => {
    setLoading(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase.from("vpa_requests") as any)
      .select("id,statut,decision,intervention_prevue,anesthesiste_nom,created_at,rdv_date,date_realisation_vpa,diagnostic")
      .eq("patient_id", patientId)
      .order("created_at", { ascending: false });
    setRows((data ?? []) as VpaRow[]);
    setLoading(false);
  }, [patientId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    (async () => {
      const { data: p } = await supabase.from("patients").select("nom,prenom").eq("id", patientId).maybeSingle();
      if (p) setPatientLabel([p.nom, p.prenom].filter(Boolean).join(" "));
      const { data: c } = await supabase.from("consultations").select("id,diagnostic_principal").eq("patient_id", patientId).is("deleted_at", null).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
      if (c?.id) setConsultationId(c.id);
      if (c?.diagnostic_principal) setDiagPrincipal(c.diagnostic_principal);
    })();
  }, [patientId]);

  const shortId = (id: string) => parseInt(String(id).replace(/-/g, "").slice(0, 6), 16).toString();
  const statutLabel = (r: VpaRow) => r.decision === "validee" ? "Validée" : r.decision === "non_validee" ? "Non validée" : r.decision === "reportee" ? "Reportée" : r.statut === "annulee" ? "Annulée" : r.date_realisation_vpa ? "VPA en cours" : r.rdv_date ? "RDV fixé" : "Brouillon";

  const goNouvelle = async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: existing } = await (supabase.from("vpa_requests") as any)
      .select("id,statut")
      .eq("patient_id", patientId)
      .in("statut", ["rdv_non_fixe", "rdv_fixe", "vpa_en_cours"])
      .limit(1)
      .maybeSingle();
    if (existing) {
      toast.error("Une demande de VPA est déjà en cours pour ce patient. Attendez qu'elle soit validée, non validée, reportée ou annulée.");
      return;
    }
    setDlgOpen(true);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Visites pré-anesthésiques</h2>
        <button onClick={goNouvelle} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          <Plus className="h-4 w-4" /> Nouvelle VPA
        </button>
      </div>
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">N° VPA</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Responsable</th>
              <th className="px-3 py-2">Type d'intervention</th>
              <th className="px-3 py-2">Statut</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-muted-foreground">Aucune VPA.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-accent/40">
                <td className="px-3 py-2 font-mono text-xs">N°{shortId(r.id)}</td>
                <td className="px-3 py-2">{formatDate(r.date_realisation_vpa ?? r.rdv_date ?? r.created_at)}</td>
                <td className="px-3 py-2">{r.anesthesiste_nom ?? "—"}</td>
                <td className="px-3 py-2">{r.intervention_prevue ?? "—"}</td>
                <td className="px-3 py-2">{statutLabel(r)}</td>
                <td className="px-3 py-2 text-right">
                  <button onClick={() => navigate({ to: "/vpa/$id", params: { id: r.id }, search: { tab: "fiche" } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent">
                    <Eye className="h-3.5 w-3.5" /> Ouvrir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dlgOpen && (
        <PrescriptionDialog
          open={dlgOpen}
          onClose={() => { setDlgOpen(false); load(); }}
          patientId={patientId}
          patientLabel={patientLabel}
          diagnosticPrincipal={diagPrincipal}
          consultationId={consultationId}
          defaultTab="vpa"
        />
      )}
    </div>
  );
}

// ----- Onglet Programme opératoire -----
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ProgRow = any;

function ProgrammeTab({ patientId, onChange }: { patientId: string; onChange: () => void }) {
  const [rows, setRows] = useState<ProgRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [vpaSummary, setVpaSummary] = useState<VpaRow | null>(null);
  const [voirProg, setVoirProg] = useState<ProgRow | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("programmation_interventions")
      .select("id,date_prevue,heure_prevue,type_intervention,chirurgien,salle,statut,numero_vpa,numero_vpa_texte,date_vpa,responsable_vpa,diagnostic,indication,commentaire")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("date_prevue", { ascending: false });
    let list = (data ?? []) as ProgRow[];
    try {
      const numbers = await loadVpaNumbers([patientId]);
      list = list.map((row: ProgRow) => ({ ...row, ...resolveVpaNumber(row, patientId, row.date_prevue, null, numbers.programmes, numbers.vpas) }));
    } catch { /* conserve les numéros propres à chaque ligne */ }
    setRows(list);
    setLoading(false);
  }, [patientId]);
  useEffect(() => { load(); }, [load]);

  const openVpa = async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase.from("vpa_requests") as any)
      .select("*")
      .eq("patient_id", patientId)
      .eq("decision", "validee")
      .order("date_realisation_vpa", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (!data) { toast.info("Aucune VPA validée pour ce patient."); return; }
    setVpaSummary(data as VpaRow);
  };

  const supprimer = async (id: string) => {
    if (!confirm("Supprimer cette programmation ?")) return;
    const { error } = await supabase.from("programmation_interventions").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Supprimé");
    await load();
    onChange();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Programme opératoire</h2>
        <Link to="/interventions" search={{ tab: "programme", q: "", debut: "", fin: "", statut: "tous", type: "", chir: "", evo: "tous", openProgrammer: 1, patientId, vpaId: "", diagnostic: "", indication: "" } as never} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          <Plus className="h-4 w-4" /> Programmer une intervention
        </Link>
      </div>
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Date prévue</th>
              <th className="px-3 py-2">Intervention</th>
              <th className="px-3 py-2">Chirurgien</th>
              <th className="px-3 py-2">Salle</th>
              <th className="px-3 py-2">N° VPA</th>
              <th className="px-3 py-2">Statut</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-muted-foreground">Aucune intervention programmée.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-accent/40">
                <td className="px-3 py-2 whitespace-nowrap">{formatDate(r.date_prevue)}{r.heure_prevue ? ` ${r.heure_prevue.slice(0, 5)}` : ""}</td>
                <td className="px-3 py-2">{r.type_intervention}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.chirurgien ?? "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.salle ?? "—"}</td>
                <td className="px-3 py-2 font-mono text-xs">{r.numero_vpa_texte || (r.numero_vpa != null ? `N°${r.numero_vpa}` : "—")}</td>
                <td className="px-3 py-2">{r.statut}</td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setVoirProg(r)} title="Voir le programme" className="rounded p-1 hover:bg-accent"><Eye className="h-4 w-4" /></button>
                    {r.statut !== "realise" && r.statut !== "annule" && <Link to="/interventions" search={{ tab: "programme", q: "", debut: "", fin: "", statut: "tous", type: "", chir: "", evo: "tous", openProgrammer: 0, patientId: "", vpaId: "", diagnostic: "", indication: "", editProgId: r.id } as never} title="Modifier le programme" className="rounded p-1 hover:bg-accent"><Pencil className="h-4 w-4" /></Link>}
                    <button onClick={openVpa} title="Résumé VPA" className="rounded p-1 text-xs font-medium hover:bg-accent">VPA</button>
                    <button onClick={() => supprimer(r.id)} title="Supprimer" className="rounded p-1 hover:bg-accent text-destructive"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {voirProg && (
        <Dialog open onOpenChange={(o) => !o && setVoirProg(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Programme opératoire</DialogTitle></DialogHeader>
            <div className="space-y-1.5 text-sm">
              <div><b>Date :</b> {formatDate(voirProg.date_prevue)}{voirProg.heure_prevue ? ` ${voirProg.heure_prevue.slice(0, 5)}` : ""}</div>
              <div><b>Diagnostic :</b> {voirProg.diagnostic ?? "—"}</div>
              <div><b>Indication :</b> {voirProg.indication ?? "—"}</div>
              <div><b>Intervention :</b> {voirProg.type_intervention ?? "—"}</div>
              <div><b>Chirurgien :</b> {voirProg.chirurgien ?? "—"}</div>
              <div><b>Salle :</b> {voirProg.salle ?? "—"}</div>
              <div><b>N° VPA :</b> {voirProg.numero_vpa_texte || (voirProg.numero_vpa != null ? voirProg.numero_vpa : "—")}{voirProg.date_vpa ? ` · ${formatDate(voirProg.date_vpa)}` : ""}{voirProg.responsable_vpa ? ` · ${voirProg.responsable_vpa}` : ""}</div>
              <div><b>Commentaire :</b> {voirProg.commentaire ?? "—"}</div>
              <div><b>Statut :</b> {voirProg.statut}</div>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {vpaSummary && (
        <Dialog open onOpenChange={(o) => !o && setVpaSummary(null)}>
          <DialogContent className="max-w-2xl">
            <DialogHeader><DialogTitle>Résumé de la VPA validée</DialogTitle></DialogHeader>
            <div className="space-y-2 text-sm">
              <div><b>Diagnostic :</b> {vpaSummary.diagnostic ?? "—"}</div>
              <div><b>Intervention prévue :</b> {vpaSummary.intervention_prevue ?? "—"}</div>
              <div><b>Anesthésiste :</b> {vpaSummary.anesthesiste_nom ?? "—"}</div>
              <div><b>Date réalisation :</b> {vpaSummary.date_realisation_vpa ? formatDate(vpaSummary.date_realisation_vpa) : "—"}</div>
              <div><b>ASA :</b> {vpaSummary.asa ?? "—"}</div>
              <div><b>Risque anesthésique :</b> {vpaSummary.risque_anesthesique ?? "—"}</div>
              <div><b>Recommandations :</b> {vpaSummary.recommandations ?? "—"}</div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
