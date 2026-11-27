import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { rhAccess } from "@/lib/rh-access";

export function useRhAccess() {
  const { user, loading: authLoading } = useAuth();
  const query = useQuery({
    queryKey: ["rh-access", user?.id],
    enabled: !!user,
    staleTime: 0,
    queryFn: async () => {
      const uid = user?.id ?? "";
      const [fiches, calendrier, staff] = await Promise.all([
        supabase.rpc("user_poste_flag", { _user_id: uid, _flag: "fiches" }),
        supabase.rpc("user_poste_flag", { _user_id: uid, _flag: "calendrier" }),
        supabase.rpc("rh_is_staff"),
      ]);
      for (const r of [fiches, calendrier, staff]) if (r.error) throw r.error;
      return rhAccess({ fiches: !!fiches.data, calendrier: !!calendrier.data }, !!staff.data);
    },
  });
  return { ...rhAccess(null, false), ...query.data, userId: user?.id, loading: authLoading || (!!user && query.isPending), error: query.error };
}
