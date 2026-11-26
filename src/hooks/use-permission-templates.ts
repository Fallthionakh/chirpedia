import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fonctionKey, parseTemplate, type TemplateMap } from "@/lib/permission-templates";

export function usePermissionTemplates(enabled = true) {
  const q = useQuery({
    queryKey: ["permission-templates"], enabled,
    queryFn: async () => { const { data, error } = await supabase.from("permission_templates").select("kind, template_key, permissions"); if (error) throw error; return data; },
  });
  const get = (kind: "poste" | "fonction", key: string | null | undefined): TemplateMap | null => {
    if (!key) return null;
    const k = kind === "fonction" ? fonctionKey(key) : key;
    const r = (q.data ?? []).find((x) => x.kind === kind && x.template_key === k);
    return r ? parseTemplate(r.permissions) : null;
  };
  return { ...q, get };
}
