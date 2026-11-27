import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { applyTemplates, fonctionKey, parseTemplate, type TemplateMap } from "@/lib/permission-templates";
import { usePostes } from "@/hooks/use-postes";

/** Permissions par fonction RH (modèles) et par poste (table postes). */
export function usePermissionTemplates(enabled = true) {
  const q = useQuery({
    queryKey: ["permission-templates"], enabled,
    queryFn: async () => { const { data, error } = await supabase.from("permission_templates").select("kind, template_key, permissions"); if (error) throw error; return data; },
  });
  const postes = usePostes(enabled);
  const get = (kind: "poste" | "fonction", key: string | null | undefined): TemplateMap | null => {
    if (!key) return null;
    if (kind === "poste") {
      const p = (postes.data ?? []).find((x) => x.code === key && x.actif);
      return p ? parseTemplate(p.permissions) : null;
    }
    const r = (q.data ?? []).find((x) => x.kind === "fonction" && x.template_key === fonctionKey(key));
    return r ? parseTemplate(r.permissions) : null;
  };
  /** Permissions cumulées de plusieurs postes. */
  const forPostes = (codes: readonly string[]): TemplateMap => applyTemplates({}, ...codes.map((c) => get("poste", c)));
  return { ...q, postes: postes.data ?? [], get, forPostes };
}
