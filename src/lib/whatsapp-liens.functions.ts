import { createServerFn } from "@tanstack/react-start";

export type LienWhatsApp =
  | { ok: true; nom: string; type: "audio" | "document"; mime: string | null; taille: number | null; duree: number | null; url: string; expireLe: string }
  | { ok: false; raison: "introuvable" | "expire" };

/**
 * Ouvre un lien court /f/<code> envoyé par WhatsApp (sans connexion : la famille n'a pas de compte).
 * Le code aléatoire sert de clé ; le fichier reste privé et n'est servi que par un lien signé d'une heure.
 */
export const lireLienWhatsApp = createServerFn({ method: "GET" })
  .inputValidator((d: { code: string }) => {
    if (!d || typeof d.code !== "string" || !/^[A-Za-z0-9]{8,16}$/.test(d.code)) throw new Error("Lien invalide");
    return d;
  })
  .handler(async ({ data }): Promise<LienWhatsApp> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: lien } = await (supabaseAdmin as any).from("whatsapp_liens")
      .select("chemin,nom,type,mime,taille,duree,expire_le").eq("code", data.code).maybeSingle();
    if (!lien) return { ok: false, raison: "introuvable" };
    if (new Date(lien.expire_le).getTime() < Date.now()) return { ok: false, raison: "expire" };
    const { data: signe, error } = await supabaseAdmin.storage.from("whatsapp-pieces").createSignedUrl(lien.chemin, 3600);
    if (error || !signe) return { ok: false, raison: "introuvable" };
    return { ok: true, nom: lien.nom, type: lien.type, mime: lien.mime, taille: lien.taille, duree: lien.duree ?? null, url: signe.signedUrl, expireLe: lien.expire_le };
  });
