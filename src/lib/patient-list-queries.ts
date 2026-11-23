import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { LIST_PAGE_SIZE } from "@/lib/list-pagination";

export type Patient = { id: string; numero_dossier: string; ancien_numero_dossier: string | null; prenom: string; nom: string; sexe: string; date_naissance: string | null; tranche_age: string | null; date_enregistrement: string; deleted_at?: string | null; deletion_reason?: string | null; telephone_parent?: string | null; telephone_urgence?: string | null; adresse?: string | null; personne_a_contacter?: string | null; couverture_medicale?: string | null; structure_reference?: string | null; atcd_medicaux?: string | null; atcd_chirurgicaux?: string | null; atcd_allergiques?: string | null; atcd_medicamenteux?: string | null; atcd_familiaux_malformations?: string | null; atcd_familiaux_hereditaires?: string | null; atcd_familiaux_autres?: string | null; devenir_commentaire?: string | null };
export type PatientFilters = { sexe: string; tranche: string; debut: string; fin: string };
const columns = "id,numero_dossier,ancien_numero_dossier,prenom,nom,sexe,date_naissance,tranche_age,date_enregistrement,deleted_at,deletion_reason,telephone_parent,telephone_urgence,adresse,personne_a_contacter,couverture_medicale,structure_reference,atcd_medicaux,atcd_chirurgicaux,atcd_allergiques,atcd_medicamenteux,atcd_familiaux_malformations,atcd_familiaux_hereditaires,atcd_familiaux_autres,devenir_commentaire";

export const patientListKey = (userId: string) => ["patient-list", userId] as const;

export function patientPreviewOptions(userId: string, filters: PatientFilters) {
  return queryOptions({
    queryKey: [...patientListKey(userId), "preview", filters],
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      let req = supabase.from("patients").select(columns, { count: "exact" })
        .order("date_enregistrement", { ascending: false }).order("created_at", { ascending: false }).order("id");
      if (filters.sexe === "M" || filters.sexe === "F" || filters.sexe === "I") req = req.eq("sexe", filters.sexe);
      if (filters.tranche !== "toutes") req = req.eq("tranche_age", filters.tranche);
      if (filters.debut) req = req.gte("date_enregistrement", filters.debut);
      if (filters.fin) req = req.lte("date_enregistrement", filters.fin);
      const { data, error, count } = await req.range(0, LIST_PAGE_SIZE - 1).abortSignal(signal);
      if (error) throw new Error(error.message);
      return { rows: data as Patient[], count: count ?? data.length };
    },
  });
}

export function patientCompleteOptions(userId: string) {
  return queryOptions({
    queryKey: [...patientListKey(userId), "complete"],
    staleTime: 30_000,
    refetchOnMount: "always",
    queryFn: async () => {
      const req = supabase.from("patients").select(columns)
        .order("date_enregistrement", { ascending: false }).order("created_at", { ascending: false }).order("id");
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) throw new Error(error.message);
      return data as Patient[];
    },
  });
}