import { createClient } from "@supabase/supabase-js";
import { defineTool, type ToolContext } from "@lovable.dev/mcp-js";
import { z } from "zod";

function supabaseForUser(ctx: ToolContext) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export default defineTool({
  name: "search_patients",
  title: "Search patients",
  description:
    "Search patients by name, first name, or file number (numero_dossier). Returns up to 20 matches for the signed-in user.",
  inputSchema: {
    query: z.string().trim().min(1).describe("Search text: nom, prénom, or numéro de dossier."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ query }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Not authenticated" }], isError: true };
    const supabase = supabaseForUser(ctx);
    const like = `%${query}%`;
    const { data, error } = await supabase
      .from("patients")
      .select("id, nom, prenom, numero_dossier, date_naissance, sexe")
      .is("deleted_at", null)
      .or(`nom.ilike.${like},prenom.ilike.${like},numero_dossier.ilike.${like}`)
      .limit(20);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      structuredContent: { patients: data ?? [] },
    };
  },
});
