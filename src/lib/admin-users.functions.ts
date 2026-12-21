import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ROLES, type AppRole } from "@/lib/permissions";

const ROLE_SET = new Set<string>(ROLES);

function validRoles(roles: string[], allowEmpty = false): AppRole[] {
  const cleaned = Array.from(new Set(roles)).filter((r) => ROLE_SET.has(r));
  if (cleaned.length === 0 && !allowEmpty) throw new Error("Au moins un rôle ou un poste requis");
  return cleaned as AppRole[];
}

function translateAuthError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("weak") || m.includes("pwned") || m.includes("known to be")) {
    return "Mot de passe trop faible ou compromis. Choisissez-en un autre (mélangez majuscules, minuscules, chiffres et symboles).";
  }
  if (m.includes("should be at least")) return "Mot de passe trop court.";
  if (m.includes("already registered") || m.includes("already been registered")) return "Cet email est déjà utilisé (éventuellement par une autre application de l'hôpital). Utilisez une autre adresse email.";
  return msg;
}

/** Remplace les postes d'un compte (codes) ; les accès suivent immédiatement les postes. */
async function setUserPostes(admin: any, userId: string, codes: string[]) {
  const wanted = Array.from(new Set(codes.filter(Boolean)));
  let ids: string[] = [];
  if (wanted.length) {
    const { data, error } = await admin.from("postes").select("id, code").in("code", wanted);
    if (error) throw new Error(error.message);
    if ((data ?? []).length !== wanted.length) throw new Error("Poste inconnu");
    ids = data.map((d: { id: string }) => d.id);
  }
  const { error: dErr } = await admin.from("user_postes").delete().eq("user_id", userId);
  if (dErr) throw new Error(dErr.message);
  if (ids.length) {
    const { error } = await admin.from("user_postes").insert(ids.map((poste_id) => ({ user_id: userId, poste_id })));
    if (error) throw new Error(error.message);
  }
}

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "administrateur",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Accès refusé : administrateur requis");
}

export const listAppUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: list, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 200 });
    if (error) throw new Error(error.message);
    const ids = list.users.map((u) => u.id);
    const guardIds = ids.length ? ids : ["00000000-0000-0000-0000-000000000000"];
    const { data: profiles } = await supabaseAdmin
      .from("profiles")
      .select("id, prenom, nom, poste, is_active, deactivated_at, last_login_at, last_session_seconds")
      .in("id", guardIds);
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role").in("user_id", guardIds);
    const { data: ups } = await supabaseAdmin.from("user_postes").select("user_id, postes(code)").in("user_id", guardIds);
    const { data: sessions } = await supabaseAdmin
      .from("user_sessions")
      .select("user_id, login_at, last_seen_at, logout_at, duration_seconds")
      .in("user_id", guardIds)
      .order("login_at", { ascending: false });
    const lastByUser = new Map<string, { login_at: string; last_seen_at: string; logout_at: string | null; duration_seconds: number | null }>();
    for (const s of sessions ?? []) {
      const uid = s.user_id as string;
      if (!lastByUser.has(uid)) lastByUser.set(uid, s as never);
    }
    const now = Date.now();
    return list.users.map((u) => {
      const p = profiles?.find((x) => x.id === u.id) as { is_active?: boolean; last_login_at?: string | null; last_session_seconds?: number | null; prenom?: string | null; nom?: string | null; poste?: string | null } | undefined;
      const rs = roles?.filter((x) => x.user_id === u.id).map((x) => x.role as AppRole) ?? [];
      const s = lastByUser.get(u.id);
      const online = !!s && !s.logout_at && (now - new Date(s.last_seen_at).getTime()) < 2 * 60_000;
      // Durée : session terminée => valeur enregistrée ; session en cours => last_seen - login
      let seconds: number | null = s?.duration_seconds ?? p?.last_session_seconds ?? null;
      if (s && !s.logout_at && s.login_at && s.last_seen_at) {
        seconds = Math.max(0, Math.floor((new Date(s.last_seen_at).getTime() - new Date(s.login_at).getTime()) / 1000));
      }
      return {
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        prenom: p?.prenom ?? null,
        nom: p?.nom ?? null,
        postes: (ups ?? []).filter((x: any) => x.user_id === u.id).map((x: any) => x.postes?.code as string).filter(Boolean),
        roles: rs,
        is_active: p?.is_active ?? true,
        last_login_at: s?.login_at ?? p?.last_login_at ?? null,
        last_session_seconds: seconds,
        online,
      };
    });

  });

export const createAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; password: string; prenom: string; nom: string; postes?: string[]; roles: AppRole[]; permissions?: { feature_key: string; access: "none" | "read" | "write" }[] }) => {
    if (!input.email || !input.password || input.password.length < 6) throw new Error("Email et mot de passe (6+ caractères) requis");
    validRoles(input.roles, (input.postes ?? []).length > 0);
    return input;
  })
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email.trim().toLowerCase(),
      password: data.password.trim(),
      email_confirm: true,
      // app: 'chirped' — la base est partagée avec d'autres applications de l'hôpital :
      // seuls les comptes marqués « chirped » reçoivent automatiquement un profil CHIRPED.
      user_metadata: { prenom: data.prenom, nom: data.nom, app: "chirped" },
    });
    if (error) throw new Error(translateAuthError(error.message));
    const uid = created.user!.id;
    const roles = validRoles(data.roles, (data.postes ?? []).length > 0);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    if (roles.length) {
      const { error: rErr } = await supabaseAdmin.from("user_roles").insert(roles.map((r) => ({ user_id: uid, role: r })));
      if (rErr) throw new Error(rErr.message);
    }
    if (data.postes) await setUserPostes(supabaseAdmin, uid, data.postes);
    if (data.permissions && data.permissions.length > 0) {
      const rows = data.permissions.map((e) => ({
        user_id: uid,
        feature_key: e.feature_key,
        access: e.access,
        updated_by: context.userId,
      }));
      const { error: pErr } = await supabaseAdmin.from("user_feature_permissions").insert(rows);
      if (pErr) throw new Error(pErr.message);
    }
    await context.supabase.rpc("log_audit", { _action: "create_user", _module: "users", _row_id: uid, _details: { email: data.email, roles, postes: data.postes ?? [] } });
    return { id: uid };
  });

export const updateUserRoles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; roles: AppRole[] }) => { validRoles(input.roles); return input; })
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) {
      throw new Error("Vous ne pouvez pas modifier vos propres permissions administratives");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const roles = validRoles(data.roles);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin.from("user_roles").insert(roles.map((r) => ({ user_id: data.userId, role: r })));
    if (error) throw new Error(error.message);
    await context.supabase.rpc("log_audit", { _action: "update_user_roles", _module: "users", _row_id: data.userId, _details: { roles } });
    return { ok: true };
  });

export const updateAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; email?: string; password?: string; prenom?: string; nom?: string; postes?: string[]; roles?: AppRole[] }) => {
    if (input.password && input.password.length < 6) throw new Error("Mot de passe : 6 caractères minimum");
    if (input.roles) validRoles(input.roles, (input.postes ?? []).length > 0);
    return input;
  })
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    if (data.userId === context.userId && (data.email !== undefined || data.password !== undefined || data.roles !== undefined || data.postes !== undefined)) {
      throw new Error("Par sécurité, vos propres identifiants et rôles ne peuvent pas être modifiés depuis la gestion des utilisateurs");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const authUpdate: { email?: string; password?: string } = {};
    if (data.email) authUpdate.email = data.email.trim().toLowerCase();
    if (data.password) authUpdate.password = data.password.trim();
    if (Object.keys(authUpdate).length > 0) {
      const cutoff = new Date().toISOString();
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { ...authUpdate, email_confirm: true });
      if (error) throw new Error(translateAuthError(error.message));
      if (authUpdate.password) {
        const { completePasswordResetRequests } = await import("./password-reset-completion.server");
        await completePasswordResetRequests(supabaseAdmin, data.userId, context.userId, cutoff);
      }
    }

    const profileUpdate: { email?: string; prenom?: string; nom?: string } = {};
    if (data.email) profileUpdate.email = data.email;
    if (data.prenom !== undefined) profileUpdate.prenom = data.prenom;
    if (data.nom !== undefined) profileUpdate.nom = data.nom;
    if (Object.keys(profileUpdate).length > 0) {
      const { error } = await supabaseAdmin.from("profiles").update(profileUpdate).eq("id", data.userId);
      if (error) throw new Error(error.message);
    }

    if (data.roles) {
      const roles = validRoles(data.roles, (data.postes ?? []).length > 0);
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
      if (roles.length) {
        const { error } = await supabaseAdmin.from("user_roles").insert(roles.map((r) => ({ user_id: data.userId, role: r })));
        if (error) throw new Error(error.message);
      }
    }
    if (data.postes) await setUserPostes(supabaseAdmin, data.userId, data.postes);
    await context.supabase.rpc("log_audit", { _action: "update_user", _module: "users", _row_id: data.userId, _details: { email: data.email ?? null, roles: data.roles ?? null, postes: data.postes ?? null } });
    return { ok: true };
  });

export const deleteAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string }) => input)
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("Vous ne pouvez pas supprimer votre propre compte");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    await context.supabase.rpc("log_audit", { _action: "delete_user", _module: "users", _row_id: data.userId });
    return { ok: true };
  });

export const setUserActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; active: boolean }) => input)
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    if (data.userId === context.userId && !data.active) {
      throw new Error("Vous ne pouvez pas désactiver votre propre compte");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ is_active: data.active, deactivated_at: data.active ? null : new Date().toISOString() })
      .eq("id", data.userId);
    if (error) throw new Error(error.message);
    if (!data.active) {
      try { await supabaseAdmin.auth.admin.signOut(data.userId); } catch { /* ignore */ }
      try { await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: "876000h" }); } catch { /* ignore */ }
    } else {
      try { await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: "none" }); } catch { /* ignore */ }
    }
    await context.supabase.rpc("log_audit", { _action: data.active ? "activate_user" : "deactivate_user", _module: "users", _row_id: data.userId });
    return { ok: true };
  });

export const listFeaturePermissions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string }) => input)
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { data: rows, error } = await context.supabase
      .from("user_feature_permissions")
      .select("feature_key, access")
      .eq("user_id", data.userId);
    if (error) throw new Error(error.message);
    return (rows ?? []) as { feature_key: string; access: "none" | "read" | "write" }[];
  });

export const setFeaturePermissions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; entries: { feature_key: string; access: "none" | "read" | "write" }[] }) => input)
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) {
      throw new Error("Vous ne pouvez pas modifier vos propres permissions administratives");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_feature_permissions").delete().eq("user_id", data.userId);
    if (data.entries.length > 0) {
      const rows = data.entries.map((e) => ({
        user_id: data.userId,
        feature_key: e.feature_key,
        access: e.access,
        updated_by: context.userId,
      }));
      const { error } = await supabaseAdmin.from("user_feature_permissions").insert(rows);
      if (error) throw new Error(error.message);
    }
    await context.supabase.rpc("log_audit", { _action: "update_user_permissions", _module: "users", _row_id: data.userId, _details: { count: data.entries.length } });
    return { ok: true };
  });

