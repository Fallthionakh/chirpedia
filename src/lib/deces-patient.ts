import { supabase } from "@/integrations/supabase/client";
import { DECES_CONSULTATION_STATUTS, isDecesHospitalisation } from "@/lib/deces";

/**
 * Aligne le devenir du patient sur ses décès enregistrés.
 * - Un décès enregistré : le patient passe « Décédé » avec la date.
 * - `demarque` (un décès vient d'être retiré) et plus aucun décès : le devenir « Décédé » est retiré.
 * Sans droit de modifier la fiche patient, rien ne change (aucune erreur).
 */
export async function syncPatientDeces(patientId: string, opts: { demarque?: boolean } = {}): Promise<void> {
  try {
    const [cons, hosp, pat] = await Promise.all([
      supabase.from("consultations").select("date_deces").eq("patient_id", patientId).is("deleted_at", null).in("statut", [...DECES_CONSULTATION_STATUTS]),
      supabase.from("hospitalisations").select("discharge_reason,discharge_date,date_sortie").eq("patient_id", patientId).is("deleted_at", null).not("discharge_reason", "is", null),
      supabase.from("patients").select("devenir").eq("id", patientId).maybeSingle(),
    ]);
    if (cons.error || hosp.error || pat.error || !pat.data) return;
    const dates = [
      ...(cons.data ?? []).map((c) => c.date_deces),
      ...(hosp.data ?? []).filter((h) => isDecesHospitalisation(h.discharge_reason)).map((h) => h.discharge_date ?? h.date_sortie),
    ];
    if (dates.length > 0) {
      if (pat.data.devenir === "decede") return;
      const date = dates.filter((d): d is string => !!d).sort()[0] ?? null;
      await supabase.from("patients").update({ devenir: "decede", devenir_date: date }).eq("id", patientId);
    } else if (opts.demarque && pat.data.devenir === "decede") {
      await supabase.from("patients").update({ devenir: null, devenir_date: null }).eq("id", patientId);
    }
  } catch {
    // Le marquage du décès sur la consultation ou le séjour reste la référence.
  }
}
