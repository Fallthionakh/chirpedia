import type { SupabaseClient } from "@supabase/supabase-js";

/** Close only requests that existed before the successful password replacement. */
export async function completePasswordResetRequests(
  admin: SupabaseClient,
  userId: string,
  resolvedBy: string,
  cutoff: string,
) {
  const { error } = await admin.from("password_reset_requests")
    .update({ status: "traitee", resolved_at: new Date().toISOString(), resolved_by: resolvedBy, proposed_secret: null })
    .eq("user_id", userId).eq("status", "en_attente").lte("created_at", cutoff);
  if (error) throw new Error("Le mot de passe est enregistré, mais la clôture des alertes a échoué. Veuillez actualiser ou classer la demande.");
}