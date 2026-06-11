import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Role = "administrateur" | "chirurgien" | "infirmier" | "secretaire";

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
    const { data: profiles } = await supabaseAdmin.from("profiles").select("id, prenom, nom").in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    const { data: roles } = await supabaseAdmin.from("user_roles").select("user_id, role").in("user_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    return list.users.map((u) => {
      const p = profiles?.find((x) => x.id === u.id);
      const rs = roles?.filter((x) => x.user_id === u.id).map((x) => x.role as Role) ?? [];
      return {
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        prenom: p?.prenom ?? null,
        nom: p?.nom ?? null,
        roles: rs,
      };
    });
  });

export const createAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { email: string; password: string; prenom: string; nom: string; role: Role }) => {
    if (!input.email || !input.password || input.password.length < 6) throw new Error("Email et mot de passe (6+ caractères) requis");
    if (!["administrateur", "chirurgien", "infirmier", "secretaire"].includes(input.role)) throw new Error("Rôle invalide");
    return input;
  })
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { prenom: data.prenom, nom: data.nom },
    });
    if (error) throw new Error(error.message);
    const uid = created.user!.id;
    // Le trigger handle_new_user a déjà inséré profil + rôle par défaut. On force le rôle demandé.
    await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    const { error: rErr } = await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: data.role });
    if (rErr) throw new Error(rErr.message);
    return { id: uid };
  });

export const updateUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; role: Role }) => input)
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const updateAppUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; email?: string; password?: string; prenom?: string; nom?: string; role?: Role }) => {
    if (input.password && input.password.length < 6) throw new Error("Mot de passe : 6 caractères minimum");
    if (input.role && !["administrateur", "chirurgien", "infirmier", "secretaire"].includes(input.role)) throw new Error("Rôle invalide");
    return input;
  })
  .handler(async ({ context, data }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const authUpdate: { email?: string; password?: string } = {};
    if (data.email) authUpdate.email = data.email;
    if (data.password) authUpdate.password = data.password;
    if (Object.keys(authUpdate).length > 0) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { ...authUpdate, email_confirm: true });
      if (error) throw new Error(error.message);
    }

    const profileUpdate: { email?: string; prenom?: string; nom?: string } = {};
    if (data.email) profileUpdate.email = data.email;
    if (data.prenom !== undefined) profileUpdate.prenom = data.prenom;
    if (data.nom !== undefined) profileUpdate.nom = data.nom;
    if (Object.keys(profileUpdate).length > 0) {
      const { error } = await supabaseAdmin.from("profiles").update(profileUpdate).eq("id", data.userId);
      if (error) throw new Error(error.message);
    }

    if (data.role) {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
      const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: data.userId, role: data.role });
      if (error) throw new Error(error.message);
    }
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
    return { ok: true };
  });
