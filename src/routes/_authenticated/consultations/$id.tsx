import { createFileRoute, Link, useRouter, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, sexeLabel, ageDisplay } from "@/lib/medical";
import { ArrowLeft, FileText, Printer, Download, Trash2, Pencil, CheckCircle2, Clock, Calendar, User, Stethoscope, ClipboardList, Activity, Lock, Eye, Phone, Cake, CalendarPlus, BedDouble, Pill, HeartCrack } from "lucide-react";
import { toast } from "sonner";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { PrescriptionList } from "@/components/PrescriptionList";
import { SpecialtyPrescriptionDialog } from "@/components/SpecialtyPrescriptionDialog";
import { RendezVousDialog } from "@/components/RendezVousDialog";
import { TraitementDialog } from "@/components/TraitementDialog";
import { downloadPrescriptionRecord, printPrescriptionRecord, viewPrescriptionRecord } from "@/lib/prescriptions-pdf";
import { downloadSpecialtyPrescription, printSpecialtyPrescription, viewSpecialtyPrescription, KIND_LABELS, type SpecialtyKind, type SpecialtyPrescription } from "@/lib/specialty-prescription-pdf";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { BackButton } from "@/components/BackButton";
import { DecesConsultationDialog } from "@/components/DecesConsultationDialog";
import { DECES_CONSULTATION_LABELS, isDecesConsultation } from "@/lib/deces";
import { buildConsultationSummary, downloadConsultationSummary, fetchConsultationSummary, printConsultationSummary, viewConsultationSummary } from "@/lib/encounter-summary";

export const Route = createFileRoute("/_authenticated/consultations/$id")({
  head: () => ({ meta: [{ title: "Consultation et prescriptions — CHIRPEDIA" }, { name: "description", content: "Dossier de consultation, diagnostics et prescriptions du patient." }, { property: "og:title", content: "Consultation — CHIRPEDIA" }, { property: "og:description", content: "Consultation médicale et prescriptions associées." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Page,
  errorComponent: ({ error }) => <div className="p-6 text-sm text-destructive">Erreur : {(error as Error).message}</div>,
  notFoundComponent: () => <div className="p-6 text-sm">Consultation introuvable.</div>,
});

type Patient = { id: string; prenom: string; nom: string; numero_dossier: string; telephone_parent: string | null; sexe: string | null; date_naissance: string | null; tranche_age: string | null };
type Consult = {
  id: string;
  date_consultation: string;
  date_premiere_consultation: string | null;
  date_survenue: string | null;
  date_premier_soin: string | null;
  motif: string | null;
  plaintes: string | null;
  examen_clinique: string | null;
  conduite_a_tenir: string | null;
  diagnostic_principal: string | null;
  statut: string;
  date_deces: string | null;
  heure_deces: string | null;
  motif_deces: string | null;
  modifie_le: string | null;
  motif_modification: string | null;
  patient_id: string;
  patient: Patient | null;
};
type Prescription = {
  id: string; date_prescription: string; type: string;
  examens: string[]; notes: string | null;
  numero_vpa: string | null; date_vpa: string | null; decision_vpa: string | null;
  deleted_at?: string | null; deletion_reason?: string | null;
};
type SpPresc = SpecialtyPrescription & { deleted_at?: string | null; deletion_reason?: string | null };

// Cache module-scope : navigation instantanée entre consultations déjà vues
type DetailSnapshot = { c: Consult; diag: { type: string; nom: string }[]; presc: Prescription[]; specPresc: SpPresc[] };
const detailCache = new Map<string, DetailSnapshot>();

function diffJours(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const da = String(a).slice(0, 10);
  const db = String(b).slice(0, 10);
  const ta = Date.UTC(+da.slice(0, 4), +da.slice(5, 7) - 1, +da.slice(8, 10));
  const tb = Date.UTC(+db.slice(0, 4), +db.slice(5, 7) - 1, +db.slice(8, 10));
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return null;
  return Math.round((tb - ta) / 86_400_000);
}

function Page() {
  const { id } = Route.useParams();
  const router = useRouter();
  const navigate = useNavigate();
  const ask = useSoftDeleteCtx();
  const cached = detailCache.get(id);
  const [c, setC] = useState<Consult | null>(cached?.c ?? null);
  const [diag, setDiag] = useState<{ type: string; nom: string }[]>(cached?.diag ?? []);
  const [presc, setPresc] = useState<Prescription[]>(cached?.presc ?? []);
  const [specPresc, setSpecPresc] = useState<SpPresc[]>(cached?.specPresc ?? []);
  const [loading, setLoading] = useState(!cached);
  const [open, setOpen] = useState(false);
  const [rdvOpen, setRdvOpen] = useState(false);
  const [trtOpen, setTrtOpen] = useState(false);
  const [decesOpen, setDecesOpen] = useState(false);
  const [specEdit, setSpecEdit] = useState<{ kind: SpecialtyKind; id?: string } | null>(null);
  const [summary, setSummary] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    fetchConsultationSummary(id)
      .then((data) => { if (alive) setSummary(buildConsultationSummary(data)); })
      .catch(() => { if (alive) setSummary([]); });
    return () => { alive = false; };
  }, [id, presc.length, specPresc.length]);

  const load = useCallback(async () => {
    if (!detailCache.has(id)) setLoading(true);
    const { data: cons } = await supabase
      .from("consultations")
      .select("id,date_consultation,date_premiere_consultation,date_survenue,date_premier_soin,motif,plaintes,examen_clinique,conduite_a_tenir,diagnostic_principal,statut,date_deces,heure_deces,motif_deces,modifie_le,motif_modification,patient_id,patient:patients!inner(id,prenom,nom,numero_dossier,telephone_parent,sexe,date_naissance,tranche_age)")
      .eq("id", id).maybeSingle();
    const consult = cons as unknown as Consult;
    setC(consult);
    if (cons) {
      const [dRes, pRes, spRes] = await Promise.all([
        supabase.from("consultation_diagnostics").select("type,pathologie:pathologies(nom)").eq("consultation_id", id),
        supabase.from("prescriptions").select("id,date_prescription,type,examens,notes,numero_vpa,date_vpa,decision_vpa,deleted_at,deletion_reason").eq("consultation_id", id).order("date_prescription", { ascending: false }),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from("specialty_prescriptions") as any).select("*").eq("consultation_id", id).order("prescription_date", { ascending: false }),
      ]);
      const nextDiag = ((dRes.data ?? []) as { type: string; pathologie: { nom: string } | null }[]).map((x) => ({ type: x.type, nom: x.pathologie?.nom ?? "" }));
      const nextPresc = (pRes.data ?? []) as Prescription[];
      const nextSpec = (spRes.data ?? []) as SpPresc[];
      setDiag(nextDiag);
      setPresc(nextPresc);
      setSpecPresc(nextSpec);
      detailCache.set(id, { c: consult, diag: nextDiag, presc: nextPresc, specPresc: nextSpec });
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const delaiConsult = useMemo(() => diffJours(c?.date_survenue, c?.date_premiere_consultation), [c]);
  const delaiPEC = useMemo(() => diffJours(c?.date_premiere_consultation, c?.date_premier_soin), [c]);

  const supprimerPrescription = (pid: string) => {
    ask("prescriptions", pid, { label: "Prescription", onDone: load });
  };

  const toggleStatut = async () => {
    if (!c || isDecesConsultation(c.statut)) return;
    const next = c.statut === "termine" ? "en_cours" : "termine";
    const { error } = await supabase.from("consultations").update({ statut: next }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(next === "termine" ? "Consultation marquée terminée" : "Consultation rouverte");
    load();
  };

  const supprimerConsultation = () => {
    ask("consultations", id, {
      label: `Consultation du ${formatDate(c?.date_consultation ?? "")}`,
      onDone: () => navigate({ to: "/consultations" }),
    });
  };

  const modifierConsultation = () => {
    const motif = window.prompt("Motif de modification de la consultation", c?.motif_modification ?? "");
    if (motif === null) return;
    if (!motif.trim()) return toast.error("Motif de modification requis");
    navigate({ to: "/consultations/nouveau", search: { consultation_id: id, motif_modification: motif.trim() } });
  };

  const imprimerFiche = () => window.print();

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Chargement…</div>;
  if (!c) return <div className="p-6 text-sm">Consultation introuvable.</div>;

  const principal = diag.filter((d) => d.type === "principal").map((d) => d.nom).join(", ") || c.diagnostic_principal;
  const secondaires = diag.filter((d) => d.type === "secondaire").map((d) => d.nom).join(", ");
  const isTermine = c.statut === "termine";
  const isDeces = isDecesConsultation(c.statut);

  return (
    <div className="mx-auto max-w-4xl space-y-5 print:max-w-none">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="flex items-start gap-3">
          <BackButton fallback="/consultations" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">Consultation</h1>
              {c.modifie_le && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"><Pencil className="h-3 w-3" />Modifiée</span>
              )}
              {isDecesConsultation(c.statut) ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2.5 py-0.5 text-xs font-medium text-destructive"><HeartCrack className="h-3 w-3" />{DECES_CONSULTATION_LABELS[c.statut]}</span>
              ) : isTermine ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="h-3 w-3" />Terminée</span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"><Clock className="h-3 w-3" />En cours</span>
              )}
            </div>
            {c.patient && (
              <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                <p>
                  <User className="mr-1 inline h-3.5 w-3.5" />
                  <Link to="/patients/$id" params={{ id: c.patient.id }} className="text-primary hover:underline">{c.patient.prenom} {c.patient.nom}</Link>
                  <span className="ml-2 font-mono text-xs">{c.patient.numero_dossier}</span>
                </p>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" />{c.patient.telephone_parent || "—"}</span>
                  <span className="inline-flex items-center gap-1"><Cake className="h-3 w-3" />{ageDisplay(c.patient)}</span>
                  <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{sexeLabel(c.patient.sexe)}</span>
                  {c.modifie_le && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-400">Modifié le {formatDate(c.modifie_le)}</span>}
                </p>
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isDeces && (
            <button onClick={toggleStatut} className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">
              {isTermine ? <><Clock className="h-4 w-4" />Rouvrir</> : <><CheckCircle2 className="h-4 w-4" />Terminer</>}
            </button>
          )}
          <button onClick={() => setDecesOpen(true)} className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 bg-card px-3 py-2 text-sm text-destructive hover:bg-destructive/10"><HeartCrack className="h-4 w-4" />{isDeces ? "Modifier le décès" : "Déclarer un décès"}</button>
          <button onClick={modifierConsultation} className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Pencil className="h-4 w-4" />Modifier</button>
          <button onClick={imprimerFiche} className="inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={supprimerConsultation} className="inline-flex items-center gap-1.5 rounded-md border border-destructive/30 px-3 py-2 text-sm text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" />Supprimer</button>
        </div>
      </div>

      {isDecesConsultation(c.statut) && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm print:hidden">
          <p className="flex items-center gap-2 font-semibold text-destructive"><HeartCrack className="h-4 w-4" />{DECES_CONSULTATION_LABELS[c.statut]}</p>
          <p className="mt-1 text-muted-foreground">
            {c.date_deces ? `Le ${formatDate(c.date_deces)}` : "Date non renseignée"}{c.heure_deces ? ` à ${c.heure_deces.slice(0, 5)}` : ""}{c.motif_deces ? ` — ${c.motif_deces}` : ""}
          </p>
        </div>
      )}
      <DecesConsultationDialog
        open={decesOpen}
        onClose={() => setDecesOpen(false)}
        consultationId={c.id}
        patientId={c.patient_id}
        dateConsultation={c.date_consultation}
        initial={{ statut: c.statut, date: c.date_deces, heure: c.heure_deces, motif: c.motif_deces }}
        onSaved={load}
      />

      {/* Hero card */}
      <section className="overflow-hidden rounded-xl border bg-gradient-to-br from-primary/5 via-card to-card shadow-sm">
        <div className="grid gap-4 p-6 sm:grid-cols-4">
          <HeroStat icon={<Calendar className="h-4 w-4" />} label="Consultation" value={formatDate(c.date_consultation)} />
          <HeroStat icon={<Activity className="h-4 w-4" />} label="Survenue" value={c.date_survenue ? formatDate(c.date_survenue) : "—"} />
          <HeroStat icon={<Activity className="h-4 w-4" />} label="Premier soin" value={c.date_premier_soin ? formatDate(c.date_premier_soin) : "—"} />
          <HeroStat
            icon={<Stethoscope className="h-4 w-4" />}
            label="Diagnostic principal"
            value={principal || "—"}
            accent
          />
        </div>
        <div className="grid gap-2 border-t bg-secondary/30 p-4 text-sm sm:grid-cols-2">
          <div><span className="font-medium">Délai de consultation :</span> {delaiConsult == null ? "—" : `${delaiConsult} jour${Math.abs(delaiConsult) > 1 ? "s" : ""}`}</div>
          <div><span className="font-medium">Délai de prise en charge :</span> {delaiPEC == null ? "—" : `${delaiPEC} jour${Math.abs(delaiPEC) > 1 ? "s" : ""}`}</div>
        </div>
      </section>

      {/* Actions de suite */}
      <section className="rounded-xl border bg-card p-4 shadow-sm print:hidden">
        <div className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Suite de consultation</div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setRdvOpen(true)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><CalendarPlus className="h-4 w-4" />Rendez-vous</button>
          <button onClick={() => navigate({ to: "/hospitalisations/nouveau", search: { patient_id: c.patient_id } })} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><BedDouble className="h-4 w-4" />Hospitaliser</button>
          <button onClick={() => setTrtOpen(true)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Pill className="h-4 w-4" />Traitement</button>
        </div>
      </section>

      {/* Clinique */}
      <section className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <ClipboardList className="h-4 w-4" />Clinique
        </div>
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          <Field label="Motif">{c.motif || "—"}</Field>
          {c.modifie_le && <Field label="Motif de modification">{c.motif_modification || "—"}</Field>}
          <Field label="Diagnostics secondaires">{secondaires || "—"}</Field>
          <Field label="Plaintes" className="sm:col-span-2">{c.plaintes || "—"}</Field>
          <Field label="Examen clinique" className="sm:col-span-2">{c.examen_clinique || "—"}</Field>
          <Field label="Conduite à tenir" className="sm:col-span-2">{c.conduite_a_tenir || "—"}</Field>
        </div>
      </section>

      {/* Résumé de la consultation */}
      <section className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <FileText className="h-4 w-4" />Résumé de la consultation
          </div>
          <div className="flex gap-1 print:hidden">
            <button onClick={() => viewConsultationSummary(id).catch((e) => toast.error(e instanceof Error ? e.message : "Erreur"))} title="Visualiser" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Eye className="h-4 w-4" /></button>
            <button onClick={() => printConsultationSummary(id).catch((e) => toast.error(e instanceof Error ? e.message : "Erreur"))} title="Imprimer" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Printer className="h-4 w-4" /></button>
            <button onClick={() => downloadConsultationSummary(id).catch((e) => toast.error(e instanceof Error ? e.message : "Erreur"))} title="Télécharger" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Download className="h-4 w-4" /></button>
          </div>
        </div>
        {summary.length === 0 ? (
          <p className="text-sm text-muted-foreground">Préparation du résumé…</p>
        ) : (
          <div className="space-y-2 text-sm leading-relaxed">
            {summary.map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}
          </div>
        )}
      </section>

      {/* Prescriptions */}
      <PrescriptionList patientId={c.patient_id} consultationId={c.id} refreshKey={Number(open) + Number(trtOpen)} readOnly={isTermine} />
      <section className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <FileText className="h-4 w-4" />Prescriptions & VPA
          </div>
          <button
            onClick={() => setOpen(true)}
            disabled={isTermine}
            title={isTermine ? "Consultation terminée — prescription verrouillée" : undefined}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isTermine ? <Lock className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
            Prescrire des examens
          </button>
        </div>
        {presc.length === 0 ? (
          <p className="rounded-md border border-dashed bg-secondary/30 p-6 text-center text-sm text-muted-foreground">Aucune prescription.</p>
        ) : (
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Contenu</th><th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {presc.map((p) => {
                  const ds = !!p.deleted_at;
                  const dCls = "inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent";
                  return (
                  <tr key={p.id} className={ds ? "opacity-60" : ""}>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(p.date_prescription)}</td>
                    <td className="px-3 py-2">
                      {p.type === "vpa" ? <span className="inline-flex rounded-full bg-blue-500/10 px-2 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-400">VPA</span>
                        : <span className="capitalize">{p.type}</span>}
                      {ds && <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={p.deletion_reason ?? ""}>Supprimée</span>}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {p.type === "vpa"
                        ? `N° ${p.numero_vpa ?? "—"} · ${p.decision_vpa === "non_apte" ? "NON APTE" : p.decision_vpa === "apte" ? "APTE" : p.decision_vpa === "encours" ? "EN COURS" : "—"}`
                        : `${p.examens.slice(0, 4).join(", ")}${p.examens.length > 4 ? `, +${p.examens.length - 4}` : ""}`}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => viewPrescriptionRecord(p.id)} disabled={ds} title={ds ? "Supprimée" : "Visualiser"} className={dCls}><Eye className="h-4 w-4" /></button>
                        <button onClick={() => printPrescriptionRecord(p.id)} disabled={ds} title={ds ? "Supprimée" : "Imprimer"} className={dCls}><Printer className="h-4 w-4" /></button>
                        <button onClick={() => downloadPrescriptionRecord(p.id)} disabled={ds} title={ds ? "Supprimée" : "Télécharger"} className={dCls}><Download className="h-4 w-4" /></button>
                        <button onClick={() => supprimerPrescription(p.id)} disabled={ds || isTermine} title={ds ? "Déjà supprimée" : (isTermine ? "Verrouillée" : "Supprimer")} className={`${dCls} hover:bg-destructive/10 hover:text-destructive`}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Prescriptions spécialisées */}
      <section className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          <FileText className="h-4 w-4" />Prescriptions spécialisées
        </div>
        {specPresc.length === 0 ? (
          <p className="rounded-md border border-dashed bg-secondary/30 p-6 text-center text-sm text-muted-foreground">Aucune prescription spécialisée. Utilisez « Prescrire des examens » → onglets Plâtre / Kinésithérapie / Dilatations.</p>
        ) : (
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Détail</th><th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {specPresc.map((sp) => {
                  const ds = !!sp.deleted_at;
                  const dCls = "inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent";
                  return (
                  <tr key={sp.id} className={ds ? "opacity-60" : ""}>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(sp.prescription_date)}</td>
                    <td className="px-3 py-2">{KIND_LABELS[sp.kind as SpecialtyKind]}{ds && <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={sp.deletion_reason ?? ""}>Supprimée</span>}</td>
                    <td className="px-3 py-2 text-muted-foreground">{[sp.type_prescription, sp.segment, sp.site].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => viewSpecialtyPrescription(sp)} disabled={ds} title={ds ? "Supprimée" : "Visualiser"} className={dCls}><Eye className="h-4 w-4" /></button>
                        <button onClick={() => printSpecialtyPrescription(sp)} disabled={ds} title={ds ? "Supprimée" : "Imprimer"} className={dCls}><Printer className="h-4 w-4" /></button>
                        <button onClick={() => downloadSpecialtyPrescription(sp)} disabled={ds} title={ds ? "Supprimée" : "Télécharger"} className={dCls}><Download className="h-4 w-4" /></button>
                        <button onClick={() => setSpecEdit({ kind: sp.kind as SpecialtyKind, id: sp.id })} disabled={ds || isTermine} title={ds ? "Supprimée" : "Modifier"} className={dCls}><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => sp.id && ask("specialty_prescriptions", sp.id, { label: KIND_LABELS[sp.kind as SpecialtyKind], onDone: load })} disabled={ds || isTermine} title={ds ? "Déjà supprimée" : "Supprimer"} className={`${dCls} hover:bg-destructive/10 hover:text-destructive`}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {c.patient && (
        <PrescriptionDialog
          open={open}
          onClose={() => { setOpen(false); load(); router.invalidate(); }}
          patientId={c.patient_id}
          patientLabel={`${c.patient.prenom} ${c.patient.nom}`}
          diagnosticPrincipal={principal}
          motif={c.motif}
          consultationId={c.id}
        />
      )}
      {c.patient && specEdit && (
        <SpecialtyPrescriptionDialog
          open={true}
          onClose={() => setSpecEdit(null)}
          onSaved={() => { setSpecEdit(null); load(); }}
          patientId={c.patient_id}
          patientLabel={`${c.patient.prenom} ${c.patient.nom}`}
          diagnostic={principal}
          indication={c.motif}
          kind={specEdit.kind}
          prescriptionId={specEdit.id}
          consultationId={c.id}
        />
      )}
      {c.patient && (
        <RendezVousDialog
          open={rdvOpen}
          onClose={() => setRdvOpen(false)}
          patientId={c.patient_id}
          patientLabel={`${c.patient.prenom} ${c.patient.nom}`}
          defaultMotif={c.motif}
        />
      )}
      {c.patient && (
        <TraitementDialog
          open={trtOpen}
          onClose={() => setTrtOpen(false)}
          patientId={c.patient_id}
          patientLabel={`${c.patient.prenom} ${c.patient.nom}`}
          consultationId={c.id}
        />
      )}
    </div>
  );
}


function HeroStat({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border bg-card/60 p-3 ${accent ? "ring-1 ring-primary/30" : ""}`}>
      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground">{icon}{label}</div>
      <div className={`mt-1 text-sm font-semibold ${accent ? "text-primary" : ""}`}>{value}</div>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{children}</div>
    </div>
  );
}
