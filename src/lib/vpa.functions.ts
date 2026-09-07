import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const UrgenceValueSchema = z.enum(["programmee", "urgente", "tres_urgente"]);

const creerDemandeVpaSchema = z.object({
  patient_id: z.string().uuid(),
  intervention_prevue: z.string().nullable().optional(),
  niveau_urgence: UrgenceValueSchema,
  rdv_date: z.string().nullable().optional(),
  rdv_heure: z.string().nullable().optional(),
  rdv_lieu: z.string().nullable().optional(),
  anesthesiste_nom: z.string().nullable().optional(),
});

const fixerRdvVpaSchema = z.object({
  vpa_id: z.string().uuid(),
  patient_id: z.string().uuid(),
  rdv_date: z.string(),
  previous_rdv_date: z.string().nullable().optional(),
  rdv_heure: z.string().nullable().optional(),
  rdv_lieu: z.string().nullable().optional(),
  anesthesiste_nom: z.string().nullable().optional(),
  reset_decision: z.boolean().optional(),
  intervention_prevue: z.string().nullable().optional(),
});

function buildMotif(intervention: string | null | undefined, lieu: string | null | undefined) {
  return `VPA${intervention ? " — " + intervention : ""}${lieu?.trim() ? " (" + lieu.trim() + ")" : ""}`;
}

export const creerDemandeVpa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => creerDemandeVpaSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const hasRdv = !!data.rdv_date;
    const interventionStr = data.intervention_prevue ?? null;

    const payload = {
      patient_id: data.patient_id,
      intervention_prevue: interventionStr,
      niveau_urgence: data.niveau_urgence,
      chirurgien_id: userId,
      statut: hasRdv ? "rdv_fixe" : "rdv_non_fixe",
      rdv_date: data.rdv_date || null,
      rdv_heure: data.rdv_heure || null,
      rdv_lieu: data.rdv_lieu?.trim() || null,
      rdv_statut: hasRdv ? "fixe" : null,
      anesthesiste_nom: data.anesthesiste_nom?.trim() || null,
    };

    const { data: vpa, error: vpaErr } = await supabase
      .from("vpa_requests")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .insert(payload as any)
      .select(
        "id,statut,rdv_date,rdv_heure,rdv_lieu,rdv_statut,intervention_prevue,niveau_urgence,decision,anesthesiste_nom,created_at,date_realisation_vpa,deleted_at,deletion_reason,patient:patients(id,prenom,nom,numero_dossier,sexe,date_naissance,telephone_parent,telephone_urgence)"
      )
      .single();

    if (vpaErr) throw new Error(vpaErr.message);

    if (hasRdv) {
      const { error: rdvErr } = await supabase.from("rendez_vous").insert({
        patient_id: data.patient_id,
        date_rdv: data.rdv_date!,
        heure_rdv: data.rdv_heure || null,
        type: "autre",
        motif: buildMotif(interventionStr, data.rdv_lieu),
        statut: "prevu",
        commentaire: data.anesthesiste_nom?.trim() ? `Anesthésiste : ${data.anesthesiste_nom.trim()}` : null,
        created_by: userId,
      });
      if (rdvErr) {
        await supabase.from("vpa_requests").delete().eq("id", vpa.id);
        throw new Error("Le rendez-vous n'a pas pu être ajouté au calendrier : " + rdvErr.message);
      }
    }

    return vpa;
  });

export const fixerRdvVpa = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => fixerRdvVpaSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const updatePayload: Record<string, unknown> = {
      rdv_date: data.rdv_date,
      rdv_heure: data.rdv_heure || null,
      rdv_lieu: data.rdv_lieu?.trim() || null,
      anesthesiste_nom: data.anesthesiste_nom?.trim() || null,
      rdv_statut: "fixe",
    };
    if (data.reset_decision) {
      updatePayload.decision = null;
      updatePayload.motif = null;
      updatePayload.motif_categorie = null;
      updatePayload.nouvelle_date_proposee = null;
      updatePayload.date_realisation_vpa = null;
      updatePayload.statut = "rdv_fixe";
    }

    const { error: vpaErr } = await supabase.from("vpa_requests")
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .update(updatePayload as any).eq("id", data.vpa_id);
    if (vpaErr) throw new Error(vpaErr.message);

    const motif = buildMotif(data.intervention_prevue, data.rdv_lieu);

    // Évite les doublons de calendrier : met à jour un RDV existant identifié par patient + date précédente + motif VPA,
    // sinon crée un nouveau RDV.
    if (data.previous_rdv_date) {
      const { data: existing } = await supabase
        .from("rendez_vous")
        .select("id")
        .eq("patient_id", data.patient_id)
        .eq("date_rdv", data.previous_rdv_date)
        .eq("type", "autre")
        .ilike("motif", "VPA%")
        .limit(1);
      if (existing && existing.length > 0) {
        const { error: updErr } = await supabase
          .from("rendez_vous")
          .update({
            date_rdv: data.rdv_date,
            heure_rdv: data.rdv_heure || null,
            motif,
            commentaire: data.anesthesiste_nom?.trim() ? `Anesthésiste : ${data.anesthesiste_nom.trim()}` : null,
          })
          .eq("id", existing[0].id);
        if (updErr) throw new Error("Le rendez-vous calendrier n'a pas pu être modifié : " + updErr.message);
        return { ok: true };
      }
    }

    const { error: rdvErr } = await supabase.from("rendez_vous").insert({
      patient_id: data.patient_id,
      date_rdv: data.rdv_date,
      heure_rdv: data.rdv_heure || null,
      type: "autre",
      motif,
      statut: "prevu",
      commentaire: data.anesthesiste_nom?.trim() ? `Anesthésiste : ${data.anesthesiste_nom.trim()}` : null,
      created_by: userId,
    });
    if (rdvErr) throw new Error("Le rendez-vous n'a pas pu être ajouté au calendrier : " + rdvErr.message);

    return { ok: true };
  });
