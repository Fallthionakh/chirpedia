import type { SupabaseClient } from "@supabase/supabase-js";

/** Best-effort: informing managers must never undo a successful password change. */
export async function recordPasswordChangeNotice(admin: SupabaseClient, userId: string, email: string | null) {
  try {
    const { error } = await admin.from("password_change_notices").insert({ user_id: userId, email });
    return !error;
  } catch {
    return false;
  }
}
