import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import type { VpaNumberSource } from "@/lib/vpa-number";

export async function loadVpaNumbers(patientIds: string[]) {
  const ids = [...new Set(patientIds)].filter(Boolean);
  const programmes: VpaNumberSource[] = [];
  const vpas: VpaNumberSource[] = [];
  for (let offset = 0; offset < ids.length; offset += 150) {
    const batch = ids.slice(offset, offset + 150);
    const [programmeResult, vpaResult] = await Promise.all([
      fetchAllRows((from, to) => supabase.from("programmation_interventions")
        .select("patient_id,intervention_id,date_prevue,numero_vpa,numero_vpa_texte,date_vpa,created_at")
        .in("patient_id", batch).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(from, to)),
      fetchAllRows((from, to) => supabase.from("vpa_requests")
        .select("patient_id,numero_vpa,numero_vpa_libre,date_validation_vpa,date_realisation_vpa,created_at")
        .in("patient_id", batch).is("deleted_at", null).order("created_at", { ascending: false }).order("id").range(from, to)),
    ]);
    if (programmeResult.error) throw programmeResult.error;
    if (vpaResult.error) throw vpaResult.error;
    programmes.push(...(programmeResult.data ?? []));
    vpas.push(...(vpaResult.data ?? []).map((v) => ({ ...v, date_vpa: v.date_validation_vpa || v.date_realisation_vpa })));
  }
  return { programmes, vpas };
}