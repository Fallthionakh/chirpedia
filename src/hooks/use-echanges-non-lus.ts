import { useQuery } from "@tanstack/react-query";
import { compterNonLus } from "@/lib/echanges-api";

/** Nombre de messages « Échanges » reçus et non lus, rafraîchi chaque minute. */
export function useEchangesNonLus(userId: string | undefined) {
  const q = useQuery({
    queryKey: ["echanges-non-lus", userId],
    queryFn: () => compterNonLus(userId as string),
    enabled: !!userId,
    refetchInterval: 60_000,
    retry: false,
  });
  return q.data ?? 0;
}
