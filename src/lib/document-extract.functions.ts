import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  filename: z.string().min(1).max(300),
  mime: z.string().max(100),
  base64: z.string().min(10).max(14_000_000),
});

// Extraction (OCR / lecture) du contenu d'un document joint. Le texte est renvoyé
// pour être enregistré comme pièce jointe séparée, jamais inséré dans le CRO.
export const extraireContenuDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }): Promise<{ text: string }> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Service d'extraction non configuré.");
    const isPdf = data.mime === "application/pdf";
    if (!isPdf && !data.mime.startsWith("image/")) throw new Error("Seuls les images et les PDF peuvent être extraits.");
    const part = isPdf
      ? { type: "input_file", filename: data.filename, file_data: `data:application/pdf;base64,${data.base64}` }
      : { type: "input_image", image_url: `data:${data.mime};base64,${data.base64}` };
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        instructions: "Transcris fidèlement et intégralement le texte de ce document médical, en français, en conservant la structure (titres, listes, tableaux en texte). N'ajoute aucun commentaire ni interprétation. Si le document ne contient pas de texte, décris brièvement son contenu visuel.",
        input: [{ role: "user", content: [part, { type: "input_text", text: "Extrais le contenu de ce document." }] }],
      }),
    });
    if (!res.ok || !res.body) {
      if (res.status === 429) throw new Error("Trop de demandes, réessayez dans un instant.");
      if (res.status === 402) throw new Error("Crédits IA épuisés : rechargez l'espace de travail.");
      if (res.status === 400) throw new Error("Document illisible ou trop volumineux.");
      throw new Error(`Extraction indisponible (${res.status}).`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n"); buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const p = line.slice(5).trim();
        if (!p || p === "[DONE]") continue;
        let ev: { type?: string; delta?: string };
        try { ev = JSON.parse(p); } catch { continue; }
        if (ev.type === "response.output_text.delta") text += ev.delta ?? "";
        if (ev.type === "error" || ev.type === "response.failed") throw new Error("L'extraction a échoué.");
      }
    }
    if (!text.trim()) throw new Error("Aucun contenu n'a pu être extrait.");
    return { text: text.trim() };
  });
