import { createFileRoute } from "@tanstack/react-router";
import { AideContent } from "@/components/AideContent";
export const Route = createFileRoute("/_authenticated/aide")({
  head: () => ({
    meta: [
      { title: "Aide — CHIRPEDIA" },
      { name: "description", content: "Centre d'aide CHIRPEDIA : recherchez une fonctionnalité et suivez les étapes." },
      { property: "og:title", content: "Aide — CHIRPEDIA" },
      { property: "og:description", content: "Guides d'utilisation des fonctionnalités de CHIRPEDIA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AidePage,
});

function AidePage() {
  return <AideContent />;
}
