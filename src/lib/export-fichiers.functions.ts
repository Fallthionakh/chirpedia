import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * OUTIL TEMPORAIRE DE MIGRATION (à supprimer après le transfert des fichiers).
 * Liste tous les fichiers des espaces de stockage de CHIRPED et fournit, pour chacun,
 * un lien de téléchargement signé valable 6 heures. Réservé aux administrateurs.
 */
const BUCKETS = ["examens", "patient-documents", "rh-documents", "echanges"] as const;

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "administrateur" });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Accès refusé : administrateur requis");
}

async function listAll(storage: any, bucket: string, prefix = ""): Promise<{ path: string; size: number | null; mimetype: string | null }[]> {
  const out: { path: string; size: number | null; mimetype: string | null }[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(`${bucket}/${prefix} : ${error.message}`);
    for (const it of data ?? []) {
      const path = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null) out.push(...(await listAll(storage, bucket, path)));
      else out.push({ path, size: it.metadata?.size ?? null, mimetype: it.metadata?.mimetype ?? null });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

export const exportFichiersSignes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const fichiers: { bucket: string; path: string; size: number | null; mimetype: string | null; url: string | null }[] = [];
    for (const bucket of BUCKETS) {
      const items = await listAll(supabaseAdmin.storage, bucket);
      for (let i = 0; i < items.length; i += 100) {
        const lot = items.slice(i, i + 100);
        const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUrls(lot.map((x) => x.path), 6 * 3600);
        if (error) throw new Error(`${bucket} : ${error.message}`);
        lot.forEach((x, k) => fichiers.push({ bucket, ...x, url: data?.[k]?.signedUrl ?? null }));
      }
    }
    return { genere_le: new Date().toISOString(), total: fichiers.length, fichiers };
  });
