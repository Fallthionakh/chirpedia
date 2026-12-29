import { isDecesHospitalisation } from "@/lib/deces";
import { syncPatientDeces } from "@/lib/deces-patient";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { ArrowLeft, Activity, LogOut, Plus, Trash2, Pencil, Pill, ClipboardList, Check, AlertTriangle, Clock, CalendarClock, History } from "lucide-react";
import { ConsignesDialog, CONSIGNE_TYPES, PRIORITES, type Consigne } from "@/components/ConsignesDialog";
import { getCurrentUserName } from "@/lib/current-user";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { TraitementHospitalisationDialog } from "@/components/TraitementHospitalisationDialog";
import { SurveillanceTraitements } from "@/components/SurveillanceTraitements";
import { BackButton } from "@/components/BackButton";
import { RendezVousDialog } from "@/components/RendezVousDialog";
import { TraitementPrescriptionForm } from "@/components/TraitementDialog";
import { PrescriptionList } from "@/components/PrescriptionList";
import { Button } from "@/components/ui/button";
import { DISCHARGE_TAG, fetchTreatments, generateOrdonnanceSortiePdf, openPdf, printPdf, sharePdf, treatmentDosage, treatmentName, treatmentRhythm, treatmentRoute, type TreatmentRow } from "@/lib/ordonnance-sortie-pdf";
import { buildHospitalisationSummary, downloadHospitalisationSummary, fetchHospitalisationSummary, printHospitalisationSummary, viewHospitalisationSummary } from "@/lib/encounter-summary";
import { Download, Eye, Printer } from "lucide-react";
import { RdvActionsDialog, type RdvActionRow } from "@/components/RdvActionsDialog";
import { ExeatDocuments, exeatDocMarker, uploadExeatDocuments } from "@/components/ExeatDocuments";
import { ModifierHospitalisationDialog, useCanManageHospitalisations } from "@/components/HospitalisationActions";


export const Route = createFileRoute("/_authenticated/hospitalisations/$id")({
  head: () => ({ meta: [{ title: "Hospitalisation et prescriptions — CHIRPEDIA" }, { name: "description", content: "Séjour hospitalier, surveillance et prescriptions du patient." }, { property: "og:title", content: "Hospitalisation — CHIRPEDIA" }, { property: "og:description", content: "Dossier d’hospitalisation et prescriptions du séjour." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: HospiDetail,
});

type Hospi = {
  id: string; patient_id: string; date_entree: string; date_sortie: string | null;
  service: string | null; lit: string | null; motif: string | null;
  diagnostic_entree: string | null; diagnostic_sortie: string | null; observations: string | null;
  devenir: string | null;
  discharge_date: string | null; discharge_time: string | null; discharge_reason: string | null;
  discharge_summary: string | null; discharge_treatment: string | null;
  hospitalization_status: string; closed_at: string | null;
  modifie_le: string | null; motif_modification: string | null;
  type_sejour: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null;
};

type Surveillance = {
  id: string; hospitalisation_id: string; observation_date: string;
  systolic_bp: number | null; diastolic_bp: number | null; temperature: number | null;
  pulse: number | null; respiratory_rate: number | null; urine_output: number | null;
  poids: number | null;
  observations: string | null;

};

type PreviousHospitalisation = {
  id: string;
  date_entree: string;
  date_sortie: string | null;
  discharge_date: string | null;
  type_sejour: string | null;
};

const DISCHARGE_REASONS = ["Guérison", "Amélioration", "État stable", "Référence", "Transfert", "Sortie contre avis médical", "Décès", "Rendez-vous", "Suivi", "Autres"] as const;
type DischargeReason = typeof DISCHARGE_REASONS[number];

function detailConfig(r: DischargeReason): { label: string; required: boolean } | null {
  switch (r) {
    case "Référence": return { label: "Structure / service de référence", required: true };
    case "Transfert": return { label: "Destination du transfert", required: true };
    case "Sortie contre avis médical": return { label: "Précisions", required: true };
    case "Décès": return { label: "Motif du décès", required: true };
    case "Autres": return { label: "Précisions", required: true };
    default: return null;
  }
}


function statusBadge(h: Hospi) {
  const s = h.hospitalization_status;
  const isObs = h.type_sejour === "observation";
  if (s === "cloturee") {
    if (isDecesHospitalisation(h.discharge_reason)) return { label: "Décédé", cls: "bg-destructive/15 text-destructive" };
    if (h.discharge_reason === "Référence" || h.discharge_reason === "Transfert") return { label: "Référé/Transféré", cls: "bg-orange-500/15 text-orange-600" };
    return { label: "Exéat réalisé", cls: "bg-muted text-muted-foreground" };
  }
  if (isObs) return { label: "En observation", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" };
  return { label: "Hospitalisé", cls: "bg-success/15 text-success" };
}

function HospiDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const ask = useSoftDeleteCtx();
  const [h, setH] = useState<Hospi | null>(null);
  const [items, setItems] = useState<Surveillance[]>([]);
  const [loading, setLoading] = useState(true);
  const [survOpen, setSurvOpen] = useState(false);
  const [constantesOpen, setConstantesOpen] = useState(false);
  const [exeatOpen, setExeatOpen] = useState(false);
  const [exeatEditOpen, setExeatEditOpen] = useState(false);
  const [modifOpen, setModifOpen] = useState(false);
  const canManage = useCanManageHospitalisations();
  const [trtOpen, setTrtOpen] = useState(false);
  const [summary, setSummary] = useState<string[]>([]);
  const [consOpen, setConsOpen] = useState(false);
  const [consignes, setConsignes] = useState<Consigne[]>([]);
  const [nextRdv, setNextRdv] = useState<RdvActionRow | null>(null);
  const [selectedRdv, setSelectedRdv] = useState<RdvActionRow | null>(null);
  const [previousHospitalisations, setPreviousHospitalisations] = useState<PreviousHospitalisation[]>([]);

  const loadConsignes = useCallback(async () => {
    const { data } = await supabase
      .from("patient_consignes")
      .select("id,patient_id,hospitalisation_id,service,lit,type,priorite,contenu,echeance,statut,done_at,done_nom,auteur_nom,created_at")
      .eq("hospitalisation_id", id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    setConsignes((data ?? []) as Consigne[]);
  }, [id]);

  useEffect(() => { void loadConsignes(); }, [loadConsignes]);

  const markConsigneDone = async (c: Consigne) => {
    const { data: u } = await supabase.auth.getUser();
    const nom = await getCurrentUserName();
    const { error } = await supabase
      .from("patient_consignes")
      .update({ statut: "faite", done_at: new Date().toISOString(), done_by: u.user?.id ?? null, done_nom: nom || null })
      .eq("id", c.id);
    if (error) return toast.error(error.message);
    toast.success("Consigne marquée comme faite");
    await loadConsignes();
  };


  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: hd }, { data: sd }] = await Promise.all([
      supabase.from("hospitalisations").select("*,patient:patients!inner(id,prenom,nom,numero_dossier)").eq("id", id).maybeSingle(),
      supabase.from("hospital_surveillance" as never).select("*").eq("hospitalisation_id", id).is("deleted_at", null).order("observation_date"),
    ]);
    const hospitalisation = hd as unknown as Hospi | null;
    setH(hospitalisation);
    setItems((sd ?? []) as unknown as Surveillance[]);
    if (hospitalisation) {
      const today = new Date().toISOString().slice(0, 10);
      const [{ data: rdvData }, { data: previousData }] = await Promise.all([
        supabase
          .from("rendez_vous")
          .select("id,date_rdv,heure_rdv,type,statut,motif,commentaire,patient:patients(prenom,nom,numero_dossier)")
          .eq("patient_id", hospitalisation.patient_id)
          .is("deleted_at", null)
          .in("statut", ["prevu", "reporte"])
          .gte("date_rdv", hospitalisation.discharge_date ?? today)
          .order("date_rdv", { ascending: true })
          .order("heure_rdv", { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("hospitalisations")
          .select("id,date_entree,date_sortie,discharge_date,type_sejour")
          .eq("patient_id", hospitalisation.patient_id)
          .neq("id", hospitalisation.id)
          .is("deleted_at", null)
          .order("date_entree", { ascending: false }),
      ]);
      setNextRdv((rdvData as unknown as RdvActionRow | null) ?? null);
      setPreviousHospitalisations((previousData ?? []) as PreviousHospitalisation[]);
    } else {
      setNextRdv(null);
      setPreviousHospitalisations([]);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let alive = true;
    fetchHospitalisationSummary(id)
      .then((data) => { if (alive) setSummary(buildHospitalisationSummary(data)); })
      .catch(() => { if (alive) setSummary([]); });
    return () => { alive = false; };
  }, [id, items.length, h?.hospitalization_status]);

  if (loading || !h) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;

  const closed = h.hospitalization_status === "cloturee";
  const badge = statusBadge(h);
  const last = items[items.length - 1];

  const removeSurv = (sid: string, dateLabel: string) => {
    ask("hospital_surveillance", sid, { label: `Surveillance du ${dateLabel}`, onDone: load });
  };


  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton fallback={h.type_sejour === "observation" ? "/observations" : "/hospitalisations"} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight">{h.type_sejour === "observation" ? "Mise en observation" : "Hospitalisation"}</h1>
              {h.modifie_le && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"><Pencil className="h-3 w-3" />Modifiée</span>}
            </div>
            <p className="text-sm text-muted-foreground">
              {h.patient ? <Link to="/patients/$id" params={{ id: h.patient.id }} className="text-primary hover:underline">{h.patient.prenom} {h.patient.nom}</Link> : "—"}
              {" · "}Entrée {formatDate(h.date_entree)}{h.discharge_date && ` · Exéat ${formatDate(h.discharge_date)}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${badge.cls}`}>{badge.label}</span>
          {canManage && <button onClick={() => setModifOpen(true)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Pencil className="h-4 w-4" />Modifier</button>}
          <button onClick={() => setTrtOpen(true)} disabled={closed} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent disabled:opacity-50"><Pill className="h-4 w-4" />Traitement</button>
          <button onClick={() => setSurvOpen(true)} disabled={closed} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent disabled:opacity-50"><Activity className="h-4 w-4" />Surveillance</button>
          <button onClick={() => setConsOpen(true)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><ClipboardList className="h-4 w-4" />Consignes</button>
          {closed ? (
            <button onClick={() => setExeatEditOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><LogOut className="h-4 w-4" />Modifier l'exéat</button>
          ) : (
            <button onClick={() => setExeatOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><LogOut className="h-4 w-4" />Exéat</button>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Informations">
          <KV k="Service" v={h.service} />
          <KV k="Lit" v={h.lit} />
          <KV k="Motif" v={h.motif} />
          {h.modifie_le && <KV k="Motif de modification" v={h.motif_modification || "—"} />}
          <KV k="Diagnostic d'entrée" v={h.diagnostic_entree} />
          <KV k="Diagnostic de sortie" v={h.diagnostic_sortie} />
          <KV k="Observations" v={h.observations} />
          <div className="mt-4 border-t pt-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
              <History className="h-3.5 w-3.5" />Anciennes hospitalisations
            </div>
            {previousHospitalisations.length === 0 ? (
              <p className="text-sm italic text-muted-foreground">Aucune hospitalisation antérieure.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {previousHospitalisations.map((previous) => (
                  <Link
                    key={previous.id}
                    to="/hospitalisations/$id"
                    params={{ id: previous.id }}
                    className="inline-flex items-center gap-1.5 rounded-md border bg-secondary/40 px-2.5 py-1.5 text-xs font-medium text-primary hover:border-primary/40 hover:bg-primary/10"
                    title="Ouvrir cette hospitalisation"
                  >
                    {formatDate(previous.date_entree)}
                    {(previous.discharge_date || previous.date_sortie) && ` → ${formatDate(previous.discharge_date ?? previous.date_sortie ?? "")}`}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </Card>
        <Card title="Exéat">
          {closed ? (
            <>
              <KV k="Date" v={h.discharge_date ? formatDate(h.discharge_date) : null} />
              <KV k="Heure" v={h.discharge_time} />
              <KV k="Motif" v={h.discharge_reason} />
              <KV k="Résumé de sortie" v={h.discharge_summary} />
              <KV k={isDecesHospitalisation(h.discharge_reason) ? "Circonstances du décès" : "Traitement de sortie"} v={h.discharge_treatment} />
              <div className="mt-3 border-t pt-3">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                  <CalendarClock className="h-3.5 w-3.5" />Rendez-vous fixé
                </div>
                {nextRdv ? (
                  <button
                    type="button"
                    onClick={() => setSelectedRdv(nextRdv)}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-primary/25 bg-primary/5 px-3 py-2 text-left hover:bg-primary/10"
                    title="Modifier ce rendez-vous"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-primary">{formatDate(nextRdv.date_rdv)}{nextRdv.heure_rdv ? ` à ${nextRdv.heure_rdv.slice(0, 5)}` : ""}</span>
                      <span className="block text-xs text-muted-foreground">{nextRdv.motif || "Rendez-vous de suivi"}</span>
                    </span>
                    <Pencil className="h-4 w-4 shrink-0 text-primary" />
                  </button>
                ) : (
                  <p className="text-sm italic text-muted-foreground">Aucun rendez-vous actif.</p>
                )}
              </div>
              <div className="mt-3 border-t pt-3">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                  <ClipboardList className="h-3.5 w-3.5" />Consignes
                </div>
                {h.discharge_treatment && <p className="mb-2 whitespace-pre-wrap text-sm">{h.discharge_treatment}</p>}
                {consignes.length > 0 ? (
                  <ul className="space-y-1.5">
                    {consignes.map((consigne) => (
                      <li key={consigne.id} className="rounded-md bg-secondary/50 px-2.5 py-2 text-xs">
                        <span className="font-medium">{consigne.contenu}</span>
                        <span className="ml-2 text-muted-foreground">· {consigne.statut === "faite" ? "Effectué" : "À faire"}</span>
                      </li>
                    ))}
                  </ul>
                ) : !h.discharge_treatment ? (
                  <p className="text-sm italic text-muted-foreground">Aucune consigne enregistrée.</p>
                ) : null}
              </div>
              {!isDecesHospitalisation(h.discharge_reason) && (
                <div className="pt-2">
                  <Button size="sm" variant="outline" onClick={async () => {
                    const treatments = await fetchTreatments({ patientId: h.patient_id, hospitalisationId: h.id, dischargeOnly: true });
                    const doc = await generateOrdonnanceSortiePdf({ patientId: h.patient_id, treatments, dischargeDate: h.discharge_date, diagnostic: h.diagnostic_sortie ?? h.diagnostic_entree, consignes: h.discharge_treatment });
                    openPdf(doc);
                  }}>Ordonnance de sortie</Button>
                </div>
              )}
            </>
          ) : <p className="text-sm italic text-muted-foreground">Hospitalisation en cours.</p>}
        </Card>
      </div>

      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wide text-primary">Résumé de l'hospitalisation</h3>
          <div className="flex gap-1">
            <button onClick={() => viewHospitalisationSummary(id).catch((e) => toast.error(e instanceof Error ? e.message : "Erreur"))} title="Visualiser" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Eye className="h-4 w-4" /></button>
            <button onClick={() => printHospitalisationSummary(id).catch((e) => toast.error(e instanceof Error ? e.message : "Erreur"))} title="Imprimer" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Printer className="h-4 w-4" /></button>
            <button onClick={() => downloadHospitalisationSummary(id).catch((e) => toast.error(e instanceof Error ? e.message : "Erreur"))} title="Télécharger" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Download className="h-4 w-4" /></button>
          </div>
        </div>
        {summary.length === 0 ? (
          <p className="text-sm text-muted-foreground">Préparation du résumé…</p>
        ) : (
          <div className="space-y-2 text-sm leading-relaxed">
            {summary.map((p, i) => <p key={i} className="whitespace-pre-wrap">{p}</p>)}
          </div>
        )}
      </div>

      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-primary">
            <ClipboardList className="h-4 w-4" />
            Consignes &amp; actions à faire ({consignes.filter((c) => c.statut === "a_faire").length})
          </h3>
          {closed ? (
            <span className="rounded-full bg-muted px-3 py-1.5 text-[11px] font-medium text-muted-foreground">Patient sorti — consignes clôturées</span>
          ) : (
            <button onClick={() => setConsOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90">
              <Plus className="h-3.5 w-3.5" />Nouvelle consigne
            </button>
          )}
        </div>
        {consignes.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">Aucune consigne. Les consignes données depuis le lit d'hospitalisation apparaissent ici.</p>
        ) : (
          <ul className="space-y-2">
            {consignes.map((c) => {
              const late = c.statut === "a_faire" && c.echeance && new Date(c.echeance).getTime() < Date.now();
              const p = PRIORITES.find((x) => x.value === c.priorite) ?? PRIORITES[0];
              return (
                <li key={c.id} className={`rounded-xl border p-3 ${c.statut === "faite" ? "border-success/40 bg-success/10" : late ? "border-destructive/50 bg-destructive/10" : "border-warning/50 bg-warning/10"}`}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${c.statut === "faite" ? "bg-success text-success-foreground" : late ? "bg-destructive text-destructive-foreground animate-pulse" : "bg-warning text-warning-foreground"}`}>
                          {c.statut === "faite" ? "Effectué" : late ? "En retard" : "À faire"}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.cls}`}>{p.label}</span>
                        <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium">{CONSIGNE_TYPES.find((t) => t.value === c.type)?.label ?? c.type}</span>
                        <span className={`inline-flex items-center gap-1 text-[10px] ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
                          {late ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                          {c.echeance ? new Date(c.echeance).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "Sans échéance"}
                        </span>
                      </div>
                      <p className={`mt-1.5 whitespace-pre-wrap text-sm ${c.statut === "faite" ? "text-muted-foreground line-through" : ""}`}>{c.contenu}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {c.auteur_nom ? `Consigne de ${c.auteur_nom}` : "Consigne enregistrée"}
                        {c.statut === "faite" && c.done_at ? ` · Faite le ${new Date(c.done_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}${c.done_nom ? ` par ${c.done_nom}` : ""}` : ""}
                      </p>
                    </div>
                    {c.statut === "a_faire" && (
                      <button onClick={() => markConsigneDone(c)} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-success/15 px-2.5 py-1.5 text-[11px] font-medium text-success hover:bg-success/25">
                        <Check className="h-3.5 w-3.5" />Fait
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>


      <PrescriptionList patientId={h.patient_id} hospitalisationId={h.id} refreshKey={Number(trtOpen) + Number(exeatOpen) + Number(exeatEditOpen)} />
      <Card
        title={`Surveillances (${items.length})`}
        action={<button onClick={() => setConstantesOpen(true)} disabled={closed} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"><Activity className="h-4 w-4" />Prise de constantes</button>}
      >
        {items.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">Aucun enregistrement. Cliquez sur « Prise de constantes » pour ajouter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-secondary/60 text-left uppercase text-muted-foreground">
                <tr>
                  <th className="px-2 py-2">Date/Heure</th>
                  <th className="px-2 py-2">TA (mmHg)</th>
                  <th className="px-2 py-2">T° (°C)</th>
                  <th className="px-2 py-2">Pouls</th>
                  <th className="px-2 py-2">FR</th>
                  <th className="px-2 py-2">Diurèse (ml)</th>
                  <th className="px-2 py-2">Poids (kg)</th>
                  <th className="px-2 py-2">Observations</th>


                  <th className="px-2 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((s) => (
                  <tr key={s.id}>
                    <td className="px-2 py-2 whitespace-nowrap">{new Date(s.observation_date).toLocaleString("fr-FR")}</td>
                    <td className="px-2 py-2">{s.systolic_bp ?? "—"}/{s.diastolic_bp ?? "—"}</td>
                    <td className="px-2 py-2">{s.temperature ?? "—"}</td>
                    <td className="px-2 py-2">{s.pulse ?? "—"}</td>
                    <td className="px-2 py-2">{s.respiratory_rate ?? "—"}</td>
                    <td className="px-2 py-2">{s.urine_output ?? "—"}</td>
                    <td className="px-2 py-2">{s.poids ?? "—"}</td>

                    <td className="px-2 py-2 max-w-xs truncate">{s.observations ?? "—"}</td>
                    <td className="px-2 py-2">
                      {!closed && <button onClick={() => removeSurv(s.id, formatDate(s.observation_date))} className="text-destructive hover:underline"><Trash2 className="h-4 w-4" /></button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {items.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <Chart title="Température (°C)" data={items} keys={[{ k: "temperature", c: "hsl(0,80%,55%)", label: "T°" }]} />
          <Chart title="Tension artérielle (mmHg)" data={items} keys={[{ k: "systolic_bp", c: "hsl(220,80%,55%)", label: "Systolique" }, { k: "diastolic_bp", c: "hsl(220,40%,55%)", label: "Diastolique" }]} />
          <Chart title="Pouls (bpm)" data={items} keys={[{ k: "pulse", c: "hsl(280,70%,55%)", label: "Pouls" }]} />
          <Chart title="Fréquence respiratoire (cyc/min)" data={items} keys={[{ k: "respiratory_rate", c: "hsl(160,70%,40%)", label: "FR" }]} />
          <Chart title="Diurèse (ml)" data={items} keys={[{ k: "urine_output", c: "hsl(40,90%,50%)", label: "Diurèse" }]} />
          <Chart title="Poids (kg)" data={items} keys={[{ k: "poids", c: "hsl(200,70%,45%)", label: "Poids" }]} />

        </div>
      )}

      {last && (
        <Card title="Dernières constantes">
          <p className="text-sm text-muted-foreground">{new Date(last.observation_date).toLocaleString("fr-FR")}</p>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm md:grid-cols-6">
            <Stat label="TA" v={`${last.systolic_bp ?? "—"}/${last.diastolic_bp ?? "—"}`} />
            <Stat label="T°" v={last.temperature ?? "—"} />
            <Stat label="Pouls" v={last.pulse ?? "—"} />
            <Stat label="FR" v={last.respiratory_rate ?? "—"} />
            <Stat label="Diurèse" v={last.urine_output ?? "—"} />
            <Stat label="Poids" v={last.poids ?? "—"} />
          </div>

        </Card>
      )}

      <SurveillanceDialog open={survOpen} onClose={() => setSurvOpen(false)} hospitalisationId={id} patientId={h.patient_id} onSaved={load} />
      <SurveillanceDialog open={constantesOpen} constantesSeules onClose={() => setConstantesOpen(false)} hospitalisationId={id} patientId={h.patient_id} onSaved={load} />
      <ExeatDialog open={exeatOpen} onClose={() => setExeatOpen(false)} hospitalisation={h} onSaved={load} />
      {modifOpen && <ModifierHospitalisationDialog hospitalisationId={id} label={`Hospitalisation du ${formatDate(h.date_entree)}`} motifActuel={h.motif_modification} onClose={() => setModifOpen(false)} />}
      {exeatEditOpen && <ExeatDialog open editMode onClose={() => setExeatEditOpen(false)} hospitalisation={h} onSaved={load} />}
      <TraitementHospitalisationDialog open={trtOpen} onClose={() => setTrtOpen(false)} patientId={h.patient_id} patientLabel={h.patient ? `${h.patient.prenom} ${h.patient.nom}` : undefined} hospitalisationId={id} onSaved={load} />
      {consOpen && (
        <ConsignesDialog
          patientId={h.patient_id}
          hospitalisationId={id}
          patientLabel={h.patient ? `${h.patient.prenom} ${h.patient.nom}` : "Patient"}
          bedLabel={h.lit}
          service={h.service}
          locked={closed}
          lockedReason="Patient sorti — consignes clôturées"
          onClose={() => setConsOpen(false)}
          onChanged={loadConsignes}
        />
      )}
      <RdvActionsDialog rdv={selectedRdv} onClose={() => setSelectedRdv(null)} onChange={() => void load()} />
    </div>
  );
}

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-primary">{title}</h3>
        {action}
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  if (!v) return null;
  return (<div className="grid grid-cols-3 gap-2 text-sm"><div className="text-muted-foreground">{k}</div><div className="col-span-2 whitespace-pre-wrap">{v}</div></div>);
}

function Stat({ label, v }: { label: string; v: React.ReactNode }) {
  return (<div className="rounded border p-2"><div className="text-xs text-muted-foreground">{label}</div><div className="font-semibold">{v}</div></div>);
}

function Chart({ title, data, keys }: { title: string; data: Surveillance[]; keys: { k: keyof Surveillance; c: string; label: string }[] }) {
  const formatted = data.map((d) => ({ ...d, t: new Date(d.observation_date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) }));
  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={formatted}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="t" tick={{ fontSize: 10 }} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {keys.map((k) => <Line key={String(k.k)} type="monotone" dataKey={k.k as string} stroke={k.c} name={k.label} dot={{ r: 3 }} connectNulls />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function SurveillanceDialog({ open, onClose, hospitalisationId, patientId, onSaved, constantesSeules = false }: { open: boolean; onClose: () => void; hospitalisationId: string; patientId: string; onSaved: () => void; constantesSeules?: boolean }) {
  const [f, setF] = useState({ observation_date: new Date().toISOString().slice(0, 16), systolic_bp: "", diastolic_bp: "", temperature: "", pulse: "", respiratory_rate: "", urine_output: "", poids: "", observations: "" });
  const [saving, setSaving] = useState(false);
  // Poids proposé par défaut : premier poids enregistré pendant ce séjour, sinon dernier poids de consultation
  const [poidsSource, setPoidsSource] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let actif = true;
    (async () => {
      const { data: s1 } = await supabase.from("hospital_surveillance" as never)
        .select("poids,observation_date").eq("hospitalisation_id", hospitalisationId).not("poids", "is", null)
        .order("observation_date", { ascending: true }).limit(1);
      let poids: number | null = null; let source: string | null = null;
      const premier = (s1 as unknown as { poids: number; observation_date: string }[] | null)?.[0];
      if (premier) { poids = premier.poids; source = `premier poids du séjour (${new Date(premier.observation_date).toLocaleDateString("fr-FR")})`; }
      else {
        const { data: c } = await supabase.from("consultations").select("poids,date_consultation")
          .eq("patient_id", patientId).is("deleted_at", null).not("poids", "is", null)
          .order("date_consultation", { ascending: false }).limit(1);
        const dc = (c as { poids: number | null; date_consultation: string }[] | null)?.[0];
        if (dc?.poids != null) { poids = dc.poids; source = `poids de la consultation du ${new Date(dc.date_consultation).toLocaleDateString("fr-FR")}`; }
      }
      if (!actif || poids == null) { if (actif) setPoidsSource(null); return; }
      setF((x) => (x.poids === "" ? { ...x, poids: String(poids) } : x));
      setPoidsSource(source);
    })();
    return () => { actif = false; };
  }, [open, hospitalisationId, patientId]);
  const save = async () => {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const num = (s: string) => s === "" ? null : Number(s);
      const { error } = await supabase.from("hospital_surveillance" as never).insert({
        hospitalisation_id: hospitalisationId,
        observation_date: new Date(f.observation_date).toISOString(),
        systolic_bp: num(f.systolic_bp), diastolic_bp: num(f.diastolic_bp),
        temperature: num(f.temperature), pulse: num(f.pulse),
        respiratory_rate: num(f.respiratory_rate), urine_output: num(f.urine_output),
        poids: num(f.poids),
        observations: f.observations || null, created_by: u.user?.id,
      } as never);
      if (error) throw error;
      toast.success("Surveillance enregistrée");
      setF({ observation_date: new Date().toISOString().slice(0, 16), systolic_bp: "", diastolic_bp: "", temperature: "", pulse: "", respiratory_rate: "", urine_output: "", poids: "", observations: "" });

      onSaved(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
    finally { setSaving(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`max-h-[94vh] w-[96vw] overflow-y-auto ${constantesSeules ? "max-w-3xl" : "max-w-6xl"}`}>
        <DialogHeader><DialogTitle>{constantesSeules ? "Prise de constantes" : "Nouvelle surveillance"}</DialogTitle></DialogHeader>
        {!constantesSeules && (
          <div className="mb-4">
            <SurveillanceTraitements patientId={patientId} hospitalisationId={hospitalisationId} />
          </div>
        )}
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Constantes</div>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Date et heure" type="datetime-local" value={f.observation_date} onChange={(v) => setF({ ...f, observation_date: v })} />
          <div />
          <Field label="TA systolique (mmHg)" type="number" value={f.systolic_bp} onChange={(v) => setF({ ...f, systolic_bp: v })} />
          <Field label="TA diastolique (mmHg)" type="number" value={f.diastolic_bp} onChange={(v) => setF({ ...f, diastolic_bp: v })} />
          <Field label="Température (°C)" type="number" step="0.1" value={f.temperature} onChange={(v) => setF({ ...f, temperature: v })} />
          <Field label="Pouls (bpm)" type="number" value={f.pulse} onChange={(v) => setF({ ...f, pulse: v })} />
          <Field label="Fréquence respiratoire (cyc/min)" type="number" value={f.respiratory_rate} onChange={(v) => setF({ ...f, respiratory_rate: v })} />
          <Field label="Diurèse (ml)" type="number" value={f.urine_output} onChange={(v) => setF({ ...f, urine_output: v })} />
          <div>
            <Field label="Poids (kg)" type="number" step="0.1" value={f.poids} onChange={(v) => setF({ ...f, poids: v })} />
            {poidsSource && <p className="mt-1 text-xs text-muted-foreground">Proposé : {poidsSource}. Modifiez-le si le poids a changé.</p>}
          </div>

          <label className="block md:col-span-2"><span className="mb-1.5 block text-sm font-medium">Observations</span><textarea value={f.observations} onChange={(e) => setF({ ...f, observations: e.target.value })} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Plus className="h-4 w-4" />{saving ? "…" : "Ajouter"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExeatDialog({ open, onClose, hospitalisation, onSaved, editMode }: { open: boolean; onClose: () => void; hospitalisation: Hospi; onSaved: () => void; editMode?: boolean }) {
  const [f, setF] = useState({ discharge_date: new Date().toISOString().slice(0, 10), discharge_time: new Date().toTimeString().slice(0, 5), discharge_reason: "Guérison" as DischargeReason, discharge_detail: "", discharge_summary: "", discharge_treatment: "" });
  const [saving, setSaving] = useState(false);
  const [rdvOpen, setRdvOpen] = useState(false);
  const [consignesOpen, setConsignesOpen] = useState(false);
  const [prescrireOpen, setPrescrireOpen] = useState(false);
  const [lignes, setLignes] = useState<TreatmentRow[]>([]);
  const [docs, setDocs] = useState<File[]>([]);
  const docMarker = exeatDocMarker(hospitalisation.id, hospitalisation.date_entree);
  useEffect(() => { if (open) setDocs([]); }, [open]);
  const cfg = detailConfig(f.discharge_reason);

  // Correction d'un exéat déjà enregistré : on prérremplit avec les valeurs existantes
  useEffect(() => {
    if (!open || !editMode) return;
    const raw = hospitalisation.discharge_reason ?? "";
    const [base, ...rest] = raw.split(" — ");
    const known = (DISCHARGE_REASONS as readonly string[]).includes(base) ? (base as DischargeReason) : "Autres";
    setF({
      discharge_date: hospitalisation.discharge_date ?? hospitalisation.date_sortie ?? new Date().toISOString().slice(0, 10),
      discharge_time: (hospitalisation.discharge_time ?? "").slice(0, 5) || new Date().toTimeString().slice(0, 5),
      discharge_reason: known,
      discharge_detail: known === "Autres" && !rest.length ? raw : rest.join(" — "),
      discharge_summary: hospitalisation.discharge_summary ?? "",
      discharge_treatment: hospitalisation.discharge_treatment ?? "",
    });
  }, [open, editMode, hospitalisation]);


  const loadLignes = useCallback(async () => {
    try {
      setLignes(await fetchTreatments({ patientId: hospitalisation.patient_id, hospitalisationId: hospitalisation.id, dischargeOnly: true }));
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
  }, [hospitalisation.patient_id, hospitalisation.id]);
  useEffect(() => { if (open) void loadLignes(); }, [open, loadLignes]);

  const retirerLigne = async (id: string) => {
    const { data } = await supabase.auth.getUser();
    const { error } = await supabase.from("traitements").update({ deleted_at: new Date().toISOString(), deletion_reason: "Retiré de l'ordonnance de sortie", deleted_by: data.user?.id ?? null }).eq("id", id);
    if (error) return toast.error(error.message);
    void loadLignes();
  };

  const ordonnance = async (print: boolean) => {
    const doc = await generateOrdonnanceSortiePdf({
      patientId: hospitalisation.patient_id,
      treatments: lignes,
      dischargeDate: f.discharge_date,
      diagnostic: hospitalisation.diagnostic_sortie ?? hospitalisation.diagnostic_entree,
      consignes: f.discharge_treatment,
    });
    print ? printPdf(doc) : openPdf(doc);
  };
  const partagerOrdonnance = async () => {
    try {
      const doc = await generateOrdonnanceSortiePdf({ patientId: hospitalisation.patient_id, treatments: lignes, dischargeDate: f.discharge_date, diagnostic: hospitalisation.diagnostic_sortie ?? hospitalisation.diagnostic_entree, consignes: f.discharge_treatment });
      const shared = await sharePdf(doc, `ordonnance-sortie-${f.discharge_date || "patient"}.pdf`, "Ordonnance de sortie");
      toast.success(shared ? "Ordonnance prête à être partagée" : "Partage indisponible : ordonnance téléchargée");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Impossible de partager l'ordonnance"); }
  };

  const save = async () => {
    if (cfg?.required && !f.discharge_detail.trim()) {
      toast.error(`Veuillez renseigner : ${cfg.label}`);
      return;
    }
    setSaving(true);
    try {
      const reasonWithDetail = f.discharge_detail.trim()
        ? `${f.discharge_reason} — ${f.discharge_detail.trim()}`
        : f.discharge_reason;
      const payload = editMode
        ? {
            discharge_date: f.discharge_date,
            discharge_time: f.discharge_time,
            discharge_reason: reasonWithDetail,
            discharge_summary: f.discharge_summary,
            discharge_treatment: f.discharge_treatment,
            date_sortie: f.discharge_date,
            modifie_le: new Date().toISOString(),
          }
        : {
            discharge_date: f.discharge_date,
            discharge_time: f.discharge_time,
            discharge_reason: reasonWithDetail,
            discharge_summary: f.discharge_summary,
            discharge_treatment: [lignes.map((t) => `${treatmentName(t)} — ${treatmentDosage(t)} — ${treatmentRhythm(t)}`).join("\n"), f.discharge_treatment.trim()].filter(Boolean).join("\n"),
            hospitalization_status: "cloturee",
            closed_at: new Date().toISOString(),
            date_sortie: f.discharge_date,
          };
      const { error } = await supabase.from("hospitalisations").update(payload as never).eq("id", hospitalisation.id);
      if (error) throw error;
      const etaitDeces = isDecesHospitalisation(hospitalisation.discharge_reason);
      const estDeces = f.discharge_reason === "Décès";
      if (etaitDeces || estDeces) await syncPatientDeces(hospitalisation.patient_id, { demarque: !estDeces });
      // Documents joints : enregistrés dans les documents du patient, après l'exéat (l'exéat n'est jamais bloqué par un fichier).
      const echecs = await uploadExeatDocuments(hospitalisation.patient_id, docMarker, docs);
      if (echecs.length) toast.error(`Document(s) non joint(s) : ${echecs.join(", ")}. Ajoutez-les depuis l'onglet Documents du patient.`);
      else if (docs.length) toast.success(`${docs.length} document(s) joint(s) à l'exéat`);
      toast.success(editMode ? "Exéat modifié" : "Exéat enregistré, hospitalisation clôturée");
      onSaved(); onClose();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur"); }
    finally { setSaving(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{editMode ? "Modifier l'exéat" : "Exéat — Sortie du patient"}</DialogTitle></DialogHeader>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2 flex justify-end">
            <Button type="button" size="sm" variant="outline" onClick={() => setConsignesOpen(true)}>
              <ClipboardList className="h-4 w-4" />Consignes au patient
            </Button>
          </div>
          <Field label="Date d'exéat" type="date" value={f.discharge_date} onChange={(v) => setF({ ...f, discharge_date: v })} />
          <Field label="Heure de sortie" type="time" value={f.discharge_time} onChange={(v) => setF({ ...f, discharge_time: v })} />
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Motif de sortie</span>
            <SearchableSelect
              value={f.discharge_reason}
              onChange={(e) => {
                const v = e.target.value as DischargeReason;
                setF({ ...f, discharge_reason: v, discharge_detail: "" });
                if (v === "Rendez-vous" || v === "Suivi") setRdvOpen(true);
              }}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            >
              {DISCHARGE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </SearchableSelect>
          </label>
          {cfg && (
            <label className="block md:col-span-2">
              <span className="mb-1.5 block text-sm font-medium">{cfg.label}{cfg.required ? " *" : ""}</span>
              <textarea value={f.discharge_detail} onChange={(e) => setF({ ...f, discharge_detail: e.target.value })} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          )}
          {(f.discharge_reason === "Rendez-vous" || f.discharge_reason === "Suivi") && (
            <div className="md:col-span-2 rounded-md border border-primary/20 bg-primary/5 p-2 text-xs">
              {f.discharge_reason === "Suivi" ? "Sortie avec suivi : fixez le rendez-vous de contrôle." : "Créez le rendez-vous de suivi ci-contre."}
              <button type="button" onClick={() => setRdvOpen(true)} className="ml-2 underline">Ouvrir la fenêtre de RDV</button>
            </div>
          )}
          <label className="block md:col-span-2"><span className="mb-1.5 block text-sm font-medium">Résumé de sortie</span><textarea value={f.discharge_summary} onChange={(e) => setF({ ...f, discharge_summary: e.target.value })} rows={4} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          {f.discharge_reason !== "Décès" && (
            <div className="md:col-span-2 rounded-md border p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">Traitement de sortie ({lignes.length})</span>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setPrescrireOpen(true)}><Plus className="h-4 w-4" />Ajouter un traitement</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => void ordonnance(false)}>Ordonnance</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => void ordonnance(true)}>Imprimer</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => void partagerOrdonnance()}>Partager</Button>
                </div>
              </div>
              {lignes.length === 0 ? (
                <p className="text-xs italic text-muted-foreground">Aucun traitement de sortie prescrit.</p>
              ) : (
                <ul className="space-y-1.5">
                  {lignes.map((t) => (
                    <li key={t.id} className="flex items-start justify-between gap-2 rounded bg-secondary/50 px-3 py-2 text-xs">
                      <span><b>{treatmentName(t)}</b> · {treatmentDosage(t)} · {treatmentRoute(t)} · {treatmentRhythm(t)}</span>
                      <button type="button" onClick={() => void retirerLigne(t.id)} className="text-destructive hover:underline" aria-label="Retirer"><Trash2 className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">{f.discharge_reason === "Décès" ? "Circonstances du décès" : "Consignes complémentaires"}</span>
            <textarea value={f.discharge_treatment} onChange={(e) => setF({ ...f, discharge_treatment: e.target.value })} rows={4} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <div className="md:col-span-2">
            <ExeatDocuments open={open} patientId={hospitalisation.patient_id} marker={docMarker} files={docs} onFilesChange={setDocs} />
          </div>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><LogOut className="h-4 w-4" />{saving ? "…" : "Valider l'exéat"}</button>
        </DialogFooter>
      </DialogContent>
      <Dialog open={prescrireOpen} onOpenChange={(o) => !o && setPrescrireOpen(false)}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader><DialogTitle>Traitement de sortie</DialogTitle></DialogHeader>
          <TraitementPrescriptionForm
            patientId={hospitalisation.patient_id}
            hospitalisationId={hospitalisation.id}
            instructionsTag={DISCHARGE_TAG}
            submitLabel="Enregistrer"
            onCancel={() => setPrescrireOpen(false)}
            onSaved={() => { setPrescrireOpen(false); void loadLignes(); }}
          />
        </DialogContent>
      </Dialog>
      {hospitalisation.patient && (
        <RendezVousDialog
          open={rdvOpen}
          onClose={() => setRdvOpen(false)}
          patientId={hospitalisation.patient_id}
          patientLabel={`${hospitalisation.patient.prenom} ${hospitalisation.patient.nom}`}
          defaultType="consultation"
          enforceConsultationCap
          allowDuringHospitalisation
          defaultMotif={f.discharge_reason === "Suivi" ? "Suivi après hospitalisation" : undefined}
        />
      )}
      {consignesOpen && hospitalisation.patient && (
        <ConsignesDialog
          patientId={hospitalisation.patient_id}
          hospitalisationId={hospitalisation.id}
          patientLabel={`${hospitalisation.patient.prenom} ${hospitalisation.patient.nom}`}
          service={hospitalisation.service}
          bedLabel={hospitalisation.lit}
          onClose={() => setConsignesOpen(false)}
        />
      )}
    </Dialog>
  );
}


function Field({ label, value, onChange, type = "text", step }: { label: string; value: string; onChange: (v: string) => void; type?: string; step?: string }) {
  return (<label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} step={step} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
