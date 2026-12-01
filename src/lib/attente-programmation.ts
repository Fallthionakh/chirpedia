import { supabase } from "@/integrations/supabase/client";

export type WaitingRow = {
  id: string; patient_id: string; diagnostic: string | null; indication: string | null; note: string | null; created_at: string;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null; date_naissance: string | null; tranche_age: string | null; sexe: string | null } | null;
};

/** Ajoute des patients à l'attente ; ceux déjà en attente sont ignorés (un seul enregistrement actif par patient). */
export async function addToWaitingList(patientIds: string[], extra: { diagnostic?: string; indication?: string; note?: string } = {}): Promise<{ added: number; skipped: number; error?: string }> {
  const ids = Array.from(new Set(patientIds));
  if (!ids.length) return { added: 0, skipped: 0 };
  const { data: existing, error: e1 } = await supabase.from("attente_programmation").select("patient_id").eq("statut", "en_attente").in("patient_id", ids);
  if (e1) return { added: 0, skipped: 0, error: "Vérification de la liste d'attente impossible" };
  const already = new Set((existing ?? []).map((r) => r.patient_id));
  const todo = ids.filter((id) => !already.has(id));
  if (!todo.length) return { added: 0, skipped: ids.length };
  const { data: u } = await supabase.auth.getUser();
  const clean = (s?: string) => s?.trim() || null;
  let added = 0;
  for (const patient_id of todo) {
    const { error } = await supabase.from("attente_programmation").insert({ patient_id, diagnostic: clean(extra.diagnostic), indication: clean(extra.indication), note: clean(extra.note), created_by: u.user?.id });
    if (!error) added++;
    else if (error.code !== "23505") return { added, skipped: ids.length - added, error: error.code === "42501" ? "Vous n'avez pas le droit de modifier la liste d'attente" : "Ajout impossible" };
  }
  return { added, skipped: ids.length - added };
}

/** Clôt l'attente d'un patient dès qu'il est programmé. */
export async function markWaitingProgrammed(patientId: string, programmationId?: string | null) {
  await supabase.from("attente_programmation").update({ statut: "programme", programmation_id: programmationId ?? null }).eq("patient_id", patientId).eq("statut", "en_attente");
}
