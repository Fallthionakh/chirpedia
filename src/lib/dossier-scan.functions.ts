import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Input = z.object({
  mime: z.string().max(100),
  base64: z.string().min(10).max(14_000_000),
});

export type DossierExtrait = {
  patient: {
    prenom: string | null; nom: string | null; sexe: "M" | "F" | null; date_naissance: string | null;
    tranche_age: string | null; adresse: string | null; telephone_parent: string | null; numero_dossier: string | null;
  };
  consultation: {
    date_consultation: string | null; motif: string | null; plaintes: string | null; examen_clinique: string | null;
    diagnostic_principal: string | null; conduite_a_tenir: string | null; poids: number | null;
  };
};

const str = { type: "STRING", nullable: true };
const schema = {
  type: "OBJECT",
  properties: {
    patient: { type: "OBJECT", properties: {
      prenom: str, nom: str, sexe: { type: "STRING", nullable: true, enum: ["M", "F"] },
      date_naissance: { ...str, description: "AAAA-MM-JJ" }, tranche_age: str, adresse: str,
      telephone_parent: str, numero_dossier: str,
    } },
    consultation: { type: "OBJECT", properties: {
      date_consultation: { ...str, description: "AAAA-MM-JJ" }, motif: str, plaintes: str, examen_clinique: str,
      diagnostic_principal: str, conduite_a_tenir: str, poids: { type: "NUMBER", nullable: true, description: "kg" },
    } },
  },
};

// Extraction des informations d'une photo de dossier patient papier via Gemini (clé fournie par l'utilisateur).
export const extraireDossierPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data }): Promise<DossierExtrait> => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("Clé Gemini non configurée.");
    if (!data.mime.startsWith("image/") && data.mime !== "application/pdf") throw new Error("Format non pris en charge.");
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [
            { inline_data: { mime_type: data.mime, data: data.base64 } },
            { text: "Photo d'un dossier patient papier d'un service de chirurgie (Sénégal, français). Extrais les informations du patient et de la consultation. Extrais impérativement le diagnostic (diagnostic, Dc, Dg, impression) dans diagnostic_principal. Tranche d'âge : uniquement l'un de 0_28j, 29j_35m, 3_6a, 7_11a, 12_15a sinon null. Ne devine rien : null si absent ou illisible. Dates au format AAAA-MM-JJ. Sexe M ou F." },
          ] }],
          generationConfig: { responseMimeType: "application/json", responseSchema: schema },
        }),
      },
    );
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("Gemini error", res.status, body.slice(0, 500));
      if (res.status === 429) throw new Error("Trop de demandes Gemini, réessayez dans un instant.");
      if (res.status === 401 || res.status === 403) throw new Error("Clé Gemini refusée.");
      throw new Error(`Extraction indisponible (${res.status}).`);
    }
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) throw new Error("Aucune information n'a pu être extraite.");
    let parsed: Partial<{ patient: Partial<DossierExtrait["patient"]>; consultation: Partial<DossierExtrait["consultation"]> }>;
    try { parsed = JSON.parse(text); } catch { throw new Error("Réponse illisible, réessayez."); }
    return {
      patient: { prenom: null, nom: null, sexe: null, date_naissance: null, tranche_age: null, adresse: null, telephone_parent: null, numero_dossier: null, ...(parsed.patient ?? {}) },
      consultation: { date_consultation: null, motif: null, plaintes: null, examen_clinique: null, diagnostic_principal: null, conduite_a_tenir: null, poids: null, ...(parsed.consultation ?? {}) },
    };
  });
