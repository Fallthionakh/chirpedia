import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Data reste "fraîche" 60s → pas de refetch au retour rapide sur une page
        staleTime: 60_000,
        // Conservée 10 min en mémoire après démontage → navigation arrière instantanée
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
        retry: 1,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Précharger la route au survol des liens (navigation instantanée perçue)
    defaultPreload: "intent",
    defaultPreloadDelay: 50,
    // TanStack Query pilote la fraîcheur des données
    defaultPreloadStaleTime: 0,
  });

  return router;
};
