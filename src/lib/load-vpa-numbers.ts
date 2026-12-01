import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import type { VpaNumberSource } from "@/lib/vpa-number";

export async function loadVpaNumbers(patientIds: string[]) {
  const ids = [...new Set(patientIds)].filter(Boolean);
  const programmes: VpaNumberSource[] = [];
  const vpas: VpaNumberSource[] = [];
  for (let offset = 0; offset < ids.length; offset += 150) {
    const batch = ids.slice(offset, offset + 150);
    const [programmeResult, vpaResult, prescriptionResult] = await Promise.all([
      fetchAllRows((from, to) => supabase.from("programmation_interventions")
        .select("patient_id,intervention_id,date_prevue,numero_vpa,numero_vpa_texte,date_vpa,created_at,updated_at")
        .in("patient_id", batch).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(from, to)),
      fetchAllRows((from, to) => supabase.from("vpa_requests")
        .select("patient_id,numero_vpa,numero_vpa_libre,date_validation_vpa,date_realisation_vpa,created_at,updated_at")
        .in("patient_id", batch).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(from, to)),
      fetchAllRows((from, to) => supabase.from("prescriptions")
        .select("patient_id,numero_vpa,date_vpa,created_at,updated_at")
        .in("patient_id", batch).is("deleted_at", null).not("numero_vpa", "is", null).order("created_at", { ascending: false }).order("id").range(from, to)),
    ]);
    if (programmeResult.error) throw programmeResult.error;
    if (vpaResult.error) throw vpaResult.error;
    if (prescriptionResult.error) throw prescriptionResult.error;
    programmes.push(...(programmeResult.data ?? []));
    programmes.push(...(prescriptionResult.data ?? []).map(v => ({ patient_id: v.patient_id, numero_vpa_texte: v.numero_vpa, date_vpa: v.date_vpa, created_at: v.created_at, updated_at: v.updated_at })));
    vpas.push(...(vpaResult.data ?? []).map((v) => ({ ...v, date_vpa: v.date_validation_vpa || v.date_realisation_vpa })));
  }
  return { programmes, vpas };
}