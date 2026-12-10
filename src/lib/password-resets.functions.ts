import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function hasProposal(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("password_reset_requests").select("proposed_secret").eq("id", id).maybeSingle();
  return !!(data as { proposed_secret?: string | null } | null)?.proposed_secret;
}

async function assertManager(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("can_manage_password_resets", { _user_id: ctx.userId });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Accès refusé");
}

export const listPasswordResetRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: ok } = await context.supabase.rpc("can_manage_password_resets", { _user_id: context.userId });
    type Notice = { id: string; user_id: string; email: string | null; changed_at: string; nom: string | null };
    if (!ok) return { allowed: false, isAdmin: false, requests: [] as { id: string; email: string; created_at: string; nom: string | null; proposed: boolean }[], notices: [] as Notice[] };
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "administrateur" });
    // Changements faits par les agents eux-mêmes : simple information, à marquer « Vu ».
    const { data: noticeRows, error: nErr } = await context.supabase
      .from("password_change_notices")
      .select("id, user_id, email, changed_at")
      .is("seen_at", null)
      .neq("user_id", context.userId)
      .order("changed_at", { ascending: false })
      .limit(50);
    if (nErr) throw new Error(nErr.message);
    const { data, error } = await context.supabase
      .from("password_reset_requests")
      .select("id, email, user_id, created_at")
      .eq("status", "en_attente")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    const ids = [...new Set([...(data ?? []).map((r) => r.user_id), ...(noticeRows ?? []).map((n) => n.user_id)].filter(Boolean) as string[])];
    const names = new Map<string, string>();
    if (ids.length) {
      const { data: staff } = await context.supabase.rpc("staff_names", { _ids: ids });
      for (const s of (staff ?? []) as { id: string; prenom: string | null; nom: string | null }[]) {
        names.set(s.id, [s.prenom, s.nom].filter(Boolean).join(" "));
      }
    }
    return {
      allowed: true,
      isAdmin: !!isAdmin,
      notices: (noticeRows ?? []).map((n): Notice => ({ ...n, nom: names.get(n.user_id) || null })),
      requests: await Promise.all((data ?? []).map(async (r) => ({ id: r.id, email: r.email, created_at: r.created_at, nom: (r.user_id && names.get(r.user_id)) || null, proposed: await hasProposal(r.id) }))),
    };
  });

export const resolvePasswordResetRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { requestId: string; password?: string; dismiss?: boolean; approve?: boolean }) => {
    if (!input.dismiss && !input.approve && (!input.password || input.password.length < 8)) throw new Error("Mot de passe : 8 caractères minimum");
    return input;
  })
  .handler(async ({ context, data }) => {
    await assertManager(context);
    const { data: req, error } = await context.supabase
      .from("password_reset_requests").select("id, user_id, email, status").eq("id", data.requestId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!req) throw new Error("Demande introuvable");
    if (req.status !== "en_attente") throw new Error("Cette demande a déjà été traitée. Actualisez la page.");
    const cutoff = new Date().toISOString();
    if (!data.dismiss) {
      if (!req.user_id) throw new Error("Compte introuvable pour cette adresse");
      if (req.user_id === context.userId) throw new Error("Utilisez votre propre profil pour changer votre mot de passe");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      let password = data.password;
      if (data.approve) {
        const { data: row } = await supabaseAdmin.from("password_reset_requests").select("proposed_secret").eq("id", req.id).maybeSingle();
        const sealed = (row as { proposed_secret?: string | null } | null)?.proposed_secret;
        if (!sealed) throw new Error("Aucun mot de passe proposé par l'agent");
        password = await (await import("./password-proposal.server")).openPassword(sealed);
      }
      if (!password) throw new Error("Mot de passe requis");
      const { error: uErr } = await supabaseAdmin.auth.admin.updateUserById(req.user_id, { password });
      if (uErr) {
        const m = uErr.message.toLowerCase();
        throw new Error(m.includes("weak") || m.includes("pwned") ? "Mot de passe trop faible ou compromis, choisissez-en un autre." : uErr.message);
      }
      const { completePasswordResetRequests } = await import("./password-reset-completion.server");
      await completePasswordResetRequests(supabaseAdmin, req.user_id, context.userId, cutoff);
    }
    const { error: rErr } = await context.supabase.from("password_reset_requests")
      .update({ status: "traitee", resolved_at: new Date().toISOString(), resolved_by: context.userId }).eq("id", req.id);
    if (rErr) throw new Error(rErr.message);
    {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("password_reset_requests").update({ proposed_secret: null } as never).eq("id", req.id);
    }
    await context.supabase.rpc("log_audit", { _action: data.dismiss ? "dismiss_password_reset" : data.approve ? "approve_user_password" : "admin_set_password", _module: "users", _row_id: req.user_id ?? undefined, _details: { email: req.email } });
    return { ok: true };
  });

/** The validated session may replace only its own password, never another user's. */
export const replaceOwnPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { password: string }) => {
    if (input.password.length < 8) throw new Error("Mot de passe : 8 caractères minimum");
    return input;
  })
  .handler(async ({ context, data }) => {
    const cutoff = new Date().toISOString();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // The middleware client carries only a bearer header, not a session, so updateUser would fail.
    // Update by the token-validated user id; the caller can only ever change their own password.
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, { password: data.password });
    if (error) throw new Error(error.message);
    const { completePasswordResetRequests } = await import("./password-reset-completion.server");
    await completePasswordResetRequests(supabaseAdmin, context.userId, context.userId, cutoff);
    // Aucune validation requise : les responsables sont seulement informés.
    let email: string | null = null;
    try { email = (await supabaseAdmin.auth.admin.getUserById(context.userId)).data.user?.email ?? null; } catch { /* information facultative */ }
    const { recordPasswordChangeNotice } = await import("./password-change-notices.server");
    await recordPasswordChangeNotice(supabaseAdmin, context.userId, email);
    try { await supabaseAdmin.from("audit_log").insert({ action: "self_password_change", table_name: "auth", user_id: context.userId, details: { email } }); } catch { /* journal facultatif */ }
    return { ok: true };
  });

/** A manager ticks « Vu »: the notice stops showing for every manager. */
export const markPasswordChangeSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { noticeId: string }) => {
    if (!/^[0-9a-f-]{36}$/i.test(input.noticeId ?? "")) throw new Error("Information introuvable");
    return { noticeId: input.noticeId };
  })
  .handler(async ({ context, data }) => {
    await assertManager(context);
    const { data: rows, error } = await context.supabase
      .from("password_change_notices")
      .update({ seen_at: new Date().toISOString(), seen_by: context.userId })
      .eq("id", data.noticeId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!rows?.length) throw new Error("Droits insuffisants pour marquer cette information comme vue.");
    return { ok: true };
  });
