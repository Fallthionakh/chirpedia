import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, FileText, Save } from "lucide-react";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { DiagnosticsPicker, type Pathologie, saveConsultDiagnostics } from "@/components/DiagnosticsPicker";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";

const schema = z.object({ patient_id: z.string().optional() });

export const Route = createFileRoute("/_authenticated/consultations/nouveau")({
  head: () => ({ meta: [{ title: "Nouvelle consultation — CHIRPED" }] }),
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
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [principal, setPrincipal] = useState<Pathologie[]>([]);
  const [secondaire, setSecondaire] = useState<Pathologie[]>([]);
  const [f, setF] = useState({
    date_consultation: new Date().toISOString().slice(0, 10),
    date_survenue: "",
    date_premier_soin: "",
    motif: "",
    plaintes: "",
    examen_clinique: "",
    conduite_a_tenir: "",
    statut: "en_cours" as "en_cours" | "termine" | "arrive_decede",
  });
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [prescOpen, setPrescOpen] = useState(false);

  useEffect(() => {
    if (!search.patient_id) return;
    (async () => {
      const { data } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent").eq("id", search.patient_id!).maybeSingle();
      if (data) setPatient(data as PickedPatient);
    })();
  }, [search.patient_id]);

  const delaiConsult = useMemo(() => diffJours(f.date_survenue, f.date_consultation), [f.date_survenue, f.date_consultation]);
  const delaiPriseEnCharge = useMemo(() => diffJours(f.date_consultation, f.date_premier_soin), [f.date_consultation, f.date_premier_soin]);
  const diagnosticPrincipalTxt = principal.map((p) => p.nom).join(", ") || null;

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("consultations").insert({
        date_consultation: f.date_consultation,
        date_survenue: f.date_survenue || null,
        date_premier_soin: f.date_premier_soin || null,
        motif: f.motif,
        plaintes: f.plaintes,
        examen_clinique: f.examen_clinique,
        conduite_a_tenir: f.conduite_a_tenir,
        statut: f.statut,
        patient_id: patient.id,
        created_by: u.user?.id,
        diagnostic_principal: diagnosticPrincipalTxt,
        diagnostic_principal_pathologie_id: principal[0]?.id ?? null,
      }).select("id").single();
      if (error) throw error;
      await saveConsultDiagnostics(data.id, principal, secondaire);
      setSavedId(data.id);
      toast.success("Consultation ajoutée");
    } catch (e: any) {
      const msg = e?.message ?? "Erreur";
      if (e?.code === "23514" || /consultations_statut_check/i.test(msg)) {
        toast.error(
          `Statut « ${f.statut} » non autorisé en base de données. ` +
          `Action : exécuter la migration qui ajoute « arrive_decede » à la contrainte consultations_statut_check, puis réessayer.`
        );
      } else {
        toast.error(`${msg}${e?.code ? ` (code ${e.code})` : ""}`);
      }
    } finally { setSaving(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/consultations" className="inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card hover:bg-accent"><ArrowLeft className="h-4 w-4" /></Link>
        <h1 className="text-2xl font-semibold tracking-tight">Nouvelle consultation</h1>
      </div>

      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <PatientPicker value={patient} onChange={setPatient} />
      </div>

      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Date de consultation *" type="date" value={f.date_consultation} onChange={(v) => setF({ ...f, date_consultation: v })} />
          <Input label="Motif" value={f.motif} onChange={(v) => setF({ ...f, motif: v })} />
          <Input label="Date de survenue de la pathologie" type="date" value={f.date_survenue} onChange={(v) => setF({ ...f, date_survenue: v })} />
          <Input label="Date du premier soin" type="date" value={f.date_premier_soin} onChange={(v) => setF({ ...f, date_premier_soin: v })} />
          <div className="md:col-span-2 grid gap-2 rounded-md bg-secondary/40 p-3 text-sm sm:grid-cols-2">
            <div><b>Délai de consultation :</b> {delaiConsult == null ? "—" : `${delaiConsult} jour${Math.abs(delaiConsult) > 1 ? "s" : ""}`}</div>
            <div><b>Délai de prise en charge :</b> {delaiPriseEnCharge == null ? "—" : `${delaiPriseEnCharge} jour${Math.abs(delaiPriseEnCharge) > 1 ? "s" : ""}`}</div>
          </div>
          <Textarea label="Plaintes et symptômes" value={f.plaintes} onChange={(v) => setF({ ...f, plaintes: v })} className="md:col-span-2" />
          <Textarea label="Examen clinique" value={f.examen_clinique} onChange={(v) => setF({ ...f, examen_clinique: v })} className="md:col-span-2" />
          <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic principal" value={principal} onChange={setPrincipal} /></div>
          <div className="md:col-span-2"><DiagnosticsPicker label="Diagnostic(s) secondaire(s)" value={secondaire} onChange={setSecondaire} /></div>
          <Textarea label="Conduite à tenir" value={f.conduite_a_tenir} onChange={(v) => setF({ ...f, conduite_a_tenir: v })} className="md:col-span-2" />
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Statut de la consultation</span>
            <select value={f.statut} onChange={(e) => setF({ ...f, statut: e.target.value as "en_cours" | "termine" | "arrive_decede" })} className="w-full max-w-xs rounded-md border bg-background px-3 py-2 text-sm">
              <option value="en_cours">En cours</option>
              <option value="termine">Terminée</option>
              <option value="arrive_decede">Arrivé décédé</option>
            </select>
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
          {savedId ? (
            <Link to="/patients/$id" params={{ id: patient!.id }} search={{ tab: "consultations" }} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              Aller au dossier
            </Link>
          ) : (
            <button onClick={save} disabled={saving || !patient} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <Save className="h-4 w-4" />{saving ? "…" : "Enregistrer"}
            </button>
          )}
        </div>
      </div>

      {patient && (
        <PrescriptionDialog
          open={prescOpen}
          onClose={() => setPrescOpen(false)}
          patientId={patient.id}
          patientLabel={`${patient.prenom} ${patient.nom}`}
          diagnosticPrincipal={diagnosticPrincipalTxt}
          consultationId={savedId ?? undefined}
        />
      )}
    </div>
  );
}

function Input({ label, value, onChange, type = "text", className }: { label: string; value: string; onChange: (v: string) => void; type?: string; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
function Textarea({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (<label className={`block ${className ?? ""}`}><span className="mb-1.5 block text-sm font-medium">{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>);
}
