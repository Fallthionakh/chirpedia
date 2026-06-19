import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import { hasPermission, hasAnyPermission, type Permission } from "@/lib/permissions";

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
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!userId) { setRoles([]); setLoading(false); return; }
    setLoading(true);
    supabase.from("user_roles").select("role").eq("user_id", userId).then(({ data }) => {
      setRoles(data?.map((r) => r.role as string) ?? []);
      setLoading(false);
    });
  }, [userId]);

  const api = useMemo(() => ({
    roles,
    loading,
    isAdmin: roles.includes("administrateur"),
    can: (p: Permission) => hasPermission(roles, p),
    canAny: (ps: Permission[]) => hasAnyPermission(roles, ps),
  }), [roles, loading]);

  return api;
}
