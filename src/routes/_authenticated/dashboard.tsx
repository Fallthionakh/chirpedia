import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/DashboardView";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Tableau de bord — CHIRPEDIA" }, { name: "description", content: "Activité du service et aide CHIRPEDIA." }, { property: "og:title", content: "Tableau de bord — CHIRPEDIA" }, { property: "og:description", content: "Activité du service et aide CHIRPEDIA." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  return <Dashboard section="dashboard" />;
}
