import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, ageDisplay } from "@/lib/medical";
import { ArrowLeft, Save, CalendarClock, FlaskConical, Stethoscope, ClipboardCheck, ListChecks, History as HistoryIcon, AlertTriangle, CheckCircle2, XCircle, FileText, Download, Printer, Play } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { StatutBadge } from "./_components";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { generateVpaSummaryPdf } from "@/lib/vpa-pdf";

const TABS = ["demande", "rdv", "exams", "vpa", "resume", "decision"] as const;
type TabKey = typeof TABS[number];

export const Route = createFileRoute("/_authenticated/vpa/$id")({
  head: () => ({ meta: [{ title: "Détail VPA — CHIRPED" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    tab: (TABS as readonly string[]).includes(s.tab as string) ? (s.tab as TabKey) : undefined,
  }),
  component: VpaDetail,
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Vpa = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ExamItem = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Hist = any;

const MOTIFS: { value: string; label: string }[] = [
  { value: "exams_incomplets", label: "Examens complémentaires incomplets" },
  { value: "bio_anormale", label: "Résultats biologiques anormaux" },
  { value: "infection", label: "Infection en cours" },
  { value: "jeune_non_respecte", label: "Jeûne non respecté" },
  { value: "etat_instable", label: "État clinique instable" },
  { value: "risque_eleve", label: "Risque anesthésique élevé" },
  { value: "avis_specialise", label: "Avis spécialisé nécessaire" },
  { value: "autre", label: "Autre" },
];

function VpaDetail() {
  const { id } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { can } = useRoles(user?.id);

  const canManage = can("vpa.manage");
  const canExams = can("vpa.exams") || canManage;

  const [vpa, setVpa] = useState<Vpa | null>(null);
  const [patient, setPatient] = useState<{ id: string; prenom: string; nom: string; numero_dossier: string; sexe: string | null; date_naissance: string | null } | null>(null);
  const [items, setItems] = useState<ExamItem[]>([]);
  const [history, setHistory] = useState<Hist[]>([]);
  const [anesthesistes, setAnesthesistes] = useState<{ id: string; prenom: string | null; nom: string | null }[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: v } = await (supabase.from("vpa_requests") as any).select("*").eq("id", id).maybeSingle();
    if (!v) { toast.error("Demande VPA introuvable"); return; }

    // Backfill silencieux des champs manquants depuis consultation / prescription
    const { data: p } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,sexe,date_naissance").eq("id", v.patient_id).maybeSingle();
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
        <div className="flex items-start gap-3">
          <Link to="/vpa" className="mt-1 inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><ArrowLeft className="h-3.5 w-3.5" /> Retour</Link>
          <div>
            <h1 className="text-xl font-semibold">Visite pré-anesthésique</h1>
            <p className="text-sm text-muted-foreground">
              {patient ? <>Patient : <b>{patient.prenom} {patient.nom}</b> — N° dossier : <span className="font-mono">{patient.numero_dossier}</span> — Âge : {ageDisplay({ date_naissance: patient.date_naissance })} — Sexe : {patient.sexe ?? "—"}</> : "…"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatutBadge statut={vpa.statut} />
          {canManage && vpa.statut !== "annulee" && vpa.decision !== "validee" && (
            <button onClick={annuler} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-destructive/10 hover:text-destructive">Annuler la demande</button>
          )}
        </div>
      </div>

      <Tabs defaultValue={tab ?? (canManage ? "rdv" : "demande")} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="demande"><ClipboardCheck className="mr-1 h-3.5 w-3.5" />Demande</TabsTrigger>
          <TabsTrigger value="rdv"><CalendarClock className="mr-1 h-3.5 w-3.5" />Rendez-vous</TabsTrigger>
          <TabsTrigger value="exams"><FlaskConical className="mr-1 h-3.5 w-3.5" />Examens</TabsTrigger>
          <TabsTrigger value="vpa"><Stethoscope className="mr-1 h-3.5 w-3.5" />Réalisation VPA</TabsTrigger>
          <TabsTrigger value="resume"><FileText className="mr-1 h-3.5 w-3.5" />Résumé</TabsTrigger>
          <TabsTrigger value="decision"><CheckCircle2 className="mr-1 h-3.5 w-3.5" />Décision</TabsTrigger>
        </TabsList>

        <TabsContent value="demande"><DemandeTab vpa={vpa} patient={patient} /></TabsContent>
        <TabsContent value="rdv"><RdvTab vpa={vpa} canManage={canManage} saving={saving} save={save} currentId={id} /></TabsContent>
        <TabsContent value="exams"><ExamsTab items={items} canExams={canExams} saveItem={saveItem} reload={load} /></TabsContent>
        <TabsContent value="vpa"><RealisationTab vpa={vpa} canManage={canManage} saving={saving} save={save} /></TabsContent>
        <TabsContent value="resume"><ResumeTab vpa={vpa} patient={patient} items={items} canManage={canManage} saving={saving} save={save} /></TabsContent>
        <TabsContent value="decision"><DecisionTab vpa={vpa} canManage={canManage} saving={saving} save={save} navigate={navigate} /></TabsContent>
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
      <Field label="Date souhaitée"><ReadOnly value={vpa.date_intervention_souhaitee ? formatDate(vpa.date_intervention_souhaitee) : null} /></Field>
      <Field label="Observations du chirurgien" className="sm:col-span-3"><ReadOnly value={vpa.observations_chirurgien} /></Field>
    </div>
  );
}

function RdvTab({ vpa, canManage, saving, save, currentId }: { vpa: Vpa; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void>; currentId: string }) {
  const [date, setDate] = useState<string>(vpa.rdv_date ?? "");
  const [heure, setHeure] = useState<string>(vpa.rdv_heure ?? "");
  const [lieu, setLieu] = useState<string>(vpa.rdv_lieu ?? "");
  const [anesNom, setAnesNom] = useState<string>(vpa.anesthesiste_nom ?? "");
  const [consignes, setConsignes] = useState<string>(vpa.rdv_consignes ?? "");
  const [statut, setStatut] = useState<string>(vpa.rdv_statut ?? "non_fixe");
  const navigate = useNavigate();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [fixes, setFixes] = useState<any[]>([]);
  useEffect(() => {
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase.from("vpa_requests") as any)
        .select("id,rdv_date,rdv_heure,rdv_lieu,rdv_statut,anesthesiste_nom,statut,patient:patients(prenom,nom,numero_dossier)")
        .not("rdv_date", "is", null)
        .neq("statut", "annulee")
        .order("rdv_date", { ascending: true });
      setFixes(data ?? []);
    })();
  }, [vpa.rdv_date, vpa.rdv_heure, vpa.rdv_statut]);

  const submit = () => save({
    rdv_date: date || null, rdv_heure: heure || null, rdv_lieu: lieu || null,
    anesthesiste_nom: anesNom.trim() || null, rdv_consignes: consignes || null,
    rdv_statut: date ? (statut === "non_fixe" ? "fixe" : statut) : "non_fixe",
  }, "Rendez-vous enregistré");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const demarrer = async (row: any) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.from("vpa_requests") as any).update({ rdv_statut: "venu" }).eq("id", row.id);
    toast.success("VPA démarrée");
    if (row.id === currentId) {
      window.location.hash = ""; // no-op
      navigate({ to: "/vpa/$id", params: { id: row.id }, search: { tab: "vpa" } });
    } else {
      navigate({ to: "/vpa/$id", params: { id: row.id }, search: { tab: "vpa" } });
    }
  };

  return (
    <div className="space-y-4">
      {/* Liste des rendez-vous fixés */}
      <div className="rounded-md border bg-card">
        <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-medium">
          <CalendarClock className="h-4 w-4" />Rendez-vous fixés ({fixes.length})
          <span className="ml-2 text-xs font-normal text-muted-foreground">Choisissez un patient pour démarrer la VPA.</span>
        </div>
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Heure</th>
                <th className="px-3 py-2 text-left">Patient</th>
                <th className="px-3 py-2 text-left">Lieu</th>
                <th className="px-3 py-2 text-left">Anesthésiste</th>
                <th className="px-3 py-2 text-left">Statut</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {fixes.length === 0 && <tr><td colSpan={7} className="px-3 py-4 text-center text-muted-foreground">Aucun rendez-vous fixé.</td></tr>}
              {fixes.map((r) => (
                <tr key={r.id} className={`border-t hover:bg-muted/30 ${r.id === currentId ? "bg-primary/5" : ""}`}>
                  <td className="px-3 py-2">{formatDate(r.rdv_date)}</td>
                  <td className="px-3 py-2">{r.rdv_heure ? String(r.rdv_heure).slice(0, 5) : "—"}</td>
                  <td className="px-3 py-2">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"} <span className="ml-1 font-mono text-xs text-muted-foreground">{r.patient?.numero_dossier}</span></td>
                  <td className="px-3 py-2">{r.rdv_lieu ?? "—"}</td>
                  <td className="px-3 py-2">{r.anesthesiste_nom ?? "—"}</td>
                  <td className="px-3 py-2"><StatutBadge statut={r.statut} /></td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => demarrer(r)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-primary hover:text-primary-foreground"><Play className="h-3 w-3" />Démarrer la VPA</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formulaire RDV de la VPA courante */}
      <div className="space-y-3 rounded-md border bg-card p-4">
        <div className="text-sm font-medium">Rendez-vous de cette demande</div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date du rendez-vous"><input disabled={!canManage} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></Field>
          <Field label="Heure"><input disabled={!canManage} type="time" value={heure ?? ""} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></Field>
          <Field label="Lieu"><input disabled={!canManage} value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Consultation anesthésie, salle 2…" className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></Field>
          <Field label="Médecin anesthésiste-réanimateur affecté" className="sm:col-span-2">
            <input disabled={!canManage} value={anesNom} onChange={(e) => setAnesNom(e.target.value)} placeholder="Dr. Nom Prénom" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </Field>
          <Field label="Statut du rendez-vous">
            <select disabled={!canManage} value={statut} onChange={(e) => setStatut(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="non_fixe">Non fixé</option>
              <option value="fixe">Fixé</option>
              <option value="venu">Patient venu</option>
              <option value="absent">Patient absent</option>
              <option value="reporte">Reporté</option>
            </select>
          </Field>
          <Field label="Consignes avant rendez-vous" className="sm:col-span-3">
            <textarea disabled={!canManage} value={consignes} onChange={(e) => setConsignes(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </Field>
        </div>
        {canManage && (
          <div className="flex justify-end">
            <button onClick={submit} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer</button>
          </div>
        )}
      </div>
    </div>
  );
}

function ResumeTab({ vpa, patient, items, canManage, saving, save }: { vpa: Vpa; patient: { numero_dossier: string; prenom: string; nom: string; sexe: string | null; date_naissance: string | null } | null; items: ExamItem[]; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void> }) {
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
        <R label="Date souhaitée" value={vpa.date_intervention_souhaitee ? formatDate(vpa.date_intervention_souhaitee) : null} />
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
  const upload = async (it: ExamItem, file: File) => {
    const path = `vpa/${it.vpa_id}/${it.code}/${Date.now()}_${file.name}`;
    const { error } = await supabase.storage.from("examens").upload(path, file, { upsert: false });
    if (error) return toast.error(error.message);
    await saveItem(it.id, { fichier_url: path, resultat_disponible: true });
    toast.success("Fichier joint");
    await reload();
  };

  return (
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
          </tr>
        </thead>
        <tbody>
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
              <td className="px-3 py-2"><input disabled={!canExams} value={it.observation ?? ""} onBlur={(e) => saveItem(it.id, { observation: e.target.value || null })} defaultValue={it.observation ?? ""} className="w-full rounded-md border bg-background px-2 py-1 text-xs" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RealisationTab({ vpa, canManage, saving, save }: { vpa: Vpa; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void> }) {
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
            <select disabled={dis} value={f.mallampati ?? ""} onChange={(e) => upd("mallampati", e.target.value ? Number(e.target.value) : null)} className={cls}>
              <option value="">—</option>
              <option value="1">I</option><option value="2">II</option><option value="3">III</option><option value="4">IV</option>
            </select>
          </Field>
          <Field label="Ouverture buccale"><input disabled={dis} value={f.ouverture_buccale ?? ""} onChange={(e) => upd("ouverture_buccale", e.target.value)} className={cls} /></Field>
          <Field label="Mobilité cervicale"><input disabled={dis} value={f.mobilite_cervicale ?? ""} onChange={(e) => upd("mobilite_cervicale", e.target.value)} className={cls} /></Field>
          <Field label="Dentition"><input disabled={dis} value={f.dentition ?? ""} onChange={(e) => upd("dentition", e.target.value)} className={cls} /></Field>
          <Field label="Difficulté d'intubation prévisible">
            <select disabled={dis} value={f.intubation_difficile === null || f.intubation_difficile === undefined ? "" : String(f.intubation_difficile)} onChange={(e) => upd("intubation_difficile", e.target.value === "" ? null : e.target.value === "true")} className={cls}>
              <option value="">—</option><option value="true">Oui</option><option value="false">Non</option>
            </select>
          </Field>
          <Field label="Observation"><input disabled={dis} value={f.voies_aeriennes_observation ?? ""} onChange={(e) => upd("voies_aeriennes_observation", e.target.value)} className={cls} /></Field>
        </div>
      </Section>

      <Section title="Évaluation anesthésique">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Classification ASA">
            <select disabled={dis} value={f.asa ?? ""} onChange={(e) => upd("asa", e.target.value || null)} className={cls}>
              <option value="">—</option><option>I</option><option>II</option><option>III</option><option>IV</option><option>V</option>
            </select>
          </Field>
          <Field label="Risque anesthésique">
            <select disabled={dis} value={f.risque_anesthesique ?? ""} onChange={(e) => upd("risque_anesthesique", e.target.value || null)} className={cls}>
              <option value="">—</option><option value="faible">Faible</option><option value="modere">Modéré</option><option value="eleve">Élevé</option>
            </select>
          </Field>
          <Field label="Jeûne préopératoire conforme">
            <select disabled={dis} value={f.jeune_conforme === null || f.jeune_conforme === undefined ? "" : String(f.jeune_conforme)} onChange={(e) => upd("jeune_conforme", e.target.value === "" ? null : e.target.value === "true")} className={cls}>
              <option value="">—</option><option value="true">Oui</option><option value="false">Non</option>
            </select>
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
  return (
    <div className="space-y-3 rounded-md border bg-muted/20 p-3">
      <div className="text-sm font-semibold"><ListChecks className="mr-1 inline h-4 w-4" />{title}</div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function DecisionTab({ vpa, canManage, saving, save, navigate }: { vpa: Vpa; canManage: boolean; saving: boolean; save: (p: Partial<Vpa>, m?: string) => Promise<void>; navigate: ReturnType<typeof useNavigate> }) {
  const [decision, setDecision] = useState<string>(vpa.decision ?? "");
  const [motifCat, setMotifCat] = useState<string>(vpa.motif_categorie ?? "");
  const [motif, setMotif] = useState<string>(vpa.motif ?? "");
  const [reco, setReco] = useState<string>(vpa.recommandations ?? "");
  const [newDate, setNewDate] = useState<string>(vpa.nouvelle_date_proposee ?? "");

  const needsMotif = decision === "non_validee" || decision === "reportee";
  const canSubmit = decision && (!needsMotif || (motif.trim() && motifCat && (decision !== "reportee" || newDate)));

  const submit = () => save({
    decision, motif_categorie: needsMotif ? motifCat : null, motif: needsMotif ? motif : null,
    recommandations: reco || null, nouvelle_date_proposee: decision === "reportee" ? newDate : null,
    date_realisation_vpa: vpa.date_realisation_vpa ?? new Date().toISOString().slice(0, 10),
  }, "Décision enregistrée");

  return (
    <div className="space-y-4 rounded-md border bg-card p-4">
      <div className="flex flex-wrap gap-2">
        {[
          { v: "validee", label: "VPA validée", icon: CheckCircle2, cls: "border-emerald-300 hover:bg-emerald-50" },
          { v: "non_validee", label: "VPA non validée", icon: XCircle, cls: "border-rose-300 hover:bg-rose-50" },
          { v: "reportee", label: "VPA reportée", icon: AlertTriangle, cls: "border-amber-300 hover:bg-amber-50" },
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
          <Field label="Catégorie du motif *">
            <select disabled={!canManage} value={motifCat} onChange={(e) => setMotifCat(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">—</option>
              {MOTIFS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </Field>
          {decision === "reportee" && (
            <Field label="Nouvelle date proposée *">
              <input disabled={!canManage} type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </Field>
          )}
          <Field label="Motif détaillé *" className="sm:col-span-2">
            <textarea disabled={!canManage} value={motif} onChange={(e) => setMotif(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </Field>
        </div>
      )}

      <Field label="Recommandations du médecin anesthésiste-réanimateur">
        <textarea disabled={!canManage} value={reco} onChange={(e) => setReco(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
      </Field>

      {canManage && (
        <div className="flex justify-end gap-2">
          <button onClick={submit} disabled={saving || !canSubmit} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"><Save className="h-4 w-4" />Enregistrer la décision</button>
        </div>
      )}

      {vpa.decision === "validee" && (
        <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm">
          <span><CheckCircle2 className="mr-1 inline h-4 w-4 text-emerald-600" />VPA validée — vous pouvez programmer l'intervention.</span>
          <button onClick={async () => { await save({ consulte_par_chirurgien_le: new Date().toISOString() }, "Programmation lancée"); navigate({ to: "/interventions" }); }} className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700">Programmer l'intervention</button>
        </div>
      )}
    </div>
  );
}
