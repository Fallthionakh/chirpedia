import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  filename: z.string().min(1).max(300),
  mime: z.string().max(100),
  base64: z.string().max(14_000_000).optional(),
  text: z.string().max(200_000).optional(),
}).refine((d) => d.base64 || d.text, "Document vide.");

export type CroModelDraft = { category: string; diagnostic: string; indication: string; exploration: string; gestes: string; abord: string };
const KEYS = ["category", "diagnostic", "indication", "exploration", "gestes", "abord"] as const;

// Lit un document (Word converti en texte, PDF ou photo) et propose un modèle de CRO.
// Le résultat reste un brouillon « à vérifier » : jamais validé automatiquement.
export const extraireModeleCro = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }): Promise<CroModelDraft> => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("Service d'extraction non configuré.");
    let part: Record<string, string>;
    if (data.text) part = { type: "input_text", text: `Contenu du document « ${data.filename} » :\n${data.text}` };
    else if (data.mime === "application/pdf") part = { type: "input_file", filename: data.filename, file_data: `data:application/pdf;base64,${data.base64}` };
    else if (data.mime.startsWith("image/")) part = { type: "input_image", image_url: `data:${data.mime};base64,${data.base64}` };
    else throw new Error("Formats acceptés : Word (.docx), PDF ou photo.");
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        store: false,
        reasoning: { effort: "low" },
        instructions: "Tu lis un compte rendu opératoire (chirurgie pédiatrique, français) et tu en fais un MODÈLE réutilisable. Retire toute donnée identifiante (nom, date, numéro, âge précis). Réponds uniquement par un objet JSON avec les clés : category (spécialité ou région, ex. Viscéral, Urologie, Orthopédie), diagnostic, indication (type d'intervention), exploration (exploration peropératoire), gestes (geste opératoire détaillé, étapes), abord (voie d'abord / installation). Texte en français correct, chaîne vide si absent. N'invente rien.",
        input: [{ role: "user", content: [part, { type: "input_text", text: "Propose le modèle de CRO au format JSON." }] }],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("CRO model import failed", res.status, body.slice(0, 500));
      if (res.status === 429) throw new Error("Trop de demandes, réessayez dans un instant.");
      if (res.status === 402) throw new Error("Crédits IA épuisés : rechargez l'espace de travail.");
      throw new Error(`Lecture du document impossible (${res.status}).`);
    }
    const json = (await res.json()) as { output_text?: string; output?: { content?: { type?: string; text?: string }[] }[] };
    const raw = json.output_text ?? (json.output ?? []).flatMap((o) => o.content ?? []).filter((c) => c.type === "output_text").map((c) => c.text ?? "").join("");
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Aucun modèle n'a pu être lu dans ce document.");
    let parsed: Record<string, unknown>;
    try { parsed = JSON.parse(match[0]); } catch { throw new Error("Réponse illisible, réessayez."); }
    const out = Object.fromEntries(KEYS.map((k) => [k, typeof parsed[k] === "string" ? (parsed[k] as string).trim() : ""])) as CroModelDraft;
    return out;
  });
