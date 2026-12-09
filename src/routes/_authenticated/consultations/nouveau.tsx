import { DECES_CONSULTATION_LABELS, isDecesConsultation } from "@/lib/deces";
import { syncPatientDeces } from "@/lib/deces-patient";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, FileText, Save, Phone, User as UserIcon, Cake } from "lucide-react";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { DiagnosticsPicker, type Pathologie, saveConsultDiagnostics, loadConsultDiagnostics } from "@/components/DiagnosticsPicker";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { RendezVousDialog } from "@/components/RendezVousDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sexeLabel, ageDisplay, formatDate } from "@/lib/medical";
import { BackButton } from "@/components/BackButton";
import { PatientForm } from "@/components/PatientForm";
import { UserPlus } from "lucide-react";

const schema = z.object({
  patient_id: z.string().optional(),
  consultation_id: z.string().optional(),
  motif_modification: z.string().optional(),
});

export const Route = createFileRoute("/_authenticated/consultations/nouveau")({
  head: () => ({ meta: [{ title: "Nouvelle consultation — CHIRPEDIA" }, { name: "description", content: "Saisie d’une consultation, diagnostics et orientation du patient." }, { property: "og:title", content: "Nouvelle consultation — CHIRPEDIA" }, { property: "og:description", content: "Enregistrer les observations et décisions de consultation." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: zodValidator(schema),
  component: Page,
});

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
  const search = Route.useSearch();
  const navigate = useNavigate();
  const editing = !!search.consultation_id;
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [openNewPatient, setOpenNewPatient] = useState(false);
  const [principal, setPrincipal] = useState<Pathologie[]>([]);
  const [secondaire, setSecondaire] = useState<Pathologie[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({
    date_consultation: today,
    date_premiere_consultation: "",
    date_survenue: "",
    date_premier_soin: "",
    motif: "",
    plaintes: "",
    examen_clinique: "",
    poids: "",

    conduite_a_tenir: "",
    statut: "" as "" | "en_cours" | "termine" | "arrive_decede" | "deces_consultation" | "hospitalise" | "observation" | "rdv" | "rdv_vpa" | "attente_resultat",
  });
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(search.consultation_id ?? null);
  const [modifieLe, setModifieLe] = useState<string | null>(null);
  const [motifModification, setMotifModification] = useState(search.motif_modification ?? "");
  const [motifOpen, setMotifOpen] = useState(false);
  const [prescOpen, setPrescOpen] = useState(false);
  const [rdvOpen, setRdvOpen] = useState(false);
  const [rdvMotifOpen, setRdvMotifOpen] = useState(false);
  const [rdvSousMotif, setRdvSousMotif] = useState<"suivi" | "programmation" | "au_besoin" | null>(null);
  const [decesOpen, setDecesOpen] = useState(false);
  const [deces, setDeces] = useState<{ date: string; heure: string; motif: string }>({ date: "", heure: "", motif: "" });
  const [prevStatut, setPrevStatut] = useState<typeof f.statut>("");
  const [statutInitial, setStatutInitial] = useState("");



  // Charger consultation existante (mode édition)
  useEffect(() => {
    if (!search.consultation_id) return;
    (async () => {
      const { data: c } = await supabase
        .from("consultations")
        .select("*, patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent,sexe,date_naissance,tranche_age)")
        .eq("id", search.consultation_id!)
        .maybeSingle();
      if (!c) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cc = c as any;
      setPatient(cc.patient as PickedPatient);
      setModifieLe(cc.modifie_le ?? null);
      setF({
        date_consultation: cc.date_consultation ?? today,
        date_premiere_consultation: cc.date_premiere_consultation ?? "",
        date_survenue: cc.date_survenue ?? "",
        date_premier_soin: cc.date_premier_soin ?? "",
        motif: cc.motif ?? "",
        plaintes: cc.plaintes ?? "",
        examen_clinique: cc.examen_clinique ?? "",
        poids: cc.poids != null ? String(cc.poids) : "",

        conduite_a_tenir: cc.conduite_a_tenir ?? "",
        statut: (cc.statut ?? "") as typeof f.statut,
      });
      setStatutInitial(cc.statut ?? "");
      setDeces({ date: cc.date_deces ?? "", heure: (cc.heure_deces ?? "").slice(0, 5), motif: cc.motif_deces ?? "" });
      const diags = await loadConsultDiagnostics(search.consultation_id!);
      setPrincipal(diags.principal);
      setSecondaire(diags.secondaire);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.consultation_id]);

  useEffect(() => {
    if (editing || !search.patient_id) return;
    (async () => {
      const { data } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent,sexe,date_naissance,tranche_age").eq("id", search.patient_id!).maybeSingle();
      if (data) setPatient(data as PickedPatient);
    })();
  }, [search.patient_id, editing]);

  // Pré-remplissage pour anciens patients (édition = non)
  const [oldStats, setOldStats] = useState<{ count: number; lastDiag: string | null; lastVpaStatus: string | null } | null>(null);
  const [prefilled, setPrefilled] = useState<{ premiere: boolean; survenue: boolean; premierSoin: boolean }>({ premiere: false, survenue: false, premierSoin: false });
  const [activeConsult, setActiveConsult] = useState<{ id: string; date_consultation: string; motif: string | null } | null>(null);
  useEffect(() => {
    if (editing || !patient) { setOldStats(null); setPrefilled({ premiere: false, survenue: false, premierSoin: false }); setActiveConsult(null); return; }
    (async () => {
      const [cRes, lastC, firstPremiere, firstSurvenue, firstPremierSoin, lastVpaRes, activeRes] = await Promise.all([
        supabase.from("consultations").select("id", { count: "exact", head: true }).eq("patient_id", patient.id).is("deleted_at", null),
        supabase.from("consultations").select("date_consultation,diagnostic_principal").eq("patient_id", patient.id).is("deleted_at", null).order("date_consultation", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("consultations").select("date_premiere_consultation").eq("patient_id", patient.id).is("deleted_at", null).not("date_premiere_consultation", "is", null).order("date_consultation", { ascending: true }).limit(1).maybeSingle(),
        supabase.from("consultations").select("date_survenue").eq("patient_id", patient.id).is("deleted_at", null).not("date_survenue", "is", null).order("date_consultation", { ascending: true }).limit(1).maybeSingle(),
        supabase.from("consultations").select("date_premier_soin").eq("patient_id", patient.id).is("deleted_at", null).not("date_premier_soin", "is", null).order("date_consultation", { ascending: true }).limit(1).maybeSingle(),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase.from("vpa_requests") as any).select("statut,decision,created_at").eq("patient_id", patient.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("consultations").select("id,date_consultation,motif").eq("patient_id", patient.id).is("deleted_at", null).in("statut", ["en_cours", "hospitalise"]).order("date_consultation", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const cnt = cRes.count ?? 0;
      const lc = lastC.data;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const lv = (lastVpaRes as any).data;
      setActiveConsult(activeRes.data ?? null);
      setOldStats({
        count: cnt,
        lastDiag: lc?.diagnostic_principal ?? null,
        lastVpaStatus: lv?.decision ?? lv?.statut ?? null,
      });
      if (cnt > 0) {
        const dPremiere = firstPremiere.data?.date_premiere_consultation ?? lc?.date_consultation ?? "";
        const dSurvenue = firstSurvenue.data?.date_survenue ?? "";
        const dPremierSoin = firstPremierSoin.data?.date_premier_soin ?? "";
        setF((prev) => ({
          ...prev,
          date_premiere_consultation: prev.date_premiere_consultation || dPremiere || "",
          date_survenue: prev.date_survenue || dSurvenue || "",
          date_premier_soin: prev.date_premier_soin || dPremierSoin || "",
        }));
        setPrefilled({
          premiere: !!dPremiere,
          survenue: !!dSurvenue,
          premierSoin: !!dPremierSoin,
        });
      }
    })();
  }, [patient, editing]);

  // Délais calculés
  const delaiConsult = useMemo(() => diffJours(f.date_survenue, f.date_premiere_consultation), [f.date_survenue, f.date_premiere_consultation]);
  const delaiPriseEnCharge = useMemo(() => diffJours(f.date_premiere_consultation, f.date_premier_soin), [f.date_premiere_consultation, f.date_premier_soin]);
  const diagnosticPrincipalTxt = principal.map((p) => p.nom).join(", ") || null;

  const doSave = async (motifModif?: string) => {
    if (!patient) return toast.error("Sélectionnez un patient");
    if (!editing && activeConsult) return toast.error("Une consultation est déjà en cours pour ce patient.");
    if (principal.length === 0) return toast.error("Le diagnostic principal est obligatoire.");
    if (!f.statut) return toast.error("Veuillez choisir l'issue de la consultation.");
    if (isDecesConsultation(f.statut) && (!deces.date || !deces.heure || !deces.motif.trim())) {
      setDecesOpen(true);
      return toast.error("Renseignez les circonstances du décès.");
    }
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const payload = {
        date_consultation: f.date_consultation,
        date_premiere_consultation: f.date_premiere_consultation || null,
        date_survenue: f.date_survenue || null,
        date_premier_soin: f.date_premier_soin || null,
        motif: f.motif,
        plaintes: f.plaintes,
        examen_clinique: f.examen_clinique,
        poids: f.poids ? Number(f.poids) : null,

        conduite_a_tenir: f.conduite_a_tenir,
        statut: f.statut === "rdv" || f.statut === "rdv_vpa" ? "termine" : (f.statut === "observation" ? "hospitalise" : f.statut),
        patient_id: patient.id,
        diagnostic_principal: diagnosticPrincipalTxt,
        diagnostic_principal_pathologie_id: principal[0]?.id ?? null,
        date_deces: isDecesConsultation(f.statut) ? deces.date : null,
        heure_deces: isDecesConsultation(f.statut) ? deces.heure : null,
        motif_deces: isDecesConsultation(f.statut) ? deces.motif.trim() : null,
      };
      let consultId: string;
      if (editing && search.consultation_id) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await supabase.from("consultations").update({ ...payload, motif_modification: (motifModif ?? motifModification).trim() || null } as any).eq("id", search.consultation_id);
        if (error) throw error;
        consultId = search.consultation_id;
        setModifieLe(new Date().toISOString());
        toast.success("Consultation mise à jour");
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await supabase.from("consultations").insert({ ...payload, created_by: u.user?.id } as any).select("id").single();
        if (error) throw error;
        consultId = data.id;
        toast.success("Consultation ajoutée");
      }
      await saveConsultDiagnostics(consultId, principal, secondaire);
      if (isDecesConsultation(f.statut) || isDecesConsultation(statutInitial)) {
        await syncPatientDeces(patient.id, { demarque: !isDecesConsultation(f.statut) });
      }
      setSavedId(consultId);
      // Rattacher les prescriptions faites avant l'enregistrement (sans consultation liée) du jour
      if (patient) {
        const jour = new Date().toISOString().slice(0, 10);
        await supabase.from("prescriptions").update({ consultation_id: consultId }).eq("patient_id", patient.id).is("consultation_id", null).is("hospitalisation_id", null).gte("date_prescription", jour);
      }
      // Actions post-enregistrement selon l'issue de la consultation
      if (f.statut === "hospitalise" || f.statut === "observation") {
        // Créer une admission en attente (à admettre) — le lit sera attribué depuis l'onglet Hospitalisations
        const typeSejour = f.statut === "observation" ? "observation" : "hospitalisation";
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: hErr } = await supabase.from("hospitalisations").insert({
          patient_id: patient.id,
          date_entree: f.date_consultation,
          motif: f.motif || null,
          diagnostic_entree: diagnosticPrincipalTxt || null,
          observations: [f.plaintes, f.examen_clinique].filter(Boolean).join("\n\n") || null,
          type_sejour: typeSejour,
          pending_admission: true,
          created_by: u.user?.id,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
        if (hErr && !/one_active_per_patient|duplicate key|unique/i.test(hErr.message ?? "")) {
          toast.error(hErr.message ?? "Erreur lors de la mise en file d'admission");
        } else {
          toast.success(typeSejour === "observation" ? "Patient placé en file « Mise en observation »" : "Patient placé en file « À admettre »");
        }
        navigate({ to: "/hospitalisations" });
        return;
      }
      if (f.statut === "rdv_vpa") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: existing } = await (supabase.from("vpa_requests") as any).select("id").eq("patient_id", patient.id).is("deleted_at", null).is("decision", null).limit(1).maybeSingle();
        if (existing?.id) {
          toast.info("Une demande VPA est déjà en cours pour ce patient.");
        } else {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { error: vErr } = await (supabase.from("vpa_requests") as any).insert({
            patient_id: patient.id,
            consultation_id: consultId,
            diagnostic: diagnosticPrincipalTxt || null,
            chirurgien_id: u.user?.id ?? null,
            created_by: u.user?.id ?? null,
            poids_demande: f.poids ? Number(f.poids) : null,
          });
          if (vErr) toast.error(vErr.message); else toast.success("Patient ajouté aux demandes de visite pré-anesthésique");
        }
        navigate({ to: "/vpa" });
        return;
      }
      // Sinon, retour à la liste des consultations
      navigate({ to: "/consultations" });

    } catch (e: unknown) {
      const err = e as { message?: string; code?: string };
      const msg = err?.message ?? "Erreur";
      if (err?.code === "23514" || /consultations_statut_check/i.test(msg)) {
        toast.error(`Statut « ${f.statut} » non autorisé en base de données.`);
      } else {
        toast.error(`${msg}${err?.code ? ` (code ${err.code})` : ""}`);
      }
    } finally { setSaving(false); }
  };

  const save = () => {
    if (editing) {
      if ((motifModification || search.motif_modification || "").trim()) {
        void doSave((motifModification || search.motif_modification || "").trim());
        return;
      }
      setMotifModification(motifModification || search.motif_modification || "");
      setMotifOpen(true);
      return;
    }
    void doSave();
  };

  const confirmModification = () => {
    if (!motifModification.trim()) return toast.error("Veuillez renseigner le motif de modification");
    setMotifOpen(false);
    void doSave(motifModification);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <BackButton fallback="/consultations" />
        <h1 className="text-2xl font-semibold tracking-tight">{editing ? "Modifier la consultation" : "Nouvelle consultation"}</h1>
        {editing && modifieLe && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifié le {formatDate(modifieLe)}</span>
        )}
      </div>

      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex-1"><PatientPicker value={patient} onChange={setPatient} /></div>
          {!patient && !editing && (
            <button type="button" onClick={() => setOpenNewPatient(true)} className="mt-6 inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/20">
              <UserPlus className="h-3.5 w-3.5" />Nouveau patient
            </button>
          )}
        </div>
        {patient && (
          <div className="mt-3 flex flex-wrap gap-3 rounded-md bg-secondary/40 p-3 text-sm">
            <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-muted-foreground" /><b>Téléphone :</b> {patient.telephone_parent || "—"}</span>
            <span className="inline-flex items-center gap-1.5"><Cake className="h-3.5 w-3.5 text-muted-foreground" /><b>Âge :</b> {ageDisplay(patient)}</span>
            <span className="inline-flex items-center gap-1.5"><UserIcon className="h-3.5 w-3.5 text-muted-foreground" /><b>Sexe :</b> {sexeLabel(patient.sexe)}</span>
          </div>
        )}
        {patient && oldStats && oldStats.count > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-primary/20 bg-primary/5 p-3 text-sm">
            <Link to="/patients/$id" params={{ id: patient.id }} search={{ tab: "consultations" }} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90">
              {oldStats.count} consultation{oldStats.count > 1 ? "s" : ""} — voir l'historique
            </Link>
            {oldStats.lastDiag && <span><b>Dernier diagnostic :</b> {oldStats.lastDiag}</span>}
            {oldStats.lastVpaStatus && <span><b>Dernière VPA :</b> {oldStats.lastVpaStatus}</span>}
          </div>
        )}
        {patient && !editing && activeConsult && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <div>
              <b className="text-destructive">Consultation déjà en cours</b> pour ce patient — {formatDate(activeConsult.date_consultation)}{activeConsult.motif ? ` — ${activeConsult.motif}` : ""}. Vous ne pouvez pas créer de nouvelle consultation tant qu'elle n'est pas clôturée.
            </div>
            <Link to="/consultations/$id" params={{ id: activeConsult.id }} className="inline-flex items-center gap-1.5 rounded-md bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground hover:opacity-90">
              Ouvrir la consultation existante
            </Link>
          </div>
        )}
      </div>

      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Input label="Date de la première consultation" type="date" value={f.date_premiere_consultation} onChange={(v) => setF({ ...f, date_premiere_consultation: v })} />
            {prefilled.premiere && <span className="mt-1 block text-xs text-muted-foreground">Pré-rempli depuis l'historique</span>}
          </div>
          <Input label="Date de la consultation du jour *" type="date" value={f.date_consultation} onChange={(v) => setF({ ...f, date_consultation: v })} />
          <div>
            <Input label="Date de survenue de la pathologie" type="date" value={f.date_survenue} onChange={(v) => setF({ ...f, date_survenue: v })} />
            {prefilled.survenue && <span className="mt-1 block text-xs text-muted-foreground">Pré-rempli depuis l'historique</span>}
          </div>
          <div>
            <Input label="Date du premier soin" type="date" value={f.date_premier_soin} onChange={(v) => setF({ ...f, date_premier_soin: v })} />
            {prefilled.premierSoin && <span className="mt-1 block text-xs text-muted-foreground">Pré-rempli depuis l'historique</span>}
          </div>
          <Input label="Motif" value={f.motif} onChange={(v) => setF({ ...f, motif: v })} className="md:col-span-2" />
          <Input label="Poids (kg)" type="number" value={f.poids} onChange={(v) => setF({ ...f, poids: v })} />

          <div className="md:col-span-2 grid gap-2 rounded-md bg-secondary/40 p-3 text-sm sm:grid-cols-2">
            <div><b>Délai de consultation :</b> {delaiConsult == null ? "—" : `${delaiConsult} jour${Math.abs(delaiConsult) > 1 ? "s" : ""}`} <span className="text-xs text-muted-foreground">(survenue → 1ère consultation)</span></div>
            <div><b>Délai de prise en charge :</b> {delaiPriseEnCharge == null ? "—" : `${delaiPriseEnCharge} jour${Math.abs(delaiPriseEnCharge) > 1 ? "s" : ""}`} <span className="text-xs text-muted-foreground">(1ère consultation → premier soin)</span></div>
          </div>
          <Textarea label="Plaintes et symptômes" value={f.plaintes} onChange={(v) => setF({ ...f, plaintes: v })} className="md:col-span-2" />
          <Textarea label="Examen clinique" value={f.examen_clinique} onChange={(v) => setF({ ...f, examen_clinique: v })} className="md:col-span-2" />
          <div className="md:col-span-2">
            <DiagnosticsPicker label="Diagnostic principal *" value={principal} onChange={setPrincipal} />
            {principal.length === 0 && <p className="mt-1 text-xs font-medium text-destructive">Le diagnostic principal est obligatoire.</p>}
          </div>
          <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic(s) secondaire(s)" value={secondaire} onChange={setSecondaire} /></div>
          <Textarea label="Conduite à tenir" value={f.conduite_a_tenir} onChange={(v) => setF({ ...f, conduite_a_tenir: v })} className="md:col-span-2" />
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Issue de la consultation *</span>
            <SearchableSelect value={f.statut} onChange={(e) => {
              const v = e.target.value as typeof f.statut;
              setPrevStatut(f.statut);
              setF({ ...f, statut: v });
              if (v === "rdv" && patient) { setRdvSousMotif(null); setRdvMotifOpen(true); }
              if (isDecesConsultation(v)) {
                setDeces((d) => ({ date: d.date || today, heure: d.heure, motif: d.motif }));
                setDecesOpen(true);
              }
            }} className="w-full max-w-xs rounded-md border bg-background px-3 py-2 text-sm">
              <option value="" disabled>Choisir…</option>
              <option value="en_cours">En cours</option>
              <option value="termine">Terminé</option>
              <option value="rdv">Rendez-vous</option>
              <option value="rdv_vpa">Rendez-vous pour VPA</option>
              <option value="attente_resultat">Rendez-vous avec résultat</option>
              <option value="hospitalise">Hospitalisé</option>
              <option value="observation">Mise en Observation</option>
              <option value="arrive_decede">Arrivé décédé</option>
              <option value="deces_consultation">Décès en cours de consultation</option>
            </SearchableSelect>
            {f.statut === "attente_resultat" && <p className="mt-1 text-xs text-muted-foreground">Aucune date à fixer : le patient apparaîtra en haut de la liste des consultations jusqu'à son retour avec ses résultats.</p>}
            {!f.statut && <p className="mt-1 text-xs font-medium text-destructive">L'issue de la consultation est obligatoire.</p>}
            {isDecesConsultation(f.statut) && deces.date && deces.heure && deces.motif && (
              <p className="mt-1 text-xs text-muted-foreground">
                {DECES_CONSULTATION_LABELS[f.statut]} : {deces.date} à {deces.heure} — {deces.motif}{" "}
                <button type="button" onClick={() => setDecesOpen(true)} className="underline">Modifier</button>
              </p>
            )}
          </label>

        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Link to="/consultations" className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</Link>
          <button
            type="button"
            onClick={() => setPrescOpen(true)}
            disabled={!patient}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />Prescrire des examens
          </button>
          <button onClick={save} disabled={saving || !patient || !f.statut || (!editing && !!activeConsult)} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <Save className="h-4 w-4" />{saving ? "…" : editing ? "Mettre à jour" : "Enregistrer"}
          </button>
          {savedId && patient && (
            <Link to="/patients/$id" params={{ id: patient.id }} search={{ tab: "consultations" }} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">
              Aller au dossier
            </Link>
          )}
        </div>
      </div>

      {patient && (
        <PrescriptionDialog
          open={prescOpen}
          onClose={() => setPrescOpen(false)}
          patientId={patient.id}
          patientLabel={[patient.prenom, patient.nom].filter(Boolean).join(" ")}
          diagnosticPrincipal={diagnosticPrincipalTxt}
          consultationId={savedId ?? undefined}
        />
      )}
      {patient && (
        <RendezVousDialog
          open={rdvOpen}
          onClose={() => setRdvOpen(false)}
          patientId={patient.id}
          patientLabel={[patient.prenom, patient.nom].filter(Boolean).join(" ")}
          defaultMotif={diagnosticPrincipalTxt}
          defaultType="consultation"
          enforceConsultationCap
          sousMotif={rdvSousMotif === "au_besoin" || rdvSousMotif === null ? undefined : rdvSousMotif}
        />
      )}
      <Dialog open={rdvMotifOpen} onOpenChange={setRdvMotifOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Motif du rendez-vous</DialogTitle></DialogHeader>
          <div className="grid gap-2">
            <button type="button" onClick={() => { setRdvSousMotif("suivi"); setRdvMotifOpen(false); setRdvOpen(true); }} className="rounded-md border bg-card p-3 text-left text-sm hover:bg-accent">
              <div className="font-medium">Suivi</div>
              <div className="text-xs text-muted-foreground">Programmer un rendez-vous de suivi (date & heure).</div>
            </button>
            <button type="button" onClick={() => { setRdvSousMotif("programmation"); setRdvMotifOpen(false); setRdvOpen(true); }} className="rounded-md border bg-card p-3 text-left text-sm hover:bg-accent">
              <div className="font-medium">Programmation</div>
              <div className="text-xs text-muted-foreground">Programmer un rendez-vous (date & heure).</div>
            </button>
            <button type="button" onClick={() => { setRdvSousMotif("au_besoin"); setRdvMotifOpen(false); }} className="rounded-md border bg-card p-3 text-left text-sm hover:bg-accent">
              <div className="font-medium">Au besoin</div>
              <div className="text-xs text-muted-foreground">Le patient reviendra en cas de besoin — aucun rendez-vous fixé.</div>
            </button>
          </div>
          <DialogFooter>
            <button onClick={() => setRdvMotifOpen(false)} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Fermer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={decesOpen} onOpenChange={(o) => {
        if (!o && (!deces.date || !deces.heure || !deces.motif.trim())) {
          setF((prev) => ({ ...prev, statut: prevStatut }));
        }
        setDecesOpen(o);
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Circonstances du décès</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Date du décès *</span>
              <input type="date" value={deces.date} onChange={(e) => setDeces({ ...deces, date: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Heure du décès *</span>
              <input type="time" value={deces.heure} onChange={(e) => setDeces({ ...deces, heure: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
            <label className="block"><span className="mb-1.5 block text-sm font-medium">Motif du décès *</span>
              <textarea value={deces.motif} onChange={(e) => setDeces({ ...deces, motif: e.target.value })} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => { setDeces({ date: "", heure: "", motif: "" }); setF((prev) => ({ ...prev, statut: prevStatut })); setDecesOpen(false); }} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
            <button type="button" onClick={() => {
              if (!deces.date || !deces.heure || !deces.motif.trim()) { toast.error("Tous les champs sont obligatoires."); return; }
              setDecesOpen(false);
            }} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Valider</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={motifOpen} onOpenChange={setMotifOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Motif de modification</DialogTitle></DialogHeader>
          <textarea value={motifModification} onChange={(e) => setMotifModification(e.target.value)} rows={4} className="w-full rounded-md border bg-background px-3 py-2 text-sm" autoFocus />
          <DialogFooter>
            <button onClick={() => setMotifOpen(false)} disabled={saving} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
            <button onClick={confirmModification} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{saving ? "…" : "Valider"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openNewPatient} onOpenChange={setOpenNewPatient}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Nouveau patient</DialogTitle></DialogHeader>
          <PatientForm
            mode="dialog"
            onCancel={() => setOpenNewPatient(false)}
            onCreated={(p) => { setPatient(p); setOpenNewPatient(false); }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Input({ label, value, onChange, type = "text", className }: { label: string; value: string; onChange: (v: string) => void; type?: string; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
function Textarea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
