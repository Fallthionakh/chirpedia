import { useAuth, useRoles } from "@/hooks/use-auth";

/** True si l'utilisateur courant a le rôle 'secretaire' (et n'est pas administrateur). */
export function useIsSecretaire(): boolean {
  const { user } = useAuth();
  const { roles } = useRoles(user?.id);
  if (roles.includes("administrateur")) return false;
  return roles.includes("secretaire");
}
