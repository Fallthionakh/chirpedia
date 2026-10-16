import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  molecules: z.array(z.string().max(300)).min(1).max(40),
  age: z.string().max(60).nullable(),
  sexe: z.string().max(5).nullable(),
  poids: z.number().nullable(),
  allergies: z.string().max(1000).nullable(),
  antecedents: z.string().max(2000).nullable(),
});

export type AiGuardResult = {
  niveau: "ok" | "vigilance" | "danger";
  synthese: string;
  alertes: { niveau: "ok" | "vigilance" | "danger"; titre: string; explication: string; conduite: string }[];
};

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["niveau", "synthese", "alertes"],
  properties: {
    niveau: { type: "string", enum: ["ok", "vigilance", "danger"] },
    synthese: { type: "string" },
    alertes: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["niveau", "titre", "explication", "conduite"],
        properties: {
          niveau: { type: "string", enum: ["ok", "vigilance", "danger"] },
          titre: { type: "string" }, explication: { type: "string" }, conduite: { type: "string" },
        },
      },
    },
  },
};

// Analyse IA anonymisée : aucun nom ni identifiant du patient n'est transmis.
export const analyserSecuriteTherapeutique = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }): Promise<AiGuardResult> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Service d'analyse IA non configuré.");
    const prompt = [
      `Terrain : âge ${data.age ?? "inconnu"}, sexe ${data.sexe ?? "inconnu"}, poids ${data.poids ? data.poids + " kg" : "inconnu"}.`,
      `Allergies : ${data.allergies || "aucune connue"}.`,
      `Antécédents : ${data.antecedents || "non renseignés"}.`,
      `Traitements (en cours et prescrits) :\n- ${data.molecules.join("\n- ")}`,
    ].join("\n");
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        instructions: "Tu es un pharmacologue clinicien (chirurgie pédiatrique, Afrique de l'Ouest). Analyse la sécurité de l'association thérapeutique : allergies et allergies croisées, interactions médicamenteuses, posologies (mg/kg si poids connu), toxicités cumulées (rein, foie, QT, hémorragie), contre-indications liées à l'âge. Réponds en français, de façon concise et factuelle. N'invente pas d'alerte : si rien de significatif, niveau 'ok' et liste vide. L'avis est consultatif, le praticien décide.",
        input: [{ role: "user", content: prompt }],
        text: { format: { type: "json_schema", name: "analyse", strict: true, schema } },
      }),
    });
    if (!res.ok || !res.body) {
      if (res.status === 429) throw new Error("Trop de demandes d'analyse, réessayez dans un instant.");
      if (res.status === 402) throw new Error("Crédits IA épuisés : rechargez l'espace de travail.");
      throw new Error(`Analyse IA indisponible (${res.status}).`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split("\n"); buf = parts.pop() ?? "";
      for (const line of parts) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const ev = JSON.parse(payload);
          if (ev.type === "response.output_text.delta") text += ev.delta ?? "";
          if (ev.type === "error" || ev.type === "response.failed") throw new Error("L'analyse IA a échoué.");
        } catch (e) { if (e instanceof Error && e.message.startsWith("L'analyse")) throw e; }
      }
    }
    try { return JSON.parse(text) as AiGuardResult; }
    catch { throw new Error("Réponse IA illisible, aucune analyse disponible."); }
  });
