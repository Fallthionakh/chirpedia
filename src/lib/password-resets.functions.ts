import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertManager(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("can_manage_password_resets", { _user_id: ctx.userId });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Accès refusé");
}

export const listPasswordResetRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: ok } = await context.supabase.rpc("can_manage_password_resets", { _user_id: context.userId });
    if (!ok) return { allowed: false, requests: [] as { id: string; email: string; created_at: string; nom: string | null }[] };
    const { data, error } = await context.supabase
      .from("password_reset_requests")
      .select("id, email, user_id, created_at")
      .eq("status", "en_attente")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((r) => r.user_id).filter(Boolean) as string[];
    const names = new Map<string, string>();
    if (ids.length) {
      const { data: staff } = await context.supabase.rpc("staff_names", { _ids: ids });
      for (const s of (staff ?? []) as { id: string; prenom: string | null; nom: string | null }[]) {
        names.set(s.id, [s.prenom, s.nom].filter(Boolean).join(" "));
      }
    }
    return {
      allowed: true,
      requests: (data ?? []).map((r) => ({ id: r.id, email: r.email, created_at: r.created_at, nom: (r.user_id && names.get(r.user_id)) || null })),
    };
  });

export const resolvePasswordResetRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { requestId: string; password?: string; dismiss?: boolean }) => {
    if (!input.dismiss && (!input.password || input.password.length < 8)) throw new Error("Mot de passe : 8 caractères minimum");
    return input;
  })
  .handler(async ({ context, data }) => {
    await assertManager(context);
    const { data: req, error } = await context.supabase
      .from("password_reset_requests").select("id, user_id, email, status").eq("id", data.requestId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!req) throw new Error("Demande introuvable");
    if (!data.dismiss) {
      if (!req.user_id) throw new Error("Compte introuvable pour cette adresse");
      if (req.user_id === context.userId) throw new Error("Utilisez votre propre profil pour changer votre mot de passe");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: uErr } = await supabaseAdmin.auth.admin.updateUserById(req.user_id, { password: data.password! });
      if (uErr) {
        const m = uErr.message.toLowerCase();
        throw new Error(m.includes("weak") || m.includes("pwned") ? "Mot de passe trop faible ou compromis, choisissez-en un autre." : uErr.message);
      }
    }
    const { error: rErr } = await context.supabase.from("password_reset_requests")
      .update({ status: "traitee", resolved_at: new Date().toISOString(), resolved_by: context.userId }).eq("id", req.id);
    if (rErr) throw new Error(rErr.message);
    await context.supabase.rpc("log_audit", { _action: data.dismiss ? "dismiss_password_reset" : "admin_set_password", _module: "users", _row_id: req.user_id ?? undefined, _details: { email: req.email } });
    return { ok: true };
  });
