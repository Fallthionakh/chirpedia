import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const recordLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userAgent?: string }) => input ?? {})
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { data: row, error } = await supabase
      .from("user_sessions")
      .insert({ user_id: userId, user_agent: data.userAgent ?? null })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await supabase.from("profiles").update({ last_login_at: new Date().toISOString() }).eq("id", userId);
    return { sessionId: row.id as string };
  });

export const heartbeat = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("user_sessions")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", data.sessionId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const recordLogout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { sessionId: string }) => input)
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const now = new Date();
    const { data: sess } = await supabase
      .from("user_sessions")
      .select("login_at")
      .eq("id", data.sessionId)
      .eq("user_id", userId)
      .maybeSingle();
    let seconds: number | null = null;
    if (sess?.login_at) {
      seconds = Math.max(0, Math.floor((now.getTime() - new Date(sess.login_at).getTime()) / 1000));
    }
    await supabase
      .from("user_sessions")
      .update({ logout_at: now.toISOString(), last_seen_at: now.toISOString(), duration_seconds: seconds })
      .eq("id", data.sessionId)
      .eq("user_id", userId);
    if (seconds !== null) {
      await supabase.from("profiles").update({ last_session_seconds: seconds }).eq("id", userId);
    }
    return { ok: true, seconds };
  });
