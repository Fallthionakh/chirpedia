import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, FileText, Save } from "lucide-react";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { PathologieCombobox } from "@/components/PathologieCombobox";
import { BedPicker } from "@/components/BedPicker";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { DEVENIRS } from "@/lib/medical";

const schema = z.object({ patient_id: z.string().optional() });

export const Route = createFileRoute("/_authenticated/hospitalisations/nouveau")({
  head: () => ({ meta: [{ title: "Nouvelle hospitalisation — CHIRPED" }] }),
  validateSearch: zodValidator(schema),
  component: Page,
});

function Page() {
  const search = Route.useSearch();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [hospitalizedIds, setHospitalizedIds] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("hospitalisations").select("patient_id").is("date_sortie", null).neq("hospitalization_status", "cloturee");
      setHospitalizedIds(((data ?? []) as { patient_id: string | null }[]).map((h) => h.patient_id).filter((x): x is string => !!x));
    })();
  }, []);
  const [f, setF] = useState({ date_entree: new Date().toISOString().slice(0, 10), date_sortie: "", service: "", lit: "", motif: "", diagnostic_entree: "", diagnostic_sortie: "", observations: "", devenir: "", devenir_commentaire: "" });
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

  useEffect(() => {
    if (!patient) return;
    (async () => {
      const { data } = await supabase.from("consultations").select("motif,diagnostic_principal,plaintes,examen_clinique").eq("patient_id", patient.id).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
      if (!data) return;
      setF((prev) => ({
        ...prev,
        motif: prev.motif || data.motif || "",
        diagnostic_entree: prev.diagnostic_entree || data.diagnostic_principal || "",
        observations: prev.observations || [data.plaintes, data.examen_clinique].filter(Boolean).join("\n\n"),
      }));
    })();
  }, [patient]);

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("hospitalisations").insert({
        ...f,
        date_sortie: f.date_sortie || null,
        devenir: (f.devenir || null) as "gueri" | "ameliore" | "stable" | "refere" | "transfere" | "decede" | "perdu_de_vue" | null,
        devenir_commentaire: f.devenir_commentaire || null,
        patient_id: patient.id,
        created_by: u.user?.id,
      }).select("id").single();
      if (error) throw error;
      setSavedId(data.id);
      toast.success("Hospitalisation ajoutée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setSaving(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/hospitalisations" className="inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card hover:bg-accent"><ArrowLeft className="h-4 w-4" /></Link>
        <h1 className="text-2xl font-semibold tracking-tight">Nouvelle hospitalisation</h1>
      </div>
      <div className="rounded-lg border bg-card p-5 shadow-sm"><PatientPicker value={patient} onChange={setPatient} excludeIds={hospitalizedIds} /></div>
      <div className="rounded-lg border bg-card p-5 shadow-sm">
        {patient && <p className="mb-3 text-xs text-muted-foreground">Champs pré-remplis depuis la dernière consultation (modifiables).</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Date d'entrée *" type="date" value={f.date_entree} onChange={(v) => setF({ ...f, date_entree: v })} />
          <Input label="Date de sortie" type="date" value={f.date_sortie} onChange={(v) => setF({ ...f, date_sortie: v })} />
          <Input label="Service" value={f.service} onChange={(v) => setF({ ...f, service: v })} />
          <label className="block"><span className="mb-1.5 block text-sm font-medium">Lit attribué</span><BedPicker service={f.service} value={f.lit} onChange={(v) => setF({ ...f, lit: v })} onServiceChange={(s) => setF((prev) => ({ ...prev, service: s }))} /></label>
          <Input label="Motif" value={f.motif} onChange={(v) => setF({ ...f, motif: v })} className="md:col-span-2" />
          <PathologieCombobox label="Diagnostic d'entrée" value={f.diagnostic_entree} onChange={(v) => setF({ ...f, diagnostic_entree: v })} />
          <PathologieCombobox label="Diagnostic de sortie" value={f.diagnostic_sortie} onChange={(v) => setF({ ...f, diagnostic_sortie: v })} />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Devenir du patient</span>
            <select value={f.devenir} onChange={(e) => setF({ ...f, devenir: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="">—</option>
              {DEVENIRS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
          <Input label="Commentaire devenir" value={f.devenir_commentaire} onChange={(v) => setF({ ...f, devenir_commentaire: v })} />
          <Textarea label="Observations" value={f.observations} onChange={(v) => setF({ ...f, observations: v })} className="md:col-span-2" />
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Link to="/hospitalisations" className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</Link>
          <button type="button" onClick={() => setPrescOpen(true)} disabled={!patient} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><FileText className="h-4 w-4" />Prescrire des examens</button>
          {savedId ? (
            <Link to="/patients/$id" params={{ id: patient!.id }} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Aller au dossier</Link>
          ) : (
            <button onClick={save} disabled={saving || !patient} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Save className="h-4 w-4" />{saving ? "…" : "Enregistrer"}</button>
          )}
        </div>
      </div>
      {patient && (
        <PrescriptionDialog
          open={prescOpen}
          onClose={() => setPrescOpen(false)}
          patientId={patient.id}
          patientLabel={`${patient.prenom} ${patient.nom}`}
          diagnosticPrincipal={f.diagnostic_entree || f.diagnostic_sortie || null}
          hospitalisationId={savedId ?? undefined}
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
