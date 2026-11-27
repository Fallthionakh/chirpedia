import { createFileRoute } from "@tanstack/react-router";
import { AideContent } from "@/components/AideContent";
export const Route = createFileRoute("/_authenticated/aide")({
  head: () => ({
    meta: [
      { title: "Guide utilisateur — CHIRPEDIA" },
      { name: "description", content: "Guide utilisateur CHIRPEDIA : patients, soins, bloc, RH et administration, étape par étape." },
      { property: "og:title", content: "Guide utilisateur — CHIRPEDIA" },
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
