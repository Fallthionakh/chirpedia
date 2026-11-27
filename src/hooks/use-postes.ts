import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PosteRow } from "@/lib/postes";

export function usePostes(enabled = true) {
  return useQuery({
    queryKey: ["postes"], enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("postes").select("*").order("ordre").order("libelle");
      if (error) throw error;
      return data as unknown as PosteRow[];
    },
  });
}
