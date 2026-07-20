import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Stethoscope, BedDouble, Check, CalendarPlus, FolderOpen } from "lucide-react";
import { BackButton } from "@/components/BackButton";
import { RendezVousDialog } from "@/components/RendezVousDialog";
import { PatientForm } from "@/components/PatientForm";
import type { PickedPatient } from "@/components/PatientPicker";

const searchSchema = z.object({
  rdv_date: z.string().optional(),
  rdv_heure: z.string().optional(),
  rdv_type: z.enum(["consultation", "hospitalisation", "intervention", "autre"]).optional(),
});

export const Route = createFileRoute("/_authenticated/patients/nouveau")({
  head: () => ({ meta: [{ title: "Nouveau patient — CHIRPED" }] }),
  validateSearch: zodValidator(searchSchema),
  component: NouveauPatient,
});

function NouveauPatient() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [rdvCreated, setRdvCreated] = useState(false);

  const onCreated = async (p: PickedPatient) => {
    // Si on vient d'un flux RDV, on crée aussi le rendez-vous.
    if (search.rdv_date) {
      const { data: u } = await supabase.auth.getUser();
      const rdvType = search.rdv_type ?? "consultation";
      const { error: rdvErr } = await supabase.from("rendez_vous").insert({
        patient_id: p.id, date_rdv: search.rdv_date, heure_rdv: search.rdv_heure || null,
        type: rdvType, created_by: u.user?.id,
      });
      if (!rdvErr && rdvType === "intervention") {
        await supabase.from("programmation_interventions").insert({
          patient_id: p.id, date_prevue: search.rdv_date, heure_prevue: search.rdv_heure || null,
          type_intervention: "À préciser", created_by: u.user?.id,
        });
      }
      if (rdvErr) toast.error("RDV : " + rdvErr.message);
      else { toast.success("Rendez-vous créé"); setRdvCreated(true); }
    }
    setCreatedId(p.id);
  };

  if (createdId) {
    return <PatientCreeConfirmation id={createdId} rdvCreated={rdvCreated} onRdvCreated={() => setRdvCreated(true)} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <BackButton fallback="/patients" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nouveau patient</h1>
          <p className="text-sm text-muted-foreground">Création d'un dossier patient.</p>
        </div>
      </div>
      <PatientForm mode="route" onCreated={onCreated} onCancel={() => navigate({ to: "/patients" })} />
    </div>
  );
}

function PatientCreeConfirmation({ id, rdvCreated, onRdvCreated }: { id: string; rdvCreated: boolean; onRdvCreated: () => void }) {
  const [openRdv, setOpenRdv] = useState(false);
  return (
    <>
      <div className="mx-auto max-w-2xl space-y-5 text-center">
        <div className="rounded-lg border bg-card p-8 shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success"><Check className="h-6 w-6" /></div>
          <h1 className="text-xl font-semibold">Patient enregistré</h1>
          {rdvCreated && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs text-primary"><CalendarPlus className="h-3 w-3" />Rendez-vous programmé</p>}
          <p className="mt-2 text-sm text-muted-foreground">Souhaitez-vous poursuivre ?</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/patients/$id" params={{ id }} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><FolderOpen className="h-4 w-4" />Voir le dossier</Link>
            <button onClick={() => setOpenRdv(true)} className="inline-flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/20"><CalendarPlus className="h-4 w-4" />Ajouter un rendez-vous</button>
            <Link to="/consultations/nouveau" search={{ patient_id: id }} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Stethoscope className="h-4 w-4" /> Consultation</Link>
            <Link to="/hospitalisations/nouveau" search={{ patient_id: id }} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><BedDouble className="h-4 w-4" /> Hospitalisation</Link>
          </div>
        </div>
      </div>
      <RendezVousDialog open={openRdv} onClose={() => setOpenRdv(false)} patientId={id} onSaved={onRdvCreated} />
    </>
  );
}
