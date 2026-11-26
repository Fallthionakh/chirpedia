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
      const [profile, staff] = await Promise.all([
        supabase.from("profiles").select("poste").eq("id", user?.id ?? "").single(),
        supabase.rpc("rh_is_staff"),
      ]);
      if (profile.error) throw profile.error;
      if (staff.error) throw staff.error;
      return rhAccess(profile.data.poste, staff.data);
    },
  });
  return { ...rhAccess(null, false), ...query.data, userId: user?.id, loading: authLoading || (!!user && query.isPending), error: query.error };
}