import { supabase } from "@/integrations/supabase/client";

/** Nom affichable de la personne connectée (prénom + nom du profil, sinon e-mail). */
export async function getCurrentUserName(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id;
  if (!id) return "";
  const { data: profile } = await supabase.from("profiles").select("prenom,nom").eq("id", id).maybeSingle();
  const name = [profile?.prenom, profile?.nom].filter(Boolean).join(" ").trim();
  return name || data.user?.email || "";
}
