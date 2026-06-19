import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listAuditLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { limit?: number; module?: string; userId?: string } | undefined) => input ?? {})
  .handler(async ({ context, data }) => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "administrateur",
    });
    if (!isAdmin) throw new Error("Accès refusé : administrateur requis");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("audit_log")
      .select("id, user_id, action, table_name, row_id, details, created_at")
      .order("created_at", { ascending: false })
      .limit(Math.min(data.limit ?? 500, 1000));
    if (data.module) q = q.eq("table_name", data.module);
    if (data.userId) q = q.eq("user_id", data.userId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);

    const ids = Array.from(new Set((rows ?? []).map((r) => r.user_id).filter(Boolean) as string[]));
    const profiles = ids.length
      ? (await supabaseAdmin.from("profiles").select("id, email, prenom, nom").in("id", ids)).data ?? []
      : [];
    return (rows ?? []).map((r) => {
      const p = profiles.find((x) => x.id === r.user_id);
      return {
        ...r,
        user_email: p?.email ?? null,
        user_name: p ? [p.prenom, p.nom].filter(Boolean).join(" ") : null,
      };
    });
  });
