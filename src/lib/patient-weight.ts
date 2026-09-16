import { supabase } from "@/integrations/supabase/client";

export type LatestWeight = { value: number; source: string; date: string };

function fmt(date: string): string {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
}

// Renvoie le poids le plus récent du patient, quelle que soit sa provenance.
export async function getLatestWeight(patientId: string): Promise<LatestWeight | null> {
  if (!patientId) return null;
  const [surv, cons, trt] = await Promise.all([
    supabase
      .from("hospital_surveillance")
      .select("poids, observation_date")
      .eq("hospitalisation_id", "00000000-0000-0000-0000-000000000000")
      .limit(0),
    supabase
      .from("consultations")
      .select("poids, date_consultation")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .not("poids", "is", null)
      .order("date_consultation", { ascending: false })
      .limit(1),
    supabase
      .from("traitements")
      .select("poids_prescription, created_at")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .not("poids_prescription", "is", null)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);
  void surv;

  // Les constantes ne portent pas le patient : on passe par ses hospitalisations.
  const { data: hospis } = await supabase
    .from("hospitalisations")
    .select("id")
    .eq("patient_id", patientId)
    .is("deleted_at", null);
  let survRow: { poids: number | null; observation_date: string } | null = null;
  const ids = (hospis ?? []).map((h: { id: string }) => h.id);
  if (ids.length > 0) {
    const { data } = await supabase
      .from("hospital_surveillance")
      .select("poids, observation_date")
      .in("hospitalisation_id", ids)
      .is("deleted_at", null)
      .not("poids", "is", null)
      .order("observation_date", { ascending: false })
      .limit(1);
    survRow = (data?.[0] as typeof survRow) ?? null;
  }

  const candidates: LatestWeight[] = [];
  if (survRow?.poids) candidates.push({ value: Number(survRow.poids), source: "constantes", date: survRow.observation_date });
  const consRow = cons.data?.[0] as { poids: number | null; date_consultation: string } | undefined;
  if (consRow?.poids) candidates.push({ value: Number(consRow.poids), source: "consultation", date: consRow.date_consultation });
  const trtRow = trt.data?.[0] as { poids_prescription: number | null; created_at: string } | undefined;
  if (trtRow?.poids_prescription) candidates.push({ value: Number(trtRow.poids_prescription), source: "prescription", date: trtRow.created_at });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return candidates[0];
}

export function describeWeight(weight: LatestWeight): string {
  return `Poids du ${fmt(weight.date)} (${weight.source})`;
}
