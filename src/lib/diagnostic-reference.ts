import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { buildPathoGroupeIndex } from "@/lib/rapports";

/** Always read the complete current reference, never a truncated report index. */
export async function fetchDiagnosticIndex() {
  const [p, g, s] = await Promise.all([
    fetchAllRows((from, to) => supabase.from("pathologies").select("nom,groupe_id").order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("groupes_diagnostiques").select("id,nom").order("id").range(from, to)),
    fetchAllRows((from, to) => supabase.from("diagnostic_synonymes").select("terme,libelle_normalise").order("id").range(from, to)),
  ]);
  const error = p.error ?? g.error ?? s.error;
  if (error) throw new Error(`Référentiel diagnostique indisponible : ${error.message}`);
  return buildPathoGroupeIndex(p.data ?? [], g.data ?? [], s.data ?? []);
}