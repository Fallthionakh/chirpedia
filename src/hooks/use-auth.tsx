import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import { hasPermission, hasAnyPermission, type Permission } from "@/lib/permissions";
import { useQuery } from "@tanstack/react-query";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { session, user, loading };
}

export function useRoles(userId: string | undefined) {
  const query = useQuery({
    queryKey: ["staff-roles", userId],
    enabled: !!userId,
    staleTime: 0,
    refetchOnMount: true,
    queryFn: async () => {
      if (!userId) return [];
      // Utilisateur courant : rôles directs + rôles conférés par ses postes.
      const { data: s } = await supabase.auth.getSession();
      if (s.session?.user.id === userId) {
        const { data, error } = await supabase.rpc("my_effective_roles");
        if (error) throw error;
        return ((data ?? []) as unknown as string[]).map((r) => (typeof r === "string" ? r : (r as { my_effective_roles: string }).my_effective_roles));
      }
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
      if (error) throw error;
      return data.map((r) => r.role as string);
    },
  });
  const roles = userId && !query.isError ? query.data ?? [] : [];
  const loading = !!userId && query.isPending;

  const api = useMemo(() => ({
    roles,
    loading,
    isAdmin: roles.includes("administrateur"),
    can: (p: Permission) => hasPermission(roles, p),
    canAny: (ps: Permission[]) => hasAnyPermission(roles, ps),
  }), [roles, loading]);

  return api;
}
