import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileText, Save } from "lucide-react";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { DiagnosticsPicker, type Pathologie } from "@/components/DiagnosticsPicker";
import { BedPicker } from "@/components/BedPicker";
import { BackButton } from "@/components/BackButton";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/medical";
import { useFormDraft, clearFormDraft } from "@/hooks/use-form-draft";


const schema = z.object({ patient_id: z.string().optional(), hospitalisation_id: z.string().optional(), motif_modification: z.string().optional(), diagnostic: z.string().optional(), motif: z.string().optional(), sejour: z.enum(["hospitalisation", "observation", "express"]).optional() });

type TypeSejour = "hospitalisation" | "observation" | "express";
const TYPES_SEJOUR: { value: TypeSejour; label: string }[] = [
  { value: "hospitalisation", label: "Hospitalisation" },
  { value: "observation", label: "Mise en observation" },
  { value: "express", label: "Hospitalisation express" },
];
const normSejour = (v: unknown): TypeSejour => (v === "observation" || v === "express" ? v : "hospitalisation");

export const Route = createFileRoute("/_authenticated/hospitalisations/nouveau")({
  head: () => ({ meta: [{ title: "Nouvelle hospitalisation — CHIRPEDIA" }, { name: "description", content: "Admission, lit et diagnostic d’hospitalisation du patient." }, { property: "og:title", content: "Nouvelle hospitalisation — CHIRPEDIA" }, { property: "og:description", content: "Enregistrer une admission et attribuer un lit disponible." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: zodValidator(schema),
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const editing = !!search.hospitalisation_id;
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [activeHosp, setActiveHosp] = useState<{ id: string; date_entree: string; service: string | null } | null>(null);

  const [f, setF] = useState({ numero_dossier_hospitalisation: "", date_entree: new Date().toISOString().slice(0, 10), service: "", lit: "", motif: "", diagnostic_entree: "", observations: "", type_sejour: normSejour(search.sejour) });
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(search.hospitalisation_id ?? null);
  const [modifieLe, setModifieLe] = useState<string | null>(null);
  const [pendingAdmission, setPendingAdmission] = useState(false);
  const [motifModification, setMotifModification] = useState(search.motif_modification ?? "");
  const [motifOpen, setMotifOpen] = useState(false);
  const [prescOpen, setPrescOpen] = useState(false);
  const [lastConsult, setLastConsult] = useState<{ date_consultation: string; diagnostic_principal: string | null } | null>(null);

  useEffect(() => {
    if (!search.hospitalisation_id) return;
    (async () => {
      const { data } = await supabase
        .from("hospitalisations")
        .select("*,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .eq("id", search.hospitalisation_id!)
        .maybeSingle();
      if (!data) return;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const h = data as any;
      setPatient(h.patient as PickedPatient);
      setModifieLe(h.modifie_le ?? null);
      setPendingAdmission(!!h.pending_admission);
      setF({
        numero_dossier_hospitalisation: h.numero_dossier_hospitalisation ?? "",
        date_entree: h.date_entree ?? new Date().toISOString().slice(0, 10),
        service: h.service ?? "",
        lit: h.lit ?? "",
        motif: h.motif ?? "",
        diagnostic_entree: h.diagnostic_entree ?? "",
        observations: h.observations ?? "",
        type_sejour: normSejour(h.type_sejour),
      });

    })();
  }, [search.hospitalisation_id]);

  useEffect(() => {
    if (editing || !search.patient_id) return;
    (async () => {
      const { data } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent").eq("id", search.patient_id!).maybeSingle();
      if (data) setPatient(data as PickedPatient);
    })();
  }, [search.patient_id, editing]);

  useEffect(() => {
    if (editing || !patient) return;
    (async () => {
      const { data } = await supabase.from("consultations").select("date_consultation,motif,diagnostic_principal,plaintes,examen_clinique").eq("patient_id", patient.id).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
      setLastConsult(data ? { date_consultation: data.date_consultation, diagnostic_principal: data.diagnostic_principal ?? null } : null);
      setF((prev) => ({
        ...prev,
        motif: prev.motif || search.motif || data?.motif || "",
        diagnostic_entree: prev.diagnostic_entree || search.diagnostic || data?.diagnostic_principal || "",
        observations: prev.observations || [data?.plaintes, data?.examen_clinique].filter(Boolean).join("\n\n"),
      }));
    })();
  }, [patient, editing, search.motif, search.diagnostic]);

  useEffect(() => {
    if (editing || !patient) { setActiveHosp(null); return; }
    (async () => {
      const { data } = await supabase.from("hospitalisations").select("id,date_entree,service").eq("patient_id", patient.id).is("date_sortie", null).is("deleted_at", null).neq("hospitalization_status", "cloturee").eq("pending_admission", false).order("date_entree", { ascending: false }).limit(1).maybeSingle();
      setActiveHosp(data ?? null);
    })();
  }, [patient, editing]);


  const DRAFT_KEY = "hospitalisation-nouvelle";
  useFormDraft(
    DRAFT_KEY,
    f,
    (d) => setF((prev) => ({ ...prev, ...d })),
    {
      enabled: !editing,
      label: "Saisie d'hospitalisation restaurée",
      isEmpty: (v) => !v.motif.trim() && !v.diagnostic_entree.trim() && !v.observations.trim() && !v.lit.trim() && !v.numero_dossier_hospitalisation.trim(),
    },
  );

  const doSave = async (motifModif?: string) => {
    if (saving) return;
    if (!patient) return toast.error("Sélectionnez un patient");
    if (!f.lit || !f.lit.trim()) return toast.error("Veuillez choisir un lit avant d'enregistrer");
    if (f.type_sejour === "express" && !f.motif.trim()) return toast.error("Hospitalisation express : le motif est obligatoire");
    if (!editing && activeHosp) return toast.error("Une hospitalisation est déjà en cours pour ce patient.");
    setSaving(true);
    try {
      if (!editing) {
        const { data: fresh } = await supabase.from("hospitalisations").select("id,date_entree,service").eq("patient_id", patient.id).is("date_sortie", null).is("deleted_at", null).neq("hospitalization_status", "cloturee").eq("pending_admission", false).limit(1).maybeSingle();
        if (fresh) {
          setActiveHosp(fresh as { id: string; date_entree: string; service: string | null });
          throw new Error("Une hospitalisation est déjà en cours pour ce patient.");
        }
      }
      const { data: u } = await supabase.auth.getUser();
      const payload = {
        ...f,
        numero_dossier_hospitalisation: f.numero_dossier_hospitalisation.trim() || null,
        patient_id: patient.id,
        pending_admission: false,
      };

      if (editing && search.hospitalisation_id) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error } = await supabase.from("hospitalisations").update({ ...payload, motif_modification: (motifModif ?? motifModification).trim() || null } as any).eq("id", search.hospitalisation_id);
        if (error) throw error;
        setModifieLe(new Date().toISOString());
        toast.success("Hospitalisation mise à jour");
        navigate({ to: "/hospitalisations" });
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await supabase.from("hospitalisations").insert({ ...payload, created_by: u.user?.id } as any).select("id").single();
        if (error) throw error;
        setSavedId(data.id);
        clearFormDraft(DRAFT_KEY);
        toast.success("Hospitalisation ajoutée");
        navigate({ to: "/hospitalisations" });
      }
    } catch (e) {
      const dbError = typeof e === "object" && e !== null
        ? e as { code?: string; message?: string; details?: string; hint?: string }
        : null;
      const msg = e instanceof Error
        ? e.message
        : [dbError?.message, dbError?.details, dbError?.hint].filter(Boolean).join(" ") || String(e);
      const code = dbError?.code;
      if (code === "23505" || /duplicate key|unique/i.test(msg)) {
        if (/per_bed/i.test(msg)) toast.error("Ce lit est déjà occupé par un autre patient.");
        else if (/numero_dossier_hospitalisation/i.test(msg)) toast.error("Ce n° de dossier d'hospitalisation existe déjà.");
        else toast.error("Une hospitalisation est déjà en cours pour ce patient.");
      } else {
        toast.error(msg || "Erreur");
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
        <BackButton fallback="/hospitalisations" />
        <h1 className="text-2xl font-semibold tracking-tight">{editing ? (pendingAdmission ? "Admettre le patient" : "Modifier l'hospitalisation") : "Nouvelle hospitalisation"}</h1>
        {pendingAdmission && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">En attente d'admission</span>}
        {editing && modifieLe && !pendingAdmission && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifiée le {new Date(modifieLe).toLocaleDateString("fr-FR")}</span>}
      </div>
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <PatientPicker value={patient} onChange={setPatient} showHospitalisationInfo />
        {patient && !editing && activeHosp && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <div>
              <b className="text-destructive">Hospitalisation déjà en cours</b> pour ce patient — entrée le {formatDate(activeHosp.date_entree)}{activeHosp.service ? ` (${activeHosp.service})` : ""}. Vous ne pouvez pas créer une nouvelle hospitalisation tant qu'elle n'est pas clôturée.
            </div>
            <Link to="/hospitalisations/$id" params={{ id: activeHosp.id }} className="inline-flex items-center gap-1.5 rounded-md bg-destructive px-3 py-1.5 text-xs font-medium text-destructive-foreground hover:opacity-90">
              Ouvrir l'hospitalisation existante
            </Link>
          </div>
        )}
      </div>
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        {patient && <p className="mb-3 text-xs text-muted-foreground">Champs pré-remplis depuis la dernière consultation (modifiables).</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="N° dossier hospitalisation" value={f.numero_dossier_hospitalisation} onChange={(v) => setF({ ...f, numero_dossier_hospitalisation: v })} />
          <Input label="Date d'entrée *" type="date" value={f.date_entree} onChange={(v) => setF({ ...f, date_entree: v })} />
          <label className="block md:col-span-2"><span className="mb-1.5 block text-sm font-medium">Type de séjour *</span>
            <SearchableSelect value={f.type_sejour} onChange={(e) => setF({ ...f, type_sejour: normSejour(e.target.value) })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              {TYPES_SEJOUR.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </SearchableSelect>
          </label>
          {f.type_sejour === "express" && (
            <div className="md:col-span-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400">
              Hospitalisation express : le motif est obligatoire.
            </div>
          )}
          <Input label={f.type_sejour === "express" ? "Motif *" : "Motif"} value={f.motif} onChange={(v) => setF({ ...f, motif: v })} className="md:col-span-2" />
          <label className="block md:col-span-2"><span className="mb-1.5 block text-sm font-medium">Lit attribué *</span><BedPicker service={f.service} value={f.lit} onChange={(v) => setF({ ...f, lit: v })} onServiceChange={(s) => setF((prev) => ({ ...prev, service: s }))} excludeHospitalisationId={editing ? search.hospitalisation_id : undefined} /></label>
          <label className="block md:col-span-2"><span className="mb-1.5 block text-sm font-medium">Service</span><input value={f.service} disabled readOnly placeholder="Se remplit automatiquement selon le lit choisi" className="w-full cursor-not-allowed rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" /></label>
          <div className="md:col-span-2 space-y-1.5">
            {!editing && patient && lastConsult?.diagnostic_principal && (
              <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-1.5 text-xs text-primary">
                Repris de la consultation du {formatDate(lastConsult.date_consultation)} — modifiable ci-dessous.
              </div>
            )}
            {!editing && patient && !lastConsult?.diagnostic_principal && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-400">
                Aucune consultation trouvée pour ce patient — sélectionnez le diagnostic d'entrée.
              </div>
            )}
            <DiagnosticsPicker
              label="Diagnostic d'entrée"
              value={f.diagnostic_entree ? [{ id: "__txt__", nom: f.diagnostic_entree, groupe_id: null }] : []}
              onChange={(next: Pathologie[]) => setF({ ...f, diagnostic_entree: next[next.length - 1]?.nom ?? "" })}
            />
          </div>
          <Textarea label="Observations" value={f.observations} onChange={(v) => setF({ ...f, observations: v })} className="md:col-span-2" />

        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Link to="/hospitalisations" className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</Link>
          <button type="button" onClick={() => setPrescOpen(true)} disabled={!patient} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><FileText className="h-4 w-4" />Prescrire des examens</button>
          <button onClick={save} disabled={saving || !patient || !f.lit || (!editing && !!activeHosp)} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-4 w-4" />{saving ? "…" : editing ? "Mettre à jour" : "Enregistrer"}</button>
          {savedId && patient && <Link to="/patients/$id" params={{ id: patient.id }} className="inline-flex items-center gap-2 rounded-md border bg-card px-5 py-2 text-sm hover:bg-accent">Aller au dossier</Link>}
        </div>
      </div>
      {patient && (
        <PrescriptionDialog
          open={prescOpen}
          onClose={() => setPrescOpen(false)}
          patientId={patient.id}
          patientLabel={`${patient.prenom} ${patient.nom}`}
          diagnosticPrincipal={f.diagnostic_entree || null}
          hospitalisationId={savedId ?? undefined}
        />
      )}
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
    </div>
  );
}

function Input({ label, value, onChange, type = "text", className }: { label: string; value: string; onChange: (v: string) => void; type?: string; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
function Textarea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
